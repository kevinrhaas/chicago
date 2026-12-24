"""T-4600. Compile the Belgian and Moroccan villages onto their Sanborn plots.

The April plan outlines both plots and draws no building. The rectangles in
midway-villages.json are readings of the 1933 panorama and the Guide's own
photograph, laid out in one frame along the Belgian plot's west side. The
renderer names each part by its place in the list, so the order is kept.
"""
from math import cos, hypot, pi, sin

from shapely.geometry import LineString, Point, Polygon, shape
from shapely.ops import unary_union

from fair_districts import ROOT, read

TRACE = ROOT / 'data/traces/fairgrounds/1933/midway-villages.json'
ROUND_SIDES = 16


def village_frame(doc):
    (e, n), (a, b) = doc['frame']['origin'], doc['frame']['s']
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
        return [at(s + r*cos(2*pi*i/ROUND_SIDES), t + r*sin(2*pi*i/ROUND_SIDES)) for i in range(ROUND_SIDES)]
    plan = [at(s, t) for s, t in raw['poly']]
    return plan if Polygon(plan).exterior.is_ccw else plan[::-1]


def add_villages(runtime, water):
    """Append both records to the lagoon district and clear their ground."""
    doc = read(TRACE)
    at = village_frame(doc)
    plots = {p['id']: Polygon(p['pts']) for p in doc['plots']}
    lagoon = next(d for d in runtime['fair_districts'] if d['district'] == 'lagoon')
    taken = unary_union([Polygon(p['pts']) for d in runtime['fair_districts'] for b in d['buildings']
                         for p in b['parts'] if not p.get('base_m')])
    wet = unary_union([shape(f['geometry']) for f in water['features']])
    drives = unary_union([LineString([r[:2], r[2:4]]).buffer(b['width_m']/2, cap_style=2)
                          for b in runtime['batches'] for r in b['rows']])
    ground = []
    for item, plot in zip(doc['buildings'], (plots['belgium'], plots['morocco'])):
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
        lagoon['buildings'].append({'id': item['id'], 'label': item['label'], 'note': item['note'],
                                    'parts': parts, 'source_ids': item['source_ids'], 'confidence': 'reconstructed'})
    return unary_union(ground)


def clear_cans(runtime):
    """The litter cans come from the wayfinding survey after the planting. Drop one
    that a village wall now covers; the others stand on the walks beside it."""
    walls = unary_union([Polygon(p['pts']) for d in runtime['fair_districts'] for b in d['buildings']
                         if b['id'] in ('belgian_village_1933', 'moroccan_village_1933')
                         for p in b['parts'] if not p.get('base_m')]).buffer(.45)
    runtime['fair_furnishings'] = [f for f in runtime['fair_furnishings']
                                   if f[0] != 'can' or not walls.covers(Point(f[1], f[2]))]
