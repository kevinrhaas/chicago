"""Bring the joined people (join_people.py) into a project so that the engine's Instanced Skinned Mesh component can draw them.

Editor commandlet: UnrealEditor <project>.uproject -run=pythonscript -script=<this file> -unattended -nullrhi
The editor stopped in three of six imports, each time somewhere else, with "Array index out of bounds: 0 into an array of size 0"
and no stack; building meshes one at a time (-asyncskinnedassetcompilation=off) did not cure it. So each person is saved when they
are finished, and a second run takes up where the first one stopped: people_test.py starts the editor again until the report is there.
Environment: PEOPLE_JOB, a JSON file with `people` (join_people.py's folder), `root` (the asset folder), `report`, and for
the test level of people_test.py `level`, `ground` (a folder of assets/textures/cc0_ambientcg) and `older` with `older_glb`.

What the component needs, each of which fails without an error in the picture when it is missing:
  1  one mesh for each dress (join_people.py), with its farther levels imported onto the same skeleton;
  2  Optimize for Instancing on every level's build settings, or the movements are refused and no level ever changes;
  3  "used with instanced skinned meshes" on the materials, or a packaged app draws the grey default material;
  4  an Anim Sequence Transform Provider asset that names the mesh and its movements. Their data is made when it is cooked.
"""
import json
import os
import sys
import traceback
from pathlib import Path

import unreal

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gltf_import  # noqa: E402

JOB = json.loads(Path(os.environ['PEOPLE_JOB']).read_text())
ROOT, PEOPLE = JOB['root'], Path(JOB['people'])
lib, mel, tools = unreal.EditorAssetLibrary, unreal.MaterialEditingLibrary, unreal.AssetToolsHelpers.get_asset_tools()
skeletal = unreal.get_editor_subsystem(unreal.SkeletalMeshEditorSubsystem)
P, S = unreal.MaterialProperty, unreal.MaterialSamplerType


def surface(name, blend=unreal.BlendMode.BLEND_OPAQUE, skin=False, clip=None):
    if lib.does_asset_exist(f'{ROOT}/Materials/{name}'):
        return unreal.load_asset(f'{ROOT}/Materials/{name}')
    m = tools.create_asset(name, ROOT + '/Materials', unreal.Material, unreal.MaterialFactoryNew())
    for k, v in (('used_with_skeletal_mesh', True), ('used_with_instanced_skinned_mesh', True), ('blend_mode', blend), ('two_sided', True)):
        m.set_editor_property(k, v)
    if clip:
        m.set_editor_property('opacity_mask_clip_value', clip)
    if skin:        # as materials.py lights the slices' figures
        m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_SUBSURFACE_PROFILE)
    made = []
    for k, (param, default, kind) in enumerate((('Colour', 'T_White_srgb', S.SAMPLERTYPE_COLOR), ('Rough', 'T_White_Linear', S.SAMPLERTYPE_LINEAR_COLOR))):
        t = mel.create_material_expression(m, unreal.MaterialExpressionTextureSampleParameter2D, -600, 300 * k)
        for a, b in (('parameter_name', param), ('texture', unreal.load_asset('/InterchangeAssets/gltf/Textures/' + default)), ('sampler_type', kind)):
            t.set_editor_property(a, b)
        made.append(t)
    rough = mel.create_material_expression(m, unreal.MaterialExpressionScalarParameter, -600, 600)
    rough.set_editor_property('parameter_name', 'RoughnessFactor')
    rough.set_editor_property('default_value', 1.0)
    times = mel.create_material_expression(m, unreal.MaterialExpressionMultiply, -300, 400)
    joined = [mel.connect_material_expressions(made[1], 'G', times, 'A'), mel.connect_material_expressions(rough, '', times, 'B'),
              mel.connect_material_property(made[0], 'RGB', P.MP_BASE_COLOR), mel.connect_material_property(times, '', P.MP_ROUGHNESS)]
    if blend == unreal.BlendMode.BLEND_MASKED:
        joined.append(mel.connect_material_property(made[0], 'A', P.MP_OPACITY_MASK))
    if not all(joined):
        raise RuntimeError(f'{name} did not go together')
    mel.recompile_material(m)
    lib.save_loaded_asset(m)
    return m


