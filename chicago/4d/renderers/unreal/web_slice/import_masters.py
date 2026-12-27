"""Stand the committed full-detail building masters in a slice level, where the web stands them.

Editor commandlet, after import_web_slice.py:

    UnrealEditor <project>.uproject -run=pythonscript -script=<this file> -unattended -nullrhi

Environment:
    SLICE_DIR        export directory (structures.json from export_web_slice.mjs)
    SLICE_MAP        the slice level
    CHICAGO_SOURCE   chicago/4d of a checkout (its assets/gltf holds the masters; the Glessner
                     House's is unpacked by tools/recover_glessner_v4.py --materialize)
    SLICE_NANITE     'off' keeps ordinary meshes, for a comparison

The web draws lighter derivatives of each building, batched; the masters under
assets/gltf are the full-detail Blender exports. Each master is imported once into
/Game/WebSlice/Masters and placed with the web's own placement matrix
(buildings.js matrixOf: ground fit, bearing). The web's batched `structures` layer
is then hidden in the level, so the two never draw over each other.

Nanite: Unreal checks every material slot, and one it cannot draw sends the whole mesh to
its fallback, by default a mesh cut to 1% error. November's materials did not say they were
for Nanite, and materials.py now does; the other half of "Nanite draws coarse meshes" was the
still itself (make_shot.py). Here a master is given Nanite only if every slot can take it, and
its fallback keeps every triangle, so that the ray-traced distance field, a walker's collision
and any draw outside Nanite see the same house.
"""
import json
import math
import os
import sys
from pathlib import Path

import unreal

sys.path.insert(0, str(Path(__file__).resolve().parent))
import gltf_import  # noqa: E402
import slice_rules as rules  # noqa: E402
sys.path.insert(0, str(Path(os.environ['CHICAGO_SOURCE']).resolve() / 'renderers/unreal/Scripts'))
import ground_contact  # noqa: E402


def slot_parents(mesh):
    """The master or glTF parent behind each slot; glass counts as opaque, which materials.py makes it."""
    out = []
    for slot in mesh.get_editor_property('static_materials'):
        mi = slot.get_editor_property('material_interface')
        parent = mi.get_editor_property('parent') if isinstance(mi, unreal.MaterialInstanceConstant) else mi
        name = parent.get_name() if parent else ''
        out.append('Glass' if mi and (rules.is_glass_name(mi.get_name()) or 'Transmission' in name) else name)
    return out


def set_nanite(mesh, on):
    """Turn Nanite on with a whole fallback where every slot allows it, else off. Returns what it is now."""
    on = on and rules.nanite_ok(slot_parents(mesh))
    ns = mesh.get_editor_property('nanite_settings')
    want = {'enabled': on}
    if on:
        want.update(fallback_target=unreal.NaniteFallbackTarget.PERCENT_TRIANGLES,
                    fallback_percent_triangles=1.0, fallback_relative_error=0.0)
        if any('Mask' in p or 'Leaves' in p for p in slot_parents(mesh)):
            want['shape_preservation'] = unreal.NaniteShapePreservation.PRESERVE_AREA   # leaf cards thin out otherwise
    if any(ns.get_editor_property(k) != v for k, v in want.items()):
        for k, v in want.items():
            ns.set_editor_property(k, v)
        mesh.set_editor_property('nanite_settings', ns)
        unreal.EditorAssetLibrary.save_loaded_asset(mesh, only_if_is_dirty=False)
    return on


def let_through(mesh):
    """Take the plants in a master out of its collision. Returns how many sections are not solid."""
    unreal.load_module('StaticMeshEditor')       # a commandlet has not loaded it, and has no such subsystem yet
    meshes, soft = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem), 0
    slots, changed = mesh.get_editor_property('static_materials'), False
    for section in range(mesh.get_num_sections(0)):
        mi = slots[meshes.get_lod_material_slot(mesh, 0, section)].get_editor_property('material_interface')
        if mi and rules.is_soft(mi.get_name()):
            soft += 1
            if meshes.is_section_collision_enabled(mesh, 0, section):
                meshes.enable_section_collision(mesh, False, 0, section)
                changed = True
                if meshes.is_section_collision_enabled(mesh, 0, section):
                    raise RuntimeError(f'{mesh.get_name()}: {mi.get_name()} is still solid')
    if changed:
        unreal.EditorAssetLibrary.save_loaded_asset(mesh, only_if_is_dirty=False)
    return soft


