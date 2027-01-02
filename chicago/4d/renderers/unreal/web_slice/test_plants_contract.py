#!/usr/bin/env python3
"""Hold a year's packed ground plants to their contract (T-4699) in a real project, with a real engine.

    python3 test_plants_contract.py --engine <UE> --source <chicago/4d> --work <empty dir> [--wrap '<cmd>']

It exports one tile of 1835 and packs its plants, imports them, and then does what must change nothing,
what must change the plants alone, and what must be refused. Each check has one beside it that has to
fail. Needs a browser and the editor (-nullrhi).
"""
import argparse
import collections
import json
import math
import os
import shutil
import struct
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import run_tiles as rt  # noqa: E402
import tile_sources as ts  # noqa: E402
import tiles_bundle as tb  # noqa: E402

p = argparse.ArgumentParser()
p.add_argument('--engine', type=Path, required=True)
p.add_argument('--source', type=Path, required=True)
p.add_argument('--work', type=Path, required=True)
p.add_argument('--wrap', type=lambda s: s.split(), default=[])
a = p.parse_args()
W, SRC = a.work.resolve(), a.source.resolve()
W.mkdir(parents=True, exist_ok=True)
if any(W.iterdir()):
    sys.exit(f'{W} is not empty')
PROJ, EXP, KEY = W / 'project', W / 'export', 'e0_n-1'
PLANTS = PROJ / rt.plants_dir('1835')
done = []


def check(what, ok, more=''):
    done.append(bool(ok))
    print(('ok    ' if ok else 'FAIL  ') + what + (f'  ({more})' if more else ''), flush=True)


