#!/usr/bin/env python3
"""Compile the three outlying 1893 districts for the shared fair renderer.

Englewood round 63rd and Wallace, Ashland Boulevard at Jackson, and the Union Stock Yards. Inputs: the
place records and the two insurance-map plans in data/city_places_1893, and each district's terrain
specification, whose `registration` turns a plan's own metres (u east, v north) into scene metres.

`city_places` lists the buildings drawn one module each (js/city-places-1893.js). `district` holds the
rest, in the plan's frame: the ordinary buildings, walks, grass, curbs, tracks, poles, lamps, trees and
the projected streets past the surveyed blocks (js/city-fabric-1893.js draws them).

    python3 tools/build_district_contexts_1893.py [--check]
"""
import argparse
import json
from math import ceil, cos, hypot, radians, sin
from pathlib import Path

from shapely import affinity
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import unary_union

from city_places_1893 import at, city_places, records
from district_traffic_1893 import ashland_traffic, englewood_traffic, north_side_traffic, yards_traffic

ROOT = Path(__file__).resolve().parents[1]
DATE = '1893-07-01'
LIBERTY = 'L-1893-districts-fabric-4935'
FIELDS = ['e0', 'n0', 'e1', 'n1', 'route_id', 'name']
STREET = {'map_street': True, 'width_confidence': 'reconstructed'}


def read(path):
    return json.loads((ROOT / path).read_text(encoding='utf-8'))


def r2(value):
    return round(float(value), 2)


def hash01(*keys):
    value = 2166136261
    for c in ':'.join(str(k) for k in keys):
        value = ((value ^ ord(c)) * 16777619) & 0xffffffff
    value ^= value >> 15
    value = (value * 0x2c1b3c6d) & 0xffffffff
    return ((value ^ (value >> 12)) & 0xffffff) / 0x1000000


def polygons(shape, smallest=.4):
    """The simple rings of a shape, holes cut open, largest first."""
    out = []
    for p in getattr(shape, 'geoms', [shape]):
        if p.geom_type != 'Polygon' or p.area < smallest:
            continue
        if p.interiors:
            hole = Polygon(p.interiors[0]).centroid
            u0, v0, u1, v1 = p.bounds
            out += polygons(MultiPolygon([q for side in (box(u0, v0, hole.x, v1), box(hole.x, v0, u1, v1))
                                          for q in getattr(p.intersection(side), 'geoms', [p.intersection(side)])
                                          if q.geom_type == 'Polygon']), smallest)
        else:
            ring = [[r2(x), r2(y)] for x, y in p.exterior.coords[:-1]]
            out.append(ring if p.exterior.is_ccw else ring[::-1])
    return out


class Street:
    """A straight street on the plan: centreline, full width, carriageway and the walks beside the lots."""

    def __init__(self, key, name, a, b, width, carriage, walk, color='#85796a', lift=.05, walk_kind='plank', trees=0):
        self.key, self.name, self.a, self.b = key, name, a, b
        self.width, self.carriage, self.walk, self.color, self.lift = width, carriage, walk, color, lift
        self.walk_kind, self.trees = walk_kind, trees

    def strip(self, lo, hi, side=0):
        """The band between two distances from the centreline; side 0 takes both, 1 the left, -1 the right."""
        line = LineString([self.a, self.b])
        outer, inner = line.buffer(hi, cap_style=2), line.buffer(lo, cap_style=2) if lo else None
        band = outer.difference(inner) if inner is not None else outer
        if side:
            l = hypot(self.b[0]-self.a[0], self.b[1]-self.a[1])
            n = [-(self.b[1]-self.a[1])/l*side, (self.b[0]-self.a[0])/l*side]
            far = 2*hi
            half = Polygon([self.a, self.b, (self.b[0]+n[0]*far, self.b[1]+n[1]*far), (self.a[0]+n[0]*far, self.a[1]+n[1]*far)])
            band = band.intersection(half)
        return band

    def road(self):
        return self.strip(0, self.carriage/2)

    def row(self):
        return self.strip(0, self.width/2)


def ground_plan(streets, box_uv, tracks=None):
    """Walks, grass strips and curb lines left when the carriageways and the railroad are taken out."""
    roads = unary_union([s.road() for s in streets] + ([tracks] if tracks is not None else []))
    walks, taken = [], roads
    for s in streets:
        for side in (1, -1):
            piece = s.strip(s.width/2-s.walk, s.width/2, side).intersection(box_uv).difference(taken)
            walks += [{'ring': ring, 'kind': s.walk_kind} for ring in polygons(piece)]
            taken = taken.union(piece)
    rows = unary_union([s.row() for s in streets]).intersection(box_uv)
    grass = [ring for ring in polygons(rows.difference(taken.buffer(.01)), 1)]
    edge = roads.boundary.intersection(rows.buffer(-.02)).intersection(box_uv.buffer(-.1))
    curbs = []
    for line in getattr(edge, 'geoms', [edge]):
        pts = list(line.simplify(.02).coords)
        curbs += [[r2(a[0]), r2(a[1]), r2(b[0]), r2(b[1])] for a, b in zip(pts, pts[1:]) if hypot(a[0]-b[0], a[1]-b[1]) > .3]
    return walks, grass, curbs, roads


