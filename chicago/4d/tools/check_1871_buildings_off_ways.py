#!/usr/bin/env python3
"""No 1871 filler building stands on a way more than dev already has (T-4183).

The owner, 2026-12-13, on drawing the town to the traced 1868-9 Sanborn sheets: "just make sure
you don't start needing to shift things to block roads or rails or walkways etc". This check
counts the 1871 city's filler buildings (the generated rows of data/context/1871.json, the added
fronts of data/context/1871/street_walls.json and the river lots of
data/context/1871/river_front_1871.json) that stand on a way:

  * surface  more than GRACE_M into a drawn carriageway, plank walk or crossing
             (data/context/1871.json walk_surfaces: each a segment and its width)
  * deck     more than GRACE_M onto a bridge deck or a quay (walk_decks)
  * rail     within RAIL_CLEAR_M of a laid track's centreline (data/railway/1871.json), the
             clearance generators/city_1871_emit.py keeps a generic lot from a track

and fails when any count rises above BASELINE, the counts dev had when the check was written.
A count that falls is reported, so the baseline can be lowered with the change that lowers it.

  python3 tools/check_1871_buildings_off_ways.py            exit 1 above the baseline
  python3 tools/check_1871_buildings_off_ways.py --list     the buildings counted, by kind
  python3 tools/check_1871_buildings_off_ways.py --self-test
"""
import argparse
import json
import math
import sys
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[1]
CONTEXT = ROOT / "data/context/1871.json"
WALLS = ROOT / "data/context/1871/street_walls.json"
RIVER = ROOT / "data/context/1871/river_front_1871.json"
RAILWAY = ROOT / "data/railway/1871.json"

GRACE_M = 0.15      # a front may touch a walk's outer edge (tools/seat_1871_structures_off_streets.py)
RAIL_CLEAR_M = 2.4  # generators/city_1871_emit.py RAIL_CLEAR_M
# dev 52d16e9d5 (2026-12-18), the day the check was written
BASELINE = {"surface": 0, "deck": 0, "rail": 13}   # the 13: river lots on the North Branch quays by its tracks


def footprint(b):
    r = -math.radians(b["bearing_deg"])
    c, s = math.cos(r), math.sin(r)
    w, d = b["width_m"] / 2, b["depth_m"] / 2
    return Polygon([(b["e"] + c * x + s * z, b["n"] + s * x - c * z) for x, z in ((-w, -d), (w, -d), (w, d), (-w, d))])


def rows():
    out = [dict(b, src="generated") for b in json.loads(CONTEXT.read_text())["buildings"]]
    if WALLS.exists():
        sw = json.loads(WALLS.read_text())
        F = sw["fields"]["fill"]
        out += [dict(zip(F, r), src="street wall") for r in sw["fill"]]
    if RIVER.exists():
        out += [dict(b, src="river lot") for b in json.loads(RIVER.read_text())["buildings"]]
    return out


def ways(ctx, tracks):
    surf = [LineString([w["a"], w["b"]]).buffer(w["width_m"] / 2, cap_style="flat") for w in ctx["walk_surfaces"]
            if w["width_m"] > 0 and w["a"] != w["b"]]
    decks = [Polygon(d["pts"]) for d in ctx.get("walk_decks", []) if len(d.get("pts") or []) >= 3]
    rails = [LineString(t) for t in tracks if len(t) >= 2]
    return surf, decks, rails


def audit(buildings, surf, decks, rails):
    trees = {k: (STRtree(v), v) for k, v in (("surface", surf), ("deck", decks), ("rail", rails))}
    hits = {k: [] for k in trees}
    for b in buildings:
        p = footprint(b)
        if not p.is_valid or p.area <= 0:
            continue
        core = p.buffer(-GRACE_M)
        for kind, (tree, geoms) in trees.items():
            if kind == "rail":
                near = tree.query(p, predicate="dwithin", distance=RAIL_CLEAR_M)
                if len(near):
                    hits[kind].append(b)
            elif not core.is_empty and len(tree.query(core, predicate="intersects")):
                hits[kind].append(b)
    return hits


def tracks():
    if not RAILWAY.exists():
        return []
    return [t["centreline_local_m"] for t in json.loads(RAILWAY.read_text())["tracks"]]


def self_test():
    ctx = {"walk_surfaces": [{"a": [0, 0], "b": [100, 0], "width_m": 12}], "walk_decks": [{"pts": [[200, 0], [210, 0], [210, 10], [200, 10]]}]}
    surf, decks, rails = ways(ctx, [[[0, 50], [100, 50]]])
    b = lambda e, n, w=8, d=8: {"e": e, "n": n, "width_m": w, "depth_m": d, "bearing_deg": 0, "id": f"{e},{n}"}
    on_road, touching, clear, on_deck, by_rail = b(50, 2), b(50, 6 + 4 + .05), b(50, 20), b(205, 5), b(50, 50 + 4 + 2)
    h = audit([on_road, touching, clear, on_deck, by_rail], surf, decks, rails)
    assert [x["id"] for x in h["surface"]] == ["50,2"], h["surface"]
    assert [x["id"] for x in h["deck"]] == ["205,5"], h["deck"]
    assert [x["id"] for x in h["rail"]] == ["50,56"], h["rail"]
    turned = dict(on_road, bearing_deg=0, n=-20, e=50, width_m=4, depth_m=60)   # deep across the road
    assert audit([turned], surf, decks, rails)["surface"], "a building turned across a road is counted"
    print("check_1871_buildings_off_ways self-test: ok")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.self_test:
        self_test()
        return 0
    ctx = json.loads(CONTEXT.read_text())
    rs = rows()
    hits = audit(rs, *ways(ctx, tracks()))
    bad = []
    for kind, got in hits.items():
        n = len(got)
        print(f"1871 buildings on a way ({kind}): {n} (dev baseline {BASELINE[kind]})")
        if a.list:
            for x in got:
                print(f"  {x['src']} {x['id']}")
        if n > BASELINE[kind]:
            bad.append(f"{kind}: {n} > {BASELINE[kind]}")
        elif n < BASELINE[kind]:
            print(f"  fewer than the baseline: lower BASELINE[{kind!r}] to {n}")
    print(f"{len(rs)} filler buildings checked")
    if bad:
        print("FAIL: more 1871 buildings stand on a way than dev had: " + "; ".join(bad), file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
