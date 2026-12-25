"""T-4608. Planting between the halls of the 1933 fair: borders at the foot of the walls,
hedges round the lawns, and shrub groups with young trees on them.

The Official Guide (p. 78) describes "twenty acres of smooth, hedge-bordered lawn studded with
green and flowering shrubs" and no picture on file gives a plan of it. The register
(data/traces/fairgrounds/1933/grounds-details.json) names the fronts and lawns that get it and
the picture each rests on. This module finds the room: a border stands on the strip at the foot
of a wall only where lawn, not a walk, lies beyond it, and never before a door, a stand a
visitor is set down on, or anything already placed. So a hall that is redrawn, or a walk that is
laid, moves the planting and does not break the compile.
"""
from base64 import b64decode
from math import atan2, ceil, cos, degrees, dist, floor, fsum, hypot, pi, sin

from shapely import STRtree
from shapely.affinity import rotate
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from shapely.prepared import prep

from fair_districts import ROOT, read
from fair_planting import outline

BORDER_IN = .14      # the soil starts this far off the wall
STEP = .5            # stations along a wall
CHORD = 2.5          # a round wall's border is laid in chords this long
LONGEST = 12.        # one border record


def unpack(text, stride):
    """The inverse of pack_paving.pack_deltas."""
    out, last, lane, n, shift = [], [0] * stride, 0, 0, 0
    for byte in b64decode(text):
        n |= (byte & 127) << shift
        shift += 7
        if byte & 128:
            continue
        last[lane] += (n >> 1) ^ -(n & 1)
        out.append(last[lane])
        lane, n, shift = (lane + 1) % stride, 0, 0
    return out


def paving(walks):
    tris = []
    for walk in walks:
        flat = unpack(walk['delta_cm'], 2)
        pts = [(flat[i] / 100, flat[i + 1] / 100) for i in range(0, len(flat), 2)]
        ids = unpack(walk['delta_triangles'], 1)
        tris += [Polygon([pts[a] for a in ids[i:i + 3]]) for i in range(0, len(ids), 3)]
    return unary_union([t.buffer(.006, join_style='mitre') for t in tris if t.area > 1e-6])


def chance(*seed):
    """A repeatable 0..1 from a place, so the compile gives the same garden every time."""
    # fsum, not sum: Python 3.12 changed how sum() adds floats, and this hash turns a last-bit
    # difference into another garden, so 3.11 and 3.13 disagreed about the same compile (T-4637).
    x = sin(fsum(v * k for v, k in zip(seed, (12.9898, 78.233, 37.719)))) * 43758.5453
    return x - floor(x)


def row(kind, e, n, h, yaw, color=None, w=0, d=0):
    return [kind, round(e, 2), round(n, 2), round(h, 2), round(yaw % 360, 2), color, round(w, 2), round(d, 2)]


def rect(e, n, yaw, w, d):
    return rotate(box(e - w / 2, n - d / 2, e + w / 2, n + d / 2), -yaw)


