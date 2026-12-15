#!/usr/bin/env python3
"""Check surface links and station access on the South Side elevated."""
import json
from collections import defaultdict
from pathlib import Path

from shapely.geometry import LineString, Point, box
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
context = json.loads((ROOT / "data/context/1933.json").read_text())
street = next(b for b in context["batches"] if b["id"] == "streets")
prefix = "south_side_l_"
links, prior = defaultdict(list), []
for e, n, x, y, key, name in street["rows"]:
    line = LineString([(e, n), (x, y)])
    if key.startswith(prefix):
        links[key[len(prefix):]].append(line)
    else:
        prior.append(line)

assert len(links) == 31
roads = {k: unary_union(lines) for k, lines in links.items()}
grid = unary_union(list(roads.values()))
assert grid.buffer(.01).geom_type == "Polygon", "Disconnected South Side street"
assert grid.bounds[0] >= 805 and grid.bounds[2] >= 1150
assert roads["state"].length > 4950 and roads["wabash"].length > 4950

stations = {
    "12": (923, -2137), "18": (932, -3199), "22": (933, -3743),
    "26": (938, -4569), "29": (942, -4977), "31": (945, -5382),
    "33": (950, -5791), "35": (954, -6183), "39": (963, -6997),
}
east = unary_union(prior)
for key, (e, n) in stations.items():
    line = roads[key]
    assert line.distance(east) < .01, key
    for avenue in ["state", "wabash"]:
        assert line.intersects(roads[avenue]), (key, avenue)
    # In both directions each stair has a 2.42 m approach slab reaching
    # 6.4 m south of the street axis. Test the whole lip against the walk.
    for side in [-1, 1]:
        a = e + side*9
        lip = LineString([(a-1.21, n-6.4), (a+1.21, n-6.4)])
        assert line.buffer(street["width_m"]/2+1.9).covers(lip), (key, side)
        assert line.distance(Point(a, n-6.4)) > street["width_m"]/2

walks = grid.buffer(street["width_m"]/2+1.9)
for m in context["background_massing"]["masses"]:
    e, n, w, d = (m[k] for k in ("e", "n", "w", "d"))
    if e-w/2 > walks.bounds[2]:
        continue
    assert not walks.intersects(box(e-w/2, n-d/2, e+w/2, n+d/2)), (e, n)
print(len(links), "roads,", round(grid.length), "metres connected,",
      len(stations)*2, "elevated stair approaches")
