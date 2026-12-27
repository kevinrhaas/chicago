"""Set an imported slice's light by its hour, and leave out the streets' doubled strips.

Editor commandlet, after import_web_slice.py (and import_masters.py):

    UnrealEditor <project>.uproject -run=pythonscript -script=<this file> -unattended -nullrhi

Environment:
    SLICE_DIR        export directory (export.json; seams.json from seams.py)
    SLICE_MAP        the slice level
    SLICE_QUALITY    'shot' raises Lumen's quality for a still; anything else leaves the
                     project's own (a walked app has a frame to keep)
    SLICE_EV_OFFSET  stops added to the exposure (default 0)
    SLICE_SHADE      how much of the shade's depth is kept, 1 all of it (default 0.6): an eye
                     sees into an elm's shade that one exposure for the whole frame leaves black
    SLICE_NANITE     'all' also lets Nanite draw the web's own layers (trees, streets)

The import places a sun of one brightness and one exposure range. Here both follow the
sun's height, which the stamp has from the scene's own date and hour (slice_rules.daylight),
and local exposure holds the walks and the elm shade in one frame as an eye does.
"""
import json
import os
import sys
from pathlib import Path

import unreal

sys.path.insert(0, str(Path(__file__).resolve().parent))
import slice_rules as rules  # noqa: E402

SLICE = Path(os.environ['SLICE_DIR']).resolve()
stamp = json.loads((SLICE / 'export.json').read_text())
lib = unreal.EditorAssetLibrary
levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
levels.load_level(os.environ['SLICE_MAP'])
actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors()
by_label = {a.get_actor_label(): a for a in actors}

elevation = rules.sun_elevation(stamp['pose'])
day = rules.daylight(elevation, float(os.environ.get('SLICE_EV_OFFSET', '0')))
report = {'sun_elevation_deg': round(elevation, 2), 'daylight': day, 'seams_hidden': [], 'contact_patches_hidden': [], 'nanite_layers': 0}

by_label['Slice_Sun'].light_component.set_intensity(day['sun_lux'])

wanted = {'auto_exposure_method': unreal.AutoExposureMethod.AEM_HISTOGRAM,
          'auto_exposure_min_brightness': day['ev100_min'], 'auto_exposure_max_brightness': day['ev100_max'],
          'auto_exposure_bias': 0.0,
          'local_exposure_highlight_contrast_scale': 0.8, 'local_exposure_shadow_contrast_scale': float(os.environ.get('SLICE_SHADE', '0.6'))}
if os.environ.get('SLICE_QUALITY') == 'shot':
    wanted.update(lumen_scene_lighting_quality=2.0, lumen_scene_detail=2.0,
                  lumen_final_gather_quality=2.0, lumen_reflection_quality=2.0)
post = by_label['Slice_Exposure']
pp = post.get_editor_property('settings')
for key, value in wanted.items():
    pp.set_editor_property('override_' + key, True)
    pp.set_editor_property(key, value)
post.set_editor_property('settings', pp)

seam_file = SLICE / 'seams.json'
seams = json.loads(seam_file.read_text()) if seam_file.exists() else {}
for layer, strips in seams.items():
    endings = {f"__{s['mesh']}" for s in strips}
    for a in actors:
        if layer not in [str(t) for t in a.get_editor_property('tags')]:
            continue
        # The importer names each mesh <layer>__<material>__<its index in the GLB>.
        if '__' + a.get_actor_label().rsplit('__', 1)[-1] in endings:
            a.set_actor_hidden_in_game(True)
            a.static_mesh_component.set_visibility(False)
            a.static_mesh_component.set_collision_profile_name('NoCollision')
            report['seams_hidden'].append(a.get_actor_label())
missing = sum(len(s) for s in seams.values()) - len(report['seams_hidden'])
if missing:
    raise RuntimeError(f'{missing} seam strips named in seams.json are not in the level')

for a in actors:
    if rules.is_contact_patch(a.get_actor_label()):
        a.set_actor_hidden_in_game(True)
        a.static_mesh_component.set_visibility(False)
        a.static_mesh_component.set_collision_profile_name('NoCollision')
        report['contact_patches_hidden'].append(a.get_actor_label())

if os.environ.get('SLICE_NANITE') == 'all':
    from import_masters import set_nanite
    for mesh in {a.static_mesh_component.static_mesh for a in actors
                 if 'WebSlice' in [str(t) for t in a.get_editor_property('tags')]
                 and 'structures' not in [str(t) for t in a.get_editor_property('tags')]}:
        report['nanite_layers'] += bool(set_nanite(mesh, True))

levels.save_current_level()
(SLICE / 'unreal_dress.json').write_text(json.dumps(report, indent=2))
unreal.log_warning('CHICAGO_SLICE_DRESSED ' + json.dumps(report))
