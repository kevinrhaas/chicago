"""Reconstruct the July groves, flowering borders and wet margins of Wooded Island."""
from math import atan2, cos, degrees, hypot, sin, tau
from random import Random

from shapely.geometry import LineString, Point, Polygon, shape
from shapely.ops import unary_union
from shapely.prepared import prep

from fair_districts import ROOT, read
from fair_planting import outline

TRACES = ROOT / 'data/traces/fairgrounds/1893'


def garden_plan(context, water):
    """Use the dry ring containing the island stop, independent of ring order."""
    scene = read(ROOT / 'data/scenes/1893.json')
    anchor = next(a for a in scene['anchors'] if a['id'] == 'wooded_island')
    stop = Point(anchor['local_e'], anchor['local_n'])
    island, = (Polygon(ring) for f in water['features']
               for ring in shape(f['geometry']).interiors if Polygon(ring).contains(stop))
    plan = read(TRACES / 'wooded-island.json')
    # Reserve the full width of even the unpaved tails of the landing paths.
    keep = [stop.buffer(6)]
    keep.extend(LineString(line).buffer(4) for line in plan['approaches'])
    for path in read(TRACES / 'north-walks.json')['features']:
        band = (Polygon(path['polygon']) if 'polygon' in path else
                LineString(path['line']).buffer(path['width_m']/2))
        if island.intersects(band):
            keep.append(band)
    for district in context['fair_districts']:
        for building in district['buildings']:
            for part in building['parts']:
                wall = Polygon(part['pts'])
                if island.intersects(wall):
                    keep.append(wall.buffer(2.5))
    views = unary_union([LineString(line).buffer(6) for line in plan['views']])
    return island, unary_union(keep), views


