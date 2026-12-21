"""T-4477. Check 8 October cemetery extents, surviving marker samples and the T-4194 view.

Run from chicago/4d. All geometry uses local east/north metres. The two cemeteries'
bounds are the scene's approximations, never survey lines to assign individual graves.
"""
import json
import math
from pathlib import Path


def read(path):
    return json.loads((Path("data") / (path + ".json")).read_text())


def area(points):
    return abs(sum(x * v - y * u for (x, y), (u, v) in zip(points, points[1:] + points[:1]))) / 2


def inside(p, poly):
    x, y = p
    return sum((y0 > y) != (y1 > y) and x < x0 + (y - y0) * (x1 - x0) / (y1 - y0)
               for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1])) % 2 == 1


def bounds_distance(p, rect):
    x, y = p
    a, b, c, d = rect
    return math.hypot(max(0, a - x, x - c), max(0, b - y, y - d))


def measure(site, parcel, oaks):
    side = read("sidecars/1871/" + site)
    assert side["target_date"] == "1871-10-08"
    pose = side["placement"]
    theta = math.radians(pose["rotation_deg"])
    c, s = math.cos(theta), math.sin(theta)
    e, n = pose["local_e"], pose["local_n"]
    footprint = side["footprint"]["polygon"]
    corners = [(e + x * c + y * s, n - x * s + y * c) for x, y in footprint]
    blocks = read("structures/" + site)["phases"][0]["form"]["composition"]["value"]["blocks"]
    mounds = [b for b in blocks if b.get("wall") == "sod"]
    markers = [b for b in blocks if b.get("marker")]
    print(site, "mounds", len(mounds), "markers", len(markers), "patch m²", area(footprint),
          "parcel m²", round(area(parcel), 1))
    assert all(inside((e + x * c + y * s, n - x * s + y * c), parcel)
               for b in mounds + markers
               for x, y in [((b["box"][0] + b["box"][2]) / 2, (b["box"][1] + b["box"][3]) / 2)])
    if site == "old_city_cemetery_1871":
        def to_patch(p):
            dx, dy = p[0] - e, p[1] - n
            return bounds_distance((dx * c - dy * s, dx * s + dy * c), (0, 0, 62, 78))
        print("City sample from Couch centre, m", round(to_patch((549.2, 2933.2)), 2))
        print("Closest oak to City sample, m", round(min(map(to_patch, oaks)), 2))
        assert min(map(to_patch, oaks)) > 4
        # tools/markets_parks_shots_1871.mjs, couch-tomb. The camera looks west and north.
        # Check the full footprint against the left plane of both frames.
        yaw = math.atan2(549 - 578, 2933 - 2912)
        pitch = math.atan2(-6, math.hypot(29, 21))
        for w, h in [(1280, 800), (390, 780)]:
            edge = math.tan(math.radians(31)) * w / h
            offsets = []
            for x, y in corners:
                dx, dy = x - 578, y - 2912
                across = dx * math.cos(yaw) - dy * math.sin(yaw)
                forward = dx * math.sin(yaw) + dy * math.cos(yaw)
                for height in [0, 6]:
                    depth = forward * math.cos(pitch) + (height - 9) * math.sin(pitch)
                    offsets.append((across + depth * edge) / math.hypot(1, edge))
            print(w, h, "outside left plane, m", round(-max(offsets), 2))
            assert max(offsets) < 0
    if site == "catholic_cemetery_1871":
        # T-4194 catholic-cemetery, looking north-east from above Schiller.
        yaw = math.atan2(160, 290)
        pitch = math.atan2(-110, math.hypot(160, 290))
        f = 400 / math.tan(math.radians(31))
        screen = []
        for x, y in corners:
            dx, dy = x - 600, y - 2230
            forward = dx * math.sin(yaw) + dy * math.cos(yaw)
            depth = forward * math.cos(pitch) - 110 * math.sin(pitch)
            screen.append(((dx * math.cos(yaw) - dy * math.sin(yaw)) * f / depth,
                           (-110 * math.cos(pitch) - forward * math.sin(pitch)) * f / depth))
        assert all(abs(x) < 640 and abs(y) < 400 for x, y in screen)
        print("Catholic sample, 1280 × 800 bounding box in px",
              [round(max(a) - min(a), 1) for a in zip(*screen)])
    return len(mounds), len(markers)


def main():
    data = read("street_trees/1871")
    assert data["summary"]["ground_trees"] == len(data["ground_trees"])
    oaks = [(t["e"], t["n"]) for t in data["ground_trees"] if t.get("form") == "small_oak"]
    assert len(set(oaks)) == len(oaks) == data["grounds"]["city_cemetery_oaks"]["trees"] == 60
    city = next(p for p in read("context/1871/plan")["parks"] if p["id"] == "city_cemetery_remnants")
    cath = next(p for p in read("context/1871/parks_1871")["parks"] if p["id"] == "catholic_cemetery")
    assert all(inside(p, city["polygon"]) for p in oaks)
    clearance = min(bounds_distance(p, (545.02, 2928.62, 553.38, 2937.78)) for p in oaks)
    print("Closest oak to Couch railing, m", round(clearance, 2))
    assert clearance > 5
    assert measure("old_city_cemetery_1871", city["polygon"], oaks) == (167, 154)
    assert measure("catholic_cemetery_1871", cath["polygon"], oaks) == (255, 226)


if __name__ == "__main__":
    main()
