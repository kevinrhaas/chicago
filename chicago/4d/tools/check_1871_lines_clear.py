#!/usr/bin/env python3
"""Nothing in the 1871 city stands on a line a car, omnibus, hack or train runs (Kevin, 2026-12-25).

The owner, 2026-12-25, riding the N. Clark St. - City Limits horse car: "the car drove through the
building blocking the line", "there are a lot of buildings blocking that line no lines should be
blocked by buildings", "breaking through porches too". Each line's whole moving width is swept over
everything standing, not only the walls' outlines:

  lines      the horse railways' tracks, the omnibuses' and hacks' rounds (data/transport/
             horse_railways_1871.json) and every laid railway track (data/railway/1871.json), each
             as wide as what runs on it and MARGIN_M more a side
  buildings  the generated rows, the street walls' fronts and the river lots, each with its porch or
             stoop, its front steps and its back steps (generators/building_reach_1871.py);
             the skyline landmarks and the named structures
  yards      the lots' fences and the things set in them (data/lots/1871.json)
  street     lamps, poles, posts, hydrants, boxes and goods (data/street_furniture/1871.json) and
             every tree's trunk
  goods      the docks' heaps of lumber, cord wood and coal, the river front's freight, drays and
             derricks, and the wagons and hacks parked at the stands and depots

A named structure a line is MEANT to run into (a depot's train shed) is listed in RUNS_THROUGH with
the reason. A landmark drawn from parts is read part by part, so a fence's gate and a shed's open end
need no such line.

  python3 tools/check_1871_lines_clear.py            exit 1 when anything stands on a line
  python3 tools/check_1871_lines_clear.py --list     every one, by line
  python3 tools/check_1871_lines_clear.py --self-test
"""
import argparse
import collections
import json
import math
import sys
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
sys.path.insert(0, str(ROOT / "generators"))
from building_reach_1871 import box, entrance_boxes, pitched  # noqa: E402
from check_1871_buildings_off_ways import CONTEXT, RAILWAY, rows  # noqa: E402

TRANSPORT = ROOT / "data/transport/horse_railways_1871.json"
LOTS = ROOT / "data/lots/1871.json"
FURNITURE = ROOT / "data/street_furniture/1871.json"
TREES = ROOT / "data/street_trees/1871.json"
LANDMARKS = ROOT / "data/landmarks/1871.json"
RIVER_FRONT = ROOT / "data/context/1871/river_front_1871.json"
PARKED = ROOT / "data/transport/parked/placements.json"

MARGIN_M = 0.3            # clear air kept beside a car
TRAIN_HALF_M = 1.5        # half a passenger coach's width (data/trains/1871.json: 2.7-3.0 m)
TRAIN_MARGIN_M = 0.1      # a yard's lamps and posts stand closer to a car than a street's do
EAVES_M = 0.35            # a filler roof's overhang past its walls
TRUNK_R_M = 0.25
CAR_H_M = 3.0             # what stands lower than this is in a car's way
STEP_OVER_M = 0.4         # a platform or a sill lower than this runs beside or under it
# what a line is meant to run into: id -> (the lines' names begin with, why)
RUNS_THROUGH = {
    "great_central_depot_1871": (("ic_shed_", "ic_main_w"), "the depot's train shed, open at its south end: its tracks end inside"),
    "cnw_wells_street_depot_1871": (("cnw_shed_", "cnw_wells_", "cnw_yard_"), "the depot's train shed, open at both ends for its tracks"),
    "michigan_southern_rock_island_depot_1871": (("ms_main_", "ms_depot_"), "the depot's train shed, its tracks in through the south arches"),
    "old_city_cemetery_1871": (("north_clark_street_",), "its footprint is the open ground the graves are laid out in; none stands within 9 m of the track"),
}


def solid(b):
    """A filler building with its eaves, its porch or stoop, its front steps and its back steps."""
    w, d = b["width_m"] / 2, b["depth_m"] / 2
    o = EAVES_M if pitched(b) else 0
    return unary_union([Polygon(q) for q in [box(b, -w - o, w + o, -d - o, d + o)] + entrance_boxes(b)])


def massing(L):
    """What a landmark's own parts stand on, below a car's roof: a fence's gates and a shed's open
    ends stay open, and what hangs over a car or lies flat under it is not in its way."""
    a = math.radians(L["bearing"])
    c, s = math.cos(a), math.sin(a)
    out = []
    for _, x, z, y, w, h, d, *_ in L["parts"]:
        if y < CAR_H_M and y + h > STEP_OVER_M:
            out.append(Polygon([(L["e"] + c * u + s * v, L["n"] - s * u + c * v) for u, v in
                                ((x - w / 2, z - d / 2), (x + w / 2, z - d / 2), (x + w / 2, z + d / 2), (x - w / 2, z + d / 2))]))
    return unary_union(out)


