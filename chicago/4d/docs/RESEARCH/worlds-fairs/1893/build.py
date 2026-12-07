"""Reproduce/check a provisional 1893 map-space trace (not runtime input)."""
from __future__ import annotations

import argparse
import csv
import json
from pathlib import Path

import numpy as np
from pyproj import Transformer
from shapely.geometry import LineString, Polygon, mapping
from shapely.geometry.polygon import orient

HERE = Path(__file__).resolve().parent
DATUM = HERE.parents[3] / "data" / "datum.json"
LAND = "woodedIsland"
WATER = ("northPond", "lagoon", "grandBasin", "southPond")
SHORES = ("shoreNorth", "shoreMid", "shoreSouth")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def build(datum):
    raster = json.loads((HERE / "source-pixels.json").read_text())
    require((raster["width"], raster["height"]) == (5949, 4338), "wrong source pixel frame")
    points = raster["features"]
    require(set(points) == {LAND, *WATER, *SHORES}, "unexpected source feature inventory")
    for name, line in points.items():
        require(all(0 <= x < raster["width"] and 0 <= y < raster["height"]
                    for x, y in line), f"{name}: trace is off the sheet")
        require((line[0] == line[-1]) == (name not in SHORES),
                f"{name}: keep only the basins and island closed")
    with (HERE / "warper-1790-controls.csv").open(newline="") as stream:
        controls = list(csv.DictReader(stream))
    require(len(controls) == 9, "expected the nine imported provisional controls")
    transform = Transformer.from_crs("EPSG:4326", datum["crs"], always_xy=True)
    image = np.array([[float(p["x"]), float(p["y"]), 1.] for p in controls])
    metric = np.array([transform.transform(float(p["lon"]), float(p["lat"])) for p in controls])
    abc, _, rank, _ = np.linalg.lstsq(image, metric, rcond=None)
    require(rank == 3, "control observations cannot constrain an affine transform")
    fit_error = np.linalg.norm(image @ abc - metric, axis=1)
    omitted = []
    for i in range(len(controls)):
        holdout_fit, _, rank, _ = np.linalg.lstsq(
            np.delete(image, i, axis=0), np.delete(metric, i, axis=0), rcond=None)
        require(rank == 3, "leave-one-out fit is rank deficient")
        omitted.append(float(np.linalg.norm(image[i] @ holdout_fit - metric[i])))
    require(fit_error.max() < 15 and max(omitted) < 20, "registration consistency regressed")
    origin = np.array([datum["origin_utm_e"], datum["origin_utm_n"]])

    def local(readings):
        result = np.array([[x, y, 1.] for x, y in readings]) @ abc - origin
        return [(round(float(e), 2), round(float(n), 2)) for e, n in result]

    vertices = {key: local(value) for key, value in points.items()}
    island = Polygon(vertices[LAND])
    require(Polygon(vertices["lagoon"]).contains(island), "the lagoon must enclose the island")
    area = {name: orient(Polygon(vertices[name], [vertices[LAND]] if name == "lagoon" else []))
            for name in (*WATER, LAND)}
    shore = {name: LineString(vertices[name]) for name in SHORES}
    for name, geom in (area | shore).items():
        require(geom.is_valid and geom.is_simple and not geom.is_empty, f"{name}: invalid shape")
    for i, name in enumerate(WATER):
        require(all(area[name].disjoint(area[other]) for other in WATER[i + 1:]),
                f"{name}: overlaps another basin")
    shapes = area | shore
    coefficients = np.round(abc, 9)
    # Absolute UTM intercepts reach millions of metres. Micrometre precision
    # keeps the serialized fit stable across last-bit differences in the solver.
    coefficients[2] = np.round(abc[2], 6)
    return {
        "type": "FeatureCollection",
        "coordinate_frame": {"crs": datum["crs"], "origin_projected_m": origin.tolist(),
                             "axes": ["east_m", "north_m"], "rfc7946": False},
        "registration": {
            "independent_accuracy_verified": False,
            "method": "affine from nine unnamed third-party controls",
            "controls": len(controls),
            "fit_rms_m": round(float(np.sqrt(np.mean(fit_error ** 2))), 2),
            "max_leave_one_out_m": round(max(omitted), 2),
            "pixel_to_projected_xy": coefficients.tolist(),
        },
        "elevation": None,
        "features": [
            {"type": "Feature",
             "properties": {
                 "id": name, "confidence": "inferred", "source": raster["source"],
                 "role": "land_exclusion" if name == LAND else "open_shore" if name in SHORES else "water",
             }, "geometry": mapping(shapes[name])}
            for name in sorted(shapes)
        ],
    }


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--check", action="store_true", help="verify the committed output byte for byte")
    cli.add_argument("--datum", type=Path, default=DATUM)
    args = cli.parse_args()
    result = build(json.loads(args.datum.read_text()))
    text = json.dumps(result, indent=2, ensure_ascii=True, allow_nan=False) + "\n"
    output = HERE / "local-en.json"
    if args.check:
        require(output.read_text() == text, "source trace output is stale; rerun build.py")
    else:
        output.write_text(text)
    print("1893 terrain sources:", len(result["features"]), "valid features;",
          result["registration"]["fit_rms_m"], "m internal registration RMS")


if __name__ == "__main__":
    main()
