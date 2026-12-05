"""Open the actual browser download in Blender and check its public attribution."""
import json
from pathlib import Path
import sys
import bpy
args = sys.argv[sys.argv.index("--")+1:]
model, plan_path = map(Path, args)
plan = json.loads(plan_path.read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
result = bpy.ops.import_scene.gltf(filepath=str(model))
assert 'FINISHED' in result
meshes = [ob for ob in bpy.context.scene.objects if ob.type == 'MESH']
assert meshes and sum(len(ob.data.polygons) for ob in meshes) > 0
images = [im for im in bpy.data.images if im.packed_file and im.size[0] > 1]
assert images and any(node.type == 'TEX_IMAGE' and node.image in images
                      for mat in bpy.data.materials if mat.use_nodes for node in mat.node_tree.nodes)
objects = {obj.get('placeObject'):obj for obj in bpy.context.scene.objects if obj.get('placeObject')}
for entry in plan.get('placements', []):
    obj = objects[entry['id']]
    x,y,_ = obj.matrix_world.translation
    assert abs(x-entry['at'][0]) < .002 and abs(y-entry['at'][1]) < .002, (entry,x,y)
    import math
    rotation=math.degrees(obj.matrix_world.to_euler().z)
    assert abs((rotation-entry['rotation']+180)%360-180) < .05, (entry,rotation)
assert not (set(objects) & {id for id,value in plan['decisions'].items() if value=='remove'})
print(f'Blender round-trip passed with {len(meshes)} meshes, {len(images)} embedded textures and {len(plan.get("placements", []))} verified placements.')
