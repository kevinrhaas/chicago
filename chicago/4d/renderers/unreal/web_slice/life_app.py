#!/usr/bin/env python3
"""Hold a packaged year's people to their list, picture them, film them, and say what they cost.

    python3 life_app.py hold  --app <Chicago4D.app> --life <life export> --out <new dir> [--clocks 0,12.5,...]
    python3 life_app.py shots --app <app> --views <views.json> --out <new dir> [--res 1600x900] [--also '<more for the app>']
    python3 life_app.py film  --app <app> --views <views.json> --out <new dir> --seconds 12
    python3 life_app.py cost  --app <app> --route <routes/...txt> --out <new dir> [--order on,off,off,on]

`hold` reads back from the running app what is drawn of everybody (ChicagoLifeTest.h) and compares it with people.json, which the
app has never seen: its packed list was made from it. `shots` and `film` use a copy of the app signed without the sandbox, the same
binary and the same cooked town, and delete it: a packaged app can save no picture here. A view is {name, e, n, eye, heading, pitch, hfov, clock},
metres and degrees. `cost` runs the app as it was packaged along one route with the people and without, and compares the medians.
"""
import argparse
import collections
import json
import math
import plistlib
import shutil
import statistics
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import life_bundle as lb  # noqa: E402
import walk_slice_app as walker  # noqa: E402
from check_walk_route import inline  # noqa: E402

CLOCKS = '0,7.3,31.25,64,118.6,240.5,777.7,3599.9'


def owner():
    return walker.took_from_owner()


def loose(app, out):
    """A throwaway copy of the app that may save pictures."""
    copy, ent = out / 'loose-copy.app', out / 'loose.entitlements'
    subprocess.run(['cp', '-cR', str(app), str(copy)], check=True)
    ent.write_bytes(plistlib.dumps({'com.apple.security.get-task-allow': True}))
    subprocess.run(['codesign', '-f', '-s', '-', '--entitlements', str(ent), str(copy)], check=True, capture_output=True)
    ent.unlink()
    return copy


def views_of(file):
    return ';'.join(','.join(str(v[k]) for k in ('name', 'e', 'n', 'eye', 'heading', 'pitch', 'hfov', 'clock')) for v in json.loads(file.read_text()))


def shots(a):
    copy = loose(a.app, a.out)
    try:
        code, text = walker.run_app(copy, a.out / 'shots.log', [f'-ChicagoLifeShots={a.out}', f'-ChicagoLifeHold={a.hold}', f'-userdir={a.out / "user"}', '-ExecCmds=r.VSync 0' + a.also], 1500, a.res,
                                    f'-ChicagoLifeViews={views_of(a.views)}')
    finally:
        shutil.rmtree(copy)
        shutil.rmtree(a.out / 'user', ignore_errors=True)
    print(json.dumps({'exit': code, 'done': 'CHICAGO_LIFE_TEST_DONE' in text, 'pictures': sorted(p.name for p in a.out.glob('*.png')), 'owner': owner()}))


def film(a):
    """The first view for some seconds of the town's own time, at a fixed 24 frames a second."""
    copy, saved, fps = loose(a.app, a.out), a.out / 'frames', walker.FILM_FPS
    view = json.loads(a.views.read_text())[0]
    only = a.out / 'view.json'
    only.write_text(json.dumps([{**view, 'clock': -1}]))
    try:
        code, text = walker.run_app(copy, a.out / 'film.log', ['-benchmark', f'-fps={fps}', '-dumpmovie', f'-ChicagoLifeHold={a.seconds + 2}', f'-ChicagoLifeShots={saved}', f'-userdir={saved}', '-ExecCmds=r.VSync 0' + a.also], 7200, a.res,
                                    f'-ChicagoLifeViews={views_of(only)}')
        frames = sorted(saved.rglob('MovieFrame*.*'))[-int(a.seconds * fps) - fps:-fps]       # before the view stood, and after it, is not the film
        listing = a.out / 'frames.txt'
        listing.write_text(''.join(f"file '{f}'\nduration {1 / fps:.6f}\n" for f in frames))
        made = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', str(listing), '-r', str(fps), '-c:v', 'libx264', '-crf', '19',
                               '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(a.out / 'film.mp4')], capture_output=True, text=True)
    finally:
        shutil.rmtree(copy)
    print(json.dumps({'exit': code, 'frames': len(frames), 'ffmpeg': made.stderr[-300:], 'owner': owner()}))
    if not made.returncode:
        shutil.rmtree(saved)
        listing.unlink()


