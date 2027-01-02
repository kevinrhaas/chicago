"""T-4936. LaSalle Street and the blocks west of Dearborn, July 1893.

Streets come from street_centerlines_west.geojson, named buildings from west_frontages.csv and
the five measured buildings from data/city_places_1893. The rest of each block is filled with
business fronts at the conjectural tier. See docs/RESEARCH/worlds-fairs/1893/downtown/WEST.md.
"""
import csv
from itertools import pairwise
import json
from math import atan2, cos, degrees, hypot, radians, sin
from pathlib import Path

from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union

from city_places_1893 import at, city_places, records

HERE = Path(__file__).resolve().parents[1] / 'docs/RESEARCH/worlds-fairs/1893/downtown'
SCENE = '1893_downtown'
GUIDE = 'rand_mcnally_1893_west_views'
SOURCES = [GUIDE, 'mitchell_1870_chicago_map', 'rm_1892_chicago_ne']
PLACE_SOURCES = {'montauk': ['andreas_1886_v3_montauk_block_plate', 'robinson_chicago_1886_commercial_blocks'],
                 'whitechapel': ['sanborn_1906_chicago_v1s_downtown']}
FT = .3048
CROSS = ['South Water', 'Lake', 'Randolph', 'Washington', 'Madison', 'Monroe', 'Adams', 'Jackson', 'Van Buren']
LANES = {'Quincy', 'Sherman', 'Pacific', 'Custom House'}
# Lot line from the street centre. Eighty foot streets, sixty-six foot streets and the narrow ones.
HALF = {'South Water': 12.2, 'Lake': 12.2, 'Randolph': 12.2, 'Washington': 12.2, 'Quincy': 8,
        'Clark': 12.2, 'LaSalle': 12.2, 'Fifth': 12.2, 'Franklin': 12.2, 'Dearborn': 11,
        'Sherman': 9, 'Pacific': 8, 'Custom House': 8}
# Carriageway half widths, for the curb line.
CURB = {name: 3.4 if name in LANES else 5.25 for name in [*HALF, *CROSS]}
ALLEY = 5.5            # 18 ft
SEAM = .11
DEEP = 24              # corner and avenue lots
COLUMNS = {'A': ('Clark', 'Dearborn'), 'B': ('LaSalle', 'Clark'), 'C': ('Fifth', 'LaSalle'), 'D': ('Franklin', 'Fifth')}
NAMES = {'Fifth': 'Fifth Avenue', 'Pacific': 'Pacific Avenue', 'Custom House': 'Custom House Place'}
# The alleys the 1871 plan names, by the block's row. Others run through the middle.
ALLEYS = {0: 'Haddock Place', 1: 'Couch Place', 2: 'Court House Place', 3: 'Calhoun Place', 4: 'Arcade Court', 5: 'Marble Place'}
FLOORS = {'South Water': (4, 4, 5, 4, 5), 'LaSalle': (5, 6, 5, 7, 5), 'Fifth': (5, 6, 5, 6, 7), 'Franklin': (5, 6, 6, 5, 7),
          'Clark': (4, 4, 5, 3, 5), 'other': (4, 5, 4, 6, 5)}
PROFILE = {'South Water': 'produce', 'LaSalle': 'office', 'Fifth': 'loft', 'Franklin': 'works', 'Clark': 'shop',
           'Randolph': 'arcade', 'Madison': 'shop', 'Lake': 'loft', 'Van Buren': 'shop'}


def street_name(raw):
    return NAMES.get(raw, f'{raw} Street')


def _half(name):
    return HALF.get(name, 10.06)


