#!/usr/bin/env python3
"""Register the July 1933 Lake Survey chart and stage the Oakwood shore."""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from pyproj import Proj, Transformer
from shapely.geometry import LineString, Point, Polygon, box, shape


HERE = Path(__file__).resolve().parent
EPOCH = "e1933_burnham_park"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write(path, payload, *, compact=False):
    path.parent.mkdir(parents=True, exist_ok=True)
    options = {"separators": (",", ":")} if compact else {"indent": 2}
    path.write_text(json.dumps(payload, **options) + "\n", encoding="utf-8")


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def xy(point):
    return [round(float(value), 2) for value in point]


def register_chart(picks, origin, archives):
    rows = picks["graticule"]
    pixel = np.array([[x, y, 1] for x, y, _, _, _ in rows])
    lon = np.array([-picks["west_longitude_degrees"] - west / 60 for _, _, west, _, _ in rows])
    lat = np.array([picks["latitude_degrees"] + north / 60 for _, _, _, north, _ in rows])
    chart = Proj(proj="poly", lon_0=-87 - 37 / 60, lat_0=41 + 50 / 60, ellps="clrk66")
    polyconic = np.array(chart(lon, lat)).T
    use = np.array([role == "fit" for _, _, _, _, role in rows])
    affine, _, rank, _ = np.linalg.lstsq(pixel[use], polyconic[use], rcond=None)
    if rank != 3:
        raise ValueError("Chart graticule does not constrain the affine fit")
    residual = np.linalg.norm(pixel @ affine - polyconic, axis=1)
    if np.max(residual) > 5.0:
        raise ValueError("A graticule reading differs by more than 5 m")

    grid = (archives / picks["datum_grid"]["filename"]).resolve()
    if digest(grid) != picks["datum_grid"]["sha256"]:
        raise ValueError("The NADCON grid has changed")
    convert = Transformer.from_pipeline(
        "+proj=pipeline +step +proj=unitconvert +xy_in=deg +xy_out=rad "
        f"+step +proj=hgridshift +grids={grid} +step +proj=utm +zone=16 +ellps=GRS80"
    )

    def transform(point):
        lon, lat = chart(*([*point, 1] @ affine), inverse=True)
        return np.array(convert.transform(lon, lat)) - origin

    report = {
        "chart_source": picks["source_id"],
        "chart_raster_sha256": picks["sha256"],
        "chart_frame": "Polyconic on Clarke 1866 and assumed NAD27, then NOAA NADCON to NAD83 UTM 16N",
        "project_frame": "EPSG:26916 minus the project origin",
        "project_origin_en_m": origin.tolist(),
        "pixel_affine_to_polyconic": affine.tolist(),
        "graticule_fit_rms_m": round(float(np.sqrt(np.mean(residual[use] ** 2))), 2),
        "graticule_residual_m": [round(float(error), 2) for error in residual],
        "graticule_holdout_max_m": round(float(np.max(residual[~use])), 2),
    }
    return transform, report


def east_at(line, north):
    section = line.intersection(LineString([(-5000, north), (7000, north)]))
    if section.geom_type != "Point" or section.is_empty:
        raise ValueError(f"Expected one coast intersection at northing {north}")
    return section.x


