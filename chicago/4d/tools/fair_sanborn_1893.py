"""Buildings the 1895 Sanborn plan draws round the 1893 fair (T-4620).

The avenue faces measured by hand keep their own lots. Everywhere else in
the terrain box this places one building for each tinted outline that
tools/read_sanborn_fair_1895.py read off the plan: where it stands, how
large it is and whether it is frame or brick come from the plan; the storeys,
the front and the finish are estimates, and each card says so.
"""
from hashlib import sha256
from math import atan2, cos, degrees, hypot, radians, sin
from shapely import STRtree
from shapely.affinity import rotate, translate
from shapely.geometry import LineString, Point, Polygon, box
from fair_districts import ROOT, read

PLAN = ROOT / 'data/traces/fairgrounds/1893/sanborn-1895-plan.json'
HEIGHTS = (0, 3.65, 6.62, 9.82, 13.4)
# Streets of trade on the plan: the shop rows stand at the walk.
TRADE = ('63rd Street', 'Cottage Grove Avenue', 'Stony Island Avenue')


def plan_streets():
    plan = read(PLAN)
    return [dict(type='Feature', id=s['id'], geometry=dict(type='LineString', coordinates=s['points']),
                 properties=dict(id=s['id'], name=s['name'], role='street', confidence='inferred',
                                 source_ids=plan['source_ids'])) for s in plan['streets']]


def rectangle(e, n, w, d, bearing):
    return rotate(box(e-w/2, n-d/2, e+w/2, n+d/2), -bearing)


def units(material, w, d, east, trade, tight, key):
    """Estimate what an outline of this size and wall was: kind, storeys, profile, count."""
    pick = int(sha256(key.encode()).hexdigest()[:4], 16)
    area = w*d
    if material == 'b':
        if trade and tight:
            return 'shop', 3, '', max(1, round(w/9))
        if area >= 420 and w >= 12 and east:
            # The large brick blocks by the park were the fair-year hotels and flats.
            return 'hotel', 4, '', max(1, round(w/14))
        if w > 11:
            return 'flat', 3 + (area/max(1, round(w/8)) > 190 and pick % 3 == 0), 'brick-row', max(2, round(w/8))
        if area < 62:
            return 'house', 2, 'brick', 1
        return 'flat', 3, 'brick', 1
    if trade and tight and w <= 9.5:
        return 'store', 1, '', 1
    if area >= 330 and min(w, d) >= 11:
        return 'hotel', 3, 'frame', max(1, round(w/14))
    if w > 13:
        return 'house', 2, 'frame-row', max(2, round(w/7))
    if area < 42:
        return 'cottage', 1, 'frame', 1
    return 'house', 2, ('frame-bay', 'frame')[pick % 2], 1


