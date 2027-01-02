#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""T-4271. Check the actual 1893 downtown model register against the street and ground layers."""

import json
from itertools import combinations
from pathlib import Path

from shapely.affinity import rotate, translate
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import unary_union

from heightfield import Heightfield
from occupied_footprints import local_polygons

DATA = Path(__file__).resolve().parents[1] / "data"
SCENE = "1893_downtown"


def read(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def placed(geometry, loc):
    # GLB (x,-z) to local east/north, with the same sign as compile_prairie.
    return translate(rotate(geometry, -loc["rotation_deg"], origin=(0, 0)),
                     loc["local_e"], loc["local_n"])


def street_layers(context):
    strips = {}
    for batch in context["batches"]:
        for x, y, e, n, key, _ in batch["rows"]:
            line = LineString([(x, y), (e, n)])
            strips.setdefault(key, []).append(line.buffer(batch["width_m"]/2, cap_style=2))
    # Runs contain three paired edges. The six points together are not a ring.
    bands = [Polygon([a, b, f, e]) for face in context["prairie_walks"]
             for a, b, _, _, e, f in face["runs"]]
    assert bands and all(band.is_valid for band in bands)
    return {k: unary_union(v) for k, v in strips.items()}, unary_union(bands)


def check_rail(record, source, walks):
    key, loc = record["id"], record["placement"]
    # A dry wall outline alone misses the iron gates in front of 213–217
    # East Twentieth. Check the actual lot widths and setbacks of the kits.
    boundary = source["attributes"].get("boundary", {}).get("value", {})
    if "street_line_m" in boundary:
        front = max(u for u, v in source["footprint"]["polygon"])
        fence = front + boundary["street_line_m"]
    elif "street_u_m" in boundary:
        fence = boundary["street_u_m"]
    else:
        assert not key.endswith("_e20th"), key
        return
    rail = placed(LineString([(fence, v) for v in boundary["lot_s_m"]]), loc)
    assert rail.distance(walks) > .05, f"{key}: railing on public walk"


def check_clear(key, p, other, q):
    if not p.intersects(q):
        return
    # compile_prairie allows .01 m² for shared walls rounded to millimetres.
    # Including rear ranges, 1634/36 and Mayer/2011 each share .009 m².
    # The main walls at 1634/36 overlap by .38 mm. Slightly different survey
    # bearings at Mayer reach 1.38 mm at the rear. Also reject any overlap
    # surviving a millimetre setback to each side, even at small corners.
    assert p.intersection(q).area < .01 and p.buffer(-.001).disjoint(q.buffer(-.001)), (
        f"{key} overlaps {other}")


def check_yards(context, field, water, road, walks, plans):
    from prairie_yards_1893 import prairie_yards

    rows = context['prairie_yards']
    assert rows == prairie_yards(box(1200, -3900, 1600, -2900), water, road, context['prairie_houses'])
    lanes = {r['block']: Polygon(r['pts']) for r in rows if r['kind'] == 'lane'}
    assert len(lanes) == 7 and len(rows) == len({r['id'] for r in rows}) == 107
    for block, lane in lanes.items():
        nw, sw, se, ne, _ = lane.exterior.coords
        assert LineString([sw, se]).distance(walks) < .4, block
        # The Calumet bend begins inside the block.
        if block != 'prairie_calumet_18_20':
            assert LineString([nw, ne]).distance(walks) < .4, block
    for block, sid in (("prairie_calumet_18_20", "house_1836_calumet_coach_house"),
                       ("indiana_prairie_18_20", "shed_1834_1900_prairie")):
        assert .24 < plans[sid].distance(lanes[block]) < .26, sid
    occupied = unary_union([*plans.values(), *[Polygon(h['pts']) for key in
                            ('prairie_houses', 'south_fronts', 'downtown_fronts') for h in context[key]]])
    checked = {}
    for row in rows:
        key, pts = row['id'], row['pts']
        assert 'greeley_carlson_1891_92_volume_1' in row['source_ids']
        assert set(row['source_ids']) <= set(context['source_ids'])
        p = Polygon(pts)
        if row['kind'] == 'coach':
            a, b, c, d = pts
            if 'plan_from' in row:
                assert key == 'coach_1893_prairie_1811'
                sc = read(f"sidecars/1904/{row['plan_from']}.json")
                original = placed(Polygon(sc['footprint']['polygon']), sc['placement'])
                assert p.hausdorff_distance(original) < .001
            else:
                # Each door wall parallels the lane, leaving room for the sill.
                assert all(.24 < Point(pt).distance(lanes[row['block']]) < .26 for pt in [a, b]), key
            # Include the paved workyard behind the stable in these checks.
            def rear(x, y):
                return [v + 2*(v-u)/row['depth'] for v, u in zip(x, y)]
            p = Polygon([a, b, rear(c, b), rear(d, a)])
        assert p.is_valid and p.distance(water) > field.cell_m, key
        assert p.disjoint(occupied) and p.disjoint(road) and p.disjoint(walks), key
        assert all(field.covers(*pt) for pt in p.exterior.coords)
        heights = [field.height(*pt) for pt in p.exterior.coords]
        assert min(heights) > field.meta['water_surface_m'] and max(heights)-min(heights) < .025
        assert all(p.disjoint(q) for q in checked.values()), key
        checked[key] = p
    print('7 service lanes and 100 coach houses with clear workyards')


def main():
    context = read(f"context/{SCENE}.json")
    index = read(f"sidecars/{SCENE}/index.json")
    loans = index["context_models"]
    dated = [read(row["sidecar"]) for row in index["structures"]]
    assert len(loans) == 161
    assert len(dated) == 4 and {sc["id"] for sc in dated} == set(read(f"scenes/{SCENE}.json")["structure_ids"])
    assert index["scene"] == context["id"] == SCENE
    assert index["target_date"] == context["date"] == "1893-07-01"
    assert context["terrain_epoch"] == "e1893_downtown"
    epoch = DATA / "terrain/epochs" / context["terrain_epoch"]
    field = Heightfield.load(epoch)
    assert field and field.meta["bounded_walk"]
    water = unary_union([shape(f["geometry"]) for f in read(epoch/"water_mask.geojson")["features"]])
    roads, walks = street_layers(context)
    road = unary_union(list(roads.values()))
    fronts = unary_union([Polygon(h["pts"]) for h in context["downtown_fronts"]])
    plans, bodies, replacements = {}, {}, {}
    by_address = {r["model_reuse"]["address"]: r["id"] for r in loans}
    # The yard may be on either side of its street. Compare each back
    # building to the corresponding frontage, with its own offset direction.
    yards = {
        "doane_house_1827_prairie_coach_house": ("doane_house_1827_prairie", 1),
        "house_1836_calumet_coach_house": ("house_1836_calumet", -1),
        "house_1931_indiana_rear_dwelling": ("house_1931_indiana", 1),
        "first_presbyterian_church_2029_indiana_dwelling": ("first_presbyterian_church_2029_indiana", 1),
        "tucker_smith_house_2140_prairie_coach_house": ("tucker_smith_house_2140_prairie", -1),
    }
    for sc in loans + dated:
        key, loc = sc["id"], sc["placement"]
        assert sc["scene"] == SCENE and sc["target_date"] == index["target_date"], key
        assert key not in plans and loc["vertical_anchor"] in ("terrain", "ground"), key
        assert loc.get("walk_surface_m") is None, key
        avenue, source = "prairie", sc
        if "model_reuse" in sc:
            source = read(f"sidecars/1904/{key}.json")
            check_rail(sc, source, walks)
            address, _, suffix = sc["model_reuse"]["address"].partition(" ")
            avenue = {"": "prairie", "Indiana": "indiana", "Calumet": "calumet",
                      "East 16th": "e16th", "East 18th": "e18th", "Indiana livery": "indiana",
                      "East 20th": "e20th", "East 22nd": "e22nd",
                      "Prairie Avenue conservatory": "prairie"}.get(suffix)
            replacements[key] = key
            if not suffix:
                replacements["prairie_1893_address_" + address] = key
        # Include every solid used by the walker along with modeled
        # rear ranges without their own walking boundaries.
        solid = [Polygon(ring) for ring in local_polygons(sc)]
        bodies[key] = placed(solid[0], loc)
        rectangles = source["attributes"].get("rear_wings", {}).get("value", [])
        wings = [box(u, v, x, y) for u, x, v, y in (r["rect"] for r in rectangles)]
        p = placed(unary_union([*solid, *wings]), loc)
        assert p.is_valid and p.area > 0, key
        assert p.disjoint(fronts) and p.disjoint(road) and p.disjoint(walks), key
        if avenue:
            assert p.distance(roads["prairie_" + avenue]) < 22, f"{key}: off its street"
        elif key in yards:
            host, direction = yards[key]
            front = plans[host]
            assert 20 < direction * (p.centroid.x - front.centroid.x) < 35, key
            assert abs(p.centroid.y - front.centroid.y) < 8 and p.distance(front) < 17, key
        elif key == "shed_1834_1900_prairie":
            south, north = (plans[by_address[n]].centroid for n in ("1900", "1834"))
            assert south.y < p.centroid.y < north.y and 25 < north.x - p.centroid.x < 35, key
        elif suffix.startswith("Calumet Avenue "):
            # The glazed ranges follow the garden bend, well back from the street.
            assert address == "1800" and p.bounds[3] < roads["prairie_e18th"].bounds[1], key
            assert p.distance(roads["prairie_calumet"]) < 42, key
        else:
            host = by_address[address]
            assert suffix.startswith("Prairie Avenue ") and p.centroid.x > plans[host].centroid.x, key
            if key.endswith("_coach_house"):
                assert p.distance(plans[host]) < 45 and 47 < p.distance(roads["prairie_prairie"]) < 73, key
                assert plans[host].bounds[1] - 4 < p.centroid.y < plans[host].bounds[3] + 8, key
            else:
                assert p.distance(plans[host]) <= .04, key
        assert p.distance(water) > field.cell_m, key
        # Check coverage before sampling. Heightfield.height clamps at the edge.
        points = [(loc["local_e"], loc["local_n"]), p.centroid.coords[0]]
        for wall in getattr(p, "geoms", [p]):
            points.extend(wall.exterior.coords)
        assert all(field.covers(*pt) for pt in points), key
        heights = [field.height(*pt) for pt in points]
        assert min(heights) > field.meta["water_surface_m"], key
        assert max(heights) - min(heights) < .025, f"{key}: uneven foundation"
        plans[key] = p

    # The original fronts remain in the document as a fallback when a GLB
    # fails to load. Every suppressed shell should match one replacement,
    # including 16 address-only estimates with different IDs.
    assert len(context["prairie_houses"]) == 64
    retained = {}
    for house in context["prairie_houses"]:
        key, p = house["id"], Polygon(house["pts"])
        if key == "marshall_field_house_1905_prairie":
            # The glasshouse rests 2 m above grade. The same stone bow
            # must support it when only the parent GLB fails to load.
            glass = bodies[key + "_conservatory"]
            pedestal = placed(Polygon(house["plinth"]), dict(local_e=house["e"], local_n=house["n"],
                                                             rotation_deg=house["rotation_deg"]))
            assert house["base"] == 2 and glass.hausdorff_distance(pedestal) < .001
            assert glass.distance(p) < .001
        if key in replacements:
            q = bodies[replacements[key]]
            assert p.intersection(q).area > .99 * max(p.area, q.area), key
        else:
            retained[key] = p
    assert set(retained) == {"sears_meeker_house_1815_prairie",
                             *(f"prairie_1893_address_{n}" for n in (1600, 1619, 2003, 2120)),
                             *(f"prairie_1893_earlier_{n}" for n in (1613, 1615, 1702, 1919, 2013, 2126))}
    for (key, p), (other, q) in combinations(plans.items(), 2):
        check_clear(key, p, other, q)
    # Any subset of exteriors can be present while loading. A neighboring
    # estimate must not collide with the model that has already arrived.
    for house in context["prairie_houses"]:
        key, p = house["id"], Polygon(house["pts"])
        for other, q in plans.items():
            if replacements.get(key) != other:
                check_clear(key, p, other, q)
    check_yards(context, field, water, road, walks, plans)
    for tree in read(f"street_trees/{SCENE}.json")["trees"]:
        stem = Point(tree["e"], tree["n"])
        assert all(p.distance(stem) > .2 for p in plans.values()), tree["id"]
    print(f"{len(loans)} loans + {len(dated)} dated buildings + {len(retained)} retained fronts, "
          f"{min(p.distance(walks) for p in plans.values()):.2f} m walk clearance, "
          f"{min(p.distance(water) for p in plans.values()):.2f} m water clearance")


if __name__ == "__main__":
    main()
