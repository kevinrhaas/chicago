"""Lay the exhibition promenades over the dry, level parts of each fair."""
from pack_paving import pack_deltas
from shapely import constrained_delaunay_triangles, set_precision, get_parts
from math import acos, atan2, ceil, cos, dist, floor, fsum, pi, sin, tan
from shapely.affinity import rotate
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box, shape
from shapely.ops import nearest_points, unary_union
from fair_districts import DIRECTORIES, ROOT, read
from fair_planting import BEDS, outline

TRUNKS = {'deciduous', 'elm', 'poplar'}


def round_bends(line, width, radius):
    """Fillet the surveyed tangents without moving a landing or cutting a corner lot."""
    if not width > 0 or not 0 < radius <= 120:
        raise ValueError("Expected a positive path width and a radius of at most 120 metres")
    closed = len(line) > 3 and line[0] == line[-1]
    if closed and len(line) >= 17:
        # The equally spaced perimeter surveys at Shedd, Adler and Magic
        # Mountain describe circles. Filleting the chords cuts inside the
        # measured ring, into the south cheek of the Shedd staircase.
        ring = line[:-1]
        # Python 3.12 changed float summation. Stable centres keep the same
        # curb clipping and triangle order when built on 3.11 or 3.12.
        x, y = (fsum(values)/len(ring) for values in zip(*ring))
        radii = [dist((x, y), point) for point in ring]
        r = max(radii)
        if r-min(radii) <= .12 and r > width/2:
            start = atan2(ring[0][1]-y, ring[0][0]-x)
            def circle(angle):
                return (x+r*cos(angle), y+r*sin(angle))
            for turn in (2*pi, -2*pi):
                if all(dist(p, circle(start+turn*i/len(ring))) <= .18
                       for i,p in enumerate(ring)):
                    count = ceil(pi/acos(1-.015/(r+width/2)))
                    return [circle(start+turn*i/count) for i in range(count)] + [circle(start)]
    if closed:
        # Round across the closing join too. The reference vertex remains
        # within the walk just as it does at every other bend.
        line = [line[-2], *line]
    out = [line[0]]
    for a, b, c in zip(line, line[1:], line[2:]):
        before, after = dist(a, b), dist(b, c)
        if min(before, after) < .1:
            out.append(b)
            continue
        u = ((b[0]-a[0])/before, (b[1]-a[1])/before)
        v = ((c[0]-b[0])/after, (c[1]-b[1])/after)
        turn = atan2(u[0]*v[1]-u[1]*v[0], u[0]*v[0]+u[1]*v[1])
        half = abs(turn)/2
        if half < pi/72 or half >= pi/3:
            out.append(b)
            continue
        # Adjacent arcs share a straight, so each may consume less than half.
        # Keep the original intersection well inside the path, even at right angles.
        r = min(radius, .47*min(before, after)/tan(half), .32*width/(1/cos(half)-1))
        if r < width/2 + .12:
            out.append(b)
            continue
        setback = r*tan(half)
        x, y = b[0]-u[0]*setback, b[1]-u[1]*setback
        nx, ny = (-u[1], u[0]) if turn > 0 else (u[1], -u[0])
        # Limit chord error at the outside curb to 25 mm before centimetre snapping.
        n = max(2, ceil(half/acos(1-.025/(r+width/2))))
        for i in range(n+1):
            theta = turn*i/n
            out.append((x+r*(nx*(1-cos(theta))+ny*sin(theta)),
                        y+r*(ny*(1-cos(theta))-nx*sin(theta))))
    if closed:
        return out[1:] + [out[1]]
    out.append(line[-1])
    return out


