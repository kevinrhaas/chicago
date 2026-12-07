#!/usr/bin/env python3
"""Register the April 1933 Sanborn scan views in the project datum.

Run with --check to reproduce the committed readings without writing them.
Use --scans DIR to verify the five LOC JP2s by hash. The terrain preview
can request a bounded water polygon separately with --water-mask FILE.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
from statistics import median

import numpy as np
from pyproj import Transformer

ROOT = Path(__file__).resolve().parents[1]
TRACE_DIR = ROOT / "data/traces/century_progress_1933"
DATUM_PATH = ROOT / "data/datum.json"
INPUT_PATH = TRACE_DIR / "sanborn_inputs.json"
REGISTRATION_PATH = TRACE_DIR / "registration.json"
SHORES_PATH = TRACE_DIR / "shorelines.local.geojson"
COORDINATE_SYSTEM = "local_enu_m"


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def check_scans(rasters, directory):
    for raster in rasters:
        path = directory / raster["filename"]
        with path.open("rb") as stream:
            actual = hashlib.file_digest(stream, "sha256").hexdigest()
        if actual != raster["sha256"]:
            raise ValueError(f"Scan hash mismatch: {path}")


def mosaic_offsets(seams, scale):
    """Use the width of each consecutive scan view and a join-specific y shift."""
    offsets = {1: (0, 0)}
    checks = []
    for seam in seams:
        left, right = seam["images"]
        dx, dy = offsets[left]
        picks = seam["features"]
        shift_y = median(p["left"][1] - p["right"][1] for p in picks if p["use"] == "fit")
        offsets[right] = (dx + seam["dx_px"], dy + shift_y)
        for p in picks:
            residual_px = p["right"][1] + shift_y - p["left"][1]
            checks.append({
                "images": [left, right], "id": p["id"], "use": p["use"],
                "y_residual_px": residual_px, "residual_m": round(abs(residual_px) * scale, 2),
            })
    return offsets, checks


def similarity_rows(x, y):
    # A reflection because raster y goes down and project north goes up.
    return ((x, -y, 1, 0), (-y, -x, 0, 1))


def register(inputs, datum):
    project = Transformer.from_crs(4326, datum["crs"], always_xy=True)
    origin_e, origin_n = datum["origin_utm_e"], datum["origin_utm_n"]
    preliminary, _ = mosaic_offsets(inputs["seams"], 1.0)

    def local(lon_lat):
        e, n = project.transform(*lon_lat)
        return (e - origin_e, n - origin_n)

    rows = []
    targets = []
    for control in inputs["controls"]:
        x, y = control["pixel"]
        dx, dy = preliminary[control["image"]]
        rows.extend(similarity_rows(x + dx, y + dy))
        targets.extend(local(control["wgs84_lon_lat"]))
    solution, _, rank, _ = np.linalg.lstsq(rows, targets, rcond=None)
    if rank != 4:
        raise ValueError("Insufficient independent control for similarity")
    a, b, c, f = map(float, solution)
    scale = math.hypot(a, b)
    # The sheet prints about 150 ft/in and each stable landmark should retain
    # plausible scale in the local fit. Extrapolation is separately tested.
    if not 0.14 < scale < 0.17:
        raise ValueError(f"Unexpected map scale: {scale:.4f} m/px")
    offsets, seam_checks = mosaic_offsets(inputs["seams"], scale)

    def projected(image, pixel):
        dx, dy = offsets[image]
        x, y = pixel[0] + dx, pixel[1] + dy
        return (a * x - b * y + c, -b * x - a * y + f)

    fit_checks = []
    for control in inputs["controls"]:
        fitted = projected(control["image"], control["pixel"])
        target = local(control["wgs84_lon_lat"])
        fit_checks.append({
            "id": control["id"], "local_en_m": round_point(fitted),
            "target_en_m": round_point(target), "residual_m": round(math.dist(fitted, target), 2),
        })
    fit_rms = math.sqrt(sum(p["residual_m"] ** 2 for p in fit_checks) / len(fit_checks))
    if fit_rms > 3.0:
        raise ValueError(f"Landmark fit exceeds the first-pass limit: {fit_rms:.2f} m")

    holdouts = []
    for control in inputs["holdouts"]:
        e, n = projected(control["image"], control["pixel"])
        first, second = map(local, control["line_wgs84_lon_lat"])
        de, dn = second[0] - first[0], second[1] - first[1]
        perpendicular = (de * (n - first[1]) - dn * (e - first[0])) / math.hypot(de, dn)
        holdouts.append({
            "id": control["id"], "local_en_m": round_point((e, n)),
            "signed_perpendicular_m": round(perpendicular, 2), "note": control["note"],
        })

    output = {
        "source_id": inputs["map_source"],
        "coordinate_system": COORDINATE_SYSTEM,
        "utm_crs": datum["crs"],
        "origin_utm_e_n": [origin_e, origin_n],
        "registered_map_date": inputs["describes"],
        "fit": {
            "formula": "local_e = a*px + b*py + c; local_n = d*px + e*py + f; px,py are mosaic pixels",
            # Micrometre translations keep the record stable across PROJ builds.
            "coefficients": {
                "a": round(a, 10),
                "b": round(-b, 10),
                "c": round(c, 6),
                "d": round(-b, 10),
                "e": round(-a, 10),
                "f": round(f, 6),
            },
            "scale_m_per_px": round(scale, 8),
            "landmark_rms_m": round(fit_rms, 2),
            "landmark_checks": fit_checks,
            "holdouts": holdouts,
            "fit_note": "Two surviving building footprints anchor the north. The access-street checks are residuals to extrapolated grid lines, with the rail crossings or approaches potentially realigned. They are retained as limits on southern precision.",
        },
        "mosaic": {
            "method": "Consecutive views at full scan width, translated vertically using visible seam continuities. Fold gaps are retained in the source and bridged in the trace.",
            "offset_x_y_px": offsets, "checks": seam_checks,
        },
        "preview_bounds_local_en_m": inputs["preview_bounds_local_en_m"],
        "probes": [
            {"id": p["id"], "wet": p["wet"], "local_en_m": round_point(projected(p["image"], p["pixel"]))}
            for p in inputs["probes"]
        ],
    }
    return projected, output


def round_point(point):
    return [round(number, 2) for number in point]


def line_coordinates(segments, project):
    return [
        project(segment["image"], pixel)
        for segment in segments
        for pixel in segment["pixels"]
    ]


def feature(fid, kind, coordinates, properties):
    return {
        "type": "Feature", "id": fid, "properties": {"id": fid, **properties},
        "geometry": {"type": kind, "coordinates": coordinates},
    }


def shoreline_features(inputs, traces):
    properties = {
        "sources": [inputs["map_source"]],
        "describes": inputs["describes"], "coordinate_system": COORDINATE_SYSTEM,
        "confidence": "inferred",
    }
    notes = {
        "mainland_shore": "Black shoreline stroke from all five scan views. The north and south ends stop at the scanned reach. Short seam and deck gaps are bridged.",
        "northerly_island_shore": "Shoreline on scan views 1 and 2, the short Adler cap beyond the image edge, and continuous land below the bridge approaches. The three documented bridge crossings leave the water open.",
    }
    return {
        "type": "FeatureCollection",
        "features": [
            feature(fid, "LineString", list(map(round_point, points)), {**properties, "note": notes[fid]})
            for fid, points in traces.items()
        ],
    }


def clip_coast(points, south, north):
    """Clip the mainland shoreline at its north and south preview boundaries."""
    clipped = []
    for start, end in zip(points, points[1:]):
        if start[1] == end[1]:
            if south <= start[1] <= north:
                clipped.extend(p for p in (start, end) if not clipped or p != clipped[-1])
            continue
        south_at = (south - start[1]) / (end[1] - start[1])
        north_at = (north - start[1]) / (end[1] - start[1])
        lo, hi = max(0, min(south_at, north_at)), min(1, max(south_at, north_at))
        if lo > hi:
            continue
        for t in (lo, hi):
            result = (start[0] + t * (end[0] - start[0]), start[1] + t * (end[1] - start[1]))
            if not clipped or math.dist(clipped[-1], result) > 1e-8:
                clipped.append(result)
    if not clipped or not (math.isclose(clipped[0][1], north) and math.isclose(clipped[-1][1], south)):
        raise ValueError("Preview clip must terminate on the mapped shoreline at both ends")
    return clipped


def ring_signed_area(points):
    return sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(points, points[1:])) / 2


def oriented_ring(points, counterclockwise):
    ring = list(map(round_point, points))
    if ring[0] != ring[-1]:
        ring.append(ring[0])
    if (ring_signed_area(ring) > 0) != counterclockwise:
        ring.reverse()
    return ring


def inside(point, ring):
    east, north = point
    crossings = [
        east < a[0] + (north - a[1]) * (b[0] - a[0]) / (b[1] - a[1])
        for a, b in zip(ring, ring[1:])
        if (a[1] > north) != (b[1] > north)
    ]
    return sum(crossings) % 2 == 1


def intersects(a, b, c, d):
    def cross(origin, u, v):
        return (u[0] - origin[0]) * (v[1] - origin[1]) - (u[1] - origin[1]) * (v[0] - origin[0])

    if any(
        max(a[axis], b[axis]) < min(c[axis], d[axis]) or max(c[axis], d[axis]) < min(a[axis], b[axis])
        for axis in (0, 1)
    ):
        return False
    return cross(a, b, c) * cross(a, b, d) <= 0 and cross(c, d, a) * cross(c, d, b) <= 0


def validate_water(outer, island, probes):
    for ring in (outer, island):
        if len({tuple(point) for point in ring[:-1]}) != len(ring) - 1:
            raise ValueError("Duplicate vertex in water polygon")
        edges = list(zip(ring, ring[1:]))
        if any(
            intersects(*first, *second)
            for i, first in enumerate(edges)
            for j, second in enumerate(edges[i + 2:], start=i + 2)
            if (i, j) != (0, len(edges) - 1)
        ):
            raise ValueError("Water polygon crosses itself")
    if not all(inside(point, outer) for point in island[:-1]) or any(
        intersects(a, b, c, d)
        for a, b in zip(outer, outer[1:])
        for c, d in zip(island, island[1:])
    ):
        raise ValueError("Northerly Island must be separated from the mainland and preview edge")
    for p in probes:
        point = p["local_en_m"]
        if (inside(point, outer) and not inside(point, island)) != p["wet"]:
            raise ValueError(f"Water classification disagrees at {p['id']}")


def water_features(inputs, traces, probes):
    west, south, east, north = inputs["preview_bounds_local_en_m"]
    coast = clip_coast(traces["mainland_shore"], south, north)
    if not all(west < e < east for e, _ in coast):
        raise ValueError("Mainland coast intersects a longitudinal preview boundary")
    outer = oriented_ring([*coast, (east, south), (east, north)], counterclockwise=True)
    island = oriented_ring(traces["northerly_island_shore"], counterclockwise=False)
    validate_water(outer, island, probes)
    water = feature("lake_michigan_burnham_lagoon_1933", "Polygon", [outer, island], {
        "name": "Lake Michigan and Burnham Park lagoon",
        "sources": [inputs["map_source"]],
        "coordinate_system": COORDINATE_SYSTEM,
        "describes": "1933-04",
        "confidence": "inferred",
        "clip_bounds_local_en_m": inputs["preview_bounds_local_en_m"],
        "note": "The water opens under the northern, centre, and Venetian wooden bridges. The exterior is closed against the working bounds on the north, east and south. The April Sanborn gives no shoreline across the whole city-facing map edge or beyond the southern preview clip.",
    })
    return {"type": "FeatureCollection", "features": [water]}


def serialize(document, compact=False):
    if compact:
        return json.dumps(document, ensure_ascii=False, separators=(",", ":")) + "\n"
    return json.dumps(document, indent=2, ensure_ascii=False) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="verify committed output without writing")
    parser.add_argument("--scans", type=Path, help="optional directory of the five official JP2 files")
    parser.add_argument("--water-mask", type=Path, help="optional output path for the terrain-only polygon")
    options = parser.parse_args()
    try:
        inputs = read_json(INPUT_PATH)
        datum = read_json(DATUM_PATH)
        if options.scans:
            check_scans(inputs["rasters"], options.scans)
        project, registration = register(inputs, datum)
        traces = {fid: line_coordinates(parts, project) for fid, parts in inputs["features"].items()}
        water = water_features(inputs, traces, registration["probes"])
        products = {
            REGISTRATION_PATH: serialize(registration),
            SHORES_PATH: serialize(shoreline_features(inputs, traces), compact=True),
        }
        if options.water_mask:
            products[options.water_mask] = serialize(water, compact=True)
        for path, content in products.items():
            if options.check:
                if path.read_text(encoding="utf-8") != content:
                    raise ValueError(f"Stale output: {path}")
            else:
                path.write_text(content, encoding="utf-8")
    except (ValueError, OSError) as error:
        parser.exit(1, f"1933 registration: {error}\n")

    print(f"1933 registration OK · {len(inputs['rasters'])} views · {len(traces)} shorelines · "
          f"{registration['fit']['landmark_rms_m']:.2f} m landmark RMS · "
          f"{len(registration['probes'])} land/water checks")


if __name__ == "__main__":
    main()