def cost(a):
    rows = []
    route = inline(a.route)
    for i, how in enumerate(a.order.split(',')):
        code, text = walker.run_app(a.app, a.out / f'{i}-{how}.log', [route, f'-ExecCmds=t.MaxFPS 0,r.VSync 0,chicago.People {int(how == "on")}' + a.also], 1500, a.res)
        said = walker.parse_log(text)
        times = {f['of']: {k: float(v) for k, v in f.items() if k != 'of'} for f in (walker.fields(l) for l in text.splitlines() if 'CHICAGO_WALK_TIMES' in l)}
        rows.append({'people': how, 'exit': code, 'result': said['result'], 'frames': said.get('frames'), **times})
        print(json.dumps(rows[-1]), flush=True)
    of = lambda how, what, k: [r[what][k] for r in rows if r['people'] == how and r.get(what)]
    more = {f'{w}_{k}': round(statistics.mean(of('on', w, k)) - statistics.mean(of('off', w, k)), 3) for w in ('gpu', 'game', 'render', 'frames') for k in ('p50_ms', 'p95_ms', 'p99_ms') if of('on', w, k) and of('off', w, k)}
    (a.out / 'cost.json').write_text(json.dumps({'app': str(a.app), 'route': a.route.name, 'resolution': '%dx%d' % a.res, 'also': a.also, 'mac': walker.the_mac(), 'more_with_people': more, 'owner': owner(), 'runs': rows}, indent=1) + '\n')
    print(json.dumps({'more_with_people': more, 'owner': owner()}))


# ---------------------------------------------------------------- hold

