"""Derive the 1933 fair's west edge (T-4399) from the April 1933 Sanborn readings.

Reads data/traces/century_progress_1933/edges_inputs.json (pixel readings), the
plan's registration, and the rail yards, ballast and walks already in
data/context/1933.json. Writes renderers/web/js/edges-1933-data.js: the steel
fence, the inner drive, the parking fields and their rows, the two parking
entrances and the 18th Street footbridge with its bents and stairs.
See docs/RESEARCH/worlds-fairs/1933/EDGES.md.

    python3 tools/edges_1933.py           # write the module
    python3 tools/edges_1933.py --check   # fail if the module is stale or a clearance breaks
"""
import argparse
import base64
import json
import math
import sys
from pathlib import Path

from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box
from shapely.ops import unary_union
from shapely.prepared import prep

ROOT = Path(__file__).resolve().parent.parent
TRACE = ROOT / 'data/traces/century_progress_1933'
OUT = ROOT / 'renderers/web/js/edges-1933-data.js'
DRIVES = TRACE / 'drives_1933.json'  # T-4610: the drives the April plan does not carry

DRIVE_GAP_M, DRIVE_WIDTH_M, LOT_VERGE_M, BALLAST_CLEAR_M = 3.0, 14.0, 3.0, 4.0
TRACK_CLEAR_M = 5.5  # from any track centre: half a car, the step and a walk
ROW_PITCH_M, CAR_PITCH_M = 15.6, 2.65
DECK_HALF_M, LEG_CLEAR_M = 1.8, 1.75
# Image 3 ends the INNER DRIVE label near 27th Street; image 4 puts the fence beside the tracks.
POST_PITCH_M = 3.6  # the white guard posts of the Koss panorama, about ten to each lamp interval
DRIVE_END_N = -4800
FENCE_END_N = -5290
# T-4436: the 23rd Street entrance's opening in the fence, opposite the gate's ticket
# court (gate_23rd_1933) and up the drive from where the 23rd Street viaduct comes down.
# The plan draws the fence through here at its scale; the opening, its width and its
# turnstiles are reconstructed (LIBERTIES).
GATES = [{'id': 'gate_23rd_fence_1933', 'n': (-3847.0, -3827.0)}]


def unpack(text, stride):
    raw, values, value, bits = base64.b64decode(text), [], 0, 0
    for byte in raw:
        value |= (byte & 127) << bits
        if byte & 128:
            bits += 7
            continue
        delta = (value >> 1) ^ -(value & 1)
        values.append((values[-stride] if len(values) >= stride else 0) + delta)
        value = bits = 0
    return values


def registration():
    reg = json.loads((TRACE / 'registration.json').read_text())
    c, off = reg['fit']['coefficients'], reg['mosaic']['offset_x_y_px']

    def local(image, x, y):
        ox, oy = off[str(image)]
        px, py = x + ox, y + oy
        return (c['a'] * px + c['b'] * py + c['c'], c['d'] * px + c['e'] * py + c['f'])
    return local


def walks_union(doc):
    tris = []
    for walk in doc['fair_walks']:
        co, ix = unpack(walk['delta_cm'], 2), unpack(walk['delta_triangles'], 1)
        pts = [(co[i] / 100, co[i + 1] / 100) for i in range(0, len(co), 2)]
        for i in range(0, len(ix), 3):
            tri = Polygon([pts[ix[i]], pts[ix[i + 1]], pts[ix[i + 2]]])
            if tri.is_valid and tri.area > 0:
                tris.append(tri)
    return unary_union(tris)


def tracks(doc):
    """Every track centreline of the reconstructed yards, as drawn by rail-yards-1933.js."""
    spec, lines = doc['rail_yards'], []
    for group in spec['groups']:
        line = LineString(group['line'])
        for j in range(group['count']):
            off = (j + .5 - group['count'] / 2) * spec['pitch_m']
            lines.append(line.offset_curve(off) if off else line)
    return unary_union(lines)


def west_normal(a, b):
    """Unit normal pointing away from the lake (west) for a southbound segment."""
    de, dn = b[0] - a[0], b[1] - a[1]
    length = math.hypot(de, dn)
    nx, ny = dn / length, -de / length
    return (nx, ny) if nx < 0 else (-nx, -ny)


def resample(line, step):
    count = max(2, math.ceil(line.length / step) + 1)
    return [line.interpolate(i / (count - 1), normalized=True).coords[0] for i in range(count)]


