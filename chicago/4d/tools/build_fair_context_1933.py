#!/usr/bin/env python3
"""Project dated map readings and bake dry surface ribbons for Burnham Park."""

from __future__ import annotations

import argparse
import json
from math import cos, dist, fsum, pi, sin
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
TRACE = ROOT / "data/traces/century_progress_1933"
EPOCH = "e1933_burnham_park"
LOCAL_FRAME = "local_enu_m"
OAKWOOD_CHART = "us_lake_survey_chicago_harbor_july_1933"
OAKWOOD_APPROACHES = {"oakwood_39th_grid", "oakwood_39th_cottage_grove"}

PROFILES = {
    "street": {
        "id": "streets", "width_m": 10.5, "lift_m": 0.050, "color": "#8e8574",
        "map_street": True, "width_note": "Representative carriageway marking for the city approaches.",
    },
    "fair_drive": {
        "id": "leif_eriksen", "width_m": 12.0, "lift_m": 0.060, "color": "#ad9678",
        "map_street": True, "width_note": "Representative band within the mapped Leif Eriksen Drive corridor.",
    },
    "rail_corridor": {
        "id": "illinois_central", "width_m": 14.0, "lift_m": 0.075, "color": "#64594e",
        "map_street": False, "width_note": "Corridor marking without individual track positions or grades.",
    },
}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def feature(item, geometry_type, coords, **evidence):
    return {
        "type": "Feature", "id": item["id"],
        "properties": {"id": item["id"], "name": item["name"], **evidence},
        "geometry": {"type": geometry_type, "coordinates": coords},
    }


def projected_features(inputs, registration):
    if inputs["coordinate_system"] != LOCAL_FRAME or registration["coordinate_system"] != LOCAL_FRAME:
        raise ValueError("park registration and period readings must share the local metre frame")
    raster = inputs["usgs_raster"]
    if raster["crs"] != registration["utm_crs"]:
        raise ValueError("the topographic raster must use the same UTM frame as the park registration")
    a, b, c, d, e, f = (registration["fit"]["coefficients"][axis] for axis in "abcdef")
    offsets = registration["mosaic"]["offset_x_y_px"]
    origin_e, origin_n = registration["origin_utm_e_n"]
    raster_e, raster_n = raster["origin_utm_e_n"]
    raster_width, raster_height = raster["size_px"]
    cell = raster["pixel_m"]

    def topo_pixel(x, y):
        if not (0 <= x < raster_width and 0 <= y < raster_height):
            raise ValueError(f"topographic pixel outside raster: {(x, y)}")
        return [round(raster_e + (x + 0.5) * cell - origin_e, 3),
                round(raster_n - (y + 0.5) * cell - origin_n, 3)]

    features = []
    for route in inputs["routes"]:
        if route["source"] == raster["source"]:
            coords = [topo_pixel(x, y) for x, y in route["pixels"]]
            describes = raster["source_date"]
        elif route["source"] == registration["source_id"]:
            describes = registration["registered_map_date"]
            offset_x, offset_y = offsets[str(route["image"])]
            coords = [[round(a * (x + offset_x) + b * (y + offset_y) + c, 3),
                       round(d * (x + offset_x) + e * (y + offset_y) + f, 3)]
                      for x, y in route["pixels"]]
        else:
            raise ValueError(f"route geometry uses an unregistered source: {route['id']}")
        line = LineString(coords)
        if not line.is_simple or not line.is_valid or line.length == 0:
            raise ValueError(f"invalid centerline: {route['id']}")
        features.append(feature(route, "LineString", coords, district=route["district"],
                                role=route["role"], describes=describes, sources=[route["source"]],
                                checked_in_1933=route["checked_in_1933"]))
    for spot in inputs["spot_heights"]:
        kind = "contour_reading" if spot["id"].endswith("contour_reading") else "spot_elevation_reading"
        features.append(feature(spot, "Point", topo_pixel(*spot["pixel"]), role=kind,
                                describes=raster["source_date"], sources=[raster["source"]],
                                elevation_ft=spot["elevation_ft"],
                                elevation_datum="mean sea level (as printed on the 1929 USGS sheet)"))
    if len({item["id"] for item in features}) != len(features):
        raise ValueError("duplicate reading ID")
    return {"type": "FeatureCollection", "coordinate_system": LOCAL_FRAME, "features": features}