def drive_curbs(rows, width):
    """One continuous pair of curbs for each sweep of Leif Eriksen Drive.

    Keep the surveyed rows for routing. At sheet breaks two centre lines
    can end a few metres apart. Join those at their midpoint, but leave
    the real gaps at the Hall of Science and the Midway intact.
    """
    runs = []
    for row in rows:
        a, b = row[:2], row[2:4]
        if not runs or dist(runs[-1][-1], a) > width/3:
            runs.append([a])
        else:
            runs[-1][-1] = [(x+y)/2 for x, y in zip(runs[-1][-1], a)]
        runs[-1].append(b)
    result = []
    for run in runs:
        line = round_bends(run, width, 22)
        normals = [((a[1]-b[1])/dist(a, b), (b[0]-a[0])/dist(a, b))
                   for a, b in zip(line, line[1:])]
        pairs = []
        for (x,y), (u,v), (s,t) in zip(line, [normals[0], *normals], [*normals, normals[-1]]):
            # Intersect the offsets of consecutive chords. The road mesh
            # and the sidewalk clip share these exact centimetre positions.
            k = width/2 / (1+u*s+v*t)
            dx, dy = k*(u+s), k*(v+t)
            pairs.append([round(100*z) for z in (x+dx, y+dy, x-dx, y-dy)])
        result.append(pairs)
    return result


def road_plans(batch):
    if 'curbs_cm' in batch:
        for run in batch['curbs_cm']:
            yield Polygon([(x/100,y/100) for x,y,_,_ in run] +
                          [(x/100,y/100) for _,_,x,y in reversed(run)])
    else:
        for r in batch['rows']:
            yield LineString([r[:2], r[2:4]]).buffer(batch['width_m']/2, cap_style='flat')


def surfaces(plan, slopes, fine_banks=()):
    # The level portions need no grid. Near the few narrow bank walks,
    # split the surface into small patches to follow the heightfield.
    if slopes.is_empty or plan.disjoint(slopes):
        yield from get_parts(plan)
        return
    yield from get_parts(plan.difference(slopes))
    for patch in get_parts(plan.intersection(slopes)):
        if patch.geom_type != 'Polygon' or patch.is_empty:
            continue
        x0, y0, x1, y1 = patch.bounds
        # At the minimum bank clearance the Stony Island walk crosses
        # the shoulder of the pond. A 2 m chord there cuts 2 cm below
        # the terrain. Keep the extra vertices on that slope (T-4492).
        step = 1 if any(patch.intersects(bank) for bank in fine_banks) else 2
        for x in range(floor(x0), ceil(x1), step):
            for y in range(floor(y0), ceil(y1), step):
                tile = box(x, y, x+step, y+step)
                if patch.intersects(tile):
                    yield from get_parts(patch.intersection(tile))


def paving_batch(kind, plan, slopes, packed=False, snap=False, fine_banks=()):
    # A centimetre grid keeps shared edges coincident. Bake polygons with holes
    # once, so a visitor's phone need not union or triangulate hundreds of walks.
    vertices, faces = {}, []
    for part in surfaces(plan, slopes, fine_banks):
        # On the snapped 1933 grid a tiny corner of a slope cell can
        # be part of a continuous path. Discarding it cuts a triangular
        # hole through the brick or paving. Let snapping collapse dust.
        if part.geom_type != 'Polygon' or (not snap and part.area < .02):
            continue
        # Clip cells can intersect a curb less than a centimetre from its
        # vertex. Quantize the polygon first so a sliver cannot flip winding.
        if snap:
            part = set_precision(part, .01)
        for tri in get_parts(constrained_delaunay_triangles(part)):
            points = list(tri.exterior.coords)[:3]
            if not tri.exterior.is_ccw:
                points.reverse()
            for e, n in points:
                p = (round(e * 100), round(n * 100))
                faces.append(vertices.setdefault(p, len(vertices)))
    if packed:
        return {"finish": kind, "area_m2": round(plan.area, 1),
                "delta_cm": pack_deltas((v for point in vertices for v in point), 2),
                "delta_triangles": pack_deltas(faces, 1)}
    # Keep the generated context compact even in an indented JSON document.
    return {"finish": kind, "area_m2": round(plan.area, 1),
            "en_cm": ' '.join(f'{e} {n}' for e, n in vertices),
            "triangles": ' '.join(map(str, faces))}


