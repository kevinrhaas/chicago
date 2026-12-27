"""Stand the committed full-detail building masters in a slice level, where the web stands them.

Editor commandlet, after import_web_slice.py:

    UnrealEditor <project>.uproject -run=pythonscript -script=<this file> -unattended -nullrhi

Environment:
    SLICE_DIR        export directory (structures.json from export_web_slice.mjs)
    SLICE_MAP        the slice level
    CHICAGO_SOURCE   chicago/4d of a checkout (its assets/gltf holds the masters)

The web draws lighter derivatives of each building, batched; the masters under
assets/gltf are the full-detail Blender exports. Each master is imported once into
/Game/WebSlice/Masters (Nanite off: on this Mac it drew coarse fallbacks) and placed with the web's own placement matrix
(buildings.js matrixOf: ground fit, bearing). The web's batched `structures` layer
is then hidden in the level, so the two never draw over each other.
"""
import json
import math
import os
from pathlib import Path

import unreal

SLICE = Path(os.environ['SLICE_DIR']).resolve()
LEVEL = os.environ['SLICE_MAP']
SOURCE = Path(os.environ['CHICAGO_SOURCE']).resolve()
tools = unreal.AssetToolsHelpers.get_asset_tools()
actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
lib = unreal.EditorAssetLibrary

levels.load_level(LEVEL)
entries = json.loads((SLICE / 'structures.json').read_text())['structures']
report = {'placed': [], 'missing': [], 'nanite_meshes': 0}

# Hide the web's batched copies; keep them in the level for comparison.
for a in actors.get_all_level_actors():
    tags = [str(t) for t in a.get_editor_property('tags')]
    if 'WebSlice' in tags and 'structures' in tags:
        a.set_actor_hidden_in_game(True)
        a.set_is_temporarily_hidden_in_editor(True)
        a.static_mesh_component.set_visibility(False)

for e in entries:
    src = SOURCE / 'assets' / e['asset']
    if not src.exists():
        report['missing'].append(e['id'])
        continue
    dest = '/Game/WebSlice/Masters/' + src.stem.replace('.', '_')
    paths = lib.list_assets(dest, recursive=True, include_folder=False) if lib.does_directory_exist(dest) else []
    if not paths:
        task = unreal.AssetImportTask()
        task.filename = str(src)
        task.destination_path = dest
        task.automated = True
        task.save = True
        tools.import_asset_tasks([task])
        paths = lib.list_assets(dest, recursive=True, include_folder=False)
        for p in paths:
            o = unreal.load_asset(p)
            if isinstance(o, unreal.StaticMesh):
                ns = o.get_editor_property('nanite_settings')
                ns.set_editor_property('enabled', False)  # Nanite drew coarse fallback meshes on this Mac (torn reveals); off
                o.set_editor_property('nanite_settings', ns)
                body = o.get_editor_property('body_setup')
                if body:
                    body.set_editor_property('collision_trace_flag', unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
                    body.set_editor_property('double_sided_geometry', True)  # bridge decks face down (T-1360)
                lib.save_loaded_asset(o, only_if_is_dirty=False)
                report['nanite_meshes'] += 1
    meshes = [m for m in (unreal.load_asset(p) for p in paths) if isinstance(m, unreal.StaticMesh)]
    m = e['matrix']                      # column-major, renderer world (x east, y up, z south)
    theta = math.atan2(m[8], m[0])       # three yaw about +Y
    loc = unreal.Vector(m[12] * 100, m[14] * 100, m[13] * 100)
    rot = unreal.Rotator(pitch=0, yaw=-math.degrees(theta), roll=0)
    for mesh in meshes:
        actor = actors.spawn_actor_from_class(unreal.StaticMeshActor, loc, rot)
        actor.set_actor_label(f"{e['id']}__{mesh.get_name()}")
        actor.set_folder_path(unreal.Name('Masters'))
        actor.static_mesh_component.set_static_mesh(mesh)
        actor.set_editor_property('tags', [unreal.Name('Chicago4D'), unreal.Name('Master'), unreal.Name(e['id'])])
    report['placed'].append({'id': e['id'], 'meshes': len(meshes)})

levels.save_current_level()
(SLICE / 'unreal_masters.json').write_text(json.dumps(report, indent=2))
unreal.log_warning('CHICAGO_SLICE_MASTERS ' + json.dumps({'placed': len(report['placed']), 'missing': len(report['missing'])}))
