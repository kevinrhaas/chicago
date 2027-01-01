"""Bring the joined people (join_people.py) into a project so that the engine's Instanced Skinned Mesh component can draw them.

Editor commandlet: UnrealEditor <project>.uproject -run=pythonscript -script=<this file> -unattended -nullrhi
The editor stopped in three of six imports, each time somewhere else, with "Array index out of bounds: 0 into an array of size 0"
and no stack; building meshes one at a time (-asyncskinnedassetcompilation=off) did not cure it. So each person is saved when they
are finished, and a second run takes up where the first one stopped: people_test.py starts the editor again until the report is there.
Environment: PEOPLE_JOB, a JSON file with `people` (join_people.py's folder), `root` (the asset folder), `report`, and for
the test level of people_test.py `level`, `ground` (a folder of assets/textures/cc0_ambientcg) and `older` with `older_glb`.

people_assets.py says what the component needs.
"""
import json
import os
import sys
import traceback
from pathlib import Path

import unreal

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gltf_import  # noqa: E402
from people_assets import P, lib, mel, person, skeletal, surface, told, tools  # noqa: E402

JOB = json.loads(Path(os.environ['PEOPLE_JOB']).read_text())
ROOT, PEOPLE = JOB['root'], Path(JOB['people'])


def earth(folder):
    """The bare ground of the early years, two metres to a picture."""
    m = tools.create_asset('M_Test_Ground', ROOT + '/Materials', unreal.Material, unreal.MaterialFactoryNew())
    task = unreal.AssetImportTask()
    for k, v in (('filename', str(next(Path(folder).glob('*_basecolor.jpg')))), ('destination_path', ROOT + '/Materials'), ('automated', True), ('save', True)):
        task.set_editor_property(k, v)
    tools.import_asset_tasks([task])
    place, flat, size = (mel.create_material_expression(m, c, x, 0) for c, x in (
        (unreal.MaterialExpressionWorldPosition, -900), (unreal.MaterialExpressionComponentMask, -750), (unreal.MaterialExpressionDivide, -600)))
    flat.set_editor_property('r', True)
    flat.set_editor_property('g', True)
    size.set_editor_property('const_b', 200.0)
    seen = mel.create_material_expression(m, unreal.MaterialExpressionTextureSample, -400, 0)
    seen.set_editor_property('texture', unreal.load_asset(task.get_editor_property('imported_object_paths')[0]))
    rough = mel.create_material_expression(m, unreal.MaterialExpressionConstant, -400, 300)
    rough.set_editor_property('r', .95)
    for a, b, pin in ((place, flat, ''), (flat, size, 'A'), (size, seen, 'UVs')):
        mel.connect_material_expressions(a, '', b, pin)
    mel.connect_material_property(seen, 'RGB', P.MP_BASE_COLOR)
    mel.connect_material_property(rough, '', P.MP_ROUGHNESS)
    mel.recompile_material(m)
    lib.save_loaded_asset(m)
    return m


def older():
    home, glb = ROOT + '/Older', JOB['older_glb']
    lib.delete_directory(home)
    task = unreal.AssetImportTask()
    for k, v in (('filename', glb), ('destination_path', home), ('automated', True), ('save', True), ('options', gltf_import.options())):
        task.set_editor_property(k, v)
    tools.import_asset_tasks([task])
    looks = {p.split('.')[-1]: p for p in lib.list_assets(JOB['older'], recursive=True, include_folder=False) if '/Materials/' in p}
    got = [unreal.load_asset(p) for p in lib.list_assets(home, recursive=True, include_folder=False)]
    play, parts = next(o for o in got if isinstance(o, unreal.AnimSequence) and 'recorded' in o.get_name()), []
    for o in got:
        if isinstance(o, unreal.SkeletalMesh):
            slots = []
            for slot in o.get_editor_property('materials'):
                slot.set_editor_property('material_interface', unreal.load_asset(looks[str(slot.get_editor_property('material_slot_name'))]))
                slots.append(slot)
            o.set_editor_property('materials', slots)
            lib.save_loaded_asset(o)
            parts.append((o, play))
    return parts


