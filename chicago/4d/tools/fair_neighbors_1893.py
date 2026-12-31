"""Deterministic frontage reconstruction on the 1893 street survey."""
from hashlib import sha256
from math import atan2, cos, degrees, hypot, radians, sin
from random import Random
from shapely import STRtree
from shapely.affinity import rotate
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import unary_union
from fair_districts import ROOT, read
from fair_planting import outline
from woodlawn_addresses_1893 import address_checks
from woodlawn_yards_1893 import rear_lots, service_lanes
from woodlawn_lots_1893 import StreetSurvey, survey_rows
from fair_sanborn_1893 import outskirts, plan_rows

TRACES = ROOT / 'data/traces/fairgrounds/1893'
# Reuse the earlier city's dimensions, never its positions or residents.
KIT = {t['id']:t for t in read(ROOT/'data/context/1871/kit-recipe.json')['templates']}
from build_context_1904 import RULES as PRAIRIE


def profile(name, porch):
    kit = KIT[name]
    return kit['width_m'], kit['depth_m']+porch, kit['eave_m']/kit['storeys'], .22


PROFILES = {
    # Width, depth, eave per storey, ground floor allowance in metres.
    'house': profile('timber_house',1.55),
    'cottage': profile('timber_cottage',.6),
    'flat': (KIT['brick_rowhouse']['width_m']+1, KIT['brick_rowhouse']['depth_m']+2, 3.2, .75),
    'shop': (KIT['commercial_3']['width_m'], KIT['frame_shop']['depth_m'], 3.05, 1.5),
    'hotel': (13.4, 21, 3.2, .8)
}


def rectangle(e, n, w, d, bearing):
    return rotate(box(e-w/2, n-d/2, e+w/2, n+d/2), -bearing)


def plan(part):
    return rectangle(*(part[k] for k in ('e', 'n', 'w', 'd', 'bearing_deg')))


def frontage(span, segments):
    """Read candidate lots in increasing map order even for a southbound street."""
    axis = 0 if span['side'] in 'NS' else 1
    for r in segments:
        if r[4] != span['route']:
            continue
        p, q = sorted((r[:2], r[2:4]), key=lambda xy: xy[axis])
        a, b = max(p[axis], span['start']), min(q[axis], span['end'])
        if b <= a:
            continue
        de, dn = q[0]-p[0], q[1]-p[1]
        length = hypot(de, dn)
        scale = length / (q[axis]-p[axis])
        along = (a-p[axis])*scale
        u, v = de/length, dn/length
        sign = 1 if span['side'] in 'NW' else -1
        yield (p[0]+u*along, p[1]+v*along, u, v, -v*sign, u*sign, (b-a)*scale, r[5])


def lot(rng, span):
    low, high = span['floors']
    use = span['type']
    # A facade stands in for one addressable group. No names or street
    # numbers are inferred from the later insurance sheets.
    pick = rng.random()
    if use == 'shop' or (use == 'mixed' and pick < .43):
        kind = 'shop'
    elif use == 'lodging':
        kind = 'hotel'
    elif low >= 3 or (high >= 2 and pick > .66):
        kind = 'flat'
    elif high == 1 or (low == 1 and pick < .31):
        kind = 'cottage'
    else:
        kind = 'house'
    width, depth, storey, base = PROFILES[kind]
    levels = (1 if kind == 'cottage' else 2 if kind == 'house'
              else max(2, min(4, rng.randint(low, high))))
    w = round(width * rng.uniform(.91, 1.11), 2)
    d = round(depth * rng.uniform(.91, 1.10), 2)
    h = base + storey*levels
    if levels == 4:
        h = PRAIRIE['block']['eave_m']+.4
    elif levels == 3 and kind != 'shop':
        h = PRAIRIE['dwelling_masonry']['eave_m']
    h = round(h + rng.uniform(-.2,.2), 2)
    setback = (.35 if kind == 'shop' else rng.uniform(1, 3.2)
               if kind in ('flat','hotel') else rng.uniform(2.5, 6.3))
    return kind, w, d, h, setback