def island_planting(context, water):
    island, clear, views = garden_plan(context, water)
    bank = island.exterior
    # Only the flexible shoreline plants go on the sloping apron. The beds
    # are rigid, so their entire footprint must sit on the level upper ground.
    spec = read(ROOT / 'data/terrain/epochs' / context['terrain_epoch'] / 'terrain_spec.json')
    level = spec['reconstruction']['bank_transition_m'] + spec['grid']['cell_m']
    beds, trees, roots = [], [], []
    for kind, e, n, h, yaw, _, w, d in context['fair_furnishings']:
        if not island.contains(Point(e, n)):
            continue
        if kind == 'flowerbed':
            beds.append(outline(kind, e, n, h, yaw, w, d))
        if kind == 'deciduous':
            trees.append((e, n, h))
        roots.append((e, n, h*.55 if kind == 'shrub' else .55))
    garden = prep(island.difference(unary_union([clear, *beds])))
    rng = Random(18930701)
    rows = []

    def place(kind, e, n, h, yaw, tint=None):
        e, n, h = round(e, 2), round(n, 2), round(h, 2)
        p = Point(e, n)
        margin = bank.distance(p)
        tree = kind == 'deciduous'
        fringe = kind in ('willow', 'rush')
        w, d = (4.8, 2.1) if kind == 'flowerbed' else (0, 0)
        span = 1 if tree else (1.18 if fringe else .9)*h
        foot = outline(kind, e, n, h, yaw, w, d) if w else p.buffer(span)
        # Only the root must stay dry at the lagoon. Foliage may
        # project over the water, but never across a walking route.
        if fringe:
            if not island.contains(p) or margin < .58 or clear.distance(p) < span+.32:
                return
        elif not garden.contains(foot.buffer(.32)):
            return
        if h > 1.4 and views.intersects(foot):
            return
        if not fringe and margin < level + (2.8 if w else 0):
            return
        if tree and any(hypot(e-x, n-y) < .30*(h+height) for x, y, height in trees):
            return
        radius = 2.7 if w else .6 if tree else h*(.28 if fringe else .39)
        if any((e-x)**2+(n-y)**2 < (r+radius)**2 for x, y, r in roots):
            return
        rows.append([kind, e, n, h, yaw, tint, w, d])
        roots.append((e, n, radius))
        if tree:
            trees.append((e, n, h))

    # Alternate open water views with irregular thickets. Use the inward
    # normal on either winding of the shore. The willow shoots lean out.
    sign = 1 if bank.is_ccw else -1
    s = 0
    while s < bank.length:
        run = rng.uniform(8, 26)
        for kind, step, inset, height in [('willow', 1.95, (1.95, 5.7), (1.45, 3.4)),
                                          ('rush', .77, (.64, 1.88), (.79, 1.48))]:
            for j in range(int(run / step)):
                t = s + (j+rng.random()) * step
                p = bank.interpolate(t)
                q = bank.interpolate(t+1)
                a = atan2(q.y-p.y, q.x-p.x) + sign*tau/4
                offset = rng.uniform(*inset)
                place(kind, p.x+offset*cos(a), p.y+offset*sin(a), rng.uniform(*height),
                      round(180-degrees(a)+rng.uniform(-28, 28)) % 360)
        s += run + rng.uniform(3, 15)

    # Irregular groves and understory, leaving the meadow open between them.
    rng = Random(1893)
    west, south, east, north = island.bounds
    for _ in range(145):
        e, n = rng.uniform(west, east), rng.uniform(south, north)
        if not garden.contains(Point(e, n)):
            continue
        for j in range(7):
            a = j * 2.4
            r = rng.uniform(1, 10)
            tree = j < 2
            place('deciduous' if tree else 'shrub', e+r*cos(a), n+r*sin(a),
                  rng.uniform(9.5, 15) if tree else rng.uniform(.7, 2.15), rng.randrange(360))

    # Follow the turns of the garden walks with short sweeps of seasonal colour.
    for path in read(TRACES / 'north-walks.json')['features']:
        if path['name'] not in {'Island north garden loop', 'Island central meadow circuit',
                                'Island southern flower circuit', 'Island west garden walk'}:
            continue
        line = LineString(path['line'])
        for i in range(0, int(line.length)-6, 9):
            p, q = line.interpolate(i), line.interpolate(i+6)
            a = atan2(q.y-p.y, q.x-p.x)
            step = rng.choice([-1, 1])*(path['width_m']/2 + 2)
            place('flowerbed', (p.x+q.x)/2-step*sin(a), (p.y+q.y)/2+step*cos(a),
                  rng.uniform(.44, .72), round(-degrees(a)) % 360,
                  rng.choice(['#f6d693', '#d18697', '#a985be', '#efead5']))
    return rows


# T-4417. Olmsted to the American Institute of Architects (1893): the lagoon
# shores were to carry "willows, chiefly of the shrubby sorts" and "flags,
# cat-tails, rushes"; "Altogether, we have planted on the shores of the
# lagoons one hundred thousand small willows". Only the island had them in
# the model. These rough boxes take in the natural banks of North Pond, the
# Lagoon and South Pond. The Grand Basin, the canals and the lake keep their
# formal or open edges. Clumps, runs and gaps are reconstructions
# (L-1893-lagoon-banks-4417).
BANK_ZONES = [
    [(4190, -10750), (4625, -10750), (4625, -11120), (4190, -11120)],    # North Pond
    [(4355, -11075), (4720, -11075), (4720, -11800), (4355, -11800)],    # the Lagoon
    [(5255, -12075), (5475, -12075), (5475, -12475), (5255, -12475)],    # South Pond
]
CROSSINGS = ROOT / 'renderers/web/js'


def bridge_ends():
    import re
    ends = []
    for name in ('island-crossings-1893.js', 'fair-crossings-1893.js'):
        text = (CROSSINGS / name).read_text()
        for a, b in re.findall(r'a: \[([-\d., ]+)\], b: \[([-\d., ]+)\]', text):
            ends.extend(tuple(map(float, p.split(','))) for p in (a, b))
    return ends