def ease_fair_edges(whole, available, buildings, drives):
    """Round exposed points left by clipping the 1933 walks to the site.

    A centreline bend cannot round a tip formed later at the bank setback
    or the grass between two nearly parallel paths. Roll a 70 cm radius
    along the *finished* edge there. Keep square landings, thresholds,
    road crossings and the continuous part of each strip.
    """
    from shapely import prepare
    from shapely.geometry.polygon import orient

    radius = .70
    protected = buildings.buffer(1.4).union(drives.buffer(.20))
    prepare(protected)
    tips = {True: [], False: []}
    # Simplify for detection only. Tiny survey or snap segments must not
    # turn a gentle bend into a candidate, or conceal a genuine point.
    for part in get_parts(whole.simplify(.10)):
        if part.geom_type != 'Polygon' or part.area < 1:
            continue
        part = orient(part)
        for ring in [part.exterior, *part.interiors]:
            pts = list(ring.coords)[:-1]
            for a, b, c in zip(pts[-1:] + pts[:-1], pts, pts[1:] + pts[:1]):
                u, v = dist(a, b), dist(b, c)
                if min(u, v) < .45:
                    continue
                x, y = a[0]-b[0], a[1]-b[1]
                s, t = c[0]-b[0], c[1]-b[1]
                if x*s + y*t <= u*v*cos(pi/6):
                    continue
                p = Point(b)
                if not protected.intersects(p):
                    tips[x*t-y*s < 0].append(p)

    def returns(outward):
        if not tips[outward]:
            return Polygon()
        # A round opening isolates the tips of the paving (or of the
        # grass for an inside return). Work in double precision and
        # snap once to the paving grid. Never fill a large lawn pocket.
        local = set_precision(whole, 0)
        strip = local if outward else local.envelope.buffer(2).difference(local)
        core = strip.buffer(-radius, quad_segs=8)
        pieces = strip.difference(core.buffer(radius, quad_segs=8))
        targets = unary_union([p.buffer(.15) for p in tips[outward]])
        prepare(targets)
        keep = buildings if outward else protected
        caps = [q for q in get_parts(pieces) if q.area > .02 and targets.intersects(q)
                and (outward or q.area < 8) and not keep.intersects(q)]
        return set_precision(unary_union(caps), .01)

    # Never extend a walk into water, a court, a wall or a drive.
    return returns(True), returns(False).intersection(available)


def rounded_forks(bands):
    """Round the inner curbs at joined bends without bridging separate walks."""
    # Work on each connected area separately. Keep the original swept paths
    # intact, even where a short tangent runs between two tight curves.
    for patch in get_parts(unary_union(bands)):
        if patch.geom_type == 'Polygon':
            eased = patch.buffer(1.65, quad_segs=6).buffer(-1.65, quad_segs=6)
            joined = eased.union(patch)
            for part in get_parts(eased.difference(patch)):
                if part.area > .08:
                    # Overlap the parent paths before each finish is simplified
                    # independently. A hairline crack would grow two red curbs.
                    yield part.buffer(.15, quad_segs=3).intersection(joined)


# T-4417. Higinbotham's Report of the President, p. 215 (leaf n215), lists the
# grounds' roads and walks as "beach, brick, asphalt, plank, macadam" over
# 255.88 acres, and p. 200 calls the macadam roads "suitable only for
# pedestrians and light traffic". Neither assigns a material to a walk.
# The broad courts and basin terraces read as smooth sheet asphalt, the
# avenues as macadam, the garden walks as gravel and the Midway as one
# dusty macadam spine. Which walk had which surface is a liberty
# (L-1893-walk-surfaces-4417). Brick lays the gutter border.
SURFACES_1893 = {'court': 'asphalt', 'terrace': 'asphalt', 'promenade': 'macadam', 'path': 'gravel'}
MIDWAY_1893 = {'court': 'macadam', 'terrace': 'macadam', 'promenade': 'macadam', 'path': 'gravel'}


