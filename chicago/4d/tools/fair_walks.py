"""Lay the exhibition promenades over the dry, level parts of each fair."""
from shapely import constrained_delaunay_triangles, set_precision, get_parts
from math import floor, ceil
from shapely.affinity import rotate
from shapely.geometry import LineString, Polygon, box, shape
from shapely.ops import unary_union
from fair_districts import DIRECTORIES, ROOT, read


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


def paving_batch(kind, plan, slopes):
    # A centimetre grid keeps shared edges coincident. Bake polygons with holes
    # once, so a visitor's phone need not union or triangulate hundreds of walks.
    vertices, faces = {}, []
    for part in surfaces(plan, slopes):
        if part.geom_type != 'Polygon' or part.area < .02:
            continue
        for tri in get_parts(constrained_delaunay_triangles(part)):
            points = list(tri.exterior.coords)[:3]
            if not tri.exterior.is_ccw:
                points.reverse()
            for e, n in points:
                p = (round(e * 100), round(n * 100))
                faces.append(vertices.setdefault(p, len(vertices)))
    # Keep the generated context compact even in an indented JSON document.
    return {"finish": kind, "area_m2": round(plan.area, 1),
            "en_cm": ' '.join(f'{e} {n}' for e, n in vertices),
            "triangles": ' '.join(map(str, faces))}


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
    for district in DIRECTORIES[year]:
        survey = read(sources / (district + '-walks.json'))
        if not survey['features'] or not survey['notes']:
            raise ValueError(f'Missing walks or survey notes at {district}')
        for f in survey['features']:
            if 'line' in f:
                band = LineString(f['line']).buffer(f['width_m']/2, quad_segs=3, join_style='round')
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
    # Short reconstructed footways at the walls meet the broad mapped avenues.
    layers['promenade'].extend(sidewalks)
    layers['path'].append(unary_union(walls).buffer(1.8, join_style='mitre', mitre_limit=2))
    slopes = unary_union(banks).difference(land).intersection(domain)
    shoulders = slopes.difference(buildings.buffer(.03, join_style='mitre')).difference(drives)
    available = set_precision(open_ground.union(shoulders), .01)
    slopes = set_precision(slopes.buffer(.5), .01)
    plans = {}
    for kind, pieces in layers.items():
        if pieces:
            plan = set_precision(unary_union(pieces).simplify(.06), .01).intersection(available)
            plans[kind] = plan
            available = available.difference(plan)
    # Border only the outside of the joined walks, never stripe across a junction.
    whole = unary_union(list(plans.values()))
    inner = whole.buffer(-.42, join_style='mitre', mitre_limit=2)
    finishes = {'edging': whole.difference(inner)}
    finishes.update({k: v.intersection(inner) for k, v in plans.items()})
    if whole.intersects(wet) or whole.intersection(buildings).area > .01:
        raise ValueError('Paving crossed the bank or a ground-floor wall')
    return [paving_batch(k, v, slopes) for k, v in finishes.items() if v.area > .02]
