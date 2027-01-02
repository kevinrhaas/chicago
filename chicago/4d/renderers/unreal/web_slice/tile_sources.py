#!/usr/bin/env python3
"""T-3910: is everything the records of a year hold in its tiles?

    python3 tile_sources.py <export> --source <chicago/4d> [--json out.json]

Counts from the year's own files (data/...), never from the page or from what the exporter says it
wrote. For each kind of record: how many the file holds, how many have a drawing of their layer in
the tiles where the record says they stand, and the reason for any that do not. A record with no
drawing and no reason here fails the check. Two reasons are the
web's own and are read from the export: a vehicle the page refuses, and nothing else. Ground
that is painted into a tile's picture (streets, worn earth, the river bank) has no records counted
here: the exporter tests those pictures itself. What is laid on the ground is tested for one
thing more: that the bare ground does not show through it. Needs numpy.
"""
import io, argparse, collections, glob, json, os, re, struct, sys
import numpy as np
from tile_sources_fairs import fairs, flat, shape

slug = lambda s: re.sub(r'[^A-Za-z0-9]+', '_', s).strip('_')[:40]


class Tiles:
    """What stands where, by layer: the placements, and the corners of the merged meshes."""

    def __init__(self, root):
        self.root, self.m = root, json.load(open(os.path.join(root, 'MANIFEST.json')))
        self.thin = {}
        self.structures, inst, mesh = set(), collections.defaultdict(list), collections.defaultdict(list)
        self.kind = {k: v['kind'] for k, v in self.m['prototypes'].items()}
        for key in self.m['tiles']:
            d = os.path.join(root, 'tiles', key)
            ox = oz = 0.0
            if key != 'outer':
                i, j = map(int, re.match(r'e(-?\d+)_n(-?\d+)$', key).groups())
                t = self.m['grid']['tile_m']
                ox, oz = (i + .5) * t, -(j + .5) * t
            p = os.path.join(d, 'instances.json')
            if os.path.exists(p):
                doc = json.load(open(p))
                self.structures.update(s['id'] for s in doc['structures'])
                for g in doc['instances']:
                    r = np.array([row[:3] for row in g['rows']], float).reshape(-1, 3)
                    inst[slug(g['layer']), self.kind[g['prototype']]].append(np.c_[r[:, 0] + ox, -(r[:, 2] + oz), r[:, 1]])
            p = os.path.join(d, 'tile.glb')
            if os.path.exists(p):
                b = open(p, 'rb').read()
                n = struct.unpack('<I', b[12:16])[0]
                g, at = json.loads(b[20:20 + n]), 20 + n + 8
                for me in g.get('meshes', []):
                    for pr in me['primitives']:
                        a = g['accessors'][pr['attributes']['POSITION']]
                        v = g['bufferViews'][a['bufferView']]
                        off, st = at + v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride', 12)
                        r = np.ndarray((a['count'], 3), '<f4', b, off, (st, 4)).astype(float)
                        mesh[me['name'].split('__')[0]].append(np.c_[r[:, 0] + ox, -(r[:, 2] + oz), r[:, 1]])
        self.inst = {k: np.concatenate(v) for k, v in inst.items()}
        self.mesh = {k: np.concatenate(v) for k, v in mesh.items()}

    def points(self, layer, kind=None, merged=True):
        got = [v for (l, k), v in self.inst.items() if l == slug(layer) and (kind is None or re.search(kind, k))]
        if merged and slug(layer) in self.mesh:
            got.append(self.mesh[slug(layer)])
        if not got:
            return np.zeros((0, 2))
        at = layer, kind, merged
        if at not in self.thin:   # once in each centimetre is enough
            self.thin[at] = np.unique(np.round(np.concatenate([g[:, :2] for g in got]) * 100), axis=0) / 100
        return self.thin[at]


def near(points, want, tol):
    """For each wanted place: does any of `points` lie within about `tol` metres of it on the ground?
    Read on a grid of a fifth of that, so `about` is a fifth either way."""
    want = np.asarray(want, float).reshape(-1, 2)
    ok = np.zeros(len(want), bool)
    if not len(points) or not len(want):
        return ok
    size, key = tol / 5, lambda c: c[:, 0] * (1 << 32) + c[:, 1]
    have = np.unique(key(np.round(points[:, :2] / size).astype(np.int64)))
    at = np.round(want / size).astype(np.int64)
    for x in range(-5, 6):
        for y in range(-5, 6):
            if x * x + y * y <= 25:
                k = key(at + [x, y])
                ok |= have[np.minimum(np.searchsorted(have, k), len(have) - 1)] == k
    return ok


