"""Compile 1893 map readings to dry, bounded surface ribbons for context.js."""
from __future__ import annotations

import argparse
import json
from math import atan2, degrees, hypot
from pathlib import Path

from shapely.affinity import rotate, translate
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
READINGS = ROOT / "docs/RESEARCH/worlds-fairs/1893/terrain/period_context.geojson"
MASSING = ROOT / "docs/RESEARCH/worlds-fairs/1893/terrain/stony-island-massing.json"
ADMINISTRATION = MASSING.with_name("administration-building.json")
FIELD_NOTES = MASSING.with_name("field-notes.json")
EPOCH = ROOT / "data/terrain/epochs/e1893_jackson_park"
OUTPUT = ROOT / "data/context/1893.json"

# Widths are choices for visible ground markings. The period sheet gives the
# routes and street grid. Future cross-sections can supply measured widths.
PROFILES = {
    "streets": {"width_m": 10.5, "lift_m": 0.050, "color": "#8e8574", "map_street": True,
                "width_note": "Common reconstructed carriageway band for the side streets."},
    "midway": {"width_m": 7.0, "lift_m": 0.060, "color": "#b39b73", "map_street": True,
               "width_note": "Reconstructed walking band along the Midway's common spine."},
    "illinois_central": {"width_m": 12.0, "lift_m": 0.075, "color": "#62584e", "map_street": False,
                         "map_color": "#96c5c7",
                         "width_note": "Reconstructed marking for the Illinois Central approach corridor."},
    "south_side_elevated": {"width_m": 4.0, "lift_m": 0.085, "color": "#8b6f53", "map_street": False,
                            "map_color": "#e2b964", "map_dash": [4, 3],
                            "width_note": "Reconstructed ground marking for the elevated approach alignment."},
}


def read(path):
    return json.loads(path.read_text())


def compile_context(readings, water, geometry):
    if readings["coordinate_frame"] != water["coordinate_frame"]:
        raise ValueError("terrain and period routes must use the same coordinate frame")
    if geometry["epoch"] != "e1893_jackson_park":
        raise ValueError("terrain is not the Jackson Park epoch")
    e0, e1 = geometry["box_local_enu_m"]["e"]
    n0, n1 = geometry["box_local_enu_m"]["n"]
    domain = box(e0, n0, e1, n1)
    wet = unary_union([shape(feature["geometry"]) for feature in water["features"]])
    dry = domain.difference(wet)
    clearance = geometry["cell_m"]
    # Each clipped centerline leaves room for the full ribbon width. The extra
    # grid cell at the waterline keeps surfaces outside the sampled bank edge.
    by_profile = {}
    for name, profile in PROFILES.items():
        half = profile["width_m"] / 2
        by_profile[name] = domain.buffer(-half - 0.01).difference(wet.buffer(half + clearance))

    batches = {name: {"id": name, **profile, "width_confidence": "reconstructed", "rows": []}
               for name, profile in PROFILES.items()}
    clipped_m = 0.0
    routes = set()
    for feature in readings["features"]:
        props = feature["properties"]
        role = props["role"]
        if role == "open_ground":
            continue
        if role == "street":
            name = "streets"
        elif role == "fair_walk":
            name = "midway"
        elif role == "rail" and props["id"] in ("illinois_central", "south_side_elevated"):
            name = props["id"]
        else:
            raise ValueError(f"unknown route in the 1893 source: {props['id']}")
        center = shape(feature["geometry"])
        clipped = center.intersection(by_profile[name])
        clipped_m += center.length - clipped.length
        if clipped.is_empty:
            raise ValueError(f"route is outside dry ground: {props['id']}")
        batch = batches[name]
        if clipped.geom_type == "LineString":
            parts = [clipped]
        elif hasattr(clipped, "geoms"):
            parts = [part for part in clipped.geoms if part.geom_type == "LineString"]
        else:
            raise ValueError(f"route touches the field without entering it: {props['id']}")
        parts.sort(key=lambda part: min(center.project(Point(part.coords[0])),
                                        center.project(Point(part.coords[-1]))))
        for part in parts:
            points = [tuple(round(axis, 3) for axis in point) for point in part.coords]
            if center.project(Point(points[0])) > center.project(Point(points[-1])):
                points.reverse()
            for a, b in zip(points, points[1:]):
                if a == b:
                    continue
                strip = LineString([a, b]).buffer(batch["width_m"] / 2, cap_style="flat")
                if not dry.covers(strip):
                    raise ValueError(f"ribbon touches water or crosses the epoch boundary: {props['id']}")
                batch["rows"].append([*a, *b, props["id"], props["name"]])
                routes.add(props["id"])
    expected = sum(feature["geometry"]["type"] == "LineString" for feature in readings["features"])
    if len(routes) != expected:
        raise ValueError("the clipped network lost a dated route")
    return {
        "id": "jackson_park_neighborhood_1893",
        "kind": "fair_neighborhood",
        "date": "1893-07-01",
        "terrain_epoch": geometry["epoch"],
        "liberty": "L-1893-fair-neighborhood-routes",
        "source_ids": ["raymond_whitcomb_jackson_park_1893"],
        "alignment_confidence": "inferred",
        "note": "Dated centerlines from the Raymond sheet. Colors and widths depict reconstructed outlines. "
                "Ground markings indicate the rail alignments from the period map.",
        "fields": ["e0", "n0", "e1", "n1", "route_id", "name"],
        "batches": list(batches.values()),
        "counts": {
            "routes": len(routes),
            "segments": sum(len(batch["rows"]) for batch in batches.values()),
            "clipped_m": round(clipped_m, 1),
        },
    }