def plank_layer(walk):
    """Boards lie across a sidewalk. Split the plank walks by their long axis."""
    ring = list(walk.minimum_rotated_rectangle.exterior.coords)
    a, b, c = ring[:3]
    side = (b[0]-a[0], b[1]-a[1]) if dist(a, b) >= dist(b, c) else (c[0]-b[0], c[1]-b[1])
    return 'plank_ns' if abs(side[1]) >= abs(side[0]) else 'plank_ew'


def worn_rim(parts, rim=.5):
    """A feathered rim and a solid core share their seam, so the renderer can
    fade only the outer boundary of trodden ground into the turf."""
    pieces = []
    for part in parts:
        core = part.buffer(-rim, join_style='mitre', mitre_limit=2)
        if core.is_empty or core.area < .05:
            pieces.append(part)
            continue
        pieces.extend(get_parts(set_precision(part.difference(core), .01)))
        pieces.extend(get_parts(set_precision(core, .01)))
    return MultiPolygon([p for p in pieces if p.geom_type == 'Polygon' and p.area > .02])


def cut_corners(whole, available, furnishings):
    """Where two walks meet at an angle, crowds wore the turf off the inside
    corner. A morphological closing finds those corners. Long strips between
    parallel walks are lawns, not short cuts, so they stay green."""
    closed = whole.buffer(2.4, quad_segs=4).buffer(-2.4, quad_segs=4)
    worn = []
    for part in get_parts(closed.difference(whole.buffer(.01)).intersection(available)):
        if part.geom_type != 'Polygon' or not .6 <= part.area <= 22:
            continue
        ring = list(part.minimum_rotated_rectangle.exterior.coords)
        if max(dist(ring[0], ring[1]), dist(ring[1], ring[2])) > 9.5:
            continue
        worn.append(part)
    return unary_union(worn).difference(furnishings) if worn else Polygon()


# T-4435. Minor buildings whose doors (fair-districts.js puts one at the middle
# bay of every wall over 6 m) opened onto bare lawn, and Go to set the visitor
# on the grass facing them. Each such door gets a short footway, 2.4 m wide,
# straight to the nearest mapped walk, up to DOOR_WALK_M away. Which doors
# had walks, and their line, are a liberty (L-1933-door-walks-4435).
# T-4442: and the doors round 4 could not reach. The Electrical Group's
# shoreline radio booths stand on the bank's slope, where the walks are kept
# off; their footways follow the slope down to them (DOOR_SLOPE), still clear
# of the water. Travel and Transport's west and south lawn doors lie 26-46 m
# from a walk (DOOR_REACH). The Pabst Casino is round, every face under 6 m,
# so it has no door face: its footway runs to the face nearest a walk
# (DOOR_ROUND). Liberty L-1933-door-walks-4442.
DOOR_WALKS = {'1933': {'north_beach_dressing_rooms', 'enchanted_island',
                       'travel_and_transport', 'pageant_toilets_north', 'pageant_toilets_south',
                       'pageant_stage_south', 'pageant_grandstand', 'air_show',
                       'pabst_casino_1933', 'radio_booths'}}
DOOR_WALK_M = 22
DOOR_REACH = {'travel_and_transport': 48, 'pabst_casino_1933': 30}
DOOR_ROUND = {'pabst_casino_1933'}
DOOR_SLOPE = {'radio_booths'}
# Enchanted Island's arcade (parts 7 on) is drawn with shop windows, not doors.
DOOR_PARTS = {'enchanted_island': range(0, 7)}


_FURNISHED = {}


def furnished(year):
    """T-4442: the surveyed lamps, benches, trees and stands, as one shape (fair_planting's outlines)."""
    if year not in _FURNISHED:
        source = ROOT / 'data/traces/fairgrounds' / year
        from fair_planting import EXTRA_REGISTERS
        items = []
        for name in (*DIRECTORIES[year], *EXTRA_REGISTERS.get(year, ())):
            for item in read(source / (name + '-details.json'))['sites']:
                w, d = (item.get('width', 0), item.get('depth', 0)) if item['kind'] in BEDS else (0, 0)
                items.append(outline(item['kind'], item['e'], item['n'], item['height'], item['yaw'], w, d))
        _FURNISHED[year] = unary_union(items).buffer(.3)
    return _FURNISHED[year]


