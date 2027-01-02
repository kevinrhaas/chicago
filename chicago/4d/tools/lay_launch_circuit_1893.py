"""Lay the 1893 electric launch circuit through the lagoons (T-4407).

Flinn, p. 20: the launches made an hour-long circuit through the lagoons, the Grand
Basin and the North Pond, with landings at the buildings (p. 81 Horticulture, p. 123
the Woman's Building). The guide gives the circuit and the landings, not the line a
boat held on the water: this lays one (docs/LIBERTIES.md L-1893-launch-circuit).

The line is found on the epoch's water mask: a shortest path that keeps to the middle
of the water, clear of the moored and drifting craft that do not run the circuit
(the gondolas and the pier study's boats), through ordered waypoints. It is held
straight and true through each landing berth and through the three places the scene
draws a launch under way, so a launch starts the day exactly where it was drawn. A
reach used both ways (the North Pond channel, the North Canal) keeps two lanes.

Writes renderers/web/js/launch-circuit-1893-route.js. --check re-reads the written
route and checks it against the mask and the craft instead of laying it again.
"""
from __future__ import annotations

import argparse
import heapq
import json
import math
import re
from pathlib import Path

import numpy as np
from scipy.ndimage import distance_transform_edt
from shapely import contains_xy
from shapely.geometry import LineString, Point, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
MASK = ROOT / "data/terrain/epochs/e1893_jackson_park/water_mask.geojson"
HEIGHTS = ROOT / "data/terrain/epochs/e1893_jackson_park/heightfield.json"
CONTEXT = ROOT / "data/context/1893.json"
PIER_BOATS = ROOT / "renderers/web/js/fair-boats-1893.js"
OUTPUT = ROOT / "renderers/web/js/launch-circuit-1893-route.js"

GRID = 2.0
BOX = (4300, 5400, -12250, -10600)  # e0, e1, n0, n1
# A launch is 3.07 m in the beam. The line keeps its middle this far from a bank or
# another craft's ring, and prefers the middle of the water.
MIN_CLEAR_M = 1.8
CHECK_CLEAR_M = 2.4
RING_MARGIN_M = 4.5
# The bed shelves up to every bank. Keep the line where the water is at least this deep (m):
# a launch draws 0.6 m, and her sides lie 1.5 m out from it.
MIN_DEPTH_M = 0.75
CHECK_DEPTH_M = 0.65
HOLD_M = 14.0  # straight before and after a berth or a drawn launch
# The storage-battery boats stayed off Lake Michigan (Higinbotham, pp. 313-314). These two
# bars close the lagoons where they open to the lake: across the North Inlet, and at the
# Grand Basin's water gate under the Peristyle. e0, e1, n0, n1.
GATES = [
    {"id": "north_inlet", "box": [4930, 4950, -11040, -10920]},
    {"id": "basin_water_gate", "box": [5240, 5260, -11850, -11780]},
]
# Where the circuit passes under each bridge: the bridge's axis (a to b, as fair-crossings-1893.js
# and island-crossings-1893.js draw it) and the distance along it of the opening a launch's awning
# clears by 10 cm, measured on the drawn spans; `run`, how far either side the line holds square (tools/test_launch_circuit_1893.mjs measures it again).
PASSAGES = {
    "island_marine_cafe": {"a": [4472, -11010], "b": [4511, -11028], "at": 21.75},
    "island_illinois": {"a": [4470, -10946.7], "b": [4536.11, -10953.44], "at": 29.0, "run": 8.5},
    "island_fisheries": {"a": [4491, -11131], "b": [4559.98, -11101.57], "at": 38.25},
    "north_canal_bridge": {"a": [4707.054, -11682.541], "b": [4777.949, -11649.896], "at": 37.1, "run": 10},
    "electricity_basin_bridge": {"a": [4802.103, -11903.368], "b": [4873.143, -11877.815], "at": 33.95, "run": 10},
    "island_camp_north": {"a": [4536, -11632], "b": [4561, -11682], "at": 28.0},
    "island_rose_garden": {"a": [4397, -11542.64], "b": [4455, -11542.65], "at": 28.5},
    "island_ho_o_den": {"a": [4400, -11220.8], "b": [4456, -11220.44], "at": 25.0},
}
LAKE_POINTS = [(5390, -10700), (5390, -11500), (5390, -12200)]

