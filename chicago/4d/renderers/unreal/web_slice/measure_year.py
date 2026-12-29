#!/usr/bin/env python3
"""Frame time and memory of one imported year, standing and on a walk (T-3910).

    slot measure python3 measure_year.py --engine <UE> --project-dir <project> --year 1871 --report <file.json>
        --walk e0,n0,z0,e1,n1,z1 [--speed 5] [--hold 100] [--frames 9000] [--res 1920x1080] [--shots]

The level runs in the editor's own -game mode, drawn off screen, with the frame cap and vertical
sync off. In a clone of the project (it costs no disk, and the project stays as it was) a camera
stands at the first point for --hold seconds and then walks to the second at --speed metres a
second; z is the height of the eyes. The engine's CSV profile has the camera's place in every
frame, so the report is cut by where the camera was: the last 20 s of standing, and the walk.
A frame over 50 ms is listed with its place and with whether tiles were loading. --frames must
last to the end of the walk, and the report says when it did not: run once under `slot heavy`
first, which also builds shaders and distance fields; `made_while_measured` must be 0 in a run whose
times count, and its two pictures must show no checked grey surface. --shots takes four pictures
on the way, for the first run only. This is not a
packaged app, which carries less and is usually quicker.

With --fields it asks another question and takes no timing: does each mesh round the spawn
have distance-field data? The import runs with fields off (run_tiles.py, NO_FIELDS), Lumen's
software tracing and distance-field shadows need them, and a missing one gives no error. The
engine lists its own atlas fifteen times, because it makes missing fields in the background
and a short run ends before the ground's are ready. --fields-off is the control: the same run as the
import's setting would leave it.
"""
import argparse, csv, ctypes, json, math, os, re, shutil, statistics, struct, subprocess, sys, threading, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from run_tiles import NO_FIELDS, QUIET  # noqa: E402


def footprint(pid):
    """The process's memory as macOS counts it, Metal's included, MB (rusage_info_v0.ri_phys_footprint); 0 elsewhere."""
    if sys.platform != 'darwin':
        return 0
    buf = (ctypes.c_uint64 * 40)()
    return buf[2 + 7] / 2**20 if ctypes.CDLL('/usr/lib/libproc.dylib').proc_pid_rusage(pid, 0, ctypes.byref(buf)) == 0 else 0


def columns(path):
    csv.field_size_limit(1 << 30)   # a frame's events, written out
    rows = list(csv.reader(open(path, newline='')))
    head = rows[0]
    body = [r for r in rows[1:] if len(r) >= len(head) - 1 and r[:3] != head[:3] and not r[0].startswith('[')]
    out = {}
    for i, name in enumerate(head):
        vals = []
        for r in body:
            try:
                vals.append(float(r[i]))
            except (ValueError, IndexError):
                pass
        if vals:
            out[name] = vals
    return out


# Off screen or not, a game on macOS takes the pointer of whoever is at the Mac.
_IN = '[/Script/Engine.InputSettings]:'
NO_MOUSE = f'-ini:Input:{_IN}DefaultViewportMouseCaptureMode=NoCapture,{_IN}DefaultViewportMouseLockMode=DoNotLock,{_IN}bCaptureMouseOnLaunch=False'


