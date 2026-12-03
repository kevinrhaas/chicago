"""Apply approved Places mesh selections while preserving the capture's UVs."""

import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector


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


def source_pieces(recipe, objects):
    """Select on the untouched scan. Fail on collisions before removing any geometry."""
    results = {edit["id"]: [] for edit in recipe["objects"]}
    for obj in objects:
        mesh = obj.data
        centers = np.empty(len(mesh.polygons) * 3, dtype=np.float32)
        mesh.polygons.foreach_get("center", centers)
        matrix = np.asarray(obj.matrix_world)
        centers = centers.reshape((-1, 3)) @ matrix[:3, :3].T + matrix[:3, 3]
        slots = np.empty(len(mesh.polygons), dtype=np.int32)
        mesh.polygons.foreach_get("material_index", slots)
        used = np.zeros(len(mesh.polygons), dtype=bool)
        for edit in recipe["objects"]:
            chosen = selection(centers, slots, mesh.materials, edit["regions"])
            if edit.get("exclude"):
                chosen &= ~selection(centers, slots, mesh.materials, edit["exclude"])
            if (used & chosen).any():
                raise ValueError(f"Cleanup selections overlap at {edit['id']}")
            used |= chosen
            if chosen.any():
                retain = selection(centers, slots, mesh.materials, edit.get("retain", []))
                results[edit["id"]].append((obj, np.flatnonzero(chosen).tolist(), np.flatnonzero(chosen & retain).tolist()))
    for edit in recipe["objects"]:
        ident = edit["id"]
        count = sum(len(indices) for _, indices, _ in results[ident])
        lo, hi = edit.get("faceCount", (1, math.inf))
        if not lo <= count <= hi:
            raise ValueError(f"Cleanup selection {ident} has {count} faces, expected {lo}–{hi}")
        print(f"Place cleanup {ident}: {count} source faces", flush=True)
    return results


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
        axes = ["xyz".index(axis) for axis in texture["plane"]]
        size = part["size"]
        yaw = math.radians(part.get("yaw", 0))
        cos, sin = math.cos(yaw), math.sin(yaw)
        pitch = math.radians(part.get("pitch", 0))
        lean, slope = math.cos(pitch), math.sin(pitch)
        offset = Vector(part["center"])
        low, high = texture["min"], texture["max"]
        bm = bmesh.new()
        try:
            if part["shape"] == "box":
                bmesh.ops.create_cube(bm, size=1)
            else:
                bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=48,
                                      radius1=0.5, radius2=0.5, depth=1)
            for v in bm.verts:
                v.co = Vector([value * length for value, length in zip(v.co, size)])
            if part.get("bevel"):
                bmesh.ops.bevel(bm, geom=list(bm.edges), offset=part["bevel"], segments=3, affect="EDGES")
            bm.verts.index_update()
            first = len(self.vertices)
            for v in bm.verts:
                x, y, z = v.co
                x, z = lean * x + slope * z, lean * z - slope * x
                self.vertices.append(offset + Vector((cos * x - sin * y, sin * x + cos * y, z)))
            for face in bm.faces:
                uv = [tuple(low[i] + (v.co[axis] / size[axis] + 0.5) * (high[i] - low[i])
                            for i, axis in enumerate(axes)) for v in face.verts]
                self.face([first + v.index for v in face.verts], material, uv)
        finally:
            bm.free()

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

    def install(self, ident, offset):
        origin = sum(self.vertices, Vector()) / len(self.vertices)
        mesh = bpy.data.meshes.new(ident)
        mesh.from_pydata([v - origin for v in self.vertices], [], self.faces)
        for material in self.materials:
            mesh.materials.append(material)
        mesh.polygons.foreach_set("material_index", self.slots)
        uv = mesh.uv_layers.new(name="Capture UV")
        uv.data.foreach_set("uv", [value for pair in self.uvs for value in pair])
        mesh.update()
        obj = bpy.data.objects.new(f"place-object-{ident}", mesh)
        bpy.context.collection.objects.link(obj)
        obj.location = origin + offset
        obj["placeObject"] = ident
        return {key: [round(op(p[i] for p in self.vertices) + offset[i], 4) for i in range(3)]
                for key, op in (("min", min), ("max", max))}


def cleanup(recipe):
    objects = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    materials = {material.name: material for obj in objects for material in obj.data.materials if material}
    pieces = source_pieces(recipe, objects)
    discard = {obj: [] for obj in objects}
    catalog = []
    for edit in recipe["objects"]:
        ident, action = edit["id"], edit["action"]
        for obj, indices, _ in pieces[ident]:
            discard[obj].extend(indices)
        if action == "remove":
            continue
        surface = Surface()
        if action == "replace":
            for obj, _, retained in pieces[ident]:
                surface.copy(obj, retained)
            for part in edit["parts"]:
                surface.shape(part, materials)
        else:
            for obj, indices, _ in pieces[ident]:
                surface.copy(obj, indices)
            if action == "repair":
                surface.smooth(**edit["smooth"])
        bounds = surface.install(ident, Vector(edit.get("offset", [0, 0, 0])))
        if "catalog" in edit:
            catalog.append({"id": ident, **edit["catalog"], "bounds": bounds})
    for obj, indices in discard.items():
        if not indices:
            continue
        mesh = obj.data
        bm = bmesh.new()
        try:
            bm.from_mesh(mesh)
            bm.faces.ensure_lookup_table()
            bmesh.ops.delete(bm, geom=[bm.faces[i] for i in indices], context="FACES")
            bm.to_mesh(mesh)
            mesh.update()
        finally:
            bm.free()
    bpy.context.view_layer.update()
    return catalog