def compile_storefront_massing(source, context, water, geometry):
    sheet, tie = source["sheet"], source["tie"]
    sx, sy = sheet["street_57th_stony_px"]
    ex, ey = sheet["stony_south_reference_px"]
    south_e, south_n = tie["south_local_m"]
    north_e, north_n = tie["north_local_m"]
    d_map = hypot(ex - sx, ey - sy)
    d_world = hypot(south_e - north_e, south_n - north_n)
    vx, vy = (ex - sx) / d_map, (ey - sy) / d_map
    ue, un = (south_e - north_e) / d_world, (south_n - north_n) / d_world
    left, right = sheet["scale_bar_px"]
    scale = sheet["scale_bar_feet"] * 0.3048 / (right - left)

    def projected(x, y):
        along = ((x - sx) * vx + (y - sy) * vy) * scale
        across = ((x - sx) * vy - (y - sy) * vx) * scale
        return north_e + ue * along - un * across, north_n + un * along + ue * across

    check_e, check_n = projected(*sheet["street_59th_stony_check_px"])
    residual = hypot(check_e - south_e, check_n - south_n)
    if residual > 15:
        raise ValueError("57th Street shop registration missed the scale check at the Midway")

    wet = unary_union([shape(feature["geometry"]) for feature in water["features"]])
    streets = unary_union([
        LineString((row[:2], row[2:4])).buffer(batch["width_m"] / 2, cap_style="flat")
        for batch in context["batches"] for row in batch["rows"]
    ])
    e0, e1 = geometry["box_local_enu_m"]["e"]
    n0, n1 = geometry["box_local_enu_m"]["n"]
    dry = box(e0, n0, e1, n1).difference(wet.buffer(geometry["cell_m"]))
    a, b = projected(sx, sy + 1)
    bearing = round(degrees(atan2(a - north_e, b - north_n)), 4)
    masses = []
    for number, x0, y0, x1, y1 in source["boxes_px"]:
        shell = Polygon([projected(x0, y0), projected(x1, y0), projected(x1, y1), projected(x0, y1)])
        if not dry.covers(shell) or not shell.disjoint(streets):
            raise ValueError(f"57th Street context bay at {number} crosses a route or the dry epoch")
        e, n = projected((x0 + x1) * .5, (y0 + y1) * .5)
        masses.append({"e": round(e, 3), "n": round(n, 3), "w": round((x1 - x0) * scale, 3),
                       "d": round((y1 - y0) * scale, 3), "bearing_deg": bearing, "height_m": source["height_m"]})
    return {"id": source["id"], "label": source["label"], "source_ids": source["source_ids"],
            "liberty": source["liberty"], "confidence": "reconstructed", "note": source["display_note"],
            "color": source["finish"], "registration_check_m": round(residual, 2), "masses": masses}


