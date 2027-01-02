"""Lay the 1893 gondolas' round trips on the lagoons (T-4407).

Flinn, p. 20: a gondola round trip cost 50 cents; gondolas could also be hired by the hour
(plate 43's note). No source gives where a gondolier took his riders. This lays, for each of
the five gondolas in the transport register, a round trip in the water it is drawn on: out
from a bank stop where riders step in, round, and back to it (docs/LIBERTIES.md
L-1893-launch-circuit).

Each loop keeps out of the launches' lane (at least LANE_M from the circuit's line), away from
every bridge (the gondolas' canopies are not measured against the spans), clear of the boats
that stand still, off the banks and in water deep enough for her. Its out and back legs keep
apart, so it is a loop and not a lane rowed twice. Its stop is the place on the loop nearest a
low, dry bank, where a visitor on the bank steps down into her.

Writes renderers/web/js/gondola-loops-1893-route.js. --check re-reads it.
"""
from __future__ import annotations

import argparse
import heapq
import importlib.util
import json
import math
import re
from pathlib import Path

import numpy as np
from scipy.ndimage import distance_transform_edt, label
from shapely import contains_xy
from shapely.geometry import LineString, Point

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("launch", ROOT / "tools/lay_launch_circuit_1893.py")
launch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(launch)

OUTPUT = ROOT / "renderers/web/js/gondola-loops-1893-route.js"
GRID = launch.GRID
BOX = launch.BOX
LANE_M = 9.0          # her centre from the launches' line: half their beam, half hers, and room where a launch swings about
BRIDGE_M = 16.0       # from a bridge's axis
RING_M = 4.0          # beyond a standing boat's swing
MIN_DEPTH_M = 0.45    # a gondola draws about 0.3 m
MIN_CLEAR_M = 2.5     # from the bank, along the loop (but at her stop, where she comes alongside)
REACH_M = 150.0       # how far out the trip goes, along the water
STOP_BANK_M = 5.5     # alongside: her keel this far from the bank at her stop (a plank stage reaches her)
STOP_BANK_MAX_M = 8.0  # or as far out as this, where the bank shelves too gently
ALONG_M = 9.0         # she lies alongside, parallel to the bank, this far each way of her stop
HULL_L, HULL_B, DRAFT_M = 10.8, 1.44, 0.3  # gondola-1893 hull (water-transport-1893.js), and what she draws
APART_M = 8.0         # one gondola's trip from another's
STOP_REACH_M = 400.0  # her stop is found within this of where she is drawn
STOP_FREE_M = 16.0    # near her stop she may come nearer the bank than MIN_CLEAR_M
# Every 1893 crossing's axis (fair-crossings-1893.js canalCrossings, island-crossings-1893.js
# islandCrossings); test_launch_circuit_1893.mjs checks the loops against the live list.
BRIDGES = [
    ((4707.054, -11682.541), (4777.949, -11649.896)), ((4802.103, -11903.368), (4876.158, -11876.736)),
    ((4888.597, -12073.095), (4958.264, -12043.997)), ((5248.667, -12061.573), (5283.333, -12051.867)),
    ((4470, -10946.7), (4536.11, -10953.44)), ((4472, -11010), (4511, -11028)),
    ((4491, -11131), (4559.98, -11101.57)), ((4400, -11220.8), (4456, -11220.44)),
    ((4397, -11542.64), (4455, -11542.65)), ((4536, -11632), (4561, -11682)),
    ((4562, -11690), (4581, -11742)), ((4612, -11092), (4623, -11168)), ((4670, -11072), (4692, -11139)),
]


def circuit_line():
    text = launch.OUTPUT.read_text()
    doc = json.loads(re.search(r"Object\.freeze\((\{.*\})\);", text).group(1))
    return LineString(doc["route"])


def standing_rings(context):
    """The boats that do not move: the pier study's (fair-boats-1893.js placements)."""
    text = launch.PIER_BOATS.read_text()
    return [(float(e), float(n), 6.0 if kind in ("sail", "japan") else 5.5)
            for kind, e, n in re.findall(r"\['(sail|japan|gondola|launch)',(\d+),(-\d+),", text)]