def lines():
    """[(kind, name, LineString, half width)]"""
    out = []
    h = json.loads(TRANSPORT.read_text())
    car = h["car"]["width_m"] / 2 + MARGIN_M
    out += [("horse car", r["section"], LineString(r["pts"]), car) for r in h["rails"]]
    for key in ("omnibus", "hacks"):
        half = max(h[key]["width_m"], h[key]["track_m"]) / 2 + MARGIN_M
        out += [(key, r["id"], LineString(r["loop"]), half) for r in h[key]["runs"]]
    out += [("train", t["id"], LineString(t["centreline_local_m"]), TRAIN_HALF_M + TRAIN_MARGIN_M)
            for t in json.loads(RAILWAY.read_text())["tracks"]]
    return out


def post(e, n, r):
    return Point(e, n).buffer(r) if r > 0 else Point(e, n)


def turned(e, n, bearing, x0, x1, z0, z1):
    """A rectangle about (e, n): x across the bearing (degrees from north), z along it, metres."""
    a = math.radians(bearing)
    c, s = math.cos(a), math.sin(a)
    return Polygon([(e + c * x + s * z, n - s * x + c * z) for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))])


def goods_draws(seed):
    """river-front-1871.js `rnd`: the draws a pile's size is read from."""
    h = (int(seed) & 0xFFFFFFFF) or 1
    while True:
        h = (h ^ (h << 13)) & 0xFFFFFFFF
        h ^= h >> 17
        h = (h ^ (h << 5)) & 0xFFFFFFFF
        yield h / 4294967296


def goods():
    """What stands on the docks and in the yards behind them, as town-1871.js `standingThings1871` reads
    it: the heaps of lumber, cord wood and coal, the river front's freight, drays and derricks, and
    the wagons parked at the depots and stands."""
    out = [("goods", f"{g['id']}[{i}] ({p['kind']})", Polygon(p["pts"]).buffer(0))
           for g in json.loads(LANDMARKS.read_text())["grounds"] if "heaps" in g["id"] for i, p in enumerate(g["polys"])]
    props = json.loads(RIVER_FRONT.read_text())["props"]
    for i, d in enumerate(props["yard"]):
        h = d["heading_deg"]
        if d["kind"] == "wagon":
            out.append(("goods", f"yard:{i} (dray)", turned(d["e"], d["n"], h + 90, -.95, .95, -1.85, 4.3)))
        else:
            cap = .125 if d["kind"] == "lumber" else 0
            w, l = d["d"] / 2 + cap, d["w"] / 2 + cap
            out.append(("goods", f"yard:{i} ({d['kind']})", turned(d["e"], d["n"], h, -w, w, -l, l)))
    for key, along, across in (("freight", (2.4, 2.2), (1.6, 1.4)), ("walk_goods", (1.8, 1.2), (.9, .5))):
        for i, d in enumerate(props[key]):
            r = goods_draws(d["seed"])
            l, w = (along[0] + next(r) * along[1]) / 2, (across[0] + next(r) * across[1]) / 2
            out.append(("goods", f"{key}:{i} ({d['goods']})", turned(d["e"], d["n"], d["heading_deg"] + 90, -w, w, -l, l)))
    out += [("goods", f"derrick:{i}", Point(d["e"], d["n"]).buffer(.3)) for i, d in enumerate(props["derricks"])]
    bodies = {"farm_box_w01": (-.95, .95, -1.85, 1.75), "studebaker_brougham_1893": (-1., 1., -1.95, 4.45)}
    for r in json.loads(PARKED.read_text())["scenes"]["1871"]:
        out.append(("goods", f"parked {r['id']}", turned(*r["at_local_enu_m"][:2], r["bearing_deg"], *bodies.get(r["model"], (-1., 1., -2., 2.)))))
    return out


