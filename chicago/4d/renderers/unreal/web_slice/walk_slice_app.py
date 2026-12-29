#!/usr/bin/env python3
"""Walk a packaged slice app along a named route, time it, and optionally film it (T-3908).

    python3 walk_slice_app.py --app <Chicago4D.app> --route routes/glessner_door_to_stable.1904.txt \
        --out <new dir> [--film]

The timed run is the real one: uncapped, real time, 1600x900 off screen, no keyboard or mouse taken.
--film walks the same route again at a fixed 24 frames a second of town time and saves every frame,
so the film is smooth however long a frame takes to draw; it is never used for the frame time.
The packaged app is sandboxed and can save nothing here, so the film is made with a throwaway copy
of it signed without the sandbox: the same binary and the same cooked town. The copy is deleted.
Writes walk.json (result, waypoints, distances, frame times, the Mac), the raw logs and walk.mp4.
Exit 0 only when every walk passed and the app shows the route's own year, with that year's places on its map.
"""
import argparse
import json
import os
from pathlib import Path
import platform
import plistlib
import re
import shutil
import subprocess
import sys
import time

from check_walk_route import fixed_fps, inline
from measure_year import footprint

HERE = Path(__file__).resolve().parent
RES = (1600, 900)
FILM_RES, FILM_FPS = (1280, 720), 24          # each frame is a PNG the app writes: about 5 a second at 1600x900


def fields(line):
    return dict(re.findall(r'(\w+)=(\S+)', line))


def parse_log(text):
    """What the walker said. Nothing found is a failed walk, never a passed one."""
    lines = [l.split('LogTemp: Display: ', 1)[-1].strip() for l in text.splitlines() if 'CHICAGO_WALK' in l]
    out = {'result': 'FAIL no result line: the app did not finish the walk', 'waypoints': [], 'positions': [], 'long_frames': []}
    for l in lines:
        if l.startswith('CHICAGO_WALK_TEST_RESULT '):
            out['result'] = l.split(' ', 1)[1]
        elif l.startswith('CHICAGO_WALK_WAYPOINT '):
            f = fields(l)
            out['waypoints'].append({'name': l.split()[2], **{k: float(f[k]) for k in ('e', 'n', 'z', 'seconds', 'walked')}})
        elif l.startswith('CHICAGO_WALK_AT '):
            f = fields(l)
            out['positions'].append([float(f[k]) for k in ('second', 'e', 'n', 'z', 'walked', 'speed', 'frame_ms')])
        elif l.startswith('CHICAGO_WALK_LONG_FRAME '):      # over 40 ms: when, where, and how far from the edge of a 200 m tile
            f = {k: float(v) for k, v in fields(l).items()}
            out['long_frames'].append({**f, 'to_tile_edge_m': round(min(min(f[k] % 200, 200 - f[k] % 200) for k in 'en'), 1)})
        elif l.startswith('CHICAGO_WALK_FRAMES '):
            out['frames'] = {k: float(v) for k, v in fields(l).items()}
        elif l.startswith('CHICAGO_WALK_ROUTE_SUMMARY '):
            f = fields(l)
            out['summary'] = {k: (v if k == 'reached' else float(v)) for k, v in f.items()}
        elif l.startswith('CHICAGO_WALK_ROUTE '):
            out['route'] = fields(l)
    out['passed'] = out['result'] == 'PASS'
    return out


def crash_settings_missing(text):
    """The settings against the engine's crash that a packaged app did not start with: the last value it says it set counts."""
    said = dict(re.findall(r'Set CVar \[\[([\w.]+):([^\]\s]*)', text))
    return [k for k, v in CRASH_SETTINGS.items() if said.get(k) != v]


def route_year(route):
    """The scene a route belongs to, by its file's name: x.1904.txt, x.year-1893_downtown.txt."""
    named = re.search(r'\.(?:year-)?(\d{4}(?:_[a-z]+)?)\.txt$', route.name)
    return named.group(1) if named else None


def wrong_year(text, year, web_has_places):
    """Why the app does not show the year it is walked for: what it says it read when the map would open."""
    said = [fields(l) for l in text.splitlines() if 'CHICAGO_PLACES level=' in l]
    if not said:
        return 'the app does not say which year it shows'
    last = said[-1]
    if (last.get('scene'), last.get('shown')) != (year, year[:4]):
        return f"the app shows {last.get('shown', 'no year')} and has the places of {last.get('scene', 'no year')}, not of {year}"
    return f'the map has no places, and the web has some in {year}' if web_has_places and not int(last.get('places', 0)) else ''


def the_mac():
    def sysctl(k):
        return subprocess.run(['sysctl', '-n', k], capture_output=True, text=True).stdout.strip()
    return {'chip': sysctl('machdep.cpu.brand_string'), 'memory_gb': round(int(sysctl('hw.memsize') or 0) / 2 ** 30),
            'macos': platform.mac_ver()[0], 'load_average_1m': round(os.getloadavg()[0], 1)}


