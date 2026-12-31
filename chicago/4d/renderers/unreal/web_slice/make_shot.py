"""Build one-frame Movie Render Queue shots of a slice level, one for each camera.

Editor commandlet, run after import_web_slice.py:

    UnrealEditor <project>.uproject -run=pythonscript -script=<this file> -unattended -nullrhi

Environment: SLICE_DIR, SLICE_MAP (as for the import), SLICE_RES (default 1600x900).
    SLICE_VIEWS   a views.json from capture_views.mjs: one shot per view, from the web
                  still's own position, heading, up and field of view
    SLICE_CAM     "e,n,height_m,yaw_deg,pitch_deg", another view of your own (renderer
                  frame, yaw as a compass bearing)
With neither, the one shot is the slice's web camera, `Slice_WebView`.

For each it writes a level sequence and an MRQ config (deferred pass, warm-up frames, PNG)
under /Game/WebSlice/Shots, and lists them in SLICE_DIR/unreal_shots.json. run_slice.py
renders each in -game mode, which waits for shaders and texture streaming before the frame.
"""
import json
import math
import os
from pathlib import Path

import unreal

SLICE = Path(os.environ['SLICE_DIR']).resolve()
LEVEL = os.environ['SLICE_MAP']
W, H = (int(x) for x in os.environ.get('SLICE_RES', '1600x900').split('x'))
name = LEVEL.rsplit('/', 1)[-1]
folder = '/Game/WebSlice/Shots'
tools = unreal.AssetToolsHelpers.get_asset_tools()
lib = unreal.EditorAssetLibrary
levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
levels.load_level(LEVEL)

for a in actors.get_all_level_actors():      # cameras of an earlier run
    if a.get_actor_label().startswith('Slice_Shot_'):
        actors.destroy_actor(a)


def ue(v):
    """Renderer axes (x east, y up, z south) to Unreal's (x east, y south, z up), unscaled."""
    return v[0], v[2], v[1]


def camera(view, location, rotation, fov):
    cam = actors.spawn_actor_from_class(unreal.CameraActor, unreal.Vector(*location), rotation)
    cam.set_actor_label('Slice_Shot_' + view)
    cc = cam.camera_component
    cc.set_editor_property('field_of_view', fov)
    cc.set_editor_property('aspect_ratio', W / H)
    cc.set_editor_property('constrain_aspect_ratio', True)
    return cam


shots = []       # (view, camera, output directory)
if os.environ.get('SLICE_VIEWS'):
    views_file = Path(os.environ['SLICE_VIEWS']).resolve()
    for v in json.loads(views_file.read_text())['views']:
        p = v['pose']
        x, y, z = ue(p['direction'])
        rot = unreal.Rotator(pitch=math.degrees(math.atan2(z, math.hypot(x, y))), yaw=math.degrees(math.atan2(y, x)), roll=0)
        shots.append((v['view'], camera(v['view'], [c * 100 for c in ue(p['position'])], rot, p['hfovDeg']),
                      views_file.parent / v['view']))
elif os.environ.get('SLICE_CAM'):
    e, n, h, bearing, pitch = (float(v) for v in os.environ['SLICE_CAM'].split(','))
    shots.append(('own', camera('own', (e * 100, -n * 100, h * 100), unreal.Rotator(pitch=pitch, yaw=bearing - 90, roll=0), 85.6), SLICE))
else:
    shots.append(('web', next(a for a in actors.get_all_level_actors() if a.get_actor_label() == 'Slice_WebView'), SLICE))
levels.save_current_level()


def sequence(asset, cam):
    seq = tools.create_asset(asset, folder, unreal.LevelSequence, unreal.LevelSequenceFactoryNew())
    seq.set_display_rate(unreal.FrameRate(30, 1))
    seq.set_playback_start(0)
    seq.set_playback_end(1)
    binding = seq.add_possessable(cam)
    cut = seq.add_track(unreal.MovieSceneCameraCutTrack).add_section()
    cut.set_range(0, 1)
    cut.set_camera_binding_id(seq.get_binding_id(binding))
    lib.save_loaded_asset(seq)


def config(asset, directory):
    cfg = tools.create_asset(asset, folder, unreal.MoviePipelinePrimaryConfig, None)
    out = cfg.find_or_add_setting_by_class(unreal.MoviePipelineOutputSetting)
    out.output_directory = unreal.DirectoryPath(str(directory))
    out.file_name_format = 'unreal'
    out.output_resolution = unreal.IntPoint(W, H)
    out.override_existing_output = True
    out.zero_pad_frame_numbers = 0
    cfg.find_or_add_setting_by_class(unreal.MoviePipelineDeferredPassBase)
    cfg.find_or_add_setting_by_class(unreal.MoviePipelineImageSequenceOutput_PNG)
    aa = cfg.find_or_add_setting_by_class(unreal.MoviePipelineAntiAliasingSetting)
    aa.override_anti_aliasing = True
    aa.anti_aliasing_method = unreal.AntiAliasingMethod.AAM_TEMPORAL_AA
    aa.temporal_sample_count = 1
    aa.spatial_sample_count = 1
    aa.engine_warm_up_count = 90
    aa.render_warm_up_count = 90
    # Nanite takes in its detail once per engine frame, at most 128 pages. The render warm-ups
    # all fall in one engine frame, and the engine's own warm-up frames are not drawn unless
    # this says so: without it a still shows Nanite's coarsest pages, torn walls and all.
    aa.render_warm_up_frames = True
    aa.use_camera_cut_for_warm_up = False
    game = cfg.find_or_add_setting_by_class(unreal.MoviePipelineGameOverrideSetting)
    game.cinematic_quality_settings = True
    game.flush_streaming_managers = True
    game.texture_streaming = unreal.MoviePipelineTextureStreamingMethod.FULLY_LOAD
    lib.save_loaded_asset(cfg)


listing = []
for view, cam, directory in shots:
    base = f'{name}_{view}'
    for suffix in ('_Seq', '_Render'):
        if lib.does_asset_exist(f'{folder}/{base}{suffix}'):
            lib.delete_asset(f'{folder}/{base}{suffix}')
    sequence(base + '_Seq', cam)
    config(base + '_Render', directory)
    loc, rot = cam.get_actor_location(), cam.get_actor_rotation()
    listing.append({'view': view, 'sequence': f'{folder}/{base}_Seq', 'config': f'{folder}/{base}_Render',
                    'directory': str(directory), 'resolution': [W, H],
                    'camera_cm': [loc.x, loc.y, loc.z], 'yaw_deg': rot.yaw, 'pitch_deg': rot.pitch,
                    'hfov_deg': cam.camera_component.get_editor_property('field_of_view')})
(SLICE / 'unreal_shots.json').write_text(json.dumps(listing, indent=2))
unreal.log_warning('CHICAGO_SLICE_SHOTS_READY ' + json.dumps([s['view'] for s in listing]))
