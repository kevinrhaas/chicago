"""Read an imported year back out of its level and hold it against the export.

Editor commandlet, no renderer, changes nothing:

    TILES_EXPORT=<export dir> TILES_REPORT=<file.json> UnrealEditor <project>.uproject \
        -run=pythonscript -script=<this file> -unattended -nullrhi

It loads every actor of /Game/WebSlice/<year>/Maps/Year<year> and reports, per layer, the
triangles and placed pieces the level really holds against what the web scene drew and the
manifest recorded; the height a trace finds at each tile's ground points against the ground the
web draws there, and at the named places against the web's own height; and where each tree's root stands over that ground.
"""
import json
import os
import struct
import sys
import time
from pathlib import Path

import unreal

sys.path.insert(0, str(Path(__file__).resolve().parent))
import slice_rules as rules  # noqa: E402

EXPORT = Path(os.environ['TILES_EXPORT'])
M = json.loads((EXPORT / 'MANIFEST.json').read_text())
YEAR = M['scene']['id']
t0 = time.time()
fronts = {'in_level': [], 'in_files': []}
unreal.load_module('StaticMeshEditor')
sections = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
if not levels.load_level(f'/Game/WebSlice/{YEAR}/Maps/Year{YEAR}'):
    raise RuntimeError('no level for ' + YEAR)
wp = unreal.WorldPartitionBlueprintLibrary
descs = wp.get_actor_descs()
wp.load_actors([d.guid for d in descs])
world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
everyone = unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors()
layers, names, units, bare, others = {}, {}, set(), [], 0
solid = {'meshes': 0, 'with_nanite': 0, 'one_sided': 0, 'not_their_own_triangles': 0}
soft, seen = {'sections': 0, 'still_solid': []}, set()   # plants in the building masters
laid = {'actors': 0, 'casting_shadow': 0}   # the ground, what is laid on it, and water: none casts a shadow on the web
kinds = {'spatially_loaded': 0, 'always_loaded': 0}


def slot(layer):
    return layers.setdefault(layer, {'mesh_actors': 0, 'triangles': 0, 'instances': 0, 'instance_triangles': 0, 'components': 0})


proto_layer = {}
for key in M['tiles']:
    p = EXPORT / 'tiles' / key / 'instances.json'
    if p.is_file():
        for i in json.loads(p.read_text())['instances']:
            proto_layer[i['prototype']] = i['layer']
for a in everyone:
    tags = [str(t) for t in a.get_editor_property('tags')]
    if 'ChicagoTiles' not in tags:
        others += 1
        continue
    kinds['spatially_loaded' if a.get_editor_property('is_spatially_loaded') else 'always_loaded'] += 1
    unit = next(t for t in tags if t.startswith('unit:'))
    units.add(unit)
    names[a.get_actor_label()] = names.get(a.get_actor_label(), 0) + 1
    for c in a.get_components_by_class(unreal.StaticMeshComponent):
        mesh = c.get_editor_property('static_mesh')
        if mesh is None:
            bare.append(a.get_actor_label())
            continue
        tris = mesh.get_num_triangles(0)
        if c.get_collision_profile_name() == 'BlockAll':   # what a walker stands on must be the drawn mesh, whole
            body = mesh.get_editor_property('body_setup')
            solid['meshes'] += 1
            solid['with_nanite'] += bool(mesh.get_editor_property('nanite_settings').get_editor_property('enabled'))
            solid['one_sided'] += not body.get_editor_property('double_sided_geometry')
            solid['not_their_own_triangles'] += body.get_editor_property('collision_trace_flag') != unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE
            if mesh.get_path_name() not in seen:
                seen.add(mesh.get_path_name())
                slots = mesh.get_editor_property('static_materials')
                for k in range(mesh.get_num_sections(0)):
                    mi = slots[sections.get_lod_material_slot(mesh, 0, k)].material_interface
                    if mi and rules.is_soft(mi.get_name()):
                        soft['sections'] += 1
                        if sections.is_section_collision_enabled(mesh, 0, k):
                            soft['still_solid'].append(f'{mesh.get_name()}: {mi.get_name()}')
        if isinstance(c, unreal.InstancedStaticMeshComponent):
            s = slot(proto_layer.get(mesh.get_name()[:-3], '?'))
            n = c.get_instance_count()
            s['instances'] += n
            s['instance_triangles'] += n * tris
            s['components'] += 1
            if c.get_editor_property('num_custom_data_floats') > 3:   # a stand-in house's front is drawn from its own numbers
                k, d = c.get_editor_property('num_custom_data_floats'), c.get_editor_property('per_instance_sm_custom_data')
                fronts['in_level'].extend(tuple(d[i * k:(i + 1) * k]) for i in range(n))
        else:
            s = slot(tags[4])
            s['mesh_actors'] += 1
            if any(m.material_interface and ('_baked_from_above' in m.material_interface.get_name() or 'water_surface' in m.material_interface.get_name()) for m in mesh.get_editor_property('static_materials')):
                laid['actors'] += 1
                laid['casting_shadow'] += bool(c.get_editor_property('cast_shadow'))
            s['triangles'] += tris
        if any(m.material_interface is None or 'WorldGridMaterial' in m.material_interface.get_name() for m in mesh.get_editor_property('static_materials')):
            bare.append(f'{a.get_actor_label()}: a slot with no material')


