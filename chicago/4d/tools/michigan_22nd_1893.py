"""Michigan Avenue from Sixteenth to Twenty-second Street, with the Lexington Hotel's corner (T-4958).

The avenue carries on from the traced drive that turns off at Sixteenth. Round the hotel the houses and
stores stand on the insurance map of 1911 (data/city_places_1893/michigan_22nd_plan.json). Farther north
no sheet was read: those houses are guesses in the usual lots. js/city-fabric-1893.js draws them all.
"""
import json
from math import atan2, cos, degrees, radians, sin
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union

from build_district_contexts_1893 import Street, fronts, ground_plan, hash01, plan_buildings, r2, street_trees

PLAN = Path(__file__).resolve().parents[1]/'data/city_places_1893/michigan_22nd_plan.json'
HOTEL = 'lexington_hotel_1893'
NORTH, SOUTH = (1137.1, -2949.8), (1145.46, -3820.0)   # the avenue's centre: the traced end at 16th, and past 22nd
HALF, CROSS = 12.19, 10.06                            # half of 80 ft and of 66 ft
DEG = .6
WALK = 4.35                                           # the flat ground of 4.23 m, and the walks .12 over it
LIBERTY = 'L-1893-lexington-hotel-4958'
SOURCES = ['sanborn_1911_lexington_hotel', 'chicagology_lexington_hotel_photos']


def _on_avenue(n):
    t = (n-NORTH[1])/(SOUTH[1]-NORTH[1])
    return NORTH[0]+t*(SOUTH[0]-NORTH[0])


def michigan_batches(batches):
    """The avenue south of Sixteenth and the cross streets from Indiana's alley over to it."""
    returns, = [b for b in batches if b['id'] == 'indiana_returns']
    main, = [b for b in batches if b['id'] == 'prairie_michigan']
    nodes, rows = [NORTH], []
    for e, n, u, v, key, name in returns['rows']:
        slope = (v-n)/(u-e)
        x = _on_avenue(n)
        y = n+slope*(x-e)
        nodes.append((r2(x), r2(y)))
        rows.append([r2(x), r2(y), e, n, f'{key}_west', name])
        rows.append([r2(x-62), r2(y-62*slope), r2(x), r2(y), f'{key}_west', name])
    nodes = sorted(nodes, key=lambda p: -p[1])+[SOUTH]
    avenue = [[*a, *b, 'lexington_michigan', 'Michigan Avenue'] for a, b in zip(nodes, nodes[1:])]
    return [dict(main, id='lexington_michigan', rows=avenue, width_note='Estimated carriageway in the 80 feet between lot lines that the insurance map of 1911 prints.'),
            dict(returns, id='lexington_crossings', rows=rows, width_note='The cross streets keep the carriageway they have at Indiana Avenue.')]


def hotel_corner(batches):
    """The lot corner: half of each street's width from the two centrelines."""
    row, = [r for b in batches if b['id'] == 'lexington_crossings' for r in b['rows'] if 'e22nd' in r[4] and r[2] > 1180]
    e = _on_avenue(row[1]+CROSS)+HALF
    return r2(e), r2(row[1]+CROSS+(row[3]-row[1])/(row[2]-row[0])*HALF), DEG


def _local(corner, p):
    e, n, a = p[0]-corner[0], p[1]-corner[1], radians(corner[2])
    return (e*cos(a)+n*sin(a), n*cos(a)-e*sin(a))


def _row(kept, u, v0, v1, side, seed):
    """Guessed houses along one side of the avenue, `u` its lot line."""
    out, v, k = [], v0+.6, 0
    while v < v1-6:
        w = 7.3+2.6*hash01(seed, 'w', k)
        wide = hash01(seed, 'x', k) > .86
        w = w*1.5 if wide else w
        d, back, pick = 13+5*hash01(seed, 'd', k), 4.6+1.6*hash01(seed, 'b', k), hash01(seed, 'k', k)
        if v+w > v1-.4:
            break
        if pick > .07:
            a, b = sorted((u+side*back, u+side*(back+d)))
            shape = box(a, v, b, v+w)
            if not any(shape.intersects(s) for s in kept):
                out.append({'ring': [[r2(x), r2(y)] for x, y in ((a, v), (b, v), (b, v+w), (a, v+w))], 'storeys': 3 if pick > .3 else 2,
                            'material': 'frame' if pick < .2 else 'brick', 'use': 'dwelling', 'front': 'w' if side > 0 else 'e',
                            **({'front_material': 'stone'} if pick > .55 else {}), **({'grand': True} if wide else {})})
        v += w+(.02 if pick > .45 and not wide else 2.4)
        k += 1
    return out


