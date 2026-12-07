#!/usr/bin/env python3
"""No 1871 filler building stands in a landmark or in another building (Kevin, 2026-12-04).

The 1871 city's filler buildings are the generated rows (data/context/1871.json), the added
and named fronts of data/context/1871/street_walls.json and the river lots of
data/context/1871/river_front_1871.json. renderers/web/js/city-context.js drops a row whose
middle is inside a structure's footprint, a structure's corner inside the row, or a corner of
the row taken REACH_M in from its walls inside the footprint. This check takes the rows that
survive those rules and tests each over its whole plan, not only its corners: points over the
row, REACH_M in from its walls, may stand in no landmark footprint and in no other surviving
row (the parts of one named building excepted). Kevin found three that did: a front on
Randolph Street inside the Court House square, two beside the Chamber of Commerce and a wood
and coal yard's front in the Palmer House.

  python3 tools/check_1871_filler_overlaps.py            exit 1 on any overlap
  python3 tools/check_1871_filler_overlaps.py --self-test
"""
import argparse
import collections
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
from build_1871_street_walls import REACH_M, inside, landmark_polys  # noqa: E402

CELL = 50


def frame(b):
    r = -b["bearing_deg"] * math.pi / 180
    return math.cos(r), math.sin(r)


def at(b, x, z):
    c, s = frame(b)
    return (b["e"] + c * x + s * z, b["n"] + s * x - c * z)


def inbox(b, e, n, pad=0.0):
    c, s = frame(b)
    dx, dz = e - b["e"], -(n - b["n"])
    return abs(c * dx - s * dz) < b["width_m"] / 2 + pad and abs(s * dx + c * dz) < b["depth_m"] / 2 + pad


def grid(b, reach=REACH_M):
    w, d = b["width_m"] / 2 - reach, b["depth_m"] / 2 - reach
    if w <= 0 or d <= 0:
        return [(b["e"], b["n"])]
    nx, nz = max(2, int(w * 2) + 1), max(2, int(d * 2) + 1)
    return [at(b, -w + 2 * w * i / (nx - 1), -d + 2 * d * j / (nz - 1)) for i in range(nx) for j in range(nz)]


def load():
    ctx = json.load(open(ROOT / "data/context/1871.json"))
    sw = json.load(open(ROOT / "data/context/1871/street_walls.json"))
    rf = json.load(open(ROOT / "data/context/1871/river_front_1871.json"))
    named = {bd["id"] for bd in sw["buildings"]}
    owner_of = {rid: bd["id"] for bd in sw["buildings"] for rid in bd["rows"]}
    F = sw["fields"]["fill"]
    rows = [dict(b, src="generated", owner=owner_of.get(b["id"])) for b in ctx["buildings"]]
    for r in sw["fill"]:
        x = dict(zip(F, r))
        rows.append(dict(x, src="street wall", owner=x["profile_or_building"] if x["profile_or_building"] in named else None))
    rows += [dict(b, src="river lot", owner=None) for b in rf["buildings"]]
    return rows, landmark_polys()