def compile_administration(source, field_notes, water, geometry, context):
    """Square the four mapped outside corners, preserving centre and mean side length."""
    if field_notes["coordinate_frame"] != water["coordinate_frame"]:
        raise ValueError("The Administration Building must use the Jackson Park survey frame")
    east, north = field_notes["coordinate_frame"]["origin_projected_m"]
    x_axis, y_axis, origin = field_notes["registration"]["union"]["pixel_to_projected_xy"]
    corners = [(x * x_axis[0] + y * y_axis[0] + origin[0] - east,
                x * x_axis[1] + y * y_axis[1] + origin[1] - north)
               for x, y in source["envelope_nw_ne_se_sw_px"]]
    nw, ne, se, sw = corners
    center_e = sum(point[0] for point in corners) / 4
    center_n = sum(point[1] for point in corners) / 4
    bearing = degrees(atan2(nw[0] + ne[0] - sw[0] - se[0], nw[1] + ne[1] - sw[1] - se[1]))
    span = Polygon(corners).length / 4
    dimensions = {name: round(feet * 0.3048, 4) for name, feet in source["guide_ft"].items()}
    half = span / 2
    core = dimensions["rotunda"] / 2
    wing = dimensions["pavilion"]
    plan = unary_union([box(-core, -core, core, core)] + [
        box(x * (half - wing), y * (half - wing), x * half, y * half)
        for x in (-1, 1) for y in (-1, 1)
    ])
    if plan.geom_type != "Polygon" or plan.interiors:
        raise ValueError("Four pavilions must connect to the Administration Building rotunda")
    plan = translate(rotate(plan, -bearing, origin=(0, 0)), center_e, center_n)
    wet = unary_union([shape(feature["geometry"]) for feature in water["features"]])
    e0, e1 = geometry["box_local_enu_m"]["e"]
    n0, n1 = geometry["box_local_enu_m"]["n"]
    dry = box(e0, n0, e1, n1).difference(wet.buffer(geometry["cell_m"]))
    if not dry.covers(plan):
        raise ValueError("Administration Building crosses the dry bank")
    for batch in context["batches"]:
        for row in batch["rows"]:
            if plan.distance(LineString([row[:2], row[2:4]])) <= batch["width_m"] / 2:
                raise ValueError(f"Administration Building overlaps {row[4]}")
    outline = [[round(x, 3), round(y, 3)] for x, y in list(plan.exterior.coords)[:-1]]
    return {
        **{key: source[key] for key in ("id", "label", "source_ids", "liberty", "note")},
        "confidence": "attested", "e": round(center_e, 3), "n": round(center_n, 3),
        "bearing_deg": round(bearing, 4), "span_m": round(span, 3), "dimensions_m": dimensions,
        "footprints": [{"pts": outline, "height_m": dimensions["total_height"]}],
    }


