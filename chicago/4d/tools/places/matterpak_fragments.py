"""Measure conservative, review-only candidates in the original MatterPak mesh."""

import hashlib
import json

import numpy as np

MAX_FACES = 256
MAX_SPAN = 0.65
NEIGHBOR_GAP = 0.10
FLOOR_GAP = 0.18
CEILING_GAP = 0.55
REGION_MARGIN = 0.002


def component_roots(vertices, faces):
    # Coincident vertices can have different source indices along a scan or UV seam.
    coincident = {}
    parent = [coincident.setdefault(point, index) for index, point in enumerate(vertices)]

    def root(index):
        while index != parent[index]:
            parent[index] = parent[parent[index]]
            index = parent[index]
        return index

    for indices, _, _, _ in faces:
        first = root(indices[0])
        for index in indices[1:]:
            other = root(index)
            if first != other:
                parent[max(first, other)] = min(first, other)
                first = min(first, other)
    return np.fromiter((root(face[0][0]) for face in faces), dtype=np.intp, count=len(faces))


def bounds_by_face(vertices, faces):
    points = np.asarray(vertices)
    if not np.isfinite(points).all():
        raise ValueError("The MatterPak OBJ contains non-finite coordinates")
    sizes = np.fromiter((len(face[0]) for face in faces), dtype=np.intp, count=len(faces))
    offsets = sizes.cumsum() - sizes
    corners = points[np.fromiter((index for face in faces for index in face[0]), dtype=np.intp)]
    return np.minimum.reduceat(corners, offsets, axis=0), np.maximum.reduceat(corners, offsets, axis=0)


def room_clearance(low, high, anchor_low, anchor_high):
    # Require broad geometry under and over the fragment. Proximity is measured conservatively
    # on the projected bounds, keeping details near treads, beams, walls and hanging fixtures.
    under_over = ((anchor_low[:, :2] <= high[:2]) & (anchor_high[:, :2] >= low[:2])).all(axis=1)
    floors = anchor_high[under_over & (anchor_high[:, 2] <= low[2]), 2]
    ceilings = anchor_low[under_over & (anchor_low[:, 2] >= high[2]), 2]
    if len(floors) and len(ceilings):
        return float(low[2] - floors.max()), float(ceilings.min() - high[2])
    return 0, 0


def fragment_review(vertices, faces, *, blender_polygons=False, protected=None):
    """Find small disconnected components deep inside the measured room envelope."""
    if not faces:
        raise ValueError("No source faces remain for fragment review")
    low, high = bounds_by_face(vertices, faces)
    roots = component_roots(vertices, faces)
    order = roots.argsort(kind="stable")
    changes = np.flatnonzero(np.diff(roots[order])) + 1
    components = np.split(order, changes)
    structural = np.zeros(len(faces), dtype=bool)
    small = []
    for indices in components:
        lower, upper = low[indices].min(axis=0), high[indices].max(axis=0)
        if (upper - lower).max() > MAX_SPAN:
            structural[indices] = True
        elif len(indices) <= MAX_FACES and (protected is None or not protected[indices].any()):
            small.append((indices, lower, upper))

    spans = high - low
    horizontal = structural & (spans[:, 2] <= 0.08) & ((spans[:, 0] * spans[:, 1]) > 1e-8)
    anchor_low, anchor_high = low[horizontal], high[horizontal]
    candidates = []
    for indices, lower, upper in small:
        floor, ceiling = room_clearance(lower, upper, anchor_low, anchor_high)
        if floor < FLOOR_GAP or ceiling < CEILING_GAP:
            continue
        near = ((low <= upper + NEIGHBOR_GAP) & (high >= lower - NEIGHBOR_GAP)).all(axis=1)
        if np.any(near & (roots != roots[indices[0]])):
            continue
        sources = [faces[index] for index in indices]
        materials = sorted({material for _, _, _, material in sources if material})
        region = {"min": (lower - REGION_MARGIN).round(6).tolist(),
                  "max": (upper + REGION_MARGIN).round(6).tolist()}
        if all(material for _, _, _, material in sources):
            region["materials"] = materials
        item = {
            "bounds": {"min": lower.round(6).tolist(), "max": upper.round(6).tolist()},
            "faceCount": len(sources),
            "triangles": sum(len(indices) - 2 for indices, _, _, _ in sources),
            "materials": materials,
            "floorClearanceM": round(floor, 4),
            "ceilingClearanceM": round(ceiling, 4),
            "suggestedRegion": region,
        }
        if blender_polygons:
            polygons = {}
            for _, index, name, _ in sources:
                polygons.setdefault(name, []).append(index)
            identity = hashlib.sha256(json.dumps(polygons, sort_keys=True).encode()).hexdigest()[:12]
            item.update(id=f"fragment-{identity}", sourcePolygons=polygons)
        else:
            lines = [line for _, line, _, _ in sources]
            item.update(id=f"fragment-{lines[0]}", objLines=lines,
                        groups=sorted({group for _, _, group, _ in sources}))
        candidates.append(item)
    return {
        "status": "unreviewed",
        "note": "Confirm each candidate visually and check face counts in Blender before authoring a removal.",
        "coordinates": "OBJ local metres (east, north, up)",
        "components": len(components),
        "candidates": sorted(candidates, key=lambda candidate: (-candidate["faceCount"], candidate["id"])),
    }


