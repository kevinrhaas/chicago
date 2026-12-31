"""Check the T-4401 South Side landmarks on the compiled 1933 context."""
import json
from pathlib import Path
from shapely.affinity import rotate
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union
from south_landmarks_1933 import buildings

ROOT = Path(__file__).resolve().parents[1] / "data"


def check():
    ctx = json.loads((ROOT / "context/1933.json").read_text())
    sites = {s["id"]: s for d in ctx["fair_districts"] for s in d["buildings"]}
    roads = [(LineString((r[:2], r[2:4])), b["width_m"] / 2 + 2.2, r[5])
             for b in ctx["batches"] for r in b["rows"]]
    rails = ctx["rail_yards"]
    masses = [rotate(box(m["e"] - m["w"] / 2, m["n"] - m["d"] / 2, m["e"] + m["w"] / 2, m["n"] + m["d"] / 2),
                     -m["bearing_deg"]) for m in ctx["background_massing"]["masses"]]
    others = [Polygon(p["pts"]) for d in ctx["fair_districts"] for s in d["buildings"]
              if s.get("custom") != "south_side_landmark" for p in s["parts"]]
    for s in buildings():
        assert sites[s["id"]] == s, s["id"]
        assert s["custom"] == "south_side_landmark" and s["confidence"] in ("attested", "inferred")
        assert all((ROOT / "sources" / (k + ".json")).exists() for k in s["source_ids"]), s["id"]
        parts = [Polygon(p["pts"]) for p in s["parts"]]
        assert all(g.is_valid and g.exterior.is_ccw for g in parts), s["id"]
        plan = unary_union(parts)
        assert box(800, -7140, 3625, -1955).contains(plan), s["id"]
        for road, margin, name in roads:
            assert plan.distance(road) >= margin - .05, (s["id"], name, round(plan.distance(road), 2))
        assert all(plan.distance(LineString(g["line"])) >= g["count"] * rails["pitch_m"] / 2 + 3
                   for g in rails["groups"]), s["id"]
        assert not any(m.intersects(plan) for m in masses), s["id"]
        assert not any(o.intersects(plan) for o in others), s["id"]
        print(f"{s['id']}: {len(parts)} parts, {plan.area:.0f} square metres, clear of streets and infill")
    # T-4623: the churches keep their recorded plans, and Olivet cites the 1942 view of its steeple
    for sid, bounds in (("quinn_chapel_1933", (1021.8, -4198.9, 1057.5, -4176.1)), ("olivet_baptist_1933", (1706.6, -5419.2, 1755.6, -5386.4))):
        assert unary_union([Polygon(p["pts"]) for p in sites[sid]["parts"]]).bounds == bounds, sid
    assert "olivet_corner_1942" in sites["olivet_baptist_1933"]["source_ids"]
    # T-4623: Michael Reese's entrance court stands open to the corner, as its postcard shows it
    front = sites["michael_reese_hospital_1933"]["parts"][0]["pts"]
    court = Polygon([front[0], [1886.0, -4950.0], [1890.0, -4958.0], front[7]])
    assert not any(m.intersects(court) for m in masses), "a lot building in Michael Reese's court"
    # T-4421: Giles Avenue is drawn past the armory, and nothing the lot model lays stands on it
    giles = [road for road, _m, name in roads if name == "South Giles Avenue"]
    assert giles and sum(g.length for g in giles) > 750, "Giles Avenue drawn from 35th to 39th"
    way = unary_union([g.buffer(10.5 / 2 + .5) for g in giles])
    fab = ctx["south_fabric"]
    on = [m for m in masses if m.intersects(way)]
    on += [p for p in fab["porches"] + fab["sheds"] if way.contains(Polygon(box(p[0] - .5, p[1] - .5, p[0] + .5, p[1] + .5)))]
    assert not on, f"{len(on)} lot buildings, porches or sheds on Giles Avenue"
    assert sites["eighth_regiment_armory_1933"] and min(unary_union([Polygon(p["pts"]) for p in sites["eighth_regiment_armory_1933"]["parts"]]).distance(g) for g in giles) < 12
    # ...and the Coliseum's front is paved to the Wabash walk (the Lawrence photograph)
    col = unary_union([Polygon(p["pts"]) for p in sites["chicago_coliseum_1933"]["parts"]])
    courts = [Polygon(a) for a in fab["aprons"] if Polygon(a).distance(col) < .5 and Polygon(a).area > 500]
    assert courts, "a paved forecourt before the Coliseum"
    print(f"South Giles Avenue: {sum(g.length for g in giles):.0f} m, clear of the lot model; Coliseum forecourt {courts[0].area:.0f} square metres")


if __name__ == "__main__":
    check()