STARTUP_CRASHES = []
# On macOS -RenderOffScreen still takes the real pointer from whoever is at the Mac (2026-12-26), so
# every unattended run passes this and says when the app captures the mouse all the same.
NO_MOUSE = ('-ini:Input:[/Script/Engine.InputSettings]:DefaultViewportMouseCaptureMode=NoCapture,'
            '[/Script/Engine.InputSettings]:DefaultViewportMouseLockMode=DoNotLock,'
            '[/Script/Engine.InputSettings]:bCaptureMouseOnLaunch=False')
# Without these two the engine can crash in play (Config/DefaultEngine.ini says why). It writes every setting it reads to its log.
CRASH_SETTINGS = {'r.RDG.ParallelDestruction': '0', 'r.RDG.ParallelExecute': '1'}
MOUSE_TAKEN = 'HighPrecisionMouseMode Enabled'      # the engine's own line when it takes the pointer
# The engine says this once -LogCmds has reached that category. Without it the line above cannot appear,
# so its absence would prove nothing.
MOUSE_WATCHED = 'LogAppleController verbosity has been raised to Verbose'
OWNER = []                                          # per run: was the mouse taken, was the app in front


def front_pid():
    """The process id of the app in front, as macOS gives it ('' when it cannot say)."""
    try:
        asn = subprocess.run(['lsappinfo', 'front'], capture_output=True, text=True).stdout.strip()
        said = subprocess.run(['lsappinfo', 'info', '-only', 'pid', asn], capture_output=True, text=True).stdout
    except OSError:
        return ''
    return ''.join(re.findall(r'"pid"=(\d+)', said))


def run_app(app, log, extra, timeout, res=RES, test='-ChicagoWalkTest'):
    """Run the app. One second try, and only for a crash before its first log line, always reported.

    Unreal 5.8.2 on macOS can crash there: the game thread switches the engine's memory tracker off
    and clears it while the main thread is still inside a tracked allocation, answering macOS's
    "application opened" event: 3 of 30 first launches of a new copy, 0 of 100 later ones (2026-12-27).
    It is the engine's own race. ChicagoStartup.cpp makes the main thread wait it out (0 of 30, where the
    same app without it crashed 4 of 30); the second try stays for apps built before that, and a count
    above zero from a newer one means the race is back. A crash with even one line logged is a failed walk.
    """
    binary = next((app / 'Contents/MacOS').iterdir())
    cmd = [str(binary), test, '-RenderOffScreen', '-unattended', '-nosound', '-windowed', '-ForceRes',
           f'-ResX={res[0]}', f'-ResY={res[1]}', NO_MOUSE, '-LogCmds=LogAppleController Verbose',
           '-stdout', '-FullStdOutLogOutput', *extra]    # else stdout leaves out all but Display lines
    for attempt in (1, 2):
        with log.open('w') as out:
            began, looks, fronted, peak = time.time(), 0, 0, 0
            app_run = subprocess.Popen(cmd, stdout=out, stderr=subprocess.STDOUT)
            while True:
                try:
                    code = app_run.wait(0.5)
                    break
                except subprocess.TimeoutExpired:
                    peak = max(peak, footprint(app_run.pid) or 0)
                    pid = front_pid()
                    looks += pid != ''
                    fronted += pid == str(app_run.pid)
                if time.time() - began > timeout:
                    app_run.kill()
                    app_run.wait()
                    code = 'timeout'
                    break
        text = log.read_text(errors='replace')
        OWNER.append({'log': log.name, 'mouse_watched': MOUSE_WATCHED in text,
                      'mouse_taken': MOUSE_TAKEN in text, 'looks_at_front_app': looks, 'in_front': fronted, 'memory_peak_mb': round(peak)})
        if text or code == 'timeout' or code >= 0:
            break
        STARTUP_CRASHES.append({'log': log.name, 'signal': -code, 'attempt': attempt})
        print(f'the app crashed at startup (signal {-code}) before its first log line, attempt {attempt}', flush=True)
    return code, text


def took_from_owner():
    """Why a run is refused: it took the mouse or the screen of whoever is at the Mac."""
    crashed = [c['log'] for c in STARTUP_CRASHES]       # it left no log, and is counted on its own
    said = []
    for o in OWNER:
        if o['log'] in crashed and not o['mouse_watched']:
            crashed.remove(o['log'])
            continue
        why = [w for w, bad in (('took the mouse', o['mouse_taken']), ('was the app in front', o['in_front']),
                                ('cannot say whether it took the mouse', not o['mouse_watched'])) if bad]
        if why:
            said.append(f"{o['log']}: " + ' and '.join(why))
    return said


