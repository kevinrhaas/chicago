"""Import one web-slice export (export_web_slice.mjs) into a new Unreal level.

Run inside the editor as a commandlet:

    UnrealEditor <project>.uproject -run=pythonscript \
        -script=<this file> -unattended -nullrhi -nosplash

Environment:
    SLICE_DIR   directory holding <layer>.glb files and export.json
    SLICE_MAP   level to create, e.g. /Game/WebSlice/Maps/Slice1835
    CHICAGO_SOURCE   chicago/4d of a checkout, for Scripts/ground_contact.py

Every GLB is in renderer world space (x east, y up, z = -north, metres), so each
imported static mesh is placed at the origin. Interchange converts glTF to Unreal
as (x, z, y) * 100: X east, Y south, Z up, centimetres, the same frame the native
1835 adapter (Scripts/import_scene.py) uses for (e*100, -n*100, h*100).

The camera, sun and sky are set from the export's stamp, so a render of the
level frames the same view as the web still (`web.jpg`).
"""
import json
import math
import os
import sys
from pathlib import Path

import unreal

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gltf_import  # noqa: E402
sys.path.insert(0, str(Path(os.environ['CHICAGO_SOURCE']).resolve() / 'renderers/unreal/Scripts'))
import ground_contact  # noqa: E402

SLICE = Path(os.environ['SLICE_DIR']).resolve()
LEVEL = os.environ.get('SLICE_MAP', '/Game/WebSlice/Maps/Slice')
stamp = json.loads((SLICE / 'export.json').read_text())
year = stamp['year']
report = {'slice': str(SLICE), 'level': LEVEL, 'year': year, 'layers': [], 'errors': []}

levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
tools = unreal.AssetToolsHelpers.get_asset_tools()

# A re-import replaces its own level (and, below, its own layer folders), nothing else.
if unreal.EditorAssetLibrary.does_asset_exist(LEVEL):
    unreal.EditorAssetLibrary.delete_asset(LEVEL)
# Layers a walker stands on or is stopped by (the rest are visual only for now).
WALKABLE = {'terrain', 'streets', 'street-grid', 'frontage', 'wharves', 'working_bank', 'yard-ground', 'enclosures'}

if not levels.new_level(LEVEL):
    raise RuntimeError('Cannot create level ' + LEVEL)


def to_ue(v):
    """Renderer world metres -> Unreal centimetres (Interchange's glTF mapping)."""
    return unreal.Vector(v[0] * 100, v[2] * 100, v[1] * 100)


def rotator_for(direction):
    """Unreal rotator whose forward axis points along a renderer-world direction."""
    x, y, z = direction[0], direction[2], direction[1]
    yaw = math.degrees(math.atan2(y, x))
    pitch = math.degrees(math.atan2(z, math.hypot(x, y)))
    return unreal.Rotator(pitch=pitch, yaw=yaw, roll=0)