def door_band(a, u, out_n, x, survey, buildings, target, others, wet, most, own=None, furniture=None):
    """One door's footway band at `x` along the face from `a`, or None where it cannot go.
    Without `furniture`, only to the walk's nearest point (as T-4435 laid them)."""
    door = (a[0] + u[0] * x + out_n[0] * .05, a[1] + u[1] * x + out_n[1] * .05)
    probe = Point(door[0] + out_n[0] * 2.6, door[1] + out_n[1] * 2.6)
    if survey.contains(probe) or buildings.contains(probe):
        return None
    start = Point(door[0] + out_n[0] * .3, door[1] + out_n[1] * .3)
    goals = [nearest_points(start, target)[1]]
    if furniture is not None:
        # The walk's edge within reach, a metre apart, nearest first, and only ahead of the
        # door (within 45 degrees of straight out), never along its own wall.
        goals = []
        edge = target.boundary.intersection(start.buffer(most))
        for line in getattr(edge, 'geoms', [edge]):
            if line.is_empty or line.geom_type != 'LineString':
                continue
            goals += [g for t in range(0, ceil(line.length) + 1) for g in [line.interpolate(t)]
                      if (g.x - start.x) * out_n[0] + (g.y - start.y) * out_n[1] >= .7071 * start.distance(g)]
        goals.sort(key=start.distance)
    for goal in goals:
        reach = start.distance(goal)
        if not 0 < reach <= most:
            continue
        end = (goal.x + (goal.x - start.x) / reach * .8, goal.y + (goal.y - start.y) / reach * .8)
        line = LineString([door, end])
        band = line.buffer(1.2, cap_style='flat')
        if line.intersects(others) or band.intersects(wet) or band.intersection(others).area > .05:
            continue
        if own is not None and LineString([(start.x, start.y), end]).intersection(own).length > .5:
            continue
        if furniture is not None and band.intersects(furniture):
            continue
        return band
    return None