def export(*more):
    r = subprocess.run([*a.wrap, 'node', str(HERE / 'export_tiles.mjs'), '--year', '1835', '--tiles', '0,-1,0,-1', '--settle', '12', '--source', str(SRC), '--out', str(EXP), *more], capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr


def bring(exp=EXP, *more):
    r = subprocess.run([sys.executable, str(HERE / 'run_tiles.py'), '--engine', str(a.engine), '--project-dir', str(PROJ), '--export', str(exp),
                        '--source', str(SRC), '--allow-partial', *(['--wrap', ' '.join(a.wrap)] if a.wrap else []), *more], capture_output=True, text=True)
    return (json.loads(r.stdout.strip().splitlines()[-1]) if r.returncode == 0 else None), r.stderr


def held():
    """{shape: (triangles, drawn to, casts a shadow, custom numbers, collides, the surfaces its own hang from)} for the holder in the level, or None without one."""
    f, out = W / 'look.py', W / 'look.json'
    out.unlink(missing_ok=True)
    f.write_text("""import json, os, unreal
unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).load_level('/Game/WebSlice/1835/Maps/Year1835')
wp = unreal.WorldPartitionBlueprintLibrary
wp.load_actors([d.guid for d in wp.get_actor_descs()])
found = [x for x in unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors() if 'ChicagoPlants' in [str(t) for t in x.tags]]
json.dump([{str(c.component_tags[0])[6:]: [c.static_mesh.get_num_triangles(0), c.get_editor_property('instance_end_cull_distance'), c.cast_shadow, c.get_editor_property('num_custom_data_floats'), str(c.get_collision_profile_name()), sorted({c.get_material(i).get_editor_property('parent').get_name() for i in range(c.get_num_materials())})]
            for c in x.get_components_by_class(unreal.InstancedStaticMeshComponent)} for x in found], open(os.environ['OUT'], 'w'))
def levels(c):
    b, mesh = c.static_mesh.get_bounds(), c.static_mesh
    return {'levels': mesh.get_num_lods(), 'later': c.get_editor_property('instance_lod_distance_scale'), 'radius': b.sphere_radius, 'box': [b.box_extent.x, b.box_extent.y, b.box_extent.z],
            'clear': list(c.get_editor_property('custom_primitive_data').get_editor_property('data'))}
json.dump([{str(c.component_tags[0])[6:]: levels(c) for c in x.get_components_by_class(unreal.InstancedStaticMeshComponent)} for x in found], open(os.environ['OUT'] + '.levels', 'w'))
""")
    subprocess.run([*a.wrap, str(a.engine / 'Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor'), str(next(PROJ.glob('*.uproject'))),
                    '-run=pythonscript', f'-script={f}', '-unattended', '-nullrhi', '-nosplash', '-nosound', rt.QUIET], env=dict(os.environ, OUT=str(out)), stdout=open(W / 'look.log', 'w'), stderr=subprocess.STDOUT)
    return json.loads(out.read_text()) if out.is_file() else None


def off(size):
    """How far from the web's metres the level of a middling plant changes, at most, as a share, by what `held` read last. The engine takes the plant's own
    size for it (NaniteCullingCommon.ush, ScreenSize: the length of the mesh's half box times the plant's scale) and the importer the mesh's sphere."""
    out = 0
    for s, v in json.loads((W / 'look.json.levels').read_text())[0].items():
        wide, high = size[s]
        if v['levels'] > 1:
            out = max(out, abs(v['later'] * math.hypot(v['box'][0] * wide, v['box'][1] * wide, v['box'][2] * high) / v['radius'] - 1))
    return out


code, said = export('--plants', '5')
check('plants without an export of the year are refused', code == 1 and 'export the year first' in said, said.strip()[-160:])
code, said = export()
if code:
    sys.exit(said)
bare = tb.load(EXP)
shutil.copytree(EXP, W / 'bare')
code, said = export('--plants', '5')
m = tb.load(EXP)
check('the plants of a tile are packed and joined to its export', code == 0 and list(m.get('plants', {}).get('tiles', {})) == [KEY] and tb.verify(EXP, SRC), said.strip()[-300:])
unlike, count = ts.packed_plants(str(EXP), m)
check("the packed file holds what the web dealt, kind by kind", not unlike and sum(count.values()) == sum(m['plants']['tiles'][KEY]['plants'].values()) > 20000, f'{sum(count.values())} plants of {len(count)} kinds')
b = bytearray((EXP / f'plants/{KEY}.bin').read_bytes())
at = 32 + 4 * struct.unpack_from('<I', b, 24)[0]
for _ in range(struct.unpack_from('<I', b, 28)[0]):
    at += 28 + struct.unpack_from('<I', b, at)[0]
while not struct.unpack_from('<I', b, at + 8)[0]:
    at += 12
first = struct.unpack_from('<I', b, at)[0] + 8                      # the first run of the first patch that has plants
struct.pack_into('<H', b, first + 2, struct.unpack_from('<H', b, first + 2)[0] - 1)
shutil.copytree(EXP, W / 'one-less')
(W / f'one-less/plants/{KEY}.bin').write_bytes(b)
check('one plant fewer in the file is found', KEY in ts.packed_plants(str(W / 'one-less'), m)[0], str(ts.packed_plants(str(W / 'one-less'), m)[0])[:200])
before = {f['path']: f['sha256'] for f in m['files']}
code, said = export('--plants', '5')
check('packing again changes nothing and opens no browser', code == 0 and 'town ready' not in said and {f['path']: f['sha256'] for f in tb.load(EXP)['files']} == before, said.strip()[-200:])

r, err = bring(W / 'one-less')
check('an export with another packed file than it names is refused', r is None and 'not the bytes' in err and not (PROJ / 'ChicagoTiles/1835.json').exists(), err.strip()[-160:])
r, err = bring()
check('a first import brings the plants in', r and r['imported_units']['plants'] == 1 and tb.sha256(PLANTS / f'{KEY}.bin') == before[f'plants/{KEY}.bin'], err.strip()[-300:])
look, want = held(), {s['id']: [m['prototypes'][s['id']]['levels'][0]['triangles'], int(s['gone_m'] * 100), False, *((5, 'NoCollision', ['M_Year_Sward_Far']) if s.get('fades_m') else (3, 'NoCollision', ['M_Year_Sward']))] for s in m['plants']['shapes']}
check('the level holds every shape once, and it draws as far, casts no shadow and stops nobody', look == [want], f'{len(want)} shapes' if look == [want] else f"{len(look or [])} holders; {[(k, v, want.get(k)) for k, v in (look or [{}])[0].items() if v != want.get(k)][:3]}")
size = {s['id']: s['size'] for s in m['plants']['shapes']}
check("a plant changes its level where the web changes it, however small it stands", off(size) < 0.002, f'{off(size) * 100:.2f}% off at most; a plant stands at {min(x for v in size.values() for x in v)} of its mesh and more')
clear = {s['id']: [*(s.get('clear_m') or (0, 0)), *(s.get('ends_m') or (0, 0))] for s in m['plants']['shapes']}
told = {k: v['clear'] for k, v in json.loads((W / 'look.json.levels').read_text())[0].items()}
check('each shape knows how close a visitor comes before it goes, and a tuft where it ends', set(told) == set(clear) and all(any(any(v[i:i + 2]) for v in clear.values()) for i in (0, 2)) and all(len(told[k]) == len(v) and all(abs(x - y) < 1e-5 for x, y in zip(told[k], v)) for k, v in clear.items()), f'{sum(any(v[:2]) for v in clear.values())} and {sum(any(v[2:]) for v in clear.values())} of {len(clear)}')
kinds = collections.Counter(s['set'] for s in m['plants']['shapes'])
mid = sum(t['plants'].get('flora-mid|', 0) for t in m['plants']['tiles'].values())
check("the web's middle cards stand among its tufts", kinds['flora-mid'] >= 1 and mid > 2000, f'{mid} cards of {kinds["flora-mid"]} shapes')
state = rt.tree(PROJ, '1835')
r, err = bring()
check('the same import again does nothing', r and r.get('unchanged') and rt.tree(PROJ, '1835') == state, err.strip()[-160:])
mine = PLANTS / 'a-person-put-this-here.txt'
mine.write_text('mine')
(PLANTS / f'{KEY}.bin').unlink()
r, err = bring()
check('a packed file that went missing comes back, and nothing else is imported', r and r['import'] == 1 and tb.sha256(PLANTS / f'{KEY}.bin') == before[f'plants/{KEY}.bin'] and held() == [want], err.strip()[-160:] or str(r and r['import']))
def far_apart(root, m, key):
    """The far prairie beside the ground and not in it: what the export says of it, and how many of the tile's own grounds bring their share of it."""
    b = (root / f'tiles/{key}/ground.glb').read_bytes()
    grounds = json.loads(b[20:20 + struct.unpack_from('<I', b, 12)[0]])['materials']
    far = m.get('far_layer') or {}
    return 0 < far.get('start_m', 0) < far.get('full_m', 0) and far['file'] in {f['path'] for f in m['files']}, sum(g.get('occlusionTexture', {}).get('strength') == 0 for g in grounds)


told, shares = far_apart(EXP, m, KEY)
check("the ground comes without the web's far prairie, which lies beside it with its distances", told and shares >= 1, f"from {m['far_layer']['start_m']} m, whole at {m['far_layer']['full_m']} m, {shares} grounds" if told else 'not told')
near = json.loads((EXP / 'MANIFEST.json').read_text())
del near['far_layer']
shutil.copytree(EXP, W / 'painted-far')
(W / 'painted-far/MANIFEST.json').write_text(json.dumps(near))
r, err = bring(W / 'painted-far')
check('an export with the far prairie painted into its ground is refused', r is None and 'export the year again' in err, err.strip()[-160:])
shutil.copytree(EXP, W / 'dull')
dull = json.loads((W / 'dull/MANIFEST.json').read_text())
del dull['plants']['glow_most']
for s in dull['plants']['shapes']:
    del s['size']
plainly = lambda look: len(look) == 1 and {k: v[:-1] for k, v in look[0].items()} == {k: v[:-1] for k, v in want.items()} and all(v[-1] and 'M_Year_Sward' not in v[-1] for v in look[0].values())
(W / 'dull/MANIFEST.json').write_text(json.dumps(dull))
r, err = bring(W / 'dull')
check('plants whose corners say nothing of light keep the leaves of the year, and only they are imported', r and r['import'] == 1 and plainly(held()), err.strip()[-160:] or str(r and r['import']))
check('told nothing of their size, they change far too early, and that is seen', off(size) > 0.2, f'{off(size) * 100:.0f}% off at most')
r, err = bring(W / 'bare')
check('an export without plants is refused by a level that has them', r is None and 'has none: pack them' in err and held(), err.strip()[-160:])
r, err = bring(W / 'bare', '--drop-plants')
check('told to, it takes them away, and leaves what a person put there', r and r['retire'] and [x.name for x in PLANTS.iterdir()] == [mine.name] and held() == [], err.strip()[-160:])
# the web has moved on since they were packed: the year is written, and says that it stands there without its plants
stamp = Path(f'{EXP}.plants') / 'stamp.json'
stamp.write_text(json.dumps({**json.loads(stamp.read_text()), 'digest': 'of another web'}))
code, said = export('--force')
check('an export that cannot take the packed plants says so and ends with 3', code == 3 and 'THE PLANTS ARE NOT IN THIS EXPORT' in said and 'plants' not in tb.load(EXP), said.strip()[-160:])
code, said = export()
check('so does the next, which finds nothing else to do', code == 3 and '"unchanged":true' in said, said.strip()[-160:])
code, said = export('--drop-plants')
check('told to go without them, it ends well', code == 0, said.strip()[-160:])
print(f"{sum(done)} of {len(done)} ok")
sys.exit(0 if all(done) else 1)
