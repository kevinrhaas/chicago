"""Lay out the 1893 fair's boundary and what stood outside it (T-4408).

Reads data/context/1893.json (street rows, fair buildings, walks, the
neighbourhood rows and the Illinois Central), the period street lines in
docs/RESEARCH/worlds-fairs/1893/terrain/period_context.geojson and the 1893
water mask. Writes renderers/web/js/edges-1893-data.js:

* the board fence round Jackson Park and the Midway Plaisance, set just inside
  the street on the fair's side and stopping at buildings, water, the Illinois
  Central's raised fill and the Terminal yard's tracks;
* the fifteen street entrances of the Official Directory's table (pp. 170-171)
  at the corners the Report of the President (Appendix D, p. 357) names, each
  with that table's turnstiles, ticket booths, windows and exit gates;
* short gravel paths from a gate to the nearest walk where none reaches it;
* the stands, lunch shanties, side shows and billboards along Stony Island
  Avenue and the cross streets between the avenue and the Illinois Central
  (Chicago Tribune, 20 November 1893), the Chattanooga panorama north of the
  57th Street shops and the observation tower at 64th Street.

See docs/RESEARCH/worlds-fairs/1893/EDGES.md.

    python3 tools/edges_1893.py           # write the module
    python3 tools/edges_1893.py --check   # fail if the module is stale or a rule breaks
"""
import argparse
import hashlib
import json
import math
import sys
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import unary_union
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parent.parent
DOC = ROOT / 'data/context/1893.json'
LINES = ROOT / 'docs/RESEARCH/worlds-fairs/1893/terrain/period_context.geojson'
WATER = ROOT / 'data/terrain/epochs/e1893_jackson_park/water_mask.geojson'
WALKS = ROOT / 'data/traces/fairgrounds/1893/north-walks.json'
MIDWAY_WALKS = WALKS.with_name('midway-walks.json')
OUT = ROOT / 'renderers/web/js/edges-1893-data.js'

BOX = (2470.0, -12650.0, 5990.0, -10400.0)
STREET_HALF_M = 5.25      # the context's common carriageway band
FENCE_SET_M = 5.85        # fence line from a street's centre, on the fair side
IC_HALF_M = 14.75         # fair-rail-1893.js icHalf: the raised fill
STAND_FRONT_M = 8.25      # stand fronts from Stony Island's centre (carriageway + plank walk)
CROSS_FRONT_M = 7.75      # stand fronts from a cross street's centre
DOORYARD_M = 5.0          # clear ground in front of a house: its steps, then room to walk past
LANE_M, EXIT_M = 0.8, 1.1  # one turnstile lane, one exit gate
NORTH_FENCE_N = -10401.3
# Woodlawn Avenue crossed the Midway on a viaduct (woodlawn-viaduct-1893.js):
# its ramps come down to 59th and 60th Streets, so the street passes through
# the fence line there. (e, n) of each ramp foot and the opening's half width.
# The open lawn on the west bank of South Pond, between the road from the Stock
# Pavilion and the pond (EDGES.md, read off the plan of the walks and water).
WINDMILL_LAWN = [(5148, -12252), (5212, -12246), (5222, -12268), (5250, -12300), (5275, -12330),
                 (5300, -12360), (5262, -12378), (5200, -12320), (5146, -12274)]
VIADUCT_FEET = [(3368.42, -11014.8, 4.6), (3373.79, -11195.2, 4.6)]   # the north fence: inside the terrain, clear of the north walk

