#!/usr/bin/env python3
"""Build a fairground's walkable field and glTF from its dated water mask.

Run from chicago/4d: python3 generators/fair_terrain_emit.py --epoch EPOCH
Use --check to rederive the field and masters without writing files.
"""

from __future__ import annotations

import argparse
from itertools import pairwise
import json
import math
import struct
from pathlib import Path

import numpy as np

import terrain_gen
from city_1871_emit import Mesh


ROOT = Path(__file__).resolve().parents[1]
GENERATOR = "generators/fair_terrain_emit.py"
QUANTIZATION_M = 0.005
MESH_TOLERANCE_M = 0.025
MIN_APRON_M = 2700


def grid_coordinates(grid):
    cell = grid["cell_m"]
    if not math.isfinite(cell) or cell <= 0:
        raise ValueError("cell_m must be positive and finite")
    coordinates = []
    for axis in ("e", "n"):
        low, high = (grid[f"{axis}_{end}_m"] for end in ("min", "max"))
        steps = (high - low) / cell
        if not math.isfinite(steps) or not steps.is_integer() or steps < 1:
            raise ValueError(f"{axis} bounds must be a positive whole number of cells apart")
        coordinates.append(low + np.arange(int(steps) + 1) * cell)
    return coordinates


def water_polygons(mask):
    if mask["type"] != "FeatureCollection":
        raise ValueError("water mask must be a GeoJSON FeatureCollection")
    for feature in mask["features"]:
        geometry = feature["geometry"]
        if geometry["type"] == "Polygon":
            polygons = [geometry["coordinates"]]
        elif geometry["type"] == "MultiPolygon":
            polygons = geometry["coordinates"]
        else:
            raise ValueError(f"unsupported water geometry {geometry['type']}")
        for polygon in polygons:
            if not polygon:
                raise ValueError("water polygon has no outer ring")
            for ring in polygon:
                if (len(ring) < 4 or ring[0] != ring[-1]
                        or any(len(point) != 2 or not all(map(math.isfinite, point)) for point in ring)):
                    raise ValueError("water ring must be closed and contain finite local EN positions")
            yield polygon


def build_field(spec, mask):
    east, north = grid_coordinates(spec["grid"])
    profile = spec["reconstruction"]
    bank, grade, depth = (profile[key] for key in ("bank_transition_m", "land_grade_m", "bed_depth_m"))
    if not all(math.isfinite(value) and 0 < value for value in (bank, grade, depth)):
        raise ValueError("bank transition, land grade and bed depth must be positive and finite")
    slope = min(grade, depth) / bank
    reach = max(grade, depth) / slope
    water = np.zeros((len(north), len(east)), dtype=bool)
    distance = np.full(water.shape, reach)
    # Use the inside limit at a crop edge, including the east/north endpoints
    # that the half-open point-in-ring test would otherwise mark as dry.
    inside_east, inside_north = (axis.astype(float) for axis in (east, north))
    for axis in (inside_east, inside_north):
        axis[0] = np.nextafter(axis[0], axis[-1])
        axis[-1] = np.nextafter(axis[-1], axis[0])
    for polygon in water_polygons(mask):
        x, y = np.asarray(polygon[0]).T
        i0, i1 = east.searchsorted([x.min() - reach, x.max() + reach])
        j0, j1 = north.searchsorted([y.min() - reach, y.max() + reach])
        e, n = np.meshgrid(inside_east[i0:i1], inside_north[j0:j1])
        if not e.size:
            continue
        inside = terrain_gen.point_in_ring(e, n, polygon[0][:-1])
        for hole in polygon[1:]:
            inside &= ~terrain_gen.point_in_ring(e, n, hole[:-1])
        water[j0:j1, i0:i1] |= inside
        for ring in polygon:
            for a, b in pairwise(ring):
                e0, e1 = sorted((a[0], b[0]))
                n0, n1 = sorted((a[1], b[1]))
                # A ring can close against the model box. That edge is a crop, not a bank.
                if e1 <= east[0] or e0 >= east[-1] or n1 <= north[0] or n0 >= north[-1]:
                    continue
                s0, s1 = east.searchsorted([e0 - reach, e1 + reach])
                t0, t1 = north.searchsorted([n0 - reach, n1 + reach])
                local_e, local_n = np.meshgrid(east[s0:s1], north[t0:t1])
                near = distance[t0:t1, s0:s1]
                np.minimum(near, terrain_gen.seg_distance(local_e, local_n, [a, b]), out=near)
    if not water.any() or water.all():
        raise ValueError("the modeled field must contain both dry ground and water")

    # Equal slopes at the waterline keep the interpolated zero contour close to the trace.
    relative = np.clip(np.where(water, -distance, distance) * slope, -depth, grade)
    raw = np.rint(relative / QUANTIZATION_M)
    if np.abs(raw).max() > np.iinfo(np.int16).max:
        raise ValueError("terrain exceeds the signed int16 range")
    return east, north, raw.astype("<i2")