def lakefront_drives(runtime):
    """T-4610: the public lakefront drives as named streets on the map and underfoot, on the lines
    edges_1933.py last wrote (it reads this file's yards and walks, so run it after they change).

    Laid last: the few borders and shrubs that fell on the roadway give way to it. The asphalt
    itself is drawn by edges-1933.js and surroundings-1933.js; this band lies beneath it."""
    drives = json.loads((ROOT / 'renderers/web/js/edges-1933-data.js').read_text().split('EDGES=')[1].rstrip(';\n'))
    ways = [('inner_drive', 'Inner Drive', drives['drive']['axis'])]
    ways += [(d['id'], d['name'], d['axis']) for d in drives['drives']]
    rows = []
    for route, name, axis in ways:
        line = LineString(axis).intersection(box(805, -7137, 3615, -1965))
        points = list(line.simplify(.6).coords)
        rows += [[round(v, 3) for v in (*a, *b)] + [route, name] for a, b in zip(points, points[1:])]
    band = unary_union([LineString((r[:2], r[2:4])).buffer(7.4) for r in rows])
    runtime['fair_furnishings'] = [f for f in runtime['fair_furnishings'] if not band.contains(Point(f[1], f[2]))]
    runtime['batches'].append({
        'id': 'park_drives', 'width_m': 13.6, 'lift_m': 0.02, 'color': '#5f5c58', 'map_street': True,
        'width_note': 'The Inner Drive\'s band; the East Drive in Grant Park is drawn 30.5 m wide.',
        'width_confidence': 'reconstructed', 'rows': rows})
    runtime['source_ids'] = sorted(set(runtime['source_ids']) | {
        'us_lake_survey_chicago_harbor_july_1933', 'rand_mcnally_century_progress_road_map_1933',
        'chicago_plan_commission_outer_drive_1929', 'chicago_century_of_progress_events_1933',
        'chicagology_getting_to_the_fair_1933', 'leif_ericson_drive_tribune_1927', 'cpl_lake_shore_drive_streets'})


def replace_oakwood_approaches(readings, chart_routes):
    """Replace the early approach readings with the registered July chart."""
    if chart_routes["coordinate_system"] != LOCAL_FRAME:
        raise ValueError("The Oakwood chart routes use a different coordinate frame")
    routes = chart_routes["features"]
    ids = {item["id"] for item in routes}
    if len(ids) != len(routes) or not OAKWOOD_APPROACHES <= ids:
        raise ValueError("The July chart must include both Oakwood approaches without duplicate route IDs")
    for item in routes:
        props = item["properties"]
        if (item["geometry"]["type"] != "LineString" or props["district"] != "oakwood"
                or props["sources"] != [OAKWOOD_CHART]):
            raise ValueError(f"Invalid chart route evidence: {item['id']}")
    remaining = [item for item in readings["features"] if item["id"] not in OAKWOOD_APPROACHES]
    if ids & {item["id"] for item in remaining}:
        raise ValueError("An Oakwood chart route also appears in the base context")
    readings["features"] = remaining + routes


def paired_curb_centerline(quads):
    """Recover the centerline of the carriageways from their paired curbs."""
    quads = [[tuple(point) for point in quad] for quad in quads]
    if len(quads) == 1:
        a, b, c, d = quads[0]
        if dist(a, b) + dist(c, d) > dist(b, c) + dist(d, a):
            pairs = [(a, d), (b, c)]
        else:
            pairs = [(a, b), (c, d)]
    else:
        # Neighboring quads share the curb pair at their adjoining ends.
        shared = [set(a) & set(b) for a, b in zip(quads, quads[1:])]
        if any(len(pair) != 2 for pair in shared):
            raise ValueError("1904 carriageway has a discontinuous curb strip")
        pairs = [set(quads[0]) - shared[0], *shared, set(quads[-1]) - shared[-1]]
    return LineString([tuple(round((x + y) / 2, 3) for x, y in zip(a, b)) for a, b in pairs])