# Official Directory pp. 170-171: turnstiles, ticket booths, ticket windows, exit gates.
# Corners from the Report of the President, Appendix D p. 357.
GATES = [
    # id, label, group, (turnstiles, booths, windows, exits), run, where
    # Cornell Avenue meets 56th Street under the Intramural's trestle, whose bents
    # stand closer than the gate is wide; the gate stands just west of it,
    # where the trestle has turned south into the grounds.
    ('cornell', 'Cornell Avenue entrance', 'North End', (4, 2, 4, 4), 'n56', ('at_e', 4233.0)),
    ('57th', 'Fifty-seventh Street entrance', 'North End', (18, 6, 12, 6), 'si_n', ('court', 'Fifty-seventh Street gates')),
    ('59th', 'Fifty-ninth Street entrance', 'North End', (6, 2, 4, 6), 'si_n', ('street', '59th_st')),
    ('60th', 'Sixtieth Street entrance', 'South End', (12, 6, 12, 6), 'si_s', ('walk', 'Midway auxiliary entrance')),
    ('62nd', 'Sixty-second Street entrance', 'South End', (10, 4, 8, 6), 'si_s', ('street', '62nd_st_east')),
    ('64th', 'Sixty-fourth Street entrance', 'South End', (10, 4, 8, 6), 'si_s', ('street', '64th_st_east')),
    ('65th', 'Sixty-fifth Street entrance (Woodlawn)', 'South End', (2, 1, 2, 2), 'si_s', ('street', 'jackson_park_terrace')),
    ('67th', 'Southwest corner entrance', 'South End', (2, 1, 2, 2), 'si_s', ('end', None)),
    # Preserve the existing Madison gate centres. As with Cornell, the
    # walks now lead to particular lanes. Searching for the nearest new
    # paving would move each gate away from its own approach (T-4491).
    ('madison_n', 'Madison Avenue entrance (north side)', 'Midway Plaisance', (2, 1, 1, 1), 'mw_n', ('at_e', 3785.89)),
    ('woodlawn_n', 'Woodlawn Avenue entrance (north side)', 'Midway Plaisance', (2, 1, 1, 1), 'mw_n', ('avenue', 'woodlawn_north')),
    ('cottage_grove', 'Cottage Grove Avenue entrance', 'Midway Plaisance', (10, 6, 12, 6), 'cg', ('plaza', None)),
    ('woodlawn_s', 'Woodlawn Avenue entrance (south side)', 'Midway Plaisance', (1, 1, 1, 1), 'mw_s', ('avenue', 'woodlawn_south')),
    ('madison_s', 'Madison Avenue entrance (south side)', 'Midway Plaisance', (1, 1, 1, 1), 'mw_s', ('at_e', 3778.99)),
]
# Entrances in the table that this module does not draw, and why.
NOT_DRAWN = {
    'Palmer avenue': 'No street of that name meets the fence on the 1893 street plan; its place is not known.',
    'Terminal station': 'Its 96 turnstiles stood inside the Terminal Station building.',
    'Elevated railroad': 'Its turnstiles stood on the Alley L station over the Transportation Annex.',
    'Intramural': 'Its booths stood at the Intramural stations inside the grounds.',
    'Casino pier': 'Its 100 turnstiles stood on the steamer pier.',
    'Naval pier': 'Its gate stood on the north pier.',
}


def r(x):
    return round(x, 2)


def h01(*key):
    return int(hashlib.sha1(':'.join(map(str, key)).encode()).hexdigest()[:8], 16) / 0xffffffff


def load():
    doc = json.loads(DOC.read_text())
    lines = {f['properties']['id']: f['geometry']['coordinates'] for f in json.loads(LINES.read_text())['features']}
    polys = []
    for f in json.loads(WATER.read_text())['features']:
        g = f['geometry']
        for p in (g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]):
            polys.append(Polygon(p[0], p[1:]).buffer(0))
    water = unary_union(polys)
    walks = {f['name']: f for f in json.loads(WALKS.read_text())['features'] if 'name' in f}
    # The context's own street batch carries routes the period file lacks
    # (Madison Avenue either side of the Midway) and is the line the streets
    # are drawn on; the period file's two-point lines stand where it has none.
    chains = {}
    for row in [b for b in doc['batches'] if b['id'] == 'streets'][0]['rows']:
        c = chains.setdefault(row[4], [])
        if not c:
            c.append(row[:2])
        c.append(row[2:4])
    for k, c in chains.items():
        lines[k] = c if len(c) > 2 or k not in lines else lines[k]
    return doc, lines, water, walks


def rect(e, n, bearing, w, d):
    """Footprint centred at (e, n); w across the front, d deep; bearing = facing."""
    a = math.radians(bearing)
    fx, fy = math.sin(a), math.cos(a)
    rx, ry = fy, -fx
    return Polygon([(e + rx * sx * w / 2 + fx * sy * d / 2, n + ry * sx * w / 2 + fy * sy * d / 2)
                    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))])


def paving(doc):
    polys = []
    for walk in doc['fair_walks']:
        c = list(map(int, walk['en_cm'].split()))
        t = list(map(int, walk['triangles'].split()))
        pts = [(c[i] / 100, c[i + 1] / 100) for i in range(0, len(c), 2)]
        for i in range(0, len(t), 3):
            tri = Polygon([pts[t[i]], pts[t[i + 1]], pts[t[i + 2]]])
            if tri.area > 1e-4:
                polys.append(tri)
    return unary_union(polys)


def buildings(doc):
    parts = []
    for district in doc['fair_districts']:
        for b in district['buildings']:
            for p in b['parts']:
                if len(p.get('pts', [])) > 2 and not p.get('base_m'):
                    parts.append(Polygon(p['pts']).buffer(0))
    return unary_union(parts)