def grid():
    e0, e1, n0, n1 = BOX
    es = np.arange(e0, e1, GRID) + GRID / 2
    ns = np.arange(n1, n0, -GRID) - GRID / 2
    X, Y = np.meshgrid(es, ns)
    ij = lambda e, n: (int((n1 - n) / GRID), int((e - e0) / GRID))
    en = lambda i, j: (e0 + (j + .5) * GRID, n1 - (i + .5) * GRID)
    return X, Y, ij, en


def seg_dist(X, Y, a, b):
    (ax, ay), (bx, by) = a, b
    dx, dy = bx - ax, by - ay
    L2 = dx * dx + dy * dy or 1e-9
    t = np.clip(((X - ax) * dx + (Y - ay) * dy) / L2, 0, 1)
    return np.hypot(X - ax - t * dx, Y - ay - t * dy)


def free_water(context):
    X, Y, ij, en = grid()
    water = launch.water_shape()
    wet = contains_xy(water, X, Y)
    bed, level = launch.bed_sampler()
    depth = level - bed(X, Y)
    deep = wet & (depth >= MIN_DEPTH_M)
    free = deep & (distance_transform_edt(deep) * GRID >= MIN_CLEAR_M)
    ok = deep.copy()  # deep water off the launches' lane, the bridges and the standing boats
    circ = circuit_line()
    # distance to the launches' line, by its segments
    lane = np.full(X.shape, np.inf)
    pts = list(circ.coords)
    for a, b in zip(pts, pts[1:]):
        lane = np.minimum(lane, seg_dist(X, Y, a, b))
    ok &= lane >= LANE_M
    for a, b in BRIDGES:
        ok &= seg_dist(X, Y, a, b) >= BRIDGE_M
    for e, n, r in standing_rings(context):
        ok &= np.hypot(X - e, Y - n) >= r + RING_M
    free &= ok
    ground = bed(X, Y)
    low = ~wet & (ground - level < 1.4) & (ground - level > 0.15)
    to_low = distance_transform_edt(~low) * GRID
    to_shallow = distance_transform_edt(depth >= DRAFT_M + 0.05) * GRID
    return dict(X=X, Y=Y, ij=ij, en=en, wet=wet, free=free, ok=ok, low=low, to_low=to_low, to_shallow=to_shallow,
                clear=distance_transform_edt(free) * GRID, depth=depth, bed=bed, level=level)


STEPS = [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1),
         (-2, -1), (-2, 1), (2, -1), (2, 1), (-1, -2), (1, -2), (-1, 2), (1, 2)]


def astar(g, sa, sb, penalty):
    free, clear = g["free"], g["clear"]
    H, W = free.shape
    best, prev, queue = {sa: 0.0}, {}, [(0.0, sa)]
    while queue:
        _, u = heapq.heappop(queue)
        if u == sb:
            break
        for di, dj in STEPS:
            v = (u[0] + di, u[1] + dj)
            if not (0 <= v[0] < H and 0 <= v[1] < W) or not free[v]:
                continue
            c = clear[v]
            cost = best[u] + math.hypot(di, dj) * GRID * (1 + 4 / max(c, 1) + penalty[v])
            if cost < best.get(v, 1e18):
                best[v], prev[v] = cost, u
                heapq.heappush(queue, (cost + math.hypot(v[0] - sb[0], v[1] - sb[1]) * GRID, v))
    if sb not in prev:
        return None
    cells = [sb]
    while cells[-1] != sa:
        cells.append(prev[cells[-1]])
    return list(reversed(cells))


def geodesic(g, s0):
    free = g["free"]
    H, W = free.shape
    dist = {s0: 0.0}
    queue = [(0.0, s0)]
    while queue:
        d, u = heapq.heappop(queue)
        if d > dist.get(u, 1e18):
            continue
        for di, dj in STEPS[:8]:
            v = (u[0] + di, u[1] + dj)
            if 0 <= v[0] < H and 0 <= v[1] < W and free[v]:
                nd = d + math.hypot(di, dj) * GRID
                if nd < dist.get(v, 1e18):
                    dist[v] = nd
                    heapq.heappush(queue, (nd, v))
    return dist


