"""Check the compiled paving, planting and photo stations of the 1893 foreign courts.

Run after tools/build_fair_context_1893.py. The footprint test covers the paving
up to each first riser. The stair and deck tests cover the elevated surfaces.
"""
from __future__ import annotations

import json
from math import cos, radians, sin, tan
from pathlib import Path

import numpy as np
from shapely import get_parts, polygons
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.ops import unary_union

from fair_planting import ROOT, outline

SURVEY = ROOT / "data/traces/fairgrounds/1893"
# Midpoint of first riser, metres east and north. Bearing looks towards door.
RISERS = (
    ('Haiti', 4805.562, -10909.896, 2.59),
    ('East India', 4749.724, -10895.845, 339.77),
    ('Ceylon', 4747.686, -10700.894, 55.80),
    ('UK N', 4971.065, -10933.327, 89.61),
    ('UK S', 4971.106, -10942.784, 89.61),
    ('NSW', 4850.394, -10910.232, 359.75),
    ('Canada', 4901.784, -10902.813, 299.44),
    ('Brazil', 4551.307, -10921.129, 89.75),
    ('Guatemala', 4657.109, -10839.686, 179.60),
    ('Costa Rica W', 4677.314, -10802.704, 89.76),
    ('Costa Rica E', 4699.136, -10802.690, 269.76),
    ('Colombia', 4707.786, -10881.257, 23.46),
    ('Venezuela', 4646.241, -10940.026, 359.60),
    ('France N', 4720.050, -10631.870, 333.52),
    ('France S', 4721.370, -10656.690, 146.81),
    ('Sweden W', 4692.410, -10929.100, 74.76),
    ('Sweden E', 4720.470, -10921.440, 254.76),
    ('Turkey', 4610.480, -10936.690, 359.82),
    ('Norway', 4723.840, -10736.550, 42.56),
    ('Germany -1', 4814.744, -10861.918, 326.86),
    ('Germany 0', 4817.959, -10859.819, 326.86),
    ('Germany 1', 4821.175, -10857.719, 326.85),
    ('Spain 1', 4877.469, -10861.277, 224.44),
    ('Spain 2', 4852.991, -10860.095, 134.92),
)

# These earlier estimates retain their original references. The three
# remeasured trees at Spain appear under the new plate reference below.
MOVED = {
    (4526.62, -10911.8), (4682.52, -10929.28), (4801.96, -10914.7),
    (4907.7, -10883.1), (4915.75, -10866.25), (4905, -10879.5),
}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def require(ok, detail):
    if not ok:
        raise ValueError(detail)


def paving_for_courts(batches):
    """Reassemble the local surface from the same triangles the visitor sees."""
    pieces = []
    for batch in batches:
        xy = np.fromstring(batch['en_cm'], sep=' ').reshape(-1, 2) / 100
        tri = xy[np.fromstring(batch['triangles'], sep=' ', dtype=int)].reshape(-1, 3, 2)
        lo, hi = tri.min(axis=1), tri.max(axis=1)
        local = (hi[:, 0] > 4500) & (lo[:, 0] < 5000) & (hi[:, 1] > -10980) & (lo[:, 1] < -10570)
        pieces.extend(polygons(tri[local]))
    # The adjoining batches round to centimetres independently.
    return unary_union(pieces).buffer(.015, quad_segs=2)


def footprint(row):
    kind, e, n, h, yaw, _, w, d = row
    if kind in {'deciduous', 'elm', 'poplar', 'lantern'}:
        return Point(e, n).buffer(.32, quad_segs=4)
    return outline(kind, e, n, h, yaw, w, d)


def check_placements(rows, feet, walls, wet, paved):
    survey = read(SURVEY / 'north-details.json')
    plate = next(i for i, r in enumerate(survey['references']) if r['url'].endswith('/images/072.jpg'))
    changes = {(s['kind'], s['e'], s['n']): s for s in survey['sites']
               if s['ref'] == plate or (s['e'], s['n']) in MOVED}
    require(len(changes) == 71, 'Expected 62 additions and nine moves')
    for i, row in enumerate(rows):
        key = tuple(row[:3])
        site = changes.pop(key, None)
        if site is None:
            continue
        require([site['height'], site['yaw']] == row[3:5], f'{key}: stale dimensions')
        p = feet[i]
        require(p.distance(walls) > 2 and p.distance(wet) > 8, f'{key}: wall or water')
        if row[0] == 'bench':
            require(paved.covers(p), f'{key}: unpaved seat')
        if row[0] == 'deciduous':
            require(p.disjoint(paved), f'{key}: trunk in a walk')
        require(all(i == j or not p.intersects(other) for j, other in enumerate(feet)),
                f'{key}: furnishings overlap')
    require(not changes, f'Sites missing from compiled district: {list(changes)}')


def check_photos(rows, occupied, walls, wet):
    photos = {v['id']: v for v in read(SURVEY / 'photos.json')}
    for plate in (71, 72, 76, 77, 79, 81):
        photo = photos[f'official-views-1893-{plate}']
        spot = photo['spot']
        start = Point(spot['u'], spot['v'])
        require(all(start.distance(g) > 1 for g in (wet, occupied, *walls.values())),
                f'Plate {plate}: obstructed viewpoint')
        heading = radians(spot['bearing'])
        line = LineString([start, (start.x + 200*sin(heading), start.y + 200*cos(heading))])
        reach, wall = min((start.distance(line.intersection(p)), key)
                          for key, p in walls.items() if p.intersects(line))
        require(wall in photo['sites'], f'Plate {plate}: faces {wall}')
        # A conservative circular envelope for the nominal crown. This
        # checks the centre ray, not the silhouette or every leaf in frame.
        for kind, e, n, h, *_ in rows:
            if kind != 'deciduous':
                continue
            disk = Point(e, n).buffer(.35 * h)
            if line.intersects(disk):
                distance = start.distance(line.intersection(disk))
                require(distance >= reach or spot['h'] + tan(radians(spot['pitch'])) * distance > h,
                        f'Plate {plate}: central ray through crown at {e}, {n}')


def main():
    context = read(ROOT / 'data/context/1893.json')
    mask = read(ROOT / 'data/terrain/epochs/e1893_jackson_park/water_mask.geojson')
    wet = unary_union([shape(f['geometry']) for f in mask['features']])
    walls = {b['id']: unary_union([Polygon(p['pts']) for p in b['parts'] if not p.get('base_m')])
             for d in context['fair_districts'] for b in d['buildings']}
    rows = [r for r in context['fair_furnishings'] if 4480 < r[1] < 5020 and -11000 < r[2] < -10550]
    feet = [footprint(row) for row in rows]
    occupied = unary_union(feet)
    paving = paving_for_courts(context['fair_walks'])
    check_placements(rows, feet, unary_union(list(walls.values())), wet, paving)
    # Erode after removing furnishings so a 70 cm wide continuous route
    # must reach every flight. Check outside each threshold in both directions.
    clear = paving.difference(occupied).buffer(-.35, quad_segs=4)
    avenue = max(get_parts(clear), key=lambda poly: poly.area)
    for name, e, n, heading in RISERS:
        a = radians(heading)
        toe = LineString([(e-d*sin(a), n-d*cos(a)) for d in (.25, .90)])
        require(avenue.covers(toe), f'{name}: no connected footway at {e}, {n}')
    check_photos(rows, occupied, walls, wet)
    print('1893 foreign courts: 71 placements, 24 connected stair approaches, six photo stations')


if __name__ == '__main__':
    main()