def plan_rows(streets, half, grid, frontage, free, occupied, lanes, rows, faces, walls, homes, sidewalks):
    plan = read(PLAN)
    drawn = {s['id'] for s in plan['streets']}
    segments = [(LineString([r[:2], r[2:4]]), r) for r in streets['rows']]
    tree = STRtree([s for s, _ in segments])
    # The measured faces already hold every building the plan draws on them.
    measured = []
    for (route, side), (a, b) in grid.intervals.items():
        for e, n, u, v, x, y, length, _ in frontage(dict(route=route, side=side, start=a, end=b), streets['rows']):
            measured.append(Polygon([(e+x*r+u*t, n+y*r+v*t) for r, t in [(0, -3), (0, length+3), (52, length+3), (52, -3)]]))
    measured = STRtree(measured)
    # Plank walks along the streets the plan adds.
    for line, r in segments:
        if r[4] in drawn and line.length > 1:
            for side in (1, -1):
                sidewalks.append(Polygon(list(line.parallel_offset(half*side).coords)
                                         + list(line.parallel_offset((half+2.8)*side).coords)[::-1]))
    index, placed = {}, 0
    for sheet, e, n, long, short, axis, material in sorted(plan['rows'], key=lambda r: (-r[3]*r[4], r)):
        if long > 110 or long/short > 8:
            continue
        centre = Point(e, n)
        if measured.query(centre, predicate='intersects').size:
            continue
        near = tree.query_nearest(centre, max_distance=80)
        if not near.size:
            continue
        line, road = segments[min(near)]
        (e0, n0), (e1, n1) = line.coords
        u, v = (e1-e0)/line.length, (n1-n0)/line.length
        t = (e-e0)*u + (n-n0)*v
        x, y = e-(e0+u*t), n-(n0+v*t)
        gap = hypot(x, y)
        if gap < half:
            continue
        x, y = x/gap, y/gap
        bearing = round(degrees(atan2(-x, -y)) % 360, 4)
        along = abs(cos(radians(axis))*u + sin(radians(axis))*v) > .7071
        w, d = (long, short) if along else (short, long)
        name = road[5]
        trade = any(name.startswith(k) for k in TRADE)
        key = f'{sheet}/{e}/{n}'
        kind, levels, profile, count = units(material, w, d, e > 3880, trade, gap-d/2-half < 7.5, key)
        width = round(w/count, 2)
        face = (name, sheet)
        for i in range(count):
            shift = (i-(count-1)/2)*width
            a, b = e+u*shift, n+v*shift
            for out, slip in ((0, 0), (2, 0), (4, 0), (-2, 0), (6, 0), (-4, 0), (8, 0), (0, 2), (0, -2), (4, 3), (4, -3)):
                if count > 1 and slip:
                    continue
                ce, cn = round(a+x*out+u*slip, 2), round(b+y*out+v*slip, 2)
                poly = rectangle(ce, cn, width-.06 if count > 1 else width, d, bearing)
                if free(poly.buffer(.12)) and not any(poly.intersects(lane) for lane in lanes):
                    break
            else:
                continue
            if face not in index:
                index[face] = len(faces)
                faces.append(dict(street=name, use='plan', sheet=sheet))
            variant = int(sha256(f'{key}/{i}'.encode()).hexdigest()[:2], 16) % 4
            rows.append([ce, cn, bearing, kind, variant, width, round(d, 2), HEIGHTS[levels], index[face],
                         None, levels, profile])
            walls.append(poly)
            occupied.setdefault((int(ce//40), int(cn//40)), []).append(poly)
            placed += 1
            setback = gap+out-d/2-half-2.8
            if not .3 < setback < 32:
                continue
            door = (-1 if variant % 2 else 1)*.29*(8.2-.586)*width/8.2 if kind == 'flat' else 0
            walk = rectangle(ce-x*(d/2+setback/2)+u*door*(u*y-v*x), cn-y*(d/2+setback/2)+v*door*(u*y-v*x),
                             1.22, setback+.1, bearing)
            sidewalks.append(walk)
            if kind in ('house', 'cottage', 'flat'):
                homes.append((f'plan/{key}/{i}', ce, cn, bearing, width, round(d, 2), setback, kind))
    return placed


# --- Beyond the modelled ground -------------------------------------------------
# The terrain box stops at 56th Street, 67th Street and 100 m west of Cottage
# Grove. The town did not. From the Ferris Wheel the eye reaches well past the
# box, so the streets that leave it are carried on over the level apron and
# lined with houses in pattern only. Reconstructed, L-1893-outskirts-4620.
BOX = (2470, -12650, 5990, -10400)
BLOCK_M = 201.2


def outskirts(streets, half):
    from random import Random
    def north_of(route):
        pts = [r for r in streets['rows'] if r[4] == route]
        return max(pts, key=lambda r: max(r[1], r[3]))
    def south_of(route):
        pts = [r for r in streets['rows'] if r[4] == route]
        return min(pts, key=lambda r: min(r[1], r[3]))
    def top(route):
        r = north_of(route)
        return r[0] if r[1] > r[3] else r[2]
    def foot(route):
        r = south_of(route)
        return r[0] if r[1] < r[3] else r[2]
    w, s, e, n = BOX
    cg_n, cg_s, stony_n, stony_s = top('cottage_grove'), foot('cottage_grove'), top('stony_island'), foot('stony_island')
    lines = []   # name, e0, n0, e1, n1, share of lots built, district
    # Hyde Park north of 56th Street, four blocks to 52nd.
    reach = 4*BLOCK_M
    for route, name in (('cottage_grove', 'Cottage Grove Avenue'), ('ellis_north', 'Ellis Avenue'),
                        ('woodlawn_north', 'Woodlawn Avenue'), ('kimbark_north', 'Kimbark Avenue'),
                        ('monroe_north', 'Monroe Avenue'), ('madison_north', 'Madison Avenue'),
                        ('washington_north', 'Washington Avenue'), ('stony_island', 'Stony Island Avenue')):
        lines.append((name, top(route), n, top(route), n+reach, .5 if route != 'cottage_grove' else .3, 'north'))
    for extra, name in ((200, 'Drexel Avenue'), (535, 'Greenwood Avenue'), (671, 'Lexington Avenue'),
                        (1424, 'Jefferson Avenue'), (1755, 'Cornell Avenue'), (1890, 'Everett Avenue')):
        lines.append((name, cg_n+extra, n, cg_n+extra, n+reach, .45, 'north'))
    for k, name in enumerate(('55th Street', '54th Street', '53rd Street', '52nd Street'), 1):
        lines.append((name, cg_n, n+k*BLOCK_M, cg_n+2040, n+k*BLOCK_M, .55 if k == 1 else .4, 'north'))
    # West of Cottage Grove: the streets south of 63rd, and 60th to 61st beside the park.
    far = cg_s-812
    for route, name in (('60th_st', '60th Street'), ('61st_st_west', '61st Street'), ('63rd_st', '63rd Street'),
                        ('65th_st_west', '65th Street'), ('66th_st_west', '66th Street'), ('67th_st_west', '67th Street')):
        row = min((r for r in streets['rows'] if r[4] == route), key=lambda r: min(r[0], r[2]))
        at = row[1] if row[0] < row[2] else row[3]
        lines.append((name, far, at, w, at, .5 if route == '63rd_st' else .3, 'west'))
    n63 = next(l[2] for l in lines if l[0] == '63rd Street')
    n60 = next(l[2] for l in lines if l[0] == '60th Street')
    n61 = next(l[2] for l in lines if l[0] == '61st Street')
    lines.append(('64th Street', far, n63-BLOCK_M, w, n63-BLOCK_M, .3, 'west'))
    for off, name in ((104, 'Evans Avenue'), (205, 'Langley Avenue'), (305, 'Champlain Avenue'),
                      (406, 'St. Lawrence Avenue'), (507, 'Rhodes Avenue'), (608, 'Vernon Avenue'), (812, 'South Park Avenue')):
        if cg_s-off < w-6:
            lines.append((name, cg_s-off, n63, cg_s-off, s-2.5*BLOCK_M, .3, 'west'))
            if off < 500:
                lines.append((name, cg_s-off, n61, cg_s-off, n60, .2, 'west'))
    lines.append(('Cottage Grove Avenue', cg_s, s, cg_s, s-2.5*BLOCK_M, .25, 'west'))
    # South of 67th Street, east of the railway.
    for at, name in ((3993, 'Washington Avenue'), (4062.5, 'Jefferson Avenue'), (stony_s, 'Stony Island Avenue')):
        lines.append((name, at, s, at, s-2.5*BLOCK_M, .16, 'south'))
    for k, name in ((1, '68th Street'), (2, '69th Street')):
        lines.append((name, 3830-k*42, s+25-k*BLOCK_M, stony_s, s+25-k*BLOCK_M, .16, 'south'))
    roads = STRtree([LineString([l[1:3], l[3:5]]) for l in lines])
    # The Illinois Central's embankment runs on at both ends on its last bearing in the box.
    # (The ends and bearings are the illinois_central batch's first and last rows.)
    tracks = [[4126.93, -10406.01, round(4126.93+.1306*reach, 2), round(-10406.01+reach, 2)],
              [3662.49, -12643.99, round(3662.49-.2366*2.5*BLOCK_M, 2), round(-12643.99-2.5*BLOCK_M, 2)]]
    railway = STRtree([LineString([t[:2], t[2:]]) for t in tracks])
    rows, taken = [], {}
    for name, e0, n0, e1, n1, share, district in lines:
        length = hypot(e1-e0, n1-n0)
        u, v = (e1-e0)/length, (n1-n0)/length
        rng = Random(sha256(f'outskirts/{name}/{round(e0)}/{round(n0)}'.encode()).digest())
        trade = name in ('55th Street', '63rd Street') or name.startswith('Cottage Grove')
        for side in (1, -1):
            x, y = -v*side, u*side
            bearing = round(degrees(atan2(-x, -y)) % 360, 2)
            t = 16.0
            while t < length-12:
                pick = rng.random()
                kind, levels, profile, wide, deep = (
                    ('shop', 3, '', 9, 18) if trade and pick < .5 else
                    ('flat', 3, 'brick', 8.2, 19) if pick < (.3 if district == 'north' else .16) else
                    ('cottage', 1, 'frame', 7.2, 12.6) if pick > (.9 if district == 'north' else .72) else
                    ('house', 2, ('frame', 'frame-bay', 'brick')[rng.randrange(3)], 7.6, 14.5))
                wide, deep = round(wide*rng.uniform(.92, 1.1), 2), round(deep*rng.uniform(.92, 1.1), 2)
                step = wide + (.4 if kind == 'shop' else rng.uniform(4.5, 9))
                centre = t + wide/2
                t += step
                if rng.random() > share:
                    continue
                back = half + 2.8 + (.4 if kind == 'shop' else rng.uniform(3, 7)) + deep/2
                a, b = round(e0+u*centre+x*back, 2), round(n0+v*centre+y*back, 2)
                if w-1 < a < e+1 and s-1 < b < n+1:
                    continue
                poly = rectangle(a, b, wide, deep, bearing)
                if roads.query(poly.buffer(half+3), predicate='intersects').size > 1 \
                        or railway.query(poly.buffer(22), predicate='intersects').size:
                    continue
                cell = (int(a//30), int(b//30))
                if any(poly.intersects(other) for i in (-1, 0, 1) for j in (-1, 0, 1)
                       for other in taken.get((cell[0]+i, cell[1]+j), ())):
                    continue
                taken.setdefault(cell, []).append(poly)
                rows.append([a, b, bearing, kind, rng.randrange(4), wide, deep, HEIGHTS[levels], name, None, levels, profile])
    return dict(
        liberty='L-1893-outskirts-4620', ticket='T-4620', confidence='reconstructed', ground_m=1.72,
        source_ids=['rand_mcnally_birds_eye_wce_1893'],
        note=('Streets that leave the modelled ground, carried on over the level apron and lined with houses in '
              'pattern only. No record places any one of these houses.'),
        street_columns=['name', 'e0', 'n0', 'e1', 'n1'],
        streets=[[name, round(e0, 1), round(n0, 1), round(e1, 1), round(n1, 1)] for name, e0, n0, e1, n1, *_ in lines],
        track_columns=['e0', 'n0', 'e1', 'n1'], track_width_m=29.5, track_height_m=5.77, tracks=tracks,
        columns=['e', 'n', 'bearing', 'type', 'variant', 'width', 'depth', 'eave', 'street', 'period_number', 'stories', 'profile'],
        rows=rows)
