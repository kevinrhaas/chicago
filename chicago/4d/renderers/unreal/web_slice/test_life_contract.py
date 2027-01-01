#!/usr/bin/env python3
"""Hold the people of a year export to their contract (docs/unreal/TILES.md, "The people"). No engine is needed.

    python3 test_life_contract.py --export <dir with LIFE.json> --source <chicago/4d> --ground <export_tiles.mjs export> --work <empty dir> [--wrap '<cmd>']

It opens the web's page again for a second reading (life_export.mjs --witness), or takes one already made with --witness.
--ground is a tiles export of the same year, whole or only the tiles along the route: feet are held against its ground.
"""
import argparse
import collections
import json
import math
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import life_bundle as lb  # noqa: E402
from join_people import Glb, linear  # noqa: E402

p = argparse.ArgumentParser()
p.add_argument('--export', type=Path, required=True)
p.add_argument('--source', type=Path, required=True)
p.add_argument('--ground', type=Path, required=True)
p.add_argument('--work', type=Path, required=True)
p.add_argument('--witness', type=Path)
p.add_argument('--wrap', type=lambda s: s.split(), default=[])
a = p.parse_args()
W = a.work.resolve()
W.mkdir(parents=True, exist_ok=True)
if any(W.iterdir()):
    sys.exit(f'{W} is not empty')
GROUND = ('terrain', 'streets', 'yard_ground', 'frontage', 'working_bank', 'wharves', 'crossings')   # what people walk on
done = []


def check(what, ok, more=''):
    done.append(bool(ok))
    print(('ok    ' if ok else 'FAIL  ') + what + (f'  ({more})' if more else ''), flush=True)


