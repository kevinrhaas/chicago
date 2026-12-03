"""Blender worker for the Places MatterPak importer."""

import argparse
from collections import defaultdict, deque
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

GRID_M = 0.20
WALK_RADIUS_M = 0.34
STEP_LIMIT_M = 0.28
HEADROOM_M = 1.82
DIRECTIONS = [Vector((math.cos(index * math.tau / 8), math.sin(index * math.tau / 8), 0))
              for index in range(8)]
DOWN = Vector((0, 0, -1))
UP = Vector((0, 0, 1))


def scan_geometry():
    vertices, faces = [], []
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        mesh = obj.data
        mesh.calc_loop_triangles()
        offset = len(vertices)
        vertices.extend(obj.matrix_world @ vertex.co for vertex in mesh.vertices)
        faces.extend(tuple(index + offset for index in tri.vertices) for tri in mesh.loop_triangles)
    if not vertices or not faces:
        raise ValueError("No mesh surfaces were imported")
    return vertices, faces


def floor_height(vertices, faces):
    lower, upper = min(v.z for v in vertices), max(v.z for v in vertices)
    areas = defaultdict(float)
    for i, j, k in faces:
        a, b, c = vertices[i], vertices[j], vertices[k]
        height = (a.z + b.z + c.z) / 3
        if height > lower + 0.45 * (upper - lower) or max(a.z, b.z, c.z) - min(a.z, b.z, c.z) > 0.08:
            continue
        areas[round(height / 0.05)] += abs((b - a).cross(c - a).z) / 2
    if not areas:
        raise ValueError("The scan has no identifiable floor")
    return max(areas, key=areas.get) * 0.05


def walk_grid(vertices, faces, requested_spawn, *, cell=GRID_M, radius=WALK_RADIUS_M):
    """Sample floor, overhead clearance and shoulder room in the scan's local metres."""
    floor = floor_height(vertices, faces)
    east = round(math.floor(min(v.x for v in vertices) / cell) * cell, 3)
    north = round(math.floor(min(v.y for v in vertices) / cell) * cell, 3)
    columns = 1 + math.ceil((max(v.x for v in vertices) - east) / cell)
    rows = 1 + math.ceil((max(v.y for v in vertices) - north) / cell)
    if columns * rows > 450_000:
        raise ValueError("The scan is too wide for the interior walking grid")
    tree = BVHTree.FromPolygons(vertices, faces, all_triangles=True)
    cells = [None] * (columns * rows)
    for row in range(rows):
        for column in range(columns):
            e, n = east + (column + 0.5) * cell, north + (row + 0.5) * cell
            point, normal, _, _ = tree.ray_cast(Vector((e, n, floor + 0.44)), DOWN, 0.92)
            if point is None or abs(normal.z) < 0.7:
                continue
            if tree.ray_cast(Vector((e, n, point.z + 0.06)), UP, HEADROOM_M - 0.06)[0] is not None:
                continue
            if any(tree.ray_cast(Vector((e, n, point.z + height)), direction, radius)[0] is not None
                   for height in (0.18, 0.78, 1.48) for direction in DIRECTIONS):
                continue
            cells[row * columns + column] = round(point.z * 1000)

    def neighbors(index):
        row, column = divmod(index, columns)
        for r, c in ((row + 1, column), (row - 1, column), (row, column + 1), (row, column - 1)):
            if 0 <= r < rows and 0 <= c < columns:
                yield r * columns + c

    available = {i for i, level in enumerate(cells) if level is not None}
    components = []
    while available:
        first = min(available)
        component = {first}
        pending = deque([first])
        available.remove(first)
        while pending:
            here = pending.popleft()
            for other in neighbors(here):
                if other in available and abs(cells[other] - cells[here]) <= STEP_LIMIT_M * 1000:
                    available.remove(other)
                    component.add(other)
                    pending.append(other)
        components.append(component)
    if not components:
        raise ValueError("No room has enough clear floor to place a walker")

    if requested_spawn:
        e, n, bearing = requested_spawn
        col, row = math.floor((e - east) / cell), math.floor((n - north) / cell)
        index = row * columns + col
        if not (0 <= col < columns and 0 <= row < rows):
            raise ValueError("The requested entry is outside the scan")
        area = next((component for component in components if index in component), None)
        if not area or len(area) < 20:
            raise ValueError("The requested entry does not pass clearance checks")
    else:
        area = max(components, key=len)
        # Prefer a spot safely off the walls and point down the longest visible aisle.
        def reach(index, dx, dy):
            row, column = divmod(index, columns)
            distance = 0
            for step in range(1, 36):
                r, c = row + step * dy, column + step * dx
                if not (0 <= r < rows and 0 <= c < columns and r * columns + c in area):
                    break
                distance += 1
            return distance

        axes = [(0, 1, 0), (1, 0, 90), (0, -1, 180), (-1, 0, 270)]
        index = max(sorted(area),
                    key=lambda i: (min(reach(i, dx, dy) for dx, dy, _ in axes),
                                   max(reach(i, dx, dy) for dx, dy, _ in axes)))
        row, col = divmod(index, columns)
        e, n = east + (col + 0.5) * cell, north + (row + 0.5) * cell
        _, _, bearing = max(axes, key=lambda axis: reach(index, *axis[:2]))

    return {
        "spawn": {"local_e": round(e, 3), "local_n": round(n, 3), "yaw_deg": bearing % 360},
        "walk": {"east": east, "north": north, "cell": cell,
                 "columns": columns, "rows": rows,
                 "floor_mm": [value if i in area else None for i, value in enumerate(cells)]},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("obj", type=Path)
    parser.add_argument("glb", type=Path)
    parser.add_argument("navigation", type=Path)
    parser.add_argument("--blend", type=Path)
    parser.add_argument("--spawn", nargs=3, type=float)
    parser.add_argument("--recipe", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.wm.obj_import(filepath=str(args.obj), forward_axis="Y", up_axis="Z")
    recipe = {}
    if args.recipe:
        # Blender executes this file as a script and has its own Python search path.
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from blender_cleanup import cleanup
        from cleanup_recipe import load_recipe
        recipe = load_recipe(args.recipe)
        catalog = cleanup(recipe)
    vertices, faces = scan_geometry()
    print(f"MatterPak mesh: {len(vertices)} vertices, {len(faces)} triangles", flush=True)
    walking = walk_grid(vertices, faces, args.spawn, **recipe.get("navigation", {}))
    if args.recipe:
        grid = walking["walk"]
        for stop in recipe.get("route", []):
            e, n = stop["at"]
            col = math.floor((e - grid["east"]) / grid["cell"])
            row = math.floor((n - grid["north"]) / grid["cell"])
            if (not (0 <= col < grid["columns"] and 0 <= row < grid["rows"])
                    or grid["floor_mm"][row * grid["columns"] + col] is None):
                raise ValueError(f"Cleanup route cannot reach {stop['name']} from the entry")
        if catalog:
            walking["objects"] = catalog
    args.navigation.write_text(json.dumps(walking))
    bpy.ops.export_scene.gltf(filepath=str(args.glb), export_format="GLB", export_keep_originals=True,
                              export_image_format="AUTO", export_normals=False,
                              export_cameras=False, export_lights=False, export_extras=bool(args.recipe))
    if args.blend:
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend))


if __name__ == "__main__":
    main()