class Ground:
    """What is built, paved, wet or taken."""

    def __init__(self, context, water, survey):
        self.parts = {}
        walls = [Polygon(p['pts']) for p in context['fair_landmark']['footprints']]
        self.doors = []
        for district in context['fair_districts']:
            for b in district['buildings']:
                parts = [p for p in b['parts'] if not p.get('base_m')]
                self.parts[b['id']] = [Polygon(p['pts']) for p in parts]
                walls += [Polygon(p['pts']) for p in b['parts']]
        for m in context.get('background_massing', {}).get('masses', []):
            walls.append(rect(m['e'], m['n'], m['bearing_deg'], m['w'], m['d']))
        self.walls = unary_union(walls)
        from fair_walks import road_plans
        roads = unary_union([p for b in context['batches'] if b['id'] != 'midway' for p in road_plans(b)])
        paved = paving(context['fair_walks'])
        # Every wall has a 1.8 m strip of paving at its foot (fair_walks.compile_walks). The
        # borders stand on that strip; only a walk that reaches past it keeps them off.
        self.walks = unary_union([paved.difference(self.walls.buffer(1.88, join_style='mitre', mitre_limit=2)).buffer(-.05).buffer(.05),
                                  roads])
        self.paved = unary_union([paved, roads])
        self.wet = unary_union([shape(f['geometry']) for f in water['features']])
        field = read(ROOT / 'data/terrain/epochs' / context['terrain_epoch'] / 'heightfield.json')
        bank = read(ROOT / 'data/terrain/epochs' / context['terrain_epoch'] / 'terrain_spec.json')
        self.bank = self.wet.buffer(bank['reconstruction']['bank_transition_m'] + field['cell_m'], quad_segs=4)
        taken = []
        for kind, e, n, h, yaw, _, w, d in context['fair_furnishings']:
            shade = {'elm': 1.2, 'deciduous': 1.0, 'poplar': .7}.get(kind, .35)
            taken.append(outline(kind, e, n, h, yaw, w, d).buffer(shade))
        for post in context.get('fair_directions', []):
            taken.append(Point(post['e'], post['n']).buffer(1))
        scene = read(ROOT / 'data/scenes/1933.json')
        stands = [(a['local_e'], a['local_n']) for a in [scene['spawn'], *scene['anchors']]]
        self.views = []
        for e, n, yaw in survey['stands']:
            stands.append((e, n))
            a = yaw * pi / 180
            self.views.append(LineString([(e, n), (e + 45 * sin(a), n + 45 * cos(a))]))
        for e, n in survey.get('doors', []):
            taken.append(Point(e, n).buffer(1.9))
        for e, n, r in survey.get('clear', []):
            taken.append(Point(e, n).buffer(r))
        self.taken = taken + [Point(p).buffer(3.4) for p in stands]
        self.sight = unary_union([v.buffer(3.2) for v in self.views])

    def free(self, foot):
        tree = getattr(self, '_tree', None)
        if tree is None or self._n != len(self.taken):
            tree = self._tree = STRtree(self.taken)
            self._n = len(self.taken)
        return not any(self.taken[i].intersects(foot) for i in tree.query(foot))


def wall_runs(ground, building, depth):
    """Straight runs [(e, n) wall point, bearing out, length] at the foot of one building."""
    own = unary_union([p.buffer(.06, join_style='mitre') for p in ground.parts[building]])
    here = box(*own.bounds).buffer(6)
    others, walks, wet = (prep(g.intersection(here)) for g in (ground.walls, ground.walks, ground.bank))
    near_doors = [Point(p) for part in ground.parts[building] for p in door_points(part)]
    runs = []
    for shell in getattr(own, 'geoms', [own]):
        pts = list(orient(shell).exterior.coords)
        run = None
        for a, b in zip(pts, pts[1:]):
            length = dist(a, b)
            if length < .05:
                continue
            u = ((b[0] - a[0]) / length, (b[1] - a[1]) / length)
            out = (u[1], -u[0])
            bearing = degrees(atan2(*out))
            count = max(1, round(length / STEP))
            step = length / count
            for i in range(count):
                x = (i + .5) * step
                p = (a[0] + u[0] * x, a[1] + u[1] * x)
                foot = Polygon([(p[0] + u[0] * s + out[0] * r, p[1] + u[1] * s + out[1] * r)
                                for s, r in ((-step / 2, BORDER_IN), (step / 2, BORDER_IN),
                                             (step / 2, BORDER_IN + depth), (-step / 2, BORDER_IN + depth))])
                beyond = [Point(p[0] + out[0] * r, p[1] + out[1] * r) for r in (2.05, 2.3)]
                clear = (not others.intersects(foot) and not wet.intersects(foot) and not walks.intersects(foot)
                         and not any(walks.intersects(q) or others.intersects(q) for q in beyond)
                         and all(Point(p).distance(q) > 1.9 for q in near_doors) and ground.free(foot))
                turned = run and abs((bearing - run['bearing'] + 180) % 360 - 180) > (11 if length < CHORD else 1)
                full = run and run['length'] + step > (CHORD if length < CHORD else LONGEST)
                if run and (not clear or turned or full or dist(run['end'], (a[0] + u[0] * (x - step / 2), a[1] + u[1] * (x - step / 2))) > .3):
                    runs.append(run)
                    run = None
                if clear:
                    if run is None:
                        run = {'start': (a[0] + u[0] * (x - step / 2), a[1] + u[1] * (x - step / 2)),
                               'bearing': bearing, 'length': 0}
                    run['end'] = (a[0] + u[0] * (x + step / 2), a[1] + u[1] * (x + step / 2))
                    run['length'] = dist(run['start'], run['end'])
        if run:
            runs.append(run)
    return [r for r in runs if r['length'] >= 1.6]


