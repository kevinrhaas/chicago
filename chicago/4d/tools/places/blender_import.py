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


def scan_geometry(objects=None):
    vertices, faces = [], []
    for obj in bpy.context.scene.objects if objects is None else objects:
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


def floor_component(cells, available, first, columns, rows):
    if first not in available:
        return set()
    component = {first}
    pending = deque([first])
    available.remove(first)
    while pending:
        here = pending.popleft()
        row, col = divmod(here, columns)
        for r, c in ((row + 1, col), (row - 1, col), (row, col + 1), (row, col - 1)):
            if not (0 <= r < rows and 0 <= c < columns):
                continue
            other = r * columns + c
            if other in available and abs(cells[other] - cells[here]) <= STEP_LIMIT_M * 1000:
                available.remove(other)
                component.add(other)
                pending.append(other)
    return component


def cell_spans(indices):
    spans = []
    for index in indices:
        if spans and index == spans[-2] + spans[-1]:
            spans[-1] += 1
        else:
            spans.extend((index, 1))
    return spans


def object_blocks(objects, shell, footprint, radius):
    """Bake the obstruction cells of each movable node on the architecture's floor."""
    east, north, cell, columns, rows = footprint
    # Probe the vertical volume where a walker can contact furniture. A carpet
    # or similarly shallow surface below the step-in clearance stays walkable.
    sole = 0.06
    shoulders = (0.18, 0.78, 1.48)
    ring = tuple((axis.x * radius, axis.y * radius) for axis in DIRECTIONS)
    result = []

    def along_body(tree, e, n, floor):
        origin = Vector((e, n, floor + sole))
        return tree.ray_cast(origin, UP, HEADROOM_M - sole)[0] is not None

    for ident, meshes in objects.items():
        vertices, faces = scan_geometry(meshes)
        tree = BVHTree.FromPolygons(vertices, faces, all_triangles=True)
        low_z, high_z = min(v.z for v in vertices), max(v.z for v in vertices)
        c0 = max(0, math.floor((min(v.x for v in vertices) - east - radius) / cell))
        c1 = min(columns, 1 + math.floor((max(v.x for v in vertices) - east + radius) / cell))
        r0 = max(0, math.floor((min(v.y for v in vertices) - north - radius) / cell))
        r1 = min(rows, 1 + math.floor((max(v.y for v in vertices) - north + radius) / cell))
        occupied = []
        for row in range(r0, r1):
            for column in range(c0, c1):
                index = row * columns + column
                mm = shell[index]
                if mm is None:
                    continue
                floor = mm / 1000
                if high_z < floor + sole or low_z > floor + HEADROOM_M:
                    continue
                e, n = east + (column + 0.5) * cell, north + (row + 0.5) * cell
                if (along_body(tree, e, n, floor)
                        or any(along_body(tree, e + dx, n + dy, floor) for dx, dy in ring)
                        or any(tree.ray_cast(Vector((e, n, floor + height)), direction, radius)[0] is not None
                               for height in shoulders for direction in DIRECTIONS)):
                    occupied.append(index)
        if occupied:
            result.append({"id": ident, "spans": cell_spans(occupied)})
    return result


def walk_grid(vertices, faces, requested_spawn, *, cell=GRID_M, radius=WALK_RADIUS_M, movable=None, furniture=()):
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

    if movable is not None:
        shell = cells.copy()
        grid = (east, north, cell, columns, rows)
        blocks = object_blocks(movable, shell, grid, radius)
        if furniture:
            from blender_furniture_bake import floor_at, footprint_cells
            for placement in furniture:
                floor_at(placement, grid, shell)
                spans = cell_spans(footprint_cells(placement, grid, shell, WALK_RADIUS_M))
                if spans:
                    blocks.append({"id": placement["id"], "spans": spans})
        for block in blocks:
            spans = block["spans"]
            for start, count in zip(spans[::2], spans[1::2]):
                cells[start:start + count] = [None] * count

    available = {i for i, level in enumerate(cells) if level is not None}
    if requested_spawn:
        e, n, bearing = requested_spawn
        col, row = math.floor((e - east) / cell), math.floor((n - north) / cell)
        index = row * columns + col
        if not (0 <= col < columns and 0 <= row < rows):
            raise ValueError("The requested entry is outside the scan")
        area = floor_component(cells, available, index, columns, rows)
        if len(area) < 20:
            raise ValueError("The requested entry does not pass clearance checks")
    else:
        components = []
        while available:
            components.append(floor_component(cells, available, min(available), columns, rows))
        if not components:
            raise ValueError("No room has enough clear floor to place a walker")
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

    walking = {
        "spawn": {"local_e": round(e, 3), "local_n": round(n, 3), "yaw_deg": bearing % 360},
        "walk": {"east": east, "north": north, "cell": cell,
                 "columns": columns, "rows": rows,
                 "floor_mm": [value if i in area else None for i, value in enumerate(cells)]},
    }
    if movable is not None:
        shell_area = floor_component(shell, {i for i, mm in enumerate(shell) if mm is not None},
                                     index, columns, rows)
        # A blocker outside the entry's cleared component has no effect.
        if len(shell_area) != sum(mm is not None for mm in shell):
            shell = [value if i in shell_area else None for i, value in enumerate(shell)]
            for block in blocks:
                spans = block["spans"]
                inside = (i for start, count in zip(spans[::2], spans[1::2])
                          for i in range(start, start + count) if i in shell_area)
                block["spans"] = cell_spans(inside)
            blocks = [block for block in blocks if block["spans"]]
        walking["walk"]["shell_mm"] = shell
        walking["walk"]["object_blocks"] = blocks
    return walking