def neighbours(doc):
    nb, out = doc['neighborhood'], []
    for row in nb['rows']:
        out.append(rect(row[0], row[1], row[2], row[5], row[6]))
    for y in nb['yards']:
        out.append(rect(y[0], y[1], y[2], y[3], y[4]))
    for k in ('hotel', 'epworth', 'worlds_inn', 'ingram', 'thomas'):
        o = nb[k]
        if 'pts' in o:
            out.append(Polygon(o['pts']).buffer(0))
        else:
            out.append(rect(o['e'], o['n'], o.get('bearing_deg', 0), o['w'], o['d']))
    for m in doc['background_massing']['masses']:
        out.append(rect(m['e'], m['n'], m['bearing_deg'], m['w'], m['d']))
    return unary_union(out)


def dooryards(doc):
    """Open ground in front of every neighbourhood house, across its whole front."""
    out = []
    for e, n, bearing, _type, _variant, w, d in (row[:7] for row in doc['neighborhood']['rows']):
        a = math.radians(bearing)
        reach = (d + DOORYARD_M) / 2
        out.append(rect(e + math.sin(a) * reach, n + math.cos(a) * reach, bearing, w, DOORYARD_M))
    return unary_union(out)


def ic_fill(doc, lines):
    """The raised Illinois Central fill, open where streets and the Midway pass under."""
    rows = [b for b in doc['batches'] if b['id'] == 'illinois_central'][0]['rows']
    axis = LineString([rows[0][:2]] + [row[2:4] for row in rows])
    corridor = axis.buffer(IC_HALF_M, cap_style='flat')
    cuts = []
    for name, coords in lines.items():
        if name in ('illinois_central', 'south_side_elevated', 'dry_midway_plaisance'):
            continue
        line = LineString(coords)
        x = line.intersection(axis)
        if x.is_empty:
            continue
        half = 17 if name == 'midway_spine' else 12
        for p in getattr(x, 'geoms', [x]):
            s = axis.project(p)
            a, b = axis.interpolate(max(0, s - half)), axis.interpolate(min(axis.length, s + half))
            cuts.append(LineString([a, b]).buffer(IC_HALF_M + 1, cap_style='flat'))
    return axis, corridor.difference(unary_union(cuts)) if cuts else corridor


def offset(coords, d):
    """Offset a centreline: positive d to the left of its drawn direction."""
    return LineString(coords).offset_curve(d)


def along(line, s):
    p = line.interpolate(s)
    q = line.interpolate(min(line.length, s + .5)) if s < line.length - .5 else line.interpolate(s - .5)
    if s >= line.length - .5:
        dx, dy = p.x - q.x, p.y - q.y
    else:
        dx, dy = q.x - p.x, q.y - p.y
    l = math.hypot(dx, dy)
    return (p.x, p.y), (dx / l, dy / l)


def extend(line, before, after):
    c = list(line.coords)
    (x0, y0), (x1, y1) = c[0], c[1]
    l = math.hypot(x1 - x0, y1 - y0)
    c[0] = (x0 - (x1 - x0) / l * before, y0 - (y1 - y0) / l * before)
    (x0, y0), (x1, y1) = c[-2], c[-1]
    l = math.hypot(x1 - x0, y1 - y0)
    c[-1] = (x1 + (x1 - x0) / l * after, y1 + (y1 - y0) / l * after)
    return LineString(c)


def cut_at(line, a, b):
    """The piece of a line between two points near it (in its drawn order)."""
    s0, s1 = sorted((line.project(Point(a)), line.project(Point(b))))
    pts = [line.interpolate(s0)] + [Point(c) for c in line.coords if s0 < line.project(Point(c)) < s1] + [line.interpolate(s1)]
    return LineString(pts)