def prairie_features(reuse, raster, registration):
    """Reuse the old measured geometry where the independent survey supports it."""
    context = read(ROOT / "data/context/1904.json")
    grid = {row["id"]: row for row in read(ROOT / "data/street_grid/1904.json")["carriageways"]}
    context_rows = context["streets"]
    window = reuse["survey_reading_window"]
    x0, y0 = window["origin_px"]
    scale = window["enlargement"]
    raster_e, raster_n = raster["origin_utm_e_n"]
    origin_e, origin_n = registration["origin_utm_e_n"]
    cell = raster["pixel_m"]
    if raster["source"] != reuse["survey_source"]:
        raise ValueError("the Prairie survey window belongs to the original USGS sheet")

    def context_line(index):
        e0, n0, e1, n1, _, tier = context_rows[index]
        if context["enums"]["street_tier"][tier] != "measured":
            raise ValueError(f"1904 context row {index} no longer has a measured alignment")
        return LineString(((e0, n0), (e1, n1)))

    features = []
    for route in reuse["routes"]:
        source = route["source_alignment"]
        if "row_id" in source:
            line = paired_curb_centerline(grid[source["row_id"]]["quads_local_m"])
        else:
            index = source["row_index_zero_based"]
            if context_rows[index] != source["stored_row"]:
                raise ValueError(f"the 1904 alignment changed for {route['id']}")
            line = context_line(index)
            if "clip_n_m" in source:
                south, north = source["clip_n_m"]
                west, _, east, _ = line.bounds
                line = line.intersection(box(west - 1, south, east + 1, north))
            elif "west_join_row_zero_based" in source:
                junction = line.intersection(context_line(source["west_join_row_zero_based"]))
                if junction.geom_type != "Point" or junction.is_empty:
                    raise ValueError(f"the western street join is missing for {route['id']}")
                line = LineString((junction.coords[0], line.coords[-1]))
        if line.geom_type != "LineString" or line.length == 0 or not line.is_simple:
            raise ValueError(f"invalid inherited alignment for {route['id']}")
        checks = [
            Point(raster_e - origin_e + (x0 + (x + .5) / scale) * cell,
                  raster_n - origin_n - (y0 + (y + .5) / scale) * cell)
            for x, y in route["survey_picks_display_px"]
        ]
        offsets = [round(line.distance(point), 2) for point in checks]
        if max(offsets) > 12:
            raise ValueError(f"the 1926 survey no longer supports the inherited route {route['id']}")
        features.append(feature(
            route, "LineString", [list(point) for point in line.coords], district="prairie_avenue_context",
            role="street", describes="1933-07-01", sources=route["sources"],
            checked_in_1933=route["checked_in_1933"], alignment_confidence="inferred",
            reused_alignment=source, pre_fair_survey="1926", survey_cross_track_offset_m=offsets,
        ))
    return features