def door_points(part):
    """The district renderer puts a plain hall's door in the middle bay of each long face."""
    pts = list(orient(part).exterior.coords)[:-1]
    out = []
    for a, b in zip(pts, pts[1:] + pts[:1]):
        length = dist(a, b)
        if length <= 6:
            continue
        bays = min(32, max(1, round(length / 4.5)))
        f = (bays // 2 + .5) / bays
        out.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f))
        out.append(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2))
    return out


def uprights(run, yaw, height, depth, stood):
    """Narrow evergreens in a border, either side of the openings the guide's pictures frame so."""
    (e, n), (x, y) = run['start'], run['end']
    length = dist((e, n), (x, y))
    out = []
    if length < 4.5:
        return out
    a = yaw * pi / 180
    for f in (.7 / length, 1 - .7 / length):
        p = (e + (x - e) * f + sin(a) * (BORDER_IN + depth * .5), n + (y - n) * f + cos(a) * (BORDER_IN + depth * .5))
        if all(dist(p, q) > 15 for q in stood):
            stood.append(p)
            out.append(row('conifer', *p, height * (.86 + .28 * chance(*p)), 0))
    return out


def borders(ground, survey):
    out = []
    for item in survey['fronts']:
        depth, h, stood = item.get('depth', 1.3), item['height'], []
        for run in wall_runs(ground, item['id'], depth):
            (e, n), (x, y) = run['start'], run['end']
            # Square to the chord, so a round wall's short pieces meet each other.
            length = dist((e, n), (x, y))
            nx, ny = (y - n) / length, -(x - e) / length
            yaw = degrees(atan2(nx, ny))
            mid = BORDER_IN + depth / 2
            E, N = (e + x) / 2 + nx * mid, (n + y) / 2 + ny * mid
            foot = rect(E, N, yaw, run['length'], depth)
            color = item.get('color')
            if item.get('style') == 'clipped':
                out.append(row('hedge', E, N, h, yaw, None, run['length'], depth))
            else:
                out.append(row('border', E, N, h * (.92 + .16 * chance(E, N)), yaw, color, run['length'], depth))
            ground.taken.append(foot)
            if item.get('upright'):
                out += uprights(run, yaw, item['upright'], depth, stood)
    return out


def gardens(ground, survey):
    """Beds and seats set out by hand in the register, each on open grass."""
    out = []
    for garden in survey.get('gardens', []):
        for kind, e, n, h, yaw, color, w, d in garden['sites']:
            foot = outline(kind, e, n, h, yaw, w, d)
            if ground.paved.intersects(foot) or ground.walls.intersects(foot) or not ground.free(foot):
                raise ValueError(f"{garden['name']}: {kind} at {e}, {n} is not on open grass")
            out.append(row(kind, e, n, h, yaw, color, w, d))
        for kind, e, n, h, yaw, _, w, d in garden['sites']:
            ground.taken.append(outline(kind, e, n, h, yaw, w, d).buffer(1.3))
    return out


def edge_runs(line, ground, allowed):
    """Straight lengths of a lawn's edge, broken for the ways onto the grass."""
    runs, since = [], 0
    pts = list(line.coords)
    run = None
    for a, b in zip(pts, pts[1:]):
        length = dist(a, b)
        if length < .02:
            continue
        u = ((b[0] - a[0]) / length, (b[1] - a[1]) / length)
        count = max(1, round(length / STEP))
        for i in range(count):
            p, q = ((a[0] + u[0] * length * k / count, a[1] + u[1] * length * k / count) for k in (i, i + 1))
            piece = LineString([p, q])
            heading = degrees(atan2(u[0], u[1]))
            since += length / count
            opening = since % 17.5 > 13.6
            good = not opening and allowed.contains(piece) and ground.free(piece.buffer(.42))
            if run and (not good or abs((heading - run[2] + 180) % 360 - 180) > (5 if length > 3 else 9) or dist(run[0], q) > 14):
                runs.append(run)
                run = None
            if good:
                run = (run[0], q, run[2]) if run else (p, q, heading)
    if run:
        runs.append(run)
    return [r for r in runs if dist(r[0], r[1]) >= 4]


