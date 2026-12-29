"""What stands beyond the loaded tiles (T-3910): the engine's own far form of each tile, always loaded.

A tile loads within the streaming range. Past it nothing stood, and from a height the ground ended there. Here each
tile's ground, water, buildings and trees are marked for the far form: instances of the same meshes, drawn while the
tile itself is away. Nothing is made anew, so there is nothing to compare: what is far is what is near. Two layers:
the ground and the water always, the town within TOWN_M. (All of 1871 at once, 41,837 meshes, stopped the engine on
Metal: one of its tables grew past what a texture may hold.) Fences, beds, rails and paving are left out, and so are
pieces under SMALL_M and pieces the web stops drawing inside the range. The engine's builder makes the far actors
after this (run_tiles.py `far_form`); it builds again only the tiles that changed.

Environment: TILES_JOB, a job file run_tiles.py wrote. It works on the staged level.
"""
import json
import os
import time
import traceback
from pathlib import Path

import unreal

JOB = json.loads(Path(os.environ['TILES_JOB']).read_text())
LEVEL = JOB['level']
MAPS = LEVEL.rsplit('/', 1)[0]
SMALL_M, ALWAYS_M, TOWN_M = 4.0, 100_000, 4_000
GROUND, TOWN = f"FarGround{JOB['year']}", f"FarTown{JOB['year']}"
RANGE = {TOWN: TOWN_M, GROUND: ALWAYS_M}
KINDS = {'terrain': GROUND, 'instances': TOWN, 'structures': TOWN, 'trees': TOWN, 'street-trees': TOWN, 'context': TOWN, f"context:{JOB['year']}": TOWN}
lib = unreal.EditorAssetLibrary
levels, actors = (unreal.get_editor_subsystem(c) for c in (unreal.LevelEditorSubsystem, unreal.EditorActorSubsystem))


def layer(name):
    if lib.does_asset_exist(f'{MAPS}/{name}'):
        return unreal.load_asset(f'{MAPS}/{name}')
    made = unreal.AssetToolsHelpers.get_asset_tools().create_asset(name, MAPS, unreal.HLODLayer, unreal.HLODLayerFactory())
    made.set_editor_property('LayerType', unreal.HLODLayerType.INSTANCING)
    rule = made.get_editor_property('HLODBuilderSettings')
    rule.set_editor_property('InstanceFilteringType', unreal.InstanceFilteringType.FILTER_MINIMUM_EXTENT)
    rule.set_editor_property('MinimumExtent', SMALL_M * 100 / 2)      # half a side
    if not lib.save_loaded_asset(made, False):
        raise RuntimeError('the far layer could not be saved')
    return made


def of_level(name):
    """The engine's streaming classes have no Python face of their own."""
    for o in list(unreal.ObjectIterator(unreal.Object)):
        cls = unreal.Object.get_class(o) if o else None
        if cls and cls.get_name() == name and o.get_path_name().startswith(LEVEL + '.'):
            yield o


def grid(far):
    """The level's grid knows the two far layers. The engine writes that part itself, for a layer and its parent, when
    the list of partitions is emptied; the parent is only named for that moment."""
    def mine():
        part = home.get_editor_property('RuntimePartitions')[0]
        return part.get_editor_property('MainLayer'), {n: s.get_editor_property('PartitionLayer') for s in part.get_editor_property('HLODSetups')
                                                       for n, o in far.items() if o in list(s.get_editor_property('HLODLayers'))}

    home = next(of_level('WorldPartitionRuntimeHashSet'))
    near, parts = mine()
    if set(parts) != set(far):
        was = {k: near.get_editor_property(k) for k in ('CellSize', 'LoadingRange', 'bIs2D')}
        far[TOWN].set_editor_property('ParentLayer', far[GROUND])
        next(of_level('WorldPartition')).set_editor_property('DefaultHLODLayer', far[TOWN])
        home.set_editor_property('RuntimePartitions', [])
        next(of_level('WorldPartition')).set_editor_property('DefaultHLODLayer', None)      # an actor of someone else's joins no far form
        far[TOWN].set_editor_property('ParentLayer', None)
        near, parts = mine()
        for k, v in was.items():
            near.set_editor_property(k, v)
        for o in far.values():
            if not lib.save_loaded_asset(o, False):
                raise RuntimeError('a far layer could not be saved')
    for n, p in parts.items():      # an import sets every grid of the level to the near one's measures
        p.set_editor_property('LoadingRange', RANGE[n] * 100)
        p.set_editor_property('CellSize', near.get_editor_property('CellSize') * 2)
    levels.save_current_level()
    return {'near_m': near.get_editor_property('LoadingRange') / 100, 'cell_m': near.get_editor_property('CellSize') / 100, 'far_m': {n: p.get_editor_property('LoadingRange') / 100 for n, p in parts.items()}}


def run():
    if not levels.load_level(LEVEL):
        raise RuntimeError('cannot open ' + LEVEL)
    far = {n: layer(n) for n in RANGE}
    said['grid'] = grid(far)
    if said['grid']['far_m'] != RANGE or said['grid']['near_m'] != JOB['loading_range_m']:
        raise RuntimeError(f"the grid is not as it should be: {said['grid']}")
    wp = unreal.WorldPartitionBlueprintLibrary
    wp.load_actors([d.guid for d in wp.get_actor_descs()])
    changed, tiles, pieces, triangles = [], 0, 0, 0
    for a in actors.get_all_level_actors():
        tags = [str(t) for t in a.get_editor_property('tags')]
        if 'ChicagoTiles' not in tags or f"year:{JOB['year']}" not in tags or not a.get_editor_property('is_spatially_loaded'):
            continue
        mine, any_far, dirty = KINDS.get(tags[4] if len(tags) > 4 else ''), False, False
        for c in a.get_components_by_class(unreal.StaticMeshComponent):
            many = isinstance(c, unreal.InstancedStaticMeshComponent)
            gone = c.get_editor_property('instance_end_cull_distance') if many else 0
            keep = mine is not None and c.static_mesh is not None and (gone == 0 or gone > JOB['loading_range_m'] * 100)
            if c.get_editor_property('bEnableAutoLODGeneration') != keep:
                c.set_editor_property('bEnableAutoLODGeneration', keep)
                dirty = True
            if keep and c.get_editor_property('mobility') != unreal.ComponentMobility.STATIC:
                raise RuntimeError(f'{a.get_actor_label()} is not fixed in its place: the engine would leave it out of the far form without a word')
            if keep:
                any_far, n = True, c.get_instance_count() if many else 1
                pieces, triangles = pieces + n, triangles + n * c.static_mesh.get_num_triangles(c.static_mesh.get_num_lods() - 1)
        want = far[mine] if any_far else None
        if a.get_editor_property('bEnableAutoLODGeneration') != any_far or a.get_editor_property('HLODLayer') != want:
            a.set_editor_property('bEnableAutoLODGeneration', any_far)
            a.set_editor_property('HLODLayer', want)
            dirty = True
        tiles += any_far
        if dirty:
            changed.append(a.get_outermost())
    if changed and not unreal.EditorLoadingAndSavingUtils.save_packages(changed, False):
        raise RuntimeError('an actor could not be saved')
    said.update(actors=tiles, marked_now=len(changed), pieces=pieces, triangles_at_the_last_level=triangles)


t0, said = time.time(), {'error': None}
try:
    run()
except Exception:
    said['error'] = traceback.format_exc()[-1200:]
said['seconds'] = round(time.time() - t0, 1)
Path(JOB['far_result']).write_text(json.dumps(said, indent=1))
