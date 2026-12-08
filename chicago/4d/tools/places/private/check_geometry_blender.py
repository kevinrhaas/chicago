"""Independently reopen original, shell and pieces. Compare world-space textured corners."""

import collections
import hashlib
import sys
from pathlib import Path
import bpy

root = Path(sys.argv[sys.argv.index("--") + 1])


def read(file):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    assert "FINISHED" in bpy.ops.import_scene.gltf(filepath=str(file))
    triangles = collections.Counter()
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        mesh = obj.data
        mesh.calc_loop_triangles()
        uvs = mesh.uv_layers.active
        assert uvs
        for tri in mesh.loop_triangles:
            mat = mesh.materials[tri.material_index]
            photos = tuple(
                sorted(
                    hashlib.sha256(n.image.packed_file.data).hexdigest()
                    for n in mat.node_tree.nodes
                    if n.type == "TEX_IMAGE" and n.image
                )
            )
            assert photos
            corners = []
            for loop in tri.loops:
                vertex = mesh.vertices[mesh.loops[loop].vertex_index]
                xyz = obj.matrix_world @ vertex.co
                corners.append(tuple(round(float(x), 5) for x in (*xyz, *uvs.data[loop].uv)))
            triangles[(tuple(sorted(corners)), photos)] += 1
    return triangles


def structural_faces(file):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(file))
    return {
        obj.name: len(obj.data.polygons)
        for obj in bpy.context.scene.objects
        if obj.type == "MESH"
        and obj.name in {"fixed-wall", "fused-shelf", "floor-west", "floor-east", "ceiling"}
    }


protected = structural_faces(root / "source.glb")
if "--fixture" in sys.argv:
    assert protected == structural_faces(root / "shell.glb")
    assert {"fixed-wall", "fused-shelf", "floor-west", "floor-east", "ceiling"} <= protected.keys()
original = read(root / "source.glb")
shell = read(root / "shell.glb")
result = shell.copy()
for piece in root.glob("piece-*.glb"):
    result.update(read(piece))
assert result == original and 0 < sum(shell.values()) < sum(original.values())
print(
    "Blender independently matched",
    sum(original.values()),
    "source triangles with model-space transforms, per-corner UVs and embedded texture hashes.",
)