def build():
    doc, lines, water, walks = load()
    pave = paving(doc)
    halls = buildings(doc)
    axis, fill = ic_fill(doc, lines)
    homes = neighbours(doc)
    fronts = dooryards(doc)

    # --- The fence lines, one per side, each offset onto the fair's side.
    si = extend(LineString(lines['stony_island']), 20, 20)
    si_in = offset(si.coords, STREET_HALF_M + .6)          # Stony Island runs south: left is east
    si_out = offset(si.coords, -(STREET_HALF_M + .6))      # the avenue's west edge
    # 56th Street east of Stony Island lies just north of the terrain's edge
    # (n -10400), and the fair's north walk runs along its south side, so the
    # north fence runs straight between the two.
    n56 = LineString([(4100.0, NORTH_FENCE_N), (6000.0, NORTH_FENCE_N)])
    m59 = extend(offset(lines['59th_st'], -FENCE_SET_M), 20, 30)
    m60 = extend(offset(lines['60th_st'], FENCE_SET_M), 20, 30)
    cg = extend(offset(lines['cottage_grove'], FENCE_SET_M), 0, 0)
    s67 = LineString([(4180, -12629.6 + FENCE_SET_M), (6000, -12629.6 + FENCE_SET_M)])

    def meet(a, b):
        x = a.intersection(b)
        return x if x.geom_type == 'Point' else min(getattr(x, 'geoms', [x]), key=lambda p: p.y)

    c56 = meet(n56, si_in)
    c59 = meet(m59, si_in)
    c60 = meet(m60, si_in)
    c67 = meet(s67, si_in)
    cgn, cgs = meet(m59, cg), meet(m60, cg)
    runs = {
        'n56': cut_at(n56, c56, (BOX[2], c56.y)),
        'si_n': cut_at(si_in, c56, c59),
        'mw_n': cut_at(m59, cgn, c59),
        'cg': cut_at(cg, cgn, cgs),
        'mw_s': cut_at(m60, cgs, c60),
        'si_s': cut_at(si_in, c60, c67),
        's67': cut_at(s67, c67, (BOX[2], c67.y)),
    }

    def reach_in(e, n, ux, uy, ox, oy, w, span, limit=120.0):
        """How far in from a gate (moving by -o) a path w wide first meets paving,
        or None if a building or water stands in the way first."""
        free_w = max(w, min(span, 6.0))
        d = .5
        while d <= limit:
            seg = Polygon([(e - ux * free_w / 2 - ox * .5, n - uy * free_w / 2 - oy * .5),
                           (e + ux * free_w / 2 - ox * .5, n + uy * free_w / 2 - oy * .5),
                           (e + ux * free_w / 2 - ox * d, n + uy * free_w / 2 - oy * d),
                           (e - ux * free_w / 2 - ox * d, n - uy * free_w / 2 - oy * d)])
            if seg.intersects(halls) or seg.intersects(water):
                return None
            if Point(e - ox * d, n - oy * d).within(pave):
                return d
            d += .5
        return None

    # The grounds inside the fence: the park east of Stony Island and the Midway.
    park = Polygon(list(runs['si_n'].coords) + list(runs['si_s'].coords)[1:] + [(BOX[2] + 50, BOX[1] - 50), (BOX[2] + 50, BOX[3] + 50), (runs['si_n'].coords[0][0], BOX[3] + 50)]).buffer(0)
    midway = Polygon(list(runs['mw_n'].coords) + list(runs['mw_s'].coords)[::-1]).buffer(0)
    grounds = unary_union([park, midway])

    # --- Gates: where on each run, and how wide.
    gates = []
    for gid, label, group, (turn, booths, windows, exits), run, (how, key) in GATES:
        line = runs[run]
        span = max(3.0, turn * LANE_M + exits * EXIT_M + .8)
        if how == 'walk':
            w = walks[key]
            pts = w.get('line') or w.get('polygon')
            target = Point(pts[0]) if line.distance(Point(pts[0])) < line.distance(Point(pts[-1])) else Point(pts[-1])
            if key == 'Midway auxiliary entrance':
                target = Point(pts[0])
        elif how == 'court':
            target = Polygon(walks[key]['polygon']).centroid
        elif how == 'street':
            target = LineString(lines[key]).intersection(si) if key != '59th_st' else Point(si.interpolate(si.project(Point(lines[key][-1]))))
            if target.is_empty or target.geom_type != 'Point':
                end = lines[key][-1]
                target = Point(end)
        elif how == 'avenue':
            end = lines[key][-1] if key.endswith('north') else lines[key][0]
            target = Point(end)
        elif how == 'at_e':
            target = Point(key, line.interpolate(line.project(Point(key, line.coords[0][1]))).y)
        elif how == 'plaza':
            target = Point(2570, -11117)
        else:  # the run's far end, kept clear of the corner
            target = line.interpolate(line.length - span / 2 - 6)
        s = line.project(target)
        s = min(max(s, span / 2 + 1), line.length - span / 2 - 1)
        if how == 'avenue':
            # Slide along the fence to the nearest place a visitor can walk
            # straight in between the concessions to the Midway's paving.
            best = None
            for k in range(0, 321):
                for sign in (1, -1):
                    t = s + sign * k * .5
                    if not (span / 2 + 1 < t < line.length - span / 2 - 1):
                        continue
                    (e, n), (ux, uy) = along(line, t)
                    ox, oy = (uy, -ux) if run == 'mw_n' else (-uy, ux)
                    if any(math.hypot(e - ve, n - vn) < vh + span / 2 + 1.5 for ve, vn, vh in VIADUCT_FEET):
                        continue
                    if reach_in(e, n, ux, uy, ox, oy, 3.0, span) is not None:
                        best = t
                        break
                if best is not None:
                    break
            s = best if best is not None else s
        (e, n), (ux, uy) = along(line, s)
        # Outward: toward the street (away from the fair).
        outward = {'n56': (0, 1), 'si_n': (-1, 0), 'si_s': (-1, 0), 'mw_n': (0, 1), 'mw_s': (0, -1), 'cg': (-1, 0), 's67': (0, -1)}[run]
        ox, oy = (-uy, ux) if (-uy * outward[0] + ux * outward[1]) > 0 else (uy, -ux)
        gates.append({'id': 'gate_' + gid, 'label': label, 'group': group, 'run': run,
                      'turnstiles': turn, 'booths': booths, 'windows': windows, 'exits': exits,
                      'at': [r(e), r(n)], 'u': [round(ux, 4), round(uy, 4)], 'o': [round(ox, 4), round(oy, 4)],
                      'span': r(span), 's': r(s)})

    # --- Fence pieces: each run minus water, buildings, the IC fill, the
    # Terminal yard's tracks and the gate openings.
    tracks = unary_union([LineString(l['points']) for l in doc['fair_rail']['lines'] if l['kind'] == 'siding'])
    blockers = unary_union([water.buffer(.5), halls.buffer(.4), fill.buffer(.3)])
    fence, yard_gates, openings = [], [], []
    # Union News shows entrances on both sides of the Illinois Central,
    # distinct from the Directory's 59th and 60th Street gates at Stony Island.
    south = 'South entrance passage at Irish Industries'
    entrances = [('mw_n', 'subway', 'West subway entrance approach from 59th Street'),
                 ('mw_s', 'subway', 'West subway entrance approach from 60th Street'),
                 ('mw_n', 'east_passage', 'North entrance passage'),
                 ('mw_s', 'east_passage', south)]
    midway_walks = {f['name']: f for f in json.loads(MIDWAY_WALKS.read_text())['features']}
    for run, line in runs.items():
        cuts = [blockers]
        x = line.intersection(tracks)
        if not x.is_empty:
            ss = sorted(line.project(p) for p in getattr(x, 'geoms', [x]))
            a, b = ss[0] - 3, ss[-1] + 3
            pa, pb = line.interpolate(a), line.interpolate(b)
            cuts.append(LineString([pa, pb]).buffer(1.0, cap_style='flat'))
            yard_gates.append({'run': run, 'a': [r(pa.x), r(pa.y)], 'b': [r(pb.x), r(pb.y)]})
        for ve, vn, vh in VIADUCT_FEET:
            if line.distance(Point(ve, vn)) < 3:
                t = line.project(Point(ve, vn))
                pa, pb = line.interpolate(t - vh), line.interpolate(t + vh)
                cuts.append(LineString([pa, pb]).buffer(1.0, cap_style='flat'))
                openings.append({'run': run, 'a': [r(pa.x), r(pa.y)], 'b': [r(pb.x), r(pb.y)], 'what': 'Woodlawn Avenue viaduct'})
        for side, kind, name in entrances:
            if run != side:
                continue
            walk = midway_walks[name]
            if 'line' in walk:
                crossing = line.intersection(LineString(walk['line']))
                if crossing.is_empty or crossing.geom_type != 'Point':
                    raise ValueError(f"{name} must cross the fence exactly once")
                half = walk['width_m'] / 2
            else:
                # North entrance court. Follow the west half past the kiosks,
                # using the same clear approach width as at Irish Industries.
                apron = line.intersection(Polygon(walk['polygon']))
                half = midway_walks[south]['width_m'] / 2
                if apron.geom_type != 'LineString' or apron.length < 4 * half:
                    raise ValueError(f"{name} has no clear west lane at the fence")
                crossing = apron.interpolate(.25, normalized=True)
            t = line.project(crossing)
            pa, pb = line.interpolate(t - half), line.interpolate(t + half)
            cuts.append(LineString([pa, pb]).buffer(1.0, cap_style='flat'))
            openings.append({'run': run, 'a': [r(pa.x), r(pa.y)], 'b': [r(pb.x), r(pb.y)],
                             'what': name, 'kind': kind})
        for g in gates:
            if g['run'] != run:
                continue
            e, n = g['at']
            ux, uy = g['u']
            h = g['span'] / 2
            cuts.append(LineString([(e - ux * h, n - uy * h), (e + ux * h, n + uy * h)]).buffer(.6, cap_style='flat'))
        rest = line.difference(unary_union(cuts))
        rest = rest.intersection(box(*BOX).buffer(-1.0))
        for piece in getattr(rest, 'geoms', [rest]):
            if piece.is_empty or piece.length < 1.0 or piece.geom_type != 'LineString':
                continue
            fence.append({'run': run, 'pts': [[r(x), r(y)] for x, y in piece.simplify(.05).coords]})

    fence_shape = unary_union([LineString(f['pts']).buffer(.3) for f in fence])

    # --- Paths from a gate to the nearest walk where none already reaches it.
    paths = []
    for g in gates:
        e, n = g['at']
        ox, oy = g['o']
        ux, uy = g['u']
        w = min(g['span'], 6.0)
        reach = reach_in(e, n, ux, uy, ox, oy, w, g['span'])
        g['walk_m'] = None if reach is None else (0 if reach <= 1.5 else reach)
        if reach is not None and reach > 1.5:
            d = reach + .8
            paths.append({'id': g['id'] + ':path', 'pts': [[r(x), r(y)] for x, y in [
                (e - ux * w / 2 - ox * .2, n - uy * w / 2 - oy * .2), (e + ux * w / 2 - ox * .2, n + uy * w / 2 - oy * .2),
                (e + ux * w / 2 - ox * d, n + uy * w / 2 - oy * d), (e - ux * w / 2 - ox * d, n - uy * w / 2 - oy * d)]]})

    # --- Outside: the strip between the Illinois Central and Stony Island.
    streets = unary_union([LineString(c).buffer(STREET_HALF_M + 2.0, cap_style='flat')
                           for k, c in lines.items() if k not in ('illinois_central', 'south_side_elevated', 'dry_midway_plaisance', 'midway_spine')])
    branch = unary_union([LineString(l['points']).buffer(4) for l in doc['fair_rail']['lines'] if l['kind'] == 'branch'])
    # Buffalo Bill's Wild West fills the block between 62nd and 63rd (WEST-GROUNDS.md).
    wild_west = Polygon([(3900, -11575), (4182, -11575), (4182, -11798), (3800, -11798)]).difference(fill)
    taken = unary_union([grounds.buffer(1.0), homes.buffer(2.0), streets, fill.buffer(2.0), axis.buffer(IC_HALF_M + 2), branch, wild_west.buffer(4),
                         water.buffer(2), halls.buffer(2), fence_shape.buffer(1.5)])
    placed = []
    taken_now = [taken]

    def free(poly):
        if not box(*BOX).buffer(-2).contains(poly):
            return False
        for t in taken_now:
            if t.intersects(poly):
                return False
        return True

    def take(poly):
        taken_now.append(prep(poly.buffer(1.0)) if False else poly.buffer(1.0))

    named = []
    # The Chattanooga panorama: a round house 128 ft across and 54 ft high,
    # north of the shops at 57th Street (Inter Ocean, via Morse).
    pano = Point(4150.0, -10514.0).buffer(19.5, 32)
    entry = rect(4150.0 + 19.5 + 2.4, -10514.0, 90, 8.0, 4.8)
    if free(pano) and free(entry):
        named.append({'id': 'chattanooga_panorama_1893', 'kind': 'panorama', 'at': [4150.0, -10514.0], 'r': 19.5, 'h': 16.46, 'facing': 90})
        take(pano)
        take(entry)
    # An observation tower on the southwest corner of 64th Street, built in
    # October 1891 to look over the fence at the works (Inter Ocean, via Morse).
    tower = rect(4170.0, -12016.0, 0, 7.0, 7.0)
    if free(tower):
        named.append({'id': 'observation_tower_64th_1893', 'kind': 'tower', 'at': [4170.0, -12016.0], 'w': 7.0, 'h': 30.5, 'facing': 90})
        take(tower)

    KINDS = [  # kind, width range, depth range, weight
        ('lunch', (6.0, 8.5), (8.0, 11.0), 5),
        ('counter', (4.5, 6.0), (3.5, 4.5), 3),
        ('candy', (2.4, 3.2), (2.0, 2.6), 3),
        ('peanut', (2.0, 2.6), (1.8, 2.2), 2),
        ('souvenir', (3.6, 4.6), (3.0, 3.8), 3),
        ('sideshow', (9.0, 12.0), (14.0, 18.0), 2),
        ('billboard', (7.3, 7.3), (.5, .5), 2),
    ]
    total = sum(k[3] for k in KINDS)

    def pick(*key):
        x = h01(*key) * total
        for k in KINDS:
            x -= k[3]
            if x <= 0:
                return k
        return KINDS[-1]

    def frontage(line, front, side, tag, density, n_range=None):
        """Lay stands along one side of a street, facing it."""
        s = 0.0
        L = line.length
        while s < L:
            kind, (w0, w1), (d0, d1), _ = pick(tag, round(s))
            w = w0 + (w1 - w0) * h01(tag, s, 'w')
            dep = d0 + (d1 - d0) * h01(tag, s, 'd')
            gap = .6 + 2.4 * h01(tag, s, 'g')
            if h01(tag, s, 'vacant') > density:
                s += 6 + 18 * h01(tag, s, 'v')
                continue
            (e, n), (ux, uy) = along(line, min(L, s + w / 2))
            sx, sy = (-uy, ux) if side > 0 else (uy, -ux)   # away from the street
            set_back = .4 if kind != 'billboard' else 1.0
            ce, cn = e + sx * (front + set_back + dep / 2), n + sy * (front + set_back + dep / 2)
            if n_range and not (n_range[0] <= cn <= n_range[1]):
                s += 4
                continue
            facing = (math.degrees(math.atan2(-sx, -sy)) + 360) % 360
            poly = rect(ce, cn, facing, w, dep)
            if free(poly):
                placed.append([r(ce), r(cn), round(facing, 1), kind, r(w), r(dep), int(h01(tag, s, 'var') * 997)])
                take(poly)
                s += w + gap
            else:
                s += 2.0

    # Stony Island, west side, 56th to 67th: "candy booths, lunch counters,
    # peanut stands and side show pavilions along Stony Island avenue".
    frontage(si, STREET_HALF_M + 3.0, -1, 'si', .78)
    # The cross streets east of the Illinois Central, both sides.
    for key in ('61st_st_east', '62nd_st_east', '63rd_st', '64th_st_east', 'jackson_park_terrace', 'woodlawn_terrace', '59th_st', '60th_st'):
        line = LineString(lines[key])
        if key in ('63rd_st', '59th_st', '60th_st'):
            line = line.intersection(Polygon([(3700, -10900), (4200, -10900), (4200, -11900), (3700, -11900)]))
            if line.is_empty:
                continue
            line = max(getattr(line, 'geoms', [line]), key=lambda g: g.length)
        sides = (1, -1)
        if key == '59th_st':
            sides = (1,)     # the north side; the Midway is to the south
        if key == '60th_st':
            sides = (-1,)    # the south side
        for side in sides:
            frontage(line, CROSS_FRONT_M, side, key + str(side), .62 if key != '63rd_st' else .7)

    # Behind the frontage: "nearly all the vacant spaces between Stony Island
    # avenue and the Illinois Central tracks" held board shanties, small frame
    # restaurants, lunch tents and side shows. A jittered grid, facing the
    # avenue, at a lower density than the street fronts.
    BACK = [('shanty', (5.0, 8.0), (7.0, 10.0), 5), ('tent', (6.0, 9.0), (8.0, 12.0), 3),
            ('sideshow', (9.0, 12.0), (14.0, 18.0), 2), ('frame', (7.0, 9.5), (10.0, 14.0), 3)]
    btotal = sum(k[3] for k in BACK)
    step = 15.0
    n = -10420.0
    while n > -12640.0:
        e = 3700.0 + (n % 2) * 0
        while e < 4185.0:
            key = (round(e), round(n))
            # Thickest by the avenue and round the gates, thinning toward the
            # railway; nothing past 200 m from the avenue.
            d_si = si.distance(Point(e, n))
            d_gate = min(math.hypot(e - g['at'][0], n - g['at'][1]) for g in gates)
            p = (.55 if d_si < 60 else max(0.0, .55 - .2 * (d_si - 60) / 140)) + (.2 if d_gate < 120 else 0)
            if d_si < 200 and h01('back', *key) < p:
                x = h01('back', *key, 'k') * btotal
                for kind, (w0, w1), (d0, d1), wt in BACK:
                    x -= wt
                    if x <= 0:
                        break
                w = w0 + (w1 - w0) * h01('back', *key, 'w')
                dep = d0 + (d1 - d0) * h01('back', *key, 'd')
                ce = e + (h01('back', *key, 'x') - .5) * 5
                cn = n + (h01('back', *key, 'y') - .5) * 5
                # Only between the railway and the avenue.
                ic_e = axis.interpolate(axis.project(Point(ce, cn))).x
                si_e = si.interpolate(si.project(Point(ce, cn))).x
                if ic_e + IC_HALF_M + 4 < ce - dep / 2 and ce + dep / 2 < si_e - STAND_FRONT_M - 8:
                    poly = rect(ce, cn, 90, w, dep)
                    if free(poly):
                        placed.append([r(ce), r(cn), 90.0, kind, r(w), r(dep), int(h01('back', *key, 'v') * 997)])
                        take(poly)
            e += step
        n -= step

    # A stand in front of a house shuts its door. Those are dropped after the
    # laying, so every other stand keeps its place (T-4620).
    placed = [p for p in placed if not fronts.intersects(rect(p[0], p[1], p[2], p[4], p[5]))]

    # --- The Windmill exhibit, on the open lawn south of Machinery Hall:
    # "on the left of the roadway, near the French Bakery and almost opposite
    # the White Horse Inn ... on the west bank of South Pond" (Rand McNally's
    # handbook); "numbers of windmills are to be seen in operation" (Official
    # Directory). Their number, kinds and places are reconstructed.
    lawn = Polygon(WINDMILL_LAWN)
    # T-4493. The elevated and its platforms do not occupy any paving.
    # Reserve the double track and the French Bakery platforms (29 m on
    # each side of the stop) plus their 16 m flights on the southeast end.
    railway = doc['intramural']
    track = LineString(railway['main'])
    bakery = next(s for s in railway['stations'] if s['site'] == 'French Bakery')
    at = track.project(Point(bakery['at']))
    station = LineString([track.interpolate(at - 30), track.interpolate(at + 46)])
    keep_off = unary_union([pave.buffer(1.6), water.buffer(2.5), halls.buffer(3.0),
                            track.buffer(3.34), station.buffer(6.6, cap_style='flat')])
    # Two grid sites ran through the platform and track. Fit their towers
    # in the nearest spare bays on the lawn, keeping the original designs.
    refit = {(5218, -12336): (5220.65, -12331.27), (5244, -12360): (5250.84, -12337.98)}
    windmills = []
    taken_mills = []
    n = -12240.0
    while n > -12390.0:
        e = 5140.0 + (6.0 if round(n) % 2 else 0.0)
        while e < 5310.0:
            key = (round(e), round(n))
            ce = e + (h01('mill', *key, 'x') - .5) * 4
            cn = n + (h01('mill', *key, 'y') - .5) * 4
            ce, cn = refit.get(key, (ce, cn))
            base = 2.2 + 1.2 * h01('mill', *key, 'b')
            foot = Point(ce, cn).buffer(base / 2 + .6, 8)
            if lawn.contains(Point(ce, cn)) and not foot.intersects(keep_off) and all(Point(ce, cn).distance(q) > 11.0 for q in taken_mills):
                kind = 'wood' if h01('mill', *key, 'k') < .35 else 'steel'
                windmills.append({'at': [r(ce), r(cn)], 'kind': kind, 'h': r(8.5 + 6.0 * h01('mill', *key, 'h')),
                                  'r': r(1.5 + 2.4 * h01('mill', *key, 'r')), 'base': r(base),
                                  'tank': h01('mill', *key, 't') < .3, 'v': int(h01('mill', *key, 'v') * 997)})
                taken_mills.append(Point(ce, cn))
            e += 13.0
        n -= 12.0

    counts = {}
    for p in placed:
        counts[p[3]] = counts.get(p[3], 0) + 1

    return {
        'runs': {k: [[r(x), r(y)] for x, y in v.simplify(.05).coords] for k, v in runs.items()},
        'fence': fence, 'yard_gates': yard_gates, 'openings': openings, 'gates': gates, 'paths': paths,
        'stands': placed, 'named': named, 'windmills': windmills, 'not_drawn': NOT_DRAWN,
        'counts': counts,
        'fence_m': r(sum(LineString(f['pts']).length for f in fence)),
    }


