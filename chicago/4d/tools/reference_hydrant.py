"""T-4764. Offline 1904 fitting study. No web assets are written.

Run from chicago/4d with Node on PATH:
blender -b --factory-startup --python-exit-code 1 -P tools/reference_hydrant.py -- /tmp/hydrant.png
Use the same camera, lights, seed and Blender version on both revisions.
"""
import json
import subprocess
import sys
from pathlib import Path

import bpy
from mathutils import Vector

root = Path(__file__).resolve().parent.parent
output = Path(sys.argv[sys.argv.index("--") + 1]).resolve()
if output.exists() or output.suffix.lower() != ".png":
    raise ValueError("Choose a new PNG path")

# Read the generated positions and split normals directly, with no remeshing.
script = """
import { register } from 'node:module';
import { readFileSync } from 'node:fs';
register('./tools/horse_support_vendor_loader.mjs', import.meta.url);
const { hydrantGeometry } = await import('./renderers/web/js/street-furniture.js');
const { kinds } = JSON.parse(readFileSync('data/street_furniture/1904.json'));
const { position, normal } = hydrantGeometry(kinds.fire_hydrant.model_m).near.attributes;
console.log(JSON.stringify([Array.from(position.array), Array.from(normal.array)]));
"""
positions, normals = json.loads(subprocess.check_output(
    ["node", "--input-type=module", "-e", script], cwd=root, text=True))


def z_up(values):
    return [(x, -z, y) for x, y, z in zip(*[iter(values)] * 3)]


def aim(obj, location):
    obj.location = location
    obj.rotation_euler = (Vector((.025, 0, .545)) - obj.location).to_track_quat('-Z', 'Y').to_euler()


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 64
scene.cycles.seed = 4764
scene.cycles.use_denoising = False
scene.render.resolution_x, scene.render.resolution_y = 1080, 810
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.world = bpy.data.worlds.new("Neutral studio")
scene.world.color = (.17, .19, .22)
mesh = bpy.data.meshes.new("Prairie Avenue hydrant")
v = z_up(positions)
mesh.from_pydata(v, [], [(i, i+1, i+2) for i in range(0, len(v), 3)])
mesh.update()
for face in mesh.polygons:
    face.use_smooth = True
mesh.normals_split_custom_set_from_vertices(z_up(normals))
scene.collection.objects.link(bpy.data.objects.new("Hydrant", mesh))
iron = bpy.data.materials.new("Painted iron")
iron.use_nodes = True
shader = iron.node_tree.nodes.get("Principled BSDF")
shader.inputs["Base Color"].default_value = [((n / 255 + .055) / 1.055) ** 2.4 for n in (111, 110, 102)] + [1.]
shader.inputs["Roughness"].default_value = .6
shader.inputs["Metallic"].default_value = .25
mesh.materials.append(iron)
bpy.ops.object.camera_add()
camera = scene.camera = bpy.context.object
camera.data.sensor_fit = 'VERTICAL'
camera.data.angle = 0.401425728  # 23 degrees vertical
aim(camera, (.825, -.94, .91))
for pos, watts, size, color in [
        ((-2, -2.5, 3.55), 560, 2, (1, .85, .68)),
        ((1.8, 2.5, 1.55), 480, 1.4, (.66, .79, 1)),
        ((1, -2, .65), 95, 2, (1, .96, .88))]:
    bpy.ops.object.light_add(type='AREA')
    lamp = bpy.context.object
    aim(lamp, pos)
    lamp.data.energy, lamp.data.size, lamp.data.color = watts, size, color
scene.render.filepath = str(output)
bpy.ops.render.render(write_still=True)