def navigation_meshes(catalog):
    """Categorised mesh descendants share their catalog entry's collision and visibility."""
    movable = {entry["id"]: [] for entry in catalog}
    shell = []
    for mesh in bpy.context.scene.objects:
        if mesh.type != "MESH":
            continue
        parent = mesh
        while parent and parent.get("placeObject") not in movable:
            parent = parent.parent
        if parent:
            movable[parent["placeObject"]].append(mesh)
        else:
            shell.append(mesh)
    return shell, movable


def scan_color_paths():
    from blender_infill import find_color_image

    meshes = {obj.data for obj in bpy.context.scene.objects if obj.type == "MESH"}
    materials = set()
    for mesh in meshes:
        materials.update(mesh.materials[index] for index in {face.material_index for face in mesh.polygons}
                         if index < len(mesh.materials))
    paths = set()
    for material in materials:
        image = find_color_image(material)
        if image and image.source == "FILE" and image.filepath:
            paths.add(str(Path(bpy.path.abspath(image.filepath)).resolve()))
    return paths


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("obj", type=Path)
    parser.add_argument("glb", type=Path)
    parser.add_argument("navigation", type=Path)
    parser.add_argument("--blend", type=Path)
    parser.add_argument("--spawn", nargs=3, type=float)
    parser.add_argument("--recipe", type=Path)
    parser.add_argument("--review", type=Path)
    parser.add_argument("--furniture", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.wm.obj_import(filepath=str(args.obj), forward_axis="Y", up_axis="Z")
    recipe = {}
    catalog = []
    retired_textures = set()
    if args.recipe:
        # Blender executes this file as a script and has its own Python search path.
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from blender_cleanup import cleanup
        from cleanup_recipe import load_recipe
        recipe = load_recipe(args.recipe)
        source_colors = scan_color_paths()
        catalog = cleanup(recipe, review=args.review)
        retired_textures = source_colors - scan_color_paths()
    navigation = dict(recipe.get("navigation", {}))
    dynamic = navigation.pop("dynamicObjects", False)
    furniture = json.loads(args.furniture.read_text()) if args.furniture else []
    shell, movable = navigation_meshes(catalog) if dynamic or furniture else (None, None)
    vertices, faces = scan_geometry(shell)
    walking = walk_grid(vertices, faces, args.spawn, movable=movable, furniture=furniture, **navigation)
    if retired_textures:
        walking["retiredSourceTextures"] = sorted(retired_textures)
    models = [obj for entries in movable.values() for obj in entries] if movable is not None else []
    total_vertices = len(vertices) + sum(len(obj.data.vertices) for obj in models)
    total_triangles = len(faces) + sum(len(obj.data.loop_triangles) for obj in models)
    print(f"MatterPak mesh: {total_vertices} vertices, {total_triangles} triangles", flush=True)
    if args.recipe:
        grid = walking["walk"]
        for stop in recipe.get("route", []):
            e, n = stop["at"]
            col = math.floor((e - grid["east"]) / grid["cell"])
            row = math.floor((n - grid["north"]) / grid["cell"])
            if (not (0 <= col < grid["columns"] and 0 <= row < grid["rows"])
                    or grid["floor_mm"][row * grid["columns"] + col] is None):
                raise ValueError(f"Cleanup route cannot reach {stop['name']} from the entry")
        if furniture:
            from blender_furniture_bake import install_furniture
            catalog.extend(install_furniture(furniture, grid))
        if catalog:
            walking["objects"] = catalog
    args.navigation.write_text(json.dumps(walking))
    # Blender's keep-originals mode excludes generated patch images. The packager restores source bytes.
    bpy.ops.export_scene.gltf(filepath=str(args.glb), export_format="GLB",
                              export_keep_originals=not (recipe.get("surfaces") or furniture),
                              export_image_format="AUTO", export_normals=bool(furniture),
                              export_cameras=False, export_lights=False, export_extras=bool(args.recipe))
    if args.blend:
        bpy.ops.file.pack_all()
        bpy.ops.wm.save_as_mainfile(filepath=str(args.blend))


if __name__ == "__main__":
    main()
