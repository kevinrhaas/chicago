"""Check the generated South Side blocks against both maps and the elevated."""
import json
from pathlib import Path

import numpy as np
from shapely.geometry import LineString, box
from shapely.ops import unary_union

from fair_elevated_blocks_1933 import END, SOURCE, TRACE, WEST, profiles, viaduct
from fair_elevated_streets_1933 import CROSSINGS
from fair_mainland_1933 import projection, read

DATA = Path(__file__).resolve().parents[1] / "data"


def check():
    city = read(DATA / "context/1933.json")
    group = city["background_massing"]
    trace = read(WEST)
    assert SOURCE in city["source_ids"]
    assert set(trace["source_ids"]) <= set(group["source_ids"])
    raster = read(TRACE / "context_inputs.json")["usgs_raster"]
    x0, y0, step = projection(read(TRACE / "south_side.json"), raster,
                              read(TRACE / "registration.json"))
    boundary = x0 + (END-.5)*step
    ink = np.zeros((raster["size_px"][1], END), dtype=bool)
    for y, *runs in trace["rows"]:
        assert len(runs) % 2 == 0
        for a, b in zip(runs[::2], runs[1::2]):
            assert 0 <= a < b <= END
            ink[y, a:b] = True
    # T-4400 lot buildings ("kit") are checked by test_south_fabric_1933.py.
    west = [m for m in group["masses"] if m["e"] < boundary and not m.get("kit")]
    assert len(west) > 400 and {m["style"] for m in west} == {0, 1, 2, 3}
    assert len(json.dumps({"background_massing": {"masses": west}}, indent=2)) < 100000
    plans = []
    palette = profiles(read(DATA / "context/1904.json"))
    for m in west:
        assert "sheet" not in m and m["bearing_deg"] == 0
        assert (m["height_m"], m["color"]) in palette[m["style"]]
        e, n, w, d = (m[k] for k in ("e", "n", "w", "d"))
        plan = box(e-w/2, n-d/2, e+w/2, n+d/2)
        assert box(800, -7140, boundary, -1960).covers(plan)
        a, b = (round((v-x0)/step) for v in (e-w/2, e+w/2))
        p, q = (round((y0-v)/step) for v in (n+d/2, n-d/2))
        cells = ink[p:q+1, a:b+1]
        assert cells.size >= 28 and cells.all(), (e, n)
        plans.append(plan)
    district = unary_union(plans)
    assert abs(sum(p.area for p in plans) - district.area) < .01
    axis, stations = viaduct()
    assert district.distance(axis) > 13
    assert len(stations) == 8
    for station in stations:
        assert 0 < district.distance(station) < 25, station.bounds
    # The additional 33rd Street platform fits the existing reservation.
    # Check the actual nine-stop line as well as the district envelope.
    pts = [(923, -1960)]
    for key, _, _, e, n, _ in CROSSINGS:
        if key in {"12", "18", "22", "26", "29", "31", "33", "35", "39"}:
            pts.extend([(e, n+55), (e, n-55)])
            assert district.disjoint(box(e-12, n-55, e+12, n))
    assert len(pts) == 19
    axis = LineString([*pts, (963, -7140)])
    assert district.distance(axis) > 13
    streets = next(b for b in city["batches"] if b["id"] == "streets")
    grid = unary_union([LineString([r[:2], r[2:4]]) for r in streets["rows"]])
    assert district.distance(grid) > 8.5
    print(len(west), "masses,", round(district.area), "square metres of developed land,",
          round(district.distance(axis), 2), "m clear of the elevated centreline,",
          round(district.distance(grid), 2), "m clear of the street centrelines")


if __name__ == "__main__":
    check()
