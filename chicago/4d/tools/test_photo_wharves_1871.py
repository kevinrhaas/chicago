#!/usr/bin/env python3
"""T-4388. Audit generated cargo and working positions against both banks of the river."""
import json
import math
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "data/context"
quays = {q["id"]: q for q in json.loads((DATA / "1871.json").read_bytes())["walk_decks"] if q["kind"] == "quay"}
front = json.loads((DATA / "1871/river_front_1871.json").read_bytes())
spots = json.loads((DATA / "1871/river_work_spots.json").read_bytes())["work_spots"]


def distance_from_water(q, item):
    # Discover the exposed edge independently of the generator's index convention.
    a, b = [pt for pt in q["pts"] if pt not in q["land_edge"]]
    length = math.dist(a, b)
    tangent = [(v-u)/length for u, v in zip(a, b)]
    inland = [-tangent[1], tangent[0]]

    def project(p, unit):
        return sum((v-u)*d for u, v, d in zip(a, p, unit))

    depth = project(q["land_edge"][0], inland)
    if depth < 0:
        inland = [-v for v in inland]
    p = item["e"], item["n"]
    assert -.01 <= project(p, tangent) <= length + .01, item
    dist = project(p, inland)
    assert 0 < dist < abs(depth), item
    if "goods" not in item:
        angle = math.radians(item["heading_deg"])
        assert math.sin(angle)*inland[0] + math.cos(angle)*inland[1] < -.999, item
    return dist


# Work spots are stored in decimetres after rounding the objects to cm.
# Allow their maximum diagonal quantization error (5.5 cm on each axis).
tolerance = math.hypot(.055, .055)
offsets = {"mooring_post": .55, "gangplank": 1.2, "derrick": 2.2}
served = set()
places = set()
for spot in spots:
    k = spot["kind"]
    if k in offsets:
        q = quays[spot["quay"]]
        assert abs(distance_from_water(q, spot) - offsets[k]) < tolerance, spot
        if k == "gangplank":
            served.add(q["id"])
    if k in ("derrick", "freight_pile"):
        places.add((spot["quay"], k, spot["e"], spot["n"]))
assert served == {k for k, q in quays.items() if math.dist(*q["land_edge"]) >= 4}
assert {q["pts"].index(q["land_edge"][0]) for q in quays.values()} == {0, 3}
for name, k in (("derricks", "derrick"), ("freight", "freight_pile")):
    assert front["props"][name]
    for item in front["props"][name]:
        assert (item["quay"], k, round(item["e"], 1), round(item["n"], 1)) in places
        dist = distance_from_water(quays[item["quay"]], item)
        assert dist >= (2.19 if k == "derrick" else 2.99), item
bank = [b for b in front["buildings"] if b.get("faces")]
assert bank and all(front["loading_columns"][b["id"]][0][0] == "front" for b in bank)
print(f"Checked {len(served)} working quays, both bank orientations and {len(bank)} loading fronts.")