class Block:
    """One block between four street centre lines. Lot x runs east, y south, in metres."""

    def __init__(self, key, nw, ne, se, sw, streets):
        self.key, self.streets = key, streets       # north, east, south, west
        self.corners = nw, ne, se, sw
        mean = lambda a, b, c, d: (hypot(a[0]-b[0], a[1]-b[1])+hypot(c[0]-d[0], c[1]-d[1]))/2
        self.full_w, self.full_d = mean(nw, ne, sw, se), mean(nw, sw, ne, se)
        n, e, s, w = (_half(name) for name in streets)
        self.left, self.top = w, n
        self.width, self.depth = self.full_w-w-e, self.full_d-n-s
        self.deg = degrees((atan2(ne[1]-nw[1], ne[0]-nw[0])+atan2(se[1]-sw[1], se[0]-sw[0])
                            + atan2(sw[0]-nw[0], nw[1]-sw[1])+atan2(se[0]-ne[0], ne[1]-se[1]))/4)

    def point(self, x, y):
        u, v = (x+self.left)/self.full_w, (y+self.top)/self.full_d
        nw, ne, se, sw = self.corners
        return [round((1-v)*((1-u)*a+u*b)+v*((1-u)*d+u*c), 3) for a, b, c, d in zip(nw, ne, se, sw)]

    def lot(self, e, n):
        """Lot coordinates of a scene point. The blocks are close to parallelograms."""
        x, y = self.width/2, self.depth/2
        for _ in range(8):
            p = self.point(x, y)
            x, y = x+(e-p[0]), y-(n-p[1])
        return x, y

    def ring(self, x0, y0, x1, y1):
        return [self.point(x0, y1), self.point(x1, y1), self.point(x1, y0), self.point(x0, y0)]


def _streets(period, west):
    lines = {f['properties']['street']: f['geometry']['coordinates'] for f in west['features']}
    dearborn = {name: lines[name][0] for name in CROSS}
    crossings = {}
    for name in CROSS:
        for street in ('Clark', 'LaSalle', 'Fifth', 'Franklin'):
            for p in lines[street]:
                if p in lines[name]:
                    crossings[street, name] = p
        crossings['Dearborn', name] = dearborn[name]
    for street, p in zip(('Clark', 'LaSalle', 'Fifth', 'Franklin'), lines['Quincy']):
        crossings[street, 'Quincy'] = p
    for street in ('Sherman', 'Pacific', 'Custom House'):
        for name, p in zip(('Jackson', 'Van Buren'), lines[street]):
            crossings[street, name] = p
    own = {f['properties']['street']: f['geometry']['coordinates'][0] for f in period['features']
           if f['properties']['street'] in CROSS}
    if own != dearborn:
        raise ValueError('The west streets must start at the Dearborn crossings')
    return lines, crossings


def _blocks(x):
    out = {}

    def add(key, west, east, north, south):
        out[key] = Block(key, x[west, north], x[east, north], x[east, south], x[west, south], (north, east, south, west))
    for col, (west, east) in COLUMNS.items():
        for row, (north, south) in enumerate(pairwise(CROSS)):
            if row == 7 or (row == 6 and col != 'A'):
                continue
            add(f'{col}{row}', west, east, north, south)
        if col != 'A':
            add(f'{col}6n', west, east, 'Adams', 'Quincy')
            add(f'{col}6s', west, east, 'Quincy', 'Jackson')
    for key, west, east in (('A7', 'Clark', 'Custom House'), ('P7', 'Pacific', 'Clark'), ('S7', 'Sherman', 'Pacific'),
                            ('C7', 'Fifth', 'Sherman'), ('D7', 'Franklin', 'Fifth')):
        add(key, west, east, 'Jackson', 'Van Buren')
    # South of Van Buren only the station is drawn. Its block has no second street.
    a, b = x['Sherman', 'Van Buren'], x['Pacific', 'Van Buren']
    out['V8'] = Block('V8', a, b, [b[0]+2, b[1]-145], [a[0]+2, a[1]-145], ('Van Buren', 'Pacific', 'Harrison', 'Sherman'))
    return out


def _corners(blocks, fronts):
    """Where each measured building's own origin stands, and its turn."""
    def block_corner(key, x, y):
        b = blocks[key]
        return (*b.point(x, y), b.deg)
    hall = blocks['B2']
    a = radians(hall.deg)
    middle = hall.point(hall.width/2, hall.depth/2)
    u, v = 48.95, 56.9        # middle of the building's own plan
    bank = next(r for r in fronts if r['id'] == 'downtown_1893_first_national')['pts']
    news = blocks['C3']
    # Three places away from the western blocks carry their own corner, set against the street lines.
    own = records(SCENE)
    return {
        **{key: (own[key]['e'], own[key]['n'], own[key]['deg'])
           for key in ('art_institute_1893', 'dearborn_station_1893', 'van_buren_viaduct_1893')},
        'city_hall_county_building_1893': (middle[0]-u*cos(a)+v*sin(a), middle[1]-u*sin(a)-v*cos(a), hall.deg),
        'rookery_1893': block_corner('B6n', 0, 0),
        'womans_temple_1893': block_corner('C5', blocks['C5'].width, 0),
        # 208.73 ft west of the Dearborn lot corner, in line with the bank beside it.
        'montauk_block_1893': (bank[1][0]-63.62, bank[1][1], degrees(atan2(bank[1][1]-bank[0][1], bank[1][0]-bank[0][0]))),
        'whitechapel_club_1893': block_corner('C3', news.width-43.3, news.depth-54.65),
    }