def context_ribbons(readings, water, heightfield):
    if heightfield["epoch"] != EPOCH:
        raise ValueError(f"expected the {EPOCH} heightfield")
    (e0, e1), (n0, n1) = (heightfield["box_local_enu_m"][axis] for axis in ("e", "n"))
    domain = box(e0, n0, e1, n1)
    if any(item["properties"]["coordinate_system"] != LOCAL_FRAME for item in water["features"]):
        raise ValueError("water mask uses a different coordinate frame")
    wet = unary_union([shape(item["geometry"]) for item in water["features"]])
    dry = domain.difference(wet)
    shore_margin = heightfield["cell_m"]
    # Each centerline leaves room for the whole strip and another grid cell at water.
    center_domains = {}
    for role, profile in PROFILES.items():
        half = profile["width_m"] / 2
        center_domains[role] = domain.buffer(-half - 0.01).difference(wet.buffer(half + shore_margin))

    batches = {role: {**profile, "width_confidence": "reconstructed", "rows": []}
               for role, profile in PROFILES.items()}
    routes = set()
    omitted = {}
    geometry_sources = set()
    confirmation_sources = set()
    length = 0.0
    clipped_length = 0.0
    for item in readings["features"]:
        if item["geometry"]["type"] != "LineString":
            continue
        props = item["properties"]
        route_id, role = item["id"], props["role"]
        geometry_sources.update(props["sources"])
        confirmation_sources.update(props["checked_in_1933"])
        center = shape(item["geometry"])
        if route_id in OAKWOOD_APPROACHES and OAKWOOD_CHART not in props["sources"]:
            omitted[route_id] = ("The earlier survey reading needs the registered July chart alignment."
                                 if center.intersects(domain) else "The mapped route lies beyond the dry preview bounds.")
            clipped_length += center.length
            continue
        if role == "rail_overpass":
            omitted[route_id] = "The period viaduct needs an elevated crossing above the railroad."
            continue
        clipped = center.intersection(center_domains[role])
        clipped_length += center.length - clipped.length
        if clipped.is_empty:
            omitted[route_id] = "The mapped route lies beyond the dry preview bounds."
            continue
        parts = [clipped] if clipped.geom_type == "LineString" else getattr(clipped, "geoms", ())
        parts = [part for part in parts if part.geom_type == "LineString"]
        parts.sort(key=lambda part: min(center.project(Point(part.coords[0])),
                                        center.project(Point(part.coords[-1]))))
        batch = batches[role]
        for part in parts:
            coords = [tuple(round(axis, 3) for axis in point) for point in part.coords]
            if center.project(Point(coords[0])) > center.project(Point(coords[-1])):
                coords.reverse()
            for start, end in zip(coords, coords[1:]):
                if start == end:
                    continue
                segment = LineString((start, end))
                strip = segment.buffer(batch["width_m"] / 2, cap_style="flat")
                if not dry.covers(strip):
                    raise ValueError(f"strip crosses water or leaves the epoch: {route_id}")
                batch["rows"].append([*start, *end, route_id, props["name"]])
                length += segment.length
                routes.add(route_id)
        if route_id not in routes:
            omitted[route_id] = "The mapped route only touches the terrain clip."

    oakwood_note = ("The July 1933 Lake Survey chart locates the Oakwood approaches. "
                    if OAKWOOD_CHART in geometry_sources else "")
    return {
        "id": "burnham_park_neighborhood_1933",
        "kind": "fair_neighborhood",
        "buildings": [],
        "date": "1933-07-01",
        "terrain_epoch": EPOCH,
        "liberty": "L-1933-fair-neighborhood-routes",
        "source_ids": sorted(geometry_sources | confirmation_sources),
        "geometry_source_ids": sorted(geometry_sources),
        "alignment_confidence": "inferred",
        "note": ("The 1926 survey anchors the city grid and railroad. The April 1933 Sanborn locates "
                 f"Leif Eriksen Drive. {oakwood_note}The colored widths and surface grades are reconstructed. "
                 "Bridge decks, tracks and station grades still require elevations."),
        "fields": ["e0", "n0", "e1", "n1", "route_id", "name"],
        "batches": list(batches.values()),
        "omitted_routes": omitted,
        "counts": {
            "routes": len(routes), "segments": sum(len(batch["rows"]) for batch in batches.values()),
            "traced_m": round(length, 1), "clipped_m": round(clipped_length, 1),
        },
    }


