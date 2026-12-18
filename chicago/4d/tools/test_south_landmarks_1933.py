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


if __name__ == "__main__":
    check()