def stage_roads(picks, chart_transform, origin):
    features = []
    for route in picks["roads"]:
        coordinates = [xy(chart_transform(point)) for point in route["pixels"]]
        line = LineString(coordinates)
        if not line.is_simple or line.length == 0:
            raise ValueError(f"An Oakwood road has invalid geometry: {route['id']}")
        features.append({
            "type": "Feature", "id": route["id"],
            "geometry": {"type": "LineString", "coordinates": coordinates},
            "properties": {
                "id": route["id"], "name": route["name"], "role": route["role"], "district": "oakwood",
                "describes": "1933-07", "sources": [picks["source_id"]],
                "checked_in_1933": ["rand_mcnally_century_progress_road_map_1933",
                                    "century_progress_visitor_guide_june_1933"],
                "note": route.get("note", "Centreline reads the July 1933 chart's street sides."),
            },
        })
    result = {"type": "FeatureCollection", "coordinate_system": "local_enu_m", "features": features}
    crosscheck = picks["usgs_crosschecks"]
    raster_e, raster_n = crosscheck["utm_upper_left"]
    cell = crosscheck["cell_m"]
    comparisons = []
    for pick in crosscheck["picks"]:
        x, y = pick["usgs"]
        earlier = np.array([raster_e + (x + 0.5) * cell, raster_n - (y + 0.5) * cell]) - origin
        current = chart_transform(pick["chart"])
        comparisons.append({
            "id": pick["id"], "earlier_en_m": xy(earlier), "chart_en_m": xy(current),
            "distance_m": round(float(np.linalg.norm(current - earlier)), 2), "reading": pick["note"],
        })
    return result, comparisons