def hall_of_science(inputs, registration, water):
    """Project the Sanborn parts independently, keeping the lagoon side open."""
    if inputs["source_id"] != registration["source_id"] or registration["registered_map_date"] != "1933-04":
        raise ValueError("Hall of Science requires the registered April 1933 plan")
    a, b, c, d, e, f = (registration["fit"]["coefficients"][axis] for axis in "abcdef")
    dx, dy = registration["mosaic"]["offset_x_y_px"][str(inputs["image"])]

    def local(point):
        x, y = point[0] + dx, point[1] + dy
        return [round(a * x + b * y + c, 3), round(d * x + e * y + f, 3)]

    footprints = []
    wet = unary_union([shape(item["geometry"]) for item in water["features"]])

    def add(name, points, feet):
        outline = Polygon(points)
        if not outline.is_valid or outline.area < 1 or outline.intersects(wet) or feet <= 0:
            raise ValueError(f"invalid or wet Hall of Science footprint: {name}")
        footprints.append({"id": name, "pts": points, "height_m": round(feet * 0.3048, 3)})

    for part in inputs["parts"]:
        add(part["id"], [local(point) for point in part["pixels"]], part["height_ft"])

    terrace = inputs["circular_terrace"]
    center = local(terrace["center"])
    outer, inner = (dist(center, local(terrace[key])) for key in ("outer", "inner"))

    def rim(radius, i):
        angle = i * pi / 16
        return [round(center[0] + radius * cos(angle), 3), round(center[1] + radius * sin(angle), 3)]

    # Divide the ring into wedges so the map, collision and renderer share its open well.
    for i in range(32):
        add(f"ring_{i}", [rim(outer, i), rim(outer, i + 1), rim(inner, i + 1), rim(inner, i)],
            terrace["height_ft"] + (terrace["pylons_ft"] if i >= 16 else 0))
    # Keep a continuous dry walk from the bank through the Jaunt stop to the rostrum.
    court = LineString([local(pixel) for pixel in inputs["court_walk"]]).buffer(2)
    shell = unary_union([Polygon(part["pts"]) for part in footprints])
    if shell.geom_type != "Polygon":
        raise ValueError("disconnected Hall of Science wings")
    if court.intersects(wet) or court.intersects(shell):
        raise ValueError("Hall of Science court walk is obstructed")
    return {
        "id": "hall_of_science_1933", "label": "Hall of Science", "confidence": "reconstructed",
        "source_ids": [inputs["source_id"], inputs["guide_id"],
                       "uic_hall_of_science_north_1933", "newberry_hall_of_science_north_1933",
                       "century_progress_visitor_guide_june_1933", "lohr_fair_management_sky_ride"],
        "liberty": "L-1933-hall-of-science",
        "note": ("Paul Cret’s Hall of Science framed a three-acre court. The April Sanborn plan "
                 "locates the wings. The 1933 fair guide describes a 176-foot carillon tower. "
                 "The fair’s emergency hospital was here, according to the June visitor guide. "
                 "Lohr describes three ambulances, one here and one each on the Midway and "
                 "Northerly Island. The two outlying crews had direct telephone lines to the hospital. "
                 "Patients needing further care went to city hospitals. The room and vehicle positions "
                 "are unknown. The colors, relief and terrace details are approximate. Exterior only."),
        "footprints": footprints,
        "terrace_height_m": round(terrace["height_ft"] * 0.3048, 3),
    }


def north_bridge(trace, registration, water):
    """The fair walk follows the southern span, not the parallel water main."""
    a, b, c, d, e, f = (registration["fit"]["coefficients"][axis] for axis in "abcdef")
    dx, dy = registration["mosaic"]["offset_x_y_px"][str(trace["image"])]

    def project(pixel):
        x, y = pixel[0] + dx, pixel[1] + dy
        return a*x + b*y + c, d*x + e*y + f

    axis, widths = [], []
    for bank in ("mainland", "island"):
        left, right = map(project, trace["corners_px"][bank])
        widths.append(dist(left, right))
        axis.append([round((u + v)/2, 3) for u, v in zip(left, right)])
    width = round(fsum(widths) / 2, 3)
    wet = unary_union([shape(item["geometry"]) for item in water["features"]])
    length = dist(*axis)
    direction = [(v-u)/length for u, v in zip(*axis)]
    for end, sign, apron in zip(axis, (-1, 1), trace["apron_m"]):
        landing = Point([u + sign*apron*v for u, v in zip(end, direction)])
        if wet.intersects(landing.buffer(width/2)):
            raise ValueError("North Bridge apron must end on dry ground")
    if not wet.contains(LineString(axis).interpolate(0.5, normalized=True)):
        raise ValueError("North Bridge must cross the lagoon")
    return {
        "id": "north_bridge_1933", "label": "North Bridge", "confidence": "reconstructed",
        "axis": axis, "width_m": width,
        **{key: trace[key] for key in ("source_ids", "note", "apron_m", "rail_height_m", "bays")},
    }