# The circuit, in order, from the Woman's Building landing. ("stop", id) is a landing,
# ("site", id) a drawn launch the line passes true, and a bare pair a turning point.
WAYPOINTS = [
    ("stop", "womans_landing"),
    (4372, -11050), ("pass", "island_marine_cafe"), ("pass", "island_illinois"),
    (4470, -10845), (4365, -10825), (4380, -10800), (4440, -10797),
    ("site", "north_pond_launch"),
    (4560, -10830), ("pass", "island_illinois"), ("pass", "island_marine_cafe"), ("pass", "island_fisheries"),
    ("site", "east_lagoon_launch"),
    (4653, -11561), ("pass", "north_canal_bridge"), (4799, -11817), ("pass", "electricity_basin_bridge"),
    ("site", "basin_launch"),
    (5151, -11881), (5043, -11937), ("pass", "electricity_basin_bridge"), (4801, -11817), ("pass", "north_canal_bridge"),
    (4619, -11685), ("pass", "island_camp_north"), (4435, -11613), ("pass", "island_rose_garden"),
    ("stop", "horticulture_landing"),
    ("pass", "island_ho_o_den"),
    ("stop", "womans_landing"),
]


def read(path):
    return json.loads(path.read_text())


def craft_rings(context):
    """Every inland craft that does not run the circuit: (e, n, radius)."""
    rings = [(b["e"], b["n"], b["length_m"] / 2) for b in context["fair_boats"] if b["kind"] != "launch"]
    text = PIER_BOATS.read_text()
    for kind, e, n in re.findall(r"\['(sail|japan|gondola|launch)',(\d+),(-\d+),", text):
        rings.append((float(e), float(n), 6.0 if kind in ("sail", "japan") else 5.5))
    return rings


def bed_sampler():
    """The epoch's bed (m), bilinear, as the browser's terrain reads it."""
    from scipy.ndimage import map_coordinates
    meta = read(HEIGHTS)
    raw = np.fromfile(HEIGHTS.with_name(meta["bin"]), dtype="<i2").reshape(meta["rows"], meta["cols"])
    grid = raw.astype(float) * meta["scale"] + meta["offset"]

    def sample(e, n):
        e, n = np.asarray(e, float), np.asarray(n, float)
        return map_coordinates(grid, [(n - meta["origin_n"]) / meta["cell_m"], (e - meta["origin_e"]) / meta["cell_m"]], order=1, mode="nearest")

    return sample, meta["water_surface_m"]


def water_shape():
    mask = read(MASK)
    return unary_union([shape(f["geometry"]) for f in mask["features"]])