def lawns(ground, survey):
    out, groups = [], []
    for zone in survey['lawns']:
        around = Point(zone['e'], zone['n']).buffer(zone['radius_m'])
        here = around.buffer(4)
        walks, sight = ground.walks.intersection(here), ground.sight.intersection(here)
        grass = around.difference(unary_union([ground.paved.intersection(here), ground.bank.intersection(here),
                                               ground.walls.intersection(here).buffer(2.3)]))
        grass = grass.buffer(-1.6).buffer(1.6)
        for lawn in sorted((g for g in getattr(grass, 'geoms', [grass]) if g.area > zone.get('least_m2', 160)),
                           key=lambda g: g.bounds):
            if zone.get('hedge'):
                walkside = walks.buffer(1.5)
                inner = lawn.buffer(-.75, join_style='mitre')
                allowed = prep(walkside.intersection(around.buffer(-1.2)).difference(sight))
                for part in getattr(inner, 'geoms', [inner]):
                    if part.is_empty:
                        continue
                    for ring in [part.exterior, *part.interiors]:
                        for p, q, _ in edge_runs(ring.simplify(.04), ground, allowed):
                            length = dist(p, q)
                            yaw = degrees(atan2((q[1] - p[1]) / length, -(q[0] - p[0]) / length))
                            e, n = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2
                            foot = rect(e, n, yaw, length, .62)
                            if not ground.free(foot):
                                continue
                            out.append(row('hedge', e, n, zone['hedge'], yaw, None, length, .62))
                            ground.taken.append(foot)
            room = lawn.buffer(-2.9)
            x0, y0, x1, y1 = lawn.bounds
            left = zone.get('groups', 0)
            sites = [(x0 + (i + chance(i, j, 1)) * 6, y0 + (j + chance(i, j, 2)) * 6)
                     for i in range(ceil((x1 - x0) / 6)) for j in range(ceil((y1 - y0) / 6))]
            for e, n in sorted(sites, key=lambda p: chance(*p, 3)):
                foot = Point(e, n).buffer(2.1)
                if not left or room.is_empty or not room.contains(Point(e, n)) or sight.intersects(foot):
                    continue
                if not ground.free(foot.buffer(.8)) or any(hypot(e - a, n - b) < 13 for a, b in groups):
                    continue
                left -= 1
                groups.append((e, n))
                pick, turn = chance(e, n, 4), 2 * pi * chance(e, n, 5)
                if pick < .45:
                    kind = 'elm' if chance(e, n, 6) < .3 else 'deciduous'
                    out.append(row(kind, e, n, 6.4 + 3 * chance(e, n, 7), 0))
                    around_it, reach = 3, 1.35
                elif pick < .8:
                    out.append(row('shrub', e, n, 1.35 + .35 * chance(e, n, 7), 0))
                    around_it, reach = 3, 1.15
                else:
                    out.append(row('flowerbed', e, n, .42, degrees(turn), zone.get('color', '#d9704f'), 3.4, 1.5))
                    around_it = reach = 0
                for k in range(around_it):
                    a = turn + 2 * pi * k / around_it + .5 * chance(e, n, k)
                    out.append(row('shrub', e + reach * cos(a), n + reach * sin(a), .72 + .5 * chance(e, n, 8 + k), 0))
                ground.taken.append(foot)
    return out


def compile_grounds(context, water):
    """Add the planting to the furnishings, after everything else has been placed."""
    survey = read(ROOT / 'data/traces/fairgrounds/1933/grounds-details.json')
    for source in survey['source_ids']:
        if not (ROOT / 'data/sources' / (source + '.json')).is_file():
            raise ValueError(f'Missing planting source {source}')
    ground = Ground(context, water, survey)
    unknown = {f['id'] for f in survey['fronts']} - set(ground.parts)
    if unknown:
        raise ValueError(f'Planting named for a building that is not there: {sorted(unknown)}')
    rows = borders(ground, survey) + gardens(ground, survey) + lawns(ground, survey)
    context['fair_furnishings'].extend(rows)
    return rows
