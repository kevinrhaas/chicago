"""T-4484. Reconcile street entries, using Chicago's October 8 plan in local metres.

Run from chicago/4d with Python 3, without writing any generated city files.
"""
from collections import Counter, defaultdict
import json
from math import dist
from pathlib import Path
import sys
from types import SimpleNamespace

sys.path.insert(0, str(Path.cwd() / "generators"))
from city_1871_emit import City, segdist, _cross


def read(path):
    return json.loads(Path(path).read_text())


def short(name):
    words = name.lower().replace(".", " ").split()
    words[-1] = {"st": "street", "ave": "avenue", "pl": "place"}.get(words[-1], words[-1])
    if len(words) > 2 and words[0] in "n s w e north south west east".split():
        words = words[1:]
    return " ".join(words).replace("la salle", "lasalle").replace("canalport", "canal port")


def gap(a, b, c, d):
    if _cross(a, b, c, d):
        return 0.
    return min(segdist(a, c, d), segdist(b, c, d), segdist(c, a, b), segdist(d, a, b))


def endpoint(street, other):
    a, b = short(street), short(other)
    # Wells north of the river retains its own identity. The warrant on Taylor is south.
    if other == "Wells st" and street == "Taylor st":
        b = "fifth avenue"
    if cross[frozenset((a, b))]:
        return "junction"
    if not lines[a] or not lines[b]:
        return "missing line or limit"
    return "%.1f m apart" % min(gap(*x, *y) for x in lines[a] for y in lines[b])


def paving_test():
    # Test just the three candidate corridors through the real surface planner. No rivers or
    # district guesses are used as evidence here. We count only blocks it marks report_1871.
    streets = {"West Adams Street", "West Washington Street", "West Randolph Street"}
    runs = [(s, [s["a"], s["b"]]) for s in ctx["streets"] if s["name"] in streets]
    city = City.__new__(City)
    city.junctions = ctx["junctions"]
    city.division = lambda _: "west"
    city.river_distance = lambda _: 1
    city.river_index = SimpleNamespace(bins=defaultdict(list))
    city.district = lambda *_: "core"
    out, plan = city.surface_plan(runs)
    metres = Counter()
    for (s, pts), blocks in zip(out, plan):
        for a, b, (kind, basis) in zip(pts, pts[1:], blocks):
            if basis == "report_1871":
                assert kind == "woodblock"
                metres[s["name"]] += dist(a, b)
    assert set(metres) == streets, metres
    assert all(abs(metres[s] - n) < 3 for s, n in zip(sorted(streets), (815.6, 1319., 1219.9)))
    # The real city redistributes the rest of the allocation. Check published
    # segments and each division as well as the isolated three corridors.
    drawn = Counter()
    for street in ctx["streets"]:
        if street["name"] in streets and street["surface_basis"] == "report_1871":
            assert street["surface"] == "woodblock"
            drawn[street["name"]] += dist(street["a"], street["b"])
    assert all(abs(drawn[s] - metres[s]) < .1 for s in streets)
    for kind, key in (("woodblock", "woodblock_lineal_ft"), ("setts", "boulder_lineal_ft")):
        for division, surfaces in ctx["paving"]["lengths_m"].items():
            assert surfaces.get(kind, 0.) <= pav["totals"][key].get(division, 0.) * .3048 + .051
    print("Directly attributed metres", dict(metres))


ctx = read("data/context/1871.json")
fur = read("data/street_furniture/1871.json")
pav = read("data/context/1871/paving_1871.json")
rec = read("data/research/street_furniture_1871.json")
assert ctx["target_date"] == fur["target_date"] == "1871-10-08"
lines, cross = defaultdict(list), defaultdict(list)
for s in ctx["streets"]:
    if s["name"]:
        lines[short(s["name"])].append((s["a"], s["b"]))
assert Counter(s["name_basis"] for s in ctx["streets"] if not s["name"]) == {"unread": 1772, "reconstructed": 213}
for j in ctx["junctions"]:
    cross[frozenset(map(short, j[2:]))].append(j)
assert endpoint("Taylor st", "Wells st") == "238.7 m apart"
assert not lines["central avenue"] and lines["centre avenue"]
assert cross[frozenset(("randolph street", "southwestern avenue"))]
assert all(cross[frozenset((n, "reuben street"))] for n in ("adams street", "washington street"))
paving_test()
outstanding = set(ctx["paving"]["unlocated"])
reviewed = set()
for r in pav["stretches"]:
    street, start, end = (r[k] for k in ("street", "from", "to"))
    text = f"{street}: {start} to {end}"
    if text in outstanding:
        reviewed.add(text)
        print(r.get("warrant", r["locator"]), text, endpoint(street, start), endpoint(street, end))
assert reviewed == outstanding
assert len(reviewed) == 30
assert not any(text.startswith(("W. Adams st:", "W. Washington st:", "W. Randolph st:")) for text in reviewed)
for s in ctx["streets"]:
    if s["name"] in ("West Adams Street", "West Washington Street", "West Randolph Street"):
        lo, hi = {"West Adams Street": (-3212, -2396), "West Washington Street": (-3622, -2402),
                  "West Randolph Street": (-2111, -789)}[s["name"]]
        if lo < (s["a"][0] + s["b"][0]) / 2 < hi:
            assert (s["surface"], s["surface_basis"]) == ("woodblock", "report_1871")

placed = {i["box"]: i for i in fur["items"] if i["kind"] == "fire_alarm_box"}
stations = {i["box"]: i for i in rec["fire_alarm"]["stations"]}
pending = {i["box"]: i for i in fur["unplaced"] if i["kind"] == "fire_alarm_box"}
assert not placed.keys() & pending.keys()
assert placed.keys() | pending.keys() == stations.keys()
for box in (49, 51, 156, 173, 182, 327):
    st = stations[box]
    matches = [j for j in ctx["junctions"] if set(j[2:]) == set(st["streets"])]
    assert len(matches) == 1
    it = placed[box]
    assert dist((it["e"], it["n"]), matches[0][:2]) < 30
    assert it["y_m"] == ctx["surface_heights_m"]["walk"]
    assert it["grade"] == "inferred"
assert (len(placed), len(pending)) == (120, 51)
assert "August" in fur["kinds"]["fire_alarm_box"]["rule_note"]
for i in fur["unplaced"]:
    if i["kind"] == "fire_alarm_box":
        entry = stations[i["box"]]
    elif i["kind"] == "fire_hydrant":
        entry = next(h for h in rec["hydrants"]["listed"] if h["text"] == i["text"])
    else:
        assert i["why"].startswith("withdrawn")
        continue
    print(i.get("box", "H"), entry["text"], i["why"], endpoint(*entry["streets"]) if entry.get("streets") else "")
assert sum(i["kind"] == "fire_hydrant" for i in fur["unplaced"]) == 8
assert sum(i["why"].startswith("withdrawn") for i in fur["unplaced"]) == 2
assert not any("tobacconist" in i["kind"] for i in fur["items"])
print("Stations", len(placed), "placed,", len(pending), "unplaced")