# T-4417. Kevin 2026-12-18: "Woodlawn is box houses standing on open grass."
# The 1895 Sanborn sheets show lot lines but no fences; period photographs of
# Hyde Park and Woodlawn streets show picket fences at the sidewalk, board
# fences between back yards and bare kitchen dooryards. Every fence, gate gap,
# dooryard, back-yard tree and shrub below is a reconstruction
# (L-1893-woodlawn-lots-4417), seeded from the lot key so it never moves.
FENCE_STYLES = {'house': 'picket', 'cottage': 'picket', 'flat': 'iron'}


def lot_dressing(homes, walls, sidewalks, lanes, trees, fixed, free, occupied):
    blocks = STRtree([w.buffer(.35, join_style='mitre') for w in walls] +
                     [s.buffer(.08, join_style='mitre') for s in sidewalks] +
                     [l.buffer(.2) for l in lanes] +
                     [Point(t[1], t[2]).buffer(.7) for t in trees])
    shapes = blocks.geometries
    fences, dooryards = [], []
    # Fence runs already drawn, by 40 m cell: a run can only repeat one beside it.
    drawn = {}

    def cells(part):
        e0, n0, e1, n1 = part.bounds
        return [(i, j) for i in range(int((e0-.5)//40), int((e1+.5)//40)+1)
                for j in range(int((n0-.5)//40), int((n1+.5)//40)+1)]

    def run(line, style):
        cut = line
        for i in blocks.query(line, predicate='intersects'):
            cut = cut.difference(shapes[i])
        if fixed.query(cut, predicate='intersects').size:
            for i in fixed.query(cut, predicate='intersects'):
                cut = cut.difference(fixed.geometries[i].buffer(.2))
        for part in getattr(cut, 'geoms', [cut]):
            if part.geom_type != 'LineString' or part.length < 1.2:
                continue
            near = part.buffer(.45)
            if any(near.intersection(other).length > .5*part.length
                   for cell in cells(part) for other in drawn.get(cell, ())):
                continue
            (e0, n0), (e1, n1) = part.coords[0], part.coords[-1]
            fences.append([round(e0, 2), round(n0, 2), round(e1, 2), round(n1, 2), style])
            for cell in cells(part):
                drawn.setdefault(cell, []).append(part)

    for key, e, n, bearing, w, d, setback, kind in homes:
        rng = Random(sha256(('lot/'+key).encode()).digest())
        b = radians(bearing)
        fx, fy = sin(b), cos(b)      # toward the street
        ax, ay = fy, -fx             # along the street

        def pt(along, out):
            return (e+ax*along+fx*out, n+ay*along+fy*out)
        half = max(w/2+1.0, 3.81)
        front = d/2+setback-.15
        rear = -(d/2+rng.uniform(8, 12))
        if setback >= 1.2:
            run(LineString([pt(-half, front), pt(half, front)]), FENCE_STYLES.get(kind, 'picket'))
            run(LineString([pt(-half, front), pt(-half, d/2)]), FENCE_STYLES.get(kind, 'picket'))
        run(LineString([pt(-half, min(front, d/2)), pt(-half, rear)]), 'board')
        # The kitchen dooryard behind the house is bare, trodden earth.
        yard = Polygon([pt(-w*.42, -d/2-.05), pt(w*.42, -d/2-.05),
                        pt(w*.42, -d/2-rng.uniform(3, 4.6)), pt(-w*.42, -d/2-rng.uniform(3, 4.6))])
        yard = yard.difference(unary_union([shapes[i] for i in blocks.query(yard, predicate='intersects')
                                            if shapes[i].geom_type == 'Polygon' and i < len(walls)]))
        if yard.area > 4:
            dooryards.append(yard)
        if rng.random() < .58:
            te, tn = pt(rng.uniform(-.4, .4)*w, -d/2-rng.uniform(5.5, 8.5))
            patch = Point(te, tn).buffer(1.35)
            if free(patch) and not blocks.query(patch, predicate='intersects').size and \
                    all(f.distance(Point(te, tn)) > .9 for cell in cells(patch) for f in drawn.get(cell, ())):
                trees.append(['deciduous', round(te, 2), round(tn, 2), round(rng.uniform(6.5, 11.5), 2), 0, None, 0, 0])
                occupied.setdefault((int(te//40), int(tn//40)), []).append(patch)
        if setback >= 2.6:
            for side in (-1, 1):
                if rng.random() > .5:
                    continue
                se, sn = pt(side*(half-.9), front-.8)
                h = round(rng.uniform(.9, 1.9), 2)
                patch = Point(se, sn).buffer(.5*h)
                if free(patch) and not blocks.query(patch, predicate='intersects').size:
                    trees.append(['shrub', round(se, 2), round(sn, 2), h, rng.randrange(360), None, 0, 0])
                    occupied.setdefault((int(se//40), int(sn//40)), []).append(patch)
    return fences, dooryards


# T-4443: Official Views plate 4 (looking northwest from the Liberal Arts
# roof) shows the houses beyond the fair standing under a continuous canopy,
# and plate 98 (east from the Ferris Wheel) shows trees along the Woodlawn
# streets beside the Illinois Central. The lots alone left the streets bare.
# Each dwelling's front yard gets a street tree a little inside its front
# fence, at the lot line, so the trees read as a row along the walk. North
# of the Midway the Hyde Park streets are older and their trees taller.
MIDWAY_NORTH_N = -11060

def street_rows(homes, sidewalks, trees, free, occupied):
    walks = STRtree(sidewalks)
    near = {}
    for t in trees:
        near.setdefault((int(t[1]//20), int(t[2]//20)), []).append((t[1], t[2], t[3]))
    def crowded(e, n, h):
        return any(hypot(e-a, n-b) < .32*(h+c)
                   for i in range(int(e//20)-1, int(e//20)+2)
                   for j in range(int(n//20)-1, int(n//20)+2)
                   for a, b, c in near.get((i, j), ()))
    added = []
    for key, e, n, bearing, w, d, setback, kind in homes:
        if setback < 2.2:
            continue
        rng = Random(sha256(('street-tree/'+key).encode()).digest())
        if rng.random() < .12:
            continue
        b = radians(bearing)
        fx, fy = sin(b), cos(b)
        ax, ay = fy, -fx
        old = n > MIDWAY_NORTH_N
        h = round(rng.uniform(10.5, 16.5) if old else rng.uniform(7.0, 11.5), 2)
        out = d/2 + setback - rng.uniform(1.0, 1.3)
        for along in (w/2 + .7, -(w/2 + .7)):
            te, tn = round(e+ax*along+fx*out, 2), round(n+ay*along+fy*out, 2)
            patch = Point(te, tn).buffer(.9)
            if crowded(te, tn, h) or not free(patch) or walks.query(patch, predicate='intersects').size:
                continue
            tree = ['deciduous' if old and rng.random() < .35 else 'elm', te, tn, h, 0, None, 0, 0]
            added.append(tree)
            near.setdefault((int(te//20), int(tn//20)), []).append((te, tn, h))
            occupied.setdefault((int(te//40), int(tn//40)), []).append(patch)
            break
    trees.extend(added)
    return len(added)


def compile_neighbors(doc, water, field):
    survey = read(TRACES / 'neighborhood.json')
    layers = doc['batches']
    streets = next(b for b in layers if b['id']=='streets')
    half = streets['width_m']/2
    bounds = field['box_local_enu_m']
    land = box(bounds['e'][0], bounds['n'][0], bounds['e'][1], bounds['n'][1]).buffer(-2)
    reserve = [shape(f['geometry']).buffer(10) for f in water['features']]
    reserve += [LineString([r[:2],r[2:4]]).buffer(b['width_m']/2+1.2)
                for b in layers for r in b['rows']]
    reserve += [LineString([r[:2], r[2:4]]).buffer(17) for b in layers
                if b['id']=='illinois_central' for r in b['rows']]
    for line in doc.get('fair_rail',{}).get('lines', []):
        reserve.append(LineString(line['points']).buffer(3))
    reserve.extend(plan(p) for p in doc.get('fair_rail',{}).get('platforms',[]))
    reserve += [plan(m) for m in doc['background_massing']['masses']]
    reserve += [Polygon(p['pts']) for d in doc['fair_districts']
                for b in d['buildings'] for p in b['parts']]
    reserve += [Polygon(p['pts']) for p in doc['fair_landmark']['footprints']]
    reserve += [outline(k,e,n,h,y,w,d) for k,e,n,h,y,_,w,d in doc['fair_furnishings']]
    scene = read(ROOT/'data/scenes/1893.json')
    reserve += [Point(s['local_e'],s['local_n']).buffer(5) for s in [scene['spawn'], *scene['anchors']]]
    hotel = survey['hotel']
    hotel_walls = [plan(p) for p in hotel['parts']] + [plan(survey[k]) for k in ('epworth','thomas','ingram','worlds_inn')]
    for wall in hotel_walls:
        if not land.covers(wall) or any(wall.intersection(p).area > .02 for p in reserve):
            raise ValueError('Check hotel walls against road, fair and water')
    reserve += hotel_walls
    # Vendome Club at the southwest corner of 62nd and Oglesby, including
    # its projecting north stair. See vendome-hotel-1893.js.
    reserve.append(box(3592, -11654, 3645, -11621))
    # T-4408's two named sights outside the fence keep their ground: the Chattanooga
    # panorama north of 57th Street and the observation tower at 64th Street (edges_1893.py).
    reserve.append(Point(4150, -10514).buffer(19.5+9))
    reserve.append(box(4170-8, -12016-8, 4170+8, -12016+8))
    fixed = STRtree(reserve)
    sidewalks, walls, trees, rows, faces = [], [], [], [], []
    # T-4417: every dwelling's own lot (centre, bearing, size, front yard depth).
    homes = []
    # Bucket accepted rectangles. A corner lot can be offered on two streets.
    occupied = {}

    def free(poly):
        if not land.covers(poly) or fixed.query(poly, predicate='intersects').size:
            return False
        x, y = poly.centroid.coords[0]
        return not any(poly.intersects(other)
                       for i in range(int(x//40)-1, int(x//40)+2)
                       for j in range(int(y//40)-1, int(y//40)+2)
                       for other in occupied.get((i,j), ()))

    # Hold proposed trees until the last lot is known. A tree must never
    # displace a building, even at the return of a street corner.
    garden_trees = []
    def garden(key, point, width, setback, shift):
        rng = Random(sha256(key.encode()).digest())
        if setback < 3.5 or width < 5.5 or rng.random() >= .46:
            return
        side = (-1 if shift > 0 else 1) if shift else rng.choice((-1, 1))
        garden_trees.append((*point(half+2.8+setback*rng.uniform(.4,.55), side*.36*width),
                             round(rng.uniform(5.2,9.8),2)))

    # Keep the original Blue Book column auditable. The earlier directory
    # supplies an address only, never the identity of a later building.
    checks = address_checks()
    def add_number(route, row):
        if row[9] is None:
            citation = checks.pop((route,row[12]))
            if citation:
                row.append(citation)
        rows.append(row)

    grid = StreetSurvey(streets['rows'])
    for (route,side),(a,b) in grid.intervals.items():
        for e,n,u,v,x,y,length,_ in frontage(dict(route=route,side=side,start=a,end=b), streets['rows']):
            sidewalks.append(Polygon([(e+x*r+u*t, n+y*r+v*t)
                for r,t in [(half,0),(half,length),(half+2.8,length),(half+2.8,0)]]))

    # Sheet 44. Read south from the 64th Street crossing, east from
    # Oglesby's centreline. Keep three addresses for the attached range.
    road = next(r for r in streets['rows'] if r[4]=='oglesby_south' and abs(r[1]+12014.98)<.1)
    dx, dy = road[2]-road[0], road[3]-road[1]
    x, y = dx/hypot(dx,dy), dy/hypot(dx,dy)
    bearing = round(degrees(atan2(dy,-dx))%360,4)
    faces.append(dict(street='Oglesby Avenue', use='survey', sheet=44))
    def at(south,east):
        return (round(road[0]+south*x-east*y,3),round(road[1]+south*y+east*x,3))
    sidewalks.append(Polygon([at(6,half),at(78,half),at(78,half+2.8),at(6,half+2.8)]))
    for i, (south,east,w,d,kind,address) in enumerate(survey['oglesby']):
        a,b = at(south,east)
        wall = rectangle(a,b,w,d,bearing)
        if not free(wall):
            raise ValueError(f'Check Oglesby address {address}')
        variant = 2 if address == 6411 else i%4
        add_number('oglesby_south', [a,b,bearing,kind,variant,w,d,10.5 if kind=='flat' else 6.5,0,
                     str(address) if kind=='house' else None,3 if kind=='flat' else 2,
                     'frame-bay' if kind=='house' else 'brick-row-step',str(address)])
        walls.append(wall)
        occupied.setdefault((int(a//40),int(b//40)),[]).append(wall)
        shift = (-1 if i%2 else 1)*.29*(8.2-.586)*w/8.2 if kind=='flat' else 0
        garden(f'oglesby_south/{address}', lambda r,t: at(south+t,r), w, east-d/2-half-2.8, shift)
        homes.append((f'oglesby_south/{address}', a, b, bearing, w, d, east-d/2-half-2.8, kind))
        sidewalks.append(LineString([at(south+shift,half+2),at(south+shift,east-d/2)]).buffer(.65))
    indices = {}
    conflicts = []
    for site in survey_rows():
        route, number = site['route'], site['number']
        kind, levels = site['kind'], int(site['stories'])
        w, d, offset = (float(site[k]) for k in ('width_m','depth_m','offset_m'))
        bearing, position = grid.site(site)
        e, n = position(offset)
        poly = rectangle(e,n,w,d,bearing)
        setback = offset-d/2-half-2.8
        if setback < -.01 or not free(poly):
            others = [str(r[9] or r[:2]) for r,p in zip(rows,walls) if poly.intersects(p)]
            conflicts.append((route,number, (e,n), round(setback,2),others or 'fixed'))
            continue
        index = (route,int(site['sheet']))
        if index not in indices:
            indices[index] = len(faces)
            faces.append(dict(street=grid.names[route],use='survey',sheet=index[1]))
        variant = int(sha256(f'{route}/{number}'.encode()).hexdigest()[:2],16)%4
        address = number if site['locator'] else None
        height = (0,3.65,6.62,9.82,13.4)[levels]
        add_number(route, [e,n,bearing,kind,variant,w,d,height,indices[index],address,levels,site['profile'],number])
        walls.append(poly)
        occupied.setdefault((int(e//40),int(n//40)),[]).append(poly)
        shift = (-1 if variant%2 else 1)*.29*(8.2-.586)*w/8.2 if kind=='flat' else 0
        if kind == 'store':
            # The scaled store model puts the door at the centre or .886 m
            # from the edge of the display, inside the shared brick pier.
            shift = (0, -1, 0, 1)[variant]*((7.5-.012)/2-.886)*w/7.5
        else:
            garden(f'{route}/{number}',position,w,setback,shift)
            homes.append((f'{route}/{number}', e, n, bearing, w, d, setback, kind))
        sidewalks.append(rectangle(*position(half+2.8+setback/2, shift),
                                   1.22,setback+.1,bearing))
    if conflicts:
        raise ValueError(f'Measured lots need review: {conflicts}')

    if checks:
        raise ValueError(f'Unplaced directory readings: {checks.keys()}')
    yards = list(rear_lots(grid))
    lanes = [LineString(points).buffer(2.2,cap_style='flat') for points in service_lanes(grid)]
    measured_walks = STRtree(sidewalks + lanes)
    for e,n,a,w,d,*rest in yards:
        wall = rectangle(e,n,w,d,a)
        if not free(wall) or measured_walks.query(wall,predicate='intersects').size:
            conflicts.append((e,n,rest))
        walls.append(wall)
        occupied.setdefault((int(e//40),int(n//40)),[]).append(wall)
    if conflicts:
        raise ValueError(f'Rear lots need review: {conflicts}')

    # T-4620: every other building the 1895 plan draws, before the
    # representative lots take what is left of each block face.
    plan_rows(streets, half, grid, frontage, free, occupied, lanes, rows, faces, walls, homes, sidewalks)

    for span in survey['frontages']:
        density = span['density']
        if not 0 < density <= 1 or span['side'] not in ('N','S','E','W'):
            raise ValueError(span)
        sections = list(frontage(span, streets['rows']))
        if not sections:
            raise ValueError(f"Missing street for {span}")
        key = (span['route'],span['side'],span['start'])
        rng = Random(sha256(str(key).encode()).digest())
        face = len(faces)
        faces.append(dict(street=sections[0][-1], use=span['type']))
        for e,n,u,v,x,y,length,_ in sections:
            # u,v run along the street. x,y point from its centre into the parcel.
            bearing = round(degrees(atan2(-x,-y))%360, 4)
            def point(t, offset):
                return round(e+u*t+x*offset,3), round(n+v*t+y*offset,3)
            sidewalks.append(Polygon([point(0,half),point(length,half),
                                      point(length,half+2.8),point(0,half+2.8)]))
            t = .25
            while t < length:
                kind,w,d,h,setback = lot(rng,span)
                gap = .3 if kind=='shop' else 1.45
                pitch = max(w+gap, w/min(.88,max(.5,density))*rng.uniform(.87,1.13))
                center = t + w/2
                t += pitch
                if center+w/2 > length or rng.random() > density/.5:
                    continue
                if grid.surveyed(span,n+center*v):
                    continue
                offset = half+2.8+setback
                a,b = point(center,offset+d/2)
                poly = rectangle(a,b,w,d,bearing)
                if not free(poly.buffer(.12)) or any(poly.intersects(lane) for lane in lanes):
                    continue
                variant = rng.randrange(4)
                if kind=='shop' and min(center, length-center)<10:
                    # Point a chamfered doorway toward the nearer end.
                    variant = (variant//2)*2 + int((center < length/2) == (u*y-v*x > 0))
                rows.append([a,b,bearing,kind,variant,w,d,h,face])
                walls.append(poly)
                occupied.setdefault((int(a//40),int(b//40)),[]).append(poly)
                if kind=='shop':
                    sidewalks.append(rectangle(*point(center,offset-setback/2),w,setback+.1,bearing))
                else:
                    shift = (-1 if variant%2 else 1)*.29*(8.2-.586)*w/8.2 if kind=='flat' else 0
                    entry = center+shift*(u*y-v*x)
                    sidewalks.append(rectangle(*point(entry,offset-setback/2),1.22,setback+.1,bearing))
                    if kind != 'hotel':
                        homes.append((f'{key}/{round(center,2)}', a, b, bearing, w, d, setback, kind))
                    if setback>2.8 and rng.random()<.54:
                        te,tn = point(center+(.36 if entry<center else -.36)*w,offset-setback*.55)
                        patch = Point(te,tn).buffer(1.35)
                        if free(patch):
                            trees.append(['deciduous',te,tn,round(rng.uniform(5.2,9.8),2),0,None,0,0])
                            occupied.setdefault((int(te//40),int(tn//40)),[]).append(patch)
    walks = STRtree(sidewalks)
    for te,tn,height in garden_trees:
        patch = Point(te,tn).buffer(1.35)
        if free(patch) and not walks.query(patch,predicate='intersects').size:
            trees.append(['deciduous',te,tn,height,0,None,0,0])
            occupied.setdefault((int(te//40),int(tn//40)),[]).append(patch)
    # The measured hotels sit on their own plans.
    sidewalks.extend(p.buffer(2.6, join_style='mitre') for p in hotel_walls)
    street_rows(homes, sidewalks, trees, free, occupied)
    fences, dooryards = lot_dressing(homes, walls, sidewalks, lanes, trees, fixed, free, occupied)
    doc['fair_furnishings'].extend(trees)
    doc['neighborhood'] = dict(source_ids=survey['source_ids'], hotel=hotel, epworth=survey['epworth'],
        worlds_inn=survey['worlds_inn'], ingram=survey['ingram'], thomas=survey['thomas'],
        columns=['e','n','bearing','type','variant','width','depth','eave','face','period_number','stories','profile','map_number','directory_citation'],
        directory=dict(source_ids=sorted({r[13][0] for r in rows if len(r)>13})),
        yard_columns=['e','n','bearing','width','depth','levels','kind','sheet','street'],
        faces=faces, rows=rows, trees=len(trees), yards=yards,
        fence_columns=['e0','n0','e1','n1','style'], fences=fences,
        outskirts=outskirts(streets, half))
    return walls+hotel_walls, sidewalks, lanes+dooryards