def fields(log, project, year):
    """The last list the engine printed of the meshes in its distance-field atlas, held against
    every mesh the import made (the ledger)."""
    lists = Path(log).read_text(errors='replace').split('Dumping mesh distance fields for ')[1:]
    have = {n: {'mb': float(mb), 'mips_loaded': int(mips), 'resolution': res} for mb, mips, res, n in
            re.findall(r'LogDistanceField:\s+([\d.]+)Mb, (\d+)[^,]*, (\d+x\d+x\d+), (\S+)', lists[-1] if lists else '')}
    units = json.loads((Path(project) / f'ChicagoTiles/{year}.json').read_text())['units']
    kinds, asked = {}, set()
    for u, rec in units.items():
        kind = u.split('/')[0]
        stems = {Path(f).stem for f in rec['files'] if f.startswith('Content/WebSlice')}
        if kind == 'tiles':   # its pictures and its own ground material are not meshes
            groups = [({n}, n.split('__')[0]) for n in stems if '__' in n and not n.startswith('water')]
        elif kind in ('masters', 'prototypes'):
            groups = [(stems, 'building' if kind == 'masters' else u[11:].rsplit('_', 1)[0])]
        else:
            continue
        for names, label in groups:
            k = kinds.setdefault(label, {'made': 0, 'with_field': 0, 'without': [], 'example': None})
            k['made'] += 1
            hit = sorted(names & set(have))
            asked |= set(hit)
            if hit:
                k['with_field'] += 1
                k['example'] = k['example'] or {'mesh': hit[0], **have[hit[0]]}
            elif len(k['without']) < 8:
                k['without'].append(sorted(names)[0])
    grew = [int(x.split(' ', 1)[0]) for x in lists]   # fields are made in the background: the last ones must agree
    return {'lists_printed': len(lists), 'meshes_in_each_list': grew, 'every_mesh_has_one': bool(kinds) and all(k['with_field'] == k['made'] for k in kinds.values()), 'settled': len(grew) > 2 and len(set(grew[-3:])) == 1, 'meshes_with_a_field': len(have), 'megabytes': round(sum(h['mb'] for h in have.values()), 1),
            'by_kind': dict(sorted(kinds.items())), 'not_from_the_import': sorted(set(have) - asked)[:10]}


def walk():
    """Inside the editor, in the clone: a camera that stands and then walks, started with the level."""
    import unreal
    job = json.loads(Path(os.environ['WALK_JOB']).read_text())
    unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).load_level(job['level'])
    seq = unreal.AssetToolsHelpers.get_asset_tools().create_asset('Walk', '/Game/WebSlice/Walk', unreal.LevelSequence, unreal.LevelSequenceFactoryNew())
    (e0, n0, z0), (e1, n1, z1) = job['walk'][:3], job['walk'][3:]
    hold, stop = round(job['hold'] * 30), round((job['hold'] + math.hypot(e1 - e0, n1 - n0) / job['speed']) * 30)
    seq.set_display_rate(unreal.FrameRate(30, 1))
    seq.set_playback_start(0)
    seq.set_playback_end(stop)
    eye = seq.add_spawnable_from_class(unreal.CameraActor)
    lens = eye.get_object_template().camera_component
    lens.set_editor_property('field_of_view', 85.6)
    lens.set_editor_property('constrain_aspect_ratio', False)   # else black bars, and fewer pixels than asked for
    part = eye.add_track(unreal.MovieScene3DTransformTrack).add_section()
    part.set_range(0, stop)
    yaw = math.degrees(math.atan2(-(n1 - n0), e1 - e0))
    ends = [(e0, e1), (-n0, -n1), (z0, z1)]
    for i, ch in enumerate(part.get_all_channels()[:9]):
        if i < 3:
            for t, v in ((0, ends[i][0]), (hold, ends[i][0]), (stop, ends[i][1])):
                ch.add_key(unreal.FrameNumber(t), v * 100, interpolation=unreal.MovieSceneKeyInterpolation.LINEAR)
        else:
            ch.set_default(yaw if i == 5 else 1 if i > 5 else 0)
    cut = seq.add_track(unreal.MovieSceneCameraCutTrack).add_section()
    cut.set_range(0, stop)
    cut.set_camera_binding_id(seq.get_binding_id(eye))
    unreal.EditorAssetLibrary.save_loaded_asset(seq)
    a = unreal.get_editor_subsystem(unreal.EditorActorSubsystem).spawn_actor_from_class(unreal.LevelSequenceActor, unreal.Vector(0, 0, 0))
    a.set_actor_label('Walk')
    a.set_editor_property('is_spatially_loaded', False)
    a.set_sequence(seq)
    play = a.get_editor_property('playback_settings')
    play.set_editor_property('auto_play', True)
    play.set_editor_property('pause_at_end', True)
    a.set_editor_property('playback_settings', play)
    if not unreal.EditorLoadingAndSavingUtils.save_packages([a.get_outermost(), a.get_world().get_outermost()], False):
        raise RuntimeError('the walk was not saved')
    unreal.log_warning('CHICAGO_WALK_READY')


