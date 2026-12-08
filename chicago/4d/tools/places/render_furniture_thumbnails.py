"""Render public gallery thumbnails from the same verified meshes used for placement.

blender -b -P tools/places/render_furniture_thumbnails.py
"""
import hashlib
import json
from pathlib import Path

import bpy
from mathutils import Vector

library = Path(__file__).resolve().parents[2] / "places" / "furniture"
for piece in json.loads((library / "catalog.json").read_text())["pieces"]:
    model = library / piece["model"]
    if hashlib.sha256(model.read_bytes()).hexdigest() != piece["sha256"]:
        raise ValueError(f"Catalog model mismatch: {model.name}")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(model))
    scene = bpy.context.scene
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
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = 288, 248
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.quality = 84
    scene.render.filepath = str(library / (piece['id'] + '.webp'))
    bpy.ops.render.render(write_still=True)