def node(*more, wrap=()):
    r = subprocess.run([*wrap, 'node', str(HERE / 'life_export.mjs'), '--source', str(a.source), *map(str, more)], capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


# ---------------------------------------------------------------- whole, and made of these sources
m = lb.verify(a.export, source=a.source)
people, year = m['people'], m['scene']['id']
by = {q['id']: q for q in people}
walkers = [q for q in people if q.get('path')]
check('the export is whole and its sources are as they were', True, f"{len(people)} people, {len(m['dresses'])} dresses, {len(walkers)} ways, {m['totals']['bytes'] / 1e6:.1f} MB, {len(m['inputs'])} sources")

# ---------------------------------------------------------------- the web's own list, read a second way
if not a.witness:
    a.witness = W / 'witness.json'
    code, said = node('--year', year, '--out', a.export, '--witness', a.witness, wrap=a.wrap)
    if code:
        sys.exit(said)
seen = json.loads(a.witness.read_text())
route, reach = np.array(seen['route'], float), seen['reach_m']


def off_route(x):
    best = np.inf
    for s, t in zip(route, route[1:]):
        d = t - s
        k = np.clip((np.asarray(x, float) - s) @ d / (d @ d), 0, 1)
        best = min(best, np.linalg.norm(s + k * d - x))
    return best


def off_way(w, x):
    s, t = np.array(w['from']), np.array(w['to'])
    k = np.clip((np.asarray(x, float) - s) @ (t - s) / ((t - s) @ (t - s)), 0, 1)
    return float(np.linalg.norm(s + k * (t - s) - x))


days = {r['person']: r for r in seen['days_list']}
check("the count is the day's own list in a page opened afresh", set(days) == set(by), f'{len(days)} there, {len(by)} here')
check('everybody wears what the day says', all(days[k]['asset_id'] == q['dress'] for k, q in by.items() if k in days))
moved = {k: math.dist(q['place'][:2], (days[k]['at']['e'], days[k]['at']['n'])) for k, q in by.items() if k in days and not q.get('path')}
check("those who stand are at the day's place, or in the ring the crowd makes round it", max(moved.values()) < 2, f"{sum(v > .01 for v in moved.values())} of {len(moved)} stand in a ring, at most {max(moved.values()):.2f} m from the place")
drawn, figures, far, late, errands = {}, {}, [], [], set()
whole = {r['person'] for r in seen['days_list'] if r.get('whole_figure')}        # figures of the page's own, who potter about their place from the first second
for stop in seen['drawn']:
    figures.update({f['id']: f for f in stop['figures']})
    for c in stop['crowd']:
        drawn.setdefault(c['id'], []).append((c['e'], c['n'], c['id'] in stop['listed']))
for k, rows in drawn.items():
    for e, n, listed in rows:
        if not listed:
            errands.add(k)          # on their way home or to a neighbour's door: the page's own doing of the moment, off the day's list
        elif k in by:
            q = by[k]
            far.append((off_way(q['path'], (e, n)) if q.get('path') else math.dist(q['place'][:2], (e, n)), k))
        elif off_route((e, n)) <= reach - 1:
            late.append(k)
off_list = {k for k in errands - set(by) if any(off_route(r[:2]) <= reach - 1 for r in drawn[k])}
check("everybody the page's own crowd draws within reach is in the file", not late, f'{len(drawn)} drawn from {len(seen["drawn"])} places; not here: {sorted(set(late))[:5]}; {len(off_list)} more, off the day\'s list, were called out for the moment (another visit has others): {sorted(off_list)}')
not_seen = [k for k, q in by.items() if k not in drawn and k not in figures and k not in whole and min(off_route(x) for x in ([q['path']['from'], q['path']['to']] if q.get('path') else [q['place'][:2]])) <= reach - 1]
check('and everybody in the file is drawn by the page', not not_seen, f'not drawn: {not_seen[:5]}; not asked of the {len(whole)} whole figures, who move: {sorted(whole)}')


def where(w, t):
    """The round of one walker, worked out here from docs/unreal/TILES.md and not from the exporter's code."""
    x, go, out = (t + w['start_s']) % w['round_s'], w['length_m'] / w['speed_m_s'], math.degrees(math.atan2(w['to'][0] - w['from'][0], w['to'][1] - w['from'][1]))
    s, t_, rest, face = w['from'], w['to'], w['rest_at_to_s'], out
    if x >= go + rest:
        x, s, t_, rest, face = x - go - rest, w['to'], w['from'], w['rest_at_from_s'], out + 180
    k, u = min(1, x / go), min(1, max(0, (x - go - rest + w['turn_s']) / w['turn_s']))
    return s[0] + (t_[0] - s[0]) * k, s[1] + (t_[1] - s[1]) * k, face + (180 if w['turns'] == 'right' else -180) * u * u * (3 - 2 * u), x < go


# Two people told to stand on one spot are set in a ring in the order of their distance from the visitor, on the web too:
# whoever differs between the two ends of the route is held to the nearer of the two.
runs, half = [collections.defaultdict(list), collections.defaultdict(list)], len(seen['timeline']) // 2
for i, row in enumerate(seen['timeline']):
    for k, e, n, heading, walk in row['at']:
        q = by[k]
        x, y, face, _ = where(q['path'], row['t']) if q.get('path') else (*q['place'][:2], q['heading_deg'], 0)
        runs[i >= half][k].append((math.dist((x, y), (e, n)), abs((face - heading + 180) % 360 - 180)))
off = {k: min((tuple(map(max, zip(*run[k]))) for run in runs if k in run)) for k in set(runs[0]) | set(runs[1])}
turning = [k for k in off if k in runs[0] and k in runs[1] and abs(max(runs[0][k])[0] - max(runs[1][k])[0]) > .02]
far_off = max(off.values())
check("everybody is where a crowd run in other steps has them, walkers at every moment of their round", set(off) == set(by) and far_off[0] < .02 and max(v[1] for v in off.values()) < 1.5,
      f"{len(off)} of {len(by)} people, {sum(len(v) for r in runs for v in r.values())} sightings over {seen['timeline'][-1]['t']:.0f} s: at most {far_off[0] * 100:.2f} cm and {max(v[1] for v in off.values()):.2f} degrees off; {len(turning)} stand elsewhere in their ring for a visitor at the other end: {turning}")
far = sorted((d, k) for d, k in far if k not in whole and k not in turning)
aside = [(round(d, 2), k) for d, k in far if d > .02]
check('and the visitor sees them there: at their place, or on the way they walk', len(aside) < .01 * len(far) and far[-1][0] < 1, f'{len(far)} sightings in the running page; {len(aside)} had stepped aside for somebody: {aside}')

# ---------------------------------------------------------------- reading a glb's poses

def turn(q):
    x, y, z, w = q.T
    return np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w),
                     2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1).reshape(-1, 3, 3)