def _size(text, whole):
    return None if not text else whole*float(text[:-1])/100 if text.endswith('%') else float(text)*FT


def _named(row, block):
    w, d = _size(row['ew_ft'], block.width), _size(row['ns_ft'], block.depth)
    dx, dy = _size(row['dx_ft'], block.width), _size(row['dy_ft'], block.depth)
    corner = row['corner']
    w, d = min(w, block.width), min(d, block.depth)
    x = (block.width-w)/2 if corner in 'CNS' else dx if 'W' in corner else block.width-w-dx
    y = (block.depth-d)/2 if corner == 'C' else dy if 'N' in corner else block.depth-d-dy
    faces = {'C': [0, 1, 2, 3], 'N': [1, 2, 3], 'S': [0, 1, 3]}.get(corner) or [
        i for i, on in enumerate([y+d > block.depth-.02, x+w > block.width-.02, y < .02, x < .02]) if on]
    return (x, y, x+w, y+d), faces


def _free(length, taken):
    out, start = [], 0
    for lo, hi in sorted(taken):
        if lo > start:
            out.append((start, lo))
        start = max(start, hi)
    if start < length:
        out.append((start, length))
    return [(a, b) for a, b in out if b-a > 4.5]


def _pick(seed, options):
    """A repeatable choice, so that the compiled scene does not change between runs."""
    value = 2166136261
    for c in seed:
        value = ((value ^ ord(c))*16777619) & 0xffffffff
    return options[(value >> 7) % len(options)]


def _divide(a, b, seed):
    """Period lots of 24 to 50 ft along a free stretch."""
    cuts, i = [a], 0
    while b-cuts[-1] > 20:
        cuts.append(cuts[-1]+_pick(f'{seed}{i}', (12.2, 15.2, 9.8, 12.2, 14.6, 18.3)))
        i += 1
    if b-cuts[-1] > 15.5:
        cuts.append((cuts[-1]+b)/2)
    return [*pairwise([*cuts, b])]