def sample_field(east, north, field, e, n):
    if not (east[0] <= e <= east[-1] and north[0] <= n <= north[-1]):
        raise ValueError(f"control ({e}, {n}) is outside the terrain field")
    x, y = min(len(east) - 2, east.searchsorted(e, side="right") - 1), min(
        len(north) - 2, north.searchsorted(n, side="right") - 1)
    u, v = (e - east[x]) / (east[x + 1] - east[x]), (n - north[y]) / (north[y + 1] - north[y])
    return (field[y, x] * (1 - u) + field[y, x + 1] * u) * (1 - v) + (
        field[y + 1, x] * (1 - u) + field[y + 1, x + 1] * u) * v


def ground_mesh(east, north, height, margin):
    mesh = Mesh("ground", tiled=False)
    max_error = 0.0

    def point(x, y, h):
        return (east[0] + x * (east[1] - east[0]), h, -north[0] - y * (north[1] - north[0]))

    def patch(x, y, width, depth):
        nonlocal max_error
        samples = height[y:y + depth + 1, x:x + width + 1]
        if np.all(samples == samples[0, 0]):
            h = samples[0, 0]
            mesh.face("earth", [point(x, y, h), point(x + width, y, h),
                                point(x + width, y + depth, h), point(x, y + depth, h)], "ground")
        elif width > 1 or depth > 1:
            widths = [width // 2, width - width // 2] if width > 1 else [width]
            depths = [depth // 2, depth - depth // 2] if depth > 1 else [depth]
            for dy in depths:
                x0 = x
                for dx in widths:
                    patch(x0, y, dx, dy)
                    x0 += dx
                y += dy
        else:
            # The saddle term bounds the triangle's deviation from the walker’s bilinear field.
            a, b, c, d = samples.ravel()
            saddle = abs(a - b - c + d)
            divisions = 1
            while saddle / (4 * divisions**2) > MESH_TOLERANCE_M:
                divisions *= 2
            max_error = max(max_error, saddle / (4 * divisions**2))

            def at(i, j):
                u, v = i / divisions, j / divisions
                h = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v
                return point(x + u, y + v, h)

            for j in range(divisions):
                for i in range(divisions):
                    mesh.face("earth", [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], "ground")

    rows, cols = height.shape
    for y in range(0, rows - 1, 8):
        for x in range(0, cols - 1, 8):
            patch(x, y, min(8, cols - 1 - x), min(8, rows - 1 - y))

    # Extend each modeled edge to the horizon at its own height. The apron has no walkable claims.
    ring = ([(x, 0) for x in range(cols)] + [(cols - 1, y) for y in range(1, rows)]
            + [(x, rows - 1) for x in range(cols - 2, -1, -1)] + [(0, y) for y in range(rows - 2, 0, -1)])

    def outer(x, y):
        e, h, z = point(x, y, height[y, x])
        e += -margin if x == 0 else margin if x == cols - 1 else 0
        z += margin if y == 0 else -margin if y == rows - 1 else 0
        return (e, h, z)

    for a, b in zip(ring, ring[1:] + ring[:1]):
        mesh.face("earth", [point(*b, height[b[1], b[0]]), point(*a, height[a[1], a[0]]),
                            outer(*a), outer(*b)], "ground")
    return mesh, max_error


def glb(mesh, layer, spec, digest):
    """Serialize the same mesh representation the 1871 generator assembles."""
    part, = mesh.parts.values()
    binary = bytearray()
    views, accessors = [], []

    def accessor(values, dtype, kind, component, target):
        data = np.asarray(values, dtype=dtype)
        views.append({"buffer": 0, "byteOffset": len(binary), "byteLength": data.nbytes, "target": target})
        binary.extend(data.tobytes())
        record = {"bufferView": len(views) - 1, "componentType": component, "count": len(data), "type": kind}
        if kind == "VEC3":
            record.update(min=data.min(axis=0).tolist(), max=data.max(axis=0).tolist())
        accessors.append(record)
        return len(accessors) - 1

    attributes = {
        "POSITION": accessor(part["p"], "<f4", "VEC3", 5126, 34962),
        "NORMAL": accessor(np.round(part["n"], 6) + 0.0, "<f4", "VEC3", 5126, 34962),
        "_CONFIDENCE": accessor(np.ones(len(part["p"])), "<f4", "SCALAR", 5126, 34962),
    }
    indices = accessor(part["i"], "<u4", "SCALAR", 5125, 34963)
    epoch = spec["epoch"]
    name = f"{'terrain' if layer == 'ground' else 'water'}__{epoch}"
    color, roughness = Mesh.PALETTE["earth" if layer == "ground" else "water"]
    document = {
        "asset": {"version": "2.0", "generator": GENERATOR,
                  "extras": {"inputs_sha256": digest, "target_date": spec["describes"]}},
        "scene": 0, "scenes": [{"nodes": [0]}],
        "nodes": [{"name": name, "mesh": 0, "extras": {"terrain_epoch": epoch, "layer": layer}}],
        "meshes": [{"name": name, "primitives": [{"attributes": attributes, "indices": indices, "material": 0}]}],
        "materials": [{"name": layer, "pbrMetallicRoughness": {
            "baseColorFactor": color, "metallicFactor": 0, "roughnessFactor": roughness}}],
        "buffers": [{"byteLength": len(binary)}], "bufferViews": views, "accessors": accessors,
    }
    header = json.dumps(document, separators=(",", ":")).encode()
    header += b" " * (-len(header) % 4)
    return (struct.pack("<IIIII", 0x46546C67, 2, len(header) + len(binary) + 28, len(header), 0x4E4F534A)
            + header + struct.pack("<II", len(binary), 0x004E4942) + binary)


def outputs(epoch_dir):
    spec = terrain_gen.load(epoch_dir / "terrain_spec.json")
    if spec["epoch"] != epoch_dir.name or spec["generator"] != GENERATOR:
        raise ValueError(f"terrain spec does not identify {epoch_dir.name} and {GENERATOR}")
    mask = terrain_gen.load(epoch_dir / "water_mask.geojson")
    east, north, raw = build_field(spec, mask)
    water_y = spec["reconstruction"]["water_surface_m"]
    if not math.isfinite(water_y):
        raise ValueError("water_surface_m must be finite")
    height = raw * QUANTIZATION_M + water_y
    controls = []
    for control in spec["controls"]:
        h = sample_field(east, north, height, control["local_e"], control["local_n"])
        if control["surface"] not in ("wet", "dry"):
            raise ValueError(f"{control['id']}: expected wet or dry")
        clearance = h - water_y
        expected_clearance = clearance if control["surface"] == "dry" else -clearance
        if expected_clearance <= 0.1:
            raise ValueError(f"{control['id']}: {clearance:.3f} m relative to water, expected {control['surface']}")
        controls.append({**control, "ground_m": round(h, 4)})

    cell = spec["grid"]["cell_m"]
    span = max(east[-1] - east[0], north[-1] - north[0])
    # Match the web quantizer's 16-bit lattice, including half and quarter cells at banks.
    rung = cell / 16
    while rung * 32767 - span / 2 < MIN_APRON_M:
        rung *= 2
    margin = rung * 32767 - span / 2
    ground, mesh_error = ground_mesh(east, north, height, margin)
    e0, e1, n0, n1 = east[0], east[-1], north[0], north[-1]
    water = Mesh("water", tiled=False)
    water.face("water", [(e0 - margin, water_y, -n0 + margin), (e1 + margin, water_y, -n0 + margin),
                         (e1 + margin, water_y, -n1 - margin), (e0 - margin, water_y, -n1 - margin)], "water")
    digest = terrain_gen.terrain_inputs_sha(epoch_dir)
    ground_file, water_file = (f"gltf/{role}__{spec['epoch']}.glb" for role in ("terrain", "water"))
    meta = {
        "_doc": f"Generated by {GENERATOR}. Columns east, rows north, metres in the project datum.",
        "epoch": spec["epoch"], "spec": "terrain_spec.json", "bin": "heightfield.bin",
        "encoding": "int16", "scale": QUANTIZATION_M, "offset": water_y,
        "cols": len(east), "rows": len(north), "cell_m": cell, "origin_e": e0, "origin_n": n0,
        "box_local_enu_m": {"e": [e0, e1], "n": [n0, n1]},
        "min_m": round(float(height.min()), 4), "max_m": round(float(height.max()), 4),
        "water_surface_m": water_y, "water_fraction": round(float((raw < 0).mean()), 5),
        "preserve_relief": True, "bounded_walk": True,
        "mesh_max_interpolation_error_m": round(mesh_error, 6),
        "inputs_sha256": digest, "controls": controls,
        "skirt": {"margin_m": margin, "position_rung_m": rung, "terminations": {}},
        "glb": {"ground": ground_file, "water": water_file},
    }
    return {
        epoch_dir / "heightfield.json": (json.dumps(meta, indent=2) + "\n").encode(),
        epoch_dir / "heightfield.bin": raw.tobytes(),
        ROOT / "assets" / ground_file: glb(ground, "ground", spec, digest),
        ROOT / "assets" / water_file: glb(water, "water", spec, digest),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    epochs = parser.add_mutually_exclusive_group(required=True)
    epochs.add_argument("--epoch")
    epochs.add_argument("--all", action="store_true")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    root = ROOT / "data/terrain/epochs"
    if args.all:
        directories = [path.parent for path in sorted(root.glob("*/terrain_spec.json"))
                       if terrain_gen.load(path).get("generator") == GENERATOR]
    else:
        if not args.epoch.startswith("e") or not args.epoch.replace("_", "").isalnum():
            parser.error("invalid epoch identifier")
        directories = [root / args.epoch]

    for directory in directories:
        files = outputs(directory)
        if args.check:
            drift = [str(path.relative_to(ROOT)) for path, data in files.items()
                     if not path.is_file() or path.read_bytes() != data]
            if drift:
                parser.exit(1, "Stale fair terrain: " + ", ".join(drift) + "\n")
        else:
            for path, data in files.items():
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(data)
        print(f"{directory.name}: four terrain outputs {'verified' if args.check else 'generated'}")


if __name__ == "__main__":
    main()
