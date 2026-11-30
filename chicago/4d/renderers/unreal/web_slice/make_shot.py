"""Build a one-frame Movie Render Queue shot of a slice level's web camera.

Editor commandlet, run after import_web_slice.py:

    UnrealEditor <project>.uproject -run=pythonscript -script=<this file> -unattended -nullrhi

Environment: SLICE_DIR, SLICE_MAP (as for the import), SLICE_RES (default 1600x900).

Writes /Game/WebSlice/Shots/<Map>_Seq (a level sequence whose camera cut is the
`Slice_WebView` camera) and /Game/WebSlice/Shots/<Map>_Render (an MRQ config:
deferred pass, warm-up frames, PNG into SLICE_DIR). run_slice.py then renders it
in -game mode, which waits for shaders and texture streaming before the frame.
"""
import json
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

unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).load_level(LEVEL)
world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
cam = next(a for a in unreal.GameplayStatics.get_all_actors_of_class(world, unreal.CameraActor)
           if a.get_actor_label() == 'Slice_WebView')
# SLICE_CAM="e,n,height_m,yaw_deg,pitch_deg" renders another view (renderer frame,
# yaw as a compass bearing), for close looks and debugging.
if os.environ.get('SLICE_CAM'):
    e, n, h, bearing, pitch = (float(v) for v in os.environ['SLICE_CAM'].split(','))
    cam = unreal.get_editor_subsystem(unreal.EditorActorSubsystem).spawn_actor_from_class(
        unreal.CameraActor, unreal.Vector(e * 100, -n * 100, h * 100),
        unreal.Rotator(pitch=pitch, yaw=bearing - 90, roll=0))
    cam.set_actor_label('Slice_DebugView')
    cam.camera_component.set_editor_property('field_of_view', 85.6)
    unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()

for suffix in ('_Seq', '_Render'):
    if lib.does_asset_exist(f'{folder}/{name}{suffix}'):
        lib.delete_asset(f'{folder}/{name}{suffix}')

seq = tools.create_asset(f'{name}_Seq', folder, unreal.LevelSequence, unreal.LevelSequenceFactoryNew())
seq.set_display_rate(unreal.FrameRate(30, 1))
seq.set_playback_start(0)
seq.set_playback_end(1)
binding = seq.add_possessable(cam)
cut_track = seq.add_track(unreal.MovieSceneCameraCutTrack)
cut = cut_track.add_section()
cut.set_range(0, 1)
cut.set_camera_binding_id(seq.get_binding_id(binding))
lib.save_loaded_asset(seq)

cfg = tools.create_asset(f'{name}_Render', folder, unreal.MoviePipelinePrimaryConfig, None)
out = cfg.find_or_add_setting_by_class(unreal.MoviePipelineOutputSetting)
out.output_directory = unreal.DirectoryPath(str(SLICE))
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
aa.use_camera_cut_for_warm_up = False
game = cfg.find_or_add_setting_by_class(unreal.MoviePipelineGameOverrideSetting)
game.cinematic_quality_settings = True
game.flush_streaming_managers = True
game.texture_streaming = unreal.MoviePipelineTextureStreamingMethod.FULLY_LOAD
lib.save_loaded_asset(cfg)

info = {'sequence': f'{folder}/{name}_Seq', 'config': f'{folder}/{name}_Render', 'resolution': [W, H]}
(SLICE / 'unreal_shot.json').write_text(json.dumps(info, indent=2))
unreal.log('CHICAGO_SLICE_SHOT_READY ' + json.dumps(info))
