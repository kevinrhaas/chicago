"""Stand the slice's figures in the level as skinned, animated actors (T-3909).

Editor commandlet, after import_web_slice.py:

    UnrealEditor <project>.uproject -run=pythonscript -script=<this file> -unattended -nullrhi

Environment: SLICE_DIR (figures.json and figures/*.glb from export_web_slice.mjs), SLICE_MAP.

Each figure GLB (a portable-humans body with its skeleton, the `recorded` clip of what
the web drew for a few seconds, and its idle and walk clips) imports through
Interchange as skeletal meshes on one skeleton, plus animation sequences. For each
part a SkeletalMeshActor stands where the web stands the figure and loops the
recorded clip (or the web's own clip when nothing was recorded), from the phase the
web gave it, so a crowd is not in step.
"""
import json
import math
import os
import sys
from pathlib import Path

import unreal

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gltf_import  # noqa: E402

SLICE = Path(os.environ['SLICE_DIR']).resolve()
LEVEL = os.environ['SLICE_MAP']
year = json.loads((SLICE / 'export.json').read_text())['year']
figures = json.loads((SLICE / 'figures.json').read_text())['figures'] if (SLICE / 'figures.json').exists() else []
tools = unreal.AssetToolsHelpers.get_asset_tools()
actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
lib = unreal.EditorAssetLibrary
levels.load_level(LEVEL)
report = {'placed': [], 'failed': []}

for a in actors.get_all_level_actors():
    if 'Figure' in [str(t) for t in a.get_editor_property('tags')]:
        actors.destroy_actor(a)

for f in figures:
    src = SLICE / f['file']
    dest = f'/Game/WebSlice/{year}/figures/{src.stem}'
    task = unreal.AssetImportTask()
    task.filename = str(src)
    task.destination_path = dest
    task.automated = True
    task.save = True
    task.replace_existing = True
    task.options = gltf_import.options()
    tools.import_asset_tasks([task])
    objs = [unreal.load_asset(p) for p in lib.list_assets(dest, recursive=True, include_folder=False)]
    meshes = [o for o in objs if isinstance(o, unreal.SkeletalMesh)]
    anims = {o.get_name().lower(): o for o in objs if isinstance(o, unreal.AnimSequence)}
    if not meshes:
        report['failed'].append({'id': f['id'], 'why': 'no skeletal mesh imported'})
        continue
    want = (f.get('clip') or 'idle').lower()
    anim = next((a for n, a in anims.items() if want in n), None) or next(iter(anims.values()), None)
    m = f['matrix']
    loc = unreal.Vector(m[12] * 100, m[14] * 100, m[13] * 100)
    rot = unreal.Rotator(pitch=0, yaw=-math.degrees(math.atan2(m[8], m[0])), roll=0)
    for mesh in meshes:
        actor = actors.spawn_actor_from_class(unreal.SkeletalMeshActor, loc, rot)
        actor.set_actor_label(f"figure__{f['id']}__{mesh.get_name()}")
        actor.set_folder_path(unreal.Name('WebSlice/figures'))
        actor.set_editor_property('tags', [unreal.Name('Chicago4D'), unreal.Name('Figure'), unreal.Name(f['id'])])
        comp = actor.skeletal_mesh_component
        comp.set_skeletal_mesh_asset(mesh)
        comp.set_collision_profile_name('NoCollision')
        if anim:
            comp.set_animation_mode(unreal.AnimationMode.ANIMATION_SINGLE_NODE)
            play = unreal.SingleAnimationPlayData()
            play.set_editor_property('anim_to_play', anim)
            play.set_editor_property('saved_looping', True)
            play.set_editor_property('saved_playing', True)
            play.set_editor_property('saved_position', float(f.get('phase') or 0) * anim.get_play_length())
            comp.set_editor_property('animation_data', play)
    report['placed'].append({'id': f['id'], 'meshes': len(meshes), 'clip': anim.get_name() if anim else None})

levels.save_current_level()
(SLICE / 'unreal_figures.json').write_text(json.dumps(report, indent=2))
unreal.log_warning('CHICAGO_SLICE_FIGURES ' + json.dumps({'placed': len(report['placed']), 'failed': len(report['failed'])}))