def fronts(building, others):
    """One letter for each wall: f the front, w a side with windows, b a plain side, p against a neighbour."""
    ring = building['ring']
    shape = Polygon(ring)
    if not shape.exterior.is_ccw:
        ring = ring[::-1]
    ways = {'n': (0, 1), 's': (0, -1), 'e': (1, 0), 'w': (-1, 0)}
    way = ways.get(building.get('front'), (0, -1))
    reach = max(p[0]*way[0]+p[1]*way[1] for p in ring)
    corner = ways.get(building.get('corner'))
    code = ''
    for i, a in enumerate(ring):
        b = ring[(i+1) % len(ring)]
        l = hypot(b[0]-a[0], b[1]-a[1]) or 1
        normal = ((b[1]-a[1])/l, -(b[0]-a[0])/l)
        mid = ((a[0]+b[0])/2, (a[1]+b[1])/2)
        out = Point(mid[0]+normal[0]*.7, mid[1]+normal[1]*.7)
        facing = normal[0]*way[0]+normal[1]*way[1]
        if any(o.covers(out) for o in others):
            code += 'p'
        elif facing > .6 and mid[0]*way[0]+mid[1]*way[1] > reach-3.2 or corner and normal[0]*corner[0]+normal[1]*corner[1] > .6:
            code += 'f'
        elif l > 2.2 and facing < .4:
            clear = Point(mid[0]+normal[0]*2.2, mid[1]+normal[1]*2.2)
            code += 'b' if any(o.covers(clear) for o in others) else 'w'
        else:
            code += 'w' if facing > .2 and l > 1 else 'b'
    return ring, code


def main_body(shape):
    """The largest level rectangle found inside a plan: the body a pitched roof covers."""
    xs, ys = sorted({round(x, 1) for x, _ in shape.exterior.coords}), sorted({round(y, 1) for _, y in shape.exterior.coords})
    grown, best = shape.buffer(.25), None
    for i, x0 in enumerate(xs):
        for x1 in xs[i+1:]:
            if x1-x0 < 2:
                continue
            for j, y0 in enumerate(ys):
                for y1 in ys[j+1:]:
                    area = (x1-x0)*(y1-y0)
                    if y1-y0 >= 2 and (best is None or area > best[0]) and grown.covers(box(x0, y0, x1, y1)):
                        best = (area, [x0, y0, x1, y1])
    return best[1] if best else None


ROOFED = {'dwelling', 'stable', 'shed', 'shop', 'laundry', 'hut', 'station', 'office', 'church', 'mill'}


def plan_buildings(plan, modelled, roads, box_uv):
    """Every building of an insurance plan that no modelled place replaces."""
    shapes = [Polygon(b['ring']).buffer(0) for b in plan['buildings']]
    kept, dropped = [], 0
    for building, shape in zip(plan['buildings'], shapes):
        if shape.intersection(modelled).area > .25*shape.area or not box_uv.covers(shape) or roads.intersection(shape).area > 1.5:
            dropped += 1
            continue
        kept.append((building, shape))
    out = []
    solid = [(b, s) for b, s in kept if b['use'] != 'porch']
    for building, shape in kept:
        near = [s for b, s in solid if s is not shape and s.distance(shape) < 2.5]
        if modelled.distance(shape) < 2.5:
            near.append(modelled)
        ring, code = fronts(building, near)
        row = {'ring': [[r2(x), r2(y)] for x, y in ring], 'walls': code, 'storeys': building['storeys'],
               'material': building.get('front_material') and f"{building['material']}+{building['front_material']}" or building['material'],
               'use': building['use'], 'front': building.get('front')}
        for key in ('no', 'name'):
            if building.get(key):
                row[key] = building[key]
        pitched = building['use'] in ROOFED and (building['material'] == 'frame' or building['use'] == 'church') and building['storeys'] <= 2.5
        if pitched or building['storeys'] % 1:
            body = main_body(shape)
            if body:
                row['roof'] = [r2(x) for x in body]
        out.append(row)
    return out, dropped


def projected(cross, along, box_uv, reach, seed, spare=()):
    """Streets and houses past the surveyed blocks: the grid of the district carried on, for the distance."""
    far = box(-reach, -reach, reach, reach)
    rows, houses = [], []
    taken = unary_union([box_uv, *spare])
    for u in along:
        rows.append([r2(u), -reach, r2(u), reach, 9])
    for v in cross:
        rows.append([-reach, r2(v), reach, r2(v), 9])
    bands = unary_union([LineString([(a, b), (c, d)]).buffer(10.2, cap_style=2) for a, b, c, d, _ in rows])
    for u in along:
        for side in (-1, 1):
            v = -reach
            k = 0
            while v < reach:
                pick = hash01(seed, u, side, k)
                w = 6 + 1.6*hash01(seed, 'w', u, side, k)
                d = 11 + 7*hash01(seed, 'd', u, side, k)
                back = 13.5 + 2.5*hash01(seed, 'b', u, side, k)
                u0 = u + side*back
                shape = box(min(u0, u0+side*d), v+1, max(u0, u0+side*d), v+1+w)
                if pick > .1 and far.covers(shape) and not shape.intersects(taken) and not shape.intersects(bands):
                    storeys = 1 if pick < .25 else 3 if pick > .9 else 2
                    houses.append([*(r2(x) for x in shape.bounds), storeys, 'e' if side < 0 else 'w', 1 if pick > .8 else 0])
                v += 7.62 + (1.5 if pick < .2 else 0)
                k += 1
    return rows, houses


