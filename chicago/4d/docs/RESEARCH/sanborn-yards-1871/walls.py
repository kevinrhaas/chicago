"""T-4483. Trace the five stable perimeters and retest them as a row and a single building."""
from math import cos, radians, sin
import sys

from shapely.affinity import translate
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

from check import DATA, ROOT, TRACES, SHIFTS, id_of, load, lot_features, sd

sys.path.insert(0, str(ROOT / 'tools'))
from register_sanborn_1868_9 import _coeffs, apply, round_point


# Hand readings on the two SHA-checked full-resolution scans, in original pixels.
# Every group includes four consecutive tracing IDs. The last Centre Place wall
# continues south beyond its neighbor, so the intermediate corner stays in the ring.
WALLS = {
    (15, 608): [(1471, 2062), (1560, 2062), (1560, 2236), (1472, 2238)],
    (6, 247): [(1084, 1393), (1180, 1395), (1179, 1515), (1083, 1513)],
    (6, 251): [(1180, 1395), (1276, 1396), (1276, 1516), (1179, 1515)],
    (6, 255): [(1276, 1396), (1376, 1397), (1375, 1518), (1276, 1516)],
    (6, 259): [(1376, 1397), (1477, 1399), (1476, 1543), (1375, 1541), (1375, 1518)],
}


def project():
    registration = {s['sheet']: s for s in load(TRACES / 'registration.json')['sheets']}
    fits = {6: registration[6]['fit'],
            15: next(a['fit'] for a in registration[15]['areas'] if a['area'] == 'state_congress_peck')}
    sheets = {n: load(TRACES / f'tracings/sheet_{n:02}.json') for n in fits}
    walls = {}
    for (sheet, first), ring in WALLS.items():
        k = _coeffs(fits[sheet])
        scale = sheets[sheet]['rendering']['to_fit_px']
        members = {id_of(sheet, i) for i in range(first, first+4)}
        cells = [b for b in sheets[sheet]['buildings'] if b['id'] in members]
        assert len(cells) == 4 and all(b['construction'] == 'frame' for b in cells)
        assert [b['storeys'] for b in cells if b['storeys']] == [2]
        for b in cells:
            center = Polygon(b['pixel_polygon']).centroid
            assert Polygon(ring).contains(Point(center.x / scale, center.y / scale))
        poly = Polygon([round_point(apply(k, (x*scale, y*scale))) for x, y in ring])
        shifts = {SHIFTS[t] for t in members}
        assert len(shifts) == 1 and poly.is_valid
        walls[first] = translate(poly, *shifts.pop())
    for left, right in [(247, 251), (251, 255), (255, 259)]:
        shared = walls[left].intersection(walls[right])
        assert shared.geom_type == 'LineString' and shared.length > 7
    return walls


def added_features(lots, centers):
    """Add recorded entry walks, runs and the animal shelters omitted by the first screen."""
    names = {v: k for k, v in lots['item_kinds'].items()}
    grounds = {v: k for k, v in lots['ground_kinds'].items()}
    sizes = {'cowshed': (3.6, 3.0), 'pigpen': (3.0, 2.4), 'coop': (1.8, 1.4),
             'rear_cottage': (7.3, 5.5), 'shanty': (4.9, 3.7)}
    for lid, e, n, bearing, *_, fences, items, ground in lots['lots']:
        if all(abs(e-x) > 100 or abs(n-y) > 100 for x, y in centers):
            continue
        c, s = cos(radians(bearing)), sin(radians(bearing))

        def rect(x, y, w, d, yaw=0):
            return sd.footprint(dict(e=e+(c*x+s*y)/10, n=n+(c*y-s*x)/10,
                                     width_m=w, depth_m=d, bearing_deg=bearing+15*yaw))

        for kind, x, y, yaw, var in zip(*[iter(items)]*5):
            name = names[kind]
            if name in sizes:
                yield name, lid, rect(x, y, *sizes[name], yaw)
            if name == 'woodpile':
                yield name, lid, rect(x, y, var/10, .9, yaw)
        for kind, x, y, w, d in zip(*[iter(ground)]*5):
            name = grounds[kind]
            if name in ('walk_plank', 'walk_flag', 'run'):
                yield name, lid, rect(x, y, w/10, d/10)


def obstacles(city, lots, walls):
    centers = [p.centroid.coords[0] for p in walls.values()]
    yield from lot_features(lots, centers)
    yield from added_features(lots, centers)
    for b in city['buildings']:
        if any(abs(b['e']-x) < 80 and abs(b['n']-y) < 80 for x, y in centers):
            yield 'building', b['id'], sd.footprint(b)
    for sheet in (6, 15):
        bounds = unary_union([walls[i] for n, i in WALLS if n == sheet]).bounds
        ways = sd.Ways(city['walk_surfaces'], city['walk_decks'], bounds)
        for kind in sorted(set(ways.kinds)):
            yield kind, 'street', unary_union([p for p, tag in zip(ways.polys, ways.kinds) if kind == tag])


def hits(p, features):
    for kind, lid, feature in features:
        if not p.intersects(feature):
            continue
        contact = p.intersection(feature)
        value = contact.length if kind == 'fence' else contact.area
        if value > .05:
            yield kind, lid, value