def compile_west(period, west, land_box, water, road_bands, fronts, elsewhere=None):
    _, crossings = _streets(period, west)
    blocks = _blocks(crossings)
    corners = {**_corners(blocks, fronts), **(elsewhere or {})}
    places = city_places(SCENE, corners, land_box, road_bands)
    placed = {p['id']: p for p in places}
    solid = [(p['id'], unary_union([Polygon([at(p, q) for q in part['ring']]).buffer(0) for part in p['parts']]).convex_hull)
             for p in places]
    # The measured lots that stay open beside the buildings.
    for key, ring in (('montauk_block_1893', ((0, 0), (34.45, 0), (34.45, 27), (0, 27))),
                      ('whitechapel_club_1893', ((-5.45, -18.23), (0, -18.23), (0, 0), (-5.45, 0))),
                      ('rookery_1893', ((0, 0), (50.9+ALLEY, 0), (50.9+ALLEY, -53.9), (0, -53.9)))):
        solid.append((key, Polygon([at(placed[key], q) for q in ring])))
    standing = [(r['id'], Polygon(r['pts'])) for r in fronts]
    out, done, taken = [], [], {key: [] for key in blocks}

    def record(key, label, pts, faces, stories, height, style, profile, note, pages, named, extra=()):
        poly = Polygon(pts)
        if not poly.is_valid or poly.area < 10 or not land_box.covers(poly) or water.intersects(poly):
            raise ValueError(f'{key}: unsafe frontage')
        if road_bands.distance(poly) < 2.5:
            raise ValueError(f'{key}: in the carriageway')
        for other, shape in [*solid, *standing, *done]:
            if shape.intersection(poly).area > (4 if other == 'rookery_1893' else .6):
                raise ValueError(f'{key} overlaps {other} by {shape.intersection(poly).area:.1f} m2')
        done.append((key, poly))
        out.append(dict(id='downtown_1893_west_'+key, label=label, note=note,
                        confidence='reconstructed' if named else 'conjectural', source_ids=[*SOURCES, *extra],
                        guide_pages=pages, e=round(poly.centroid.x, 3), n=round(poly.centroid.y, 3), pts=pts, faces=faces,
                        stories=stories, height_m=round(height, 3), style=style, **({'profile': profile} if profile else {})))

    signs = {}
    with (HERE / 'west_frontages.csv').open(encoding='utf-8') as stream:
        rows = list(csv.DictReader(stream))
    if len({r['key'] for r in rows}) != len(rows):
        raise ValueError('Repeated key in west_frontages.csv')
    for row in rows:
        stories = int(row['stories'])
        height = float(row['height_ft'])*FT if row['height_ft'] else 4.5+3.65*(stories-1)
        note = row['reading']+' The footprint and detailing are approximate.'
        extra = ()
        if row['corner'] == 'origin':
            # Laid off from a measured neighbour, in that building's own frame.
            place = placed[{'montauk': 'montauk_block_1893', 'whitechapel': 'whitechapel_club_1893'}[row['block']]]
            u, v, w, d = (float(row[k])*FT for k in ('dx_ft', 'dy_ft', 'ew_ft', 'ns_ft'))
            pts = [at(place, p) for p in ((u+SEAM, v), (u+w-SEAM, v), (u+w-SEAM, v+d), (u+SEAM, v+d))]
            faces = [0, 3] if row['key'] == 'montauk_row_3' else [0] if row['block'] == 'montauk' else []
            extra = PLACE_SOURCES[row['block']]
            block = blocks['A4' if row['block'] == 'montauk' else 'C3']
        else:
            block = blocks[row['block']]
            (x0, y0, x1, y1), faces = _named(row, block)
            pts = block.ring(x0+SEAM, y0+SEAM, x1-SEAM, y1-SEAM)
        record(row['key'], row['label'], pts, faces, stories, height, row['style'], row['profile'], note, row['pages'], True, extra)
        if row['sign']:
            signs[out[-1]['id']] = row['sign']

    alleys = []
    for key, block in blocks.items():
        if key in ('B2', 'A6', 'B6s', 'S7', 'V8', 'D6n'):
            continue
        # Everything already standing, as lot rectangles.
        hull = Polygon(block.ring(-3, -3, block.width+3, block.depth+3))
        rects = []
        for _, shape in [*solid, *standing, *done]:
            part = shape.intersection(hull)
            if part.area > 1:
                xy = [block.lot(*p) for p in part.convex_hull.exterior.coords]
                rects.append((min(p[0] for p in xy), min(p[1] for p in xy), max(p[0] for p in xy), max(p[1] for p in xy)))
        row = int(key[1])
        through = key[1:] in '012345'
        middle = block.depth/2
        if row == 3:
            middle = block.depth-54.65-ALLEY/2     # Calhoun Place, from the club's own survey
        if through:
            alleys.append([*block.point(-block.left+CURB[block.streets[3]], middle),
                           *block.point(block.width+_half(block.streets[1])-CURB[block.streets[1]], middle),
                           f'west_alley_{key.lower()}', ALLEYS[row]])
        north, east, south, west_street = block.streets
        cut = [(middle-ALLEY/2, middle+ALLEY/2)] if through else []

        def reach(x0, y0, x1, y1, side):
            """How far back a lot runs before something standing."""
            r = {'N': y1-y0, 'S': y1-y0, 'W': x1-x0, 'E': x1-x0}[side]
            for a, b, c, d in rects:
                if min(x1, c)-max(x0, a) < .05 or min(y1, d)-max(y0, b) < .05:
                    continue
                r = min(r, {'N': b-y0, 'S': y1-d, 'W': a-x0, 'E': x1-c}[side])
            return r

        def fill(side, street, length, span):
            along = side in 'NS'
            edge = {'N': (0, 3), 'S': (block.depth-3, block.depth), 'W': (0, 3), 'E': (block.width-3, block.width)}[side]
            busy = [(a, c) if along else (b, d) for a, b, c, d in rects
                    if (min(d, edge[1])-max(b, edge[0]) if along else min(c, edge[1])-max(a, edge[0])) > .05]
            for i, (a, b) in enumerate(_free(length, busy + ([] if along else cut))):
                for j, (lo, hi) in enumerate(_divide(a, b, f'{key}{side}{i}')):
                    deep = span
                    if along and (lo < DEEP or hi > block.width-DEEP):
                        deep = min(span, DEEP)
                    rect = {'N': (lo, 0, hi, deep), 'S': (lo, block.depth-deep, hi, block.depth),
                            'W': (0, lo, deep, hi), 'E': (block.width-deep, lo, block.width, hi)}[side]
                    deep = min(deep, reach(*rect, side))
                    if deep < 7:
                        continue
                    x0, y0, x1, y1 = {'N': (lo, 0, hi, deep), 'S': (lo, block.depth-deep, hi, block.depth),
                                      'W': (0, lo, deep, hi), 'E': (block.width-deep, lo, block.width, hi)}[side]
                    seed = f'{key}{side}{i}{j}'
                    stories = _pick(seed+'f', FLOORS.get(street, FLOORS['other']))
                    style = _pick(seed+'s', ('brick', 'stone', 'brick', 'stone', 'mansard', 'brick'))
                    profile = PROFILE.get(street, 'office') if _pick(seed+'p', (1, 1, 0)) else ''
                    if stories < 4:
                        style, profile = 'brick', 'shop'
                    faces = [n for n, on in enumerate([y1 > block.depth-.02, x1 > block.width-.02, y0 < .02, x0 < .02]) if on]
                    ends = (west_street, east) if along else (north, south)
                    record(f'fill_{key.lower()}_{side.lower()}_{i}_{j}',
                           f'{street_name(street)} business block', block.ring(x0+SEAM, y0+SEAM, x1-SEAM, y1-SEAM), faces,
                           stories, stories*3.73+1, style, profile,
                           f'Between {street_name(ends[0])} and {street_name(ends[1])}. No picture or address fixes this front. '
                           'Its lot, height and face follow the kind of building the 1893 views show in these streets.', '', False)
                    rects.append((x0, y0, x1, y1))
        half = middle-ALLEY/2 if through else block.depth/2
        other = block.depth-middle-ALLEY/2 if through else block.depth/2
        fill('N', north, block.width, half)
        fill('S', south, block.width, other)
        fill('W', west_street, block.depth, DEEP)
        if east != 'Dearborn':
            fill('E', east, block.depth, DEEP)
    walks = []
    for key, block in blocks.items():
        if key == 'V8':
            continue
        n, e, s, w = (_half(name)-CURB[name] for name in block.streets)
        if block.streets[1] == 'Dearborn':
            e = 0      # the east side belongs to the first district
        walks.append({'id': key, 'curb': block.ring(-w, -n, block.width+e, block.depth+s),
                      'lot': block.ring(0, 0, block.width, block.depth)})
    return {'fronts': out, 'signs': signs, 'places': places, 'alleys': alleys, 'walks': walks,
            'sources': list(dict.fromkeys(s for r in [*out, *places] for s in r['source_ids'])), 'blocks': blocks}