def beyond(rows, area):
    """The far streets with the plan's own ground cut out of them."""
    out = []
    for u0, v0, u1, v1, w in rows:
        rest = LineString([(u0, v0), (u1, v1)]).difference(box(*area))
        out += [[r2(x) for p in part.coords for x in p]+[w] for part in getattr(rest, 'geoms', [rest]) if part.length > 1]
    return out


def street_trees(streets, blocked, box_uv, seed):
    out = []
    for s in streets:
        if not s.trees:
            continue
        l = hypot(s.b[0]-s.a[0], s.b[1]-s.a[1])
        d = ((s.b[0]-s.a[0])/l, (s.b[1]-s.a[1])/l)
        off = (s.carriage/2 + s.width/2-s.walk)/2
        for side in (1, -1):
            t, k = 5.0, 0
            while t < l:
                u, v = s.a[0]+d[0]*t-d[1]*off*side, s.a[1]+d[1]*t+d[0]*off*side
                h = s.trees*(.8+.4*hash01(seed, s.key, side, k))
                if hash01(seed, 'gap', s.key, side, k) > .14 and box_uv.covers(Point(u, v)) and not blocked.intersects(Point(u, v).buffer(1.3)):
                    out.append([r2(u), r2(v), round(h, 1)])
                t += 9.5+3*hash01(seed, 'step', s.key, side, k)
                k += 1
    return out


def pole_run(a, b, step, height, name):
    l = hypot(b[0]-a[0], b[1]-a[1])
    n = max(1, round(l/step))
    return {'name': name, 'h': height, 'pts': [[r2(a[0]+(b[0]-a[0])*i/n), r2(a[1]+(b[1]-a[1])*i/n)] for i in range(n+1)]}


def scene_context(scene, title, streets, district, spec, places, sources, note, extra_batches=()):
    registration = spec['registration']
    frame = {'e': registration['local_e'], 'n': registration['local_n'], 'deg': registration['deg']}
    batches = []
    for s in [*streets, *extra_batches]:
        p, q = at(frame, s.a), at(frame, s.b)
        batches.append({'id': s.key, 'width_m': s.carriage, 'color': s.color, 'lift_m': s.lift, **STREET,
                        'width_note': 'The street line is the plan\'s; the width of the carriageway inside it is reconstructed.',
                        'rows': [[r2(p[0]), r2(p[1]), r2(q[0]), r2(q[1]), s.key, s.name]]})
    grid = spec['grid']
    bounds = [grid['e_min_m'], grid['n_min_m'], grid['e_max_m'], grid['n_max_m']]
    falls = spec.get('falls', [])
    return {
        'id': scene, 'kind': 'fair_neighborhood', 'date': DATE, 'terrain_epoch': spec['epoch'],
        'source_ids': sorted({*sources, *(i for p in places for i in p['source_ids'])}),
        'liberty': LIBERTY, 'alignment_confidence': 'inferred', 'note': note, 'fields': FIELDS,
        'batches': batches, 'buildings': [], 'city_places': places,
        'district': {'id': f'{scene}_fabric', 'label': title, 'confidence': 'reconstructed', **frame,
                     'grade_m': spec['reconstruction']['grade_m'], 'falls': falls, 'grid': bounds,
                     **district, 'far_streets': beyond(district['far_streets'], district['traffic']['area'])},
        'area': {'terrain_bounds_local_en_m': bounds},
        'counts': {'places': len(places), 'plan_buildings': len(district.get('buildings', [])),
                   'projected_houses': len(district.get('far_houses', [])), 'streets': len(batches)},
    }


def place_all(scene, spec, offsets=None):
    registration = spec['registration']
    frame = {'e': registration['local_e'], 'n': registration['local_n'], 'deg': registration['deg']}
    corners = {}
    for key in records(scene):
        e, n = at(frame, (offsets or {}).get(key, (0, 0)))
        corners[key] = (e, n, registration['deg'])
    grid = spec['grid']
    return city_places(scene, corners, None if scene == '1893_stock_yards' else box(
        grid['e_min_m'], grid['n_min_m'], grid['e_max_m'], grid['n_max_m']))


def footprint(scene, offsets=None):
    """What the modelled places cover, in the district's frame."""
    parts = []
    for key, record in records(scene).items():
        du, dv = (offsets or {}).get(key, (0, 0))
        parts += [affinity.translate(Polygon(p['ring']), du, dv) for p in record.get('parts', [])]
    return unary_union([p.buffer(0) for p in parts])