for glb in sorted(SLICE.glob('*.glb')):
    layer = glb.stem
    dest = f'/Game/WebSlice/{year}/{layer}'
    if unreal.EditorAssetLibrary.does_directory_exist(dest):
        unreal.EditorAssetLibrary.delete_directory(dest)
    task = unreal.AssetImportTask()
    source, turned = glb, 0
    if layer in WALKABLE:
        # The streets are wound face down, and the walker slides over a face that points down: a copy
        # with those faces turned up is imported. The check below still reads the exported layer.
        data, turned = ground_contact.floors_up(glb)
        source = SLICE / 'turned' / glb.name
        source.parent.mkdir(exist_ok=True)
        source.write_bytes(data)
    task.filename = str(source)
    task.destination_path = dest
    task.automated = True
    task.save = True
    task.replace_existing = True
    task.options = gltf_import.options()
    try:
        tools.import_asset_tasks([task])
        objects = [unreal.load_asset(p) for p in task.get_editor_property('imported_object_paths')]
    except Exception as exc:  # keep going: one bad layer should not hide the rest
        report['errors'].append({'layer': layer, 'error': str(exc)})
        unreal.log_error(f'CHICAGO_SLICE import failed {layer}: {exc}')
        continue
    # The task reports top-level results only; the layer's folder holds every asset.
    objects = [unreal.load_asset(p) for p in unreal.EditorAssetLibrary.list_assets(dest, recursive=True, include_folder=False)]
    gltf_import.require_complete(glb, objects)
    meshes = [o for o in objects if isinstance(o, unreal.StaticMesh)]
    if not meshes:
        report['errors'].append({'layer': layer, 'error': 'no static mesh imported'})
        continue
    # Interchange builds Nanite by default. On this Mac's render path Nanite drew its
    # coarse fallback meshes instead (bare stick trees, torn window reveals), so the
    # slice keeps ordinary meshes.
    for mesh in meshes:
        ns = mesh.get_editor_property('nanite_settings')
        if ns.get_editor_property('enabled'):
            ns.set_editor_property('enabled', False)
            mesh.set_editor_property('nanite_settings', ns)
            unreal.EditorAssetLibrary.save_loaded_asset(mesh, only_if_is_dirty=False)
    folder = unreal.Name(f'WebSlice/{layer}')
    for mesh in meshes:
        actor = actors.spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(0, 0, 0))
        actor.set_actor_label(f'{layer}__{mesh.get_name()}')
        actor.set_folder_path(folder)
        comp = actor.static_mesh_component
        comp.set_static_mesh(mesh)
        # Visual slice: the ground and streets block a walker later; nothing needs it for a still.
        walkable = layer in WALKABLE
        comp.set_collision_profile_name('BlockAll' if walkable else 'NoCollision')
        if walkable:
            # A walker stands on the surface itself: collide with the render triangles.
            body = mesh.get_editor_property('body_setup')
            if body:
                body.set_editor_property('collision_trace_flag', unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
                body.set_editor_property('double_sided_geometry', True)   # the layers' materials draw both sides too
                unreal.EditorAssetLibrary.save_loaded_asset(mesh, only_if_is_dirty=False)
        actor.set_editor_property('tags', [unreal.Name('Chicago4D'), unreal.Name('WebSlice'), unreal.Name(layer)])
    report['layers'].append({'layer': layer, 'static_meshes': len(meshes), 'floors_turned_up': turned,
                             'materials': len([o for o in objects if isinstance(o, unreal.MaterialInterface)]),
                             'textures': len([o for o in objects if isinstance(o, unreal.Texture)])})
    unreal.log(f'CHICAGO_SLICE imported {layer}: {len(meshes)} meshes')

# The ground's colour tile, laid over the baked ground as detail by materials.py.
gd = stamp.get('ground_detail')
if gd and (SLICE / gd['file']).exists():
    t = unreal.AssetImportTask()
    t.filename = str(SLICE / gd['file'])
    t.destination_path = f'/Game/WebSlice/{year}/ground_detail'
    t.automated = True
    t.save = True
    t.replace_existing = True
    tools.import_asset_tasks([t])

# Daylight from the web scene's own sun.
sun_dir = stamp['pose'].get('sun') or [0.3, 0.8, 0.5]   # renderer: toward the sun
sun = actors.spawn_actor_from_class(unreal.DirectionalLight, unreal.Vector(0, 0, 10000),
                                    rotator_for([-sun_dir[0], -sun_dir[1], -sun_dir[2]]))
sun.set_actor_label('Slice_Sun')
light = sun.light_component
light.set_mobility(unreal.ComponentMobility.MOVABLE)
# Physical daylight: a clear-sky sun of about 75,000 lux, with exposure held at
# EV100 12.5-14.5 below (a camera's range from shaded street to open sun), so shade reads as deep as it does outdoors instead of
# auto-exposure lifting it.
light.set_intensity(75000.0)
light.set_editor_property('light_source_angle', 0.53)
light.set_editor_property('atmosphere_sun_light', True)
actors.spawn_actor_from_class(unreal.SkyAtmosphere, unreal.Vector(0, 0, 0)).set_actor_label('Slice_Sky')
fill = actors.spawn_actor_from_class(unreal.SkyLight, unreal.Vector(0, 0, 1000))
fill.set_actor_label('Slice_SkyLight')
fill.light_component.set_mobility(unreal.ComponentMobility.MOVABLE)
fill.light_component.set_editor_property('real_time_capture', True)
actors.spawn_actor_from_class(unreal.VolumetricCloud, unreal.Vector(0, 0, 0)).set_actor_label('Slice_Clouds')
fog = actors.spawn_actor_from_class(unreal.ExponentialHeightFog, unreal.Vector(0, 0, 0))
fog.set_actor_label('Slice_Haze')
fog.component.set_editor_property('fog_density', 0.0015)
post = actors.spawn_actor_from_class(unreal.PostProcessVolume, unreal.Vector(0, 0, 0))
post.set_actor_label('Slice_Exposure')
post.set_editor_property('unbound', True)
pp = post.get_editor_property('settings')
for k, v in (('override_auto_exposure_method', True), ('auto_exposure_method', unreal.AutoExposureMethod.AEM_HISTOGRAM),
             ('override_auto_exposure_min_brightness', True), ('auto_exposure_min_brightness', 12.5),
             ('override_auto_exposure_max_brightness', True), ('auto_exposure_max_brightness', 14.5),
             ('override_auto_exposure_bias', True), ('auto_exposure_bias', 0.0)):
    pp.set_editor_property(k, v)
post.set_editor_property('settings', pp)

# The web still's camera: same position, heading and horizontal field of view.
pose = stamp['pose']
cam = actors.spawn_actor_from_class(unreal.CameraActor, to_ue(pose['position']), rotator_for(pose['direction']))
cam.set_actor_label('Slice_WebView')
cc = cam.camera_component
cc.set_editor_property('field_of_view', pose['hfovDeg'])
cc.set_editor_property('aspect_ratio', pose['aspect'])
cc.set_editor_property('constrain_aspect_ratio', True)
start = actors.spawn_actor_from_class(unreal.PlayerStart, to_ue(pose['position']), rotator_for(pose['direction']))
start.set_actor_label('Slice_Start')

# Played as a game (build_slice_app.py), the level names the native walker's game mode.
if os.environ.get('SLICE_GAME_MODE'):
    gm = unreal.load_class(None, os.environ['SLICE_GAME_MODE'])
    unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world().get_world_settings().set_editor_property('default_game_mode', gm)
levels.save_current_level()
report['camera_cm'] = [cam.get_actor_location().x, cam.get_actor_location().y, cam.get_actor_location().z]
(SLICE / 'unreal_import.json').write_text(json.dumps(report, indent=2))
unreal.log('CHICAGO_SLICE_COMPLETE ' + json.dumps({'layers': len(report['layers']), 'errors': len(report['errors'])}))