def smooth(pts, passes=3):
    for _ in range(passes):
        out = []
        n = len(pts) - 1  # closed: pts[-1] == pts[0]
        for i in range(n):
            p, q = pts[i], pts[i + 1]
            out.append((p[0] * .75 + q[0] * .25, p[1] * .75 + q[1] * .25))
            out.append((p[0] * .25 + q[0] * .75, p[1] * .25 + q[1] * .75))
        out.append(out[0])
        pts = out
    return pts


def bank_normal(g, A):
    """Unit vector from the bank out into the water at cell A (the rise of to_low)."""
    t = g["to_low"]
    i, j = A
    di = t[min(i + 2, t.shape[0] - 1), j] - t[max(i - 2, 0), j]   # rows run south
    dj = t[i, min(j + 2, t.shape[1] - 1)] - t[i, max(j - 2, 0)]
    ve, vn = dj, -di
    L = math.hypot(ve, vn)
    return (ve / L, vn / L) if L else None


def hull_points(e, n, ue, un, L=HULL_L, B=HULL_B):
    """Her hull's outline, eight points round it, lying along (ue, un)."""
    pe, pn = un, -ue  # starboard
    out = []
    for u in (-L / 2, 0.0, L / 2):
        for v in (-B / 2, B / 2):
            out.append((e + ue * u + pe * v, n + un * u + pn * v))
    out += [(e + ue * L / 2, n + un * L / 2), (e - ue * L / 2, n - un * L / 2)]
    return out


HULL_SWEEP_M = 0.25   # least water under any point of her outline as she follows her loop


def hull_sweep(route, bed, level, step=1.0):
    """Least water under her outline as she follows the route, posed as launch-circuit-1893.js
    poses her: middle on the line, bearing along the chord her length spans; and where."""
    line = LineString(route)
    total = line.length
    at = lambda s: line.interpolate(s % total).coords[0]
    worst, where = 1e9, None
    h, w = HULL_L / 2, HULL_B / 2
    for k in range(int(total / step)):
        sk = k * step
        e, n = at(sk)
        a, b = at(sk - h), at(sk + h)
        L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1.0
        fe, fn = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        se, sn = fn, -fe
        pts = [(e + fe * x + se * z, n + fn * x + sn * z)
               for x, z in ((h, 0), (-h, 0), (h * .5, w), (h * .5, -w), (-h * .5, w), (-h * .5, -w), (0, w), (0, -w))]
        xs, ys = zip(*pts)
        d = float((level - bed(list(xs), list(ys))).min())
        if d < worst:
            worst, where = d, (e, n)
    return worst, where


def afloat(g, pts, draft=DRAFT_M + 0.05):
    xs, ys = zip(*pts)
    return float((g["level"] - g["bed"](list(xs), list(ys))).min()) >= draft