def englewood():
    scene = '1893_englewood'
    spec = read('data/terrain/epochs/e1893_englewood/terrain_spec.json')
    plan = read('data/city_places_1893/englewood_plan.json')
    offsets = {'holton_drugstore_1893': (-1.7, 20.12)}
    area = box(-258, -209, 354, 196)
    quiet = dict(carriage=8.6, walk=1.8, walk_kind='plank', trees=9.5)
    streets = [
        Street('w63rd', 'West 63rd Street', (-258, 10.06), (354, 10.06), 20.12, 10.9, 4.6, '#7d7466', .05, 'stone'),
        Street('lowe', 'Lowe Avenue', (-71.5, -209), (-71.5, 4.7), 18.3, **quiet),
        Street('parnell', 'Parnell Avenue', (108.4, -209), (108.4, 4.7), 20.12, **quiet),
        Street('butler', 'Butler Street', (210, -209), (210, 196), 20.12, **quiet),
        Street('eggleston', 'Eggleston Avenue', (311.6, -209), (311.6, 4.7), 20.12, **quiet),
        Street('w62nd_place_west', 'West 62nd Place', (-258, 112), (-1.7, 112), 20.12, **quiet),
        Street('w62nd_place_east', 'West 62nd Place', (21.5, 112), (205.8, 112), 20.12, **quiet),
        Street('w63rd_place', 'West 63rd Place', (-258, -92.4), (-75.7, -92.4), 20.12, **quiet),
        Street('w64th', 'West 64th Street', (-258, -195.3), (354, -195.3), 18.3, **quiet),
    ]
    # the railroad's strip in Wallace Street; the walk beside the Holmes building keeps to its west
    tracks = box(4.5, -209, 20.1, 0).union(box(4.5, 20.12, 20.6, 196))
    wallace = [Street('wallace_south', 'Wallace Street', (12.3, -209), (12.3, 4.6), 20.12, 15.6, 0, '#77706a', .03),
               Street('wallace_north', 'Wallace Street', (12.5, 15.5), (12.5, 196), 23.16, 16.2, 0, '#77706a', .03)]
    walks, grass, curbs, roads = ground_plan(streets, area, tracks)
    west_walk = box(0, -185, 3.1, 0).union(box(-1.7, 20.12, 2.2, 101.9)).union(box(-1.7, 122.1, 2.2, 196))
    clear = unary_union([Polygon(w['ring']) for w in walks]).union(roads)
    walks += [{'ring': ring, 'kind': 'plank'} for ring in polygons(west_walk.difference(clear))]
    modelled = footprint(scene, offsets)
    buildings, dropped = plan_buildings(plan, modelled, roads, area)
    built = unary_union([Polygon(b['ring']).buffer(0) for b in buildings]).union(modelled)
    poles = [pole_run((3.8, 7.9), (3.8, -207), 36, 11, 'railroad telegraph, west side'),
             pole_run((2.6, 24), (2.6, 194), 34, 11, 'railroad telegraph, west side, north'),
             pole_run((20.9, 30), (20.9, 194), 41, 9.5, 'railroad telegraph, east side'),
             pole_run((-2.6, 4.9), (-250, 4.9), 38, 9, 'telephone poles on 63rd Street'),
             pole_run((24, 4.9), (350, 4.9), 38, 9, 'telephone poles on 63rd Street, east')]
    poles[0]['pts'][1] = [2.5, -29]
    for run in poles[3:5]:  # none in the mouth of a side street, where the wagons turn
        for p in run['pts']:
            while roads.distance(Point(p[0], 2)) < 1:
                p[0] = r2(p[0]+.5)
    poles.append({'name': 'the pole in the crossing', 'h': 9, 'pts': [[-.4, 10.0]]})
    solid_poles = unary_union([Point(p).buffer(1) for run in poles for p in run['pts']])
    lumber = []
    yard = Polygon(plan['yards'][0]['ring']).buffer(-3).difference(built.buffer(2.5))
    for i in range(16):
        for j in range(4):
            stack = box(-150+i*9.2, 67+j*8.6, -150+i*9.2+5.2, 67+j*8.6+4.9)
            if yard.covers(stack) and hash01('lumber', i, j) > .2:
                lumber.append([*(r2(x) for x in stack.bounds), round(2.2+2.2*hash01('pile', i, j), 1)])
    alleys = [s for s in plan['streets'] if s['name'].startswith('alley')]
    fences = back_fences(alleys, built, roads)
    traffic = englewood_traffic()
    rows, houses = projected([-397, -296, 313, 414, 515, 616, -498, -599], [-680, -578, -477, -375, -274, -172, -71.5, 108.4, 210, 311.6, 413, 514, 616, 717],
                             box(-262, -213, 358, 200), 700, 'englewood', [box(-3, -700, 24, 700), box(-700, -1, 700, 21), box(-700, -205, -258, -185)])
    # 63rd Street and its cars run on both ways, and 64th Street to the next corner west
    rows += [[-1500, 10.06, -258, 10.06, 10.9], [354, 10.06, 1500, 10.06, 10.9], [-700, -195.3, -258, -195.3, 9]]
    district = {
        'note': 'The houses, flats, shops and sheds of this part of Englewood stand where the insurance map of 1895 draws them, with its storeys and walls. Their fronts, roofs, colours and windows are reconstructions. What stood two years earlier is not proved lot by lot.',
        'source_ids': plan['source_ids'], 'liberty': LIBERTY, 'buildings': buildings, 'walks': walks, 'grass': grass, 'curbs': curbs,
        'rails': [{'pts': [[r2(u), r2(v)] for u, v in line], 'main': i < 4} for i, line in enumerate(extend(plan['rails'], -209, 196))],
        'ballast': polygons(tracks) + [[[24, -156.5], [54.5, -156.5], [54.5, -56], [24, -56]]],
        'earth': bare(alleys, roads) + polygons(Polygon(plan['yards'][0]['ring']).union(box(-41, 121, 2, 156)).difference(roads.union(tracks))),
        'planking': [[4.9, 4.6, 20.4, 15.5]], 'road_y': -.3,
        'platforms': [{'ring': p['ring'], 'y': .28} for p in plan['platforms']],
        'poles': poles, 'lumber': lumber, 'fences': fences,
        'trees': street_trees(streets, unary_union([built.buffer(1.5), roads, tracks, solid_poles]), area, 'englewood'),
        'traffic': traffic, 'far_streets': rows, 'far_houses': houses, 'rail_far': [[u, a, b] for u in (6.2, 10.3, 14.8, 18.8) for a, b in ((-1500, -209), (196, 1500))],
        'walkers': [{'pts': [[-250, 2.6], [-90, 2.6]], 'n': 7}, {'pts': [[-60, 2.6], [1.5, 2.6]], 'n': 7}, {'pts': [[24, 2.6], [96, 2.6]], 'n': 7},
                    {'pts': [[120, 2.6], [198, 2.6]], 'n': 4}, {'pts': [[-250, 17.4], [-3, 17.4]], 'n': 11}, {'pts': [[24, 17.4], [197, 17.4]], 'n': 8},
                    {'pts': [[1.5, -5], [1.5, -180]], 'n': 4}, {'pts': [[17.2, -5], [17, -150]], 'n': 5}, {'pts': [[24, -60], [24.5, -4]], 'n': 4},
                    {'pts': [[-61.9, -180], [-61.9, -6]], 'n': 3}, {'pts': [[99.2, -180], [99.2, -6]], 'n': 3}],
    }
    sources = ['sanborn_1895_englewood_volume15', 'census_tiger_1893_districts_2027', 'usgs_3dep_1m_dem', *traffic['source_ids']]
    note = ('63rd and Wallace streets and the blocks about them, from the insurance map of 1895 set on streets that still run. '
            f'{dropped} plan outlines give way to the buildings modelled one by one.')
    return scene_context(scene, 'Englewood round 63rd and Wallace', streets, district, spec, place_all(scene, spec, offsets), sources, note, wallace)


