"""Bake atlas-textured furniture geometry into standard, floor-centered glTF."""

import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import blender_cleanup  # noqa: E402


def build(piece, target):
    name = piece["id"]
    material = bpy.data.materials.new(name + " captured finish")
    material.use_nodes = True
    nodes = material.node_tree.nodes
    atlas = nodes.new("ShaderNodeTexImage")
    atlas.image = bpy.data.images.load(str(target / (name + ".jpg")))
    shader = nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = 0.7
    material.node_tree.links.new(atlas.outputs["Color"], shader.inputs["Base Color"])

    surface = blender_cleanup.Surface()
    for part in piece["parts"]:
        surface.shape(part, {name: material})
    yaw = Matrix.Rotation(math.radians(piece["yaw"]), 3, "Z")
    scale = Matrix.Diagonal(Vector(piece["scale"]))
    points = [yaw @ scale @ vertex for vertex in surface.vertices]
    low = Vector(tuple(min(p[axis] for p in points) for axis in range(3)))
    high = Vector(tuple(max(p[axis] for p in points) for axis in range(3)))
    span = high - low
    pivot = Vector(((low.x + high.x) / 2, (low.y + high.y) / 2, low.z))
    if "size" in piece:
        size = Vector(piece["size"])
        resize = Matrix.Diagonal(Vector(tuple(size[i] / span[i] for i in range(3))))
        surface.vertices = [resize @ (p - pivot) for p in points]
        span = size
    else:
        surface.vertices = [p - pivot for p in points]

    mesh, origin = surface.mesh(name)
    mesh.transform(Matrix.Translation(origin))
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    model = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(model)
    model.select_set(True)
    bpy.context.view_layer.objects.active = model
    bpy.ops.export_scene.gltf(filepath=str(target / (name + ".glb")), export_format="GLB",
                              use_selection=True, export_yup=True, export_normals=True,
                              export_keep_originals=True, export_cameras=False, export_lights=False)
    bpy.data.objects.remove(model, do_unlink=True)
    return [round(float(metres), 4) for metres in span]


def main():
    target = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # Small stand-alone pieces need fewer radial faces than a scanned room.
    blender_cleanup.ROUND_SEGMENTS = 32
    entries = json.loads((target / "parts.json").read_text())
    sizes = {piece["id"]: build(piece, target) for piece in entries}
    (target / "sizes.json").write_text(json.dumps(sizes), encoding="utf-8")


if __name__ == "__main__":
    main()