def stretch(cols, first, last, shots=()):
    """The figures of the frames first..last, without the few round each of our own pictures:
    saving one holds the engine for up to a second, and the frames after it are empty."""
    ours = {i for f in shots for i in range(f - 1, f + 10)}
    frames = [i for i in range(first, last) if i not in ours]
    ms = sorted(cols['FrameTime'][i] for i in frames)
    pick = lambda q: round(ms[min(len(ms) - 1, int(q * len(ms)))], 2)
    med = lambda *names: next((round(statistics.median(cols[n][first:last]), 2) for n in names if any(cols.get(n, ()))), None)   # Metal counts no draws
    x, y, busy = cols['View/PosX'], cols['View/PosY'], [cols.get('LevelStreaming/' + k, []) for k in ('NumLevelsLoading', 'NumLevelsMakingVisible', 'NumLevelsMakingInvisible')]
    slow = [{'ms': round(cols['FrameTime'][i], 1), 'e': round(x[i] / 100, 1), 'n': round(-y[i] / 100, 1), 'gpu_ms': round(cols['GPUTime'][i], 1),
             'tiles_loading': any(b[max(0, i - 3):i + 2] and max(b[max(0, i - 3):i + 2]) > 0 for b in busy)} for i in frames if cols['FrameTime'][i] > 50]
    return {'frames': len(ms), 'left_out_for_our_pictures': last - first - len(frames), 'seconds': round(sum(ms) / 1000, 1), 'frame_ms': {'median': pick(.5), 'p95': pick(.95), 'p99': pick(.99), 'max': round(ms[-1], 2)},
            'over_16.7_ms_percent': round(100 * sum(v > 16.7 for v in ms) / len(ms), 1), 'over_33.3_ms_percent': round(100 * sum(v > 33.3 for v in ms) / len(ms), 1),
            'thread_ms': {'game': med('GameThreadTime'), 'render': med('RenderThreadTime'), 'gpu': med('GPUTime')},
            'draw_calls': med('RHI/DrawCalls'), 'triangles': med('RHI/PrimitivesDrawn'), 'frames_with_tiles_loading': sum(any(i < len(b) and b[i] > 0 for b in busy) for i in range(first, last)),
            'over_50_ms': {'count': len(slow), 'while_tiles_loaded': sum(h['tiles_loading'] for h in slow), 'worst': sorted(slow, key=lambda h: -h['ms'])[:12]}}


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    for a in ('engine', 'project-dir', 'year', 'report'):
        ap.add_argument('--' + a, required=True)
    ap.add_argument('--frames', type=int, default=1800)
    ap.add_argument('--res', default='1920x1080')
    ap.add_argument('--timeout', type=int, default=1500)
    ap.add_argument('--walk', type=lambda v: [float(x) for x in v.split(',')])
    ap.add_argument('--speed', type=float, default=5)
    ap.add_argument('--hold', type=float, default=100)
    ap.add_argument('--shots', action='store_true')
    ap.add_argument('--fields', action='store_true')
    ap.add_argument('--fields-off', action='store_true')
    ap.add_argument('--also', action='append', default=[], help='one more argument for the engine, such as --also=-ChicagoPlantsCheck=30')
    a = ap.parse_args()
    if bool(a.walk) == bool(a.fields):
        ap.error('one of --walk and --fields')
    project = Path(a.project_dir).resolve()
    if a.walk:
        project = project.with_name(project.name + '.walk')
        if project.exists():
            raise SystemExit(f'{project} is there already')
    try:
        run(a, project)
    finally:
        if a.walk:
            shutil.rmtree(project, ignore_errors=True)


