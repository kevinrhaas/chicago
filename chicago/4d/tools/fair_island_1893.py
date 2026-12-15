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