grid = {}
for o in unreal.ObjectIterator(unreal.Object):
    cls = unreal.Object.get_class(o) if o else None
    if cls and cls.get_name() == 'RuntimePartitionLHGrid' and o.get_path_name().startswith(f'/Game/WebSlice/{YEAR}/Maps/'):
        grid = {k: o.get_editor_property(k) for k in ('CellSize', 'LoadingRange', 'bIs2D')}
ground = [a for a in everyone if any(str(t) == 'terrain' for t in a.get_editor_property('tags'))]
rest = [a for a in everyone if a not in set(ground)]


def trace(e, n, ignore, top=60.0):
    hit = unreal.SystemLibrary.line_trace_single(world, unreal.Vector(e * 100, -n * 100, top * 100), unreal.Vector(e * 100, -n * 100, -3000),
                                                 unreal.TraceTypeQuery.TRACE_TYPE_QUERY1, True, ignore, unreal.DrawDebugTrace.NONE, True)
    return None if hit is None else hit.to_tuple()[4].z / 100


def spread(rows):
    d = sorted(abs(r) for r in rows)
    return {'points': len(d), 'max_m': round(d[-1], 4), 'median_m': round(d[len(d) // 2], 4), 'over_5cm': sum(x > 0.05 for x in d)} if d else {'points': 0}


def drawn_ground(key):
    """The ground a tile's own file draws, as a height at a place: water and what is laid on the ground left out."""
    raw, t = (EXPORT / 'tiles' / key / 'tile.glb').read_bytes(), M['tiles'][key]
    n = struct.unpack_from('<I', raw, 12)[0]
    doc, data = json.loads(raw[20:20 + n]), 28 + n
    mine = {r['name'] for r in t['meshes'] if r['layer'] == 'terrain' and not r['material'].startswith('water_surface')}

    def numbers(i):
        a = doc['accessors'][i]
        kind, width = {5126: ('f', 3), 5125: ('I', 1), 5123: ('H', 1)}[a['componentType']]
        return struct.unpack_from(f"<{a['count'] * width}{kind}", raw, data + doc['bufferViews'][a['bufferView']].get('byteOffset', 0) + a.get('byteOffset', 0))
    faces = []
    for q in (q for mesh in doc['meshes'] if mesh['name'] in mine for q in mesh['primitives']):
        at, order = numbers(q['attributes']['POSITION']), numbers(q['indices'])
        faces += [[at[3 * i:3 * i + 3] for i in order[k:k + 3]] for k in range(0, len(order), 3)]

    def height(e, n_):
        x, z, found = e - t['origin'][0], -n_ - t['origin'][2], []
        for a, b, c in faces:
            d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
            if abs(d) > 1e-12:
                u, v = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d
                if min(u, v, 1 - u - v) >= -1e-6:
                    found.append(u * a[1] + v * b[1] + (1 - u - v) * c[1])
        return max(found) if found else None
    return height


# The level is held against the ground the web draws. Its height function is compared too, and is not the same thing:
# on a bank the drawn ground is coarser, and outside the measured ground the function answers 0 while the lake's bed goes on.
field = json.loads((Path(__file__).resolve().parents[3] / f"data/terrain/epochs/{M['scene']['terrain_epoch']}/heightfield.json").read_text())
probes, missed, asked = [], [], []
for key, t in M['tiles'].items():
    height = drawn_ground(key) if t.get('ground_probe') else None
    for e, n, h in t.get('ground_probe') or []:
        z, drawn = trace(e, n, rest), height(e, n)
        (missed if z is None or drawn is None else probes).append([e, n, h] if z is None or drawn is None else (z - drawn, e, n))
        if z is not None:
            asked.append((z - h, 0 <= e - field['origin_e'] <= (field['cols'] - 1) * field['cell_m'] and 0 <= n - field['origin_n'] <= (field['rows'] - 1) * field['cell_m']))
places = [{**p, 'trace': trace(p['e'], p['n'], [])} for p in M['scene']['places']]
roots = {}
for key in M['tiles']:
    p = EXPORT / 'tiles' / key / 'instances.json'
    if p.is_file():
        d = json.loads(p.read_text())
        for i in d['instances']:
            if len(i['rows'][0]) > 13:
                fronts['in_files'].extend(tuple(struct.unpack('<f', struct.pack('<f', v))[0] for v in r[10:]) for r in i['rows'])
            if i['layer'] in ('trees', 'street-trees', 'gardens', 'flora'):
                for r in i['rows'][:: max(1, len(i['rows']) // (2 if i['layer'] != 'flora' else 200))]:
                    z = trace(d['origin'][0] + r[0], -(d['origin'][2] + r[2]), rest)
                    if z is not None:
                        roots.setdefault(i['layer'], []).append(r[1] - z)
want = {}
for t in M['tiles'].values():
    for r in t['meshes']:
        want.setdefault(r['layer'], [0, 0])[0] += r['triangles']
    for k, v in t['instances'].items():
        want.setdefault(k, [0, 0])[1] += v
out = {'year': YEAR, 'payload_digest': M['payload_digest'], 'actors': len(descs), 'ours': kinds, 'others': others, 'units_with_actors': len(units),
       'duplicate_labels': sorted(k for k, n in names.items() if n > 1)[:20], 'without_mesh_or_material': bare[:20], 'solid': solid, 'soft_plants': soft, 'ground_and_laid': laid, 'streaming_grid': grid, 'layers': layers,
       'manifest': {k: {'triangles': v[0], 'instances': v[1]} for k, v in sorted(want.items())}, 'web_scene': M['totals']['web_scene'],
       'ground': {**spread([p[0] for p in probes]), 'no_hit': len(missed), 'worst': sorted(probes, key=lambda p: -abs(p[0]))[:5]},
       'web_height_function': {**spread([d for d, _ in asked]), 'outside_the_measured_ground': sum(not i for _, i in asked), 'over_5cm_outside_it': sum(not i and abs(d) > 0.05 for d, i in asked)},
       'places': places, 'roots_over_ground': {k: {**spread(v), 'lowest_m': round(min(v), 3), 'highest_m': round(max(v), 3)} for k, v in sorted(roots.items())},
       'house_fronts': {**{k: len(v) for k, v in fronts.items()}, 'as_in_the_files': sorted(fronts['in_level']) == sorted(fronts['in_files'])},
       'seconds': round(time.time() - t0, 1)}
Path(os.environ['TILES_REPORT']).write_text(json.dumps(out, indent=1))
unreal.log_warning('CHICAGO_TILES_VERIFIED ' + json.dumps({k: out[k] for k in ('actors', 'ours', 'others', 'solid', 'soft_plants', 'ground_and_laid', 'ground', 'places')}))