def west_batches(west):
    """Carriageway rows for the scene's street batches."""
    streets, lanes = [], []
    for feature in west['features']:
        raw = feature['properties']['street']
        for a, b in pairwise(feature['geometry']['coordinates']):
            (lanes if raw in LANES else streets).append([*a, *b, feature['id'], street_name(raw)])
    common = {'width_confidence': 'reconstructed', 'map_street': True}
    return [
        {'id': 'downtown_west_streets', 'width_m': 10.5, 'color': '#8e8574', 'lift_m': .050,
         'width_note': 'Reconstructed carriageway bands west of Dearborn.', **common, 'rows': streets},
        {'id': 'downtown_west_lanes', 'width_m': 6.8, 'color': '#857d6e', 'lift_m': .046,
         'width_note': 'Quincy Street and the narrow streets beside the Board of Trade.', **common, 'rows': lanes},
    ]


def alley_batch(rows):
    return {'id': 'downtown_west_alleys', 'width_m': ALLEY, 'color': '#7d766a', 'lift_m': .044, 'width_confidence': 'reconstructed',
            'map_street': True, 'width_note': 'Eighteen foot alleys through the middle of each block.', 'rows': rows}


if __name__ == '__main__':
    print(json.dumps(west_batches(json.loads((HERE / 'street_centerlines_west.geojson').read_text()))[1], indent=1))
