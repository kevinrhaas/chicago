"""Check the reconstructed gate path in October 8 scene metres. Run from chicago/4d."""
import json
from math import cos, radians, sin
from pathlib import Path

from shapely import LineString, Point, Polygon


def read(name):
    return json.loads(Path(name).read_text())


def main():
    card = read("data/sidecars/1871/court_house_square_1871.json")
    assert card["target_date"] == "1871-10-08"
    layout = card["attributes"]["composition"]["value"]
    ground = read("data/landmarks/1871.json")
    paths = next(row for row in ground["grounds"] if row["id"] == "court_house_square_walks_1871")
    walks = [Polygon(poly["pts"]) for poly in paths["polys"] if poly["kind"] == "flag_walk"]
    assert len(walks) == 5 and all(p.is_valid for p in walks)
    diagonal = walks[-1]
    pos = card["placement"]
    c, s = cos(radians(pos["rotation_deg"])), sin(radians(pos["rotation_deg"]))

    def place(u, v):
        return pos["local_e"] + c * u + s * v, pos["local_n"] - s * u + c * v

    masonry = []
    for block in layout["blocks"]:
        x, y, u, v = block["box"]
        masonry.append(Polygon([place(x, y), place(u, y), place(u, v), place(x, v)]))
    lamps = [Point(place(*lamp["at"])) for lamp in layout["lamps"]]
    planting = {t["id"]: t for t in read("data/street_trees/1871.json")["ground_trees"]
                if t["ground"] == "court_house_square"}
    assert len(planting) == 19
    for key, u, v in [("06", 81.5, 106.2), ("08", 85.0, 101.0)]:
        tree = planting["court_house_square." + key]
        assert tree["kind"] == "young" and tree["form"] == "high_head" and tree["scale"] == 0.60
        assert Point(tree["e"], tree["n"]).distance(Point(place(u, v))) < 0.01
    trees = [Point(t["e"], t["n"]) for t in planting.values()]
    for label, features in [("masonry", masonry), ("lamp axes", lamps), ("tree axes", trees)]:
        clearance = min(diagonal.distance(feature) for feature in features)
        print(f"Clearance to {label}: {clearance:.3f} m")
        assert clearance > 0
    surfaces = read("data/context/1871.json")["walk_surfaces"]
    clark = next(row for row in surfaces if row["id"] == "clark_street_0052__3018_walk_1")
    flags = LineString([clark["a"], clark["b"]]).buffer(clark["width_m"] / 2, cap_style="flat")
    for label, other in [("Clark Street", flags), ("north wing", walks[-2])]:
        overlap = diagonal.intersection(other).area
        print(f"Contact with {label}: {overlap:.3f} m²")
        assert overlap > 0


if __name__ == "__main__":
    main()
