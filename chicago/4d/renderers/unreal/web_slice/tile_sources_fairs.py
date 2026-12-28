"""The fair scenes' own records against their tiles, place by place (called by tile_sources.py).

A fair is one layer, `context`, drawn by code from data/context/<scene>.json, so a count of pieces says
little and a total of a kind says nothing about where they stand. Each record is therefore looked for at
its own place: a building by the roof over its own middle at the height the record gives, a track or a
street by something laid along the whole of it, a tree by its stem. Needs numpy.
"""
import base64, collections, json, math, os, re, struct, subprocess
import numpy as np


def shape(path):
    """The triangles of a placed piece in its nearest form, about its own foot."""
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    g, at, out = json.loads(b[20:20 + n]), 28 + n, []
    near = next(x for x in g['nodes'] if x['name'].endswith('_L0'))
    for pr in g['meshes'][near['mesh']]['primitives']:
        a, i = g['accessors'][pr['attributes']['POSITION']], g['accessors'][pr['indices']]
        v, w = g['bufferViews'][a['bufferView']], g['bufferViews'][i['bufferView']]
        r = np.ndarray((a['count'], 3), '<f4', b, at + v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', 12), 4))
        q = np.frombuffer(b, {5125: '<u4', 5123: '<u2'}[i['componentType']], i['count'], at + w.get('byteOffset', 0) + i.get('byteOffset', 0))
        out.append(r[q].reshape(-1, 3, 3).astype(float))
    return np.concatenate(out)


def turned(p, q):
    """Points turned by a quaternion (x, y, z, w)."""
    v, w = np.array(q[:3], float), q[3]
    t = 2 * np.cross(np.broadcast_to(v, p.shape), p)
    return p + w * t + np.cross(np.broadcast_to(v, p.shape), t)


class Roofs:
    """What stands over a point: the triangles of the `context` layer and of the ground, by tile."""

    def __init__(self, check, parts):
        self.c, self.parts, self.t, self.got = check, parts, check.t.m['grid']['tile_m'], {}
        self.boxes, self.shapes, self.corners = {}, {}, None

    def key(self, e, n):
        return f'e{int(np.floor(e / self.t))}_n{int(np.floor(n / self.t))}'

    def has(self, p):
        return not self.c.t.m['partial'] or self.key(*p) in self.c.t.m['tiles']

    def tile(self, key):
        if key not in self.got:
            i, j = map(int, re.match(r'e(-?\d+)_n(-?\d+)$', key).groups())
            by = {'context': [], 'terrain': []}
            for layer, _, t in self.parts(self.c.t.root, key, lambda layer, mat: layer in by):
                by[layer].append(t + np.array([(i + .5) * self.t, 0, -(j + .5) * self.t]))
            for t in self.pieces(key):
                by['context'].append(t + np.array([(i + .5) * self.t, 0, -(j + .5) * self.t]))
            self.got[key] = {k: np.concatenate(v) if v else np.zeros((0, 3, 3)) for k, v in by.items()}
        return self.got[key]

    def pieces(self, key):
        """The triangles of what is placed by a list and not merged: a mass or a house of a kind drawn many times
        over. A piece less than 2 m wide and deep (a lamp, a post) roofs nothing and is passed by."""
        p = os.path.join(self.c.t.root, 'tiles', key, 'instances.json')
        if not os.path.exists(p):
            return
        for g in json.load(open(p))['instances']:
            if g['layer'] != 'context':
                continue
            if g['prototype'] not in self.shapes:
                self.shapes[g['prototype']] = shape(os.path.join(self.c.t.root, 'prototypes', g['prototype'] + '.glb'))
            t = self.shapes[g['prototype']]
            size = np.ptp(t.reshape(-1, 3), axis=0)
            for r in g['rows']:
                if max(size[0] * abs(r[7]), size[2] * abs(r[9])) >= 2:
                    yield turned(t * r[7:10], r[3:7]) + r[:3]

    def box(self, key, layer):
        if (key, layer) not in self.boxes:
            t = self.tile(key)[layer][:, :, [0, 2]]
            self.boxes[key, layer] = t.min(1), t.max(1)
        return self.boxes[key, layer]

    def at(self, layer, e, n):
        """The heights of every triangle of `layer` that covers the point. A triangle lies in one tile and may reach
        into the next, so the tiles within 40 m are looked through too."""
        near = {self.key(e + a, n + b) for a in (-40, 0, 40) for b in (-40, 0, 40)} & set(self.c.t.m['tiles'])
        got = []
        for key in near:
            t = self.tile(key)[layer]
            if len(t):
                lo, hi = self.box(key, layer)
                got.append(t[(lo[:, 0] <= e) & (hi[:, 0] >= e) & (lo[:, 1] <= -n) & (hi[:, 1] >= -n)])
        t = np.concatenate(got) if got else np.zeros((0, 3, 3))
        if not len(t):
            return np.zeros(0)
        x, z = t[:, :, 0] - e, t[:, :, 2] + n
        k = (x.min(1) <= 0) & (x.max(1) >= 0) & (z.min(1) <= 0) & (z.max(1) >= 0)
        t, x, z = t[k], x[k], z[k]
        d = (x[:, 1] - x[:, 0]) * (z[:, 2] - z[:, 0]) - (x[:, 2] - x[:, 0]) * (z[:, 1] - z[:, 0])
        f = np.abs(d) > 1e-9
        t, x, z, d = t[f], x[f], z[f], d[f]
        u = (-x[:, 0] * (z[:, 2] - z[:, 0]) + (x[:, 2] - x[:, 0]) * z[:, 0]) / d
        v = (-(x[:, 1] - x[:, 0]) * z[:, 0] + x[:, 0] * (z[:, 1] - z[:, 0])) / d
        on = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
        y = t[:, 0, 1] + u * (t[:, 1, 1] - t[:, 0, 1]) + v * (t[:, 2, 1] - t[:, 0, 1])
        return y[on]

    def rise(self, e, n):
        """How high the highest thing over the point stands above the ground there (None: nothing)."""
        top, ground = self.at('context', e, n), self.at('terrain', e, n)
        return float(top.max() - (ground.max() if len(ground) else top.min())) if len(top) else None

    def tip(self, e, n, r=1.0):
        """How high the highest corner of anything within `r` m stands above the ground there (None: nothing)."""
        ground, near = self.at('terrain', e, n), {self.key(e + a, n + b) for a in (-40, 0, 40) for b in (-40, 0, 40)} & set(self.c.t.m['tiles'])
        v = np.concatenate([self.tile(k)['context'].reshape(-1, 3) for k in near] or [np.zeros((0, 3))])
        v = v[np.hypot(v[:, 0] - e, v[:, 2] + n) <= r, 1]
        return float(v.max() - ground.max()) if len(v) and len(ground) else None

    def whole(self, corners):
        """How many of the web's own corners (whole cm, base64) stand in the tiles, within a centimetre each way?"""
        if self.corners is None:
            self.corners = np.unique(np.concatenate([np.unique(packed(np.round(100 * self.tile(k)['context'].reshape(-1, 3)))) for k in self.c.t.m['tiles'] if k != 'outer']))
        v = packed(np.frombuffer(base64.b64decode(corners), '<i4').reshape(-1, 3))
        got = np.zeros(len(v), bool)
        for q in ((i << 40) + (j << 18) + k for i in (-1, 0, 1) for j in (-1, 0, 1) for k in (-1, 0, 1)):
            at = np.minimum(np.searchsorted(self.corners, v + q), len(self.corners) - 1)
            got |= self.corners[at] == v + q
        return len(v), int(got.sum())

    def low(self, e, n, up, over=0.0):
        """Does something lie over the point no more than `up` m from a height `over` the ground?"""
        y, ground = self.at('context', e, n), self.at('terrain', e, n)
        return bool(len(y) and len(ground) and (np.abs(y - ground.max() - over) <= up).any())


def packed(v):
    """Corners in whole cm (x, y, z) as one number each."""
    v = v.astype('i8')
    return ((v[:, 0] + 2**21) << 40) + ((v[:, 2] + 2**21) << 18) + v[:, 1] + 2**14


def middles(pts, inside):
    """Points well inside an outline: its middle, and four halfway from there to its corners."""
    z = np.array(pts, float)
    m = z.mean(0)
    return [p for p in [m] + [(m + q) / 2 for q in z] if inside([list(q) for q in z], *p)] or [m]


def stands(c, roofs, what, records, high, inside, own, share=.7, drawn=()):
    """Every record's outline is roofed at `share` of the height it gives, or more, at three in four of its middles. In
    `drawn` are the ids of what the web's own code was found to draw whole: what is open, stepped or pointed may be lower there."""
    ok, lost, low, reasons, lower = 0, [], [], collections.Counter(), []
    records = [r for r in records if all(roofs.has(p) for p in r['pts'])]
    for r in records:
        want = high(r)
        got = [roofs.rise(*p) for p in middles(r['pts'], inside)]
        if sum(g is not None and g >= share * want for g in got) >= .75 * len(got):
            ok += 1
        elif r['id'].rsplit(':', 1)[0] in drawn:
            reasons["whole as the web draws it, and lower than the record's height over part of its outline"] += 1
            lower.append(r['id'])
        elif any(inside(o, *p) for o in own for p in middles(r['pts'], inside)):
            reasons['a building with a model of its own stands there'] += 1
        else:
            lost.append(r['id'])
            low.append((r['id'], round(want, 1), [None if g is None else round(g, 1) for g in got]))
    c.row('context', what, len(records), ok, reasons)
    if lower:
        c.rows[-1]['note'] = ', '.join(lower)
    if lost:
        c.rows[-1]['first_missing'] = low[:8]


def along(c, roofs, what, lines, up, step=4.0, wide=0.0, over=0.0):
    """Every line (id, [[e, n], ...]) has something of `context` all along it, within `up` m of a height `over` the ground."""
    ok, lost = 0, []
    lines = [(name, pts) for name, pts in lines if all(roofs.has(p) for p in pts)]
    for name, pts in lines:
        miss = n = 0
        for (a, b), (x, y) in zip(pts, pts[1:]):
            long = np.hypot(x - a, y - b)
            if not long:
                continue
            for s in np.arange(step / 2, long, step):
                p = np.array([a + (x - a) * s / long, b + (y - b) * s / long])
                side = np.array([(b - y) / long, (x - a) / long])
                n += 1
                miss += not any(roofs.low(*(p + side * w), up, over) for w in ((0, wide, -wide) if wide else (0,)))
        if n and miss <= .05 * n:
            ok += 1
        else:
            lost.append((name, f'{miss} of {n} points bare'))
    c.row('context', what, len(lines), ok)
    if lost:
        c.rows[-1]['first_missing'] = lost[:8]


def over_ground(c, roofs, what, lines, step=8.0):
    """At how many points along the lines does what is laid there lie under the bare ground, which then shows?"""
    n, under, first = 0, 0, []
    for name, pts in lines:
        for (a, b), (x, y) in zip(pts, pts[1:]):
            long = np.hypot(x - a, y - b)
            for s in np.arange(step / 2, long, step):
                p = (a + (x - a) * s / long, b + (y - b) * s / long)
                if not roofs.has(p):
                    continue
                ground, laid = roofs.at('terrain', *p), roofs.at('context', *p)
                laid = laid[np.abs(laid - ground.max()) <= 1] if len(ground) else laid[:0]
                if len(laid):
                    n += 1
                    if laid.max() < ground.max():
                        under += 1
                        first.append((name, round(p[0], 1), round(p[1], 1), round(float(laid.max() - ground.max()), 3)))
    c.row('context', what, n, n - under)
    if first:
        c.rows[-1]['first_missing'] = first[:8]


def placed(c, roofs):
    """{structure id: (e, n)} of every model that stands in the tiles."""
    at = {}
    for key in c.t.m['tiles']:
        p = os.path.join(c.t.root, 'tiles', key, 'instances.json')
        if key != 'outer' and os.path.exists(p):
            i, j = map(int, re.match(r'e(-?\d+)_n(-?\d+)$', key).groups())
            for s in json.load(open(p))['structures']:
                at[s['id']] = (s['matrix'][12] + (i + .5) * roofs.t, -s['matrix'][14] + (j + .5) * roofs.t)
    return at


def lent_models(c, roofs):
    """The 1904 houses that stand in 1893 too: each at the place, and by the file, the scene's index gives."""
    at, m = placed(c, roofs), c.doc('sidecars/1893_downtown/index.json')['context_models']
    m = [x for x in m if roofs.has((x['placement']['local_e'], x['placement']['local_n']))]
    good = [x for x in m if x['id'] in at and np.hypot(at[x['id']][0] - x['placement']['local_e'], at[x['id']][1] - x['placement']['local_n']) < .05]
    c.row('structures', 'houses lent by 1904, at their place', len(m), len(good))
    if len(good) < len(m):
        c.rows[-1]['first_missing'] = [x['id'] for x in m if x not in good][:12]
    # The year's own folder does not name them, so tile_sources.py counted them as nobody's.
    for r in c.rows:
        if r['what'] == 'models that stand and the year does not name':
            r['in_tiles'] -= len(good)
            r['unexplained'] += len(good)
            r['note'] = f'{len(good)} more are lent by 1904 and counted below'


def lists(c):
    """What the web works out for the scene and writes in no record, from the web's own files (fair_lists.mjs)."""
    here = os.path.dirname(os.path.abspath(__file__))
    r = subprocess.run(['node', os.path.join(here, 'fair_lists.mjs'), os.path.dirname(os.path.abspath(c.data)), c.year], capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(f'fair_lists.mjs: {r.stderr[-600:]}')
    return json.loads(r.stdout)


def modelled(c, roofs, houses):
    """Where a house has a model, the web stands that in place of its plain one (context.js placedPrairieModels: by
    the house's id, or by the address the model is used again for). The model must stand on the house's own plot.
    Returns the houses that are left to the plain drawing."""
    at = placed(c, roofs)
    lent = c.doc('sidecars/1893_downtown/index.json')['context_models']
    again = {f"prairie_1893_address_{m['model_reuse']['address']}": m['id'] for m in lent if re.match(r'\d{4}$', m['model_reuse']['address'])}
    kit, own, off = [], 0, []
    for r in houses:
        if not all(roofs.has(p) for p in r['pts']):
            continue
        s = at.get(r['id']) or at.get(again.get(r['id']))
        if not s:
            kit.append(r)
        else:
            far = min(np.hypot(s[0] - a, s[1] - b) for a, b in r['pts'] + [np.mean(r['pts'], 0)])
            own += far <= 8
            if far > 8:
                off.append((r['id'], round(float(far), 1)))
    c.row('context', 'Prairie Avenue houses with a model, on their plot', own + len(off), own)
    if off:
        c.rows[-1]['first_missing'] = off[:8]
    return kit


def downtown(c, roofs, inside, models):
    d = c.doc('context/1893_downtown.json')
    own = models(c)
    lent_models(c, roofs)
    c.stand('street-trees', 'elms and trees of the walks', [p for p in lists(c)['trees'] if roofs.has(p)], .05, merged=False)
    stands(c, roofs, 'downtown fronts', d['downtown_fronts'], lambda r: r['height_m'], inside, own)
    stands(c, roofs, 'south side fronts', d['south_fronts'], lambda r: r['height_m'], inside, own)
    kit = modelled(c, roofs, d['prairie_houses'])
    stands(c, roofs, 'Prairie Avenue houses without a model', kit, lambda r: r['base'] + sum(r['storeys']), inside, own)
    stands(c, roofs, 'coach houses', [r for r in d['prairie_yards'] if r['kind'] == 'coach'], lambda r: 3.0, inside, own)
    stands(c, roofs, 'central elevators', d['central_elevators'], lambda r: r['h'], inside, own, .5)
    lanes = [r for r in d['prairie_yards'] if r['kind'] == 'lane']
    along(c, roofs, 'lanes behind Prairie Avenue', [(r['id'], [list(np.mean([r['pts'][0], r['pts'][3]], 0)), list(np.mean([r['pts'][1], r['pts'][2]], 0))]) for r in lanes], 1)
    along(c, roofs, 'streets, along their middle', [(f"{b['id']} {r[4]} {i}", [r[:2], r[2:4]]) for b in d['batches'] for i, r in enumerate(b['rows'])], 1, wide=1.5)
    over_ground(c, roofs, 'points of the streets where the paving is over the ground', [(f"{b['id']} {r[4]} {i}", [r[:2], r[2:4]]) for b in d['batches'] for i, r in enumerate(b['rows'])])
    along(c, roofs, 'cable and railway tracks', [(r['id'], r['path']) for r in d['downtown_transit'] if r.get('path')], 1, wide=2.5)
    c.stand('context', 'bridges, wharf, station and terminal', [r for r in [r for r in d['downtown_transit'] if r['kind'] in ('bridge', 'quay')] + [d['south_station'], d['congress_terminal']] if roofs.has((r['e'], r['n']))], 25)
    m = [x for x in d['background_massing']['masses'] if roofs.has((x['e'], x['n']))]
    high = [roofs.rise(x['e'], x['n']) for x in m]
    c.row('context', 'masses of the Auditorium', len(m), sum(h is not None and h > .9 * x['height_m'] for h, x in zip(high, m)))


TREES = {'elm', 'deciduous', 'conifer', 'poplar'}   # grown by street-trees.js; the rest is fair-furnishings.js


def furnishings(c, roofs, rows, web):
    """Every furnishing by its own kind: a thing dealt round the eye stands as an instance named for its kind; a
    thing the web merges (a rope, a pool) has something of the layer at its place. `web` ({kind: [[e, n], ...]}) is
    for the kinds the web lays elsewhere than at the record's middle: each of its own pieces is asked for."""
    kinds = collections.defaultdict(list)
    for kind, e, n in [(r[0], r[1], r[2]) for r in rows if r[0] not in web] + [(k, *p) for k, v in web.items() for p in v]:
        if roofs.has((e, n)):
            kinds[kind].append([e, n])
    named = {k for _, k in c.t.inst}
    laid = collections.Counter(r[0] for r in rows if roofs.has((r[1], r[2])))
    for kind, at in sorted(kinds.items()):
        if kind in TREES:
            c.stand('street-trees', f'furnishing: {kind}', at, .05, merged=False)
            continue
        own = re.compile(rf'furnishing:{re.escape(kind)}(\W|$)')
        if any(own.search(k) for k in named):
            c.stand('context', f'furnishing: {kind}', at, .05, kind=own.pattern, merged=False)
            if kind in web:
                c.rows[-1]['note'] = f"the web's own pieces, for {laid[kind]} records"
        else:
            c.stand('context', f'furnishing: {kind} (merged)', at, 1.5)


GARDEN = re.compile(r'furnishing:(planter|urn|vine|flowerbed|plants)(\W|$)')


def gardens(c, roofs, web):
    """Every pot, bed, climber and flower of 1933 stands once, in the shape the web shows to an eye beside it. `web`:
    {its name: [[e, n], ...]}. Each piece of the tiles is held to one place only, so a second shape there is one too many."""
    cell, want, own = lambda e, n: (int(e // .5), int(n // .5)), collections.defaultdict(list), 0
    for name, at in web.items():
        for p in at:
            if roofs.has(p[:2]):
                want[(name, *cell(*p[:2]))].append(p)
                own += 1
    laid = [(k, p) for (_, k), v in c.t.inst.items() if GARDEN.search(k) and ':tinted_' not in k for p in v]
    held = 0
    for k, p in laid:
        name, (i, j) = k.split('furnishing:')[1], cell(p[0], p[1])
        spots = [(want[q], r) for q in [(name, i + a, j + b) for a in (-1, 0, 1) for b in (-1, 0, 1)] if q in want for r in want[q] if math.hypot(r[0] - p[0], r[1] - p[1]) < .02]
        if spots:
            spots[0][0].remove(spots[0][1])
            held += 1
    c.row('context', 'garden pieces of the web, each in its close shape', own, held)
    c.row('context', 'garden pieces of the tiles, each at a place of its own', len(laid), held)


def painted(c):
    """{name of a piece's shape: {share of its own colour: [triangles, [[e, n, r, g, b], ...]]}}, as the tiles have them."""
    out, m = collections.defaultdict(dict), c.t.m
    for key in m['tiles']:
        p = os.path.join(c.t.root, 'tiles', key, 'instances.json')
        if key == 'outer' or not os.path.exists(p):
            continue
        i, j = map(int, re.match(r'e(-?\d+)_n(-?\d+)$', key).groups())
        t = m['grid']['tile_m']
        for g in json.load(open(p))['instances']:
            q = m['prototypes'][g['prototype']]
            own = re.search(r'(furnishing|city-traffic):(.*?)(:tinted_(\d+))?$', q['kind'])
            if not own:
                continue
            cut = out[own[2]].setdefault(int(own[4] or 0) / 1000, [q['levels'][0]['triangles'], []])
            cut[1] += [[r[0] + (i + .5) * t, (j + .5) * t - r[2], *(r[10:13] or [1, 1, 1])] for r in g['rows']]
    return out


def petals(c, roofs, garden, masks, tiles):
    """A flower's colour reaches its petals and nothing else (fair-flowers-1933.js: mix(1, colour, share), a share a corner).
    `masks`: {shape: {share: triangles}}, `garden` with each piece's colour. Cuts may gather shares within .04 of their own."""
    faces = right = pieces = good = 0
    for name, by in masks.items():
        at, cuts = [p for p in garden[name] if roofs.has(p[:2])], tiles.get(name, {})
        if not at:
            continue
        want = collections.Counter()
        for share, n in by.items():
            faces += n
            own = [q for q in cuts if abs(q - float(share)) <= .0405 and (q == 0) == (float(share) == 0)]
            want[min(own, key=lambda q: abs(q - float(share))) if own else None] += n
        right += sum(n for q, n in want.items() if q is not None and cuts[q][0] == n)
        for q in {q for q in want if q is not None}:
            spots = collections.defaultdict(list)
            for r in cuts[q][1]:
                spots[int(r[0] // .5), int(r[1] // .5)].append(r)
            for e, n, *colour in at:
                i, j = int(e // .5), int(n // .5)
                near = [r for a in (-1, 0, 1) for b in (-1, 0, 1) for r in spots.get((i + a, j + b), ()) if math.hypot(r[0] - e, r[1] - n) < .02]
                good += any(max(abs(x - (1 - q + q * y)) for x, y in zip(r[2:], colour)) < .001 for r in near)
        pieces += len(at) * max(1, len(want))
    c.row('context', "triangles of the garden's shapes that take the flower's colour as the web gives it", faces, right)
    c.row('context', "cuts of the garden's pieces, each in the web's own colour", pieces, good)


def cars(c, tiles):
    """A car's paint is on its body alone (city-traffic-1933.js): the rest of it, tyres and trim, stands beside it uncoloured."""
    for name, cuts in sorted(tiles.items()):
        if re.match(r'(bus|coupe|sedan|truck)$', name):
            plain, body = cuts.get(0, [0, []]), cuts.get(1, [0, []])
            c.row('context', f'driving cars whose paint ends at the body: {name}', len(plain[1]), len(body[1]) if plain[0] and body[0] and all(r[2:] == [1, 1, 1] for r in plain[1]) else 0)


def boats(c, roofs, rows, routes, moving):
    """Boats at their landings stand by their records. A gondola goes round: she is held where the page had her, and
    that place, the export's own, has to lie on the route the web gives her and carry something of the layer."""
    c.stand('context', 'boats', [r for r in rows if r['id'] not in routes and roofs.has((r['e'], r['n']))], 4)
    sail, on, off = [r['id'] for r in rows if r['id'] in routes], 0, []
    held = {i: moving.get(f'context:fair:boat:{i}', [None])[0] for i in sail}
    sail = [i for i in sail if held[i] is None or roofs.has(held[i])]
    for i in sail:
        far = min(off_line(held[i], a, b) for a, b in zip(routes[i], routes[i][1:])) if held[i] else None
        good = far is not None and far <= 2 and roofs.tip(*held[i], 3) is not None
        on += good
        if not good:
            off.append((i, held[i], far and round(far, 1)))
    c.row('context', 'gondolas, held on their own routes', len(sail), on)
    if off:
        c.rows[-1]['first_missing'] = off


def bays(c, roofs, runs, web):
    """The fences round the fair: each bay the web sets up stands at its place, and each run of the record has one on it."""
    web = [p for p in web if roofs.has(p)]
    c.stand('context', "fences round the fair, the web's own bays", web, .05, kind='fair:fences', merged=False)
    grid, lost = collections.defaultdict(list), []
    for p in web:
        grid[int(p[0] // 10), int(p[1] // 10)].append(p)
    runs = [r for r in runs if roofs.has(r[:2]) and roofs.has(r[2:4])]
    for r in runs:
        m = np.mean([r[:2], r[2:4]], 0)
        far = np.hypot(r[2] - r[0], r[3] - r[1])
        n = int(far // 20) + 1
        near = [p for i in range(-n, n + 1) for j in range(-n, n + 1) for p in grid[int(m[0] // 10) + i, int(m[1] // 10) + j]]
        if not any(off_line(p, r[:2], r[2:4]) <= .1 for p in near):
            lost.append(r[:4])
    c.row('context', 'fences round the fair, runs with a bay on them', len(runs), len(runs) - len(lost))
    if lost:
        c.rows[-1]['first_missing'] = lost[:8]


def off_line(p, a, b):
    """How far a point lies from the line between two others."""
    p, a, b = (np.array(q, float) for q in (p, a, b))
    d = b - a
    return float(np.hypot(*(p - a - d * np.clip((p - a) @ d / max(d @ d, 1e-12), 0, 1))))


def buildings(c, roofs, districts, inside, own, web):
    """Every building of the fair, twice: every corner the web's own code draws for it (fair_lists.mjs) is in the tiles, and
    every part of its record is roofed at .6 of its height, or more."""
    every = [b for q in districts for b in q['buildings'] if all(roofs.has(p) for x in b['parts'] for p in x['pts'])]
    got = {b['id']: roofs.whole(web[b['id']]) if b['id'] in web else (0, 0) for b in every}
    drawn = {i for i, (n, m) in got.items() if n and n == m}
    c.row('context', "buildings, whole as the web's own code draws them", len(every), len(drawn))
    c.rows[-1]['note'] = f'{sum(m for _, m in got.values())} of {sum(n for n, _ in got.values())} corners'
    if len(drawn) < len(every):
        c.rows[-1]['first_missing'] = [(i, *x) for i, x in got.items() if i not in drawn][:12]
    for q in districts:
        parts = [dict(p, id=f"{b['id']}:{i}") for b in q['buildings'] for i, p in enumerate(b['parts'])]
        stands(c, roofs, f"buildings: {q['label']}", parts, lambda r: r['height_m'], inside, own, .6, drawn)


def masses(c, roofs, what, rows, share=.8):
    rows = [m for m in rows if roofs.has((m['e'], m['n']))]
    got = [roofs.rise(m['e'], m['n']) for m in rows]
    c.row('context', what, len(rows), sum(h is not None and h >= share * m['height_m'] for h, m in zip(got, rows)))
    if c.rows[-1]['unexplained']:
        c.rows[-1]['first_missing'] = [(round(m['e'], 1), round(m['n'], 1), m['height_m'], h and round(h, 1)) for h, m in zip(got, rows) if h is None or h < share * m['height_m']][:8]


def streets(c, roofs, d, web, graded=(), ramps=()):
    """`graded`: the rows of `streets` the web leaves out because a ramp climbs there; `ramps`: the faces of those
    ramps, [id, corners, height of the first corner], each asked for at its own height. Where the web runs trains or lays
    yards it leaves the railway's flat band out (context.js), and so does this."""
    n, m = roofs.whole(web['streets'])
    if not c.t.m['partial']:
        c.row('context', "corners of the streets, as the web's own code lays them", n, m)
    rows = [(b['id'], i, r) for b in d['batches'] for i, r in enumerate(b['rows']) if b['map_street'] or not (d.get('fair_rail') or b['id'] == 'illinois_central' and d.get('rail_yards'))]
    along(c, roofs, 'streets, along their middle', [(f'{b} {i}', [r[:2], r[2:4]]) for b, i, r in rows if not (b == 'streets' and i in graded)], 1, step=8, wide=1.5)
    if d.get('rail_yards'):
        along(c, roofs, "the Illinois Central's lines", [(f"{g['name']} {i}", g['line']) for i, g in enumerate(d['rail_yards']['groups'])], 1.2, step=8, wide=1.2)
    if ramps:
        c.row('context', f'faces of the ramps that stand for {len(graded)} graded streets', len(ramps), sum(ramp(roofs, pts, y) for _, pts, y in ramps))
    over_ground(c, roofs, 'points of the streets where the paving is over the ground', [(f"{b['id']} {i}", [r[:2], r[2:4]]) for b in d['batches'] for i, r in enumerate(b['rows'])])
    row = c.rows[-1]
    if row['unexplained'] and n == m:
        # Every corner is the web's, so where the ground shows over the paving it does so there as well.
        row['reasons'], row['unexplained'] = {"the web's own paving lies under its ground there": row['unexplained']}, 0


def ramp(roofs, pts, y):
    """A ramp's face carries something close to its first corner, at that corner's height."""
    p = np.array(pts[0]) + .02 * (np.mean(pts, 0) - np.array(pts[0]))
    return not roofs.has(p) or bool((np.abs(roofs.at('context', *p) - y) <= .15).any())


def fences(c, roofs, what, rows, kind, why):
    """A fence is one board stretched from end to end, standing at its middle; `why`: what the web does with one under half a metre."""
    rows = [(np.hypot(r[2] - r[0], r[3] - r[1]), [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]) for r in rows]
    rows = [r for r in rows if roofs.has(r[1])]
    long = [p for far, p in rows if far >= .5]
    c.stand('context', what, long, .05, kind=kind, merged=False)
    row = c.rows[-1]
    row['in_source'] = len(rows)
    if len(rows) > len(long):
        row['reasons'] = {**row['reasons'], why: len(rows) - len(long)}


def flat(t):
    """How many triangles have no area: a line or a point, which shows nothing."""
    a, b = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]
    far = np.maximum((a * a).sum(1), (b * b).sum(1))
    return int(((np.cross(a, b) ** 2).sum(1) <= 1e-10 * far * far).sum())


def opened(c, roofs):
    """No surface and no placed shape lies folded: one that only the web's shader opens has all its triangles, and none shows."""
    n, dead = collections.Counter(), collections.Counter()
    for key in c.t.m['tiles']:
        for _, mat, t in roofs.parts(c.t.root, key, lambda layer, mat: layer == 'context'):
            n[mat] += len(t)
            dead[mat] += flat(t)
    for name, p in c.t.m['prototypes'].items():
        if p['kind'].startswith('context '):
            t = shape(os.path.join(c.t.root, 'prototypes', name + '.glb'))
            n[name], dead[name] = len(t), flat(t)
    bad = sorted(k for k in n if dead[k] * 2 > n[k])
    c.row('context', 'surfaces and placed shapes, none folded flat', len(n), len(n) - len(bad))
    if bad:
        c.rows[-1]['first_missing'] = [f'{k}: {dead[k]} of {n[k]} triangles' for k in bad[:12]]


def numbered(root, key, t):
    """The corners of a tile that carry a house's own numbers: east, north, the seed as a whole number, the unit in metres."""
    p = os.path.join(root, 'tiles', key, 'tile.glb')
    if key == 'outer' or not os.path.exists(p):
        return
    b = open(p, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    g, at = json.loads(b[20:20 + n]), 28 + n
    i, j = map(int, re.match(r'e(-?\d+)_n(-?\d+)$', key).groups())

    def read(k, w):
        a = g['accessors'][k]
        v = g['bufferViews'][a['bufferView']]
        return np.ndarray((a['count'], w), '<f4', b, at + v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', 4 * w), 4)).astype(float)
    for me in g.get('meshes', []):
        for at_ in (pr['attributes'] for pr in me['primitives'] if 'TEXCOORD_2' in pr['attributes']):
            r, s, u = read(at_['POSITION'], 3), read(at_['TEXCOORD_2'], 2), read(at_['TEXCOORD_3'], 2)
            yield np.c_[r[:, 0] + (i + .5) * t, (j + .5) * t - r[:, 2], (s[:, 0] - 1) * 65536 + s[:, 1] * 256 + u[:, 0], u[:, 1]]


def fronts(c, roofs, rows, lot, read=numbered):
    """Each stand-in house carries the seed and the unit the web paints its front from. The web takes the seed from where the
    house stands and the unit from its depth (context.js addFairBackground), so both are worked out here from the record."""
    rows = [m for m in rows if roofs.has((m['e'], m['n']))]
    got = [x for key in c.t.m['tiles'] for x in read(c.t.root, key, roofs.t)]
    got, by = np.concatenate(got) if got else np.zeros((0, 4)), collections.defaultdict(list)
    for i, s in enumerate(got[:, 2]):
        by[int(s)].append(i)
    good, claimed = 0, np.zeros(len(got), bool)
    for m in rows:
        seed = int(np.floor(float(np.float32(abs(m['e'] * .731 + m['n'] * .377) % 1)) * 16777216))
        # JavaScript rounds a half up, Python to the even number.
        unit = m['d'] / max(1, int(np.floor(m['d'] / lot + .5))) if m['style'] in (1, 2) else 0
        at = np.array(by.get(seed, []), int)
        q = got[at]
        # A cornice stands out by 0.03 of the height, no less than 0.28 m and no more than 1 (FACADE_VERTEX), over both sides of a corner.
        out = 1.5 * min(1.0, max(.28, .03 * m['height_m']))
        mine = at[(np.hypot(q[:, 0] - m['e'], q[:, 1] - m['n']) <= np.hypot(m['w'], m['d']) / 2 + out) & (abs(q[:, 3] - unit) < 1e-4)]
        good += len(mine) >= 24   # four walls of two triangles
        claimed[mine] = True
    c.row('context', "stand-in houses with the web's own seed and unit", len(rows), good)
    if not c.t.m['partial']:
        c.row('context', 'corners with a seed, each on the house it belongs to', len(got), int(claimed.sum()))


def fair_1933(c, roofs, inside, models):
    d, own, web = c.doc('context/1933.json'), models(c), lists(c)
    buildings(c, roofs, d['fair_districts'], inside, own, web['buildings'])
    stands(c, roofs, 'Prairie Avenue houses still standing', d['reused_structures'], lambda r: r['height_m'], inside, own)
    masses(c, roofs, 'buildings of the South Side', d['background_massing']['masses'])
    fronts(c, roofs, d['background_massing']['masses'], web['lot_m'])
    furnishings(c, roofs, d['fair_furnishings'], web['furnishings'])
    gardens(c, roofs, web['garden'])
    tiles = painted(c)
    petals(c, roofs, web['garden'], web['masks'], tiles)
    cars(c, tiles)
    c.stand('context', 'direction posts', [r for r in d['fair_directions'] if roofs.has((r['e'], r['n']))], .5)
    f = d['south_fabric']
    fences(c, roofs, 'fences of the South Side', f['fences'], 'south-fabric:fences', 'shorter than half a metre: the web draws none (south-fabric-1933.js)')
    c.stand('context', 'sheds of the South Side', [r[:2] for r in f['sheds'] if roofs.has(r[:2])], 4)
    c.stand('context', 'porches of the South Side', [r[:2] for r in f['porches'] if roofs.has(r[:2])], 3)
    streets(c, roofs, d, web, web['graded'], web['ramps'])


def fair_1893(c, roofs, inside, models):
    d, own = c.doc('context/1893.json'), models(c)
    n = d['neighborhood']
    masses(c, roofs, '57th Street shops', d['background_massing']['masses'])
    web = lists(c)
    buildings(c, roofs, d['fair_districts'], inside, own, web['buildings'])
    furnishings(c, roofs, d['fair_furnishings'], web['furnishings'])
    boats(c, roofs, d['fair_boats'], web['routes'], c.t.m['notes']['fair']['moving'])
    c.stand('context', 'statues and fountains of the basin', [r for r in d['fair_basin']['sites'] if roofs.has((r['e'], r['n']))], 4)
    c.stand('context', 'stations of the Intramural Railway', [r['at'] for r in d['intramural']['stations'] if roofs.has(r['at'])], 8)
    k = {q: i for i, q in enumerate(n['columns'])}
    c.stand('context', 'houses round the fair', [r[:2] for r in n['rows'] if roofs.has(r[:2])], .05, kind='neighbors:', merged=False)
    masses(c, roofs, 'houses round the fair, by their roofs', [{'e': r[k['e']], 'n': r[k['n']], 'height_m': r[k['eave']]} for r in n['rows']])
    bays(c, roofs, n['fences'], web['fences'])
    along(c, roofs, 'railway tracks', [(r['id'], r['points']) for r in d['fair_rail']['lines'] if r['kind'] != 'branch'], 1.2, step=8, wide=1.2)
    along(c, roofs, 'the branch on its raised bed', [(r['id'], r['points']) for r in d['fair_rail']['lines'] if r['kind'] == 'branch'], .7, step=8, wide=1.2, over=5.4)
    streets(c, roofs, d, web)


def fairs(c, parts, inside, models):
    """The hook: what tile_sources.py calls for a fair. A partial export is asked only for what stands in its tiles."""
    if c.year not in ('1893_downtown', '1933', '1893'):
        return
    roofs = Roofs(c, parts)
    opened(c, roofs)
    {'1893_downtown': downtown, '1933': fair_1933, '1893': fair_1893}[c.year](c, roofs, inside, models)