def still(g):
    """Every node's matrix in a file's own pose."""
    return played(g, None)[1][0]


def played(g, name):
    """times, and every node's matrix at each: [time, node, 4, 4]."""
    an = next(x for x in g.j['animations'] if x['name'] == name) if name else {'channels': []}
    times = max((g.real(s['input'])[:, 0] for s in an['samplers']), key=len) if name else np.zeros(1)
    nodes, moves = g.j['nodes'], collections.defaultdict(dict)
    for c in an['channels']:
        s = an['samplers'][c['sampler']]
        t, v = g.real(s['input'])[:, 0], g.real(s['output'])
        moves[c['target']['node']][c['target']['path']] = np.stack([np.interp(times, t, v[:, k]) for k in range(v.shape[1])], -1)
    parent = {c: i for i, nd in enumerate(nodes) for c in nd.get('children', [])}
    out = np.zeros((len(times), len(nodes), 4, 4))
    ready = set()

    def fill(i):
        if i in ready:
            return
        nd, n = nodes[i], len(times)
        if 'matrix' in nd:
            own = np.broadcast_to(np.array(nd['matrix']).reshape(4, 4).T, (n, 4, 4))
        else:
            get = lambda k, d: moves[i].get(k, np.broadcast_to(np.array(nd.get(k, d), float), (n, len(d))))
            q = get('rotation', (0, 0, 0, 1))
            own = np.zeros((n, 4, 4))
            own[:, :3, :3] = turn(q / np.linalg.norm(q, axis=1, keepdims=True)) * get('scale', (1, 1, 1))[:, None, :]
            own[:, :3, 3], own[:, 3, 3] = get('translation', (0, 0, 0)), 1
        if i in parent:
            fill(parent[i])
            own = out[:, parent[i]] @ own
        out[:, i] = own
        ready.add(i)
    for i in range(len(nodes)):
        fill(i)
    return times, out


# ---------------------------------------------------------------- walls, water, ground
ours, webs = seen['amiss']['file'], seen['amiss']['web']
for what in ('in_a_wall', 'in_water'):
    check(f"nobody is {what.replace('_', ' ')} who is not there on the web", set(ours[what]) <= set(webs[what]), f'{len(ours[what])} here, {len(webs[what])} on the web')

town = json.loads((a.ground / 'MANIFEST.json').read_text())
mine = {e['path']: e['sha256'] for e in m['inputs']}
if town['scene']['id'] != year or any(mine.get(e['path'], e['sha256']) != e['sha256'] for e in town['inputs'] if e['path'].startswith('data/')):
    sys.exit(f'{a.ground} is not the ground these people were read on')
flat_, names = {}, collections.Counter()
for key, tile in town['tiles'].items():
    file = a.ground / f'tiles/{key}/tile.glb'
    if key == 'outer' or not file.is_file():
        continue
    g, parts = Glb(file), []
    for nd in g.j['nodes']:
        if 'mesh' in nd and nd['name'].split('__')[0] in GROUND and 'water' not in nd['name']:
            names[nd['name'].split('__')[0]] += 1
            at = np.array(nd.get('translation', (0, 0, 0)), float)
            for pr in g.j['meshes'][nd['mesh']]['primitives']:
                parts.append((g.real(pr['attributes']['POSITION']) + at)[g.raw(pr['indices'])[0].reshape(-1, 3).astype(int)])
    if parts:
        flat_[key] = np.concatenate(parts) + np.array(tile['origin'], float)