def review_remaining_shell(obj_path, recipe):
    """Use Blender's exact cleanup ownership while leaving all imported meshes intact."""
    import bpy

    from blender_cleanup import source_pieces

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.wm.obj_import(filepath=str(obj_path), forward_axis="Y", up_axis="Z")
    meshes = sorted((obj for obj in bpy.context.scene.objects if obj.type == "MESH"), key=lambda obj: obj.name)
    pieces = source_pieces(recipe, meshes)
    hidden = {obj: set() for obj in meshes}
    protected = {obj: set() for obj in meshes}
    for edit in recipe["objects"]:
        for obj, indices, retained in pieces[edit["id"]]:
            if edit["action"] == "remove" or "catalog" in edit:
                hidden[obj].update(indices)
            elif edit["action"] == "replace":
                hidden[obj].update(set(indices).difference(retained))
                protected[obj].update(retained)
            else:
                protected[obj].update(indices)

    vertices, faces, protected_faces = [], [], []
    for obj in meshes:
        mesh = obj.data
        offset = len(vertices)
        transform = obj.matrix_world
        vertices.extend(tuple(transform @ vertex.co) for vertex in mesh.vertices)
        materials = mesh.materials
        for face in mesh.polygons:
            if face.index in hidden[obj]:
                continue
            material = materials[face.material_index] if face.material_index < len(materials) else None
            faces.append((tuple(offset + index for index in face.vertices),
                          face.index, obj.name, material.name if material else None))
            protected_faces.append(face.index in protected[obj])
    report = fragment_review(vertices, faces, blender_polygons=True, protected=np.asarray(protected_faces))
    report.update(sourceFaces=sum(len(obj.data.polygons) for obj in meshes), remainingFaces=len(faces),
                  protectedFaces=sum(protected_faces))
    if candidates := report["candidates"]:
        proposed = {"objects": [{"id": item["id"], "action": "keep", "regions": [item["suggestedRegion"]]}
                                for item in candidates]}
        selections = source_pieces(proposed, meshes, report={"objects": {}, "overlaps": {}})
        for item in candidates:
            actual = {obj.name: indices for obj, indices, _ in selections[item["id"]]}
            item["regionMatchesSourcePolygons"] = actual == item["sourcePolygons"]
            if not item["regionMatchesSourcePolygons"]:
                # A bounding box may also catch source faces already owned by an earlier edit.
                del item["suggestedRegion"]
    return report


if __name__ == "__main__":
    import sys
    from pathlib import Path

    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from cleanup_recipe import load_recipe

    obj, recipe_path, output = map(Path, sys.argv[sys.argv.index("--") + 1:])
    report = review_remaining_shell(obj, load_recipe(recipe_path))
    output.write_text(json.dumps(report, ensure_ascii=False))