def lay(context):
    e0, e1, n0, n1 = BOX
    es = np.arange(e0, e1, GRID) + GRID / 2
    ns = np.arange(n1, n0, -GRID) - GRID / 2
    X, Y = np.meshgrid(es, ns)
    free = contains_xy(water_shape(), X, Y)
    H, W = free.shape
    ij = lambda e, n: (int((n1 - n) / GRID), int((e - e0) / GRID))
    en = lambda i, j: (e0 + (j + .5) * GRID, n1 - (i + .5) * GRID)
    for e, n, r in craft_rings(context):
        free &= np.hypot(X - e, Y - n) > r + RING_MARGIN_M
    bed, water_level = bed_sampler()
    free &= (water_level - bed(X, Y)) >= MIN_DEPTH_M
    clear = distance_transform_edt(free) * GRID
    penalty = np.zeros_like(clear)
    steps = [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1),
             (-2, -1), (-2, 1), (2, -1), (2, 1), (-1, -2), (1, -2), (-1, 2), (1, 2)]

    def path(a, b):
        sa, sb = ij(*a), ij(*b)
        best, prev, queue = {sa: 0.0}, {}, [(0.0, sa)]
        while queue:
            _, u = heapq.heappop(queue)
            if u == sb:
                break
            for di, dj in steps:
                v = (u[0] + di, u[1] + dj)
                if not (0 <= v[0] < H and 0 <= v[1] < W):
                    continue
                c = clear[v]
                end = min(math.hypot(v[0] - s[0], v[1] - s[1]) for s in (sa, sb)) * GRID < HOLD_M
                if c < MIN_CLEAR_M and not (end and c >= 1):
                    continue
                g = best[u] + math.hypot(di, dj) * GRID * (1 + 6 / max(c, 1) + penalty[v])
                if g < best.get(v, 1e18):
                    best[v], prev[v] = g, u
                    heapq.heappush(queue, (g + math.hypot(v[0] - sb[0], v[1] - sb[1]) * GRID, v))
        if sb not in prev:
            raise SystemExit(f"no water path from {a} to {b}")
        cells = [sb]
        while cells[-1] != sa:
            cells.append(prev[cells[-1]])
        return [en(*c) for c in reversed(cells)]

    def snap(p):
        # A turning point is a hint: the most open water within 40 m of it.
        i0, j0 = ij(*p)
        best = None
        for di in range(-20, 21):
            for dj in range(-20, 21):
                i, j = i0 + di, j0 + dj
                if 0 <= i < H and 0 <= j < W:
                    score = min(clear[i, j], 20) - 0.4 * math.hypot(di, dj) * GRID
                    if best is None or score > best[0]:
                        best = (score, (i, j))
        return en(*best[1])

    sites = {b["id"]: b for b in context["fair_boats"]}
    # Each stop or drawn launch becomes a straight run: HOLD_M astern of it, it, HOLD_M ahead.
    legs, held, stops = [], [], []
    for item in WAYPOINTS:
        if isinstance(item[0], str) and item[0] == "pass":
            g = PASSAGES[item[1]]
            (ae, an), (be, bn) = g["a"], g["b"]
            L = math.hypot(be - ae, bn - an)
            pe, pn = ae + (be - ae) * g["at"] / L, an + (bn - an) * g["at"] / L
            # square across the bridge, the way the circuit is going
            fe, fn = -(bn - an) / L, (be - ae) / L
            last = legs[-1][1][-1]
            if (pe - last[0]) * fe + (pn - last[1]) * fn < 0:
                fe, fn = -fe, -fn
            h = g.get("run", 6.5)  # past the deck's edge either side
            run = [(pe - fe * h, pn - fn * h), (pe, pn), (pe + fe * h, pn + fn * h)]
            legs.append(("pass", run, "pass", item[1]))
        elif isinstance(item[0], str):
            kind, sid = item
            s = sites[sid]
            b = math.radians(s["heading"])
            fe, fn = math.sin(b), math.cos(b)
            run = [(s["e"] - fe * HOLD_M, s["n"] - fn * HOLD_M), (s["e"], s["n"]), (s["e"] + fe * HOLD_M, s["n"] + fn * HOLD_M)]
            legs.append(("run", run, kind, sid))
        else:
            legs.append(("point", [snap(item)], None, None))
    pts, locked = [], set()
    marks = []
    # The last waypoint repeats the first: the line closes on the first point laid.
    legs[-1] = ("close", [None], None, None)
    for k, (what, run, kind, sid) in enumerate(legs):
        if what == "close":
            run = [pts[0]]
        if pts:
            seg = path(pts[-1], run[0])[1:-1]
            seg = [pts[-1]] + seg + [run[0]]
            pts += seg[1:]
            used = np.ones_like(clear, dtype=bool)
            for p in seg:
                used[ij(*p)] = False
            penalty += np.where(distance_transform_edt(used) * GRID < 8, 3.0, 0.0)
            if what == "close":
                break
        else:
            pts.append(run[0])
        if what in ("run", "pass"):
            start = len(pts) - 1
            pts += run[1:]
            locked.update(range(start, len(pts)))
            if what == "run":
                marks.append((len(pts) - 2, kind, sid))
    # Chaikin smoothing off the locked runs, three passes.
    for _ in range(3):
        out, lock2, mark2 = [], set(), {}
        index = {i: m for i, *m in marks}
        for i, p in enumerate(pts):
            if i in locked or i == 0 or i == len(pts) - 1:
                if i in index:
                    mark2[len(out)] = index[i]
                if i in locked:
                    lock2.add(len(out))
                out.append(p)
                if i + 1 < len(pts) and not (i in locked and i + 1 in locked):
                    q = pts[i + 1]
                    out.append((p[0] * .75 + q[0] * .25, p[1] * .75 + q[1] * .25))
                continue
            q = pts[i + 1]
            if i + 1 in locked:
                out.append(p)
            else:
                out.append((p[0] * .75 + q[0] * .25, p[1] * .75 + q[1] * .25))
                out.append((p[0] * .25 + q[0] * .75, p[1] * .25 + q[1] * .75))
        pts, locked = out, lock2
        marks = [(i, *m) for i, m in mark2.items()]
    # Thin the line (it is drawn by straight runs between points) to 30 cm of the smooth one.
    keep = simplify(pts, 0.3, {i for i, *_ in marks} | locked)
    index = {i: m for i, *m in marks}
    route, places = [], []
    for i in keep:
        if i in index:
            places.append({"kind": index[i][0], "id": index[i][1], "at": len(route)})
        route.append([round(pts[i][0], 2), round(pts[i][1], 2)])
    return route, places


def simplify(pts, tol, fixed):
    keep = {0, len(pts) - 1} | set(fixed)
    anchors = sorted(keep)

    def rdp(a, b):
        if b <= a + 1:
            return
        (ax, ay), (bx, by) = pts[a], pts[b]
        L = math.hypot(bx - ax, by - ay) or 1e-9
        worst, wi = 0, None
        for i in range(a + 1, b):
            px, py = pts[i]
            d = abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / L
            if d > worst:
                worst, wi = d, i
        if worst > tol:
            keep.add(wi)
            rdp(a, wi)
            rdp(wi, b)

    for a, b in zip(anchors, anchors[1:]):
        rdp(a, b)
    return sorted(keep)