def models_at(e, n, y):
    """The surface nearest to y on the porches and steps of the buildings that stand near: these are models of their own, placed in the tiles."""
    got = []
    for key in {f'e{math.floor((e + d) / 200)}_n{math.floor((n + c) / 200)}' for d in (-40, 40) for c in (-40, 40)} & set(flat_):
        for s in json.loads((a.ground / f'tiles/{key}/instances.json').read_text())['structures']:
            o = np.array(town['tiles'][key]['origin'], float) * (s.get('frame') != 'world')
            at = np.array(s['matrix'], float).reshape(4, 4).T
            at[:3, 3] += o
            if math.dist((at[0, 3], -at[2, 3]), (e, n)) > 40:
                continue
            g = Glb(a.source / 'assets' / s['asset'])
            world = still(g)
            for i, nd in enumerate(g.j['nodes']):
                for pr in g.j['meshes'][nd['mesh']]['primitives'] if 'mesh' in nd else ():
                    v = g.real(pr['attributes']['POSITION'])
                    with np.errstate(all='ignore'):        # numpy's alarms on this Mac's own matrix library are false
                        model = (np.c_[v, np.ones(len(v))] @ (at @ world[i]).T)[:, :3][g.raw(pr['indices'])[0].reshape(-1, 3).astype(int)]
                    got += surfaces(model, e, n)
    return min(got, key=lambda h: abs(h - y)) if got else None


def surfaces(t, e, n):
    """The height of every one of these triangles that lies over or under (e, n)."""
    x, z = t[:, :, 0] - e, t[:, :, 2] + n
    near = (x.min(1) <= 1e-4) & (x.max(1) >= -1e-4) & (z.min(1) <= 1e-4) & (z.max(1) >= -1e-4)
    t, x, z = t[near], x[near], z[near]
    det = (z[:, 1] - z[:, 2]) * (x[:, 0] - x[:, 2]) + (x[:, 2] - x[:, 1]) * (z[:, 0] - z[:, 2])
    t, x, z, det = (v[abs(det) > 1e-9] for v in (t, x, z, det))
    u = ((z[:, 1] - z[:, 2]) * -x[:, 2] + (x[:, 2] - x[:, 1]) * -z[:, 2]) / det
    v = ((z[:, 2] - z[:, 0]) * -x[:, 2] + (x[:, 0] - x[:, 2]) * -z[:, 2]) / det
    on = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
    return [float(h) for h in (u * t[:, 0, 1] + v * t[:, 1, 1] + (1 - u - v) * t[:, 2, 1])[on]]


# What is held against a foot is the TOP of the ground a visitor sees. The sheets lie over one another, a street 6 cm over the
# earth under it, and a foot on the earth is under the street: the surface nearest to the foot would say that all is well.
# A shoe's middle, and what lies under the rest of it: boards have gaps narrower than a shoe, and he who steps up on one has his foot over it before his middle is.
SHOE = ((0, 0), *((d * s, c * s) for s in (.06, .12) for d, c in ((1, 0), (-1, 0), (0, 1), (0, -1))))
feet, nowhere, on_steps = [], [], set()
for q in people:
    spots = [tuple(q['place'])]
    if w := q.get('path'):
        s, y = zip(*w['ground'])
        for d in np.append(np.arange(0, w['length_m'], .1), w['length_m']):
            k = d / w['length_m']
            spots.append((w['from'][0] + (w['to'][0] - w['from'][0]) * k, w['from'][1] + (w['to'][1] - w['from'][1]) * k, float(np.interp(d, s, y))))
    at = np.array(spots)
    lo, hi = at.min(0) - .1, at.max(0) + .1
    parts = [t[(t[:, :, 0].min(1) <= hi[0]) & (t[:, :, 0].max(1) >= lo[0]) & (t[:, :, 2].min(1) <= -lo[1]) & (t[:, :, 2].max(1) >= -hi[1])] for t in flat_.values()]
    under = np.concatenate(parts)
    for e, n, y in spots:
        rows = [[h for h in surfaces(under, e + d, n + c) if abs(h - y) < 1.5] for d, c in SHOE]
        if not any(rows):
            nowhere.append((q['id'], round(e, 1), round(n, 1)))
            continue
        # A foot may be no lower than what lies under its middle, and no higher than the highest thing under the shoe.
        deep, high = max(rows[0], default=-np.inf) - y, y - max(h for r_ in rows for h in r_)
        if high > .05:
            on_steps.add(q['id'])
            if (h := models_at(e, n, y)) is not None:
                high = min(high, abs(y - h))
        feet.append((max(deep, high, 0), 'under' if deep > high else 'over', q['id'], round(float(e), 1), round(float(n), 1)))