def extend_water(base_mask, base_spec, april, chart, picks, transform):
    mask = base_mask["features"][0]
    exterior, *holes = mask["geometry"]["coordinates"]
    old_south = base_spec["grid"]["n_min_m"]
    old_east = base_spec["grid"]["e_max_m"]
    old_clip = next(i for i, point in enumerate(exterior) if point[1] == old_south)
    if exterior[old_clip + 1] != [old_east, old_south]:
        raise ValueError("The old south crop or coastline order has changed")
    source_join_e, source_join_n = april.coords[-1]
    chart_at_join = east_at(chart, source_join_n)
    join_correction = source_join_e - chart_at_join
    if abs(join_correction) > 40:
        raise ValueError(f"The April-to-July join exceeds 40 m: {join_correction:.2f}")
    transition_distance = 105
    extension = [point for point in april.coords if point[1] < old_south]
    for e, n in chart.coords:
        if n < source_join_n:
            fade = max(0.0, 1 - (source_join_n - n) / transition_distance)
            extension.append([e + join_correction * fade, n])
    new_south, new_east = -7140, 3620
    coast = LineString([exterior[old_clip], *extension])
    closure = [east_at(coast, new_south), new_south]
    if new_east - closure[0] < 100 or not coast.is_simple:
        raise ValueError("The Oakwood bank or its water buffer needs another reading")
    new_ring = [*exterior[:old_clip + 1],
                *(xy(point) for point in extension if point[1] > new_south), xy(closure),
                [new_east, new_south], [new_east, exterior[0][1]], exterior[0]]
    mask["geometry"]["coordinates"] = [new_ring, *holes]
    wet = Polygon(new_ring, holes)
    if not wet.is_valid or len(wet.interiors) != len(holes):
        raise ValueError("The expanded mask lost its simple ring or island hole")
    old_domain = box(base_spec["grid"]["e_min_m"], old_south, old_east, exterior[0][1])
    old_wet = Polygon(exterior, holes)
    if not wet.intersection(old_domain).equals(old_wet):
        raise ValueError("The staged mask changes the previous field interior")
    mask["properties"].update({
        "sources": ["sanborn_1933_century_progress", picks["source_id"],
                    "rand_mcnally_century_progress_road_map_1933"],
        "describes": "1933-07-01",
        "clip_bounds_local_en_m": [base_spec["grid"]["e_min_m"], new_south, new_east, exterior[0][1]],
        "note": "The April Sanborn supplies the central fair and lagoon. The July Lake Survey chart supplies the Oakwood reach using its 1932 inshore survey and the fair-season road map for corroboration. The shore transition is documented at their overlap. The east and south edges of the polygon close at the bounds."
    })
    base_spec["scope"] = ("Terrain for the 1933 Burnham Park fair from Roosevelt Road through Oakwood Boulevard, "
                          "including Northerly Island and its lagoon.")
    base_spec["critical_caveat"] = ("The April Sanborn shows the fair shore and lagoon openings. The July 1933 Lake "
                                    "Survey chart uses 1932 inshore observations near Oakwood. Ground heights and "
                                    "underwater depths use a simplified first pass.")
    base_spec["grid"].update(e_max_m=new_east, n_min_m=new_south,
        note="The 5 m field includes Oakwood Boulevard, its lakeside approach and a lake buffer beyond the bank.")
    base_spec["bank"]["sources"] = [*base_spec["bank"]["sources"], picks["source_id"],
                                     "rand_mcnally_century_progress_road_map_1933"]
    base_spec["bank"]["note"] = ("The April Sanborn supplies the lagoon and principal fair shore. The July Lake "
                                  "Survey chart extends the shore through Oakwood. A uniform transition models the banks.")
    probe_checks = []
    for probe in picks["chart_probes"]:
        e, n = xy(transform(probe["pixel"]))
        point = Point(e, n)
        observed = "wet" if wet.contains(point) else "dry"
        if observed != probe["surface"] or not box(*mask["properties"]["clip_bounds_local_en_m"]).contains(point):
            raise ValueError(f"The Oakwood mask misclassified {probe['id']}")
        control = {"id": probe["id"], "local_e": e, "local_n": n, "surface": observed}
        base_spec["controls"].append(control)
        probe_checks.append({**control, "distance_from_bank_m": round(point.distance(wet.boundary), 2)})
    report = {
        "april_to_chart_same_n_held_out": [
            {"n_m": n, "chart_minus_april_e_m": round(east_at(chart, n) - east_at(april, n), 2)}
            for n in (-6060, -6150, -6250, -6350, -6460, -6520)
        ],
        "sanborn_end_local_en_m": xy(april.coords[-1]),
        "chart_at_join_e_m": round(chart_at_join, 2),
        "chart_east_correction_at_join_m": round(join_correction, 2),
        "transition_length_n_m": transition_distance,
        "shore_at_south_crop_local_en_m": xy(closure),
        "mask_preserves_old_coverage": True,
        "new_probes": probe_checks,
    }
    return base_mask, base_spec, report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-epoch", type=Path, required=True)
    parser.add_argument("--sanborn-traces", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--archives", type=Path, default=HERE, help="directory with the NOAA chart and NADCON grid")
    parser.add_argument("--verify-raster", action="store_true")
    args = parser.parse_args()
    picks = read(HERE / "chart-picks.json")
    if args.verify_raster and digest(args.archives / picks["image"]) != picks["sha256"]:
        raise ValueError("The original NOAA chart raster has changed")
    trace_bundle = read(args.sanborn_traces / "shorelines.local.geojson")
    april = shape(next(f["geometry"] for f in trace_bundle["features"] if f["id"] == "mainland_shore"))
    datum = read(args.sanborn_traces / "registration.json")
    if datum["utm_crs"] != "EPSG:26916":
        raise ValueError("The existing Sanborn registration uses a different projected datum")
    origin = np.array(datum["origin_utm_e_n"])
    transform, report = register_chart(picks, origin, args.archives)
    chart = LineString([xy(transform(point)) for point in picks["coast"]])
    mask, spec, seam = extend_water(read(args.base_epoch / "water_mask.geojson"),
                                    read(args.base_epoch / "terrain_spec.json"), april, chart, picks, transform)
    report.update(seam)
    report["period_chart_markers_local_en_m"] = {key: xy(transform(point))
                                                    for key, point in picks["chart_markers"].items()}
    roads, road_crosschecks = stage_roads(picks, transform, origin)
    report["usgs_1926_road_crosschecks"] = road_crosschecks
    write(args.out / EPOCH / "water_mask.geojson", mask, compact=True)
    write(args.out / EPOCH / "terrain_spec.json", spec)
    write(args.out / "oakwood_context.local.geojson", roads)
    write(args.out / "oakwood_measurements.json", report)
    write(args.out / "chart_shore.local.geojson", {"type": "FeatureCollection", "features": [{
        "type": "Feature", "id": "us_lake_survey_1933_oakwood_shore", "geometry": chart.__geo_interface__,
        "properties": {"coordinate_system": "local_enu_m", "source": picks["source_id"]}
    }]})


if __name__ == "__main__":
    main()
