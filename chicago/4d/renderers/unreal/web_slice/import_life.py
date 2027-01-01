"""The people of a year: a mesh, its surfaces and its movements for each dress, and the one actor that holds them all.

Run by run_tiles.py as an editor commandlet over the staging copy, with TILES_JOB=<job.json>. Who the people are is a packed
file beside the project's other data (life_year.py); Source/Chicago4D/ChicagoLife.cpp stands them up in these meshes and
walks them. The editor stops at random while it imports meshes with bones (people_assets.py's dresses are finished one by
one), so run_tiles.py starts this again until its result is there, and what was finished is not made twice.
"""
import json
import os
import sys
import time
import traceback
from pathlib import Path

import unreal

sys.path.insert(0, str(Path(__file__).resolve().parent))
import people_assets as pa  # noqa: E402

t0 = time.time()
JOB = json.loads(Path(os.environ['TILES_JOB']).read_text())
YEAR, LIFE = JOB['year'], JOB['life']
HOME = f"{JOB['root']}/life"
UNIT = 'life/year'


def packages(folder):
    """The packages under an asset folder."""
    return sorted({p.split('.')[0] for p in pa.lib.list_assets(folder, recursive=True, include_folder=False)})


def holder(dresses):
    """One plain actor, always there, with an empty component for each dress: what it names is loaded and packaged."""
    if not unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).load_level(JOB['level']):
        raise RuntimeError('no level for ' + YEAR)
    actors, parts = unreal.get_editor_subsystem(unreal.EditorActorSubsystem), unreal.get_engine_subsystem(unreal.SubobjectDataSubsystem)
    for a in actors.get_all_level_actors():
        if unreal.Name('ChicagoLife') in a.get_editor_property('tags'):       # made by a start that stopped right after it
            return a.get_outermost().get_name()
    a = actors.spawn_actor_from_class(unreal.Actor, unreal.Vector(0, 0, 0))
    a.set_actor_label('Year_people')
    a.set_folder_path(unreal.Name(f'{YEAR}/{UNIT}'))
    a.set_editor_property('tags', [unreal.Name(t) for t in ('Chicago4D', 'ChicagoTiles', 'ChicagoLife', f'year:{YEAR}', f'unit:{UNIT}')])
    a.set_editor_property('is_spatially_loaded', False)
    root = parts.k2_gather_subobject_data_for_instance(a)[0]
    for d in dresses:
        moves = unreal.load_asset(f'{HOME}/dress_{d}/dress_{d}_Movements')
        made, _ = parts.add_new_subobject(unreal.AddNewSubobjectParams(parent_handle=root, new_class=unreal.InstancedSkinnedMeshComponent))
        comp = unreal.SubobjectDataBlueprintFunctionLibrary.get_associated_object(parts.k2_find_subobject_data_from_handle(made))
        comp.set_skinned_asset_and_update(moves.get_editor_property('skinned_asset'))
        comp.set_editor_property('transform_provider', moves)
        comp.set_collision_profile_name('NoCollision')
        comp.set_editor_property('component_tags', [unreal.Name('dress:' + d)])
    package = a.get_outermost()
    if '/__ExternalActors__/' not in package.get_name():
        raise RuntimeError(f'the holder would be saved in {package.get_name()}, not in a file of its own')
    if not unreal.EditorLoadingAndSavingUtils.save_packages([package], False):
        raise RuntimeError('the holder could not be saved')
    return package.get_name()


said = {'error': None, 'units': {}}
try:
    masters = {k: pa.surface(HOME + '/Materials', k) for k in ('skin', 'cloth', 'hair')}
    if 'life/surfaces' in JOB['import']:
        said['units']['life/surfaces'] = {'packages': packages(HOME + '/Materials')}
    for who in LIFE['joined']:
        told = pa.told(*pa.person(who, LIFE['folder'], HOME, masters))
        said['units'][f"life/dresses/{who['dress']}"] = {'packages': packages(f"{HOME}/{who['person']}"), 'levels': told['levels'], 'plays_s': told['plays'], 'slots': told['slots']}
    if UNIT in JOB['import']:
        said['units'][UNIT] = {'packages': [holder(LIFE['dresses'])]}
except Exception:
    said['error'] = traceback.format_exc()
said['seconds'] = round(time.time() - t0, 1)
Path(LIFE['result']).write_text(json.dumps(said, indent=1))