def main():
    SLICE = Path(os.environ['SLICE_DIR']).resolve()
    LEVEL = os.environ['SLICE_MAP']
    SOURCE = Path(os.environ['CHICAGO_SOURCE']).resolve()
    tools = unreal.AssetToolsHelpers.get_asset_tools()
    actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    lib = unreal.EditorAssetLibrary

    levels.load_level(LEVEL)
    entries = json.loads((SLICE / 'structures.json').read_text())['structures']
    report = {'placed': [], 'missing': [], 'nanite_meshes': 0, 'ordinary_meshes': [], 'floors_turned_up': 0,
              'soft_sections': {}}
    (SLICE / 'turned').mkdir(exist_ok=True)

    # Hide the web's batched copies; keep them in the level for comparison.
    for a in actors.get_all_level_actors():
        tags = [str(t) for t in a.get_editor_property('tags')]
        if 'WebSlice' in tags and 'structures' in tags:
            a.set_actor_hidden_in_game(True)
            a.set_is_temporarily_hidden_in_editor(True)
            a.static_mesh_component.set_visibility(False)

    for e in entries:
        src = SOURCE / 'assets' / e['asset']
        if not src.exists():
            report['missing'].append(e['id'])
            continue
        dest = '/Game/WebSlice/Masters/' + src.stem.replace('.', '_')
        paths = lib.list_assets(dest, recursive=True, include_folder=False) if lib.does_directory_exist(dest) else []
        if not paths:
            task = unreal.AssetImportTask()
            # Bridge decks and porches are wound face down, and the walker slides over a face that points
            # down: a copy with those faces turned up is imported. The checks below read the master.
            data, turned = ground_contact.floors_up(src)
            copy = SLICE / 'turned' / src.name
            copy.write_bytes(data)
            report['floors_turned_up'] += turned
            task.filename = str(copy)
            task.destination_path = dest
            task.automated = True
            task.save = True
            task.options = gltf_import.options()
            tools.import_asset_tasks([task])
            paths = lib.list_assets(dest, recursive=True, include_folder=False)
            brought = [unreal.load_asset(p) for p in paths]
            gltf_import.require_complete(src, brought)
            gltf_import.require_names(src, brought)
            for p in paths:
                o = unreal.load_asset(p)
                if isinstance(o, unreal.StaticMesh):
                    body = o.get_editor_property('body_setup')
                    if body:
                        body.set_editor_property('collision_trace_flag', unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
                        body.set_editor_property('double_sided_geometry', True)
                    lib.save_loaded_asset(o, only_if_is_dirty=False)
        meshes = [m for m in (unreal.load_asset(p) for p in paths) if isinstance(m, unreal.StaticMesh)]
        for mesh in meshes:
            if set_nanite(mesh, os.environ.get('SLICE_NANITE') != 'off'):
                report['nanite_meshes'] += 1
            else:
                report['ordinary_meshes'].append(mesh.get_name())
            soft = let_through(mesh)       # after Nanite, whose settings rebuild the mesh
            if soft:
                report['soft_sections'][mesh.get_name()] = soft
        m = e['matrix']                      # column-major, renderer world (x east, y up, z south)
        theta = math.atan2(m[8], m[0])       # three yaw about +Y
        loc = unreal.Vector(m[12] * 100, m[14] * 100, m[13] * 100)
        rot = unreal.Rotator(pitch=0, yaw=-math.degrees(theta), roll=0)
        for mesh in meshes:
            actor = actors.spawn_actor_from_class(unreal.StaticMeshActor, loc, rot)
            actor.set_actor_label(f"{e['id']}__{mesh.get_name()}")
            actor.set_folder_path(unreal.Name('Masters'))
            actor.static_mesh_component.set_static_mesh(mesh)
            actor.set_editor_property('tags', [unreal.Name('Chicago4D'), unreal.Name('Master'), unreal.Name(e['id'])])
        report['placed'].append({'id': e['id'], 'meshes': len(meshes)})

    levels.save_current_level()
    (SLICE / 'unreal_masters.json').write_text(json.dumps(report, indent=2))
    unreal.log_warning('CHICAGO_SLICE_MASTERS ' + json.dumps({
        'placed': len(report['placed']), 'missing': len(report['missing']), 'nanite_meshes': report['nanite_meshes'],
        'ordinary_meshes': len(report['ordinary_meshes']), 'floors_turned_up': report['floors_turned_up'],
        'soft_sections': report['soft_sections']}))


if __name__ == '__main__':
    main()