def lagoon_bridges(traces, registration, water, hall):
    """Read each point against its own scan. End extensions meet the dry courts."""
    a, b, c, d, e, f = (registration["fit"]["coefficients"][axis] for axis in "abcdef")
    wet = unary_union([shape(item["geometry"]) for item in water["features"]])
    occupied = unary_union([Polygon(item["pts"]) for item in hall["footprints"]])
    bridges = []
    for trace in traces:
        axis = []
        for image, u, v in trace["axis_px"]:
            dx, dy = registration["mosaic"]["offset_x_y_px"][str(image)]
            x, y = u + dx, v + dy
            axis.append([round(a*x+b*y+c, 3), round(d*x+e*y+f, 3)])
        line = LineString(axis)
        if not line.is_simple or not wet.contains(line.interpolate(.5, normalized=True)):
            raise ValueError(f"Bad lagoon crossing: {trace['id']}")
        start, finish = trace["ends_m"]
        path = LineString([start, *axis, finish])
        if not path.is_simple or path.distance(occupied) < trace["width_m"]/2:
            raise ValueError(f"Obstructed landing: {trace['id']}")
        for side, first, last in trace.get("shop_runs", []):
            if side not in (-1, 1) or not 0 <= first < last <= path.length:
                raise ValueError(f"Invalid booth row: {trace['id']}")
        for end in trace["ends_m"]:
            if Point(end).distance(wet) < trace["width_m"]/2:
                raise ValueError(f"Wet landing: {trace['id']}")
        record = {key: value for key, value in trace.items() if key != "axis_px"}
        bridges.append({**record, "axis": axis, "confidence": "reconstructed"})
    return bridges


