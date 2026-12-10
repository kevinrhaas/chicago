#!/usr/bin/env python3
"""Re-derive a first 1893 downtown source, street and waterline slice."""

import argparse
import hashlib
import json
import math
from pathlib import Path

import numpy as np
from shapely.geometry import LineString, Point, Polygon, box, mapping, shape
from shapely.geometry.polygon import orient

ROOT = Path(__file__).resolve().parent
DESTINATION = ROOT / "derived"
PRIMARY = "rand_mcnally_standard_1892_ne"
ATLAS = "greeley_carlson_atlas_index_1891_1892"
TRIBUNE = "tribune_souvenir_c1893"
STREETS_NS = ("dearborn", "state", "wabash", "michigan")
STREETS_EW = ("lake", "randolph", "washington", "madison", "monroe", "adams", "jackson", "van_buren")
WATER_BOUNDS = (650, -1300, 1900, -520)


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def round_coords(coords):
    return [round(float(value), 2) for value in coords]


def feature(features, name, geometry, **properties):
    item = {"type": "Feature", "id": name, "properties": properties, "geometry": mapping(geometry)}
    if geometry.is_empty or not geometry.is_valid or not geometry.is_simple:
        raise ValueError(f"{name} is not a valid simple geometry")
    features.append(item)
    return item


def geojson(items, datum, **metadata):
    return {"type": "FeatureCollection", "coordinate_system": "local_enu_m",
            "datum": datum, **metadata, "features": items}


def similarity(source, target):
    a = np.empty((2 * len(source), 4))
    for i, (x, y) in enumerate(source):
        a[2*i:2*i+2] = ((x, y, 1, 0), (-y, x, 0, 1))
    p, q, e, n = np.linalg.lstsq(a, target.reshape(-1), rcond=None)[0]
    return np.array(((p, q), (q, -p), (e, n)))


def fit(registration, spec):
    modern = registration["modern_nodes"]
    fit_ids, withheld_ids = registration["fit"], registration["withheld"]
    declared = spec["picks_px"]
    x = np.asarray([declared[ident] for ident in fit_ids])
    y = np.asarray([modern[ident]["local_en_m"] for ident in fit_ids])
    design = np.column_stack((x, np.ones(len(x))))
    other, _, rank, _ = np.linalg.lstsq(design, y, rcond=None)
    transforms = {"affine": other, "similarity": similarity(x, y)}
    if set(fit_ids) & set(withheld_ids) or rank != 3:
        raise ValueError("Fit controls must be distinct from the independent withheld controls")

    def stats(transform, ids):
        results = {}
        for ident in ids:
            predicted = [*declared[ident], 1] @ transform
            error = np.linalg.norm(predicted - modern[ident]["local_en_m"])
            results[ident] = {"local_en_m": round_coords(predicted), "residual_m": round(float(error), 4)}
        values = [v["residual_m"] for v in results.values()]
        return {"rms_m": round(math.sqrt(sum(v*v for v in values)/len(values)), 3),
                "max_m": round(max(values), 3), "count": len(values), "controls": results}

    method = spec["fit_method"]
    matrix = transforms[method]
    training = stats(matrix, fit_ids)
    testing = stats(matrix, withheld_ids)
    if np.linalg.det(matrix[:2]) >= 0 or testing["max_m"] >= 40:
        raise ValueError(f"Map axes or withheld controls outside the observed envelope: {spec['title']}")
    report = {
        "fit_method": method,
        "pixel_to_local_en": {"a": matrix[0, 0], "b": matrix[1, 0], "c": matrix[2, 0],
                              "d": matrix[0, 1], "e": matrix[1, 1], "f": matrix[2, 1]},
        "formula": "E = a*x + b*y + c; N = d*x + e*y + f",
        "training": training, "withheld": testing,
        "alternate_training_rms_m": {
            name: stats(trans, fit_ids)["rms_m"] for name, trans in transforms.items() if name != method
        },
        "axis_scales_m_per_px": [round(float(v), 6) for v in np.linalg.svd(matrix[:2])[1]],
    }
    return matrix, report


def at_pixel(p, transform):
    return round_coords([*p, 1] @ transform)


def street_products(picks, transform, date):
    intersections = {key: at_pixel(p, transform) for key, p in picks.items()}
    products = []
    for ns in STREETS_NS:
        points = [intersections[f"{ns}_{ew}"] for ew in STREETS_EW]
        feature(products, f"{ns}_street", LineString(points),
                grade="inferred", basis=PRIMARY, represents="period roadway centreline",
                street=ns.replace("_", " ").title(), describes=date)
    for ew in STREETS_EW:
        points = [intersections[f"{ns}_{ew}"] for ns in STREETS_NS]
        feature(products, f"{ew}_street", LineString(points),
                grade="inferred", basis=PRIMARY, represents="period roadway centreline",
                street=ew.replace("_", " ").title(), describes=date)
    # East of State the old Congress alignment is drawn. Its street intersections
    # were kept out of the datum fit because the modern road was widened.
    points = [intersections[f"{ns}_congress"] for ns in ("state", "wabash", "michigan")]
    feature(products, "congress_east_segment", LineString(points),
            grade="inferred", basis=PRIMARY, represents="period street cue from State east; modern road edges not copied",
            street="Congress", describes=date)
    blocks = []
    for west, east in zip(STREETS_NS, STREETS_NS[1:]):
        for north, south in zip(STREETS_EW, STREETS_EW[1:]):
            ring = [intersections[f"{ns}_{ew}"] for ns, ew in
                    ((west, north), (west, south), (east, south), (east, north))]
            p = orient(Polygon(ring), sign=1)
            feature(blocks, f"{west}_{east}__{north}_{south}", p,
                    grade="inferred", basis=PRIMARY, represents="centreline block envelope for context; not a buildable lot",
                    describes=date)
    return products, blocks