def test(walls, features):
    occupied = unary_union([p for kind, _, p in features if kind == 'building'])
    state_overlap = occupied.intersection(walls[608]).area
    print('State overlap, unique m²', round(state_overlap, 2))
    assert occupied.covers(walls[608]), state_overlap
    for i, p in walls.items():
        print(i, 'ring EN', list(p.exterior.coords)[:-1], 'area', round(p.area, 2))
        for kind, lid, value in hits(p, features):
            print('  ', kind, lid, round(value, 2))
    for label, ids in [('State', [608]), ('Centre', [247, 251, 255, 259])]:
        area = unary_union([walls[i] for i in ids])
        near = [f for f in features if f[2].intersects(area.buffer(2))]
        # A common displacement preserves the party walls and keeps the public way fixed.
        for i in ids:
            south = translate(walls[i], 0, -.5)
            print(i, 'half metre south', sorted({kind for kind, _, _ in hits(south, near)}))
        clear = {i: 0 for i in ids}
        compatible = {i: 0 for i in ids}
        row_clear = 0
        for east in range(-10, 11):
            for north in range(-10, 11):
                blocked = False
                for i in ids:
                    q = translate(walls[i], east/10, north/10)
                    if next(hits(q, near), None):
                        blocked = True
                    else:
                        clear[i] += 1
                        if all(j == i or q.intersection(walls[j]).area <= .05 for j in ids):
                            compatible[i] += 1
                if not blocked:
                    row_clear += 1
        print(label, 'clear trials of 441', row_clear, 'individual', clear)
        print(label, 'individual and clear of unmoved neighbors', compatible)
        assert row_clear == 0 and not any(compatible.values()), (label, row_clear, compatible)
        assert clear == {i: 81 if i == 251 else 0 for i in ids}, clear


def diagram(walls, features):
    """Scale both clipped plans equally. Labels use the first of four fragment numbers."""
    from shapely.geometry import box

    colors = {'building': '#90a0b0', 'walk': '#c9def0', 'walk_plank': '#14887d',
              'fence': '#663490', 'privy': '#df9c2e', 'cowshed': '#df9c2e', 'woodpile': '#df9c2e'}
    svg = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1220 618" width="1220" height="618">',
           '<title>Five measured stable perimeters over the reconstructed October 8, 1871 lots</title>',
           '<rect width="1220" height="618" fill="white"/>',
           '<g font-family="DejaVu Sans,sans-serif" fill="#22364c">']

    def text(x, y, label, size=17):
        svg.append(f'<text x="{x}" y="{y}" font-size="{size}">{label}</text>')

    text(24, 38, '1868–69 stable walls over the October 8, 1871 reconstruction', 24)
    text(906, 38, 'North ↑')
    svg.append('<path d="M1022 35v-5h110v5" fill="none" stroke="#22364c" stroke-width="2"/>')
    text(1142, 38, '5 m')
    for left, title, x0, y1, width, ids in [
        (24, 'Sheet 15 · State', 895, -1257, 16, [608]),
        (404, 'Sheet 6 · Centre Place', -738, -332, 36, [247, 251, 255, 259]),
    ]:
        text(left, 82, title, 20)
        window = box(x0, y1-18, x0+width, y1)
        svg.append(f'<g transform="translate({left} 99)">')
        svg.append(f'<rect width="{width*22}" height="396" fill="#f9f4e9"/>')

        def draw(geom, fill, stroke, weight):
            if geom.is_empty:
                return
            if geom.geom_type in ('LineString', 'Polygon'):
                poly = geom.geom_type == 'Polygon'
                pts = geom.exterior.coords if poly else geom.coords
                d = 'M'+' '.join(f'{(x-x0)*22:.1f},{(y1-y)*22:.1f}' for x, y in pts)
                if poly:
                    d += 'Z'
                svg.append(f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{weight}"/>')
            else:
                for part in getattr(geom, 'geoms', []):
                    draw(part, fill, stroke, weight)

        for kind, color in colors.items():
            for tag, _, p in features:
                if tag == kind and kind != 'fence' and p.intersects(window):
                    draw(p.intersection(window), color, 'white', 1)
        for i in ids:
            p = walls[i]
            draw(p, 'none', '#c92926', 3)
            x, y = (p.centroid.x-x0)*22, (y1-p.centroid.y)*22
            x -= {608: 62, 247: 32}.get(i, 0)
            svg.append(f'<rect x="{x-28:.1f}" y="{y-14:.1f}" width="56" height="28" fill="white"/>')
            text(round(x-22), round(y+6), f'{i:04}')
        svg.append('<g stroke-dasharray="9 5">')
        for kind, _, p in features:
            if kind == 'fence' and p.intersects(window):
                draw(p.intersection(window), 'none', colors['fence'], 4)
        svg.append('</g></g>')
    key = [('Stable wall', '#c92926'), ('Town building', colors['building']), ('Sidewalk', colors['walk']),
           ('Plank walk', colors['walk_plank']), ('Fence', colors['fence']), ('Yard structures and wood', colors['privy'])]
    for x, (label, color) in zip([24, 204, 415, 574, 746, 882], key):
        svg.append(f'<rect x="{x}" y="530" width="18" height="18" fill="{color}"/>')
        text(x+27, 545, label)
    text(24, 588, 'Numbers identify the first trace inside each X. The comparison shows the fitted walls before any clearance test.')
    return '\n'.join(svg + ['</g></svg>', ''])


if __name__ == '__main__':
    city = load(DATA / 'context/1871.json')
    lots = load(DATA / 'lots/1871.json')
    assert city['target_date'] == lots['target_date'] == '1871-10-08'
    walls = project()
    features = list(obstacles(city, lots, walls))
    if sys.argv[1:] == ['--svg']:
        sys.stdout.write(diagram(walls, features))
    else:
        test(walls, features)
