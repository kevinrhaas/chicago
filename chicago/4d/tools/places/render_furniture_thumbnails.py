"""Render public gallery thumbnails from the same verified meshes used for placement.

blender -b -P tools/places/render_furniture_thumbnails.py
blender -b -P tools/places/render_furniture_thumbnails.py -- --period
"""
import hashlib
import json
import math
import subprocess
import sys
from pathlib import Path

import bpy
from mathutils import Vector

library = Path(__file__).resolve().parents[2] / "places" / "furniture"
period = "--period" in sys.argv
if period:
    pieces = json.loads(subprocess.check_output(["node", Path(__file__).with_name("period_furniture.mjs")]))
else:
    pieces = json.loads((library / "catalog.json").read_text())["pieces"]
for piece in pieces:
    model = (library.parents[1] / "interiors/furniture/generated" / piece["provenance"]["file"]
             if period else library / piece["model"])
    if hashlib.sha256(model.read_bytes()).hexdigest() != piece["sha256"]:
        raise ValueError(f"Catalog model mismatch: {model.name}")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(model))
    scene = bpy.context.scene
    if piece.get("turn"):
        for obj in scene.objects:
            if obj.parent is None:
                obj.rotation_mode = "XYZ"
                obj.rotation_euler.z += math.radians(piece["turn"])
        bpy.context.view_layer.update()
    corners = [obj.matrix_world @ Vector(point) for obj in scene.objects
               if obj.type == "MESH" for point in obj.bound_box]
    low = Vector([min(p[i] for p in corners) for i in range(3)])
    high = Vector([max(p[i] for p in corners) for i in range(3)])
    center = (low + high) / 2
    size = max(high - low)
    bpy.ops.object.camera_add(location=center + Vector((2.5, -3.5, 1.8)) * size)
    camera = bpy.context.object
    camera.rotation_euler = (center-camera.location).to_track_quat('-Z', 'Y').to_euler()
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 1.48 * size
    scene.camera = camera
    scene.world = bpy.data.worlds.new('Gallery')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.72, .72, .72, 1)
    bpy.ops.object.light_add(type='AREA', location=center + Vector((-2, -3, 4)) * size)
    light = bpy.context.object
    light.rotation_euler = (center-light.location).to_track_quat('-Z','Y').to_euler()
    light.data.energy = 240 * size ** 2
    light.data.size = 3 * size
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 10
    if period:
        scene.cycles.use_denoising = False
        scene.cycles.samples = 32
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = 288, 248
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.quality = 84
    scene.render.filepath = str(library / (piece['id'] + '.webp'))
    bpy.ops.render.render(write_still=True)
