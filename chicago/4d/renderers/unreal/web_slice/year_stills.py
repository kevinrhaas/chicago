"""Stills of an imported year (run_tiles.py) from the eyes the web's own stills were taken from.

    python3 year_stills.py --engine <UE> --project-dir <project> --year 1835 --views views.json --out <dir>

views.json is a list of {name, position [x, y, z], direction [x, y, z], hfov_deg}, in the web
renderer's world (x east, y up, z south, metres). Writes <out>/<name>.png. It works on a copy of
the project (a clone, so it costs no disk), so neither the level nor the project is changed: the
cameras belong to a level sequence there. Drawn by Movie Render Queue, which waits for tiles,
shaders and pictures. A mesh distance field still being built is not waited for. The first picture
of a run is thrown away: Lumen still lights it by a sky without clouds, and its shade is far too dark.
"""
import json
import math
import os
import shutil
import subprocess
import sys
from pathlib import Path

W, H = 1600, 900


def shot():
    """Inside the editor: a sequence with one frame and one camera of its own for each view."""
    import unreal
    job = json.loads(Path(os.environ['STILLS_JOB']).read_text())
    folder, tools, lib = '/Game/WebSlice/Stills', unreal.AssetToolsHelpers.get_asset_tools(), unreal.EditorAssetLibrary
    seq = tools.create_asset('Stills', folder, unreal.LevelSequence, unreal.LevelSequenceFactoryNew())
    seq.set_display_rate(unreal.FrameRate(30, 1))
    seq.set_playback_start(0)
    seq.set_playback_end(len(job['views']))
    cuts = seq.add_track(unreal.MovieSceneCameraCutTrack)
    for i, v in enumerate(job['views']):
        eye = seq.add_spawnable_from_class(unreal.CameraActor)
        cam = eye.get_object_template()
        c = cam.camera_component
        c.set_editor_property('field_of_view', v['hfov_deg'])
        c.set_editor_property('aspect_ratio', W / H)
        c.set_editor_property('constrain_aspect_ratio', True)
        (x, y, z), (dx, dy, dz) = v['position'], v['direction']
        track = eye.add_track(unreal.MovieScene3DTransformTrack)
        part = track.add_section()
        part.set_range(0, len(job['views']))
        put = [x * 100, z * 100, y * 100, 0, math.degrees(math.atan2(dy, math.hypot(dx, dz))), math.degrees(math.atan2(dz, dx)), 1, 1, 1]
        for channel, value in zip(part.get_all_channels(), put):   # place, then roll, pitch, yaw, then size
            channel.set_default(value)
        cut = cuts.add_section()
        cut.set_range(i, i + 1)
        cut.set_camera_binding_id(seq.get_binding_id(eye))
    lib.save_loaded_asset(seq)
    cfg = tools.create_asset('Stills_Render', folder, unreal.MoviePipelinePrimaryConfig, None)
    out = cfg.find_or_add_setting_by_class(unreal.MoviePipelineOutputSetting)
    out.output_directory = unreal.DirectoryPath(job['out'])
    out.file_name_format = 'still_{frame_number}'
    out.output_resolution = unreal.IntPoint(W, H)
    out.override_existing_output = True
    out.zero_pad_frame_numbers = 3
    cfg.find_or_add_setting_by_class(unreal.MoviePipelineDeferredPassBase)
    cfg.find_or_add_setting_by_class(unreal.MoviePipelineImageSequenceOutput_PNG)
    # As the walk is drawn. The older temporal kind turns a red strip a pixel or two wide on a white wall yellow (Hall of Science, 1933).
    aa = cfg.find_or_add_setting_by_class(unreal.MoviePipelineAntiAliasingSetting)
    for k, v in dict(override_anti_aliasing=True, anti_aliasing_method=unreal.AntiAliasingMethod.AAM_TSR, temporal_sample_count=1,
                     spatial_sample_count=1, engine_warm_up_count=90, render_warm_up_count=90, use_camera_cut_for_warm_up=False).items():
        aa.set_editor_property(k, v)
    game = cfg.find_or_add_setting_by_class(unreal.MoviePipelineGameOverrideSetting)
    game.cinematic_quality_settings = True
    # The detail levels and distances of a walk. The finest level everywhere hid for days that far trees stood bare in play.
    game.set_editor_property('use_lod_zero', False)
    game.set_editor_property('override_view_distance_scale', False)
    game.flush_streaming_managers = True
    game.set_editor_property('disable_hlods', False)   # what stands beyond the loaded tiles is their far form
    game.texture_streaming = unreal.MoviePipelineTextureStreamingMethod.FULLY_LOAD
    lib.save_loaded_asset(cfg)
    unreal.log_warning('CHICAGO_STILLS_READY')


def main():
    import argparse
    from measure_year import NO_MOUSE, QUIET
    ap = argparse.ArgumentParser(description=__doc__)
    for k in ('engine', 'project-dir', 'year', 'views', 'out'):
        ap.add_argument('--' + k, required=True)
    a = ap.parse_args()
    project, out = Path(a.project_dir).resolve(), Path(a.out).resolve()
    views = json.loads(Path(a.views).read_text())
    copy = project.with_name(project.name + '.stills')
    if copy.exists():
        raise SystemExit(f'{copy} is there already')
    out.mkdir(parents=True, exist_ok=True)
    try:
        subprocess.run(['cp', '-cR', str(project), str(copy)], check=True)
        (copy / 'stills.json').write_text(json.dumps({'views': views[:1] + views, 'out': str(copy / 'Stills')}))
        editor = str(Path(a.engine) / 'Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor')
        up = str(next(copy.glob('*.uproject')))
        level = f'/Game/WebSlice/{a.year}/Maps/Year{a.year}'
        for step, cmd in (('shot', ['-run=pythonscript', f'-script={Path(__file__).resolve()}', '-nullrhi']),
                          ('draw', [level, '-game', '-LevelSequence=/Game/WebSlice/Stills/Stills', '-MoviePipelineConfig=/Game/WebSlice/Stills/Stills_Render',
                                    '-windowed', f'-ResX={W}', f'-ResY={H}', '-RenderOffScreen', '-NoLoadingScreen', '-dpcvars=r.TextureStreaming=0', NO_MOUSE])):
            log = out / f'{step}-{a.year}.log'
            with open(out / f'{step}-{a.year}.out', 'w') as f:
                code = subprocess.run([editor, up, *cmd, '-unattended', '-nosplash', '-nosound', QUIET, f'-abslog={log}'],
                                      env=dict(os.environ, STILLS_JOB=str(copy / 'stills.json')), stdout=f, stderr=subprocess.STDOUT).returncode
            print(step, 'exit', code)
            if code and step == 'shot':
                raise SystemExit(f'the shot could not be made; see {log}')
        drawn = sorted((copy / 'Stills').glob('still_*.png'))
        if len(drawn) != len(views) + 1:
            raise SystemExit(f'{len(drawn)} stills for {len(views)} views and the one thrown away; see {out}')
        for v, png in zip(views, drawn[1:]):
            shutil.copy2(png, out / f"{v['name']}.png")
            print(out / f"{v['name']}.png")
    finally:
        shutil.rmtree(copy, ignore_errors=True)


if __name__ == '__main__':
    shot() if 'unreal' in sys.modules or os.environ.get('STILLS_JOB') else main()