def compile_intramural(traces, doc):
    """Read the railway controls in the same frame as the district footprints."""
    source = read(traces / "intramural.json")
    notes = read(FIELD_NOTES)
    east, north = notes["coordinate_frame"]["origin_projected_m"]
    u, v, o = notes["registration"]["union"]["pixel_to_projected_xy"]

    def project(pair):
        x, y = pair
        return [round(x*u[0]+y*v[0]+o[0]-east, 3), round(x*u[1]+y*v[1]+o[1]-north, 3)]

    for key in ("main", "north_loop", "south_loop"):
        source[key] = [project(p) for p in source.pop(key + "_px")]
    center = LineString(source["main"])
    for station in source["stations"]:
        station["at"] = project(station.pop("at_px"))
    source["trains"] = [project(p) for p in source.pop("trains_px")]
    # Two low roofs deliberately carry track. Check the clear corridor
    # everywhere else, including the single-track return around the school.
    route = unary_union([center.buffer(3.34), *(
        LineString(source[key]).buffer(1.6) for key in ("north_loop", "south_loop"))])
    # Preserve the original centre lines under the elevated. Only send
    # nearby segments to the support fitter.
    source["walks"] = []
    for district in ("north", "honor", "midway"):
        for feature in read(traces / f"{district}-walks.json")["features"]:
            points = feature.get("line", [])
            for a, b in zip(points, points[1:]):
                if route.distance(LineString([a, b])) < 7:
                    source["walks"].append(a+b)
    for district in doc["fair_districts"]:
        for building in district["buildings"]:
            if building["id"] in ("north_entrance", "transportation_annex"):
                continue
            for part in building["parts"]:
                if route.intersects(Polygon(part["pts"])):
                    raise ValueError("Check Intramural clearance at " + building["id"])
    return source


def compile_crossings(traces, water):
    """Join the near ends of the two named walks without filling the channel."""
    plan = read(traces / "crossings.json")
    paths = {f["name"]: f["line"] for district in ("honor", "north")
             for f in read(traces / f"{district}-walks.json")["features"] if "line" in f}
    wet = unary_union([shape(f["geometry"]) for f in water["features"]])
    links = []
    for link in plan["links"]:
        left, right = (paths[link[k]] for k in ("from", "to"))
        a, b = min(((a,b) for a in (left[0],left[-1]) for b in (right[0],right[-1])),
                   key=lambda pair: Point(pair[0]).distance(Point(pair[1])))
        line = LineString([a,b])
        de, dn = (b[0]-a[0])/line.length, (b[1]-a[1])/line.length
        offset = link.get("right_m", 0)
        axis = [[round(e+de*u+dn*offset,3), round(n+dn*u-de*offset,3)]
                for (e,n),u in ((a,-link["apron_m"]),(b,link["apron_m"]))]
        if any(wet.covers(Point(p)) for p in axis) or LineString(axis).intersection(wet).length < 10:
            raise ValueError(f"Revisit bridge approaches at {link['id']}")
        links.append(dict(id="bridge_1893_"+link["id"], label=link["label"], axis=axis,
                          width_m=link["width_m"], apron_m=link["apron_m"], style=link["style"],
                          confidence="reconstructed", source_ids=plan["source_ids"]))
        if "stair" in link:
            links[-1]["stair"] = link["stair"]
    return links