def crossing_bands():
    """Each island bridge's deck line at its full width, as the island test
    measures it (a plant's spread must clear half the width)."""
    import re
    text = (CROSSINGS / 'island-crossings-1893.js').read_text()
    return [(LineString([tuple(map(float, a.split(','))), tuple(map(float, b.split(',')))]), float(w))
            for a, b, w in re.findall(r'a: \[([-\d., ]+)\], b: \[([-\d., ]+)\],\s*width: ([\d.]+)', text)]


def lagoon_banks(context, water, planted, survey=None):
    if survey is not None:
        # Plant round the surveyed shore, then plant again only where the photographs moved it.
        wet, drawn = (unary_union([shape(f['geometry']) for f in w['features']]) for w in (water, survey))
        moved = prep(wet.symmetric_difference(drawn).buffer(6))
        rows = [r for r in lagoon_banks(context, survey, planted) if not moved.contains(Point(r[1], r[2]))]
        return rows + [r for r in lagoon_banks(context, water, [*planted, *rows]) if moved.contains(Point(r[1], r[2]))]
    wet = unary_union([shape(f['geometry']) for f in water['features']])
    scene = read(ROOT / 'data/scenes/1893.json')
    anchor = next(a for a in scene['anchors'] if a['id'] == 'wooded_island')
    stop = Point(anchor['local_e'], anchor['local_n'])
    zones = prep(unary_union([Polygon(z) for z in BANK_ZONES]))
    keep = [Point(s['local_e'], s['local_n']).buffer(6) for s in [scene['spawn'], *scene['anchors']]]
    for district in ('honor', 'north', 'midway'):
        for path in read(TRACES / f'{district}-walks.json')['features']:
            keep.append(Polygon(path['polygon']) if 'polygon' in path else
                        LineString(path['line']).buffer(path['width_m']/2))
    for d in context['fair_districts']:
        for building in d['buildings']:
            keep.extend(Polygon(p['pts']).buffer(2.5) for p in building['parts'])
    keep.extend(Polygon(p['pts']).buffer(2.5) for p in context['fair_landmark']['footprints'])
    keep.extend(Point(e, n).buffer(7) for e, n in bridge_ends())
    keep.extend(Point(b['e'], b['n']).buffer(16) for b in context['fair_boats'])
    keep.extend(outline(k, e, n, h, y, w, d).buffer(.4) for k, e, n, h, y, _, w, d in context['fair_furnishings']
                if k not in ('deciduous', 'shrub', 'willow', 'rush'))
    clear = prep(unary_union(keep))
    roots = [(e, n, h*(.28 if k in ('willow', 'rush') else .39)) for k, e, n, h, *_ in planted
             if k in ('deciduous', 'shrub', 'willow', 'rush')]
    near = {}
    for e, n, r in roots:
        near.setdefault((int(e//10), int(n//10)), []).append((e, n, r))
    # Wooded Island's own ring is planted above.
    rings = [ring for poly in getattr(wet, 'geoms', [wet])
             for ring in (poly.exterior, *(r for r in poly.interiors if not Polygon(r).contains(stop)))]
    rng = Random(18930501)
    rows = []

    def place(kind, e, n, h, yaw):
        e, n, h = round(e, 2), round(n, 2), round(h, 2)
        p = Point(e, n)
        # Small new willows: crowns about three quarters of their height across.
        span = (.75 if kind == 'willow' else .9)*h
        if wet.distance(p) < .58 or wet.contains(p) or clear.intersects(p.buffer(span+.32)):
            return
        radius = h*.28
        for i in range(int(e//10)-1, int(e//10)+2):
            for j in range(int(n//10)-1, int(n//10)+2):
                if any((e-x)**2+(n-y)**2 < (r+radius)**2 for x, y, r in near.get((i, j), ())):
                    return
        rows.append([kind, e, n, h, yaw, None, 0, 0])
        near.setdefault((int(e//10), int(n//10)), []).append((e, n, radius))

    for ring in rings:
        s = rng.uniform(0, 9)
        while s < ring.length:
            run = rng.uniform(7, 24)
            if zones.contains(ring.interpolate(s)):
                for kind, step, inset, height in [('willow', 2.1, (.9, 3.4), (.9, 2.4)),
                                                  ('rush', .8, (.45, 1.5), (.7, 1.4))]:
                    for j in range(int(run / step)):
                        t = s + (j+rng.random()) * step
                        p, q = ring.interpolate(t), ring.interpolate(t+1)
                        a = atan2(q.y-p.y, q.x-p.x)
                        offset = rng.uniform(*inset)
                        # Step onto the dry side, whichever way the ring winds.
                        for turn in (tau/4, -tau/4):
                            x, y = p.x+offset*cos(a+turn), p.y+offset*sin(a+turn)
                            if not wet.contains(Point(x, y)):
                                break
                        place(kind, x, y, rng.uniform(*height),
                              round(180-degrees(a+turn)+rng.uniform(-28, 28)) % 360)
            s += run + rng.uniform(4, 16)
    return rows


# T-4429: the island reads as massed wood from the Manufactures roof and
# across the lagoon (Official Views plates 54, 57). Seeds and spacing are
# tuned so the crowns cover about half the island, glades and views kept.
GROVE_SEEDS, GROVE_SIZE, GROVE_TREES, GROVE_REACH, GROVE_SPACING = 3000, 8, 6, 12, .22


def island_groves(context, water, planted):
    """Kevin 2026-12-18: "Wooded Island is sparse." Official Views plates 54
    and 57 show the island's banks and groves as massed foliage. Thicken the
    groves and understory with a separate seed, leaving the existing beds,
    walks and view lines in place (L-1893-lagoon-banks-4417)."""
    island, clear, views = garden_plan(context, water)
    spec = read(ROOT / 'data/terrain/epochs' / context['terrain_epoch'] / 'terrain_spec.json')
    level = spec['reconstruction']['bank_transition_m'] + spec['grid']['cell_m']
    beds = [outline(k, e, n, h, y, w, d) for k, e, n, h, y, _, w, d in planted
            if k == 'flowerbed' and island.contains(Point(e, n))]
    garden = prep(island.difference(unary_union([clear, *beds])))
    crossings = crossing_bands()
    trees = [(e, n, h) for k, e, n, h, *_ in planted if k == 'deciduous' and island.contains(Point(e, n))]
    roots = [(e, n, h*.55 if k == 'shrub' else .55) for k, e, n, h, *_ in planted
             if island.contains(Point(e, n))]
    rng = Random(18930718)
    rows = []
    west, south, east, north = island.bounds
    for _ in range(GROVE_SEEDS):
        e0, n0 = rng.uniform(west, east), rng.uniform(south, north)
        if not garden.contains(Point(e0, n0)):
            continue
        for j in range(GROVE_SIZE):
            a, r = j*2.4 + rng.random(), rng.uniform(1, GROVE_REACH)
            tree = j < GROVE_TREES
            e, n = round(e0+r*cos(a), 2), round(n0+r*sin(a), 2)
            h = round(rng.uniform(8.5, 16) if tree else rng.uniform(.8, 2.4), 2)
            p = Point(e, n)
            foot = p.buffer(1 if tree else h)
            if not garden.contains(foot.buffer(.32)) or island.exterior.distance(p) < level:
                continue
            if h > 1.4 and views.intersects(foot):
                continue
            spread = .75 if tree else h
            if any(line.distance(p) <= w/2 + spread + .3 for line, w in crossings):
                continue
            if tree and any(hypot(e-x, n-y) < GROVE_SPACING*(h+height) for x, y, height in trees):
                continue
            radius = .6 if tree else h*.39
            if any((e-x)**2+(n-y)**2 < (q+radius)**2 for x, y, q in roots):
                continue
            rows.append(['deciduous' if tree else 'shrub', e, n, h, rng.randrange(360), None, 0, 0])
            roots.append((e, n, radius))
            if tree:
                trees.append((e, n, h))
    return rows


# T-4432: the north end was the part of Jackson Park already improved in the
# late 1870s, with lawns and trees fifteen years grown by 1893 (Bachrach,
# Jackson Park assessment). Official Views plate 62 shows tall trees on the
# North Pond bank by the Art Palace, plate 63 a full-grown double row along
# the Avenue of State Buildings, plate 64 trees round the New York Building.
NORTH_PARK = ((4100, -11000), (4960, -11000), (4960, -10280), (4100, -10280))


def north_park_trees(context, water, planted):
    wet = unary_union([shape(f['geometry']) for f in water['features']])
    walks = [Polygon(f['polygon']) if 'polygon' in f else LineString(f['line']).buffer(f['width_m']/2)
             for f in read(TRACES / 'north-walks.json')['features']]
    lines = [(LineString(f['line']), f['width_m']) for f in read(TRACES / 'north-walks.json')['features']
             if 'line' in f and (f.get('width_m') or 0) >= 8]
    walls = [Polygon(p['pts']) for d in context['fair_districts'] for b in d['buildings'] for p in b['parts']]
    walls += [Polygon(p['pts']) for p in context['fair_landmark']['footprints']]
    zone = Polygon(NORTH_PARK)
    north = [w for w in walls if zone.intersects(w)]
    # Inside the grounds: no further than the walks and buildings reach.
    grounds = unary_union([*walks, *north]).convex_hull.buffer(-4).intersection(zone)
    rail = unary_union([LineString(context['intramural'][k]).buffer(6) for k in ('main', 'north_loop')] +
                       [LineString([(w[0], w[1]), (w[2], w[3])]).buffer(3) for w in context['intramural']['walks']])
    scene = read(ROOT / 'data/scenes/1893.json')
    stops = unary_union([Point(s['local_e'], s['local_n']).buffer(8) for s in [scene['spawn'], *scene['anchors']]])
    things = unary_union([outline(k, e, n, h, y, w, d).buffer(.6) for k, e, n, h, y, _, w, d in planted
                          if k not in ('deciduous', 'shrub', 'willow', 'rush', 'elm', 'poplar')
                          and zone.contains(Point(e, n))])
    paved = prep(unary_union(walks).buffer(1.2))
    blocked = prep(unary_union([rail, stops, things, wet.buffer(1.5)]))
    houses = unary_union(north)
    clear = prep(unary_union([Polygon(q) for q in read(TRACES / 'wooded-island.json')['north_clear']]))
    trees = [(e, n, h) for k, e, n, h, *_ in planted if k in ('deciduous', 'elm', 'poplar')]
    near = {}
    for e, n, h in trees:
        near.setdefault((int(e//20), int(n//20)), []).append((e, n, h))
    inside = prep(grounds)
    rng = Random(18780501)
    rows = []

    def place(kind, e, n, h, gap=.3):
        e, n, h = round(e, 2), round(n, 2), round(h, 2)
        p = Point(e, n)
        if not inside.contains(p) or paved.intersects(p) or blocked.intersects(p.buffer(1)) or clear.contains(p):
            return False
        # Trunks stand off the walls by more than the crown's half-width.
        if houses.distance(p) < .3*h + 1.5:
            return False
        for i in range(int(e//20)-1, int(e//20)+2):
            for j in range(int(n//20)-1, int(n//20)+2):
                if any(hypot(e-x, n-y) < gap*(h+q) for x, y, q in near.get((i, j), ())):
                    return False
        rows.append([kind, e, n, h, rng.randrange(360), None, 0, 0])
        near.setdefault((int(e//20), int(n//20)), []).append((e, n, h))
        return True

    # Avenue rows: both edges of the broad state walks (plate 63).
    for line, width in lines:
        for side in (1, -1):
            try:
                edge = line.parallel_offset(width/2 + rng.uniform(2.4, 3.4), 'left' if side > 0 else 'right')
            except ValueError:
                continue
            for part in getattr(edge, 'geoms', [edge]):
                s = rng.uniform(0, 6)
                while s < part.length:
                    q = part.interpolate(s)
                    place('elm', q.x + rng.uniform(-.4, .4), q.y + rng.uniform(-.4, .4), rng.uniform(15, 21), .26)
                    s += rng.uniform(10, 13)
    # North Pond's bank (plate 62): a loose line a few metres back from the water.
    for poly in getattr(wet, 'geoms', [wet]):
        for ring in (poly.exterior, *poly.interiors):
            if not zone.intersects(ring):
                continue
            s = rng.uniform(0, 8)
            while s < ring.length:
                p, q = ring.interpolate(s), ring.interpolate(s + 1)
                a = atan2(q.y-p.y, q.x-p.x)
                off = rng.uniform(4, 8)
                for turn in (tau/4, -tau/4):
                    x, y = p.x + off*cos(a+turn), p.y + off*sin(a+turn)
                    if not wet.contains(Point(x, y)):
                        break
                place('deciduous', x, y, rng.uniform(12, 18))
                s += rng.uniform(9, 16)
    # Park groups on the open lawns between the buildings.
    west, south, east, north_n = grounds.bounds
    for _ in range(1400):
        e0, n0 = rng.uniform(west, east), rng.uniform(south, north_n)
        for j in range(rng.randint(1, 4)):
            a, r = rng.uniform(0, tau), rng.uniform(0, 9)
            place('deciduous', e0 + r*cos(a), n0 + r*sin(a), rng.uniform(11, 19), .34)
    return rows


def island_borders(rows):
    """Fit the local groups to Official Views 43, 54, 55 and 57 (T-4496).

    Work on the finished groves. Rejecting a stem during generation would
    reseed unrelated beds and tree groups all the way around the island.
    """
    for group in read(TRACES / 'wooded-island.json')['borders']:
        patch = Polygon(group['outline'])
        west, south, east, north = patch.bounds
        keep = []
        for row in rows:
            kind, e, n, h, yaw = row[:5]
            if west <= e <= east and south <= n <= north and patch.covers(Point(e, n)):
                if kind == 'deciduous' and 'trees' in group:
                    continue
                if kind in group.get('clear', ()):
                    continue
                if kind in group['caps']:
                    # Retain shorter plants. Stagger the tops of taller
                    # clumps with the existing seeded variation in yaw.
                    lo, hi = group['caps'][kind]
                    row[3] = min(h, round(lo+(hi-lo)*(.5+.5*sin(yaw*tau/360)), 2))
            keep.append(row)
        rows[:] = keep
        for kind, sites in [('deciduous', 'trees'), ('shrub', 'shrubs'), ('willow', 'willows')]:
            for e, n, h, *spread in group.get(sites, []):
                # A fourth figure is the spread of a thin young tree, a fifth marks an old one.
                rows.append([kind, e, n, h, round(137.5*(e+n)) % 360, None, *(spread+[0, 0])[:2]])


# Official Views plates 54 and 57 show the island's bank as one continuous
# thicket, two to five metres high, that comes down to the rushes at the
# water. Lawn meets the lagoon only at short breaks. About a third of the
# bank was covered before. Spacing is set from the crown, which is about 1.5
# times as wide as the stool is high. Heights follow plate 54, where the
# thicket reaches the eaves of the Ho-o-den (T-4953).
def island_thickets(context, water, planted):
    """Close the gaps along the shore after the local groups are fitted."""
    island, clear, views = garden_plan(context, water)
    ring = island.exterior
    crossings = crossing_bands()
    # The low fan of plate 43 stays as fitted.
    groups = [Polygon(g['outline']) for g in read(TRACES / 'wooded-island.json')['borders']
              if g['caps'].get('willow', [9, 9])[1] < 1.8]
    low = unary_union(groups).buffer(3)
    limits = [(Polygon(g['outline']), g['bank_m']) for g in read(TRACES / 'wooded-island.json')['borders']
              if 'bank_m' in g]
    furniture = [outline(k, e, n, h, y, w, d).buffer(.4) for k, e, n, h, y, _, w, d in planted
                 if k not in ('deciduous', 'shrub', 'willow', 'rush', 'elm', 'poplar')
                 and island.contains(Point(e, n))]
    clear = unary_union([clear, *furniture])
    # Spread of the crowns against a path, and how close two stools may stand.
    roots = [(k, e, n, h) for k, e, n, h, *_ in planted
             if k in ('deciduous', 'shrub', 'willow', 'rush') and island.contains(Point(e, n))]
    rng = Random(18930754)
    sign = 1 if ring.is_ccw else -1
    rows = []

    def place(kind, t, inset, h):
        p, q = ring.interpolate(t), ring.interpolate((t+1) % ring.length)
        a = atan2(q.y-p.y, q.x-p.x) + sign*tau/4
        e, n = round(p.x+inset*cos(a), 2), round(p.y+inset*sin(a), 2)
        yaw = round(180-degrees(a)+rng.uniform(-28, 28)) % 360
        root = Point(e, n)
        if not island.contains(root) or ring.distance(root) < .8 or low.contains(root):
            return
        # Keep the recorded view lines open over a low fringe.
        if kind == 'willow' and views.distance(root) < h:
            h = .9+.35*rng.random()
        # A photograph that shows a wall or a walk behind the bank limits the thicket there.
        if kind == 'willow':
            h = min([h, *(top*(.8+.2*rng.random()) for patch, top in limits if patch.contains(root))])
        h = round(h, 2)
        if clear.distance(root) < 1.18*h+.32:
            return
        if any(line.distance(root) <= w/2+h+.3 for line, w in crossings):
            return
        for k, x, y, other in roots:
            gap = hypot(e-x, n-y)
            if k == 'deciduous':
                reach = .5
            elif k == 'rush' or kind == 'rush':
                reach = .42 if k == kind else .3
            else:
                reach = .36*(h+other)
            if gap < reach:
                return
        rows.append([kind, e, n, h, yaw, None, 0, 0])
        roots.append((kind, e, n, h))

    # Short breaks, where the lawn runs down to the water.
    s, breaks = rng.uniform(20, 50), []
    while s < ring.length:
        breaks.append((s, s+rng.uniform(4, 8)))
        s += rng.uniform(55, 95)
    def broken(t):
        return any(a <= t <= b for a, b in breaks)

    for step, inset, height in [(2.1, (1.0, 2.5), (1.9, 3.5)), (2.6, (3.8, 7.5), (3.1, 5.0)),
                                (3.6, (8.0, 13.0), (2.6, 4.4))]:
        for j in range(int(ring.length/step)):
            t, d, h = (j+rng.random())*step, rng.uniform(*inset), rng.uniform(*height)
            if not broken(t):
                place('willow', t, d, h)
    for j in range(int(ring.length/.85)):
        place('rush', (j+rng.random())*.85, rng.uniform(.85, 1.7), rng.uniform(.8, 1.5))
    return rows


# Plate 2 was taken from the east shore of the island, looking across to
# Manufactures over an open gap in the growth at the water's edge.
PLATE_2_STAND = (4561.1, -11401.3)


def island_heights(context, water, rows):
    """Set the heights two photographs show. Plate 1, from 9.7 m up on the west
    shore, sees all the arches of Manufactures over the island: the crowns stop
    near the height of the lens, so the tallest stand about ten metres."""
    island, _, _ = garden_plan(context, water)
    for row in rows:
        kind, e, n, h = row[:4]
        if kind not in ('deciduous', 'willow', 'shrub') or not island.contains(Point(e, n)):
            continue
        if kind == 'deciduous' and h > 6:
            row[3] = round(4.6+(h-8.5)*.78, 2)
        ahead = (e-PLATE_2_STAND[0])*.988+(n-PLATE_2_STAND[1])*.152
        aside = (e-PLATE_2_STAND[0])*.152-(n-PLATE_2_STAND[1])*.988
        if kind == 'willow' and 3 < ahead < 14 and -4 < aside < 7:
            row[3] = min(h, .95 if aside < 4 else 1.6)