def module(data):
    body = json.dumps(data, separators=(',', ':'), ensure_ascii=False)
    return ('// GENERATED by tools/edges_1893.py from data/context/1893.json and the 1893 street lines.\n'
            '// Do not edit; re-run the tool. See docs/RESEARCH/worlds-fairs/1893/EDGES.md.\n'
            f'export const EDGES_1893={body};\n')


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--check', action='store_true')
    args = cli.parse_args()
    data = build()
    text = module(data)
    problems = []
    if len(data['gates']) != len(GATES):
        problems.append('a gate was not placed')
    for g in data['gates']:
        if g['walk_m'] is None:
            problems.append(f"{g['id']}: no walk reachable from the gate")
    if data['fence_m'] < 6000:
        problems.append(f"fence only {data['fence_m']} m")
    if args.check:
        if not OUT.exists() or OUT.read_text() != text:
            problems.append(f'{OUT.relative_to(ROOT)} is stale; run python3 tools/edges_1893.py')
    else:
        OUT.write_text(text)
    print(f"fence {data['fence_m']} m in {len(data['fence'])} pieces; {len(data['gates'])} gates; "
          f"{len(data['paths'])} gate paths; {len(data['windmills'])} windmills; stands {data['counts']}; named {[n['id'] for n in data['named']]}")
    for g in data['gates']:
        print(f"  {g['id']}: at {g['at']} span {g['span']} m, walk {g['walk_m']} m")
    if problems:
        print('FAIL: ' + '; '.join(problems))
        sys.exit(1)
    print('edges_1893: ' + ('up to date' if args.check else 'wrote ' + str(OUT.relative_to(ROOT))))


if __name__ == '__main__':
    main()
