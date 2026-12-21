"""Project October tree axes into the two browser diagnostics in README.md.

These are plan rays. A trunk position tells us where to inspect the photograph
and the renderer, but does not predict the outline of a crown.
"""

import json
from math import cos, hypot, radians, sin
from pathlib import Path


def load(path):
    return json.loads(Path(path).read_text())


def place(name, u, v):
    record = load(f"data/sidecars/1871/{name}_1871.json")
    assert record["target_date"] == "1871-10-08"
    site = record["placement"]
    c, s = cos(radians(site["rotation_deg"])), sin(radians(site["rotation_deg"]))
    return site["local_e"] + c * u + s * v, site["local_n"] - s * u + c * v


def column(point, eye, heading, focal, width):
    x, y = point[0] - eye[0], point[1] - eye[1]
    c, s = cos(radians(heading)), sin(radians(heading))
    return width / 2 + focal * (c * x - s * y) / (s * x + c * y)


def main():
    court = "cook_county_court_house"
    station = "chicago_pumping_station"
    photo = load(f"data/reference_views/{court}_1871/loc_1s12325.json")
    rotation = load(f"data/sidecars/1871/{court}_1871.json")["placement"]["rotation_deg"]
    square = place(court, *photo["eye"][:2]), photo["yaw_deg"] + rotation, photo["focal_px"] / 2, 800
    # Mirror the Clark x coordinates as review.mjs does for the distributed print.
    avenue = (1012.033, 1072.962), 60.84659, -2363.283, 1000
    trees = load("data/street_trees/1871.json")
    records = {t["id"]: t for t in trees["trees"] + trees["ground_trees"]}
    for label, view, coordinates in [
        ("Cupola", square, place(court, 44.62, 19.81)),
        ("North stair", square, place(court, 37.97, 45.70)),
        ("Pavilion", avenue, place(station, 21.64, -1.2)),
        ("Stack", avenue, place(station, 18.1, 24.39)),
    ]:
        print(f"{label} x {column(coordinates, *view):.1f}")
    for name in ("court_house_square.04", "court_house_square.05", "court_house_square.10",
                 "tree.00411", "tree.00412"):
        tree = records[name]
        xy = tree["e"], tree["n"]
        view = square if tree.get("ground") else avenue
        # review.mjs selects street trees within these two site radii.
        included = (tree.get("ground") == "court_house_square"
                    or hypot(xy[0] - 519, xy[1] + 327) < 95
                    or hypot(xy[0] - 1167, xy[1] - 1150) < 93)
        print(f"{name} x {column(xy, *view):.1f}, {'included' if included else 'outside crop'}")


if __name__ == "__main__":
    main()
