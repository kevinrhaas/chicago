"""Bake floor-pivoted library instances into the scan's east/north/up coordinate frame."""

import math

import bpy
from mathutils import Matrix, Vector


def floor_at(placement, footprint, shell):
    east, north, step, columns, rows = footprint
    e, n = placement["at"]
    if east <= e < east + step * columns and north <= n < north + step * rows:
        col = math.floor((e - east) / step)
        row = math.floor((n - north) / step)
        if 0 <= col < columns and 0 <= row < rows:
            mm = shell[row * columns + col]
            if mm is not None:
                return mm / 1000
    raise ValueError(f"{placement['id']} must be placed on walkable shell floor")


def footprint_cells(placement, grid, shell, clearance):
    """Match the viewer's rasterized, rotated rectangle plus walker clearance."""
    east, north, step, columns, rows = grid
    e, n = placement["at"]
    width, depth = (size / 2 for size in placement["piece"]["footprint"])
    rotation = math.radians(placement["rotation"])
    sine, cosine = math.sin(rotation), math.cos(rotation)
    east_radius = width * abs(cosine) + depth * abs(sine) + clearance
    north_radius = width * abs(sine) + depth * abs(cosine) + clearance
    left = math.floor(max(0, (e - east_radius - east) / step))
    right = math.ceil(min(columns, (e + east_radius - east) / step))
    bottom = math.floor(max(0, (n - north_radius - north) / step))
    top = math.ceil(min(rows, (n + north_radius - north) / step))
    for row in range(bottom, top):
        dn = north + (row + .5) * step - n
        for col in range(left, right):
            index = row * columns + col
            if shell[index] is None:
                continue
            de = east + (col + .5) * step - e
            x = max(0, abs(cosine * de + sine * dn) - width)
            y = max(0, abs(cosine * dn - sine * de) - depth)
            if x * x + y * y <= clearance * clearance:
                yield index


def load_model(piece):
    objects = set(bpy.context.scene.objects)
    materials = set(bpy.data.materials)
    images = set(bpy.data.images)
    bpy.ops.import_scene.gltf(filepath=piece["model"])
    bpy.context.view_layer.update()
    introduced = [obj for obj in bpy.context.scene.objects if obj not in objects]
    meshes = []
    for obj in introduced:
        if obj.type == "MESH" and obj.data.polygons:
            meshes.append((obj.data, obj.matrix_world.copy(), tuple(Vector(v) for v in obj.bound_box)))
    if not meshes:
        raise ValueError(f"{piece['id']} does not contain any furniture geometry")
    if piece.get("mediaUrl"):
        # Mirror the viewer's uniform scale and floor pivot in Blender's Z-up frame.
        turn = Matrix.Rotation(math.radians(piece["turn"]), 4, "Z")
        corners = [turn @ local @ vertex for _, local, bounds in meshes for vertex in bounds]
        low = Vector([min(v[i] for v in corners) for i in range(3)])
        high = Vector([max(v[i] for v in corners) for i in range(3)])
        foot = (low + high) / 2
        foot.z = low.z
        scale = piece["height"] / (high.z - low.z)
        fit = Matrix.Scale(scale, 4) @ Matrix.Translation(-foot) @ turn
        meshes = [(mesh, fit @ local, bounds) for mesh, local, bounds in meshes]
    for material in set(bpy.data.materials) - materials:
        # The packager makes the photographed scan unlit. Keep the GLB's own furniture materials.
        material["placesFurniture"] = True
    for image in set(bpy.data.images) - images:
        image.name = f"Furniture {piece['id']} {image.name}"
    for obj in introduced:
        bpy.data.objects.remove(obj, do_unlink=True)
    return meshes


def install_furniture(placements, walk):
    grid = tuple(walk[key] for key in ("east", "north", "cell", "columns", "rows"))
    prototypes = {}
    catalog = []
    for placement in placements:
        ident = placement["id"]
        piece = placement["piece"]
        e, n = placement["at"]
        height = floor_at(placement, grid, walk["shell_mm"])
        transform = Matrix.Translation((e, n, height)) @ Matrix.Rotation(math.radians(placement["rotation"]), 4, "Z")
        if piece["id"] not in prototypes:
            prototypes[piece["id"]] = load_model(piece)
        root = bpy.data.objects.new("place-object-" + ident, None)
        bpy.context.collection.objects.link(root)
        root.matrix_world = transform
        root["placeObject"] = ident
        corners = []
        for mesh, local, bounds in prototypes[piece["id"]]:
            model = bpy.data.objects.new(mesh.name, mesh)
            bpy.context.collection.objects.link(model)
            model.parent = root
            model.matrix_basis = local
            corners.extend(transform @ local @ vertex for vertex in bounds)
        entry = {key: piece[key] for key in ("name", "description", "category", "provenance")}
        entry.update({
            "id": ident, "catalogId": piece["id"], "catalogSha256": piece["sha256"],
            "bounds": {key: [round(op(point[axis] for point in corners), 4) for axis in range(3)]
                       for key, op in (("min", min), ("max", max))},
        })
        catalog.append(entry)
    bpy.context.view_layer.update()
    return catalog
