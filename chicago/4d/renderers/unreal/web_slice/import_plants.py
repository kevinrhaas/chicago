"""The ground plants of a year: the one actor that holds an empty instanced mesh for each shared shape.

Run by run_tiles.py as an editor commandlet over the staging copy, with TILES_JOB=<job.json>. The plants
themselves are packed files beside the project's other data; Source/Chicago4D/ChicagoPlants.cpp stands up
those near the visitor in these meshes. Only the actor's own package is saved.
"""
import json
import os
import time
from pathlib import Path

import unreal

t0 = time.time()
JOB = json.loads(Path(os.environ['TILES_JOB']).read_text())
YEAR, ROOT = JOB['year'], JOB['root']
UNIT = 'plants/year'
errors = []
if not unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).load_level(JOB['level']):
    raise RuntimeError('no level for ' + YEAR)
actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
parts = unreal.get_engine_subsystem(unreal.SubobjectDataSubsystem)
found = unreal.SubobjectDataBlueprintFunctionLibrary

holder = actors.spawn_actor_from_class(unreal.Actor, unreal.Vector(0, 0, 0))
holder.set_actor_label('Year_ground_plants')
holder.set_folder_path(unreal.Name(f'{YEAR}/{UNIT}'))
holder.set_editor_property('tags', [unreal.Name(t) for t in ('Chicago4D', 'ChicagoTiles', 'ChicagoPlants', f'year:{YEAR}', f'unit:{UNIT}')])
holder.set_editor_property('is_spatially_loaded', False)
root = parts.k2_gather_subobject_data_for_instance(holder)[0]
held = 0
for s in JOB['plant_shapes']:
    mesh = unreal.load_asset(f"{ROOT}/prototypes/{s['id']}/{s['id']}_L0")
    if mesh is None:
        errors.append(f"{s['id']} is not in the project")
        continue
    made, _ = parts.add_new_subobject(unreal.AddNewSubobjectParams(parent_handle=root, new_class=unreal.InstancedStaticMeshComponent))
    comp = found.get_associated_object(parts.k2_find_subobject_data_from_handle(made))
    comp.set_static_mesh(mesh)
    comp.set_collision_profile_name('NoCollision')
    comp.set_editor_property('cast_shadow', False)      # none of them casts one on the web
    comp.set_cull_distances(0, int(s['gone_m'] * 100))
    comp.set_num_custom_data_floats(3)                  # the web's own tint of each plant
    comp.set_editor_property('component_tags', [unreal.Name('plant:' + s['id'])])
    held += 1
package = holder.get_outermost()
if '/__ExternalActors__/' not in package.get_name():
    errors.append(f'the holder would be saved in {package.get_name()}, not in a file of its own')
elif not unreal.EditorLoadingAndSavingUtils.save_packages([package], False):
    errors.append('the holder could not be saved')
Path(JOB['plants_result']).write_text(json.dumps({'errors': errors, 'packages': [package.get_name()], 'shapes': held, 'seconds': round(time.time() - t0, 1)}))
