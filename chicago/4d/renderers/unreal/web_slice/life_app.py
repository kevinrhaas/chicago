#!/usr/bin/env python3
"""Hold a packaged year's people to their list, picture them, film them, and say what they cost.

    python3 life_app.py hold  --app <Chicago4D.app> --life <life export> --out <new dir> [--clocks 0,12.5,...]
    python3 life_app.py shots --app <app> --views <views.json> --out <new dir> [--res 1600x900] [--also '<more for the app>']
    python3 life_app.py dyed  --app <app> --life <life export> --out <new dir>
    python3 life_app.py film  --app <app> --views <views.json> --out <new dir> --seconds 12
    python3 life_app.py rest  --app <app> --life <life export> --out <new dir> [--who <id>]
    python3 life_app.py gone  --app <app> --views <views.json> --out <new dir>
    python3 life_app.py levels --app <app> --life <life export> --out <new dir>
    python3 life_app.py cost  --app <app> --route <routes/...txt> --out <new dir> [--order on,off,off,on]

`hold` reads back from the running app what is drawn of everybody (ChicagoLifeTest.h) and compares it with people.json, which the
app has never seen: its packed list was made from it. `shots` and `film` use a copy of the app signed without the sandbox, the same
binary and the same cooked town, and delete it: a packaged app can save no picture here. A view is {name, e, n, eye, heading, pitch, hfov, clock},
metres and degrees.
`rest` films a walker who stands still between two ways, and holds the running picture against the same man with the clock held: a smear shows in no held picture.
`gone` says whether nobody is drawn beyond chicago.People.GoneM when it is set in the running app.
`levels` takes people from close by as the app shows them and in each farther level alone, and says whether one level is drawn over another.
`dyed` takes pictures without light and looks for everybody's own colours in them. `cost` runs the app as it was packaged along one route with the people and without, and compares the medians.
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
    route = f'-ChicagoWalkPoints={inline(a.route)}'
    for i, how in enumerate(a.order.split(',')):
        code, text = walker.run_app(a.app, a.out / f'{i}-{how}.log', [route, f'-ExecCmds=t.MaxFPS 0,r.VSync 0,chicago.People {int(how == "on")}' + a.also], 1500, a.res)
        said = walker.parse_log(text)
        times = {f['of']: {k: float(v) for k, v in f.items() if k != 'of'} for f in (walker.fields(l) for l in text.splitlines() if 'CHICAGO_WALK_TIMES' in l)}
        rows.append({'people': how, 'exit': code, 'result': said['result'], 'frames': said.get('frames'), **times})
        print(json.dumps(rows[-1]), flush=True)
    if not all(r['result'] == 'PASS' and r['frames'] and r.get('gpu') for r in rows):
        sys.exit('a run did not go through the route, or says nothing of its times: nothing is compared')
    of = lambda how, what, k: [r[what][k] for r in rows if r['people'] == how and r.get(what)]
    more = {f'{w}_{k}': round(statistics.mean(of('on', w, k)) - statistics.mean(of('off', w, k)), 3) for w in ('gpu', 'game', 'render', 'frames') for k in ('p50_ms', 'p95_ms', 'p99_ms') if of('on', w, k) and of('off', w, k)}
    (a.out / 'cost.json').write_text(json.dumps({'app': str(a.app), 'route': a.route.name, 'resolution': '%dx%d' % a.res, 'also': a.also, 'mac': walker.the_mac(), 'more_with_people': more, 'owner': owner(), 'runs': rows}, indent=1) + '\n')
    print(json.dumps({'more_with_people': more, 'owner': owner()}))


def pixels(file):
    import numpy as np
    from PIL import Image
    return np.asarray(Image.open(file).convert('L')).astype(float)


def rest(a):
    """Is a walker who has stopped as sharp while the clock runs as he is with the clock held? The engine keeps where somebody was a picture ago until it is told anew."""
    import numpy as np
    m, fps, settle, off, wide = lb.verify(a.life), 30, 6, 4.6, 32
    calm = []
    for p in m['people']:
        if not (w := p.get('path')) or p['looks']['age'] < 16 or a.who not in (None, p['id']):
            continue
        go = w['length_m'] / w['speed_m_s']
        for end, x0, long in (('to', go, w['rest_at_to_s']), ('from', 2 * go + w['rest_at_to_s'], w['rest_at_from_s'])):
            t0 = (x0 - w['start_s']) % w['round_s']
            t1, at = t0 + long - w['turn_s'], w[end]
            near = min(([e0 + (e1 - e0) * k / 200, n0 + (n1 - n0) * k / 200] for (e0, n0), (e1, n1) in zip(m['route'], m['route'][1:]) for k in range(201)), key=lambda s: math.dist(s, at))
            if settle + 1 < t0 and t1 < 20 and t1 - t0 > 3 and off < math.dist(near, at) < 25:
                calm.append((t1 - t0, p, t0, t1, at, near, w['ground'][-1 if end == 'to' else 0][1]))
    if not calm:
        sys.exit('no grown walker rests near the route between 7 and 20 seconds after the start: name one with --who, or another list')
    _, p, t0, t1, at, near, up = max(calm, key=lambda c: c[0])
    d, tall = math.dist(near, at), 1.72 * p['looks']['height']
    e, n = (at[k] + (near[k] - at[k]) * off / d for k in (0, 1))
    view = {'name': 'run', 'e': round(e, 3), 'n': round(n, 3), 'eye': round(up + .8 * tall, 3), 'heading': round(math.degrees(math.atan2(at[0] - e, at[1] - n)), 2), 'pitch': 0, 'hfov': wide, 'clock': -1}
    at_rest = [t0 + 1 + (t1 - t0 - 1.6) * k / 4 for k in range(5)]
    for name, views in (('run', [view]), ('held', [{**view, 'name': f'held_{k}', 'clock': round(t, 3)} for k, t in enumerate(at_rest)])):
        (a.out / f'{name}.json').write_text(json.dumps(views))
    high, width = a.res[1], a.res[0]
    f = width / 2 / math.tan(math.radians(wide / 2)) / off
    # Head, neck and breast, in the middle of the picture: .8 of somebody's height is at the eye's own.
    box = slice(max(0, round(high / 2 - .17 * tall * f)), round(high / 2 + .1 * tall * f)), slice(round(width / 2 - .13 * f), round(width / 2 + .13 * f))
    sharp = lambda im: float(np.abs(np.diff(im[box], axis=1)).mean())
    copy, saved = loose(a.app, a.out), a.out / 'frames'
    try:
        code, _ = walker.run_app(copy, a.out / 'run.log', ['-benchmark', f'-fps={fps}', '-dumpmovie', f'-ChicagoLifeHold={t1 - settle + 1:.2f}', f'-ChicagoLifeShots={saved}', f'-userdir={saved}', '-ExecCmds=r.VSync 0'], 3000, a.res,
                                 f"-ChicagoLifeViews={views_of(a.out / 'run.json')}")
        frames = sorted(saved.rglob('MovieFrame*.*'))
        mine = frames[round((t0 + 1) * fps):round((t1 - .6) * fps)]
        running = [sharp(pixels(x)) for x in mine]
        if mine:
            shutil.copy(mine[len(mine) // 2], a.out / f'running{mine[0].suffix}')
        held_code, _ = walker.run_app(copy, a.out / 'held.log', [f'-ChicagoLifeShots={a.out}', f"-userdir={a.out / 'user'}", '-ExecCmds=r.VSync 0'], 900, a.res, f"-ChicagoLifeViews={views_of(a.out / 'held.json')}")
    finally:
        for x in (copy, saved, a.out / 'user'):
            shutil.rmtree(x, ignore_errors=True)
    held = [sharp(pixels(x)) for x in sorted(a.out.glob('held_*.png'))]
    share = statistics.median(running) / statistics.median(held) if running and held else 0
    out = {'who': p['id'], 'rests': [round(t0, 2), round(t1, 2)], 'pictures': len(running), 'running': round(statistics.median(running), 3) if running else None, 'held': round(statistics.median(held), 3) if held else None,
           'as_sharp_as_held': round(share, 3), 'exits': [code, held_code], 'owner': owner()}
    (a.out / 'rest.json').write_text(json.dumps(out, indent=1) + '\n')
    print(json.dumps(out))
    sys.exit(not share > .85)


def gone(a):
    """The first view with everybody, with nobody, and with a limit nearer than anybody: the last two must be one picture."""
    import numpy as np
    top, got = a.out, {}
    a.views = a.views.resolve()
    for name, also in (('all', ''), ('none', ',ShowFlag.SkeletalMeshes 0,ShowFlag.InstancedSkinnedMeshes 0'), ('limit', ',chicago.People.GoneM 1')):
        a.out, a.also = top / name, also
        a.out.mkdir(exist_ok=True)
        shots(a)
        got[name] = pixels(a.out / f"{json.loads(a.views.read_text())[0]['name']}.png")
    unlike = lambda x, y: float((np.abs(got[x] - got[y]) > 16).mean())
    out = {'people_fill': round(unlike('all', 'none'), 5), 'left_beyond_the_limit': round(unlike('limit', 'none'), 5)}
    (top / 'gone.json').write_text(json.dumps(out) + '\n')
    print(json.dumps(out))
    sys.exit(not (out['people_fill'] > .005 and out['left_beyond_the_limit'] < .1 * out['people_fill']))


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
        n, dense = len(times) - 1, len(feet[name, 'foot_l'][1])
        at = times[:-1]         # the file's own keys, as test_life_contract.py measures it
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
                row = np.array(feet[name, bone][1] + feet[name, bone][1][:1])
                row[:, 3:] *= np.cumprod(np.r_[1, np.where((row[1:, 3:] * row[:-1, 3:]).sum(1) < 0, -1, 1)])[:, None]       # a turn and its opposite numbers are one turn
                row = np.stack([np.interp(at / times[-1] * dense, np.arange(dense + 1), row[:, k]) for k in range(7)], -1)
                L, Q = row[:, :3] / 100, turn(row[:, 3:])
                first = points['file'][-1][0][:, [0, 2, 1]]          # east, up, south to Unreal's axes
                rigid = (first - L[0]) @ Q[0]
                points['app'].append((np.einsum('tij,vj->tvi', Q, rigid) + L[:, None])[..., [0, 2, 1]])
            shoe[side] = {k: np.concatenate(v, 1) for k, v in points.items()}
        for side in 'lr':
            slid = {}
            for k in ('file', 'app'):
                low = np.minimum(shoe['l'][k][..., 1].min(1), shoe['r'][k][..., 1].min(1))
                ground = shoe[side][k] + np.c_[np.zeros(n), np.zeros(n), walk['speed_m_s'] * at * (seconds / times[-1] if k == 'app' else 1)][:, None]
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
    worst, turned, high, size, dyed, wrong_play, phase, late = (0, ''), (0, ''), (0, ''), 0, 0, [], 0, 0
    # The test looks before the people are moved on, so what plays is one picture ahead of their clock: by the same for everybody, which those who never walk tell.
    ahead = {}
    for k, v in moments.items():
        offs = []
        for r in v:
            p = by[r['id']]
            if not p.get('path'):
                long = m['dresses'][p['dress']]['movements'][p['plays']]['seconds']
                offs.append((float(r['position']) - life_year.start_of(r['id']) * long - float(k[1]) + long / 2) % long - long / 2)
        ahead[k] = sorted(offs)[len(offs) // 2] if offs else 0
    check('what plays is at most one picture ahead of the clock', all(abs(x) < .001 if k[0] == 'held' else -.001 < x < .05 for k, x in ahead.items()), f'at most {max(map(abs, ahead.values()), default=0) * 1000:.1f} ms')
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
        back = 0
        if w and r['how'] != 'held' and walks != (life_year.PLAYS[int(r['plays'])] == 'walk'):
            # Somebody far off is put somewhere new only every 3 cm (ShiftCm): so much later they may stop.
            back = .03 / w['speed_m_s']
            before = where(w, t - back)[3]
            walks, late = before, late + (before != walks)
        plays = 'walk' if walks else 'stand' if w else p['plays']
        if life_year.PLAYS[int(r['plays'])] != plays:
            wrong_play.append((r['id'], t, r['plays']))
        if not walks:       # who stands began at a moment of their own
            long = m['dresses'][p['dress']]['movements'][plays]['seconds']
            off = (life_year.start_of(r['id']) * long + t + ahead[r['how'], r['clock']] - float(r['position'])) % long
            phase = max(phase, min(off, long - off))
        else:       # the legs go with the ground: a clip's second for every 1.25 m of somebody as tall as their dress
            x = (t - back + w['start_s']) % w['round_s']
            x += back - (0 if x < w['length_m'] / w['speed_m_s'] else w['length_m'] / w['speed_m_s'] + w['rest_at_to_s'])
            clip = m['dresses'][p['dress']]['movements']['walk']
            off = ((x + ahead[r['how'], r['clock']]) * w['speed_m_s'] / (clip['speed_m_s'] * p['looks']['height']) - float(r['position'])) % clip['seconds']
            # The engine keeps a pace to one part in 2048: over a long way that adds up, and is no slide anybody sees.
            phase = max(phase, min(off, clip['seconds'] - off) - (x * 1.5 / 2048 if r['how'] != 'held' else 0))
    still = [(r['id'], float(r['e']), float(r['n'])) for r in next(iter(moments.values()), []) if not by[r['id']].get('path')]
    tight = sorted((round(math.dist(x[1:], y[1:]), 2), x[0], y[0]) for i, x in enumerate(still) for y in still[i + 1:] if math.dist(x[1:], y[1:]) < lb.APART_M)
    check('no two who stand are in one another', still and not tight, f'{len(still)} stand; nearer than {lb.APART_M} m: {len(tight)} pairs {tight[:4]}')
    check('within 5 cm of where the list has them', worst[0] < .05, f'{len(rows)} places, at most {worst[0] * 100:.2f} cm: {worst[1]}')
    check('within 5 cm of the ground that was exported', high[0] < .05, f'at most {high[0] * 100:.2f} cm: {high[1]}')
    check('and turned within a degree', turned[0] < 1, f'at most {turned[0]:.3f} degrees: {turned[1]}')
    check('as tall as the list has them, in their own colours', size < 1e-3 and dyed < 1e-3, f'heights within {size:.5f}, colours within {dyed:.5f}')
    check('each does what the list says, and legs keep step with the ground', not wrong_play and phase < .004, f'read back from what plays; {len(wrong_play)} wrong {wrong_play[:3]}; steps within {phase * 1000:.1f} ms; {late} far off about to stop')
    begins = (0, 30, 60, 1e9)       # chicago.People.Level1M and Level2M; who is in a level stays until a tenth farther than it ends, while the clock runs
    apart = lambda r: max(begins[int(r['level'])] - float(r['off']), float(r['off']) - begins[int(r['level']) + 1] * (1.1 if r['how'] != 'held' else 1))
    wrong = [(r['id'], r['level'], r['off']) for r in rows if apart(r) > .1]
    check('and each in the level of detail of their distance', not wrong, f"{dict(sorted(collections.Counter(r['level'] for r in rows).items()))}; not: {wrong[:3]}")
    held = [r for r in rows if r['how'] == 'held' and r['ground'] != 'none']
    off = sorted((abs(float(r['ground']) - float(r['up'])), r['id']) for r in held)
    beside = collections.Counter(k for d, k in off if d > .05)
    share = 1 - sum(beside.values()) / max(1, len(off))
    check('and the ground the app is solid with lies under their feet', share > .97, f"{len(off)} of {len([r for r in rows if r['how'] == 'held'])} places have something solid under them; {100 * share:.1f}% within 5 cm; not: {beside.most_common(6)}")
    flown = next((walker.fields(l) for l in text.splitlines() if 'CHICAGO_LIFE_FLOWN' in l), None)
    check('nobody is doubled or lost while the visitor flies down the street', flown and flown['wrong'] == '0' and float(flown['worst_cm']) < 5, json.dumps(flown))
    # Whoever is farther than some 70 m may be told one picture late that they stopped (see above), less than a third of a pixel: so at most once for every time somebody stops.
    span = [float(k[1]) for k in moments if k[0] == 'running']
    stops = 0
    for w in (p['path'] for p in m['people'] if p.get('path')):
        go = w['length_m'] / w['speed_m_s']
        for stop in (go, 2 * go + w['rest_at_to_s']):
            stops += len([1 for k in range(int((max(span, default=0) + w['start_s']) / w['round_s']) + 1) if min(span, default=0) < k * w['round_s'] + stop - w['start_s'] <= max(span, default=0)])
    check('and nobody at rest is drawn as if they still walked', flown and int(flown.get('rests', 0)) > 1000 and int(flown.get('smeared', 1e9)) <= stops, f"{(flown or {}).get('smeared', 'not told')} of {(flown or {}).get('rests', 0)} pictures of somebody at rest; they stopped {stops} times")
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
    tall = {d: max([p['looks']['height'] for p in m['people'] if p['dress'] == d and p.get('path')], default=1) for d in m['dresses']}
    slid = max(((s[3] - s[2]) * tall[s[0]], *s) for s in shoes) if shoes else (9,)
    check('no shoe slides 2 cm a stride more in the app than in the file', slid[0] < .02, f"at most {slid[0] * 100:.2f} cm more: {slid[1:]}; in the app itself at most {max(s[3] for s in shoes) * 100:.2f} cm" if shoes else f'{len(feet)} feet told')
    check("and the app's shoes are where the file's are", bool(shoes) and max(s[6] for s in shoes) < .03 and max(abs(x) for s in shoes for x in s[4:6]) < .05, f"at most {max(s[6] for s in shoes) * 100:.2f} cm apart; the lower shoe is {min(s[4] for s in shoes) * 100:.1f} to {max(s[5] for s in shoes) * 100:.1f} cm over the ground" if shoes else '')
    check('the run took neither mouse nor screen', not owner(), str(owner()))
    (a.out / 'hold.json').write_text(json.dumps({'failed': bad, 'people': len(by), 'moments': len(moments), 'worst_cm': worst[0] * 100, 'worst_degrees': turned[0], 'flown': flown,
                                                 'shoes': [dict(zip(('dress', 'side', 'file_m', 'app_m', 'lowest_m', 'highest_m', 'apart_m'), s)) for s in shoes]}, indent=1) + '\n')
    print(f'{len(bad)} failed' if bad else 'all passed')
    sys.exit(bool(bad))


# ---------------------------------------------------------------- dyed

UNLIT = ',ShowFlag.Lighting 0,ShowFlag.UnlitViewmode 1,ShowFlag.PostProcessing 0,ShowFlag.Fog 0,ShowFlag.Atmosphere 0'


def along_the_street(m, clock, most, near=3.5, far=15, wide=60):
    """Views from the middle of the walked way on those who are out there at one moment, each on as many new ones as it can: [view]."""
    from life_read import where
    at = [(p, *(where(p['path'], clock)[:2] if p.get('path') else p['place'][:2])) for p in m['people']]
    spots = []
    for (e0, n0), (e1, n1) in zip(m['route'], m['route'][1:]):
        k = max(1, int(math.dist((e0, n0), (e1, n1)) // 4))
        spots += [(e0 + (e1 - e0) * i / k, n0 + (n1 - n0) * i / k) for i in range(k)]
    seen, views = set(), []
    while len(views) < most:
        best = (0,)
        for e, n in spots:
            about = [(p, math.degrees(math.atan2(x - e, y - n))) for p, x, y in at if near < math.dist((e, n), (x, y)) < far and p['id'] not in seen]
            for _, face in about:
                inside = [p for p, b in about if abs((b - face + 180) % 360 - 180) < wide / 2 - 4]
                best = max(best, (len(inside), e, n, face, inside[0]['place'][2] + 1.6, [p['id'] for p in inside]), key=lambda b: b[0])
        if not best[0]:
            break
        seen.update(best[5])
        views.append({'name': f'dyed_{len(views):02d}', 'e': round(best[1], 2), 'n': round(best[2], 2), 'eye': round(best[4], 2), 'heading': round(best[3], 2), 'pitch': -2, 'hfov': wide, 'clock': clock})
    return views


def portraits(m, most, far=3.2):
    """People of every dress from close by, in the middle of their way or where they stand: [view]. Those who are alone in their dress come first."""
    from life_read import where
    tall = {'child_toddler_1812': .56, 'child_boy_1812': .72, 'child_girl_1812': .72}
    place = lambda p, t: where(p['path'], t)[:3] if p.get('path') else (*p['place'][:2], p['heading_deg'])
    rows = []
    for p in m['people']:
        w, t = p.get('path'), 20.
        if w:
            t = round((w['length_m'] / w['speed_m_s'] * .45 - w['start_s']) % w['round_s'], 3)
        e, n, face = place(p, t)
        alone = min((math.dist((e, n), place(q, t)[:2]) for q in m['people'] if q['dress'] == p['dress'] and q is not p), default=999)
        size = p['looks']['height'] * tall.get(p['dress'], 1)
        ground = p['place'][2] if not w else w['ground'][len(w['ground']) // 2][1]
        a, off = math.radians(face + 12), far * max(size, .6)
        rows.append((-alone, p['dress'], {'name': p['id'], 'e': round(e + off * math.sin(a), 3), 'n': round(n + off * math.cos(a), 3), 'eye': round(ground + size, 3), 'heading': round((math.degrees(a) + 180) % 360, 2), 'pitch': -2, 'hfov': 60, 'clock': t}))
    views, had = [], collections.Counter()
    for _, dress, view in sorted(rows, key=lambda r: r[:2]):
        if had[dress] < math.ceil(most / len(m['dresses'])):
            views.append(view)
            had[dress] += 1
    return views[:most]


def levels(a):
    """Is one level of detail drawn, and no other over it? Where a farther level alone shows somebody and the picture as shipped shows the street, that level is not in it."""
    import numpy as np
    from PIL import Image
    top, views = a.out, a.out / 'views.json'
    views.write_text(json.dumps(portraits(lb.verify(a.life), a.most), indent=1))
    a.views, more = views.resolve(), a.also + UNLIT
    for name, also in (('shipped', ''), ('again', ''), ('middle', ',chicago.People.Level1M .1,chicago.People.Level2M 99999'), ('farthest', ',chicago.People.Level1M .1,chicago.People.Level2M .1'),
                       ('nobody', ',ShowFlag.SkeletalMeshes 0,ShowFlag.InstancedSkinnedMeshes 0')):
        a.out, a.also = top / name, more + also
        a.out.mkdir(exist_ok=True)
        shots(a)
    rows = []
    for v in json.loads(views.read_text()):
        at = {k: np.asarray(Image.open(top / k / f"{v['name']}.png").convert('RGB')).astype(int) for k in ('shipped', 'again', 'middle', 'farthest', 'nobody')}
        high, wide = at['nobody'].shape[:2]
        box = slice(int(high * .08), int(high * .97)), slice(int(wide * .34), int(wide * .66))
        there = {k: (abs(x - at['nobody']).max(2) > 24)[box] for k, x in at.items() if k != 'nobody'}
        rows.append({'id': v['name'], 'fill': int(there['shipped'].sum()), 'moved': int((abs(at['shipped'] - at['again']).max(2) > 24)[box].sum()), **{k: int((there[k] & ~there['shipped']).sum()) for k in ('middle', 'farthest')}})
    seen = [r for r in rows if r['fill'] > 2000]
    over = [r['id'] for r in seen if min(r['middle'], r['farthest']) < a.least]
    out = {'people': len(rows), 'seen': len(seen), 'drawn_in_two_levels': over, 'least_outside_the_shipped_picture_px': {k: min((r[k] for r in seen), default=0) for k in ('middle', 'farthest')}}
    (top / 'levels.json').write_text(json.dumps({**out, 'rows': rows}, indent=1) + '\n')
    print(json.dumps(out))
    sys.exit(len(seen) < .8 * len(rows) or bool(over))


def dyed(a):
    """What is seen of everybody's clothes, without light, against their colours in people.json and against everybody else's of the same dress."""
    import numpy as np
    from PIL import Image
    from life_read import where
    m = lb.verify(a.life)
    if not a.views:
        a.views = a.out / 'dyed-views.json'
        a.views.write_text(json.dumps(along_the_street(m, 30, a.most), indent=1))
    views = json.loads(a.views.read_text())
    if not all((a.out / f"{v['name']}.png").is_file() for v in views):
        a.also += UNLIT
        shots(a)
    # The engine's view without light shows a colour and .45 of the 4 percent that every surface mirrors.
    srgb = lambda c: (1.055 * np.maximum(np.asarray(c, float) + .018, .0031308) ** (1 / 2.4) - .055) * 255
    worn = collections.defaultdict(list)
    for p in m['people']:
        if p['looks']['colours']:
            worn[p['dress']].append((p['id'], srgb(list(p['looks']['colours'].values()))))
    rows = []
    for v in views:
        im = np.asarray(Image.open(a.out / f"{v['name']}.png").convert('RGB')).astype(float)
        high, wide = im.shape[:2]
        f = wide / 2 / math.tan(math.radians(v['hfov'] / 2))
        h, t = math.radians(v['heading']), math.radians(v['pitch'])
        to, right = np.array([math.sin(h) * math.cos(t), math.cos(h) * math.cos(t), math.sin(t)]), np.array([math.cos(h), -math.sin(h), 0])
        above = np.cross(right, to)
        boxes = []
        for p in m['people']:
            e, n = where(p['path'], v['clock'])[:2] if p.get('path') else p['place'][:2]
            d = np.array([e - v['e'], n - v['n'], p['place'][2] - v['eye']])
            z = d @ to
            if not 2 < z < 16 or not p['looks']['colours']:
                continue
            x, tall = wide / 2 + f * (d @ right) / z, 1.72 * p['looks']['height']
            y = [high / 2 - f * ((d + [0, 0, up]) @ above) / z for up in (tall * .86, tall * .08)]
            box = [round(x - .17 * f / z), round(y[0]), round(x + .17 * f / z), round(y[1])]
            if box[0] > 0 and box[2] < wide and box[1] > 0 and box[3] < high:
                boxes.append((z, box, p))
        taken = np.zeros((high, wide), bool)        # by somebody nearer
        for z, (x0, y0, x1, y1), p in sorted(boxes, key=lambda b: b[0]):
            free = ~taken[y0:y1, x0:x1]
            wider = round(.16 * f / z)      # arms and skirts reach past the middle that is read
            taken[max(0, y0 - 20):y1 + 20, max(0, x0 - wider):x1 + wider] = True
            if free.mean() < .8:
                continue
            seen = im[y0:y1, x0:x1][free]
            share = {i: float((np.abs(seen[:, None] - c[None]).max(2) < 6).any(1).mean()) for i, c in worn[p['dress']]}
            mine = share.pop(p['id'])
            same = {i for i, c in worn[p['dress']] if c.shape == (q := srgb(list(p['looks']['colours'].values()))).shape and np.abs(c - q).max() < 6}
            others = [s for i, s in share.items() if i not in same]
            rows.append({'id': p['id'], 'dress': p['dress'], 'view': v['name'], 'm': round(z, 1), 'own': round(mine, 3), 'best_other': round(max(others, default=0), 3), 'middle_other': round(statistics.median(others), 3) if others else 0})
    told = [r for r in rows if max(r['own'], r['best_other']) > .1]     # less than that is a wall or a post before them
    right_one = [r for r in told if r['own'] >= r['best_other'] - .02]
    out = {'seen': len(rows), 'behind_something': len(rows) - len(told), 'own_colours_fit_best': len(right_one), 'own_share_median': round(statistics.median(r['own'] for r in told), 3) if told else 0,
           'others_share_median': round(statistics.median(r['middle_other'] for r in told), 3) if told else 0, 'not': [r for r in told if r not in right_one]}
    (a.out / 'dyed.json').write_text(json.dumps({**out, 'rows': rows}, indent=1) + '\n')
    print(json.dumps(out))
    sys.exit(not told or len(right_one) < .95 * len(told))


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    does = p.add_subparsers(dest='do', required=True)
    for name, run in (('hold', hold), ('shots', shots), ('dyed', dyed), ('film', film), ('rest', rest), ('gone', gone), ('levels', levels), ('cost', cost)):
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
        if name in ('shots', 'film', 'gone'):
            q.add_argument('--views', type=Path, required=True)
        if name == 'rest':
            q.add_argument('--life', type=Path, required=True)
            q.add_argument('--who', help='a walker of the list; the one with the longest rest near the route when left out')
            q.set_defaults(res=(960, 540))
        if name == 'dyed':
            q.add_argument('--life', type=Path, required=True)
            q.add_argument('--views', type=Path, help='made from the list when it is left out')
            q.add_argument('--most', type=int, default=12)
        if name == 'levels':
            q.add_argument('--life', type=Path, required=True)
            q.add_argument('--most', type=int, default=40)
            q.add_argument('--least', type=int, default=40, help='pixels of a farther outline that must be street in the shipped picture')
        if name in ('shots', 'dyed', 'gone', 'levels'):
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