def soles(export, m, feet):
    """How far each shoe slides over a stride, in the file and as the app plays it, and how low it goes: [dress, side, file m, app m, lowest m, highest low m]."""
    import numpy as np
    from join_people import Glb
    from life_read import played, turn
    out = []
    for name, d in sorted(m['dresses'].items()):
        g = Glb(export / d['file'])
        times, world = played(g, 'walk')
        walk, names = d['movements']['walk'], [n.get('name') for n in g.j['nodes']]
        seconds = feet[name, 'foot_l'][0]
        n = len(feet[name, 'foot_l'][1])
        at = np.arange(n) / n * seconds
        shoe = {}
        for side in 'lr':
            points = {'file': [], 'app': []}
            for bone in (f'foot_{side}', f'ball_{side}'):
                # The corners of the shoe this bone carries, in the pose of the first moment.
                corners = []
                for nd in g.j['nodes']:
                    if 'mesh' not in nd:
                        continue
                    skin = g.j['skins'][nd['skin']]
                    bind = g.real(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
                    for q in g.j['meshes'][nd['mesh']]['primitives']:
                        v, j, w = (g.real(q['attributes'][k]) for k in ('POSITION', 'JOINTS_0', 'WEIGHTS_0'))
                        best = j[np.arange(len(j)), w.argmax(1)].astype(int)
                        mine = np.array([names[skin['joints'][k]] == bone for k in range(len(skin['joints']))])[best] & (v[:, 1] < .05)
                        if mine.any():
                            k = next(k for k, x in enumerate(skin['joints']) if names[x] == bone)
                            corners.append((np.c_[v[mine], np.ones(mine.sum())] @ bind[k].T))
                own = np.concatenate(corners)           # in the bone's own axes
                joint = names.index(bone)
                moves = world[:, joint]
                still_ = np.stack([np.interp(at, times, moves[:, r, c]) for r in range(3) for c in range(4)], -1).reshape(n, 3, 4)
                points['file'].append(np.einsum('tij,vj->tvi', still_, own))
                row = np.array(feet[name, bone][1])
                L, Q = row[:, :3] / 100, turn(row[:, 3:])
                first = points['file'][-1][0][:, [0, 2, 1]]          # east, up, south to Unreal's axes
                rigid = (first - L[0]) @ Q[0]
                points['app'].append((np.einsum('tij,vj->tvi', Q, rigid) + L[:, None])[..., [0, 2, 1]])
            shoe[side] = {k: np.concatenate(v, 1) for k, v in points.items()}
        for side in 'lr':
            slid = {}
            for k in ('file', 'app'):
                low = np.minimum(shoe['l'][k][..., 1].min(1), shoe['r'][k][..., 1].min(1))
                ground = shoe[side][k] + np.c_[np.zeros(n), np.zeros(n), walk['speed_m_s'] * at][:, None]
                down = shoe[side][k][..., 1] < np.minimum(.012, low[:, None] + .008)
                go, held = np.linalg.norm(np.diff(ground[..., [0, 2]], axis=0), axis=2), down[1:] & down[:-1]
                slid[k] = sum(np.median(go[i][held[i]]) for i in range(n - 1) if held[i].any()) / walk['strides'] if held.any(1).mean() > .4 else 9
            low = np.minimum(shoe['l']['app'][..., 1].min(1), shoe['r']['app'][..., 1].min(1))
            out.append((name, side, slid['file'], slid['app'], float(low.min()), float(low.max()), float(abs(shoe[side]['app'] - shoe[side]['file']).max())))
    return out


def hold(a):
    import life_year
    from life_read import where
    bad = []

    def check(what, ok, more=''):
        print(('ok    ' if ok else 'FAIL  ') + what + (f'  ({more})' if more else ''), flush=True)
        bad.extend([] if ok else [what])
    m = lb.verify(a.life)
    by = {p['id']: p for p in m['people']}
    fly = ','.join(f'{e},{n}' for e, n in m['route'])
    if a.log:
        text, code = a.log.read_text(errors='replace'), 0
    else:
        code, text = walker.run_app(a.app, a.out / 'hold.log', [f'-ChicagoLifeFly={fly}', '-ExecCmds=r.VSync 0'], 1500, a.res, f'-ChicagoLifeClocks={a.clocks}')
    rows = [walker.fields(l) for l in text.splitlines() if 'CHICAGO_LIFE_AT ' in l]
    moments = collections.defaultdict(list)
    for r in rows:
        moments[r['how'], r['clock']].append(r)
    check('the app went through the whole test', 'CHICAGO_LIFE_TEST_DONE' in text and len(moments) >= len(a.clocks.split(',')) + 3, f"exit {code}, {len(moments)} moments")
    counts = [walker.fields(l) for l in text.splitlines() if 'CHICAGO_LIFE_COUNT ' in l]
    check('everybody is there once, at every moment', bool(moments) and all(sorted(r['id'] for r in v) == sorted(by) for v in moments.values()) and all(int(c['copies']) == len(by) for c in counts) and 'CHICAGO_LIFE_MISSING' not in text,
          f"{len(by)} people; copies drawn {sorted({c['copies'] for c in counts})}")
    garments = life_year.garments_of(a.life, m)
    worst, turned, high, size, dyed, wrong_play, phase = (0, ''), (0, ''), (0, ''), 0, 0, [], 0
    for r in rows:
        p, t = by[r['id']], float(r['clock'])
        w = p.get('path')
        if w:
            e, n, face, walks = where(w, t)
            along = math.dist((e, n), w['from'])
            s = w['ground']
            k = next((k for k in range(1, len(s)) if s[k][0] >= along), len(s) - 1)
            up = s[k - 1][1] + (s[k][1] - s[k - 1][1]) * min(1, max(0, (along - s[k - 1][0]) / (s[k][0] - s[k - 1][0])))
        else:
            (e, n, up), face, walks = p['place'], p['heading_deg'], False
        at = [float(r[k]) for k in ('e', 'n', 'up')]
        worst = max(worst, (math.dist(at, (e, n, up)), f"{r['id']} at {t}"))
        high = max(high, (abs(at[2] - up), f"{r['id']} at {t}"))
        turned = max(turned, (abs((float(r['heading']) - face + 180) % 360 - 180), f"{r['id']} at {t}"))
        size = max(size, abs(float(r['height']) - p['looks']['height']))
        want = life_year.numbers(p['looks'], garments[p['dress']])
        dyed = max(dyed, max(abs(float(x) - y) for x, y in zip(r['own'].split(','), want)))
        plays = 'walk' if walks else 'stand' if w else p['plays']
        if life_year.PLAYS[int(r['plays'])] != plays:
            wrong_play.append((r['id'], t, r['plays']))
        if walks:       # the legs go with the ground: a clip's second for every 1.25 m of somebody as tall as their dress
            x = (t + w['start_s']) % w['round_s']
            x -= 0 if x < w['length_m'] / w['speed_m_s'] else w['length_m'] / w['speed_m_s'] + w['rest_at_to_s']
            clip = m['dresses'][p['dress']]['movements']['walk']
            off = (x * w['speed_m_s'] / (clip['speed_m_s'] * p['looks']['height']) - float(r['position'])) % clip['seconds']
            phase = max(phase, min(off, clip['seconds'] - off))
    check('within 5 cm of where the list has them', worst[0] < .05, f'{len(rows)} places, at most {worst[0] * 100:.2f} cm: {worst[1]}')
    check('within 5 cm of the ground that was exported', high[0] < .05, f'at most {high[0] * 100:.2f} cm: {high[1]}')
    check('and turned within a degree', turned[0] < 1, f'at most {turned[0]:.3f} degrees: {turned[1]}')
    check('as tall as the list has them, in their own colours', size < 1e-3 and dyed < 1e-3, f'heights within {size:.5f}, colours within {dyed:.5f}')
    check('each does what the list says, and legs keep step with the ground', not wrong_play and phase < .004, f'{len(wrong_play)} wrong {wrong_play[:3]}; steps within {phase * 1000:.1f} ms')
    held = [r for r in rows if r['how'] == 'held' and r['ground'] != 'none']
    off = sorted((abs(float(r['ground']) - float(r['up'])), r['id']) for r in held)
    beside = collections.Counter(k for d, k in off if d > .05)
    share = 1 - sum(beside.values()) / max(1, len(off))
    check('and the ground the app is solid with lies under their feet', share > .97, f"{len(off)} of {len([r for r in rows if r['how'] == 'held'])} places have something solid under them; {100 * share:.1f}% within 5 cm; not: {beside.most_common(6)}")
    flown = next((walker.fields(l) for l in text.splitlines() if 'CHICAGO_LIFE_FLOWN' in l), None)
    check('nobody is doubled or lost while the visitor flies down the street', flown and flown['wrong'] == '0' and float(flown['worst_cm']) < 5, json.dumps(flown))
    gone = next((walker.fields(l) for l in text.splitlines() if 'CHICAGO_LIFE_OFF' in l), None)
    check('they go away when they are told to, and come back', gone and gone['copies'] == '0' and any(k[0] == 'again' for k in moments), json.dumps(gone))
    wanted = {n: set(range(1, len(g) + 1)) for n, g in garments.items()}
    levels = [walker.fields(l) for l in text.splitlines() if 'CHICAGO_LIFE_LEVEL' in l]
    got = {(r['dress'], int(r['level'])): {int(x.split(':')[0]) for x in r['garments'].split(',') if ':' in x} for r in levels}
    check("every garment's number came through the import and the packaging, in all three levels", len(got) == 3 * len(wanted) and all(wanted[d] <= v <= wanted[d] | {0} for (d, _), v in got.items()),
          f"{len(got)} levels of {len(wanted)} dresses; not read: {sum(r['read'] == '0' for r in levels)}; short: {[(k, sorted(wanted[k[0]] - v)) for k, v in got.items() if not wanted[k[0]] <= v][:4]}")
    feet = {}
    for f in (walker.fields(l) for l in text.splitlines() if 'CHICAGO_LIFE_FOOT' in l):
        feet[f['dress'], f['bone']] = float(f['seconds']), [[float(x) for x in s.split('/')] for s in f['at'].split(',') if s]
    shoes = soles(a.life, m, feet) if len(feet) == 4 * len(wanted) else []
    tall = max(p['looks']['height'] for p in m['people'])
    slid = max(((s[3] - s[2]) * tall, *s) for s in shoes) if shoes else (9,)
    check('no shoe slides 2 cm a stride more in the app than in the file', slid[0] < .02, f"at most {slid[0] * 100:.2f} cm more: {slid[1:]}; in the app itself at most {max(s[3] for s in shoes) * 100:.2f} cm" if shoes else f'{len(feet)} feet told')
    check("and the app's shoes are where the file's are", bool(shoes) and max(s[6] for s in shoes) < .02 and max(abs(x) for s in shoes for x in s[4:6]) < .05, f"at most {max(s[6] for s in shoes) * 100:.2f} cm apart; the lower shoe is {min(s[4] for s in shoes) * 100:.1f} to {max(s[5] for s in shoes) * 100:.1f} cm over the ground" if shoes else '')
    check('the run took neither mouse nor screen', not owner(), str(owner()))
    (a.out / 'hold.json').write_text(json.dumps({'failed': bad, 'people': len(by), 'moments': len(moments), 'worst_cm': worst[0] * 100, 'worst_degrees': turned[0], 'flown': flown,
                                                 'shoes': [dict(zip(('dress', 'side', 'file_m', 'app_m', 'lowest_m', 'highest_m', 'apart_m'), s)) for s in shoes]}, indent=1) + '\n')
    print(f'{len(bad)} failed' if bad else 'all passed')
    sys.exit(bool(bad))


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    does = p.add_subparsers(dest='do', required=True)
    for name, run in (('hold', hold), ('shots', shots), ('film', film), ('cost', cost)):
        q = does.add_parser(name)
        q.set_defaults(run=run)
        q.add_argument('--app', type=Path, required=True)
        q.add_argument('--out', type=Path, required=True)
        q.add_argument('--res', type=lambda s: tuple(map(int, s.split('x'))), default=walker.RES)
        q.add_argument('--also', default='', help="more console commands, each after a comma: ',r.ScreenPercentage 200'")
        if name == 'hold':
            q.add_argument('--life', type=Path, required=True)
            q.add_argument('--clocks', default=CLOCKS)
            q.add_argument('--log', type=Path, help='read this log instead of running the app')
        if name in ('shots', 'film'):
            q.add_argument('--views', type=Path, required=True)
        if name == 'shots':
            q.add_argument('--hold', type=float, default=4, help='seconds before each picture')
        if name == 'film':
            q.add_argument('--seconds', type=float, default=12)
        if name == 'cost':
            q.add_argument('--route', type=Path, required=True)
            q.add_argument('--order', default='on,off,off,on')
    a = p.parse_args()
    a.app, a.out = a.app.expanduser().resolve(), a.out.expanduser().resolve()
    a.out.mkdir(parents=True, exist_ok=True)
    a.run(a)


if __name__ == '__main__':
    main()
