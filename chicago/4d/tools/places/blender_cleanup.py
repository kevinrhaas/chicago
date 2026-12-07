"""Apply approved Places mesh selections while preserving the capture's UVs."""

import json
import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

ROUND_SEGMENTS = 48


def selection(centers, material_indices, materials, boxes):
    mask = np.zeros(len(centers), dtype=bool)
    for box in boxes:
        low, high = np.asarray(box["min"]), np.asarray(box["max"])
        if box.get("yaw"):
            middle = (low + high) / 2
            local = centers - middle
            angle = math.radians(box["yaw"])
            cos, sin = math.cos(angle), math.sin(angle)
            local[:, :2] = local[:, :2] @ np.array([[cos, -sin], [sin, cos]])
            coords = local + middle
        else:
            coords = centers
        inside = ((low <= coords) & (coords < high)).all(axis=1)
        if "materials" in box:
            slots = [i for i, material in enumerate(materials) if material and material.name in box["materials"]]
            inside &= np.isin(material_indices, slots)
        mask |= inside
    return mask


def source_pieces(recipe, objects, *, report=None):
    """Select on the untouched scan. Fail on collisions before removing any geometry."""
    results = {edit["id"]: [] for edit in recipe["objects"]}
    original_materials = set()
    mesh_materials = set()
    for obj in objects:
        mesh = obj.data
        centers = np.empty(len(mesh.polygons) * 3, dtype=np.float32)
        mesh.polygons.foreach_get("center", centers)
        matrix = np.asarray(obj.matrix_world)
        centers = centers.reshape((-1, 3)) @ matrix[:3, :3].T + matrix[:3, 3]
        slots = np.empty(len(mesh.polygons), dtype=np.int32)
        mesh.polygons.foreach_get("material_index", slots)
        owners = np.full(len(mesh.polygons), -1, dtype=np.int32)
        if report is not None:
            original_materials.update(material.name for material in mesh.materials if material)
            surviving = np.ones(len(mesh.polygons), dtype=bool)
        for ordinal, edit in enumerate(recipe["objects"]):
            chosen = selection(centers, slots, mesh.materials, edit["regions"])
            if edit.get("exclude"):
                chosen &= ~selection(centers, slots, mesh.materials, edit["exclude"])
            if chosen.any():
                overlap = owners[chosen & (owners >= 0)]
                if overlap.size:
                    indices, counts = np.unique(overlap, return_counts=True)
                    for first, count in zip(indices, counts):
                        other = recipe["objects"][first]["id"]
                        if report is None:
                            raise ValueError(f"Cleanup selections {other} and {edit['id']} overlap by {count} faces")
                        key = (other, edit["id"])
                        report["overlaps"][key] = report["overlaps"].get(key, 0) + int(count)
                owners[chosen & (owners < 0)] = ordinal
                retain = selection(centers, slots, mesh.materials, edit.get("retain", []))
                results[edit["id"]].append((obj, np.flatnonzero(chosen).tolist(), np.flatnonzero(chosen & retain).tolist()))
                if report is not None and edit["action"] in ("remove", "replace"):
                    surviving &= ~(chosen & ~retain)
        if report is not None:
            mesh_materials.update(mesh.materials[index].name for index in np.unique(slots[surviving])
                                  if len(mesh.materials) > index and mesh.materials[index])
    for edit in recipe["objects"]:
        ident = edit["id"]
        count = sum(len(indices) for _, indices, _ in results[ident])
        lo, hi = edit.get("faceCount", (1, math.inf))
        if report is not None:
            report["objects"][ident] = {
                "faces": count, "retained": sum(len(retained) for _, _, retained in results[ident]),
                "matches": lo <= count <= hi,
            }
        elif not lo <= count <= hi:
            raise ValueError(f"Cleanup selection {ident} has {count} faces, expected {lo}–{hi}")
        else:
            print(f"Place cleanup {ident}: {count} source faces", flush=True)
    if report is not None:
        required = set()
        archetypes = recipe.get("archetypes", {})
        for edit in recipe["objects"]:
            if edit["action"] == "replace":
                parts = model_parts(edit, archetypes)
                mesh_materials.update(part["texture"]["material"] for part in parts)
            for key in ("regions", "exclude", "retain"):
                required.update(name for box in edit.get(key, []) for name in box.get("materials", []))
        required.update(crop["material"] for patch in recipe.get("surfaces", []) for crop in patch["textures"])
        report["materials"] = {
            "source": len(original_materials),
            "missing": sorted((mesh_materials | required) - original_materials),
            "withoutMesh": sorted(original_materials - mesh_materials),
        }
    return results