def level(people, parts):
    """Ground, sun and sky, lit and exposed as the years are (tile_frame.py), and the actor that stands the people up."""
    import slice_rules
    import web_light
    levels, actors = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem), unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    if not levels.new_level(JOB['level']):
        raise RuntimeError('the level was not made')

    def put(c, name, at=(0, 0, 0), turn=(0, 0, 0)):
        a = actors.spawn_actor_from_class(c, unreal.Vector(*at), unreal.Rotator(pitch=turn[0], yaw=turn[1], roll=0))
        a.set_actor_label('Test_' + name)
        return a

    high = JOB['sun_deg']
    day = slice_rules.daylight(high)
    sun = put(unreal.DirectionalLight, 'Sun', (0, 0, 10000), (-high, 60)).light_component
    sun.set_mobility(unreal.ComponentMobility.MOVABLE)
    sun.set_intensity(day['sun_lux'])
    for k, v in (('light_source_angle', .53), ('atmosphere_sun_light', True)):
        sun.set_editor_property(k, v)
    fill = put(unreal.SkyLight, 'SkyLight', (0, 0, 1000)).light_component
    fill.set_mobility(unreal.ComponentMobility.MOVABLE)
    for k, v in (('real_time_capture', False), ('source_type', unreal.SkyLightSourceType.SLS_CAPTURED_SCENE), ('intensity', slice_rules.SKY_LIGHT)):
        fill.set_editor_property(k, v)
    put(unreal.SkyAtmosphere, 'Sky')
    put(unreal.ExponentialHeightFog, 'Haze').component.set_editor_property('fog_density', .0015)
    post = put(unreal.PostProcessVolume, 'Exposure')
    post.set_editor_property('unbound', True)
    look, ev = post.get_editor_property('settings'), web_light.exposure(high, day['ground_lux'])
    for k, v in {'auto_exposure_method': unreal.AutoExposureMethod.AEM_HISTOGRAM, 'auto_exposure_bias': 0.0, 'auto_exposure_min_brightness': ev,
                 'auto_exposure_max_brightness': ev, 'local_exposure_highlight_contrast_scale': .8, 'local_exposure_shadow_contrast_scale': .6}.items():
        look.set_editor_property('override_' + k, True)
        look.set_editor_property(k, v)
    post.set_editor_property('settings', look)
    ground = put(unreal.StaticMeshActor, 'Ground')
    ground.static_mesh_component.set_static_mesh(unreal.load_asset('/Engine/BasicShapes/Plane'))
    ground.static_mesh_component.set_material(0, earth(JOB['ground']))
    ground.set_actor_scale3d(unreal.Vector(2000, 2000, 1))
    put(unreal.PlayerStart, 'Start', (0, 0, 200))
    test, kinds = put(unreal.ChicagoPeopleTest, 'People'), []
    for mesh, moves in people:
        k = unreal.ChicagoPersonKind()
        k.set_editor_property('mesh', mesh)
        k.set_editor_property('movements', moves)
        kinds.append(k)
    test.set_editor_property('kinds', kinds)
    # The same person as he came from the exporter, part by part, in the surfaces materials.py made for him: for the picture
    # that compares them. Give `older_glb` without its morph targets: gltf_import.options() brings a part that has them in with
    # no vertices at all (on each of the six people of 1835 that is the body and the shirt or bodice, or the coat).
    for o, play in parts:
        a = put(unreal.SkeletalMeshActor, 'Older_' + o.get_name(), (-3000, 0, 0), (0, 90))
        a.set_editor_property('tags', [unreal.Name('OlderFigure')])
        a.skeletal_mesh_component.set_skeletal_mesh_asset(o)
        a.skeletal_mesh_component.set_collision_profile_name('NoCollision')
        a.skeletal_mesh_component.set_animation_mode(unreal.AnimationMode.ANIMATION_SINGLE_NODE)
        data = unreal.SingleAnimationPlayData()
        for k, v in (('anim_to_play', play), ('saved_looping', True), ('saved_playing', True)):
            data.set_editor_property(k, v)
        a.skeletal_mesh_component.set_editor_property('animation_data', data)
    world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
    world.get_world_settings().set_editor_property('default_game_mode', unreal.GameModeBase.static_class())
    levels.save_current_level()
    return {'ev100': ev, 'sun_lux': day['sun_lux'], 'older_parts': {o.get_name(): skeletal.get_num_verts(o, 0) for o, _ in parts}}


report = {'people': [], 'error': None}
try:
    masters = {k: surface(ROOT + '/Materials', k) for k in ('skin', 'cloth', 'hair')}
    made = [person(w, PEOPLE, ROOT, masters) for w in json.loads((PEOPLE / 'people.json').read_text())]
    report['people'] = [told(*m) for m in made]
    parts = older() if JOB.get('older') else []
    if JOB.get('level'):
        report['level'] = level(made, parts)
except Exception:
    report['error'] = traceback.format_exc()
Path(JOB['report']).write_text(json.dumps(report, indent=1) + '\n')
unreal.log_warning('CHICAGO_PEOPLE_IMPORT ' + ('FAILED ' + report['error'] if report['error'] else f"{len(report['people'])} people"))