def extend(lines, low, high):
    """Main tracks run off both edges of the map; carry their ends to the edge of the district."""
    out = []
    for line in lines:
        pts = [list(p) for p in line]
        for p in pts:
            if p[1] <= -180:
                p[1] = low
            if p[1] >= 175:
                p[1] = high
        out.append(pts)
    return out


def bare(alleys, roads):
    """The unpaved alleys."""
    lines = unary_union([LineString([a['a'], a['b']]).buffer(a['width_ft']*.3048/2, cap_style='flat') for a in alleys])
    return polygons(lines.difference(roads.buffer(3)))


def back_fences(alleys, built, roads):
    """Board fences along both sides of the alleys, open where a building or a street stands."""
    out = []
    for alley in alleys:
        line = LineString([alley['a'], alley['b']])
        half = alley['width_ft']*.3048/2
        for side in (1, -1):
            run = line.parallel_offset(half+.15, 'left' if side > 0 else 'right')
            run = run.difference(built.buffer(.3)).difference(roads.buffer(5.8))
            for piece in getattr(run, 'geoms', [run]):
                if piece.geom_type == 'LineString' and piece.length > 2.5:
                    (a, b), k = (piece.coords[0], piece.coords[-1]), 0
                    l = piece.length
                    n = max(1, ceil(l/15.24))
                    for i in range(n):
                        if hash01('fence', alley['name'], side, i) < .18:
                            continue
                        s, t = i/n, (i+.93)/n
                        out.append([r2(a[0]+(b[0]-a[0])*s), r2(a[1]+(b[1]-a[1])*s), r2(a[0]+(b[0]-a[0])*t), r2(a[1]+(b[1]-a[1])*t)])
    return out


ASHLAND_LOTS = {'epiphany_church_1893': (32.3, 140.2)}  # the foot of its tower, a little into Adams Street's walk as the engraving has it