def lathe(profile):
    vertices, faces, rings = [], [], []
    for radius, height in profile:
        first = len(vertices)
        if radius == 0:
            vertices.append(Vector((0, 0, height)))
        else:
            for j in range(ROUND_SEGMENTS):
                angle = j * math.tau / ROUND_SEGMENTS
                vertices.append(Vector((radius * math.cos(angle), radius * math.sin(angle), height)))
        rings.append(list(range(first, len(vertices))))
    if len(rings[0]) > 1:
        faces.append(tuple(reversed(rings[0])))
    for bottom, top in zip(rings, rings[1:]):
        for j in range(ROUND_SEGMENTS):
            k = (j + 1) % ROUND_SEGMENTS
            if len(bottom) == 1:
                faces.append((bottom[0], top[k], top[j]))
            elif len(top) == 1:
                faces.append((bottom[j], bottom[k], top[0]))
            else:
                faces.append((bottom[j], bottom[k], top[k], top[j]))
    if len(rings[-1]) > 1:
        faces.append(tuple(rings[-1]))
    return vertices, faces


def primitive(part):
    size = part["size"]
    if part["shape"] == "lathe":
        vertices, faces = lathe(part["profile"])
        return [Vector([value * length for value, length in zip(v, size)]) for v in vertices], faces
    bm = bmesh.new()
    try:
        if part["shape"] == "box":
            bmesh.ops.create_cube(bm, size=1)
        else:
            bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=part.get("segments", ROUND_SEGMENTS),
                                  radius1=0.5, radius2=0.5, depth=1)
        for v in bm.verts:
            v.co = Vector([value * length for value, length in zip(v.co, size)])
        if part.get("bevel"):
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=part["bevel"], segments=3, affect="EDGES")
        bm.verts.index_update()
        return [v.co.copy() for v in bm.verts], [tuple(v.index for v in face.verts) for face in bm.faces]
    finally:
        bm.free()


def part_uv(vertices, size, crop):
    from cleanup_recipe import crop_corners, crop_uv

    plane = crop["plane"]
    corners = crop_corners(crop)
    if plane == "around" and max(v.z for v in vertices) - min(v.z for v in vertices) > 1e-6:
        angles = [(math.atan2(v.y / size[1], v.x / size[0]) / math.tau) % 1 if v.x or v.y else None
                  for v in vertices]
        ring = [angle for angle in angles if angle is not None]
        if max(ring) - min(ring) > 0.5:
            angles = [angle + 1 if angle is not None and angle < 0.5 else angle for angle in angles]
            ring = [angle for angle in angles if angle is not None]
        tip = sum(ring) / len(ring)
        coords = [(angle if angle is not None else tip, v.z / size[2] + 0.5)
                  for angle, v in zip(angles, vertices)]
    else:
        axes = ["xyz".index(axis) for axis in ("xy" if plane == "around" else plane)]
        coords = [tuple(v[axis] / size[axis] + 0.5 for axis in axes) for v in vertices]
    return [crop_uv(min(1, max(0, u)), min(1, max(0, v)), corners) for u, v in coords]


def placement_matrix(placement):
    return (Matrix.Translation(Vector(placement["at"]))
            @ Matrix.Rotation(math.radians(placement.get("yaw", 0)), 4, "Z")
            @ Matrix.Diagonal((*placement.get("scale", [1, 1, 1]), 1)))