def person(who, masters):
    name = who['person']
    home = f'{ROOT}/{name}'
    if lib.does_asset_exist(f'{home}/{name}_Movements'):        # made last, so this person is whole
        moves = unreal.load_asset(f'{home}/{name}_Movements')
        return moves.get_editor_property('skinned_asset'), moves
    lib.delete_directory(home)
    task = unreal.AssetImportTask()
    for k, v in (('filename', str(PEOPLE / (name + '.glb'))), ('destination_path', home), ('automated', True), ('save', True), ('options', gltf_import.options())):
        task.set_editor_property(k, v)
    tools.import_asset_tasks([task])
    got = [unreal.load_asset(p) for p in lib.list_assets(home, recursive=True, include_folder=False)]
    meshes = [o for o in got if isinstance(o, unreal.SkeletalMesh)]
    plays = {o.get_name(): o for o in got if isinstance(o, unreal.AnimSequence)}
    pictures = {o.get_name(): o for o in got if isinstance(o, unreal.Texture2D)}
    if len(meshes) != 1:
        raise RuntimeError(f'{name}: {len(meshes)} meshes came in, not one: {[o.get_name() for o in got]}')
    mesh = meshes[0]
    for level in (1, 2):
        if skeletal.import_lod(mesh, level, str(PEOPLE / f'{name}.lod{level}.glb')) != level:
            raise RuntimeError(f'{name}: level {level} did not come in')
    # Most of the cloth picture is small squares of one colour each. A streamed picture comes in at the size the nearest
    # person's map needs, which for a square is next to nothing, and then the coat takes its neighbours' colours.
    for kind in ('cloth', 'cloth_rough', 'hair'):
        pictures[f'{name}_{kind}'].set_editor_property('never_stream', True)
        lib.save_loaded_asset(pictures[f'{name}_{kind}'])
    looks = []
    for slot in mesh.get_editor_property('materials'):
        kind = str(slot.get_editor_property('material_slot_name'))
        look = tools.create_asset(f'MI_{name}_{kind}', home, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
        mel.set_material_instance_parent(look, masters[kind])
        mel.set_material_instance_texture_parameter_value(look, 'Colour', pictures[f'{name}_{kind}'])
        if kind == 'cloth':
            rough = pictures[f'{name}_cloth_rough']
            rough.set_editor_property('srgb', False)
            rough.set_editor_property('compression_settings', unreal.TextureCompressionSettings.TC_MASKS)
            lib.save_loaded_asset(rough)
            mel.set_material_instance_texture_parameter_value(look, 'Rough', rough)
        else:
            mel.set_material_instance_scalar_parameter_value(look, 'RoughnessFactor', {'skin': .68, 'hair': .65}[kind])
        mel.update_material_instance(look)
        lib.save_loaded_asset(look)
        slot.set_editor_property('material_interface', look)
        looks.append(slot)
    mesh.set_editor_property('materials', looks)
    for level in range(skeletal.get_lod_count(mesh)):
        build = skeletal.get_lod_build_settings(mesh, level)
        build.set_editor_property('optimize_for_instancing', True)
        skeletal.set_lod_build_settings(mesh, level, build)
    lib.save_loaded_asset(mesh, only_if_is_dirty=False)
    factory = unreal.TransformProviderDataFactory()
    factory.set_editor_property('provider_data_class', unreal.AnimSequenceTransformProviderData)
    moves = tools.create_asset(f'{name}_Movements', home, unreal.AnimSequenceTransformProviderData, factory)
    listed = []
    for clip in ('recorded', 'walk'):
        q = unreal.AnimSequenceTransformProviderSequence()
        q.set_editor_property('sequence', next(o for n, o in plays.items() if n.endswith('_' + clip)))      # Interchange puts the mesh's name before the clip's
        listed.append(q)
    moves.set_editor_property('skinned_asset', mesh)
    moves.set_editor_property('sequences', listed)
    lib.save_loaded_asset(moves, only_if_is_dirty=False)
    return mesh, moves


def told(mesh, moves):
    """What the saved assets hold, read back."""
    return {'person': mesh.get_name(), 'slots': [f"{s.get_editor_property('material_slot_name')}: {s.get_editor_property('material_interface').get_name()}" for s in mesh.get_editor_property('materials')],
            'levels': [{'vertices': skeletal.get_num_verts(mesh, i), 'sections': skeletal.get_num_sections(mesh, i),
                        'optimize_for_instancing': skeletal.get_lod_build_settings(mesh, i).get_editor_property('optimize_for_instancing')} for i in range(skeletal.get_lod_count(mesh))],
            'plays': [round(q.get_editor_property('sequence').get_play_length(), 3) for q in moves.get_editor_property('sequences')]}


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
    masters = {'skin': surface('M_Person_Skin', skin=True), 'cloth': surface('M_Person_Cloth'),
               'hair': surface('M_Person_Hair', unreal.BlendMode.BLEND_MASKED, clip=.25)}
    made = [person(w, masters) for w in json.loads((PEOPLE / 'people.json').read_text())]
    report['people'] = [told(*m) for m in made]
    parts = older() if JOB.get('older') else []
    if JOB.get('level'):
        report['level'] = level(made, parts)
except Exception:
    report['error'] = traceback.format_exc()
Path(JOB['report']).write_text(json.dumps(report, indent=1) + '\n')
unreal.log_warning('CHICAGO_PEOPLE_IMPORT ' + ('FAILED ' + report['error'] if report['error'] else f"{len(report['people'])} people"))
