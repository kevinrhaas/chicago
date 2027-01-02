"""Import the changed units of a tiles export into one World Partition level per year.

Editor commandlet, started by run_tiles.py in a STAGING copy of the project (never in the
project itself), with no renderer:

    UnrealEditor <staging>.uproject -run=pythonscript -script=<this file> -unattended -nullrhi

Environment: TILES_JOB, a job file run_tiles.py wrote. The job names what to import; what
to remove run_tiles.py has already removed from the staging copy, as files. This script only
adds. It writes the job's `result` and saves only packages it made, by name, so nothing a
person put in the level or beside the assets is loaded, changed or saved. It never calls
save_dirty_packages and never sets a property on an asset loaded from /Engine or
/Interchange: those are shared by every project on the machine.

Everything of a year lives under /Game/WebSlice/<year>:
    materials/<id>/    a shared material instance and its textures
    prototypes/<id>/   one static mesh with all the web's detail levels as LODs
    masters/<name>/    a committed building master (assets/gltf)
    tiles/<key>/       the tile's merged meshes and its ground colour
    Maps/Year<year>    the World Partition level
Frame: renderer world (x east, y up, z south, metres) -> Unreal (x, z, y) * 100.
"""
import hashlib
import json
import math
import os
import struct
import sys
import time
from pathlib import Path

import unreal

sys.path.insert(0, str(Path(__file__).resolve().parent))
import tile_frame  # noqa: E402
import tiles_bundle as tb  # noqa: E402
import web_levels  # noqa: E402
os.environ['CHICAGO_SOURCE'] = str(Path(__file__).resolve().parents[3])   # import_masters reads its helpers beside itself
import import_masters  # noqa: E402

JOB = json.loads(Path(os.environ['TILES_JOB']).read_text())
EXPORT, SOURCE = Path(JOB['export']), Path(JOB['source'])
M = json.loads((EXPORT / 'MANIFEST.json').read_text())
YEAR, ROOT, LEVEL = JOB['year'], JOB['root'], JOB['level']
t0 = time.time()
unreal.load_module('StaticMeshEditor')   # a commandlet does not load it by itself
tools = unreal.AssetToolsHelpers.get_asset_tools()
lib = unreal.EditorAssetLibrary
actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
levels = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
meshes_sys = unreal.get_editor_subsystem(unreal.StaticMeshEditorSubsystem)
subobjects = unreal.get_engine_subsystem(unreal.SubobjectDataSubsystem)
result = {'units': {}, 'errors': [], 'seconds': {}}
WALKABLE = set(JOB['walkable'])
TURNED = JOB['turned']   # {unit: a copy whose floors face up} (tile_floors.py)

def error(unit, text):
    result['errors'].append({'unit': unit, 'error': str(text)})
    unreal.log_error(f'CHICAGO_TILES {unit}: {text}')


def folder(unit):
    """/Game folder of a unit. Unreal names hold no minus sign."""
    kind, name = unit.split('/', 1)
    return f"{ROOT}/{kind}/{name.replace('-', 'm')}"


def pipelines(materials):
    """Import options stated here rather than left to the engine's defaults: no Nanite (it
    drew its coarse fallback on this Mac, and a walker collides with that same fallback), the web's own normals, no made-up collision."""
    p = unreal.InterchangeGenericAssetsPipeline()
    p.set_editor_property('use_source_name_for_asset', False)
    mesh, common = p.get_editor_property('mesh_pipeline'), p.get_editor_property('common_meshes_properties')
    for k, v in (('build_nanite', False), ('collision', False), ('generate_lightmap_u_vs', False)):
        mesh.set_editor_property(k, v)
    common.set_editor_property('recompute_normals', False)
    mat = p.get_editor_property('material_pipeline')
    mat.set_editor_property('import_materials', materials)
    mat.set_editor_property('material_import', unreal.InterchangeMaterialImportOption.IMPORT_AS_MATERIAL_INSTANCES)
    pictures = mat.get_editor_property('texture_pipeline')
    pictures.set_editor_property('import_textures', materials)
    pictures.set_editor_property('allow_non_power_of_two', True)   # else it drops them, and only its log says so
    stack = unreal.InterchangePipelineStackOverride()
    stack.add_pipeline(p)
    stack.add_pipeline(unreal.load_asset('/Interchange/Pipelines/DefaultGLTFPipeline'))
    return stack