def ashland():
    scene = '1893_ashland'
    spec = read('data/terrain/epochs/e1893_ashland/terrain_spec.json')
    plan = read('data/city_places_1893/ashland_plan.json')
    area = box(-162, -152, 162, 166)
    quiet = dict(carriage=8.6, walk=1.8, walk_kind='stone', trees=11)
    streets = [
        Street('ashland', 'Ashland Boulevard', (15.24, -152), (15.24, 166), 30.48, 14.5, 1.8, '#8c877d', .06, 'stone', 14),
        Street('jackson', 'Jackson Boulevard', (-162, 10.06), (162, 10.06), 20.12, 10.6, 1.8, '#8c877d', .05, 'stone', 12),
        Street('marshfield', 'Marshfield Avenue', (-91.4, -152), (-91.4, 4.9), 20.12, color='#7a7166', **quiet),
        Street('adams', 'West Adams Street', (-162, 149.6), (162, 149.6), 20.12, color='#7a7166', **quiet),
        Street('van_buren', 'West Van Buren Street', (-162, -131), (162, -131), 20.12, color='#7a7166', **quiet),
    ]
    walks, grass, curbs, roads = ground_plan(streets, area)
    modelled = footprint(scene, ASHLAND_LOTS)
    buildings, dropped = plan_buildings(plan, modelled, roads, area)
    built = unary_union([Polygon(b['ring']).buffer(0) for b in buildings]).union(modelled)
    record = records(scene)['harrison_house_1893']
    yard = Polygon(record['ground'][0]['ring'])
    lamps = []
    for v in range(-146, 166, 30):
        for u, shift in ((6.9, 0), (23.6, 15)):
            spot = (u, v-.5+shift if u > 10 else v-.5)
            if not roads.buffer(.5).contains(Point(spot)) and area.contains(Point(spot)):
                lamps.append([r2(spot[0]), r2(spot[1])])
    for u in range(-150, 160, 34):
        for v in (4.1, 16.0):
            if not roads.buffer(.5).contains(Point(u, v)) and abs(u-15) > 12:
                lamps.append([r2(u), v])
    lamp_room = unary_union([Point(p).buffer(1.2) for p in lamps])
    trees = [[t['u'], t['v'], t['height']] for t in record['trees']] + [[s['u'], s['v'], s['height']] for s in record['shrubs'] if s['height'] >= 3.4]
    own = box(-60, -46, 8, 0)
    trees += street_trees(streets, unary_union([built.buffer(1.5), roads, lamp_room, own]), area, 'ashland')
    alleys = [s for s in plan['streets'] if s['name'].startswith('Alley')]
    rows, houses = projected([-232, -333, -434, 251, 352, 453], [-594, -493, -392, -291, -190, -91.4, 15.24, 121, 222, 323, 424, 525],
                             box(-170, -160, 170, 172), 600, 'ashland', [box(-600, 0, -162, 20.1), box(162, 0, 600, 20.1), box(-600, 139.5, -162, 159.7), box(162, 139.5, 600, 159.7)])
    rows += [[u0, v, u1, v, w] for v, w in ((10.06, 10.6), (149.6, 9)) for u0, u1 in ((-600, -162), (162, 600))]
    district = {
        'note': 'The houses, flats and stables of this part of the West Side. No insurance map of the 1890s was found for it. The outlines are those of 1917, kept where the atlas of 1886, a view of 1898 or the form of the house allows 1893. Fronts, roofs and colours are reconstructions.',
        'source_ids': plan['source_ids'], 'liberty': LIBERTY, 'buildings': buildings, 'walks': walks, 'grass': grass, 'curbs': curbs,
        'earth': bare(alleys, roads), 'lamps': lamps, 'fences': back_fences(alleys, built.union(yard), roads), 'trees': trees, 'crosswalks': [[1.8, -23.0, 7.9, -21.4]],
        'sunk': [{'ring': record['ground'][0]['ring'], 'y': record['ground'][0]['y']}],
        'traffic': ashland_traffic(), 'far_streets': rows, 'far_houses': houses, 'road_y': -.15,
        'walkers': [{'pts': [[.9, -118], [.9, -2]], 'n': 6}, {'pts': [[.9, 22], [.9, 136]], 'n': 6}, {'pts': [[29.6, -118], [29.6, -2]], 'n': 6},
                    {'pts': [[29.6, 22], [29.6, 136]], 'n': 6}, {'pts': [[-150, .9], [-2, .9]], 'n': 4}, {'pts': [[32, 19.2], [150, 19.2]], 'n': 4}],
    }
    sources = [*plan['source_ids'], 'census_tiger_1893_districts_2027', 'usgs_3dep_1m_dem']
    note = ('Ashland Boulevard from Van Buren to Adams Street, from later insurance sheets checked against an atlas of 1886 and views of 1898. '
            f'{dropped} plan outlines give way to the Harrison house and the Church of the Epiphany or fall outside the district.')
    return scene_context(scene, 'Ashland Boulevard at Jackson', streets, district, spec, place_all(scene, spec, ASHLAND_LOTS), sorted(set(sources)), note)