class Surface:
    """Collected world-space faces with one source UV per corner."""

    def __init__(self):
        self.vertices = []
        self.faces = []
        self.slots = []
        self.materials = []
        self.uvs = []

    def face(self, indices, material, uv):
        if material not in self.materials:
            self.materials.append(material)
        self.faces.append(indices)
        self.slots.append(self.materials.index(material))
        self.uvs.extend(uv)

    def copy(self, obj, selected):
        mesh = obj.data
        source_uv = mesh.uv_layers.active.data
        verts = {}
        for index in selected:
            face = mesh.polygons[index]
            for source_index in face.vertices:
                if source_index not in verts:
                    verts[source_index] = len(self.vertices)
                    self.vertices.append(obj.matrix_world @ mesh.vertices[source_index].co)
            self.face([verts[i] for i in face.vertices], mesh.materials[face.material_index],
                      [tuple(source_uv[i].uv) for i in face.loop_indices])

    def shape(self, part, materials):
        texture = part["texture"]
        material = materials.get(texture["material"])
        if material is None:
            raise ValueError(f"Replacement texture {texture['material']!r} is missing from the scan")
        vertices, faces = primitive(part)
        transform = (Matrix.Translation(Vector(part["center"]))
                     @ Matrix.Rotation(math.radians(part.get("yaw", 0)), 4, "Z")
                     @ Matrix.Rotation(math.radians(part.get("pitch", 0)), 4, "Y"))
        first = len(self.vertices)
        self.vertices.extend(transform @ v for v in vertices)
        for face in faces:
            uv = part_uv([vertices[i] for i in face], part["size"], texture)
            self.face([first + i for i in face], material, uv)

    def append(self, other, transform):
        start = len(self.vertices)
        self.vertices.extend(transform @ v for v in other.vertices)
        corner = 0
        for face, slot in zip(other.faces, other.slots):
            count = len(face)
            self.face([start + i for i in face], other.materials[slot], other.uvs[corner:corner + count])
            corner += count

    def smooth(self, passes, limit):
        neighbors = [set() for _ in self.vertices]
        for face in self.faces:
            for first, second in zip(face, face[1:] + face[:1]):
                neighbors[first].add(second)
                neighbors[second].add(first)
        neighbors = [sorted(indices) for indices in neighbors]
        base = self.vertices
        vertices = base
        for _ in range(passes):
            for weight in (0.55, -0.52):
                updated = []
                for j, (point, adjacent) in enumerate(zip(vertices, neighbors)):
                    if not adjacent or base[j].z < 0.035:
                        updated.append(point)
                        continue
                    mean = sum((vertices[i] for i in adjacent), Vector()) / len(adjacent)
                    change = point + (mean - point) * weight - base[j]
                    if change.length > limit:
                        change.length = limit
                    updated.append(base[j] + change)
                vertices = updated
        self.vertices = vertices

    def mesh(self, name):
        origin = sum(self.vertices, Vector()) / len(self.vertices)
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([v - origin for v in self.vertices], [], self.faces)
        for material in self.materials:
            mesh.materials.append(material)
        mesh.polygons.foreach_set("material_index", self.slots)
        uv = mesh.uv_layers.new(name="Capture UV")
        uv.data.foreach_set("uv", [value for pair in self.uvs for value in pair])
        mesh.update()
        return mesh, origin


def install(ident, mesh_and_origin, transform, *, tagged):
    mesh, origin = mesh_and_origin
    prefix = "place-object-" if tagged else "place-surface-"
    obj = bpy.data.objects.new(prefix + ident, mesh)
    bpy.context.collection.objects.link(obj)
    obj.matrix_world = transform @ Matrix.Translation(origin)
    if tagged:
        obj["placeObject"] = ident
    return obj


def object_bounds(obj):
    vertices = [obj.matrix_world @ vertex.co for vertex in obj.data.vertices]
    return {key: [round(op(p[i] for p in vertices), 4) for i in range(3)]
            for key, op in (("min", min), ("max", max))}


def model_parts(edit, archetypes):
    if archetype := edit.get("archetype"):
        overrides = edit["placement"].get("textures", {})
        return [{**part, "texture": overrides.get(part.get("textureSlot"), part["texture"])}
                for part in archetypes[archetype]["parts"]]
    return edit["parts"]


def replacement(edit, archetypes, materials, models, pieces, offset):
    ident = edit["id"]
    tagged = "catalog" in edit
    if archetype := edit.get("archetype"):
        placement = edit["placement"]
        overrides = placement.get("textures", {})
        key = (archetype, json.dumps(overrides, sort_keys=True))
        if key not in models:
            shared = Surface()
            for part in model_parts(edit, archetypes):
                shared.shape(part, materials)
            models[key] = (shared, shared.mesh(archetype))
        model, mesh = models[key]
        pose = placement_matrix(placement)
        if not any(retained for _, _, retained in pieces):
            return install(ident, mesh, offset @ pose, tagged=tagged)
    surface = Surface()
    for obj, _, retained in pieces:
        surface.copy(obj, retained)
    if archetype:
        surface.append(model, pose)
    else:
        for part in edit["parts"]:
            surface.shape(part, materials)
    return install(ident, surface.mesh(ident), offset, tagged=tagged)


def discard_faces(mesh, indices):
    if not indices:
        return
    bm = bmesh.new()
    try:
        bm.from_mesh(mesh)
        bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[i] for i in indices], context="FACES")
        bm.to_mesh(mesh)
        mesh.update()
    finally:
        bm.free()