def compile_basin(doc, water, epoch):
    """Register the projecting terraces and offshore monuments in the Court frame."""
    survey = read(ROOT / 'data/traces/fairgrounds/1893/grand-basin.json')
    water = unary_union([shape(feature["geometry"]) for feature in water["features"]])
    west = Polygon(doc['fair_landmark']['footprints'][0]['pts']).centroid
    gate = next(b for d in doc['fair_districts'] for b in d['buildings'] if b['id'] == 'peristyle')
    north, south = (p['pts'] for p in gate['parts'])
    # Take the midpoint of the four inward corners, not the whole colonnade.
    corners = [north[1], north[2], south[3], south[0]]
    end = Point(*(sum(axis)/4 for axis in zip(*corners)))
    de, dn = end.x - west.x, end.y - west.y
    length = hypot(de, dn)
    de, dn = de / length, dn / length
    bearing = degrees(atan2(de, dn))
    if abs(survey['axis']['yaw'] - bearing) > .001:
        raise ValueError('Check Grand Basin control after a change to the Water Gate or Administration')
    sites = []
    for key, record in survey['centers'].items():
        along, right = record['along_m'], record['right_m']
        e = round(west.x + along*de + right*dn, 3)
        n = round(west.y + along*dn - right*de, 3)
        if hypot(e - record['e'], n - record['n']) > .002:
            raise ValueError(f'{key}: control point drifted')
        radius = record['radius_m']
        base = Point(e,n).buffer(radius)
        if record['model'] in ('republic', 'obelisk'):
            if not water.covers(base):
                raise ValueError(f'{key}: monument must stand in open water')
        elif not (base.intersects(water) and not water.covers(base)):
            raise ValueError(f'{key}: expected a projecting shore terrace')
        site = {k:record[k] for k in ('id','label','model','note','source_ids','radius_m')}
        site.update(e=e, n=n, bearing=record['yaw'],
                    confidence='reconstructed')
        sites.append(site)
    return dict(water_m=read(epoch / 'heightfield.json')['water_surface_m'], sites=sites)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--readings", type=Path, default=READINGS)
    cli.add_argument("--epoch", type=Path, default=EPOCH)
    cli.add_argument("--output", type=Path, default=OUTPUT)
    cli.add_argument("--massing", type=Path, default=MASSING)
    cli.add_argument("--no-massing", action="store_true", help="reproduce the original street layer")
    cli.add_argument("--check", action="store_true")
    args = cli.parse_args()
    water = read(args.epoch / "water_mask.geojson")
    geometry = read(args.epoch / "heightfield.json")
    readings = read(args.readings)
    if not args.no_massing:
        traces = ROOT / "data/traces/fairgrounds/1893"
        extra = read(traces / "streets.geojson")
        if extra["coordinate_frame"] != readings["coordinate_frame"]:
            raise ValueError("Additional street traces have a different origin")
        readings["features"].extend(extra["features"])
        fork = read(ROOT / "data/traces/fairgrounds/1893/midway-fork.json")
        readings["features"] = [segment for feature in readings["features"]
                                for segment in (fork if feature["properties"]["id"] == "midway_spine" else [feature])]
    doc = compile_context(readings, water, geometry)
    if not args.no_massing:
        doc["background_massing"] = compile_storefront_massing(read(args.massing), doc, water, geometry)
        doc["fair_landmark"] = compile_administration(read(ADMINISTRATION), read(FIELD_NOTES),
                                                       water, geometry, doc)
        from fair_districts import compile_districts
        doc["fair_districts"] = compile_districts("1893", doc, water)
        doc["landing_pier"] = read(traces / "landing-pier.json")
        doc["fair_basin"] = compile_basin(doc, water, args.epoch)
        from fair_planting import compile_planting
        doc["fair_furnishings"] = compile_planting("1893", doc, water)
        rail = read(traces / "rail-yard.json")
        doc["fair_rail"] = {k:rail[k] for k in ("lines", "platforms", "source_ids", "note")}
        doc["fair_crossings"] = compile_crossings(traces, water)
        from fair_boats_1893 import compile_boats
        doc["fair_boats"] = compile_boats(read(traces / "water-transport.json"), doc, water)
        doc["intramural"] = compile_intramural(traces, doc)
        from fair_neighbors_1893 import compile_neighbors
        from fair_walks import compile_walks
        walls, paths = compile_neighbors(doc, water, geometry)
        doc["fair_walks"] = compile_walks("1893", doc, water, walls, paths)
        from fair_island_1893 import island_planting
        doc["fair_furnishings"].extend(island_planting(doc, water))
    text = json.dumps(doc, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
    if args.check:
        if args.output.read_text() != text:
            cli.error(f"{args.output} is stale")
    else:
        args.output.write_text(text)
    print(f"1893 fair context: {doc['counts']['routes']} dated routes in "
          f"{doc['counts']['segments']} dry segments across {len(doc['batches'])} batches")


if __name__ == "__main__":
    main()