over = collections.defaultdict(list)
for f in feet:
    if f[0] > .05:
        over[f[2]].append((round(f[0] * 100, 1), *f[1:2], *f[3:]))
check('feet are within 5 cm of the top of the ground the tiles draw', feet and not over and not nowhere,
      f"{len(feet)} spots of {len(people)} people, median {np.median([f[0] for f in feet]) * 100:.1f} cm, worst {max(feet)[0] * 100:.1f} cm; over 5 cm: {sum(map(len, over.values()))} spots of {len(over)} people {[(k, len(v), max(v)) for k, v in over.items()]}; {len(nowhere)} spots off the tiles {nowhere[:3]}; {len(on_steps)} people stand on a building's steps; "
      f"the exporter raised {m.get('ground', {}).get('raised')} from the web's own height")

# ---------------------------------------------------------------- the movements


def skinned(g, world, keep):
    """Every vertex `keep` takes, at each time: [time, vertex, 3]."""
    out = []
    for nd in g.j['nodes']:
        if 'mesh' not in nd:
            continue
        sk = g.j['skins'][nd['skin']]
        inv = g.real(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
        bones = world[:, sk['joints']] @ inv
        for pr in g.j['meshes'][nd['mesh']]['primitives']:
            v, j, w = g.real(pr['attributes']['POSITION']), g.raw(pr['attributes']['JOINTS_0'])[0].astype(int), g.real(pr['attributes']['WEIGHTS_0'])
            pick = keep(v, [g.j['nodes'][k]['name'] for k in sk['joints']], j, w)
            if not pick.any():
                continue
            v, j, w = np.c_[v[pick], np.ones(pick.sum())], j[pick], w[pick] / w[pick].sum(1, keepdims=True)
            out.append(np.einsum('vk,tvkab,vb->tva', w, bones[:, j], v)[..., :3])
    return np.concatenate(out, 1)


said = collections.defaultdict(list)
for name, d in m['dresses'].items():
    g = Glb(a.export / d['file'])
    for move in ('stand', 'talk', 'walk'):
        times, world = played(g, move)
        joints = world[:, sorted({k for s in g.j['skins'] for k in s['joints']})][..., :3, 3]
        step = np.linalg.norm(np.diff(joints, axis=0), axis=2)                         # how far each joint goes from one key to the next
        speed = np.diff(joints, axis=0)
        jerk = np.linalg.norm(np.diff(np.concatenate([speed, speed[:1]]), axis=0), axis=2)   # the last one is over the seam
        said['gap'].append((np.linalg.norm(joints[-1] - joints[0], axis=1).max(), name, move))
        said['seam'].append((jerk[-1].max() / max(jerk[:-1].max(), 1e-3), name, move))
        said['still'].append((step.max(), name, move))
        low = {}
        for side in 'lr':
            sole = skinned(g, world, lambda v, names, j, w: np.array([names[k] in (f'foot_{side}', f'ball_{side}') for k in range(len(names))])[j[np.arange(len(j)), w.argmax(1)]] & (v[:, 1] < .05))
            low[side] = sole
        both = np.minimum(low['l'][..., 1].min(1), low['r'][..., 1].min(1))
        said['low'].append((abs(both).max(), name, move, round(float(both.min()), 4), round(float(both.max()), 4)))
        if move == 'walk':
            told = d['movements']['walk']
            said['stride'].append((abs(told['stride_m'] * told['strides'] - told['speed_m_s'] * times[-1]), name))
            for side, sole in low.items():
                # The body goes forward at the walker's pace, and a shoe that bears him must not: how far its lowest part goes over the ground while it is down.
                ground = sole + np.c_[np.zeros(len(times)), np.zeros(len(times)), told['speed_m_s'] * times][:, None]
                down = sole[..., 1] < np.minimum(.012, both[:, None] + .008)
                go = np.linalg.norm(np.diff(ground[..., [0, 2]], axis=0), axis=2)
                held = down[1:] & down[:-1]
                if held.any(1).mean() < .4:
                    said['slip'].append((9, name, side, 'hardly ever down'))
                    continue
                rows = [np.median(go[i][held[i]]) for i in range(len(go)) if held[i].any()]
                said['slip'].append((sum(rows) / told['strides'], name, side, round(len(rows) / len(go), 2)))
top = {k: max(v) for k, v in said.items()}
check('movements close: the last key is the first', top['gap'][0] < 1e-4, f"{len(said['gap'])} movements, at most {top['gap'][0] * 1000:.3f} mm")
check('and run on over the seam no more roughly than anywhere else', top['seam'][0] < 1.5, f'{top["seam"][0]:.2f} of the roughest step elsewhere: {top["seam"][1:]}')
check('no joint leaps from one key to the next', top['still'][0] < .2, f"at most {top['still'][0] * 100:.1f} cm in a thirtieth of a second: {top['still'][1:]}")
check("a walk's strides are as long as the ground it covers", top['stride'][0] < 1e-3, f"{min(d['movements']['walk']['stride_m'] for d in m['dresses'].values()):.3f} to {max(d['movements']['walk']['stride_m'] for d in m['dresses'].values()):.3f} m, at {m['pace_m_s']} m/s, within {top['stride'][0] * 1000:.2f} mm")
check('a shoe that is down stays where it is', top['slip'][0] < .06, f"at most {top['slip'][0] * 100:.1f} cm in a whole stride: {top['slip'][1:]}; median {np.median([s[0] for s in said['slip']]) * 100:.1f} cm")
check('the lowest shoe is within 5 cm of the ground all through', top['low'][0] < .05, f"at most {top['low'][0] * 100:.1f} cm: {top['low'][1:]}")

# ---------------------------------------------------------------- not clones
looks = collections.Counter((q['dress'], q['looks']['height'], json.dumps(q['looks']['colours'], sort_keys=True), json.dumps(q['looks']['build'], sort_keys=True)) for q in people)
coats = collections.Counter((q['dress'], json.dumps([q['looks']['colours'], q['looks']['skin_tint'], q['looks']['hair'], q['looks'].get('without')], sort_keys=True)) for q in people)
heights = [q['looks']['height'] for q in people]
check('everybody has their own colours, height and build', len(looks) == len(people), f'{len(looks)} different of {len(people)}; by colours alone {len(coats)}; heights {min(heights):.3f} to {max(heights):.3f} of their dress')

# ---------------------------------------------------------------- a dress's own colours are those of its pictures
unlike, asked = [], 0
for name, d in m['dresses'].items():
    g, got = Glb(a.export / d['file']), {}
    for x in g.j['materials']:
        pbr = x['pbrMetallicRoughness']
        colour = np.array(pbr.get('baseColorFactor', (1, 1, 1))[:3], float)
        if 'baseColorTexture' in pbr:
            px = np.asarray(g.picture(pbr['baseColorTexture']['index']).convert('RGBA'), float) / 255
            colour = colour * linear(px[..., :3])[px[..., 3] > .5].mean(0)
        got[x['name']] = colour
    for piece, told in [*d['colours'].items(), ('skin', d['skin'])]:
        asked += 1
        if piece not in got or (abs(got[piece] - told) > .001 + .02 * got[piece]).any():
            unlike.append((name, piece, told, got[piece].round(4).tolist() if piece in got else 'not in the file'))
check("a dress's colours in LIFE.json are those of its file, pictures and all", not unlike, f'{asked} pieces of {len(m["dresses"])} dresses; {len(unlike)} unlike: {unlike[:4]}')

# ---------------------------------------------------------------- the importer can take them
r = subprocess.run([sys.executable, str(HERE / 'join_people.py'), '--figures', str(a.export / 'life/dresses'), '--out', str(W / 'joined')], capture_output=True, text=True)
report = json.loads((W / 'joined/people.json').read_text()) if r.returncode == 0 else []
check('join_people.py joins every dress', {x['dress'] for x in report} == set(m['dresses']), r.stderr.strip()[-300:] or f"{len(report)} dresses, {sum(sum(x['levels'][0]['triangles'].values()) for x in report)} triangles near by, {sum(f.stat().st_size for f in (W / 'joined').glob('*.glb')) / 1e6:.1f} MB")
ok = bool(report)
for x in report:
    g = Glb(W / 'joined' / x['levels'][0]['file'])
    ok &= len(g.j['meshes']) == 1 and [s['name'] for s in g.j['materials']] == ['skin', 'cloth', 'hair'] and {n['name'].rsplit('_', 1)[1] for n in g.j['animations']} == {'stand', 'talk', 'walk'} and len(x['levels']) == 3
check('each is one mesh with three surfaces, three movements and three levels', ok)

# ---------------------------------------------------------------- what must be refused


def refused(what, says, code, text):
    check(f'refused: {what}', code == 1 and says in text, text.strip().splitlines()[-1][:160] if text.strip() else 'nothing said')


def read(folder, *more):
    r = subprocess.run([sys.executable, str(HERE / 'life_bundle.py'), 'verify', str(folder), *more], capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


bad = W / 'harmed'
shutil.copytree(a.export / 'life', bad / 'life')
shutil.copy(a.export / 'LIFE.json', bad)
check('the copy is taken before it is harmed', read(bad)[0] == 0)
victim = bad / next(iter(m['dresses'].values()))['file']
whole = victim.read_bytes()
victim.write_bytes(whole[:len(whole) // 2])
refused('a dress cut short', 'bytes', *read(bad))
victim.write_bytes(whole[:-100] + bytes(100))
refused('a dress of the right size with other bytes in it', 'not the bytes', *read(bad))
victim.unlink()
refused('a dress gone', 'missing', *read(bad))
victim.write_bytes(whole)
refused('people of another year', 'not of 1871', *read(bad, '--scene', '1871'))
refused('the tiles beside them taken for people', 'not finish', *read(a.ground))
(bad / 'MANIFEST.json').write_text(json.dumps({'scene': {'id': '1871'}, 'inputs': []}))
refused('people beside the town of another year', 'the town beside them', *read(bad))
refused('and the exporter will not write there', 'holds the town of 1871', *node('--year', year, '--out', bad))
(bad / 'MANIFEST.json').write_text(json.dumps({'scene': {'id': year}, 'inputs': [{'path': f'data/scenes/{year}.json', 'sha256': '0' * 64}]}))
refused('a town made from other records', 'other records', *node('--year', year, '--out', bad))
(bad / 'MANIFEST.json').unlink()
refused('another year over these people', f'holds the people of {year}', *node('--year', '1812', '--out', bad, '--route', HERE / f"routes/{m['options']['route']['file']}"))
stamp = json.loads((bad / 'LIFE.json').read_text())
row = next(e for e in stamp['inputs'] if e['path'].endswith('crowd.js'))
row['sha256'] = '0' * 64
stamp['source']['inputs_digest'] = lb.payload_digest(stamp['inputs'])
(bad / 'LIFE.json').write_text(json.dumps(stamp))
refused('people made from a file that has changed since', 'crowd.js', *read(bad, '--source', str(a.source)))
code, said_ = node('--year', year, '--out', bad, '--check')
check('and the exporter calls them stale by that file', code == 3 and 'crowd.js' in said_, said_.strip())
code, said_ = node('--year', year, '--out', a.export, '--check')
check('unchanged sources write nothing and open no browser', code == 0 and '"unchanged":true' in said_, said_.strip())

print(f'{sum(done)} of {len(done)} ok')
sys.exit(0 if all(done) else 1)