def lay_one(g, site):
    """Her stop alongside a low bank near where she is drawn, then out about REACH_M and back.

    At her stop she lies parallel to the bank, the whole of her hull afloat, so the loop comes in
    along the bank, past the stage, and leaves along it the other way."""
    ok, ij, en, X, Y = g["ok"], g["ij"], g["en"], g["X"], g["Y"]
    near_bank = ok & (g["to_low"] <= STOP_BANK_MAX_M) & (g["to_low"] >= STOP_BANK_M - 1.5)
    d0 = np.hypot(X - site["e"], Y - site["n"])
    cands = np.argwhere(near_bank & (d0 <= STOP_REACH_M))
    # nearest the bank first (a short stage), then nearest where she is drawn
    cands = sorted(cands, key=lambda c: (round(float(g["to_low"][tuple(c)]) / 1.5), d0[tuple(c)]))
    for c in cands[::3]:
        A = tuple(int(v) for v in c)
        ae, an = en(*A)
        nrm = bank_normal(g, A)
        if nrm is None:
            continue
        te, tn = -nrm[1], nrm[0]  # along the bank
        if not afloat(g, hull_points(ae, an, te, tn)):
            continue
        ends = []
        for k in (1, -1):
            pe, pn = ae + te * ALONG_M * k, an + tn * ALONG_M * k
            cell = ij(pe, pn)
            if not (0 <= cell[0] < X.shape[0] and 0 <= cell[1] < X.shape[1]) or not ok[cell]:
                break
            if not afloat(g, hull_points(pe, pn, te, tn)):
                break
            ends.append(cell)
        if len(ends) < 2:
            continue
        # near her stop she may come in to the bank
        relax = ok & (np.hypot(X - ae, Y - an) <= STOP_FREE_M) & (g["to_shallow"] >= HULL_B)
        g2 = dict(g, free=g["free"] | relax)
        g2["clear"] = np.maximum(distance_transform_edt(g2["free"]) * GRID, np.where(relax, MIN_CLEAR_M, 0))
        dist = geodesic(g2, ends[0])
        if max(dist.values()) < REACH_M * 1.2 or ends[1] not in dist:
            continue
        F = max((c2 for c2, d in dist.items() if abs(d - REACH_M) < 12),
                key=lambda c2: (math.hypot(*np.subtract(en(*c2), (ae, an))), g2["clear"][c2]))
        out = astar(g2, ends[0], F, np.zeros(X.shape))
        if not out:
            continue
        used = np.ones(X.shape, dtype=bool)
        for cell in out:
            used[cell] = False
        # keep her clear of the stop on the way back, too
        used[A] = False
        near = distance_transform_edt(used) * GRID
        back = astar(g2, F, ends[1], np.where(near < 10, 8.0 * (10 - near) / 10, 0.0))
        if not back:
            continue
        along_in = [(ae + te * ALONG_M * k / 3, an + tn * ALONG_M * k / 3) for k in (-3, -2, -1)]
        along_out = [(ae + te * ALONG_M * k / 3, an + tn * ALONG_M * k / 3) for k in (1, 2)]
        loop = smooth([(ae, an)] + along_out + [en(*cell) for cell in out] + [en(*cell) for cell in back[1:-1]] + along_in + [(ae, an)])
        if hull_sweep(loop, g["bed"], g["level"])[0] < HULL_SWEEP_M:
            continue
        return loop, (ae, an)
    raise SystemExit(f"{site['id']}: no stop alongside a low bank with room for a round trip within {STOP_REACH_M} m")


def stop_for(g, loop, at):
    """The loop point nearest her stop, and where on the low bank beside it the rider stands."""
    low, X, Y, bed = g["low"], g["X"], g["Y"], g["bed"]
    k = min(range(len(loop) - 1), key=lambda i: math.hypot(loop[i][0] - at[0], loop[i][1] - at[1]))
    e, n = loop[k]
    pts = np.column_stack([X[low], Y[low]])
    d = np.hypot(pts[:, 0] - e, pts[:, 1] - n)
    m = int(d.argmin())
    be, bn = pts[m]
    # a step in from the edge, so the rider stands on the bank and not on its lip
    L = float(d[m]) or 1.0
    be, bn = be + (be - e) / L * 0.6, bn + (bn - n) / L * 0.6
    return k, (float(be), float(bn)), float(bed([be], [bn])[0])