def import_files(pairs, materials):
    """[(file, /Game folder)], many at a time: Interchange reads them side by side."""
    for i in range(0, len(pairs), 64):
        tasks = []
        for path, dest in pairs[i:i + 64]:
            t = unreal.AssetImportTask()
            t.filename, t.destination_path = str(path), dest
            t.automated, t.save, t.replace_existing = True, False, True
            t.options = pipelines(materials)
            tasks.append(t)
        tools.import_asset_tasks(tasks)


def pictures_in(path):
    """How many different pictures the materials of a .glb wear."""
    raw = path.read_bytes()
    size = struct.unpack('<I', raw[12:16])[0]
    j, base = json.loads(raw[20:20 + size]), 20 + size + 8
    worn = {t['source'] for t in j.get('textures', []) if 'source' in t}
    views = [j['bufferViews'][j['images'][i]['bufferView']] for i in worn if 'bufferView' in j['images'][i]]
    return len({hashlib.sha256(raw[base + v.get('byteOffset', 0):][:v['byteLength']]).hexdigest() for v in views})


def whole_pictures(unit, path):
    """Every picture of the file must have come in. One of odd size is stretched to powers of two, so that it has mips."""
    got, want = assets_in(folder(unit), unreal.Texture2D), pictures_in(path)
    if len(got) < want:
        error(unit, f'{want - len(got)} of {want} pictures did not come in')
    for o in got:
        if any(n & (n - 1) for n in (o.blueprint_get_size_x(), o.blueprint_get_size_y())):
            o.set_editor_property('power_of_two_mode', unreal.TexturePowerOfTwoSetting.STRETCH_TO_POWER_OF_TWO)


def assets_in(dest, kind):
    found = [unreal.load_asset(p) for p in lib.list_assets(dest, recursive=True, include_folder=False)]
    return [o for o in found if isinstance(o, kind)]


def package(o):
    return o.get_package().get_name()


def save(unit, objects):
    """Save these packages only, and note them as this unit's."""
    pk = {}
    for o in objects:
        pk[package(o)] = o.get_package()
    names = sorted(pk)
    if names and not unreal.EditorLoadingAndSavingUtils.save_packages([pk[n] for n in names], False):
        error(unit, 'a package could not be saved')
    rec = result['units'].setdefault(unit, {'packages': []})
    rec['packages'] = sorted(set(rec['packages']) | set(names))
    return rec


_material = {}


def material(name, own=None):
    """The material a slot is named for: the tile's own ground, or a shared one."""
    if own and name in own:
        return own[name]
    if name not in _material:
        path = f"{folder('materials/' + name)}/{name}"
        _material[name] = unreal.load_asset(path) if lib.does_asset_exist(path) else None
    return _material[name]


def dress(unit, mesh, own=None):
    slots = list(mesh.get_editor_property('static_materials'))
    for slot in slots:
        mi = material(str(slot.material_slot_name), own)
        if mi is None:
            error(unit, f'{mesh.get_name()}: no material {slot.material_slot_name}')
        slot.set_editor_property('material_interface', mi)
    mesh.set_editor_property('static_materials', slots)   # at once: each change builds the mesh again


def solid(mesh):
    """A walker stands on the surface itself: collide with the drawn triangles."""
    body = mesh.get_editor_property('body_setup')
    if body:
        body.set_editor_property('collision_trace_flag', unreal.CollisionTraceFlag.CTF_USE_COMPLEX_AS_SIMPLE)
        body.set_editor_property('double_sided_geometry', True)   # what draws both sides is solid from both