def audit(rows, lms):
    cells = collections.defaultdict(list)
    boxes = []
    for lid, P in lms:
        e0, e1 = min(p[0] for p in P), max(p[0] for p in P)
        n0, n1 = min(p[1] for p in P), max(p[1] for p in P)
        boxes.append((lid, P))
        for i in range(int(e0 // CELL), int(e1 // CELL) + 1):
            for j in range(int(n0 // CELL), int(n1 // CELL) + 1):
                cells[(i, j)].append(len(boxes) - 1)

    def near(b):
        rad = math.hypot(b["width_m"], b["depth_m"]) / 2
        seen = set()
        for i in range(int((b["e"] - rad) // CELL), int((b["e"] + rad) // CELL) + 1):
            for j in range(int((b["n"] - rad) // CELL), int((b["n"] + rad) // CELL) + 1):
                for k in cells[(i, j)]:
                    if k not in seen:
                        seen.add(k)
                        yield boxes[k]

    def dropped(b):   # city-context.js droppedByStructure
        for _, P in near(b):
            # city-context.js contains(r, e, n, pad = .25): a landmark corner within 0.25 m of the row
            # drops it (2026-12-04, T-3955: Wood's Museum's back corner 0.01 m outside a Clark Street row)
            if inside(b["e"], b["n"], P) or any(inbox(b, e, n, pad=.25) for e, n in P):
                return True
            w, d = max(b["width_m"] / 2 - REACH_M, 0), max(b["depth_m"] / 2 - REACH_M, 0)
            if not b["owner"] and any(inside(*at(b, sx * w, sz * d), P) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))):
                return True
        return False

    standing = [b for b in rows if not dropped(b)]
    problems = []
    for b in standing:
        g = grid(b)
        for lid, P in near(b):
            if any(inside(e, n, P) for e, n in g):
                problems.append(f"{b['src']} {b['id']} stands more than {REACH_M} m inside {lid}")
                break
    rc = collections.defaultdict(list)
    for k, b in enumerate(standing):
        rc[(int(b["e"] // 40), int(b["n"] // 40))].append(k)
    for k, b in enumerate(standing):
        g = None
        for i in range(int(b["e"] // 40) - 1, int(b["e"] // 40) + 2):
            for j in range(int(b["n"] // 40) - 1, int(b["n"] // 40) + 2):
                for m in rc[(i, j)]:
                    if m <= k:
                        continue
                    o = standing[m]
                    if b["owner"] and o["owner"] == b["owner"]:
                        continue
                    if math.dist((b["e"], b["n"]), (o["e"], o["n"])) > (math.hypot(b["width_m"], b["depth_m"]) + math.hypot(o["width_m"], o["depth_m"])) / 2:
                        continue
                    g = g or grid(b)
                    if any(inbox(o, e, n) for e, n in g) or any(inbox(b, e, n) for e, n in grid(o)):
                        problems.append(f"{b['src']} {b['id']} and {o['src']} {o['id']} stand more than {REACH_M} m in each other")
    return len(rows), len(standing), problems


def self_test():
    lm = [("a_landmark", [(0, 0), (20, 0), (20, 20), (0, 20)])]
    row = {"e": 21, "n": 10, "width_m": 10, "depth_m": 10, "bearing_deg": 0, "src": "generated", "owner": None, "id": "t"}
    plus_a = {"e": 60, "n": 10, "width_m": 20, "depth_m": 4, "bearing_deg": 0, "src": "generated", "owner": None, "id": "pa"}
    plus_b = {"e": 60, "n": 10, "width_m": 4, "depth_m": 20, "bearing_deg": 0, "src": "street wall", "owner": None, "id": "pb"}
    ok = {"e": 25.0, "n": 10, "width_m": 10, "depth_m": 10, "bearing_deg": 0, "src": "generated", "owner": None, "id": "ok"}
    _, standing, _ = audit([row], lm)
    assert standing == 0, "a row reaching 4 m into a landmark was not dropped"
    _, _, p = audit([plus_a, plus_b], lm)
    assert p and "pa" in p[0], "two rows crossing in a plus were not refused"
    _, standing, p = audit([ok], lm)
    assert standing == 1 and not p, "a row touching a landmark's line was refused"
    print("filler overlaps self-test: PASS (a row reaching in is dropped, a plus crossing refused, a touching row kept)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--self-test", action="store_true")
    args = ap.parse_args()
    if args.self_test:
        self_test()
        return 0
    n, standing, problems = audit(*load())
    js = (ROOT / "renderers/web/js/city-context.js").read_text()
    m = re.search(r"const REACH_M = ([0-9.]+);", js)
    if not m or float(m.group(1)) != REACH_M or "innerCorners(r).some" not in js:
        problems.append(f"city-context.js no longer drops a row reaching REACH_M = {REACH_M} m into a structure, as this check assumes")
    for p in problems[:60]:
        print("  FAIL ", p)
    print(f"1871 filler buildings: {standing} of {n} stand; "
          + ("none in a landmark or in each other" if not problems else f"{len(problems)} overlap(s)"))
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