def run(a, project):
    out = Path(a.report).resolve()
    if a.walk:
        subprocess.run(['cp', '-cR', str(Path(a.project_dir).resolve()), str(project)], check=True)
        job = {'level': f'/Game/WebSlice/{a.year}/Maps/Year{a.year}', 'walk': a.walk, 'speed': a.speed, 'hold': a.hold}
        (project / 'walk.json').write_text(json.dumps(job))
        made = subprocess.run([str(Path(a.engine) / 'Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor'), str(next(project.glob('*.uproject'))), '-run=pythonscript',
                               f'-script={Path(__file__).resolve()}', '-unattended', '-nullrhi', '-nosplash', '-nosound', QUIET, NO_FIELDS, f'-abslog={out.with_suffix(".walk.log")}'],
                              env=dict(os.environ, WALK_JOB=str(project / 'walk.json')), stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT).returncode
        if made:
            raise SystemExit(f'the walk could not be made (exit {made}); see {out.with_suffix(".walk.log")}')
    up = next(project.glob('*.uproject'))
    w, h = a.res.split('x')
    cmd = [str(Path(a.engine) / 'Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor'), str(up),
           f'/Game/WebSlice/{a.year}/Maps/Year{a.year}', '-game', '-RenderOffScreen', '-unattended', '-nosound', '-nosplash',
           f'-ResX={w}', f'-ResY={h}', '-windowed', '-ForceRes', '-NoVSync', f'-csvCaptureFrames={a.frames}', '-ExitAfterCsvProfiling',
           '-ExecCmds=t.MaxFPS 0,r.VSync 0', QUIET, NO_MOUSE, *a.also]
    if a.fields:
        cmd += ['-LogCmds=LogDistanceField Log', '-csvExecCmds=' + f'r{a.frames // 15}:r.DistanceFields.LogAtlasStats 2']
    if a.fields_off:
        cmd.append(NO_FIELDS)
    if a.walk:   # a timed run takes its two before the measured 20 s and after the walk: they show that nothing was still compiling
        at = [int(a.frames * q) for q in (.1, .4, .65, .9)] if a.shots else [6000, a.frames - 200]
        cmd.append('-csvExecCmds=' + ','.join(f'{f}:HighResShot 1' for f in at))
    log = project / f"Saved/{'fields' if a.fields else 'measure'}-{a.year}{'-off' if a.fields_off else ''}.log"
    log.parent.mkdir(parents=True, exist_ok=True)
    # In -game mode the engine keeps its log and profiles in the user's Library, for every project at once.
    if a.walk:
        log = out.with_suffix('.log')
    log.unlink(missing_ok=True)
    cmd.append(f'-abslog={log}')
    t0, peak, last = time.time(), 0, []
    with open(log.with_suffix('.out'), 'w') as f:
        p = subprocess.Popen(cmd, stdout=f, stderr=subprocess.STDOUT)
        stop = threading.Timer(a.timeout, p.kill)   # a plain kill counts as a crash and starts a reporter
        stop.start()
        while p.poll() is None:
            mb = footprint(p.pid)
            peak = max(peak, mb)
            if mb:
                last = (last + [mb])[-10:]
            time.sleep(1)
        stop.cancel()
    said = re.findall(r'Writing CSV to file : (.*\.csv)', log.read_text(errors='replace')) if log.is_file() else []
    profile = Path('/Users', said[-1].split('/../')[-1].lstrip('./')) if said else None
    if not profile or not profile.is_file():
        raise SystemExit(f'no profile was written (exit {p.returncode}); see {log}')
    if a.fields:
        rep = {'year': a.year, 'fields': 'off, as in an import' if a.fields_off else "the project's own setting", **fields(log, project, a.year), 'exit': p.returncode, 'seconds': round(time.time() - t0, 1)}
        Path(a.report).write_text(json.dumps(rep, indent=1) + '\n')
        return print(json.dumps(rep))
    cols = columns(profile)
    x, y, ms = cols['View/PosX'], cols['View/PosY'], cols['FrameTime']
    (e0, n0, _), (e1, n1, _) = a.walk[:3], a.walk[3:]
    far = lambda i, e, n: math.hypot(x[i] / 100 - e, -y[i] / 100 - n)
    there = [i for i in range(len(ms)) if far(i, e0, n0) < .05]
    if not there or there[-1] + 1 >= len(ms):
        raise SystemExit(f'the camera never walked from {e0}, {n0} in {len(ms)} frames, {sum(ms) / 1000:.0f} s; see {log}')
    go = there[-1] + 1
    stop = next((i for i in range(go, len(ms)) if far(i, e1, n1) < .05), len(ms))
    t, still = 0, go
    while still > there[0] and t < 20000:
        still -= 1
        t += ms[still]
    text = log.read_text(errors='replace')
    shots = [Path(q) for q in re.findall(r'High resolution screenshot saved as (.*\.png)', text)]   # in the user's Library too
    drawn = {struct.unpack('>II', q.read_bytes()[16:24]) for q in shots if q.is_file()}
    for i, q in enumerate(q for q in shots if q.is_file()):
        shutil.move(q, out.with_name(f'{out.stem}-{i + 1}.png'))
    maps = cols.get('Shaders/NumShaderMaps') or [0] * len(ms)
    grown = lambda i, j: round(maps[j - 1] - maps[i])   # a checked grey surface is one whose shaders are still being made
    # The log's clock against the frames': the capture's end is a line of the log.
    clock = lambda t: sum(float(x) * k for x, k in zip(re.split('[.:]', t), (3600, 60, 1, .001)))
    ended = re.search(r'\[[\d.]+-([\d.:]+)\]\[[ \d]+\]LogCsvProfiler: Display: (?:Metadata set : csvmaxfilebytes|Capture Ended)', text)
    began = clock(ended[1]) - sum(ms) / 1000 if ended else 0
    span = [began + sum(ms[:i]) / 1000 for i in (still, stop)]
    built = sum(span[0] <= clock(t) <= span[1] for t in re.findall(r'\[[\d.]+-([\d.:]+)\]\[[ \d]+\]\S+ Finished distance field build', text))
    crossed = {(math.floor(x[i] / 20000), math.floor(-y[i] / 20000)) for i in range(go, stop)}
    rep = {'year': a.year, 'at': time.strftime('%FT%T%z'), 'how': 'editor binary in -game mode, off screen, no frame cap; not a packaged app',
           'resolution_asked': a.res, 'pictures_are': [f'{x}x{y}' for x, y in sorted(drawn)] or 'none taken', 'walk': {'from': a.walk[:3], 'to': a.walk[3:], 'metres_a_second': a.speed, 'tiles_walked_through': len(crossed), 'reached_the_end': stop < len(ms)},
           'standing': stretch(cols, still, go, at), 'walking': stretch(cols, go, stop, at),
           'memory_mb': {'footprint_peak': round(peak), 'footprint_at_end': round(statistics.median(last)) if last else None,
                         'engine_physical_standing': round(statistics.median(cols['PhysicalUsedMB'][still:go])), 'engine_physical_walking_peak': round(max(cols['PhysicalUsedMB'][go:stop]))},
           'made_while_measured': {'distance_fields': built, 'distance_fields_in_the_whole_run': text.count('Finished distance field build'), 'shader_maps_standing': grown(still, go), 'shader_maps_walking': grown(go, stop)},
           'frames_captured': len(ms), 'frames_needed_at_this_pace': round(stop * 1.1), 'exit': p.returncode, 'seconds': round(time.time() - t0, 1), 'profile': profile.name}
    Path(a.report).write_text(json.dumps(rep, indent=1) + '\n')
    print(json.dumps(rep))


if __name__ == '__main__':
    walk() if os.environ.get('WALK_JOB') else main()