def lap(name, since):
    result['seconds'][name] = round(time.time() - since, 1)


todo = {}
for u in JOB['import']:
    todo.setdefault(u.split('/')[0], []).append(u)

# --- shared materials: the swatch each one came in on is left unsaved ---
t = time.time()
import_files([(EXPORT / f'{u}.glb', folder(u)) for u in todo.get('materials', [])], True)
for u in todo.get('materials', []):
    made = [o for o in assets_in(folder(u), unreal.Object) if isinstance(o, (unreal.MaterialInterface, unreal.Texture))]
    if not any(isinstance(o, unreal.MaterialInterface) for o in made):
        error(u, 'no material came in')
    whole_pictures(u, EXPORT / f'{u}.glb')
    save(u, made)
lap('materials', t)

# --- prototypes: one mesh, the web's detail levels as its LODs ---
t = time.time()
VIEW = web_levels.WEB_LENS   # Unreal measures a piece against the picture's height
import_files([(EXPORT / f'{u}.glb', folder(u)) for u in todo.get('prototypes', [])], False)
for u in todo.get('prototypes', []):
    name = u.split('/')[1]
    want = M['prototypes'][name]['levels']
    by = {o.get_name(): o for o in assets_in(folder(u), unreal.StaticMesh)}
    parts = [by.get(f'{name}_L{i}') for i in range(len(want))]
    if None in parts:
        error(u, f'{sum(p is None for p in parts)} of {len(want)} detail levels did not come in')
        continue
    top = parts[0]
    # Every level first: joining matches slots by material, and an undressed level added empty ones.
    for p in parts:
        dress(u, p)
    for i, p in enumerate(parts[1:], 1):
        if meshes_sys.set_lod_from_static_mesh(top, i, p, 0, True) != i:
            error(u, f'detail level {i} was refused')
    if len(parts) > 1:
        radius = top.get_bounds().sphere_radius / 100
        sizes = [1.0] + [max(0.0001, min(1.0, VIEW * radius / lv['distance_m'])) for lv in want[1:]]
        for i in range(1, len(sizes)):
            sizes[i] = min(sizes[i], sizes[i - 1] * 0.999)
        meshes_sys.set_lod_screen_sizes(top, sizes)
    if any(s.material_interface is None for s in top.get_editor_property('static_materials')):
        error(u, 'a slot was left with no material')
    if M['prototypes'][name].get('solid'):
        solid(top)
    rec = save(u, [top])
    rec['lods'] = meshes_sys.get_lod_count(top)
    rec['triangles'] = [top.get_num_triangles(i) for i in range(rec['lods'])]
lap('prototypes', t)

# --- building masters, as they are committed ---
t = time.time()
import_files([(TURNED.get(u) or SOURCE / JOB['masters'][u], folder(u)) for u in todo.get('masters', [])], True)
for u in todo.get('masters', []):
    got = assets_in(folder(u), unreal.StaticMesh)
    if not got:
        error(u, 'no mesh came in')
    whole_pictures(u, SOURCE / JOB['masters'][u])
    for o in got:
        solid(o)
    soft = sum(import_masters.let_through(o) for o in got)   # grass and vines, which a walker passes through
    rec = save(u, assets_in(folder(u), unreal.Object))
    rec.update(meshes=len(got), soft_sections=soft)
lap('masters', t)