def emit(route, places):
    gates = [{"id": g["id"], "pts": [[g["box"][0], g["box"][2]], [g["box"][1], g["box"][2]], [g["box"][1], g["box"][3]], [g["box"][0], g["box"][3]]]}
             for g in GATES]
    body = json.dumps({"route": route, "places": places, "gates": gates}, separators=(",", ":"))
    return (
        "// SPDX-License-Identifier: GPL-3.0-or-later\n"
        "// GENERATED by tools/lay_launch_circuit_1893.py (T-4407): do not edit.\n"
        "// The 1893 electric launch circuit, east and north in metres, from the Woman's Building\n"
        "// landing round to it again. `places` index the route at each landing and drawn launch;\n"
        "// `gates` bar the two ways out to the lake.\n"
        f"export const LAUNCH_CIRCUIT_1893 = Object.freeze({body});\n"
    )


def check(context):
    text = OUTPUT.read_text()
    doc = json.loads(re.search(r"Object\.freeze\((\{.*\})\);", text).group(1))
    route, places = doc["route"], doc["places"]
    water = water_shape()
    line = LineString(route)
    assert route[0] == route[-1], "the circuit closes on itself"
    bank = water.boundary
    worst = min(Point(p).distance(bank) for p in line.segmentize(1.0).coords)
    assert water.contains(line), "the circuit leaves the water"
    assert worst >= CHECK_CLEAR_M, f"the circuit runs {worst:.1f} m from a bank"
    bed, water_level = bed_sampler()
    xs, ys = zip(*line.segmentize(1.0).coords)
    depth = water_level - bed(xs, ys)
    assert depth.min() >= CHECK_DEPTH_M, f"the circuit crosses {depth.min():.2f} m of water at {xs[depth.argmin()]:.1f}, {ys[depth.argmin()]:.1f}"
    for e, n, r in craft_rings(context):
        gap = line.distance(Point(e, n)) - r
        assert gap >= CHECK_CLEAR_M + 1.5, f"the circuit runs {gap:.1f} m from the craft at {e}, {n}"
    sites = {b["id"]: b for b in context["fair_boats"]}
    want = {("stop", "womans_landing"), ("stop", "horticulture_landing"), ("site", "north_pond_launch"),
            ("site", "east_lagoon_launch"), ("site", "basin_launch")}
    assert {(p["kind"], p["id"]) for p in places} == want, places
    for p in places:
        s = sites[p["id"]]
        e, n = route[p["at"]]
        assert math.hypot(e - s["e"], n - s["n"]) < 0.02, f"{p['id']} is not on the circuit"
        a, b = route[p["at"] - 1], route[p["at"] + 1]
        bearing = math.degrees(math.atan2(b[0] - a[0], b[1] - a[1])) % 360
        assert abs((bearing - s["heading"] + 540) % 360 - 180) < 0.5, f"{p['id']} faces {bearing:.1f}"
    from scipy.ndimage import label
    e0, e1, n0, n1 = BOX
    es = np.arange(e0, e1, GRID) + GRID / 2
    ns = np.arange(n1, n0, -GRID) - GRID / 2
    X, Y = np.meshgrid(es, ns)
    wet = contains_xy(water, X, Y)
    for g in doc["gates"]:
        (ga, gb), (gc, gd) = g["pts"][0], g["pts"][2]
        wet &= ~((X >= ga) & (X <= gc) & (Y >= gb) & (Y <= gd))
        assert line.distance(Point((ga + gc) / 2, (gb + gd) / 2)) > 40, f"the circuit runs through the {g['id']} gate"
    lab, _ = label(wet)
    ij = lambda e, n: (int((n1 - n) / GRID), int((e - e0) / GRID))
    mine = lab[ij(*route[0])]
    for p in LAKE_POINTS:
        assert lab[ij(*p)] != mine, f"the lagoons still open to the lake at {p}"
    for bid, g in PASSAGES.items():
        axis = LineString([g["a"], g["b"]])
        hits = line.intersection(axis)
        hits = [hits] if hits.geom_type == "Point" else list(getattr(hits, "geoms", []))
        assert hits, f"the circuit does not pass under {bid}"
        for h in hits:
            k = Point(g["a"]).distance(h)
            assert abs(k - g["at"]) < 0.3, f"the circuit passes under {bid} {k:.2f} m along it, not at its opening ({g['at']})"
    length = line.length
    print(f"1893 launch circuit: {length:.0f} m, {len(route)} points, {len(places)} landings and drawn launches on it, "
          f"at least {worst:.1f} m from a bank, in at least {depth.min():.2f} m of water")
    return length


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check", action="store_true")
    args = cli.parse_args()
    context = read(CONTEXT)
    if not args.check:
        route, places = lay(context)
        OUTPUT.write_text(emit(route, places))
    check(context)


if __name__ == "__main__":
    main()