def transect(lines, n):
    test = LineString([(600, n), (2100, n)])
    points = [line.intersection(test) for line in lines]
    return next((round(point.x, 2) for point in points if not point.is_empty and point.geom_type == "Point"), None)


def water_products(lines, date):
    coast = lines["lake_park_rail_embankment_1892"]
    x0, y0, x1, y1 = WATER_BOUNDS
    if not (coast.bounds[1] < y0 < y1 < coast.bounds[3]):
        raise ValueError("The pilot mask would extrapolate beyond the traced embankment")
    coordinates = list(coast.coords)
    virtual = [(x1 + 100, coordinates[-1][1]), (x1 + 100, coordinates[0][1])]
    water = orient(Polygon(coordinates + virtual).intersection(box(*WATER_BOUNDS)), sign=1)
    for point, expected in [((1200, -700), False), ((1500, -700), True),
                            ((1200, -1210), False), ((1500, -1210), True)]:
        if water.covers(Point(point)) != expected:
            raise ValueError(f"Unexpected lake/land classification at {point}")
    water_features = []
    feature(water_features, "lake_michigan_lake_park_pilot", water, grade="inferred",
            basis=PRIMARY, checks=[TRIBUNE, ATLAS], describes=date,
            clip_edges="North, east and south mask closure edges are the model extent, not historical shoreline.",
            scope="Rail embankment reach only. Main stem, railroad slips, northern dock piers and timber decks are outside the pilot mask.")
    samples = []
    for n in range(-1250, -549, 50):
        values = {
            PRIMARY: transect([coast], n),
            TRIBUNE: transect([lines[f"lake_park_rail_embankment_c1893_{side}"]
                              for side in ("north", "south")], n),
            ATLAS: transect([lines["lake_park_dock_atlas_1891_1892"]], n),
        }
        delta = {k: round(v - values[PRIMARY], 2) for k, v in values.items()
                 if k != PRIMARY and v is not None}
        samples.append({"north_m": n, "easting_by_source_m": values, "difference_from_1892_m": delta})
    summary = {}
    for name in (TRIBUNE, ATLAS):
        diffs = [row["difference_from_1892_m"][name] for row in samples
                 if name in row["difference_from_1892_m"]]
        if not diffs:
            raise ValueError(f"No independent shoreline comparison for {name}")
        summary[name] = {"count": len(diffs), "rms_m": round(math.sqrt(sum(n*n for n in diffs) / len(diffs)), 3),
                         "maximum_abs_m": round(max(abs(n) for n in diffs), 3)}
    return water_features, {"water_area_m2": round(water.area, 1), "shoreline_samples": samples,
                            "summary": summary, "bounds_local_enu_m": WATER_BOUNDS,
                            "limit": "Atlas is independently drawn. Tribune and the primary map share a publisher. Neither chart supplies a surveyed July 1893 edge."}


def derive(data):
    datum = data["project_datum"]
    date = data["scene_target"]
    matrices, report = {}, {}
    for key, spec in data["maps"].items():
        matrices[key], report[key] = fit(data["controls"], spec)
    vectors, shapes = [], {}
    for record in data["traces"]:
        points = [at_pixel(p, matrices[record["map"]]) for p in record["pixels"]]
        line = LineString(points)
        feature(vectors, record["id"], line, source=record["map"], reading=record["reading"],
                status="open source trace")
        shapes[record["id"]] = line
    streets, blocks = street_products(data["maps"][PRIMARY]["picks_px"], matrices[PRIMARY], date)
    water, cross_check = water_products(shapes, date)
    return {
        "registration.json": {"datum": datum, "scene_target": date, "maps": report,
                              "shoreline_agreement": cross_check},
        "source_traces.geojson": geojson(vectors, datum, scope=data["scope"]),
        "street_centerlines.geojson": geojson(streets, datum, scope=data["scope"], scene_target=date),
        "block_envelopes.geojson": geojson(blocks, datum, scope=data["scope"], scene_target=date),
        "water_mask.geojson": geojson(water, datum, scene_target=date, extent="partial Lake Park test grid"),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify outputs without rewriting")
    parser.add_argument("--verify-scans", action="store_true", help="verify retained raster bytes against the source register")
    args = parser.parse_args()
    data = read_json(ROOT / "readings.json")
    if args.verify_scans:
        for record in data["maps"].values():
            file = ROOT / record["local_file"]
            if hashlib.sha256(file.read_bytes()).hexdigest() != record["sha256"]:
                raise SystemExit(f"Source bytes differ: {file.name}")
    if not args.check:
        DESTINATION.mkdir(exist_ok=True)
    for name, dataset in derive(data).items():
        for item in dataset.get("features", []):
            if not shape(item["geometry"]).is_valid:
                raise SystemExit(f"Invalid output geometry: {item['id']}")
        expected = json.dumps(dataset, indent=2, ensure_ascii=False) + "\n"
        file = DESTINATION / name
        if args.check:
            if not file.is_file() or file.read_text(encoding="utf-8") != expected:
                raise SystemExit(f"Derived file differs: {file}")
        else:
            file.write_text(expected, encoding="utf-8")
        count = len(dataset.get("features", dataset.get("maps", [])))
        print(f"{name}: {count} verified records")


if __name__ == "__main__":
    main()