def place_of(r):
    """The first place a record names: a point, or the middle point of its line or outline."""
    if isinstance(r, list):
        return r[:2]
    for k in ('at_local_enu_m', 'position_local_enu_m', 'anchor_local_enu_m', 'at_enu', 'at'):
        if isinstance(r.get(k), list) and not isinstance(r[k][0], list):
            return r[k][:2]
    if 'e' in r and 'n' in r:
        return [r['e'], r['n']]
    for k in ('path_local_enu_m', 'centreline_local_enu_m', 'centreline_local_m', 'deck_quad_local_enu_m', 'polygon_local_m', 'outline_local_m'):
        if r.get(k):
            v = r[k]
            return v[len(v) // 2][:2] if 'quad' not in k and 'poly' not in k else list(np.mean([q[:2] for q in v], 0))
    raise KeyError(f'no place in {list(r)[:12]}')


def inside(z, e, n):
    into = False
    for (x0, y0), (x1, y1) in zip(z, z[-1:] + z[:-1]):
        if (y0 > n) != (y1 > n) and e < (x1 - x0) * (n - y0) / (y1 - y0) + x0:
            into = not into
    return into


def off_edge(z, e, n):
    """How far a point stands outside an outline (0 inside)."""
    if inside(z, e, n):
        return 0.0
    p, a, b = np.array([e, n]), np.array(z, float), np.array(z[1:] + z[:1], float)
    f = np.clip(((p - a) * (b - a)).sum(1) / np.maximum(((b - a) ** 2).sum(1), 1e-9), 0, 1)[:, None]
    return float(np.hypot(*(a + (b - a) * f - p).T).min())


class Check:
    def __init__(self, tiles, data, year):
        self.t, self.data, self.year, self.rows = tiles, data, year, []

    def doc(self, path):
        return json.load(open(os.path.join(self.data, path)))

    def has(self, path):
        return os.path.exists(os.path.join(self.data, path))

    def doc_kind(self, record):
        k = (record.get('attributes') or {}).get('kind')
        return k.get('value') if isinstance(k, dict) else k

    def row(self, layer, what, source, tiles, why=None):
        """`why`: {reason: count}, which must make up the difference."""
        why = {k: v for k, v in (why or {}).items() if v}
        self.rows.append({'layer': layer, 'what': what, 'in_source': int(source), 'in_tiles': int(tiles), 'reasons': why,
                          'unexplained': int(source - tiles - sum(why.values()))})

    def stand(self, layer, what, records, tol, kind=None, tile_layer=None, merged=True, why=None):
        """Every record has its layer's drawing within `tol` m. `why(record)` names a reason, or None."""
        records = list(records)
        ok = near(self.t.points(tile_layer or layer, kind, merged), [place_of(r) for r in records], tol)
        reasons, lost = collections.Counter(), []
        for r, o in zip(records, ok):
            if not o:
                w = why(r) if why else None
                if w:
                    reasons[w] += 1
                else:
                    lost.append(r)
        self.row(layer, what, len(records), ok.sum(), reasons)
        if lost:
            self.rows[-1]['first_missing'] = [str(r.get('id', place_of(r)) if isinstance(r, dict) else place_of(r)) for r in lost[:5]]

    def rise(self, layer, what, records, up=1.0, why=lambda r: None):
        """Every record's outline has its layer's drawing within it, `up` m or more above its own lowest corner."""
        got = np.concatenate([v for (l, k), v in self.t.inst.items() if l == slug(layer)] + [self.t.mesh.get(slug(layer), np.zeros((0, 3)))])
        got = got[np.argsort(got[:, 0])]
        own, reasons, lost, ok = models(self), collections.Counter(), [], 0
        for r in records:
            z = np.array(r['pts'], float)
            a, b = z.min(0) - 1, z.max(0) + 1
            q = got[np.searchsorted(got[:, 0], a[0]):np.searchsorted(got[:, 0], b[0])]
            q = q[(q[:, 1] > a[1]) & (q[:, 1] < b[1])]
            if len(q) and np.ptp(q[:, 2]) > up:
                ok += 1
            elif any(inside(o, *v) for o in own for v in r['pts']) or any(inside(r['pts'], *v) for o in own for v in o):
                reasons['a building with a model of its own stands there'] += 1
            elif why(r):
                reasons[why(r)] += 1
            else:
                lost.append(r['id'])
        self.row(layer, what, len(records), ok, reasons)
        if lost:
            self.rows[-1]['first_missing'] = lost[:5]

    def named(self, layer, what, n, reason):
        self.row(layer, what, n, 0, {reason: n})


GROUND = 'painted on the ground: it is in the ground picture, which has no records to count'


def burnt(c):
    """1871 is drawn on Sunday 8 October: Saturday night's fire had been over some blocks."""
    p = 'fire/1871_saturday.json'
    z = c.doc(p)['zone']['local'] if c.year == '1871' and c.has(p) else None
    return lambda e, n: bool(z) and inside(z, e, n)


def scene_day(c):
    return c.doc(f'scenes/{c.year}.json')['target_date']


def structures(c):
    ids, record = set(), {}
    for p in glob.glob(os.path.join(c.data, 'sidecars', c.year, '*.json')):
        s = json.load(open(p))
        if not isinstance(s, dict) or not s.get('asset') or 'placement' not in s:
            continue
        ids.add(s['id'])
        record[s['id']] = s
    listed = c.doc(f'scenes/{c.year}.json').get('structure_ids')
    if listed:
        ids &= set(listed)
    # Some do not stand on the scene's own day: one that does all the same makes the count come out wrong.
    day, away, why = scene_day(c), {}, collections.Counter()
    pieces = {x['id'] for x in c.t.m['notes'].get('namedBuildings', {}).get('from_the_webs_drawing', [])}
    merged = c.t.points('structures', '^$')
    ruined = [x['id'] for x in c.doc('fire/1871_saturday.json')['structures']['ruined']] if c.year == '1871' else []
    for i in ids:
        r = record[i].get('documented_range') or {}
        if i in ruined:
            away[i] = "burnt in Saturday night's fire: its ruin stands there"
        elif r.get('drawn_only_within') and not (r.get('from') or day) <= day <= (r.get('to') or day):
            away[i] = 'does not stand on the day of the scene'
        elif c.doc_kind(record[i]) == 'parade' and i not in c.t.structures and i not in pieces:
            away[i] = 'only its earth is in the model, and the yards layer lays that as ground'
        elif i in pieces and near(merged, [[record[i]['placement']['local_e'], record[i]['placement']['local_n']]], 60).any():
            away[i] = "carried from the web's drawing: its model has shut gates or an earth slab that the web leaves out"
    c.row('structures', 'buildings with a model', len(ids), len(ids & c.t.structures), collections.Counter(away.values()))
    wrong = sorted((ids - c.t.structures - set(away)) | (c.t.structures & set(away)))
    if wrong:
        c.rows[-1]['first_missing'] = wrong[:12]
    c.row('structures', 'models that stand and the year does not name', 0, len(c.t.structures - ids))


def trees(c):
    p = f'street_trees/{c.year}.json'
    if not c.has(p):
        return
    d = c.doc(p)
    c.stand('street-trees', 'street trees', d['trees'], .05, kind=r'^(?!.*box)', merged=False)
    if d.get('ground_trees'):
        c.stand('street-trees', 'trees of parks and grounds', d['ground_trees'], .05, kind=r'^(?!.*box)', merged=False)
    if d.get('outer_trees'):
        o = d['outer_trees']
        a = np.array(o['rows'], float).reshape(-1, 4)
        yard = (a[:, 2] % o['species_code']) >= o['yard_code']
        at = a[:, :2] / 100
        for what, sel in (('trees of the outer streets', ~yard), ('trees of the outer yards', yard)):
            c.stand('street-trees', what, at[sel].tolist(), .05, kind=r'^(?!.*box)', merged=False)
        box = [[t['e'], t['n']] for t in d['trees'] if 'y_m' in t] + at[~yard].tolist()
        fire = burnt(c)
        c.stand('street-trees', 'boxes round the walk trees', box, .05, kind='box', merged=False,
                why=lambda r: "burnt in Saturday night's fire" if fire(*r) else None)
        total = sum(len(v) for (l, k), v in c.t.inst.items() if l == 'street_trees' and 'box' not in k)
        c.rows[-1]['note'] = f'{total} trees stand in the tiles in all, for {len(d["trees"]) + len(d.get("ground_trees", [])) + len(a)} records'


def furniture(c):
    p = f'street_furniture/{c.year}.json'
    if not c.has(p):
        return
    d = c.doc(p)
    fire = burnt(c)
    part = {'gas_lamp': 'lamp-iron', 'fire_hydrant': 'hydrant', 'hitching_post': 'hitching-post', 'utility_pole': 'pole-.*wood'}
    for k, n in collections.Counter(i['kind'] for i in d['items']).most_common():
        c.stand('street-furniture', k.replace('_', ' '), [i for i in d['items'] if i['kind'] == k], .05, kind=part.get(k, f'dress-{k}$'), merged=False,
                why=lambda i: "burnt in Saturday night's fire" if fire(i['e'], i['n']) else None)
    if c.has(f'street_furniture/{c.year}.signs.json'):
        at = {i['id']: i for i in d['items']}
        c.stand('street-furniture', 'street names on corner lamps', [at[r[0]] for r in c.doc(f'street_furniture/{c.year}.signs.json')['rows']], .5, kind='^$',
                why=lambda i: "its lamp's glass broke in Saturday night's fire" if fire(i['e'], i['n']) else None)
    c.named('street-furniture', 'wires', len(d['wires']), 'lines one pixel wide, which a mesh cannot carry')


def vehicles(c):
    p = c.doc('transport/parked/placements.json')['scenes'].get(c.year, [])
    if p:
        c.stand('parked-transport', 'parked wagons and carriages', p, .05,
                why=lambda r: next(('the web itself cannot stand it there' for k in c.t.m['unsupported']['omitted'] if r['id'] in k), None))
        c.named('parked-transport', 'standing teams of horses, with harness', sum('stationary_team' in r for r in p), 'moved by the clock')
    h = c.doc('transport/parked/standing-horses.json')['scenes'].get(c.year, [])
    if h:
        c.named('riding', 'horses standing by themselves', len(h), 'moved by the clock')


def ruins(c):
    """What Saturday's fire left: a ruin of each works that burnt, and heaps on each burnt block."""
    p = 'fire/1871_saturday.json'
    if c.year != '1871' or not c.has(p):
        return
    d, got = c.doc(p), c.t.points('saturday-fire')
    works = [x for x in c.doc('landmarks/1871.json')['landmarks'] if (x.get('burnt_before') or {}).get('zone') == d['zone']['id']]
    mill = [json.load(open(q)) for x in d['structures']['ruined'] for q in glob.glob(os.path.join(c.data, 'sidecars', c.year, x['id'] + '*.json'))]
    c.stand('saturday-fire', 'ruins of works and of the mill', [[x['e'], x['n']] for x in works] + [[m['placement']['local_e'], m['placement']['local_n']] for m in mill], 12)
    c.row('saturday-fire', 'burnt blocks with ruins on them', len(d['blocks']), sum(any(inside(b['local'], *q) for q in got) for b in d['blocks']))
    piles = sum(b.get('back', {}).get(k, 0) for b in d['blocks'] for k in ('coal', 'lumber')) + d['lumber_yard']['piles']
    laid = sum(len(v) for (l, k), v in c.t.inst.items() if l == slug('saturday-fire') and k.endswith('embers'))
    c.row('saturday-fire', 'heaps of coal and piles of lumber, burnt low', piles, laid, {'the web found no room for it off the water, the tracks and the other ruins': piles - laid if laid else 0})


def vessels(c):
    p = f'boats/vessels_{c.year}.json'
    if c.has(p):
        v = c.doc(p)['vessels']
        if c.year == '1871':
            c.named('fleet-1871', 'vessels of the harbour', len(v), 'a layer moved by the clock, listed as not tiled')
        else:
            still = [x for x in v if x['mode'] != 'circuit']
            c.stand('vessels', 'vessels at a berth, beached or at anchor', [x['berth'] for x in still], 6)
            sailing = [x for x in v if x['mode'] == 'circuit']
            if sailing:
                way = c.doc(p)['routes']
                stood = [near(c.t.points('vessels'), way[x['circuit']['route']]['marks'], 25).any() for x in sailing]
                c.row('vessels', 'vessels under way, stood on their round', len(sailing), sum(stood))
    if c.has(f'boats/crossings_{c.year}.json'):
        d = c.doc(f'boats/crossings_{c.year}.json')
        c.stand('crossings', 'boats at their landings', [b['banks'][b['starts']]['rest'] for b in d['boats']], 5)
        c.stand('crossings', 'wharves', d['wharves'], 8)


def gardens(c):
    if not c.has(f'gardens/{c.year}.json'):
        return
    g = c.doc(f'gardens/{c.year}.json')['gardens']
    beds, bare = [], 0
    for r in g:
        o, u, v = (np.array(r['frame'][k]) for k in ('origin', 'u', 'v'))
        for b in r.get('beds', []):
            m = np.mean(b['poly'], 0)
            beds.append({'id': f"{r['id']}:{b['id']}", 'at': (o + u * m[0] + v * m[1]).tolist(), 'crop': b.get('crop')})
    c.stand('gardens', f'beds of {len(g)} gardens', beds, 6)


def lots(c):
    p = f'lots/{c.year}.json'
    if not c.has(p):
        return
    d = c.doc(p)
    fence, item, ground = ({v: k for k, v in d[t].items()} for t in ('fence_types', 'item_kinds', 'ground_kinds'))
    got = {'fences': [], 'items': collections.defaultdict(list), 'grounds': collections.defaultdict(list)}
    for lot in d['lots']:
        e, n, a = lot[1], lot[2], np.radians(lot[3])
        put = lambda x, y: (e + (x * np.cos(a) + y * np.sin(a)) / 10, n + (-x * np.sin(a) + y * np.cos(a)) / 10)
        f, i, g = lot[8], lot[9], lot[10]
        got['fences'] += [(f[k] & d['front_flag'], *put(f[k + 1], f[k + 2]), *put(f[k + 3], f[k + 4])) for k in range(0, len(f), 5)]
        for k in range(0, len(i), 5):
            got['items'][item[i[k]]].append(put(i[k + 1], i[k + 2]))
        for k in range(0, len(g), 5):
            got['grounds'][ground[g[k]]].append((*put(g[k + 1], g[k + 2]), np.ceil(np.hypot(g[k + 3], g[k + 4]) / 20 + .3)))
    pts = c.t.points('lots-1871')
    f = np.array(got['fences'])
    here = near(pts, f[:, 1:3], .6) & near(pts, f[:, 3:], .6)
    theirs = ~here & (f[:, 0] > 0)
    c.row('lots-1871', 'fences', len(f), here.sum(), {'a front fence of the ring the city layer draws in detail': int(theirs.sum())})
    for k, v in sorted(got['items'].items(), key=lambda x: -len(x[1])):
        c.stand('lots-1871', k.replace('_', ' '), [list(map(float, p)) for p in v], 6 if k == 'clothes_line' else 3)   # a line's two posts stand at its ends
    for k, v in sorted(got['grounds'].items(), key=lambda x: -len(x[1])):
        if k.startswith('stain'):
            c.named('lots-1871', k.replace('_', ' '), len(v), 'part of the worn paths, drawn wholly in a shader')
            continue
        v = np.array(v)
        c.row('lots-1871', k.replace('_', ' '), len(v), sum(near(pts, v[v[:, 2] == t][:, :2], t).sum() for t in np.unique(v[:, 2])))
    c.named('lots-1871', 'worn paths, ruts and ash', len(d['wear']), 'drawn wholly in a shader')


def yards(c):
    y = c.year
    if y == '1835':
        for f, k in (('town_lot_line_rails', 'runs'), ('town_lot_line_pickets', 'runs'), ('town_lot_line_boards', 'runs')):
            c.stand('enclosures', f.replace('_', ' '), c.doc(f'enclosures/{f}.json')[k], 6)
        e = c.doc('frontage/town_street_edge.json')
        for k in ('walks', 'fences', 'posts', 'fittings'):
            c.stand('frontage', k, e[k], 6 if k == 'walks' else 3)
        c.stand('signage', 'signboards', c.doc('signage/town_business_signboards.json')['signs'], 3)
        c.stand('wharves', 'landings', c.doc('wharves/river_landings.json')['wharves'], 8)
        c.stand('wells', 'wells', c.doc('wells/fort_dearborn_well.json')['wells'], 2)
        w = c.doc('yard/town_woodpiles.json')['lots']
        c.stand('yard', 'woodpiles', [i for r in w for i in r['items']], 2)
        park = {r.get('replaces') for r in c.doc('transport/parked/placements.json')['scenes']['1835']}
        retired = set(c.doc('transport/parked/placements.json').get('retired_yard_wagons', {}).get('1835', []))
        w = c.doc('yard/town_trade_goods.json')
        c.stand('yard', 'wagons in yards and streets', w['wagons'], 2.5, why=lambda r: 'its better drawing is a parked vehicle' if r['id'] in park else 'retired by the parked-vehicle record' if r['id'] in retired else None)
    if y == '1904':
        # The front-yard layer plants the back yards' shrubs and trees with its own.
        for side in ('front', 'back'):
            l = c.doc(f'{side}_yards/1904.json')['lots']
            for k in ('shrubs', 'trees'):
                c.stand('front-yards', f'{k} of the {side} yards', [x for r in l for x in r.get(k) or []], .6)
            c.stand(f'{side}-yards', 'posts', [x for r in l for x in r.get('posts') or []], 2.5) if side == 'back' else c.stand('front-yards', 'flower beds', [x for r in l for x in r.get('beds') or []], 2.5)
        rows = [[(a + d) / 2, (b + e) / 2] for r in c.doc('back_yards/1904.json')['lots'] for w in r.get('crops') or [] for a, b, d, e, _ in w['rows']]
        c.stand('back-yards', 'rows of kitchen gardens', rows, 1.5)


def models(c):
    """The outlines, in the town, of the buildings that have a model of their own."""
    out = []
    for p in glob.glob(os.path.join(c.data, 'sidecars', c.year, '*.json')):
        q = json.load(open(p))
        if isinstance(q, dict) and 'placement' in q and (q.get('footprint') or {}).get('polygon'):
            a, e, n = np.radians(q['placement']['rotation_deg']), q['placement']['local_e'], q['placement']['local_n']
            out.append([[e + x * np.cos(a) + v * np.sin(a), n - x * np.sin(a) + v * np.cos(a)] for x, v in q['footprint']['polygon']])
    return out


def in_the_way(outlines, e, n, bearing, wide, deep, spare=1):
    """Does a building of its own stand on this stand-in's plan? `spare` metres are added all round;
    1871's lots (spare 0) must be reached half a metre in, as the page has it."""
    a = np.radians(bearing)
    u, v = np.array([np.sin(a), np.cos(a)]), np.array([np.cos(a), -np.sin(a)])
    box = lambda w, l: [(np.array([e, n]) + v * x + u * z).tolist() for x, z in ((-w, -l), (w, -l), (w, l), (-w, l))]
    whole = box(wide / 2 + spare, deep / 2 + spare)
    corners = whole if spare else box(max(wide / 2 - .5, 0), max(deep / 2 - .5, 0))
    reach = np.hypot(wide / 2 + spare, deep / 2 + spare)
    for z in outlines:
        if min(q[0] for q in z) > e + reach or max(q[0] for q in z) < e - reach or min(q[1] for q in z) > n + reach or max(q[1] for q in z) < n - reach:
            continue
        if any(inside(z, *q) for q in [[e, n], *corners]) or any(inside(whole, *q) for q in z):
            return True
    return False


def town(c):
    y = c.year
    if y == '1904':
        d = c.doc('context/1904.json')
        g, t = c.t.m['grid'], c.t.m['grid']['tile_m']
        outlines = models(c) + [x['pts'] for x in c.doc('landmarks/1904.json')['landmarks'] if x.get('pts')]
        meets = lambda b: in_the_way(outlines, *b[:5])
        gives = {b[14] for b in d['buildings'] if b[14] and meets(b)}

        def replaced(b):
            if meets(b):
                return 'a building with a model of its own stands there'
            return 'part of a building that gives way to one with its own model' if b[14] in gives else None
        c.rise('context', 'churches, works and other landmarks', c.doc('landmarks/1904.json')['landmarks'])
        c.stand('context', 'surrounding buildings', d['buildings'], .05, merged=False, why=replaced)
        def kept(t):
            if t[6] and np.hypot(t[0] - 1405, t[1] + 3350) > 2000:
                return 'over 2 km out, where the web leaves them to the haze'
            if min(off_edge(z, t[0], t[1]) for z in outlines) <= t[3] * 1.5:
                return 'the web keeps its crown clear of a building'
        c.stand('street-trees', 'surrounding trees', d['trees'], .05, merged=False, why=kept)
        c.stand('railway', 'tracks', d and c.doc('railway/1904_context.json')['tracks'], 3)
        s = c.doc('street_grid/1904.json')
        for k in ('carriageways', 'alleys'):
            c.stand('street-grid', k, s[k], 30)
    if y == '1871':
        r = c.doc('railway/1871.json')
        c.stand('railway', 'tracks', r['tracks'], 3)
        c.stand('railway', 'switches', r['switches'], 3)
        d = c.doc('context/1871.json')
        marks = c.doc('landmarks/1871.json')
        own = models(c) + [x['pts'] for x in marks['landmarks']] + [z for t in c.doc('context/1871/viaducts_1871.json').get('tracks', []) for z in t.get('clears', [])]
        own += [z for g in marks['grounds'] if g.get('clears') for z in g['polys']]
        own = [z.get('pts', z) if isinstance(z, dict) else z for z in own]
        gone = lambda b: 'a building of its own, a railway yard or the viaduct track stands there' if in_the_way(own, b['e'], b['n'], b['bearing_deg'], b['width_m'], b['depth_m'], 0) else None
        burnt = c.doc('fire/1871_saturday.json')['zone']['local']
        c.rise('context:1871', 'churches, works, elevators, landmarks', marks['landmarks'],
               why=lambda x: "burnt in Saturday night's fire: its ruin is counted under saturday-fire" if inside(burnt, x['e'], x['n']) else None)
        c.stand('context:1871', 'houses, shops and works of the city', d['buildings'], .05, why=gone)
        fill = [dict(zip(('id', 'e', 'n', 'width_m', 'depth_m', 'eave_m', 'bearing_deg'), r)) for r in c.doc('context/1871/street_walls.json').get('fill', [])]
        c.stand('context:1871', 'fronts added from street views', fill, .05, why=gone)
        c.stand('context:1871', 'buildings of the river lots', c.doc('context/1871/river_front_1871.json').get('buildings', []), .05, why=gone)
        c.stand('street-trees', 'trees of the city file', d['trees'], .05, merged=False)
        c.stand('context:1871', 'bridges', [{'id': b['id'], 'at': b['center']} for b in d['bridges']], 12)
        city = c.t.points('context:1871')
        ends = np.array([near(city, [x[k] for x in d['streets']], 15) for k in 'ab']).all(0)
        wide = [near(city, [x['a'], x['b']], x['width_m'] / 2 + x.get('walk_m', 0) + 5).all() for x, o in zip(d['streets'], ends) if not o]
        c.row('context:1871', 'streets, met at both ends', len(d['streets']), ends.sum() + sum(wide))
    n = f'house_numbers/{y}.json'
    if c.has(n):
        at = []
        for r in c.doc(n)['numbers']:
            q = c.doc(f"sidecars/{y}/{r['structure']}.json")['placement']
            a, (u, _, v) = np.radians(q['rotation_deg']), r['at']
            at.append({'id': r['structure'], 'at': [q['local_e'] + u * np.cos(a) - v * np.sin(a), q['local_n'] - u * np.sin(a) - v * np.cos(a)]})
        c.stand('house-numbers', 'numbers on doors', at, .6)
    if c.has(f'readables/{y}.json'):
        c.stand('readables', 'papers and notices', c.doc(f'readables/{y}.json')['readables'], 2)
    for p in sorted(glob.glob(os.path.join(c.data, 'flora', 'plantings', '*.json'))):
        d = json.load(open(p))
        if str(d.get('scene')) == y and d.get('stems'):
            c.stand('trees', f"{d['id']}", d['stems'], .5)


def heights(triangles, n=400, span=200.0):
    """The top of some triangles of a tile, at the middles of an n x n grid (nan: nothing there)."""
    h, s = np.full((n, n), -np.inf), span / n
    for t in triangles:
        x, z = (t[:, 0] + span / 2) / s - .5, (t[:, 2] + span / 2) / s - .5
        x0, x1 = max(int(np.ceil(x.min())), 0), min(int(np.floor(x.max())), n - 1)
        z0, z1 = max(int(np.ceil(z.min())), 0), min(int(np.floor(z.max())), n - 1)
        d = (x[1] - x[0]) * (z[2] - z[0]) - (x[2] - x[0]) * (z[1] - z[0])
        if x0 > x1 or z0 > z1 or abs(d) < 1e-9:
            continue
        a, b = np.meshgrid(np.arange(x0, x1 + 1), np.arange(z0, z1 + 1))
        u = ((a - x[0]) * (z[2] - z[0]) - (x[2] - x[0]) * (b - z[0])) / d
        v = ((x[1] - x[0]) * (b - z[0]) - (a - x[0]) * (z[1] - z[0])) / d
        y, on = t[0, 1] + u * (t[1, 1] - t[0, 1]) + v * (t[2, 1] - t[0, 1]), (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
        at = h[z0:z1 + 1, x0:x1 + 1]
        at[on] = np.maximum(at[on], y[on])
    return np.where(np.isfinite(h), h, np.nan)


def parts(root, key, want):
    """(layer, material, triangles) of a tile's meshes whose name `want` takes."""
    p = os.path.join(root, 'tiles', key, 'tile.glb')
    if key == 'outer' or not os.path.exists(p):
        return
    b = open(p, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    g, at = json.loads(b[20:20 + n]), 28 + n
    for me in g.get('meshes', []):
        layer, _, mat = me['name'].partition('__')
        for pr in me['primitives'] if want(layer, mat) else []:
            a, i = g['accessors'][pr['attributes']['POSITION']], g['accessors'][pr['indices']]
            v, w = g['bufferViews'][a['bufferView']], g['bufferViews'][i['bufferView']]
            r = np.ndarray((a['count'], 3), '<f4', b, at + v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', 12), 4))
            q = np.frombuffer(b, {5125: '<u4', 5123: '<u2'}[i['componentType']], i['count'], at + w.get('byteOffset', 0) + i.get('byteOffset', 0))
            yield layer, mat, r[q].reshape(-1, 3, 3).astype(float)


def triangles(root, m):
    """Triangles by layer as they lie in the files: the merged meshes, and every placed piece in its nearest shape."""
    got, near = collections.Counter(), {k: v['levels'][0]['triangles'] for k, v in m['prototypes'].items()}
    layers = {slug(l): l for t in m['tiles'].values() for l in t['layers']}
    for key in m['tiles']:
        p = os.path.join(root, 'tiles', key, 'tile.glb')
        if os.path.exists(p):
            with open(p, 'rb') as f:
                head = f.read(20)
                g = json.loads(f.read(struct.unpack('<I', head[12:16])[0]))
            for me in g.get('meshes', []):
                got[layers[me['name'].partition('__')[0]]] += sum(g['accessors'][pr['indices']]['count'] // 3 for pr in me['primitives'])
        p = os.path.join(root, 'tiles', key, 'instances.json')
        if os.path.exists(p):
            for g in json.load(open(p))['instances']:
                got[g['layer']] += near[g['prototype']] * len(g['rows'])
    return got


NEAR = 32   # texture_positions.js


def stretched(root, m):
    """Triangles whose picture lies too far from nought for the 16 bits Unreal keeps of a position, by material:
    farther than NEAR repeats and the triangle's own length, along an axis on which the picture repeats."""
    def read(path):
        b = open(path, 'rb').read()
        n = struct.unpack('<I', b[12:16])[0]
        return json.loads(b[20:20 + n]), b, 28 + n
    turns, bad = {}, collections.Counter()
    for mat in m['materials']:
        g, _, _ = read(os.path.join(root, 'materials', mat + '.glb'))
        q, scale = g['materials'][0], [0.0, 0.0]
        for e in (q['pbrMetallicRoughness'].get('baseColorTexture'), q['pbrMetallicRoughness'].get('metallicRoughnessTexture'), q.get('normalTexture'), q.get('occlusionTexture')):
            if e and not e.get('texCoord'):
                s, x = g['samplers'][g['textures'][e['index']]['sampler']], (e.get('extensions') or {}).get('KHR_texture_transform', {}).get('scale', (1, 1))
                scale = [max(o, abs(v)) if s[w] != 33071 else o for o, v, w in zip(scale, x, ('wrapS', 'wrapT'))]
        turns[mat] = np.array(scale)
    files = [os.path.join(root, 'tiles', k, 'tile.glb') for k in m['tiles']] + [os.path.join(root, 'prototypes', k + '.glb') for k in m['prototypes']]
    for path in filter(os.path.exists, files):
        g, b, at = read(path)
        for pr in (pr for me in g.get('meshes', []) for pr in me['primitives'] if 'TEXCOORD_0' in pr['attributes']):
            mat, a, i = g['materials'][pr['material']]['name'], g['accessors'][pr['attributes']['TEXCOORD_0']], g['accessors'][pr['indices']]
            if not np.any(turns.get(mat, 0)):
                continue
            v, w = g['bufferViews'][a['bufferView']], g['bufferViews'][i['bufferView']]
            uv = np.ndarray((a['count'], 2), '<f4', b, at + v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', 8), 4))
            uv = uv * turns[mat]
            if np.abs(uv).max(initial=0) <= NEAR:
                continue
            t = uv[np.frombuffer(b, {5125: '<u4', 5123: '<u2'}[i['componentType']], i['count'], at + w.get('byteOffset', 0) + i.get('byteOffset', 0))].reshape(-1, 3, 2)
            lo, hi = t.min(1), t.max(1)
            bad[mat] += int((np.maximum(-lo, hi) > NEAR + hi - lo).any(1).sum())
    return +bad


def lies_folded(root, m):
    """Surfaces and shared shapes of which more than half the triangles have no area: only the web's shader opens those. {name: (without area, all)}
    Left out of a shape's count are the triangles the export calls `closed`: no shader can open them (texture_positions.js, oneCorner)."""
    n, dead = collections.Counter(), collections.Counter()
    for key in m['tiles']:
        for _, mat, t in parts(root, key, lambda layer, mat: True):
            n[mat] += len(t)
            dead[mat] += flat(t)
    for k in m['prototypes']:
        t = shape(os.path.join(root, 'prototypes', k + '.glb'))
        shut = m['prototypes'][k]['levels'][0].get('closed', 0)
        n[k], dead[k] = len(t) - shut, flat(t) - shut
    return {k: (dead[k], n[k]) for k in n if dead[k] * 2 > n[k] or n[k] == 0}


def fronts(root, m):
    """The numbers a stand-in house's painted front is drawn from: ([kind, frame, seed, lot, width, height, depth] a house,
    those whose size is not their own, and what is wrong with the shapes they stand as)."""
    told, off, bare = [], [], []
    shapes = set()
    for key in m['tiles']:
        p = os.path.join(root, 'tiles', key, 'instances.json')
        for i in json.load(open(p))['instances'] if os.path.exists(p) else []:
            for r in i['rows'] if len(i['rows'][0]) > 13 else []:
                shapes.add(i['prototype'])
                told.append(r[13:])
                if len(r) != 20 or max(abs(a - b) for a, b in zip(r[7:10], r[17:20])) > 1e-4:
                    off.append(r[13:])
    for k in sorted(shapes):
        b = open(os.path.join(root, 'prototypes', k + '.glb'), 'rb').read()
        n = struct.unpack('<I', b[12:16])[0]
        g = json.loads(b[20:20 + n])
        for pr in (pr for me in g['meshes'] for pr in me['primitives']):
            uv = {}
            for c in ('TEXCOORD_0', 'TEXCOORD_1'):
                if c in pr['attributes']:
                    a = g['accessors'][pr['attributes'][c]]
                    v = g['bufferViews'][a['bufferView']]
                    uv[c] = np.ndarray((a['count'], 2), '<f4', b, 28 + n + v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', 8), 4))
            if len(uv) < 2 or not g['materials'][pr['material']]['name'].startswith('context_facade') or np.abs(uv['TEXCOORD_0'][:, 0]).max() > .5 or not set(np.unique(uv['TEXCOORD_1'])) <= {0.0, 1.0}:
                bare.append(k)
    return told, off, bare


def soft_edges(root, m):
    """Triangles in the files that run out to nothing, as the web's strips on the ground do at their edges."""
    n, soft = 0, {k for k, v in m['materials'].items() if v.get('soft_edges')}
    for path in filter(os.path.exists, [os.path.join(root, 'tiles', k, 'tile.glb') for k in m['tiles']] + [os.path.join(root, 'prototypes', k + '.glb') for k in m['prototypes']]) if soft else ():
        b = open(path, 'rb').read()
        at = 28 + struct.unpack('<I', b[12:16])[0]
        g = json.loads(b[20:at - 8])
        for pr in (pr for me in g.get('meshes', []) for pr in me['primitives'] if g['materials'][pr['material']]['name'] in soft):
            a, i = g['accessors'][pr['attributes']['COLOR_0']], g['accessors'][pr['indices']]
            v, w = g['bufferViews'][a['bufferView']], g['bufferViews'][i['bufferView']]
            c = np.ndarray((a['count'], 4), '<u2', b, at + v.get('byteOffset', 0) + a.get('byteOffset', 0), (v.get('byteStride', 8), 2))
            t = c[np.frombuffer(b, {5125: '<u4', 5123: '<u2'}[i['componentType']], i['count'], at + w.get('byteOffset', 0) + i.get('byteOffset', 0))].reshape(-1, 3, 4)
            n += int((t[:, :, 3].min(1) < 65535).sum())
    return n


def packed_plants(root, m):
    """{tile: {kind: (dealt by the web, in the packed file)}} where the two differ, and how many plants the files hold by kind.
    A kind is a set of the web's own and, for a grass or its head, the species. The files are read plant list by plant list."""
    kind, held, unlike = {s['id']: f"{s['set']}|{s['kin']}" for s in m['plants']['shapes']}, collections.Counter(), {}
    for key, t in m['plants']['tiles'].items():
        with open(os.path.join(root, 'plants', key + '.bin'), 'rb') as f:
            b = f.read()
        magic, version, east, north, side, cell, bands, shapes = struct.unpack_from('<IIiiIIII', b, 0)
        at, names, got = 32 + 4 * bands, [], collections.Counter()
        for _ in range(shapes):
            n = struct.unpack_from('<I', b, at)[0]
            names.append((b[at + 4:at + 4 + n].decode(), struct.unpack_from('<I', b, at + 4 + n + 20)[0]))
            at += 4 + n + 24
        whole = magic == 0x4C504843 and version == 2 and f'e{east // 200}_n{north // 200}' == key and side * cell == 200
        for i in range(bands * side * side):
            where, size, plants = struct.unpack_from('<III', b, at + 12 * i)
            if not plants:
                continue
            runs = struct.unpack_from('<I', b, where + 4)[0]
            listed = [struct.unpack_from('<HH', b, where + 8 + 4 * r) for r in range(runs)]
            whole = whole and sum(n for _, n in listed) == plants and 8 + 4 * runs + sum(n * ((15 if names[s][1] & 1 else 12) + (names[s][1] & 2)) for s, n in listed) == size
            for s, n in listed:
                got[kind.get(names[s][0], 'a shape the manifest does not name')] += n
        held += got
        if wrong := {k: (t['plants'].get(k, 0), got[k]) for k in {*got, *t['plants']} if t['plants'].get(k, 0) != got[k]}:
            unlike[key] = wrong
        if not whole:
            unlike.setdefault(key, {})['the file is not whole'] = (1, 0)
    return unlike, held


def mean_colour(root, mat):
    """The mean red, green and blue of a material's base colour picture, as it is written."""
    from PIL import Image
    b = open(os.path.join(root, 'materials', mat + '.glb'), 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    g = json.loads(b[20:20 + n])
    v = g['bufferViews'][g['images'][g['textures'][g['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]['bufferView']]
    at = 28 + n + v.get('byteOffset', 0)
    return tuple(float(c) for c in np.asarray(Image.open(io.BytesIO(b[at:at + v['byteLength']])).convert('RGB'), float).mean((0, 1)).round(1))


def against_the_web(got, web):
    """Each layer's triangles in the files against what the web draws of it, as three.js counted it (`notes.triangles`:
    less what is left out for a named reason, more what is added or cut at a tile's edge). (layer, in the web, wanted, in the files)"""
    rows = []
    for layer in sorted(set(got) | set(web)):
        r = web.get(layer)
        want = None if r is None else r['web'] - sum(r['not_carried'].values()) + sum(r['added'].values()) + r.get('cut_at_tile_lines', 0)
        rows.append((layer, r and r['web'], want, got[layer]))
    return rows


PAVING = re.compile(r'(1871_(?:dirt|setts|woodblock|samuels|plank|timber|charred|yard)|street_grid_\w+?|context_grounds|context_ground_ways)(?:_softedge)?_[0-9a-f]{12}(?:__\d+)?$')


def one_height(root, keys):
    """Points of the paved ways, and those where the two highest pavings lie within a millimetre:
    the web tells them apart by the order it draws in, an engine draws either. Every half metre.
    Two slopes that cross share a line, so a few points in a hundred thousand are no fault."""
    paved, same, pairs = 0, 0, collections.Counter()
    for key in keys:
        by = collections.defaultdict(list)
        for _, mat, t in parts(root, key, lambda layer, mat: PAVING.match(mat)):
            n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
            by[PAVING.match(mat)[1]].append(t[n[:, 1] > .7 * np.linalg.norm(n, axis=1)])   # no kerb faces
        if not by:
            continue
        names = list(by)
        h = np.stack([heights(np.concatenate(by[k])) for k in names] + [np.full((400, 400), np.nan)])
        h = np.where(np.isnan(h), -np.inf, h)
        order = np.argsort(-h, axis=0)[:2]
        top, second = np.take_along_axis(h, order, 0)
        paved += int(np.isfinite(top).sum())
        at = np.isfinite(second) & (top - np.where(np.isfinite(second), second, 0) < .001)
        same += int(at.sum())
        pairs.update(tuple(sorted((names[p], names[q]))) for p, q in zip(*order[:, at]))
    return paved, same, pairs


def ground_through(root, keys):
    """Points of what is laid on the ground (roads, yards), and those where the ground stands above
    it and wears another picture, so that it shows. Every half metre."""
    laid = through = 0
    tiles = {}
    for key in keys:
        by = collections.defaultdict(list)
        for layer, mat, t in parts(root, key, lambda layer, mat: '_baked_from_above' in mat and not mat.startswith('burnt_')):
            by[layer == 'terrain', mat].append(t)
        road = [t for (ground, m), v in by.items() if not ground for t in v]
        if not road:
            continue
        top, own = heights(np.concatenate(road)), {m for ground, m in by if not ground}
        bare = [t for (ground, m), v in by.items() if ground and m not in own for t in v]
        over = (heights(np.concatenate(bare)) > top).sum() if bare else 0
        laid, through = laid + np.isfinite(top).sum(), through + over
        if over:
            tiles[key] = int(over)
    return int(laid), int(through), tiles


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('export')
    ap.add_argument('--source', required=True)
    ap.add_argument('--json')
    ap.add_argument('--drawn', help='the MANIFEST.json whose count of the web\'s triangles to use, for an export that has none of its own')
    a = ap.parse_args()
    t = Tiles(a.export)
    c = Check(t, os.path.join(a.source, 'data'), str(t.m['scene']['id'] if isinstance(t.m['scene'], dict) else t.m['scene']))
    for part in (structures, trees, furniture, vehicles, vessels, ruins, gardens, lots, yards, town):
        part(c)
    fairs(c, parts, inside, models)
    laid, through, where = ground_through(a.export, t.m['tiles'])
    paved, same, pairs = one_height(a.export, t.m['tiles'])
    bad = [r for r in c.rows if r['unexplained']]
    web = json.load(open(a.drawn))['notes']['triangles'] if a.drawn else t.m['notes'].get('triangles')
    if web is None:
        sys.exit('this export has no count of the triangles the web draws: export it again, or name one with --drawn')
    held = triangles(a.export, t.m)
    far = held.pop('horizon', 0)      # texture_positions.js toHorizon: the rims of the web's sheets carried on, which the web hides in haze
    shapes = against_the_web(held, web)
    stripes = stretched(a.export, t.m)
    faded, soft = sum((t.m['notes'].get('softEdges') or {}).values()), soft_edges(a.export, t.m)
    wrong = [r for r in shapes if r[2] is None or abs(r[3] - r[2]) > 0.5]
    for r in c.rows:
        print(f"{r['layer']:18}{r['what'][:52]:53}{r['in_source']:>8}{r['in_tiles']:>8}  " + '; '.join(f'{v} {k}' for k, v in r['reasons'].items())
              + (f"  UNEXPLAINED {r['unexplained']} {r.get('first_missing', '')}" if r['unexplained'] else '') + (f"  [{r['note']}]" if 'note' in r else ''))
    print(f"{c.year}: {len(c.rows)} kinds of record, {len(bad)} with a difference nobody has explained")
    print(f"{c.year}: the bare ground shows through what is laid on it at {through} of {laid} points" + (f' ({100 * through / laid:.1f}%): ' + str(sorted(where, key=where.get)[-5:]) if through else ''))
    print(f"{c.year}: two pavings lie at one height at {same} of {paved} points" + (': ' + '; '.join(f'{x} and {y}, {n}' for (x, y), n in pairs.most_common(5)) if same else ''))
    for layer, drawn, want, have in wrong:
        print(f'{c.year}: {layer} has {have} triangles, and the web draws ' + ('no such layer' if want is None else f'{want:.0f} of what is carried'))
    if far:
        print(f"{c.year}: {far} triangles carry the ground and the lake on to the horizon, which the web does not draw")
    print(f"{c.year}: {len(shapes)} layers, {sum(r[3] for r in shapes)} triangles, {len(wrong)} layers unlike the web's own drawing")
    print(f"{c.year}: {sum(stripes.values())} triangles hold their picture too far from nought for Unreal" + (': ' + '; '.join(f'{k}, {n}' for k, n in stripes.most_common(12)) if stripes else ''))
    folded = lies_folded(a.export, t.m)
    print(f"{c.year}: {len(folded)} shapes lie folded flat" + ''.join(f'; {k}, {d} of {n}' for k, (d, n) in sorted(folded.items())[:12]))
    # A triangle cut at a tile's edge counts once for each piece, so there may be more in the files.
    hard = 0 if t.m['partial'] else max(0, faded - soft)
    print(f"{c.year}: {soft} triangles run out to a soft edge" + (f', and the web fades {hard} more' if hard else ''))
    painted, (told, off, bare) = sum((t.m['notes'].get('paintedFronts') or {}).values()), fronts(a.export, t.m)
    blank = len(off) + len(bare) + (0 if t.m['partial'] else abs(painted - len(told)))
    print(f"{c.year}: {len(told)} house walls carry the numbers of their painted fronts, of {painted} the web paints" + (f'; {len(off)} with another size, shapes without their corners: {bare}' if off or bare else ''))
    unlike = {}
    if t.m.get('plants'):
        unlike, held = packed_plants(a.export, t.m)
        by_set, undrawn = collections.Counter(), collections.Counter()
        for k, n in held.items():
            by_set[k.split('|')[0]] += n
        for r in t.m['plants']['tiles'].values():
            undrawn.update(r['folded'])
        print(f"{c.year}: {sum(held.values())} ground plants of {len(held)} kinds in {len(t.m['plants']['tiles'])} tiles, {len(unlike)} tiles unlike the web's deal: " + ', '.join(f'{n} {k}' for k, n in by_set.most_common())
              + (f"; {sum(undrawn.values())} more are dealt and the web's shader draws nothing of them (" + ', '.join(f'{n} {k}' for k, n in undrawn.most_common(6)) + ')' if undrawn else ''))
        for key, wrong in list(unlike.items())[:8]:
            print(f'{c.year}: {key}: ' + '; '.join(f'{k}: {d} dealt, {g} in the file' for k, (d, g) in sorted(wrong.items())[:5]))
    if a.json:
        json.dump({'year': c.year, 'triangles': [dict(zip(('layer', 'web', 'wanted', 'in_files'), r)) for r in shapes], 'laid_points': laid, 'ground_shows_through': through, 'paved_points': paved, 'pavings_at_one_height': same, 'pictures_too_far_from_nought': stripes, 'soft_edges': soft, 'painted_fronts': len(told), 'folded': folded, **({'plants': dict(sorted(held.items())), 'plants_unlike': unlike} if t.m.get('plants') else {}), 'payload_digest': t.m['payload_digest'], 'rows': c.rows}, open(a.json, 'w'), indent=1)
    sys.exit(1 if bad or wrong or stripes or hard or blank or folded or unlike or through or same > 1e-4 * paved else 0)


if __name__ == '__main__':
    main()