# --- the tiles' own meshes ---
t = time.time()
tiles = todo.get('tiles', [])
import_files([(EXPORT / u / 'ground.glb', folder(u)) for u in tiles if (EXPORT / u / 'ground.glb').is_file()], True)
import_files([(TURNED.get(u) or EXPORT / u / 'tile.glb', folder(u)) for u in tiles if (EXPORT / u / 'tile.glb').is_file()], False)
tile_meshes = {}
for u in tiles:
    rec = M['tiles'][u.split('/')[1]]
    if (EXPORT / u / 'ground.glb').is_file():
        whole_pictures(u, EXPORT / u / 'ground.glb')
    own = {o.get_name(): o for o in assets_in(folder(u), unreal.MaterialInterface)}
    by = {o.get_name(): o for o in assets_in(folder(u), unreal.StaticMesh)}
    tile_meshes[u] = []
    for row in rec['meshes']:
        o = by.get(row['name'])
        if o is None:
            error(u, f"mesh {row['name']} did not come in")
            continue
        dress(u, o, own)
        if row['layer'] in WALKABLE and not row['material'].startswith('water_surface'):
            solid(o)
        if row['layer'] == 'horizon':      # no simplified shape for a sheet 400 km wide
            built = meshes_sys.get_lod_build_settings(o, 0)
            built.set_editor_property('distance_field_resolution_scale', 0.0)
            meshes_sys.set_lod_build_settings(o, 0, built)
        tile_meshes[u].append((row, o))
    save(u, list(own.values()) + assets_in(folder(u), unreal.Texture) + [o for _, o in tile_meshes[u]])
lap('tile_meshes', t)

# --- the level ---
t = time.time()
fresh = not lib.does_asset_exist(LEVEL)
if fresh:
    if not levels.new_level(LEVEL, True):
        raise RuntimeError('Cannot create ' + LEVEL)
    levels.save_current_level()
elif not levels.load_level(LEVEL):
    raise RuntimeError('Cannot open ' + LEVEL)
world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
if 'frame/year' in JOB['import'] and JOB['own_level']:
    # Streaming cells are the export's own tiles, loaded within the job's range. A level made
    # before is set again: it kept the engine's 128 m cells and 256 m range once.
    for o in unreal.ObjectIterator(unreal.Object):
        cls = unreal.Object.get_class(o) if o else None   # some classes hide it with a get_class of their own
        if cls and cls.get_name() == 'RuntimePartitionLHGrid' and o.get_path_name().startswith(LEVEL + '.'):
            # The class has no Python face of its own, so its properties go by their C++ names.
            for k, v in (('CellSize', M['grid']['tile_m'] * 100), ('LoadingRange', int(JOB['loading_range_m'] * 100)), ('bIs2D', True)):
                try:
                    o.set_editor_property(k, v)
                    result.setdefault('streaming', {})[k] = o.get_editor_property(k)
                except Exception as exc:
                    error('frame/year', f'the streaming grid would not take {k}: {exc}')
    if set(result.get('streaming', {})) != {'CellSize', 'LoadingRange', 'bIs2D'}:
        error('frame/year', 'the streaming grid was not found')
    if JOB.get('game_mode'):
        world.get_world_settings().set_editor_property('default_game_mode', unreal.load_class(None, JOB['game_mode']))
    levels.save_current_level()
result['made_level'] = fresh


def cm(x, y, z):
    return unreal.Vector(x * 100, z * 100, y * 100)


def turned(q):
    """A renderer rotation in Unreal's axes (y and z change places, which is a mirror)."""
    return unreal.Quat(-q[0], -q[2], -q[1], q[3])


def tag(actor, unit, label, layer, more=(), always=False):
    actor.set_actor_label(label)
    actor.set_folder_path(unreal.Name(f'{YEAR}/{unit}'))
    actor.set_editor_property('tags', [unreal.Name(x) for x in ('Chicago4D', 'ChicagoTiles', f'year:{YEAR}', f'unit:{unit}', layer, *more)])
    if always:
        actor.set_editor_property('is_spatially_loaded', False)
    return actor


def stand(mesh, origin, q=None, scale=None):
    a = actors.spawn_actor_from_class(unreal.StaticMeshActor, cm(*origin))
    if q:
        a.set_actor_transform(unreal.Transform(cm(*origin), turned(q).rotator(), unreal.Vector(scale[0], scale[2], scale[1])), False, False)
    a.static_mesh_component.set_static_mesh(mesh)
    return a