def lay(context):
    g = free_water(context)
    out = []
    for site in context["fair_boats"]:
        if site["kind"] != "gondola":
            continue
        loop, at = lay_one(g, site)
        k, (be, bn), gy = stop_for(g, loop, at)
        # the next gondola keeps clear of this one's trip
        for a, b in zip(loop, loop[1:]):
            far = seg_dist(g["X"], g["Y"], a, b) >= APART_M
            g["ok"] &= far
            g["free"] &= far
        g["clear"] = distance_transform_edt(g["free"]) * GRID
        # start the loop at her stop
        ring = loop[:-1]
        ring = ring[k:] + ring[:k]
        ring.append(ring[0])
        keep = launch.simplify(ring, 0.3, {0, len(ring) // 3, 2 * len(ring) // 3})  # a closed ring needs inner anchors
        route = [[round(ring[i][0], 2), round(ring[i][1], 2)] for i in keep]
        out.append({"id": site["id"], "route": route,
                    "stop": {"e": round(be, 2), "n": round(bn, 2), "y": round(gy, 3)}})
    return out


def emit(loops):
    body = json.dumps(loops, separators=(",", ":"))
    return (
        "// SPDX-License-Identifier: GPL-3.0-or-later\n"
        "// GENERATED by tools/lay_gondola_loops_1893.py (T-4407): do not edit.\n"
        "// Each 1893 gondola's round trip, east and north in metres, starting and ending at her stop;\n"
        "// `stop` is where a rider stands on the bank to step in.\n"
        f"export const GONDOLA_LOOPS_1893 = Object.freeze({body});\n"
    )


def check(context):
    text = OUTPUT.read_text()
    loops = json.loads(re.search(r"Object\.freeze\((\[.*\])\);", text).group(1))
    water = launch.water_shape()
    circ = circuit_line()
    bed, level = launch.bed_sampler()
    ids = sorted(b["id"] for b in context["fair_boats"] if b["kind"] == "gondola")
    assert sorted(l["id"] for l in loops) == ids, "one loop for every gondola"
    worst_bank, worst_lane, worst_depth, worst_moored, worst_swept, total = 1e9, 1e9, 1e9, 1e9, 1e9, 0
    for l in loops:
        line = LineString(l["route"])
        assert l["route"][0] == l["route"][-1], f"{l['id']}: the loop closes"
        assert water.contains(line), f"{l['id']}: the loop leaves the water"
        coords = list(line.segmentize(1.0).coords)
        s0 = Point(l["route"][0])
        worst_bank = min(worst_bank, min(Point(p).distance(water.boundary) for p in coords if Point(p).distance(s0) > STOP_FREE_M))
        worst_lane = min(worst_lane, line.distance(circ))
        xs, ys = zip(*coords)
        worst_depth = min(worst_depth, float((level - bed(xs, ys)).min()))
        for a, b in BRIDGES:
            assert line.distance(LineString([a, b])) >= BRIDGE_M - 1.5, f"{l['id']}: the loop runs under a bridge"
        for e, n, r in standing_rings(context):
            assert line.distance(Point(e, n)) >= r + RING_M - 1.5, f"{l['id']}: the loop runs into the boat at {e}, {n}"
        s = l["stop"]
        assert not water.contains(Point(s["e"], s["n"])), f"{l['id']}: her stop is in the water"
        assert Point(l["route"][0]).distance(Point(s["e"], s["n"])) <= STOP_BANK_MAX_M + 2.5, f"{l['id']}: her stop is far from her"
        swept, where = hull_sweep(l["route"], bed, level)
        assert swept >= HULL_SWEEP_M - 0.05, f"{l['id']}: her hull is in {swept:.2f} m of water at {where[0]:.1f}, {where[1]:.1f}"
        worst_swept = min(worst_swept, swept)
        assert line.length > 120, f"{l['id']}: a round trip of {line.length:.0f} m"
        (e0, n0), (e1, n1) = l["route"][0], l["route"][1]
        L01 = math.hypot(e1 - e0, n1 - n0)
        hx, hy = zip(*hull_points(e0, n0, (e1 - e0) / L01, (n1 - n0) / L01))
        moored = float((level - bed(list(hx), list(hy))).min())
        assert moored >= DRAFT_M + 0.05, f"{l['id']}: at her stop part of her hull is in {moored:.2f} m of water"
        worst_moored = min(worst_moored, moored)
        total += line.length
    lines = [LineString(l["route"]) for l in loops]
    for i in range(len(lines)):
        for j in range(i + 1, len(lines)):
            gap = lines[i].distance(lines[j])
            assert gap >= APART_M - 1.5, f"{loops[i]['id']} and {loops[j]['id']} row within {gap:.1f} m of each other"
    assert worst_bank >= MIN_CLEAR_M - 1.0, f"a loop runs {worst_bank:.1f} m from a bank"
    assert worst_lane >= LANE_M - 1.5, f"a loop comes {worst_lane:.1f} m from the launches' line"
    assert worst_depth >= MIN_DEPTH_M - 0.1, f"a loop crosses {worst_depth:.2f} m of water"
    print(f"1893 gondola loops: {len(loops)} round trips, {total:.0f} m in all, at least {worst_bank:.1f} m from a bank, "
          f"{worst_lane:.1f} m from the launches' line, in at least {worst_depth:.2f} m of water; "
          f"moored alongside in at least {worst_moored:.2f} m; never less than {worst_swept:.2f} m under her hull")


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check", action="store_true")
    args = cli.parse_args()
    context = launch.read(launch.CONTEXT)
    if not args.check:
        OUTPUT.write_text(emit(lay(context)))
    check(context)


if __name__ == "__main__":
    main()