def obstacles():
    """[(kind, id, geometry)]"""
    from build_1871_street_walls import landmark_polys
    ctx = json.loads(CONTEXT.read_text())
    out = [("building", b["id"], solid(b)) for b in rows()]
    out += [("landmark", L["id"], massing(L)) for L in json.loads(LANDMARKS.read_text())["landmarks"]]
    out += [("structure", i, Polygon(p).buffer(0)) for i, p in landmark_polys()]
    out += [("tree", t["id"], Point(t["e"], t["n"]).buffer(TRUNK_R_M)) for t in ctx["trees"]]
    trees = json.loads(TREES.read_text())
    out += [("tree", t["id"], Point(t["e"], t["n"]).buffer(TRUNK_R_M)) for t in trees["trees"] + trees["ground_trees"]]
    flat = trees["outer_trees"]["rows"]
    out += [("tree", f"outer.{i // 4:05d}", Point(flat[i] / 100, flat[i + 1] / 100).buffer(TRUNK_R_M)) for i in range(0, len(flat) - 3, 4)]
    from lay_1871_street_furniture import ITEM_R_M
    out += [("street", f"{t['id']} ({t['kind']})", post(t["e"], t["n"], ITEM_R_M[t["kind"]] - .01))
            for t in json.loads(FURNITURE.read_text())["items"] if t["kind"] in ITEM_R_M]
    lots = json.loads(LOTS.read_text())
    names = {v: k for k, v in lots["item_kinds"].items()}
    from lay_1871_lots import REAR_SIZE
    from rear_yards_1871 import STANDS
    room = {**REAR_SIZE, **STANDS}
    for lot in lots["lots"]:
        bid, e, n, bearing = lot[:4]
        a = math.radians(bearing)
        c, s = math.cos(a), math.sin(a)
        # the lot's frame: x to the house's right, y out of its front, decimetres
        at = lambda x, y: (e + (c * x + s * y) / 10, n + (-s * x + c * y) / 10)  # noqa: E731
        f = lot[8]
        for k in range(0, len(f), 5):
            p, q = at(f[k + 1], f[k + 2]), at(f[k + 3], f[k + 4])
            out.append(("fence", bid, LineString([p, q]) if p != q else Point(p)))
        g = lot[9]
        for k in range(0, len(g), 5):
            # a privy, a dray or a freight platform takes the room it is laid out with (T-4643)
            w, d = room.get(names[g[k]], (.8, .8))
            out.append(("yard", f"{bid}[{k // 5}] ({names[g[k]]})",
                        turned(*at(g[k + 1], g[k + 2]), bearing + g[k + 3] * 15, -w / 2, w / 2, -d / 2, d / 2)))
    return out + goods()


def audit(ls, obs):
    """{(line kind, line): [(obstacle kind, id, metres into the line's width)]}"""
    tree = STRtree([o[2] for o in obs])
    hits = collections.defaultdict(dict)
    for kind, name, line, half in ls:
        for i in tree.query(line, predicate="dwithin", distance=half - 1e-6):
            okind, oid, geom = obs[i]
            if okind in ("landmark", "structure") and oid in RUNS_THROUGH and name.startswith(RUNS_THROUGH[oid][0]):
                continue
            deep = half - line.distance(geom)
            key = (okind, oid)
            hits[kind, name][key] = max(deep, hits[kind, name].get(key, 0))
    return hits


def self_test():
    house = {"id": "h", "e": 0, "n": 0, "width_m": 9, "depth_m": 12, "bearing_deg": 0, "kit": "timber_hip"}
    s = solid(house)
    e0, n0, e1, n1 = s.bounds
    front = max(abs(n0), abs(n1))
    assert 6 + 1.9 <= front <= 6 + 3, ("the porch and its steps stand before the walls", s.bounds)
    track = lambda n: [("horse car", "t", LineString([(-50, n), (50, n)]), 1.365)]  # noqa: E731
    obs = [("building", "h", s)]
    assert audit(track(0), obs), "a track through a house is found"
    out = 1 if abs(n1) > abs(n0) else -1
    assert audit(track(out * (6 + 2.5)), obs), "a track through a porch only is found"
    assert not audit(track(out * (6 + 5)), obs), "a track clear of the porch is not"
    fence = {"e": 0, "n": 0, "bearing": 0, "parts": [["box", x, 0, 0, 40, 2.3, .1, "lumber"] for x in (-24, 24)]}
    gate = lambda e: [("omnibus", "t", LineString([(e, -9), (e, 9)]), 1.3)]  # noqa: E731
    assert not audit(gate(0), [("landmark", "f", massing(fence))]), "a round through a fence's gate is not found"
    assert audit(gate(20), [("landmark", "f", massing(fence))]), "a round through the fence is"
    print("check_1871_lines_clear self-test: ok")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.self_test:
        self_test()
        return 0
    ls, obs = lines(), obstacles()
    hits = audit(ls, obs)
    count = 0
    for (kind, name), got in sorted(hits.items()):
        count += len(got)
        for (okind, oid), deep in sorted(got.items(), key=lambda kv: -kv[1])[: None if a.list else 12]:
            print(f"  {kind} {name}: {okind} {oid} stands {deep:.2f} m into it")
    print(f"{len(ls)} lines, {len(obs)} things standing: {count} on a line")
    if count:
        print("FAIL: something stands on a line in 1871", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
