"""Generate registered water and route inputs for the 1893 Jackson Park terrain."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from pyproj import Transformer
from shapely.geometry import LineString, Point, Polygon, box, mapping
from shapely.geometry.polygon import orient
from shapely.ops import split, unary_union

HERE = Path(__file__).resolve().parent
BOUNDS = (2470.0, -12650.0, 5990.0, -10400.0)
UNION_ID = "union_news_jackson_park_1893"
RAYMOND_ID = "raymond_whitcomb_jackson_park_1893"
OFFICIAL_ID = "cpl_cpd_drawing_489_1893"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def registration(controls, scan, datum):
    project = Transformer.from_crs("EPSG:4326", datum["crs"], always_xy=True)
    selected = [row for row in controls["observations"] if row[f"{scan}_px"] is not None]
    fit = [row for row in selected if row["role"] == "fit"]
    image = np.array([[*row[f"{scan}_px"], 1] for row in fit])
    projected = np.array([project.transform(*row["longitude_latitude"]) for row in fit])
    coeff, _, rank, _ = np.linalg.lstsq(image, projected, rcond=None)
    require(rank == 3, f"{scan}: controls must constrain both dimensions")
    scales = np.linalg.svd(coeff[:2], compute_uv=False)
    origin = np.array([datum["origin_utm_e"], datum["origin_utm_n"]])

    def local(points):
        result = np.array([[*point, 1] for point in points]) @ coeff - origin
        return [tuple(round(float(axis), 2) for axis in point) for point in result]

    errors = np.linalg.norm(image @ coeff - projected, axis=1)
    holdouts = {}
    for row in selected:
        if row["role"] != "holdout":
            continue
        prediction = local([row[f"{scan}_px"]])[0]
        target = np.array(project.transform(*row["longitude_latitude"])) - origin
        holdouts[row["name"]] = round(float(np.linalg.norm(prediction - target)), 2)
    require(len(holdouts) >= 5, f"{scan}: too few independent checkpoints")
    require(max(holdouts.values()) < 20, f"{scan}: checkpoint distance exceeds 20 m")
    return local, {
        "control_count": len(fit),
        "fit_rms_m": round(float(np.sqrt(np.mean(errors ** 2))), 2),
        "fit_max_m": round(float(max(errors)), 2),
        "holdouts_m": holdouts,
        "pixel_to_projected_xy": np.round(coeff, 9).tolist(),
        "axis_scales_m_per_px": np.round(scales, 5).tolist(),
        "axis_scale_difference_pct": round(float(100 * (scales[0] / scales[1] - 1)), 2),
    }


def feature(feature_id, geometry, **attributes):
    require(geometry.is_valid and not geometry.is_empty, f"{feature_id}: invalid geometry")
    if geometry.geom_type == "Polygon":
        geometry = orient(geometry)
    return {"type": "Feature", "id": feature_id,
            "properties": {"id": feature_id, **attributes}, "geometry": mapping(geometry)}


def round_coordinates(value):
    if isinstance(value, float):
        return round(value, 3)
    if isinstance(value, dict):
        return {key: round_coordinates(child) for key, child in value.items()}
    if isinstance(value, (tuple, list)):
        return [round_coordinates(child) for child in value]
    return value


def coordinate_frame(datum):
    return {
        "crs": datum["crs"],
        "origin_projected_m": [datum["origin_utm_e"], datum["origin_utm_n"]],
        "axes": ["east_m", "north_m"],
        "rfc7946": False,
    }


def period_context(routes, midway, frame, raymond_local):
    return {
        "type": "FeatureCollection",
        "coordinate_frame": frame,
        "features": [
            feature("dry_midway_plaisance", midway, name="Dry Midway Plaisance",
                    role="open_ground", confidence="inferred", source_ids=[RAYMOND_ID, OFFICIAL_ID]),
            *[
                feature(route["id"], LineString(raymond_local(route["coordinates"])),
                        name=route["name"], role=route["class"],
                        confidence="inferred", source_ids=[RAYMOND_ID])
                for route in routes
            ],
        ],
    }


def join_southern_shores(union, raymond):
    """Blend the two eastings at the same northings within their mapped overlap."""
    start_north = -12330.0
    end_north = union[-1][1]
    earlier = [point for point in union if point[1] > start_north]
    later = [point for point in raymond if point[1] < end_north]
    shared = sorted({start_north, end_north, *[north for _, north in union + raymond
                                             if end_north < north < start_north]}, reverse=True)
    union_mapped = sorted((north, east) for east, north in union)
    raymond_mapped = sorted((north, east) for east, north in raymond)
    union_north, union_east = zip(*union_mapped)
    raymond_north, raymond_east = zip(*raymond_mapped)
    require(raymond_north[0] <= end_north < start_north <= raymond_north[-1],
            "both maps must cover the shoreline transition")
    transition = []
    for north in shared:
        progress = (start_north - north) / (start_north - end_north)
        weight = progress * progress * (3 - 2 * progress)
        first = np.interp(north, union_north, union_east)
        second = np.interp(north, raymond_north, raymond_east)
        transition.append((float((1 - weight) * first + weight * second), north))
    return earlier + transition + later


def photographed_banks(water, banks):
    """Move named banks from the survey's line to the line fitted photographs agree on.

    The survey's own line stays in the record and must still lie on the registered shore,
    so a change to either map or to its registration shows here instead of passing unseen.
    """
    before, touched = water, []
    for bank in banks:
        name, survey, line = bank["id"], bank["survey_line_en"], bank["photographed_line_en"]
        require(bank["to"] in ("land", "water"), f"{name}: unknown change")
        require(len(bank["evidence"]) >= 2, f"{name}: a bank needs two plates, or a plate and a plan")
        require(survey[0] == line[0] and survey[-1] == line[-1], f"{name}: the two lines must share their ends")
        gap = max(before.boundary.distance(Point(point)) for point in survey)
        require(gap < 0.05, f"{name}: the survey line lies {gap:.2f} m off the registered shore")
        strip = Polygon([*survey, *reversed(line[1:-1])])
        require(strip.is_valid and strip.area > 0, f"{name}: the two lines cross")
        wrong = strip.intersection(before).area if bank["to"] == "land" else strip.difference(before).area
        require(wrong > 0.98 * strip.area, f"{name}: the strip is not all {'water' if bank['to'] == 'land' else 'land'}")
        # A hair's overlap along the shared survey line leaves no sliver between the pieces.
        water = water.difference(strip.buffer(0.02, join_style="mitre")) if bank["to"] == "land" else water.union(strip.buffer(0.02, join_style="mitre"))
        touched.append(strip)
    drift = before.symmetric_difference(water).difference(unary_union(touched).buffer(0.05)).area
    require(drift < 0.5, "a moved bank changed the shore outside its own strip")
    return water


def build(baseline, supplement, controls, datum, routes):
    require(datum["crs"] == "EPSG:26916", "the working grid is in NAD83 / UTM zone 16N")
    require((baseline["width"], baseline["height"]) == (5949, 4338), "wrong Union News frame")
    main = baseline["features"].copy()
    extra = supplement["union"]
    # Re-read only the named stretches on the same Union News sheet.
    # Keep the original source-pixels survey and registration reproducible.
    for name, revision in extra["revised_banks"].items():
        chain = main[name]
        start, end = chain.index(revision["from"]), chain.index(revision["through"])
        require(start < end, f"{name}: reversed bank anchors")
        main[name] = chain[:start] + revision["pixels"] + chain[end + 1:]
    nearby = supplement["raymond"]
    union_local, union_fit = registration(controls, "union", datum)
    raymond_local, raymond_fit = registration(controls, "raymond", datum)
    domain = box(*BOUNDS)

    south = join_southern_shores(union_local(main["shoreSouth"]), raymond_local(nearby["south_edge"]))
    north = union_local(extra["north_edge"] + main["shoreNorth"] + extra["north_inlet_edge"]
                        + main["shoreMid"] + extra["harbor_edge"])
    shoreline = LineString(north + south)
    require(shoreline.is_simple, "shoreline crosses itself")
    sides = split(domain, shoreline)
    require(len(sides.geoms) == 2, "shoreline must cross both model edges exactly once")
    lake = next(side for side in sides.geoms if side.covers(Point(5985, -11500)))
    wooded_island = Polygon(union_local(main["woodedIsland"]))
    hunters_camp = Polygon(union_local(extra["hunters_camp"]))
    lagoon = Polygon(union_local(main["lagoon"]),
                     [wooded_island.exterior.coords, hunters_camp.exterior.coords])
    basins = {
        "north_pond": Polygon(union_local(main["northPond"])),
        "lagoon": lagoon,
        "grand_basin": Polygon(union_local(main["grandBasin"])),
        "south_pond": Polygon(union_local(main["southPond"])),
    }
    connector_names = ("north_inlet", "north_pond_channel", "north_canal", "south_canal",
                       "water_gate", "south_inlet_channel")
    connectors = {name: Polygon(union_local(extra[name])) for name in connector_names}
    for name, piece in (basins | connectors).items():
        require(piece.is_valid and piece.area > 0, f"{name}: invalid water trace")
    required_contacts = {
        "north_inlet": (lake, lagoon),
        "north_pond_channel": (basins["north_pond"], lagoon),
        "north_canal": (lagoon, basins["grand_basin"]),
        "south_canal": (basins["grand_basin"],),
        "water_gate": (lake, basins["grand_basin"]),
        "south_inlet_channel": (lake, basins["south_pond"]),
    }
    for name, banks in required_contacts.items():
        require(all(connectors[name].intersection(bank).area > 1 for bank in banks),
                f"{name}: expected a positive water-to-water join")
    main_water = unary_union([lake, *basins.values(), *connectors.values()])
    surveyed = main_water
    main_water = photographed_banks(main_water, supplement["photographed_banks"]["banks"])
    require(main_water.geom_type == "Polygon", "the fair waterways must connect to the lake")
    require(not main_water.intersects(wooded_island.representative_point()), "Wooded Island is wet")
    northwest = [Polygon(union_local(extra[key]))
                 for key in ("northwest_pond_upper", "northwest_pond_lower")]
    wet = unary_union([main_water, *northwest])
    require(wet.is_valid and domain.covers(wet), "water mask falls outside domain")
    midway = Polygon(raymond_local(nearby["midway"]))
    require(wet.disjoint(midway), "the 1893 Midway must remain dry")
    frame = coordinate_frame(datum)
    water = {
        "type": "FeatureCollection",
        "coordinate_frame": frame,
        "features": [
            feature("lake_michigan_fair_waterways", main_water,
                    name="Lake Michigan and the connected exposition waterways",
                    role="water", confidence="inferred",
                    source_ids=[UNION_ID, RAYMOND_ID, OFFICIAL_ID],
                    components=["lake_michigan", *basins, *connectors]),
            feature("northwest_exhibit_pond_north", northwest[0],
                    name="Northwest exhibit pond, north reach", role="water",
                    confidence="inferred", source_ids=[UNION_ID, OFFICIAL_ID]),
            feature("northwest_exhibit_pond_south", northwest[1],
                    name="Northwest exhibit pond, south reach", role="water",
                    confidence="inferred", source_ids=[UNION_ID, OFFICIAL_ID]),
        ],
    }
    dry_names = {"midway_woodlawn_crossing", "wooded_island", "cottage_grove_context", "dry_spawn",
                 "peristyle_south_paving", "peristyle_music_landing", "peristyle_casino_landing",
                 "music_hall_north", "casino_east", "convent_headland", "guard_station",
                 "agriculture_east", "illinois_corner", "island_north_booth", "hunters_camp",
                 "squatters_hut"}
    samples = {}
    for name, px in (extra["checks"] | {"dry_spawn": extra["dry_spawn"]}).items():
        if name in {"peristyle_water_gate", "peristyle_basin_return"}:
            # Align the printed arch to the modeled opening only for the narrow channel.
            px = (px[0] + (4857.45 - 4854.7), px[1] + (2712.55 - 2700.8))
        coords = union_local([px])[0]
        actual = wet.covers(Point(coords))
        want_wet = name not in dry_names
        require(actual == want_wet, f"{name}: {'expected' if want_wet else 'unexpected'} water")
        samples[name] = {"east_north_m": coords, "wet": want_wet}
    # One dry and one wet point a few metres either side of the middle of each moved bank.
    for bank in supplement["photographed_banks"]["banks"]:
        for state, coords in bank["checks_en"].items():
            require(wet.covers(Point(coords)) == (state == "wet"), f"{bank['id']}: {state} check fails")
            samples[f"{bank['id']}_{state}"] = {"east_north_m": coords, "wet": state == "wet"}
    shore_agreement = []
    for row in nearby["shoreline_checkpoints"]:
        first = np.array(union_local([row["union"]])[0])
        second = np.array(raymond_local([row["raymond"]])[0])
        shore_agreement.append({"name": row["name"], "distance_m": round(float(np.linalg.norm(first - second)), 2)})
    metadata = {
        "date": "1893-07-01",
        "coordinate_frame": frame,
        "extent_en_m": list(BOUNDS),
        "grid_step_m": 2.5,
        "spawn_en_m": samples["dry_spawn"]["east_north_m"],
        "water_level_z_m": 0.193,
        "open_ground_above_water_m": 1.524,
        "registration": {"union": union_fit, "raymond": raymond_fit,
                         "cross_map_shoreline_distances_m": shore_agreement},
        "samples": samples,
    }
    # The shore as the plans alone give it. The planting is set out along this line, so that moving
    # one bank does not shuffle every willow round the lagoon.
    before = {**water, "features": [{**water["features"][0], "geometry": mapping(orient(surveyed))}, *water["features"][1:]]}
    output = {"water_mask.geojson": water, "survey-water.geojson": before, "field-notes.json": metadata}
    if routes:
        output["period_context.geojson"] = period_context(routes, midway, frame, raymond_local)
    return output


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--baseline", type=Path, default=HERE.parent / "source-pixels.json")
    cli.add_argument("--datum", type=Path, default=HERE / "../../../../../data/datum.json")
    cli.add_argument("--water-output", type=Path, default=HERE / "water_mask.geojson")
    mode = cli.add_mutually_exclusive_group()
    mode.add_argument("--context", action="store_true", help="also compile the period routes")
    mode.add_argument("--context-only", action="store_true", help="compile period routes from the Raymond sheet")
    cli.add_argument("--check", action="store_true")
    args = cli.parse_args()
    supplement = json.loads((HERE / "terrain-pixels.json").read_text())
    controls = json.loads((HERE / "registration-controls.json").read_text())
    datum = json.loads(args.datum.read_text())
    routes = json.loads((HERE / "route-pixels.json").read_text()) if args.context or args.context_only else []
    if args.context_only:
        require(datum["crs"] == "EPSG:26916", "the working grid is in NAD83 / UTM zone 16N")
        raymond_local, _ = registration(controls, "raymond", datum)
        midway = Polygon(raymond_local(supplement["raymond"]["midway"]))
        output = {"period_context.geojson": period_context(routes, midway, coordinate_frame(datum), raymond_local)}
    else:
        baseline = json.loads(args.baseline.read_text())
        output = build(baseline, supplement, controls, datum, routes)
    for name, content in output.items():
        path = args.water_output if name == "water_mask.geojson" else HERE / name
        if name.endswith(".geojson"):
            content = round_coordinates(content)
        text = json.dumps(content, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
        if args.check:
            require(path.read_text() == text, f"{name}: generated file is stale")
        else:
            path.write_text(text)
    if args.context_only:
        print(f"1893 Jackson Park: registered the Midway outline and {len(routes)} period routes")
    else:
        print("1893 Jackson Park: water connectivity, island, dry Midway and fixed sample checks passed")


if __name__ == "__main__":
    main()