def stock_yards():
    scene = '1893_stock_yards'
    spec = read('data/terrain/epochs/e1893_stock_yards/terrain_spec.json')
    places = place_all(scene, spec)
    dirt = dict(walk=0, walk_kind='plank')
    streets = [
        Street('exchange_west', 'Exchange Avenue', (-660, 0), (0, 0), 12, 9.6, color='#7c7262', **dirt),
        Street('exchange_east', 'Exchange Avenue', (0, -2.2), (214, -2.2), 18, 12, color='#7f7564', **dirt),
        Street('halsted', 'Halsted Street', (221, -345), (221, 205), 20.12, 12.4, 3.2, '#7d7466', .06, 'plank'),
        Street('dexter_park', 'Dexter Park Avenue', (103.5, -345), (103.5, -8.2), 14, 8, color='#7f7564', **dirt),
        Street('centre', 'Centre Avenue', (-562, -345), (-562, 205), 20, 11, color='#7c7262', **dirt),
    ]
    area = box(-655, -345, 258, 205)
    modelled = footprint(scene)
    walks, _, curbs, roads = ground_plan([s for s in streets if s.walk], area)
    opening = box(200, -8.6, 240, 4.2)
    across = box(227, -212.3, 232, -203.7)  # where the wagons cross Halsted Street's east walk, by the next street south
    opening = opening.union(across)
    walks = [{'ring': ring, 'kind': w['kind']} for w in walks for ring in polygons(Polygon(w['ring']).difference(opening))]
    curbs = [[r2(x) for p in part.coords for x in p] for c in curbs for line in [LineString([c[:2], c[2:]]).difference(opening)] for part in getattr(line, 'geoms', [line]) if part.length > .3]
    poles = [{'name': 'the poles of the photograph', 'h': 12, 'pts': [[-121.5, 33.9], [-110, -4]]},
             {'name': 'the pole among the pens', 'h': 11, 'pts': [[-143, 31]]},
             pole_run((12, 5.6), (208, 5.6), 39, 11, 'Exchange Avenue, east of the gate'),
             pole_run((230.2, -340), (230.2, 200), 40, 11, 'Halsted Street')]
    shops = []
    v, k = -340.0, 0
    while v < 196:
        w = 7.3+1.2*hash01('shop', k)
        if not any(a < v < b or a < v+w < b for a, b in ((-9, 5), (-219, -197))) and hash01('open', k) > .12:
            storeys = 2 if hash01('st', k) < .62 else 3 if hash01('st', k) > .8 else 1
            d = 14+7*hash01('deep', k)
            brick = hash01('m', k) > .62
            row = {'ring': [[231.2, r2(v)], [r2(231.2+d), r2(v)], [r2(231.2+d), r2(v+w-.15)], [231.2, r2(v+w-.15)]], 'walls': 'bwbf', 'storeys': storeys,
                   'material': 'brick' if brick else 'frame', 'use': 'store', 'front': 'w', 'projected': True}
            shops.append(row)
        v += w
        k += 1
    rows, houses = projected([-7.5, -208, -409, 193, 394], [343, 444, 545, 646], box(-700, -700, 262, 700), 800, 'yards', [box(200, -12, 340, 0)])
    rows.append([221, -800, 221, 800, 12.4])
    traffic = yards_traffic()
    district = {
        'note': 'The far side of Halsted Street faced the yards with saloons, shops and lodgings. No plan of it was read, so this row is a stand-in: its lots, heights and fronts are reconstructions.',
        'source_ids': ['rascher_1891_stock_yards_atlas'], 'liberty': LIBERTY, 'buildings': shops, 'walks': walks, 'grass': [], 'curbs': curbs,
        'earth': [[[-655, -345], [210.9, -345], [210.9, 205], [-655, 205]], *([[227.2, v0], [258.1, v0], [258.1, v1], [227.2, v1]] for v0, v1 in ((-212.5, -203.5), (-12, -3)))],
        'poles': poles, 'trees': young_trees(modelled), 'road_y': 0, 'traffic': traffic,
        'far_streets': rows, 'far_houses': houses,
        'walkers': [{'pts': [[14, 3.4], [205, 3.4]], 'n': 10}, {'pts': [[-100, -3.8], [-14, -3.8]], 'n': 8}, {'pts': [[-540, -3.4], [-250, -3.4]], 'n': 6},
                    {'pts': [[229.4, -150], [229.4, -14]], 'n': 7}, {'pts': [[229.4, 12], [229.4, 150]], 'n': 5}, {'pts': [[98.6, -160], [98.6, -14]], 'n': 4}],
    }
    sources = ['rascher_1891_stock_yards_atlas', 'osm_union_stock_yards_gate_2027', 'census_tiger_1893_districts_2027', 'usgs_3dep_1m_dem']
    note = 'The Union Stock Yards from Halsted Street to Centre Avenue, from the insurance atlas of August 1891, placed by the gate that still stands.'
    return scene_context(scene, 'The Union Stock Yards', streets, district, spec, places, sources, note)