def wayfinding(runtime):
    """T-4499. Reuse one destination directory on all approaches to a site."""
    survey = read(ROOT / "data/traces/fairgrounds/1933/wayfinding.json")
    targets = survey["targets"]
    for source in survey["source_ids"]:
        if not (ROOT / "data/sources" / (source + ".json")).is_file():
            raise ValueError(f"Missing wayfinding source {source}")
    buildings = {b["id"]: b for district in runtime["fair_districts"] for b in district["buildings"]}
    for site, edge in survey["comfort_fronts"].items():
        building = buildings[site]
        if targets[site]["label"] != "TOILETS" or not all(0 <= edge < len(p["pts"]) for p in building["parts"]):
            raise ValueError(f"Invalid comfort station front at {site}")
        building["comfort_front"] = edge
    for e, n in survey["cans"]:
        runtime["fair_furnishings"].append(["can", e, n, .8, 0, None, 0, 0])

    # T-4712. Physical street boxes and water outlets, never district numbers.
    for kind, e, n, height, bearing in survey["fire_equipment"]:
        runtime["fair_furnishings"].append([kind, e, n, height, bearing, None, 0, 0])

    def board(key):
        target = targets[key]
        caption = {"label": target["label"]}
        if "below" in target:
            caption["below"] = target["below"]
        if target["label"] == "TOILETS":
            caption["dark"] = True
        return caption

    runtime["fair_directions"] = [
        {"e": post["e"], "n": post["n"], "stacks": [
            {"bearing": arm["bearing"], "boards": [board(key) for key in arm["targets"]]}
            for arm in post["stacks"]
        ]} for post in survey["posts"]
    ]


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--inputs", type=Path, default=TRACE / "context_inputs.json")
    cli.add_argument("--registration", type=Path, default=TRACE / "registration.json")
    cli.add_argument("--epoch", type=Path, default=ROOT / "data/terrain/epochs" / EPOCH)
    cli.add_argument("--readings", type=Path, default=TRACE / "period_context.local.geojson")
    cli.add_argument("--output", type=Path, default=ROOT / "data/context/1933.json")
    cli.add_argument("--no-prairie-reuse", action="store_true", help="reproduce the original fair-approaches slice")
    cli.add_argument("--oakwood", type=Path, default=TRACE / "oakwood_context.local.geojson")
    cli.add_argument("--check", action="store_true")
    args = cli.parse_args()
    inputs = read(args.inputs)
    registration = read(args.registration)
    readings = projected_features(inputs, registration)
    if not args.no_prairie_reuse:
        import fair_mainland_1933
        readings["features"].extend(fair_mainland_1933.streets(inputs["usgs_raster"], registration))
        adoption = read(TRACE / "prairie_reuse_inputs.json")
        readings["features"].extend(prairie_features(adoption, inputs["usgs_raster"], registration))
        from fair_connections_1933 import mainland_links
        readings["features"].extend(mainland_links(readings["features"], inputs["usgs_raster"], registration))
    water = read(args.epoch / "water_mask.geojson")
    if args.oakwood.is_file() and any(OAKWOOD_CHART in item["properties"]["sources"]
                                     for item in water["features"]):
        replace_oakwood_approaches(readings, read(args.oakwood))
    if not args.no_prairie_reuse:
        from fair_elevated_streets_1933 import elevated_streets
        readings["features"].extend(elevated_streets(readings["features"]))
        fair_mainland_1933.cut_streets(readings["features"])  # T-4424: Central Station's tracks
    runtime = context_ribbons(readings, water, read(args.epoch / "heightfield.json"))
    runtime["fair_landmark"] = hall_of_science(read(TRACE / "hall_of_science.json"), registration, water)
    runtime["north_bridge"] = north_bridge(read(TRACE / "north_bridge.json"), registration, water)
    runtime["lagoon_bridges"] = lagoon_bridges(
        read(TRACE / "lagoon_bridges.json"), registration, water, runtime["fair_landmark"])
    from fair_districts import compile_districts
    runtime["fair_districts"] = compile_districts("1933", runtime, water)
    # T-4600: the Belgian and Moroccan villages. The lawn furniture laid on their
    # plots while they stood bare gives way to them (compile_planting reads this).
    from fair_villages_1933 import add_villages, bare_ground, village_courts, village_trees
    village_ground = add_villages(runtime, water)
    from fair_walks import compile_walks, drive_curbs
    drive = next(b for b in runtime["batches"] if b["id"] == "leif_eriksen")
    drive["curbs_cm"] = drive_curbs(drive["rows"], drive["width_m"])
    runtime["fair_walks"] = compile_walks("1933", runtime, water, courts=village_courts())
    from fair_planting import compile_planting
    runtime["fair_furnishings"] = compile_planting("1933", runtime, water, cleared=village_ground, bare=bare_ground()) + village_trees()
    wayfinding(runtime)
    from fair_grounds_1933 import compile_grounds  # T-4608: borders, hedges and groups between the halls
    compile_grounds(runtime, water)
    if not args.no_prairie_reuse:
        fair_mainland_1933.compile_mainland(runtime, water, inputs["usgs_raster"], registration)
    lakefront_drives(runtime)
    for path, document in ((args.readings, readings), (args.output, runtime)):
        text = json.dumps(document, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
        if args.check:
            if path.read_text(encoding="utf-8") != text:
                cli.error(f"{path} is stale")
        else:
            path.write_text(text, encoding="utf-8")
    counts = runtime["counts"]
    print(f"1933 fair context: {counts['routes']} mapped routes in {counts['segments']} dry segments; "
          f"{len(runtime['omitted_routes'])} archive-only routes")


if __name__ == "__main__":
    main()
