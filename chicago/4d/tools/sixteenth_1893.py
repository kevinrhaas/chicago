"""North side of East Sixteenth. See downtown/SIXTEENTH.md for the atlas readings."""
from itertools import pairwise
from math import hypot

from shapely.geometry import Polygon

from south_fronts_1893 import ATLAS

ROBINSON = 'robinson_1886_chicago_plate_10'
DIRECTORY = 'blue_book_1893_downtown_addresses'
# Section 14 crop, in pixels. Party walls can diverge from subdivision lines.
EAST_WALLS = (86,144,204,259,325,385,448,509,563,627,685,744,803,870,945,1017,1094,1164,1244,1305)
FT = .3048


def _along(row):
    e, n, x, y = row[:4]
    d = hypot(x-e, y-n)
    return (x-e)/d, (y-n)/d


def sixteenth_fronts(batches, land_box, water, road_bands, southern):
    west, east = next(b['rows'] for b in batches if b['id'] == 'prairie_sixteenth')
    if west[2:4] != east[:2]:
        raise ValueError('Missing Indiana Avenue intersection at Sixteenth Street')
    e, n = east[:2]
    records = []
    occupied = [Polygon(r['pts']) for r in southern]

    def add(key, label, left, right, bottom, top, kind, stories, style, group=None, directory=False):
        dx, dy = _along(west if left < 0 else east)

        def point(u, v):
            return [round(e+dx*u-dy*v, 3), round(n+dy*u+dx*v, 3)]

        # Leave a seam between adjacent envelopes to avoid coincident end walls.
        a, b = left+.06, right-.06
        pts = [point(a, bottom), point(b, bottom), point(b, top), point(a, top)]
        poly = Polygon(pts)
        if (not land_box.covers(poly) or water.intersects(poly) or road_bands.distance(poly) < 1.8
                or any(poly.intersects(p) for p in occupied)):
            raise ValueError(f'Conflicting Sixteenth Street envelope at {key}')
        occupied.append(poly)
        section = 13 if left < 0 else 14
        ids = [ATLAS]
        r = dict(id=f'south_1893_sixteenth_{key}', label=label, confidence='reconstructed',
                 note=f'Atlas section {section}. Approximate envelope and inferred elevation for July 1893.',
                 e=round(poly.centroid.x, 3), n=round(poly.centroid.y, 3), pts=pts,
                 source_ids=ids, faces=[{'house': 0, 'industry': 1, 'coach': 2}[kind]],
                 kind=kind, stories=stories, height_m=round(.75+3.55*stories, 2), style=style)
        if group:
            r['plan_group'] = f'context1904:r10:{group}'
            ids.append(ROBINSON)
        if directory:
            ids.append(DIRECTORY)
        records.append(r)

    # 66 ft Indiana Avenue. The eastern houses are in four runs with
    # different depths plus a separate frame building next to the tracks.
    def offset(x):
        return 33*FT + (x-EAST_WALLS[0])*.103

    for i, (l, r) in enumerate(pairwise(EAST_WALLS)):
        number = 38-2*i
        if number >= 26:
            floors, style, front, rear = 2, 'stone', 13.8, 27.3
        elif number >= 8:
            floors, style, front, rear = 3, 'brick', 11.2, (22.5 if number >= 16 else 23.4)
        elif number >= 4:
            floors, style, front, rear = 4, 'stone', 10.9, 24.6
        else:
            floors, style, front, rear = 3, 'frame', 10.9, 29
        add(number, f'{number} East Sixteenth Street', offset(l), offset(r), front, rear,
            'house', floors, style, 75 if number > 2 else None, number in (2, 4, 6, 34, 36))

    for i, (l, r) in enumerate(pairwise((86,147,207,261,327,390,451))):
        add(f'alley_{i+1}', 'Sixteenth Street · private alley', offset(l), offset(r),
            40 if i == 0 else 41.5, 49, 'coach', 1 if i == 1 else 2, 'frame' if i else 'brick')
    # Inscribe the last rectangle inside the oblique railroad boundary.
    for i, (l, r) in enumerate(((1094,1244), (1244,1390))):
        add(f'alley_{i+7}', 'Sixteenth Street · private alley', offset(l), offset(r),
            39.6+2*i, 48.3+3.5*i, 'coach', 2, 'brick', 72)

    # Section 13 west of Indiana. Two 20 ft 8 in end parcels, six at 20 ft.
    corner = -33*FT
    edge = corner - (161+4/12)*FT
    for i in range(8):
        end = edge+(20+(8/12 if i in (0, 7) else 0))*FT
        number = 54-2*i
        add(number, f'{number} East Sixteenth Street', edge, end, 9.2, 24.9,
            'house', 3, 'stone', 76)
        edge = end
    add('warehouse', 'Chair warehouse · Indiana Avenue', corner-(161+4/12)*FT, corner,
        27.9, 48.0, 'industry', 6, 'brick')
    return records