def decompose(m):
    """Column-major matrix -> translation, quaternion, scale (renderer axes)."""
    s = [math.sqrt(sum(m[c * 4 + r] ** 2 for r in range(3))) for c in range(3)]
    r = [[m[c * 4 + row] / s[c] for c in range(3)] for row in range(3)]
    tr = r[0][0] + r[1][1] + r[2][2]
    if tr > 0:
        k = math.sqrt(tr + 1) * 2
        q = [(r[2][1] - r[1][2]) / k, (r[0][2] - r[2][0]) / k, (r[1][0] - r[0][1]) / k, k / 4]
    else:
        i = max(range(3), key=lambda n: r[n][n])
        j, l = (i + 1) % 3, (i + 2) % 3
        k = math.sqrt(1 + r[i][i] - r[j][j] - r[l][l]) * 2
        q = [0, 0, 0, (r[l][j] - r[j][l]) / k]
        q[i], q[j], q[l] = k / 4, (r[j][i] + r[i][j]) / k, (r[l][i] + r[i][l]) / k
    return m[12:15], q, s


_measured = {}


def measured(mesh):
    """A mesh's own box in the renderer's axes, in metres, and the corners of each of its levels."""
    name = mesh.get_path_name()
    if name not in _measured:
        box = mesh.get_bounding_box()
        corners = [meshes_sys.get_number_verts(mesh, i) for i in range(meshes_sys.get_lod_count(mesh))]
        if not all(corners):
            error(name, f'a level of it says it has no corners: {corners}, so its pieces would change their detail at a guess')
        _measured[name] = *([v.x / 100, v.z / 100, v.y / 100] for v in (box.min, box.max)), corners
    return _measured[name]


def instanced(actor, mesh, rows, hierarchical, gone_m, shades=True, stops=False, distances=()):
    handle = subobjects.k2_gather_subobject_data_for_instance(actor)[0]
    cls = unreal.HierarchicalInstancedStaticMeshComponent if hierarchical else unreal.InstancedStaticMeshComponent
    made, _ = subobjects.add_new_subobject(unreal.AddNewSubobjectParams(parent_handle=handle, new_class=cls))
    comp = unreal.SubobjectDataBlueprintFunctionLibrary.get_associated_object(subobjects.k2_find_subobject_data_from_handle(made))
    for part in (actor.root_component, comp):      # nothing here moves: a piece that might gets no far form, and its shadow is drawn anew every frame
        part.set_editor_property('mobility', unreal.ComponentMobility.STATIC)
    comp.set_static_mesh(mesh)
    comp.set_collision_profile_name('BlockAll' if stops else 'NoCollision')
    if not shades:
        comp.set_editor_property('cast_shadow', False)
    if gone_m:
        comp.set_cull_distances(0, int(gone_m * 100))
    if hierarchical:
        comp.set_editor_property('instance_lod_distance_scale', web_levels.scale(rows, *measured(mesh), distances))
    comp.add_instances([unreal.Transform(cm(*r[0:3]), turned(r[3:7]).rotator(), unreal.Vector(r[7], r[9], r[8])) for r in rows], False, False)
    if len(rows[0]) > 10:   # the web's own tint of each piece, and what paints a stand-in house's front, for a material to read
        comp.set_num_custom_data_floats(len(rows[0]) - 10)
        for i, r in enumerate(rows):
            for c, v in enumerate(r[10:]):
                comp.set_custom_data_value(i, c, v, False)
    return comp