def cross_south(streets, u):
    """Where the centre of 22nd Street runs at `u` on the plan."""
    s = next(s for s in streets if 'e22nd' in s.key)
    return s.a[1]+(u-s.a[0])*(s.b[1]-s.a[1])/(s.b[0]-s.a[0])


def michigan_district(batches, corner, places):
    plan = json.loads(PLAN.read_text(encoding='utf-8'))
    hotel = unary_union([Polygon(p['ring']) for p in places[0]['parts']])
    rows = [r for b in batches if b['id'] in ('lexington_michigan', 'lexington_crossings') for r in b['rows']]
    local = lambda a, b: (_local(corner, a), _local(corner, b))
    streets = [Street('michigan', 'Michigan Avenue', *local(NORTH, SOUTH), 2*HALF, 12, 3.25, walk_kind='flag', trees=8.5)]
    cross = {}
    for r in rows:
        if r[4] != 'lexington_michigan':
            s = Street(r[4]+str(len(cross)), r[5], *local(r[:2], r[2:4]), 2*CROSS, 11.5, CROSS-5.75, walk_kind='flag')
            cross[s.key] = s
    streets += cross.values()
    top = _local(corner, NORTH)[1]
    west = -2*HALF-62
    area = box(west+.5, -58, 49.07, top)
    # Sixteenth Street meets the avenue at the top, from the east.
    sixteenth = LineString([_local(corner, NORTH), _local(corner, (1271, -2948.6))]).buffer(4.5, cap_style=2)
    walks, grass, curbs, roads = ground_plan(streets, area, sixteenth)
    # The photographs show the hotel's walk paved out to the curb.
    paved = box(-HALF+6, -.5, .4, 39)
    clear = []
    for ring in grass:
        left = Polygon(ring).difference(paved)
        clear += [[[r2(x), r2(y)] for x, y in p.exterior.coords[:-1]] for p in getattr(left, 'geoms', [left]) if p.area > 1]
        cut = Polygon(ring).intersection(paved)
        walks += [{'ring': [[r2(x), r2(y)] for x, y in p.exterior.coords[:-1]][::1 if p.exterior.is_ccw else -1], 'kind': 'flag'}
                  for p in getattr(cut, 'geoms', [cut]) if p.geom_type == 'Polygon' and p.area > 1]
    # The south walk of 22nd Street carries on to Indiana Avenue, whose own walks end north of the street.
    edge = [cross_south(streets, u) for u in (49.07, 101)]
    walks.append({'ring': [[49.07, r2(edge[0]-CROSS)], [101, r2(edge[1]-CROSS)], [101, r2(edge[1]-5.75)], [49.07, r2(edge[0]-5.75)]], 'kind': 'flag'})
    given = [{**{k: v for k, v in b.items() if k not in ('rect', 'read')},
              'ring': [[b['rect'][0], b['rect'][1]], [b['rect'][2], b['rect'][1]], [b['rect'][2], b['rect'][3]], [b['rect'][0], b['rect'][3]]]}
             for b in plan['buildings']]
    kept = [Polygon(b['ring']) for b in given]
    at = lambda name: next(_local(corner, r[:2])[1] for r in rows if name in r[4] and r[0] > 1130)
    v18, v20, v21 = at('e18th'), at('e20th'), at('e21st')
    guesses = []
    for v0, v1, sides in ((-58+.5, -CROSS*2-.1, (-1,)), (v21+CROSS, v20-CROSS, (1, -1)), (v20+CROSS, v18-CROSS, (1, -1)), (v18+CROSS, top-5, (1, -1))):
        for side in sides:
            u = -2*HALF if side < 0 else 0
            shift = (_local(corner, (_on_avenue(corner[1]+v0), corner[1]+v0))[0]+HALF)
            guesses += _row([s.buffer(2) for s in kept], u+shift, v0, v1, side, f'michigan:{round(v0)}:{side}')
    taken = unary_union([hotel, *kept]).buffer(.5)
    guesses = [g for g in guesses if not Polygon(g['ring']).intersects(taken)]
    buildings, dropped = plan_buildings({'buildings': given+guesses}, hotel, roads, box(west-60, -58, 100, top))
    for b, g in zip(buildings, given+guesses):
        if g.get('grand'):
            b['grand'] = True
    if dropped:
        raise ValueError(f'{dropped} houses of the Michigan Avenue plan stand in a street or the hotel')
    built = unary_union([Polygon(b['ring']) for b in buildings]+[hotel])
    alley_w = [-63.1, -58, -59.8, top]      # between the lots of Michigan and Wabash avenues
    lamps, lamp_v = [], [8.6, *(r2(v) for v in range(45, int(top)-8, 46))]
    for v in lamp_v:
        shift = _local(corner, (_on_avenue(corner[1]+v), corner[1]+v))[0]+HALF
        for u in (-HALF-6.5, -HALF+6.5):
            if not any(abs(v-c) < CROSS+1 for c in (v18, v20, v21)):
                lamps.append([r2(u+shift), v])
    lamps += [[u, -3.8] for u in (14, 36)]
    lamp_room = unary_union([Point(p).buffer(2) for p in lamps])
    doors = box(-7, -3, 2, 40)
    trees = street_trees(streets[:1], unary_union([built.buffer(1), lamp_room, doors, *(s.row() for s in cross.values()), sixteenth]), area, 'michigan22')
    # Front yards behind the walk, and trodden ground at the back.
    yards = []
    for v0, v1 in ((-57.5, -20.2), (.3, v21-CROSS), (v21+CROSS, v20-CROSS), (v20+CROSS, v18-CROSS), (v18+CROSS, top-5)):
        for a, b in ((-2*HALF-7, -2*HALF+.3), (-.3, 7)):
            strip = box(a, v0, b, v1).difference(unary_union([built.buffer(.02), roads.buffer(6)]))
            yards += [[[r2(x), r2(y)] for x, y in p.exterior.coords[:-1]] for p in getattr(strip, 'geoms', [strip]) if p.area > 2 and not p.interiors]
    # Wabash Avenue and the blocks south, for the distance: streets and plain houses in the usual lots.
    wab = -2*HALF-104-HALF*.82
    far, houses = [[r2(wab), -420, r2(wab), r2(top), 9], [-12.2, -420, -12.2, -58, 9]], []
    crossings = [v21, v20, v18, -CROSS, -CROSS-151.8, -CROSS-303.6]
    far += [[r2(wab), r2(v), west, r2(v), 9] for v in (v21, v20, v18, -CROSS)]
    far += [[r2(wab), r2(v), 180, r2(v), 9] for v in crossings[4:]]
    for u, sides, v0, v1 in ((wab, (-1, 1), -420, top-8), (-12.2, (-1, 1), -420, -60)):
        for side in sides:
            v, k = v0, 0
            while v < v1:
                h = [hash01('michigan-far', u, side, k, c) for c in 'abcd']
                w, d, back = 6+1.8*h[0], 11+6*h[1], 14+2.5*h[2]
                a, b = sorted((u+side*back, u+side*(back+d)))
                if h[3] > .1 and not any(c-CROSS-1 < v+w and v < c+CROSS+1 for c in crossings):
                    houses.append([r2(a), r2(v), r2(b), r2(v+w), 3 if h[3] > .6 else 2, 'e' if side < 0 else 'w', 1 if h[3] > .35 else 0])
                v += 7.62+(1.6 if h[3] < .25 else 0)
                k += 1
    return {
        'id': 'michigan_22nd_1893_fabric', 'label': 'Michigan Avenue to 22nd Street', 'confidence': 'reconstructed',
        'note': 'Near the Lexington Hotel the houses and stores follow an insurance map of 1911 and two photographs. Farther north they are guesses in the usual lots, as are all the fronts.',
        'source_ids': SOURCES, 'liberty': LIBERTY,
        'e': corner[0], 'n': corner[1], 'deg': corner[2], 'grade_m': WALK,
        'buildings': buildings, 'walks': walks, 'grass': clear+yards, 'curbs': curbs,
        'earth': [[[alley_w[0], a], [alley_w[2], a], [alley_w[2], b], [alley_w[0], b]] for a, b in ((-57, -20.2), (0, r2(v21-CROSS)), (r2(v21+CROSS), r2(v20-CROSS)), (r2(v20+CROSS), r2(v18-CROSS)), (r2(v18+CROSS), r2(top)))],
        'lamps': lamps, 'trees': trees, 'far_streets': far, 'far_houses': houses,
    }