def north_side():
    scene = '1893_north_side'
    spec = read('data/terrain/epochs/e1893_north_side/terrain_spec.json')
    plan = read('data/city_places_1893/north_side_plan.json')
    liberty = 'L-1893-north-side-4958'
    # city lots: trodden earth between the buildings, and no lawns
    west, south, east, north = -225, -115, 141, 180
    area = box(west, south, east, north)
    wide, side = dict(carriage=14.6, walk=4.89, walk_kind='stone'), dict(carriage=13, walk=4.78, walk_kind='stone')
    streets = [
        Street('clark', 'North Clark Street', (-111.25, south), (-111.25, north), 24.38, color='#857c6e', lift=.06, **wide),
        Street('dearborn', 'North Dearborn Avenue', (12.19, south), (12.19, north), 24.38, color='#857c6e', lift=.06, **wide),
        Street('kinzie', 'Kinzie Street', (west, -101.16), (east, -101.16), 24.38, color='#7f7564', **wide),
        Street('michigan', 'Michigan Street', (west, -11.28), (east, -11.28), 22.56, color='#7f7564', **side),
        Street('illinois', 'Illinois Street', (west, 77.69), (east, 77.69), 22.56, color='#7f7564', **side),
        Street('indiana', 'Indiana Street', (west, 166.68), (east, 166.68), 22.56, color='#7f7564', **side),
    ]
    walks, grass, curbs, roads = ground_plan(streets, area)
    modelled = footprint(scene)
    buildings, dropped = plan_buildings(plan, modelled, roads, area)
    built = unary_union([Polygon(b['ring']).buffer(0) for b in buildings]).union(modelled)
    lamps = []
    for u, v0 in ((-119.2, 4), (-103.3, 24), (4.3, 20), (20.1, -6)):
        lamps += [[u, v] for v in range(v0-112, 178, 42)]
    for v, u0 in ((-93.2, -210), (-4.1, -196), (-18.4, -200), (70.5, -206), (84.9, -190), (159.5, -200)):
        lamps += [[u, v] for u in range(u0, 140, 40)]
    lamps = [p for p in lamps if not roads.buffer(.5).contains(Point(p)) and built.distance(Point(p)) > 1]
    rows, houses = projected([-101.16, -11.28, 77.69, 166.68, 256, 345, 434, 523], [-235, -347, -459, -111.25, 12.19, 151, 264, 377, 490], area.buffer(6, join_style=2), 600, 'north', [box(-600, -600, 600, -185)])
    houses = [[*h[:4], min(4, h[4]+1), *h[5:]] for h in houses]
    rows = [r if r[0] != r[2] else [r[0], -170, r[2], r[3], r[4]] for r in rows]
    alleys = plan['streets']
    district = {
        'note': 'The shops, flats, houses and stables round the court. Outlines from maps of 1886 and 1906. Storeys from the map of 1906 between Clark and Dearborn, a guess elsewhere. Fronts, roofs and colours are reconstructions.',
        'source_ids': plan['source_ids'], 'liberty': liberty, 'buildings': buildings, 'walks': walks, 'grass': grass, 'curbs': curbs,
        'earth': [[[a, c], [b, c], [b, d], [a, d]] for a, b in ((west, -123.44), (-99.06, 0), (24.38, 138.1)) for c, d in ((-88.97, -22.56), (0, 66.4), (88.97, 155.4)) if (a, c) != (-99.06, 0)] + [[[-99.06, 0], [-62.6, 0], [-62.6, 66.4], [-99.06, 66.4]]],
        'lamps': lamps, 'fences': back_fences(alleys, built.union(box(-62.5, 0, 0, 66.4)), roads), 'trees': [],
        'traffic': north_side_traffic(), 'far_streets': rows, 'far_houses': houses, 'road_y': -.15,
        'walkers': [{'pts': [[2.4, -90], [2.4, -24]], 'n': 6}, {'pts': [[2.4, 2], [2.4, 64]], 'n': 7}, {'pts': [[21.9, -88], [21.9, -24]], 'n': 6}, {'pts': [[21.9, 2], [21.9, 64]], 'n': 6},
                    {'pts': [[-96, -2.3], [-2, -2.3]], 'n': 10}, {'pts': [[-96, -20.2], [-2, -20.2]], 'n': 8}, {'pts': [[-101.4, 2], [-101.4, 64]], 'n': 8}, {'pts': [[-121, 2], [-121, 64]], 'n': 8},
                    {'pts': [[-121, -86], [-121, -24]], 'n': 7}, {'pts': [[-96, 68.7], [-2, 68.7]], 'n': 5}, {'pts': [[28, -2.3], [136, -2.3]], 'n': 6}, {'pts': [[28, 86.6], [136, 86.6]], 'n': 4}],
    }
    sources = [*plan['source_ids'], 'census_tiger_1893_districts_2027', 'usgs_3dep_1m_dem']
    note = ('The blocks round Dearborn Avenue and Michigan Street, now Hubbard, from an atlas of 1886 and an insurance map of 1906 set on streets that still run. '
            f'{dropped} plan outlines fall outside the district.')
    return {**scene_context(scene, 'The Criminal Court, North Side', streets, district, spec, place_all(scene, spec), sorted(set(sources)), note), 'liberty': liberty}


def young_trees(modelled):
    """The 1893 photograph shows young trees in the forecourt of the Exchange."""
    return [[u, -4.4, round(5+1.5*hash01('exchange', u), 1)] for u in range(-200, -116, 9) if not modelled.intersects(Point(u, -4.4).buffer(.6))]


def outputs():
    return {ROOT / 'data/context' / f"{doc['id']}.json": doc for doc in (englewood(), ashland(), stock_yards(), north_side())}


def text(doc):
    """One line for each row of a list, so a change reads as the thing it moved."""
    def dump(value, depth):
        pad = ' '*depth
        if isinstance(value, dict) and depth < 3:
            return '{\n' + ',\n'.join(f'{pad} {json.dumps(k)}: {dump(v, depth+1)}' for k, v in value.items()) + f'\n{pad}}}'
        if isinstance(value, list) and value and isinstance(value[0], (dict, list)):
            return '[\n' + ',\n'.join(f'{pad} {json.dumps(v, ensure_ascii=False, allow_nan=False)}' for v in value) + f'\n{pad}]'
        return json.dumps(value, ensure_ascii=False, allow_nan=False)
    return dump(doc, 0) + '\n'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    for path, doc in outputs().items():
        body = text(doc)
        if args.check:
            if not path.is_file() or path.read_text(encoding='utf-8') != body:
                parser.error(f'{path} is stale')
        else:
            path.write_text(body, encoding='utf-8')
        print(doc['id'], doc['counts'], f'{len(body)//1024} KB')


if __name__ == '__main__':
    main()