for u in tiles:
    key = u.split('/')[1]
    rec, origin, outer, made = M['tiles'][key], M['tiles'][key]['origin'], key == 'outer', []
    for row, mesh in tile_meshes[u]:
        a = tag(stand(mesh, origin), u, f"{key}__{row['name']}", row['layer'], always=outer)
        water = row['material'].startswith('water_surface')
        a.static_mesh_component.set_collision_profile_name('BlockAll' if row['layer'] in WALKABLE and not water else 'NoCollision')
        if tb.lies_flat(row['material']):   # as on the web: a road lies a few centimetres over the ground, and its edge would draw a black line there
            a.static_mesh_component.set_editor_property('cast_shadow', False)
        if row['layer'] == 'horizon':   # 200 km of ground and lake: to look at, and nothing else is reckoned from it
            for k, v in {'affect_dynamic_indirect_lighting': False, 'affect_distance_field_lighting': False, 'visible_in_ray_tracing': False}.items():
                a.static_mesh_component.set_editor_property(k, v)
        made.append(a)
    path = EXPORT / u / 'instances.json'
    rows = json.loads(path.read_text()) if path.is_file() else {'instances': [], 'structures': []}
    counted = {}
    if rows['instances']:
        a = tag(actors.spawn_actor_from_class(unreal.Actor, cm(*origin)), u, f'{key}__instances', 'instances', always=outer)
        for i in rows['instances']:
            f = folder('prototypes/' + i['prototype'])
            mesh = unreal.load_asset(f"{f}/{i['prototype']}_L0")
            if mesh is None:
                error(u, f"prototype {i['prototype']} is not in the project")
                continue
            p = M['prototypes'][i['prototype']]
            # Plants are small and many: the graphics chip picks their level one by one, and no tree of clusters is kept for them.
            comp = instanced(a, mesh, i['rows'], len(p['levels']) > 1 and i['layer'] != 'flora', p.get('gone_beyond_m'), p.get('casts_shadow', True), p.get('solid', False), [lv['distance_m'] for lv in p['levels']])
            counted[i['layer']] = counted.get(i['layer'], 0) + comp.get_instance_count()
        made.append(a)
    stood = 0
    for s in rows['structures']:
        found = assets_in(folder('masters/' + JOB['master_names'][f"assets/{s['asset']}"]), unreal.StaticMesh)
        if not found:
            error(u, f"{s['id']}: its master is not in the project")
            continue
        at, q, scale = decompose(s['matrix'])
        world_at = [origin[i] + at[i] for i in range(3)]
        for n, mesh in enumerate(sorted(found, key=lambda o: o.get_name())):
            grade = s['grade']['value'] if isinstance(s['grade'], dict) else s['grade']   # its reasons stay in instances.json
            more = [f"structure:{s['id']}", f'grade:{grade}'] + (['review_required'] if s.get('review_required') else [])
            a = tag(stand(mesh, world_at, q, scale), u, s['id'] + (f'__{n}' if n else ''), 'structures', more, always=outer)
            a.static_mesh_component.set_collision_profile_name('BlockAll')
            made.append(a)
        stood += 1
    r = save(u, made)
    r.update(actors=len(made), instances=counted, structures=stood, meshes=len(tile_meshes[u]))
lap('tiles', t)

# --- the year's frame: daylight from the web's own sun, and where a visitor starts ---
if 'frame/year' in JOB['import']:
    def looking(x, y, z):   # renderer direction -> Unreal rotation
        return unreal.Rotator(pitch=math.degrees(math.atan2(y, math.hypot(x, z))), yaw=math.degrees(math.atan2(z, x)), roll=0)

    def put(cls, label, at=(0, 0, 0), rot=None):
        a = actors.spawn_actor_from_class(cls, cm(*at), rot or unreal.Rotator(0, 0, 0))
        return tag(a, 'frame/year', f'Year_{label}', 'frame', always=True)
    frame, result['daylight'] = tile_frame.frame(M['scene'], put, looking)
    save('frame/year', frame)

lap('total', t0)
Path(JOB['result']).write_text(json.dumps(result, indent=1, sort_keys=True))
unreal.log_warning('CHICAGO_TILES_COMPLETE ' + json.dumps({'units': len(result['units']), 'errors': len(result['errors']), 'seconds': result['seconds']}))