def export_review(recipe, originals, pieces, path):
    """Export the raw shell and editable items before applying the authored cleanup."""
    from cleanup_recipe import review_object_ids

    editable = review_object_ids(recipe)
    discarded = {obj: [] for obj in originals}
    for ident in [*editable, *(edit["id"] for edit in recipe["objects"] if edit["action"] == "remove")]:
        for obj, indices, _ in pieces[ident]:
            discarded[obj].extend(indices)

    view = bpy.context.view_layer
    active = view.objects.active
    selected = list(bpy.context.selected_objects)
    names, meshes, shell = [], [], []
    try:
        for obj in selected:
            obj.select_set(False)
        for original, indices in discarded.items():
            if len(indices) == len(original.data.polygons):
                continue
            mesh = original.data.copy()
            meshes.append(mesh)
            discard_faces(mesh, indices)
            obj = bpy.data.objects.new("place-scan-shell", mesh)
            bpy.context.collection.objects.link(obj)
            names.append(obj.name)
            obj.matrix_world = original.matrix_world
            obj.select_set(True)
            shell.append(obj)
        if not shell:
            raise ValueError("The original review has no remaining scan shell")
        view.objects.active = shell[0]
        if len(shell) > 1:
            bpy.ops.object.join()
        shell[0]["placeScanShell"] = True
        for ident in editable:
            part = Surface()
            for obj, indices, _ in pieces[ident]:
                part.copy(obj, indices)
            model = part.mesh(ident)
            meshes.append(model[0])
            obj = install(ident, model, Matrix.Identity(4), tagged=True)
            names.append(obj.name)
            obj.select_set(True)
        view.update()
        bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True,
                                  export_keep_originals=True, export_image_format="AUTO", export_normals=False,
                                  export_cameras=False, export_lights=False, export_extras=True)
    finally:
        for name in names:
            if obj := bpy.data.objects.get(name):
                bpy.data.objects.remove(obj, do_unlink=True)
        for mesh in meshes:
            if not mesh.users:
                bpy.data.meshes.remove(mesh)
        view.objects.active = active
        for obj in selected:
            obj.select_set(True)


def cleanup(recipe, *, review=None):
    objects = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    materials = {material.name: material for obj in objects for material in obj.data.materials if material}
    pieces = source_pieces(recipe, objects)
    if review:
        export_review(recipe, objects, pieces, review)
    discard = {obj: [] for obj in objects}
    catalog = []
    models = {}
    for edit in recipe["objects"]:
        ident, action = edit["id"], edit["action"]
        for obj, indices, _ in pieces[ident]:
            discard[obj].extend(indices)
        if action == "remove":
            continue
        offset = Matrix.Translation(Vector(edit.get("offset", [0, 0, 0])))
        if action == "replace":
            model = replacement(edit, recipe.get("archetypes", {}), materials, models, pieces[ident], offset)
        else:
            surface = Surface()
            for obj, indices, _ in pieces[ident]:
                surface.copy(obj, indices)
            if action == "repair":
                surface.smooth(**edit["smooth"])
            model = install(ident, surface.mesh(ident), offset, tagged="catalog" in edit)
        if yaw := edit.get("yaw"):
            # Turn in world east/north after placement and movement, leaving the node pivot fixed.
            pivot = model.matrix_world.translation.copy()
            turned = Matrix.Rotation(math.radians(yaw), 4, "Z") @ model.matrix_world
            turned.translation = pivot
            model.matrix_world = turned
        if "catalog" in edit:
            entry = {"id": ident, **edit["catalog"], "bounds": object_bounds(model)}
            if "archetype" in edit:
                entry["archetype"] = edit["archetype"]
            catalog.append(entry)
    for obj, indices in discard.items():
        discard_faces(obj.data, indices)
    if patches := recipe.get("surfaces"):
        from blender_infill import install_surfaces
        install_surfaces(patches, materials)
    bpy.context.view_layer.update()
    return catalog


if __name__ == "__main__":
    import argparse
    from pathlib import Path
    import sys

    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from cleanup_recipe import load_recipe

    parser = argparse.ArgumentParser(description="Measure reviewed selections on an unpacked MatterPak OBJ")
    parser.add_argument("obj", type=Path)
    parser.add_argument("recipe", type=Path)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.wm.obj_import(filepath=str(args.obj), forward_axis="Y", up_axis="Z")
    report = {"objects": {}, "overlaps": {}}
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    source_pieces(load_recipe(args.recipe), meshes, report=report)
    report["overlaps"] = [{"ids": list(ids), "faces": faces} for ids, faces in report["overlaps"].items()]
    print(json.dumps(report, indent=2))