def film(app, route, out, seconds):
    """Walk once more, saving every frame, and make walk.mp4 of them."""
    copy, saved = out / 'film-copy.app', out / 'film-frames'
    subprocess.run(['cp', '-cR', str(app), str(copy)], check=True)
    ent = out / 'film.entitlements'
    ent.write_bytes(plistlib.dumps({'com.apple.security.get-task-allow': True}))
    subprocess.run(['codesign', '-f', '-s', '-', '--entitlements', str(ent), str(copy)], check=True, capture_output=True)
    code, text = run_app(copy, out / 'walk-film.log',
                         [route, '-benchmark', f'-fps={FILM_FPS}', '-dumpmovie', f'-userdir={saved}', '-ExecCmds=r.VSync 0'], 7200, FILM_RES)
    done = dict(parse_log(text), exit=code, fps=FILM_FPS,
                note='a fixed-step walk with a copy of the app signed without the sandbox; says nothing about speed')
    done.pop('frames', None)
    frames = sorted(saved.rglob('MovieFrame*.*'))
    done['frames_saved'] = len(frames)
    if done['passed'] and frames and shutil.which('ffmpeg'):
        # Leave out the seconds before the walker sets off: they are the town still loading.
        first = min(int(seconds * FILM_FPS), len(frames) - 1)
        listing = out / 'frames.txt'
        listing.write_text(''.join(f"file '{f}'\nduration {1 / FILM_FPS:.6f}\n" for f in frames[first:]))
        mp4 = out / 'walk.mp4'
        made = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', str(listing), '-r', str(FILM_FPS),
                               '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(mp4)],
                              capture_output=True, text=True)
        listing.unlink()
        if made.returncode:
            done.update(passed=False, result='FAIL ffmpeg: ' + made.stderr.strip()[-300:])
        else:
            done['film'] = str(mp4)
            shutil.rmtree(saved)
    elif done['passed']:
        done.update(passed=False, result=f'FAIL no film: {len(frames)} frames saved, ffmpeg {shutil.which("ffmpeg")}')
    shutil.rmtree(copy)
    ent.unlink()
    return done


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--app', type=Path, required=True)
    p.add_argument('--route', type=Path, required=True)
    p.add_argument('--out', type=Path, required=True)
    p.add_argument('--film', action='store_true')
    p.add_argument('--film-only', action='store_true', help='skip the timed run')
    a = p.parse_args()
    year = route_year(a.route)
    if not year:
        p.error(f'{a.route.name}: a route is named for its year, <name>.<year>.txt or <name>.year-<year>.txt')
    on_web = any((HERE.parents[2] / 'data/sidecars' / year).glob('*.json'))
    out = a.out.expanduser().resolve()
    app = a.app.expanduser().resolve()
    if out.exists():
        p.error(f'{out} exists: use a new directory, earlier results are never overwritten')
    out.mkdir(parents=True)
    route = f'-ChicagoWalkPoints={inline(a.route)}'
    report = {'app': str(app), 'route': a.route.name, 'mac': the_mac()}
    ok = True
    if not a.film_only:
        fps = fixed_fps(a.route)
        code, text = run_app(app, out / 'walk-timed.log', [route, '-ExecCmds=t.MaxFPS 0,r.VSync 0',
                                                           *(['-benchmark', f'-fps={fps}'] if fps else [])], 900)
        report['timed'] = dict(parse_log(text), exit=code, resolution='%dx%d' % RES, capped=False)
        if crash_settings_missing(text):
            report['timed'].update(passed=False, result=f"FAIL the app started without {', '.join(crash_settings_missing(text))}: the engine can crash in play")
        said = re.findall(r'CHICAGO_PLACES (level=.*)', text)
        report['timed']['places'] = fields(said[-1]) if said else {}
        if wrong_year(text, year, on_web):
            report['timed'].update(passed=False, result='FAIL ' + wrong_year(text, year, on_web))
        if fps:         # the clock is not the Mac's, so its frame times say nothing about speed
            report['timed'].pop('frames', None)
            report['timed']['fixed_fps'] = fps
        ok = report['timed']['passed']
        print('timed walk:', report['timed']['result'], json.dumps(report['timed'].get('frames', {})), flush=True)
    if ok and (a.film or a.film_only):
        report['film'] = film(app, route, out, 1.5)
        ok = report['film']['passed']
        print('filmed walk:', report['film']['result'], report['film'].get('film', ''), flush=True)
    report['startup_crashes'] = STARTUP_CRASHES
    report['owner'] = OWNER
    if took_from_owner():
        ok = False
        print('FAIL', '; '.join(took_from_owner()), flush=True)
    (out / 'walk.json').write_text(json.dumps(report, indent=2) + '\n')
    print(out / 'walk.json')
    sys.exit(0 if ok else 1)


if __name__ == '__main__':
    main()
