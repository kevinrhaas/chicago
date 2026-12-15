"""Lay the exhibition promenades over the dry, level parts of each fair."""
from base64 import b64encode
from shapely import constrained_delaunay_triangles, set_precision, get_parts
from math import acos, atan2, ceil, cos, dist, floor, fsum, pi, sin, tan
from shapely.affinity import rotate
from shapely.geometry import LineString, Polygon, box, shape
from shapely.ops import unary_union
from fair_districts import DIRECTORIES, ROOT, read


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


def surfaces(plan, slopes):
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
        for x in range(floor(x0), ceil(x1), 2):
            for y in range(floor(y0), ceil(y1), 2):
                tile = box(x, y, x+2, y+2)
                if patch.intersects(tile):
                    yield from get_parts(patch.intersection(tile))


def pack_deltas(values, stride):
    """Zigzag and unsigned LEB128. East and north have independent previous values."""
    output = bytearray()
    previous = [0]*stride
    for index, value in enumerate(values):
        lane = index % stride
        delta = value - previous[lane]
        previous[lane] = value
        n = delta*2 if delta >= 0 else -delta*2-1
        while n > 127:
            output.append((n & 127) | 128)
            n >>= 7
        output.append(n)
    return b64encode(output).decode('ascii')


def paving_batch(kind, plan, slopes, packed=False, snap=False):
    # A centimetre grid keeps shared edges coincident. Bake polygons with holes
    # once, so a visitor's phone need not union or triangulate hundreds of walks.
    vertices, faces = {}, []
    for part in surfaces(plan, slopes):
        if part.geom_type != 'Polygon' or part.area < .02:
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


def compile_walks(year, context, water, neighborhood=(), sidewalks=()):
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
    drives = unary_union([LineString([r[:2], r[2:4]]).buffer(b['width_m']/2, cap_style='flat')
                          for b in context['batches'] if b['id'] != 'midway' for r in b['rows']])
    open_ground = land.difference(buildings.buffer(.03, join_style='mitre')).difference(drives)
    layers = {'court': [], 'terrace': [], 'promenade': [], 'path': []}
    banks = []
    curved_bands = []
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
            layers[f['kind']].append(band)
            if 'bend_radius_m' in f:
                curved_bands.append(band)
    # A pair of rounded paths can still leave a spike of turf at the fork.
    # Ease only their inside returns, before clipping at water, walls and roads.
    if curved_bands:
        layers['path'].extend(rounded_forks(curved_bands))
    # Short reconstructed footways at the walls meet the broad mapped avenues.
    layers['promenade'].extend(sidewalks)
    layers['path'].append(unary_union(walls).buffer(1.8, join_style='mitre', mitre_limit=2))
    slopes = unary_union(banks).difference(land).intersection(domain)
    shoulders = slopes.difference(buildings.buffer(.03, join_style='mitre')).difference(drives)
    available = set_precision(open_ground.union(shoulders), .01)
    slopes = set_precision(slopes.buffer(.5), .01)
    tolerance = .018 if curved_bands else .06
    plans = {}
    for kind, pieces in layers.items():
        if pieces:
            plan = set_precision(unary_union(pieces).simplify(tolerance), .01).intersection(available)
            plans[kind] = plan
            available = available.difference(plan)
    # Border only the outside of the joined walks, never stripe across a junction.
    whole = unary_union(list(plans.values()))
    inner = whole.buffer(-.42, join_style='mitre', mitre_limit=2)
    finishes = {'edging': whole.difference(inner)}
    finishes.update({k: v.intersection(inner) for k, v in plans.items()})
    if whole.intersects(wet) or whole.intersection(buildings).area > .01:
        raise ValueError('Paving crossed the bank or a ground-floor wall')
    return [paving_batch(k, v, slopes, packed=year == "1933", snap=year == "1933") for k, v in finishes.items() if v.area > .02]