def offset_west(points, distance):
    out = []
    for i, p in enumerate(points):
        a, b = points[max(i - 1, 0)], points[min(i + 1, len(points) - 1)]
        nx, ny = west_normal(a, b)
        out.append((p[0] + nx * distance, p[1] + ny * distance))
    return out


def r(v, k=2):
    return round(v, k)


def rounded(line, passes=3):
    """Chaikin's corner cutting: a drive's bends rounded off, its ends kept."""
    for _ in range(passes):
        out = [line[0]]
        for a, b in zip(line, line[1:]):
            out += [(a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25),
                    (a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75)]
        line = out + [line[-1]]
    return [[r(x), r(y)] for x, y in LineString(line).simplify(.08).coords]


def drives(axis):
    """T-4610: the lakefront drives of drives_1933.json, those of the Inner Drive joined to the plan's."""
    out = []
    for item in json.loads(DRIVES.read_text())['lines']:
        line = [tuple(p) for p in item['line']]
        if item.get('joins') == 'axis_start':
            line.append(tuple(axis[0]))
        if item.get('joins') == 'axis_end':
            line.insert(0, tuple(axis[-1]))
        out.append({'id': item['id'], 'name': item['name'], 'width_m': item['width_m'],
                    'axis': rounded(line) if len(line) > 2 else [[r(x), r(y)] for x, y in line]})
    return out


def traffic():
    """T-4610: the ring the East Drive's cars go round, bends rounded, and the approach the drive joins."""
    spec = json.loads(DRIVES.read_text())['traffic']
    ring = [tuple(p) for p in spec['ring']]
    return {'ring': [list(ring[0])] + rounded(ring[1:-1]) + [list(ring[-1])],
            'approach': spec['approach'], 'approach_datum': spec['approach_datum_en']}


def photographed(traced, spec):
    """The plan's fence with the stretch the Koss panorama shows elsewhere put where the photograph has it."""
    before = [p for p in traced if p[1] > spec['n_from']]
    after = [p for p in traced if p[1] < spec['n_to']]
    return before + [tuple(p) for p in spec['line']] + after


