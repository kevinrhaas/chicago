"""T-4600. Compile the Belgian and Moroccan villages onto their Sanborn plots.

The April plan outlines both plots and draws no building. The rectangles in
midway-villages.json are readings of the 1933 panorama and the Guide's own
photograph, laid out in one frame along the Belgian plot's west side. The
renderer names each part by its place in the list, so the order is kept.

T-4658. The same steps set down the two round panorama buildings of
midway-rotundas.json, which the plan leaves out. Each has a frame of its own.
midway-south.json holds the Oriental Village and its neighbours in the same form,
measured from the 1933 pictures instead of the plan.
"""
from math import cos, hypot, pi, radians, sin

from shapely.geometry import LineString, Polygon, shape
from shapely.ops import unary_union

from fair_districts import ROOT, read

TRACE = ROOT / 'data/traces/fairgrounds/1933/midway-villages.json'
ROTUNDAS = ROOT / 'data/traces/fairgrounds/1933/midway-rotundas.json'
SOUTH = ROOT / 'data/traces/fairgrounds/1933/midway-south.json'
ROUND_SIDES = 16


def village_frame(owner):
    (e, n), (a, b) = owner['frame']['origin'], owner['frame']['s']
    if abs(hypot(a, b) - 1) > 1e-4:
        raise ValueError('The village frame needs a unit direction')
    # t lies a quarter turn left of s, so a plan listed s then t runs counterclockwise.
    return lambda s, t: [round(e + a*s - b*t, 3), round(n + b*s + a*t, 3)]


def part_plan(raw, at):
    if 'rect' in raw:
        s0, s1, t0, t1 = raw['rect']
        return [at(s0, t0), at(s1, t0), at(s1, t1), at(s0, t1)]
    if 'round' in raw:
        s, t, r = raw['round']
        n, turn = raw.get('sides', ROUND_SIDES), radians(raw.get('turn', 0))
        return [at(s + r*cos(turn + 2*pi*i/n), t + r*sin(turn + 2*pi*i/n)) for i in range(n)]
    plan = [at(s, t) for s, t in raw['poly']]
    return plan if Polygon(plan).exterior.is_ccw else plan[::-1]


def add_villages(runtime, water):
    """Append the villages and their neighbours to the lagoon district and clear their ground."""
    villages, rotundas, south = read(TRACE), read(ROTUNDAS), read(SOUTH)
    plots = {p['id']: Polygon(p['pts']) for p in villages['plots'] + rotundas['plots'] + south['plots']}
    # The two villages share one frame and stand on their plots in the order listed.
    sited = list(zip(villages['buildings'], ('belgium', 'morocco'), [villages]*2))
    sited += [(b, b['plot'], b) for b in rotundas['buildings'] + south['buildings']]
    lagoon = next(d for d in runtime['fair_districts'] if d['district'] == 'lagoon')
    taken = unary_union([Polygon(p['pts']) for d in runtime['fair_districts'] for b in d['buildings']
                         for p in b['parts'] if not p.get('base_m')])
    wet = unary_union([shape(f['geometry']) for f in water['features']])
    drives = unary_union([LineString([r[:2], r[2:4]]).buffer(b['width_m']/2, cap_style=2)
                          for b in runtime['batches'] for r in b['rows']])
    ground = []
    for item, lot, owner in sited:
        at, plot = village_frame(owner), plots[lot]
        if any(b['id'] == item['id'] for d in runtime['fair_districts'] for b in d['buildings']):
            raise ValueError(f"{item['id']} is compiled twice")
        for sid in item['source_ids']:
            if not (ROOT / 'data/sources' / (sid + '.json')).is_file():
                raise ValueError(f"Missing source {sid}")
        parts, solids = [], []
        for raw in item['parts']:
            plan = part_plan(raw, at)
            solid = Polygon(plan)
            # The plot edge is a dashed line on a 150 ft to the inch plan.
            if not solid.is_valid or not plot.buffer(1.5).contains(solid):
                raise ValueError(f"{item['id']} {raw['name']} leaves its plot")
            if not raw.get('base_m'):
                if any(solid.intersection(other).area > .05 for other in solids):
                    raise ValueError(f"{item['id']} {raw['name']} overlaps a neighbour")
                solids.append(solid)
            part = {'pts': plan, 'height_m': raw['height_m'], 'style': 'flat', 'wall': raw['wall'], 'roof': raw['roof']}
            if 'base_m' in raw:
                part['base_m'] = raw['base_m']
            parts.append(part)
        whole = unary_union(solids)
        if whole.intersects(wet) or whole.intersection(drives).area > .05 or whole.intersection(taken).area > .05:
            raise ValueError(f"{item['id']} meets water, a drive or a neighbour")
        ground.append(plot.buffer(.6))
        taken = taken.union(whole)
        record = {'id': item['id'], 'label': item['label'], 'note': item['note']}
        if 'floor' in item:
            record['floor'] = [at(s, t) for s, t in item['floor']]
        lagoon['buildings'].append({**record, 'parts': parts, 'source_ids': item['source_ids'], 'confidence': 'reconstructed'})
    return unary_union(ground)


def bare_ground():
    """The busy middle of the Midway, which the Koss panorama shows without large trees."""
    return Polygon(read(SOUTH)['bare']['pts'])


def village_trees():
    """The two trees the Guide's photograph shows on the square's terrace, and the
    small ones postcard 18 shows round the Battle of Gettysburg."""
    doc = read(TRACE)
    place = village_frame(doc)
    trees = [[*place(s, t), h] for s, t, h in doc['trees']['at']] + read(ROTUNDAS)['trees']['at']
    return [['deciduous', *tree, 0, None, 0, 0] for tree in trees]


def village_courts():
    """The setts and the sand inside the gates, which the fair's own paving leaves alone."""
    doc = read(TRACE)
    at = village_frame(doc)
    return unary_union([Polygon([at(s, t) for s, t in b['floor']]) for b in doc['buildings']])