def door_walks(year, context, survey, buildings, wet, slope=None):
    """Footways from the lawn-side doors of DOOR_WALKS to the surveyed walks.
    The bands of DOOR_SLOPE buildings go to `slope` instead, when given."""
    ids = DOOR_WALKS.get(year, set())
    target = survey.difference(buildings.buffer(2.3, join_style='mitre'))
    out = []
    for district in context['fair_districts']:
        for building in district['buildings']:
            if building['id'] not in ids:
                continue
            for index, part in enumerate(building['parts']):
                kind = part.get('style')
                if part.get('base_m') or kind in ('tower', 'tent'):
                    continue
                if index not in DOOR_PARTS.get(building['id'], range(index + 1)):
                    continue
                own = Polygon(part['pts'])
                pts = list(own.exterior.coords)[:-1]
                if not own.exterior.is_ccw:
                    pts.reverse()
                h = part['height_m']
                pitched = kind not in ('flat', 'hall', 'artdeco', 'cylinder')
                eave = h - (h * (.53 if kind in ('dome', 'rotunda') else .27) if pitched else 0)
                others = buildings.difference(own.buffer(.05, join_style='mitre'))
                faces = list(zip(pts, pts[1:] + pts[:1]))
                if building['id'] in DOOR_ROUND:
                    # A round wall: the one face nearest a walk, door at its middle.
                    faces = [min(faces, key=lambda f: target.distance(
                        Point((f[0][0] + f[1][0]) / 2, (f[0][1] + f[1][1]) / 2)))]
                for a, c in faces:
                    length = dist(a, c)
                    if (length <= 6 and building['id'] not in DOOR_ROUND) or eave < 2.3:
                        continue
                    bays = min(32, max(1, round(length / (6 if kind == 'hall' else 4.5))))
                    u = ((c[0] - a[0]) / length, (c[1] - a[1]) / length)
                    out_n = (u[1], -u[0])
                    # T-4442: a door reached from farther off is never reached through its own
                    # walls, nor laid over a lamp, bench or tree of the photograph surveys: where
                    # the nearest point of the walk is blocked, the next nearest clear one.
                    extra = building['id'] in DOOR_REACH or building['id'] in DOOR_ROUND or building['id'] in DOOR_SLOPE
                    band = door_band(a, u, out_n, (bays // 2 + .5) * length / bays, survey, buildings, target, others, wet,
                                     DOOR_REACH.get(building['id'], DOOR_WALK_M), own if extra else None,
                                     furnished(year) if extra else None)
                    if band is not None:
                        (slope if slope is not None and building['id'] in DOOR_SLOPE else out).append(band)
    return out


def compile_walks(year, context, water, neighborhood=(), sidewalks=(), earth=(), courts=None):
    sources = ROOT / 'data/traces/fairgrounds' / year
    epoch = ROOT / 'data/terrain/epochs' / context['terrain_epoch']
    field = read(epoch / 'heightfield.json')
    bank = read(epoch / 'terrain_spec.json')['reconstruction']['bank_transition_m']
    bounds = field['box_local_enu_m']
    domain = box(bounds['e'][0], bounds['n'][0], bounds['e'][1], bounds['n'][1])
    wet = unary_union([shape(f['geometry']) for f in water['features']])
    # Keep the paving off the sloping apron and out of the water sampler.
    land = domain.buffer(-.1).difference(wet.buffer(bank + field['cell_m'], quad_segs=4))
    walls = [Polygon(p['pts']) for p in context['fair_landmark']['footprints']]
    # Parked trains block paving, but generating perimeter walks around
    # coaches lays brick edging under the platforms and across the rails.
    rail_exhibit = []
    for district in context['fair_districts']:
        for building in district['buildings']:
            train = year == '1933' and building['id'] == 'travel_rail_exhibit_1933'
            if train:
                # The two open canopies also have solid platform decks.
                rail_exhibit.extend(Polygon(p['pts']) for p in building['parts'])
            else:
                walls.extend(Polygon(p['pts']) for p in building['parts'] if not p.get('base_m'))
    for m in context.get('background_massing', {}).get('masses', []):
        e, n, w, d = m['e'], m['n'], m['w']/2, m['d']/2
        walls.append(rotate(box(e-w, n-d, e+w, n+d), -m['bearing_deg']))
    buildings = unary_union([*walls, *rail_exhibit, *neighborhood])
    drives = unary_union([plan for batch in context['batches'] if batch['id'] != 'midway'
                          for plan in road_plans(batch)])
    open_ground = land.difference(buildings.buffer(.03, join_style='mitre')).difference(drives)
    layers = ({'asphalt': [], 'macadam': [], 'gravel': [], 'plank': []}
              if year == '1893' else {'court': [], 'terrace': [], 'promenade': [], 'path': []})
    surface = {'midway': MIDWAY_1893}.get if year == '1893' else (lambda d, k=None: None)
    banks = []
    fine_banks = []
    curved_bands = []
    # T-4592: a walk marked "door_walks": false is no goal for a door footway, so a walk laid
    # close by a building later (Hollywood's, beside the Pabst Casino) does not turn that
    # building's door away from the walk it already served.
    aloof = []
    # T-4953: a walk marked "edging": false has plain gravel margins (Ho-o-den, plate 55).
    plain = []
    for district in DIRECTORIES[year]:
        survey = read(sources / (district + '-walks.json'))
        if not survey['features'] or not survey['notes']:
            raise ValueError(f'Missing walks or survey notes at {district}')
        for f in survey['features']:
            if 'line' in f:
                line = f['line']
                curved = 'bend_radius_m' in f
                if curved:
                    line = round_bends(line, f['width_m'], f['bend_radius_m'])
                band = LineString(line).buffer(f['width_m']/2, quad_segs=8 if curved else 3, join_style='round')
            else:
                band = Polygon(f['polygon'])
            if not band.is_valid or not f['name'] or band.area <= 0:
                raise ValueError(f"Invalid walk at {district}: {f['name']}")
            if 'bank_clearance_m' in f:
                margin = f['bank_clearance_m']
                if not field['cell_m']/2 <= margin < bank + field['cell_m']:
                    raise ValueError('Unsafe bank margin')
                banks.append(band.difference(wet.buffer(margin)))
                # At the steeper 1933 bank walks, hit every 5 m terrain
                # grid line. A 2 m chord across the crest can put both
                # grass and the Greyhound lane through the paving.
                if ((year == '1893' and margin == field['cell_m'] / 2)
                        or (year == '1933' and margin <= 7)):
                    fine_banks.append(banks[-1])
            kind = f['kind']
            if year == '1893':
                kind = (surface(district) or SURFACES_1893)[kind]
            layers[kind].append(band)
            if f.get('edging') is False:
                plain.append(band)
            if f.get('door_walks') is False:
                aloof.append(band)
            if 'bend_radius_m' in f:
                curved_bands.append(band)
    # A pair of rounded paths can still leave a spike of turf at the fork.
    # Ease only their inside returns, before clipping at water, walls and roads.
    path, promenade = ('gravel', 'macadam') if year == '1893' else ('path', 'promenade')
    if curved_bands:
        layers[path].extend(rounded_forks(curved_bands))
    # Short reconstructed footways at the walls meet the broad mapped avenues.
    # The neighbourhood's sidewalks are plank (Higinbotham's list and the
    # Stony Island massing survey), laid across the walk.
    across = []
    for walk in sidewalks:
        layers['plank' if year == '1893' else promenade].append(walk)
        if year == '1893' and plank_layer(walk) == 'plank_ew':
            across.append(walk)
    # T-4435: the Boy Scouts' tents pitch on the turf; the apron round
    # every other wall stood one of them on a paved square.
    tents = [Polygon(p['pts']) for d in context['fair_districts'] for b in d['buildings']
             if b['id'] == 'scout_camp_1933' for p in b['parts']]
    apron = [w for w in walls if not any(w.equals(t) for t in tents)]
    on_slope = []
    if year == '1933':
        survey = unary_union([piece for pieces in layers.values() for piece in pieces if not any(piece is a for a in aloof)]).intersection(open_ground)
        layers[path].extend(door_walks(year, context, survey, buildings, wet, on_slope))
        layers[path].extend(on_slope)
    layers[path].append(unary_union(apron).buffer(1.8, join_style='mitre', mitre_limit=2))
    # T-4442: a door footway down the bank keeps the bank walks' least margin off the water.
    sloped = unary_union(on_slope).difference(wet.buffer(field['cell_m'] / 2)) if on_slope else Polygon()
    slopes = unary_union([*banks, sloped]).difference(land).intersection(domain)
    shoulders = slopes.difference(buildings.buffer(.03, join_style='mitre')).difference(drives)
    available = set_precision(open_ground.union(shoulders), .01)
    if courts is not None:
        # T-4600: a village court has its own floor, so no walk or wall apron is laid over it.
        available = set_precision(available.difference(courts), .01)
    slopes = set_precision(slopes.buffer(.5), .01)
    tolerance = .018 if curved_bands else .06
    plans = {}
    for kind, pieces in layers.items():
        if pieces:
            plan = set_precision(unary_union(pieces).simplify(tolerance), .01).intersection(available)
            plans[kind] = plan
            available = available.difference(plan)
    # Border only the outside of the joined walks, never stripe across a junction.
    # Plank sidewalks outside the fence have no brick gutter.
    planks = {}
    if 'plank' in plans:
        # Split one plank surface by the boards' direction, so the two
        # halves share their seam exactly and leave no crack between them.
        plank = plans.pop('plank')
        ew = set_precision(plank.intersection(unary_union(across)), .01) if across else Polygon()
        planks = {'plank_ns': set_precision(plank.difference(ew), .01), 'plank_ew': ew}
    whole = unary_union(list(plans.values()))
    if year == '1933':
        trim, fill = ease_fair_edges(whole, available, buildings, drives)
        plans = {k: v.difference(trim) for k, v in plans.items()}
        plans[path] = plans[path].union(fill)
        whole = unary_union(list(plans.values()))
    # T-4634: no brick border round Chrysler's pool; the prints show pale paving up to its coping.
    pool = unary_union([Polygon(p['pts']) for d in context['fair_districts'] for b in d['buildings']
                        if b['id'] == 'chrysler_pool_1933' for p in b['parts']])
    # A fair with no such pool keeps its walks exactly as they were compiled before.
    inner = (whole if pool.is_empty else whole.union(pool)).buffer(-.42, join_style='mitre', mitre_limit=2)
    finishes = {'edging': whole.difference(inner)}
    if plain:
        finishes['edging'] = set_precision(finishes['edging'].difference(unary_union(plain).buffer(.03)), .01)
    border = finishes['edging']
    finishes.update({k: v.intersection(inner) if not plain else v.difference(border) for k, v in plans.items()})
    if year == '1933':
        # The pageant railway has its own bed, ties and rails. Cut the
        # finished paving after edging so there is no brick stripe in
        # the crossing. Leave a 1 cm lap under the bed for grid rounding.
        track = next(b['track'] for d in context['fair_districts']
                     for b in d['buildings'] if b['id'] == 'pageant_stage')
        ballast = LineString(track['axis']).buffer(track['width_m']/2, cap_style='flat')
        inset = set_precision(ballast.buffer(-.01, join_style='mitre'), .01)
        finishes = {k: v.difference(inset) for k, v in finishes.items()}
    finishes.update(planks)
    paved = unary_union([whole, *planks.values()])
    if paved.intersects(wet) or paved.intersection(buildings).area > .01:
        raise ValueError('Paving crossed the bank or a ground-floor wall')
    batches = [paving_batch(k, v, slopes, packed=year == "1933", snap=year == "1933",
                            fine_banks=fine_banks)
               for k, v in finishes.items() if v.area > .02]
    if year == '1893':
        # Trodden earth: crowds' short cuts at the fair's walk corners, and the
        # neighbourhood's service lanes and kitchen dooryards (T-4417).
        beds = unary_union([outline(k, e, n, h, y, w, d).buffer(.3)
                            for k, e, n, h, y, _, w, d in context['fair_furnishings'] if k in BEDS])
        # Nobody's short cut runs through a tree: keep trunks on turf, so the
        # surveyed plate trees stand clear of every walk (check_foreign_approaches_1893).
        trunks = [Point(e, n).buffer(.32 + .3, quad_segs=4)
                  for k, e, n, *_ in context['fair_furnishings'] if k in TRUNKS]
        beds = unary_union([beds, *trunks])
        worn = cut_corners(whole, available, beds)
        lanes = unary_union(list(earth)).intersection(available) if earth else Polygon()
        from midway_yards_1893 import midway_yards, service_verges
        # The same remainder already excludes roads, ground-floor walls and every
        # laid walk. Keep the planted beds and the surveyed trees on turf too.
        # Inset the cut by 3 cm so centimetre snapping cannot overlap an oblique apron.
        yards = unary_union(list(midway_yards())).intersection(available).difference(beds)
        yards = yards.difference(unary_union(list(service_verges()))).buffer(-.03, join_style="mitre")
        worn = set_precision(unary_union([worn, lanes, yards]), .01)
        if worn.intersects(wet) or worn.intersection(buildings).area > .01 or worn.intersection(paved).area > .05:
            raise ValueError('Trodden ground crossed the bank, a wall or a walk')
        batches.append(paving_batch('worn', worn_rim(get_parts(worn)), Polygon()))
    return batches