def west_road(spec, axis, drive_half):
    """The second roadway west of the Inner Drive, its fork into the drive, and the guard posts of both."""
    main = rounded([tuple(p) for p in spec['line']] + [LineString(axis).interpolate(
        LineString(axis).project(Point(spec['line'][-1]))).coords[0]])
    link = rounded([tuple(p) for p in spec['link']])
    half = spec['width_m'] / 2
    roads = unary_union([LineString(axis).buffer(drive_half + 8), LineString(main).buffer(half),
                         LineString(link).buffer(spec['link_width_m'] / 2)])
    posts = []
    verge = [p for p in offset_west(axis, drive_half + 9.5) if spec['grass_until_n'] < p[1] < spec['n_from'] - 95]
    for side in (LineString(main).offset_curve(half + 1), LineString(main).offset_curve(-half - 1), LineString(verge)):
        for i in range(int(side.length // POST_PITCH_M)):
            p = side.interpolate(i * POST_PITCH_M)
            if roads.distance(p) > .6:
                posts.append([r(p.x), r(p.y)])
    return {'axis': main, 'width_m': spec['width_m'], 'link': link, 'link_width_m': spec['link_width_m'],
            'posts': posts, 'wide': [spec['n_from'] - 95, spec['grass_until_n']]}


def drive_problems(data, rails, ballast):
    """Each added drive clear of the railway's tracks and ballast and of the fence."""
    problems, fence = [], LineString(data['fence'])
    for item in data['drives']:
        line, half = LineString(item['axis']), item['width_m'] / 2
        for what, shape, room in (('a track', rails, 4), ('the ballast', ballast, 1), ('the fence', fence, 1.5)):
            gap = line.distance(shape) - half
            if gap < room:
                problems.append(f"{item['id']} runs {gap:.1f} m from {what}")
    return problems


def build():
    doc = json.loads((ROOT / 'data/context/1933.json').read_text())
    inputs = json.loads((TRACE / 'edges_inputs.json').read_text())
    local = registration()
    walks, rails = walks_union(doc), tracks(doc)
    walks = walks.intersection(box(1300, -5600, 2500, -2800))
    ballast = Polygon(doc['rail_yards']['ballast'][0])

    traced = [local(run['image'], x, y) for run in inputs['fence'] for x, y in run['px']]
    traced = photographed(traced, inputs['photo_fence'])
    # Stop short of the 31st Street ticket booths and the viaduct's stair (south-access-1933.js).
    traced = [p for p in traced if p[1] >= FENCE_END_N]
    smooth = LineString(traced).simplify(1.0)
    fence = resample(smooth, 3.0)
    # The plan's line is a pen stroke. Where it falls on a walk the model
    # already paved, set the panel back toward the drive until it clears.
    keep = prep(walks.buffer(0.9))
    touch = prep(walks.buffer(0.3))
    nudged, gaps = [], []
    for i, p in enumerate(fence):
        a, b = fence[max(i - 1, 0)], fence[min(i + 1, len(fence) - 1)]
        nx, ny = west_normal(a, b)
        shift = 0.0
        while keep.contains(Point(p[0] + nx * shift, p[1] + ny * shift)) and shift < 6:
            shift += 0.5
        nudged.append((p[0] + nx * shift, p[1] + ny * shift))
    for i in range(len(nudged) - 1):
        if touch.intersects(LineString([nudged[i], nudged[i + 1]])):
            gaps.append(i)
    gates = []
    for gate in GATES:
        lo, hi = gate['n']
        span = [i for i in range(len(nudged) - 1) if lo <= nudged[i][1] <= hi and lo <= nudged[i + 1][1] <= hi]
        if span:
            gaps.extend(i for i in span if i not in gaps)
            a, b = nudged[span[0]], nudged[span[-1] + 1]
            gates.append({'id': gate['id'], 'a': [r(a[0]), r(a[1])], 'b': [r(b[0]), r(b[1])]})
    gaps.sort()

    drive_axis = offset_west(fence, DRIVE_GAP_M + DRIVE_WIDTH_M / 2)
    # The drive ends where the fence closes on the railway (image 4).
    end = len(drive_axis)
    for i, p in enumerate(drive_axis):
        if ballast.distance(Point(p)) < DRIVE_WIDTH_M / 2 + 2 or p[1] < DRIVE_END_N:
            end = i
            break
    drive_axis = drive_axis[:end]
    drive_band = LineString(drive_axis).buffer(DRIVE_WIDTH_M / 2 + LOT_VERGE_M, cap_style=2)
    east_of_drive = Polygon(offset_west(fence, DRIVE_GAP_M + DRIVE_WIDTH_M + LOT_VERGE_M)
                            + [(3000, traced[-1][1]), (3000, traced[0][1])]).buffer(0)

    entrances = []
    for item in inputs['parking_entrances']:
        e, n = local(item['image'], *item['px'])
        on = LineString(drive_axis).interpolate(LineString(drive_axis).project(Point(e, n)))
        entrances.append([r(on.x), r(on.y)])

    walks_near = walks.buffer(2)
    rail_clear = rails.buffer(TRACK_CLEAR_M)
    second = west_road(inputs['west_road'], drive_axis, DRIVE_WIDTH_M / 2)
    reach = inputs['west_road']['width_m'] / 2 + inputs['west_road']['verge_m']
    # No cars stand between the two roadways in the photograph: the lot begins west of the second.
    meadow = Polygon(offset_west(second['axis'], reach) + [(2600, second['axis'][-1][1]), (2600, second['axis'][0][1])]).buffer(0)
    lots = []
    for spec in inputs['lots']:
        n0, n1 = spec['n_from'], spec['n_to']
        region = box(1300, n1, 2600, n0).difference(ballast.buffer(BALLAST_CLEAR_M))
        region = region.difference(east_of_drive).difference(drive_band).difference(walks_near).difference(rail_clear)
        region = region.difference(meadow)
        parts = list(region.geoms) if isinstance(region, MultiPolygon) else [region]
        beside = drive_band.buffer(1.5)
        lot = max(parts, key=lambda g: g.intersection(beside).area).simplify(0.5)
        rows = []
        along = LineString(fence)
        start, stop = along.project(Point(lot.bounds[0], n0)), along.project(Point(lot.bounds[0], n1))
        s = start + ROW_PITCH_M / 2
        while s < stop:
            c = along.interpolate(s)
            a, b = along.interpolate(s - 1), along.interpolate(s + 1)
            nx, ny = west_normal(a.coords[0], b.coords[0])
            cut = LineString([(c.x - nx * 40, c.y - ny * 40), (c.x + nx * 400, c.y + ny * 400)])
            seg = cut.intersection(lot.buffer(-1.5))
            for piece in getattr(seg, 'geoms', [seg]):
                if piece.length > 3 * CAR_PITCH_M:
                    (e0, q0), (e1, q1) = piece.coords[0], piece.coords[-1]
                    rows.append([r(e0), r(q0), r(e1), r(q1)])
            s += ROW_PITCH_M
        lots.append({'id': spec['id'], 'occupancy': spec['occupancy'], 'rows': rows,
                     'outline': [[r(x), r(y)] for x, y in lot.exterior.coords[:-1]],
                     'area_m2': round(lot.area)})

    bridge = inputs['bridge_18th']
    (we, wn), (ee, en) = bridge['west_en'], bridge['east_en']
    length = math.hypot(ee - we, en - wn)
    ue, un = (ee - we) / length, (en - wn) / length
    pe, pn = -un, ue
    def legs_clear(t):
        c = (we + ue * t, wn + un * t)
        return all(rails.distance(Point(c[0] + k * pe * (DECK_HALF_M + .2), c[1] + k * pn * (DECK_HALF_M + .2))) >= LEG_CLEAR_M
                   for k in (-1, 1))
    valid = [t / 4 for t in range(0, int(length * 4) + 1) if legs_clear(t / 4)]
    bents, last = [0.0], 0.0
    while last < length - 1:
        window = [t for t in valid if last + 12 <= t <= last + 34]
        if window:
            t = min(window, key=lambda t: abs(t - last - 24))
        else:
            ahead = [t for t in valid if t > last + 12]
            if not ahead:
                break
            t = ahead[0]
        if length - t < 8:
            break
        bents.append(t)
        last = t
    if bents[-1] != length:
        bents.append(length)
    spans = [b - a for a, b in zip(bents, bents[1:])]
    return {
        'fence': [[r(x), r(y)] for x, y in nudged], 'fence_gaps': gaps, 'gates': gates,
        'drive': {'axis': [[r(x), r(y)] for x, y in drive_axis], 'width_m': DRIVE_WIDTH_M},
        'west_road': second,
        'drives': drives(drive_axis), 'traffic': traffic(),
        'entrances': entrances, 'lots': lots,
        'bridge': {'west': [we, wn], 'east': [ee, en], 'deck_m': bridge['deck_m'],
                   'half_m': DECK_HALF_M, 'bents': [r(t) for t in bents], 'valid': len(valid), 'longest_span_m': r(max(spans))},
    }


def module(data):
    body = json.dumps(data, separators=(',', ':'))
    return ('// GENERATED by tools/edges_1933.py from data/traces/century_progress_1933/edges_inputs.json.\n'
            '// Do not edit; re-run the tool. See docs/RESEARCH/worlds-fairs/1933/EDGES.md.\n'
            f'export const EDGES={body};\n')


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--check', action='store_true')
    args = cli.parse_args()
    data = build()
    text = module(data)
    problems = []
    if data['bridge']['longest_span_m'] > 70:
        problems.append(f"18th Street bridge span {data['bridge']['longest_span_m']} m exceeds 70 m")
    for lot in data['lots']:
        if len(lot['rows']) < 10:
            problems.append(f"{lot['id']} has only {len(lot['rows'])} rows")
    doc = json.loads((ROOT / 'data/context/1933.json').read_text())
    problems += drive_problems(data, tracks(doc), Polygon(doc['rail_yards']['ballast'][0]))
    if args.check:
        if not OUT.exists() or OUT.read_text() != text:
            problems.append(f'{OUT.relative_to(ROOT)} is stale; run python3 tools/edges_1933.py')
    else:
        OUT.write_text(text)
    for lot in data['lots']:
        print(f"{lot['id']}: {lot['area_m2']} m2, {len(lot['rows'])} rows")
    print(f"fence {len(data['fence'])} posts, {len(data['fence_gaps'])} gaps; drive {len(data['drive']['axis'])} points;"
          f" bridge bents {len(data['bridge']['bents'])}, longest span {data['bridge']['longest_span_m']} m")
    if problems:
        print('FAIL: ' + '; '.join(problems))
        sys.exit(1)
    print('edges_1933: ' + ('up to date' if args.check else 'wrote ' + str(OUT.relative_to(ROOT))))


if __name__ == '__main__':
    main()
