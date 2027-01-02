#!/usr/bin/env python3
"""Hold run_tiles.py to its update contract (T-1358) in a real project, with a real engine.

    python3 test_tiles_contract.py --engine <UE> --source <chicago/4d> --work <empty dir> [--wrap '<cmd>']

It exports two tiles of 1835, imports them, and then does to the project what a season of
work does: the same export again, a file a person added, an actor a person placed, a changed
building under its old name, a tile that is gone, an export cut short, an import killed
half way and a swap cut off. Needs a browser and the editor (-nullrhi); about ten minutes.
The source is never changed: the changed building is changed in a clone of it.
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import time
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
PROJ, EXP = W / 'project', W / 'export'
done = []


def check(what, ok, more=''):
    done.append({'check': what, 'ok': bool(ok), **({'detail': more} if more else {})})
    print(('ok    ' if ok else 'FAIL  ') + what + (f'  ({more})' if more else ''), flush=True)


def export(source, tiles):
    r = subprocess.run([*a.wrap, 'node', str(HERE / 'export_tiles.mjs'), '--year', '1835', '--tiles', tiles, '--settle', '12', '--source', str(source), '--out', str(EXP)], capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stdout + r.stderr)
    return json.loads(r.stdout.strip().splitlines()[-1])


def boxes(name, *more, kind='boxes'):
    """An export of the page with a layer of plain boxes added to it (tile_capture.js --fixture)."""
    out = W / name
    r = subprocess.run([*a.wrap, 'node', str(HERE / 'export_tiles.mjs'), '--year', '1835', '--settle', '12', '--source', str(SRC), '--layers', f'fixture-{kind}', '--fixture', kind, '--out', str(out), *more], capture_output=True, text=True)
    return out, r


def bring(source=SRC, exp=EXP, *more, engine=a.engine, wrap=a.wrap):
    r = subprocess.run([sys.executable, str(HERE / 'run_tiles.py'), '--engine', str(engine), '--project-dir', str(PROJ), '--export', str(exp),
                        '--source', str(source), '--allow-partial', *(['--wrap', ' '.join(wrap)] if wrap else []), *more], capture_output=True, text=True)
    return (json.loads(r.stdout.strip().splitlines()[-1]) if r.returncode == 0 else None), r.stderr


def commandlet(script):
    """A person's edit, or a look inside, in the project itself."""
    f = W / 'person.py'
    f.write_text(script)
    out = W / 'person.json'
    out.unlink(missing_ok=True)
    subprocess.run([*a.wrap, str(a.engine / 'Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor'), str(next(PROJ.glob('*.uproject'))),
                    '-run=pythonscript', f'-script={f}', '-unattended', '-nullrhi', '-nosplash', '-nosound', rt.QUIET], env=dict(os.environ, OUT=str(out)), stdout=open(W / 'person.log', 'w'), stderr=subprocess.STDOUT)
    return json.loads(out.read_text()) if out.is_file() else None


LEVEL = '/Game/WebSlice/1835/Maps/Year1835'
LOOK = f"""
import json, os, unreal
unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).load_level('{LEVEL}')
wp = unreal.WorldPartitionBlueprintLibrary
wp.load_actors([d.guid for d in wp.get_actor_descs()])
out = {{}}
for x in unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors():
    c = x.get_component_by_class(unreal.StaticMeshComponent)
    m = c.get_editor_property('static_mesh') if c else None
    n = sum(i.get_instance_count() for i in x.get_components_by_class(unreal.InstancedStaticMeshComponent))
    out.setdefault(x.get_actor_label(), []).append([m.get_path_name() if m else None, m.get_num_triangles(0) if m else 0, n, [str(t) for t in x.get_editor_property('tags')]])
grid = {{}}      # the near one: the far forms have grids of their own, and see farther
for o in unreal.ObjectIterator(unreal.Object):
    cls = unreal.Object.get_class(o) if o else None
    if cls and cls.get_name() == 'RuntimePartitionLHGrid' and o.get_path_name().startswith('{LEVEL}.'):
        this = {{k: o.get_editor_property(k) for k in ('CellSize', 'LoadingRange')}}
        grid = this if not grid or this['LoadingRange'] < grid['LoadingRange'] else grid
out['the grid'] = [[None, 0, 0, [str(grid.get('CellSize')), str(grid.get('LoadingRange'))]]]
json.dump(out, open(os.environ['OUT'], 'w'))
"""
PLACE = f"""
import json, os, unreal
unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).load_level('{LEVEL}')
x = unreal.get_editor_subsystem(unreal.EditorActorSubsystem).spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(10000, 0, 500))
x.set_actor_label('a_person_put_this_here')
x.static_mesh_component.set_static_mesh(unreal.load_asset('/Engine/BasicShapes/Cube'))
ok = unreal.EditorLoadingAndSavingUtils.save_packages([x.get_package()], False)
json.dump(bool(ok), open(os.environ['OUT'], 'w'))
"""


def ours(look):
    return {k: v for k, v in look.items() if any('ChicagoTiles' in r[3] for r in v)}


# 1, 2: a first import, and the same again
export(SRC, '0,0,1,0')
first, err = bring()
check('a first import lands', first, err or f"{first['import']} units, {first['seconds']} s")
if not first:
    sys.exit(1)
look1 = commandlet(LOOK)
m = tb.load(EXP)
shown = ((m['scene'].get('shown') or {}).get('weather') or {}).get('cloud')
check("the year stands under the export's own weather", shown and (first['daylight']['sky'], first['daylight']['sky_from']) == (shown, 'the export'), f"{shown}; {first['daylight']}")
sky = [s['picture'] for s in first['caught_sky'] or []]
check("the dome shows the web's own sky", m['sky']['file'] in {f['path'] for f in m['files']} and 'T_Year_WebSky' in sky, f'{sky}')
check('no actor stands twice', all(len(v) == 1 for v in ours(look1).values()), f'{len(ours(look1))} actors')
check('every placed piece is in the level', sum(r[2] for v in ours(look1).values() for r in v) == sum(sum(t['instances'].values()) for t in m['tiles'].values()))
shapes = {p.stem for p in (PROJ / 'Content/WebSlice/1835/prototypes').rglob('*.uasset')}
grounds = {p.stem for p in (PROJ / 'Content/WebSlice/1835/tiles').rglob('*.uasset') if 'terrain' in p.stem}
far = [p.read_bytes() for p in (PROJ / 'Content/__ExternalActors__/WebSlice/1835').rglob('*.uasset')]
far = [b for b in far if b'WorldPartitionHLOD' in b]
check('beyond the loading range the ground and the placed pieces stand, as the engine built them',
      far and all(any(n.encode() in b for b in far for n in kind) for kind in (shapes, grounds)), f"{len(far)} far actors; {first.get('far')}")
before = rt.tree(PROJ, '1835')
again, err = bring(engine=Path('/no/engine'), wrap=[])
check('the same export again does nothing, and starts no editor', again and again.get('unchanged') and rt.tree(PROJ, '1835') == before, err)
with rt.alone(PROJ):
    r, err = bring()
check('a second import at the same time is refused', r is None and 'another import' in err and rt.tree(PROJ, '1835') == before, err.strip()[-120:])
whole = tb.verify(EXP, SRC)
units, hers = rt.wanted_units(whole, 'one', {}, True), rt.frame_digest
rt.frame_digest = lambda: 'another light'
other = rt.wanted_units(whole, 'one', {}, True)
rt.frame_digest = hers
check("a change of light is the frame's alone", [u for u in units if units[u] != other[u]] == ['frame/year'])
hers, holds = rt.SOLID_SINCE, {f'tiles/{k}' for k, v in whole['tiles'].items() if 'terrain' in {r['layer'] for r in v['meshes']}}
rt.SOLID_SINCE = [*hers, 'terrain']
other = rt.wanted_units(whole, 'one', {}, True)
rt.SOLID_SINCE = hers
check('a layer made solid brings in the tiles that hold it, and no more', holds and {u for u in units if units[u] != other[u]} == holds)
shape = next(p for t in whole['tiles'].values() for p in sorted(t['uses']) if p.startswith('prototypes/'))
farther = json.loads(json.dumps(whole))
farther['prototypes'][Path(shape).stem]['gone_beyond_m'] = 4321
other = rt.wanted_units(farther, 'one', {}, True)
check('a shape drawn farther off brings in itself and the tiles that hold it, and no more',
      {u for u in units if units[u] != other[u]} == {shape.removesuffix('.glb')} | {f'tiles/{k}' for k, v in whole['tiles'].items() if shape in v['uses']})

# 3: a person's own work, in the year's folder and in its level
mine = PROJ / 'Content/WebSlice/1835/tiles/e0_n0/my_notes.uasset'
mine.write_bytes(b'a file the importer did not make')
check('a person places an actor in the level', commandlet(PLACE))
theirs = {f for f in rt.tree(PROJ, '1835') if f not in before}
held = {f: tb.sha256(PROJ / f) for f in theirs}

# 4: an export cut short, an import that dies, a swap cut off: the project stays as it was
now = rt.tree(PROJ, '1835')
cut = W / 'cut'
rt.clone(EXP, cut)
next((cut / 'tiles').glob('*/tile.glb')).write_bytes(b'glTF')
r, err = bring(exp=cut)
check('an export with a cut-short file is refused', r is None and 'not whole' in err and rt.tree(PROJ, '1835') == now, err.strip()[-120:])

# one ground: the web's coarse base under it is left out, or its long triangles stand over a bank and what is laid on it
sheets = m['notes'].get('ground') or {}
check('the ground is drawn once at every place', sheets.get('points', 0) > 1000 and not sheets['twice'] and sheets['widest_m'] < 0.01 and sheets['over_field_m'] < 0.25, str(sheets))
r = subprocess.run([*a.wrap, 'node', str(HERE / 'export_tiles.mjs'), '--year', '1835', '--tiles', '0,0,1,0', '--layers', 'terrain', '--sabotage', 'base', '--source', str(SRC), '--out', str(W / 'ground-twice')], capture_output=True, text=True)
check('an export with a second ground over the first is refused', r.returncode and 'drawn at two heights' in r.stdout + r.stderr and not (W / 'ground-twice/MANIFEST.json').exists(), next((x for x in (r.stdout + r.stderr).splitlines() if 'two heights' in x), 'no such refusal')[-200:])
out, r = boxes('boxes')
box = tb.load(out) if r.returncode == 0 else None
got = ts.triangles(out, box) if box else {}
check('a box of one material keeps its six sides', got == {'fixture-boxes': 60}, (r.stdout + r.stderr)[-200:] if box is None else f"{dict(got)}, for five boxes of 12")
out, r = boxes('boxes-one-side', '--sabotage', 'sides')
check('an export that loses the sides of a box is refused', r.returncode and 'triangles differ from what the web draws' in r.stdout + r.stderr and not (out / 'MANIFEST.json').exists(), next((x for x in (r.stdout + r.stderr).splitlines() if 'triangles differ' in x), 'no such refusal')[-160:])
out, r = boxes('steps', kind='steps')
box = tb.load(out) if r.returncode == 0 else None
got = ts.triangles(out, box) if box else {}
check('a short piece between two steps of the walk is found', got == {'fixture-steps': 120} and box['notes']['readBeside']['fixture-steps']['met_only_when_stood_in'] > 0, (r.stdout + r.stderr)[-200:] if box is None else f"{dict(got)}, {box['notes']['readBeside']['fixture-steps']}")
out, r = boxes('steps-passed-by', '--sabotage', 'steps', kind='steps')
check('an export that leaves out a piece nobody stood beside is refused', r.returncode and 'nobody stood beside it' in r.stdout + r.stderr and not (out / 'MANIFEST.json').exists(), next((x for x in (r.stdout + r.stderr).splitlines() if 'nobody stood' in x), 'no such refusal')[-160:])
out, r = boxes('model-late', '--sabotage', 'model')
check('a page that opened without a model is opened again', r.returncode == 0 and 'opened again' in r.stdout and (out / 'MANIFEST.json').exists(), next((x for x in (r.stdout + r.stderr).splitlines() if 'opened again' in x or 'REFUSED' in x), 'nothing said')[-200:])
out, r = boxes('model-gone', '--sabotage', 'model-gone')
check('a model that never arrives is named and refused', r.returncode and 'did not arrive' in r.stdout + r.stderr and not (out / 'MANIFEST.json').exists(), next((x for x in (r.stdout + r.stderr).splitlines() if 'REFUSED' in x), 'no such refusal')[-200:])
out, r = boxes('colours', kind='colours')
box = tb.load(out) if r.returncode == 0 else None
grey = {} if box is None else {m.rsplit('_', 1)[0]: ts.mean_colour(out, m) for m in box['materials']}
check('a colour kept as linear light is written as sRGB, and one in sRGB stays', set(grey) == {'fixture_srgb', 'fixture_linear'} and all(abs(v - 124) <= 1 for c in grey.values() for v in c) and box['notes']['linearColours'] == ['fixture_linear'], (r.stdout + r.stderr)[-200:] if box is None else f"{grey}, {box['notes']['linearColours']}")
out, r = boxes('houses', kind='houses')
box = tb.load(out) if r.returncode == 0 else None
# two houses, 10 m wide, 8 and 20 m high: the band stands 0.05 of the height out from each wall, and the shared walls stay as they were
top = [] if box is None else sorted({round(float(ts.np.ptp(t[..., 0])), 2) for t in ts.np.concatenate([t for k in box['tiles'] for _, _, t in ts.parts(out, k, lambda layer, mat: True)]) if ts.np.ptp(t[:, 1]) < .01})
check("a stand-in house has the cornice the web's shader gives it by its height", bool(box) and ts.triangles(out, box) == {'fixture-houses': 52} and not ts.lies_folded(out, box) and {10.8, 12.0} <= set(top) and top[-1] == 12.0 and [ts.shape(out / 'prototypes' / f'{k}.glb').shape[0] for k in box['prototypes']] == [8],
      (r.stdout + r.stderr)[-200:] if box is None else f'roofs {top} m wide, {dict(ts.triangles(out, box))}')
# what the web's shader paints their fronts from: kind, frame, seed and lot as they are, the size in metres, and the corners of the shared wall
told = ts.fronts(out, box) if box else None
check("a stand-in house carries the numbers its painted front is drawn from", bool(box) and sorted(told[0]) == [[1, 3, ts.np.float32(.1), ts.np.float32(7.6), 10, 8, 6], [5, 0, 0, 0, 10, 20, 6]] and not told[1] and not told[2], str(told))
out, r = boxes('houses-blank', '--sabotage', 'blank', kind='houses')
box = tb.load(out) if r.returncode == 0 else None
check('without them no wall is called painted', bool(box) and ts.fronts(out, box) == ([], [], []) and not any(k.startswith('context_facade') for k in box['materials']), (r.stdout + r.stderr)[-200:])
out, r = boxes('houses-folded', '--sabotage', 'folded', kind='houses')
check('a shape that only the shader opens is refused while it lies folded', r.returncode and 'have no area' in r.stdout + r.stderr and not (out / 'MANIFEST.json').exists(), next((x for x in (r.stdout + r.stderr).splitlines() if 'no area' in x), 'no such refusal')[-200:])
out, r = boxes('edges', kind='edges')
box = tb.load(out) if r.returncode == 0 else None
check('a strip keeps the soft edge the web gives it, and a solid middle', bool(box) and ts.triangles(out, box) == {'fixture-edges': 8} and ts.soft_edges(out, box) == 4 and sorted(v.get('soft_edges', False) for v in box['materials'].values()) == [False, True],
      (r.stdout + r.stderr)[-200:] if box is None else f"{ts.soft_edges(out, box)} faded of {dict(ts.triangles(out, box))}")
out, r = boxes('levels', kind='levels')
box = tb.load(out) if r.returncode == 0 else None
check('a piece with a near and a far shape is carried in its near one', bool(box) and ts.triangles(out, box) == {'fixture-levels': 80}, (r.stdout + r.stderr)[-200:] if box is None else f"{dict(ts.triangles(out, box))}")
out, r = boxes('levels-from-above', '--sabotage', 'levels', kind='levels')
check('one that only a walker sees near is not called undrawn', r.returncode and 'beside a walker' in r.stdout + r.stderr and not (out / 'MANIFEST.json').exists(), next((x for x in (r.stdout + r.stderr).splitlines() if 'walker' in x), 'no such refusal')[-200:])
out, r = boxes('walk', kind='walk')
box = tb.load(out) if r.returncode == 0 else None
check('a walk laid 4,000 repeats out is brought near nought', bool(box) and ts.triangles(out, box) == {'fixture-walk': 400} and not ts.stretched(out, box), (r.stdout + r.stderr)[-200:] if box is None else f"{ts.stretched(out, box)}")
out, r = boxes('walk-far', '--sabotage', 'positions', kind='walk')
check('an export that leaves it there is refused', r.returncode and 'too far from nought' in r.stdout + r.stderr and not (out / 'MANIFEST.json').exists(), next((x for x in (r.stdout + r.stderr).splitlines() if 'too far' in x), 'no such refusal')[-200:])
clone = W / 'source'
rt.clone(SRC, clone)
rows = [(k, s) for k in m['tiles'] for s in tb.placements(EXP, k)['structures']]
(tile, changed), (_, donor) = rows[0], rows[-1]
shutil.copy2(SRC / 'assets' / donor['asset'], clone / 'assets' / changed['asset'])
receipt = export(clone, '0,0,1,0')
check('a changed building changes its own tile only', receipt['changed'] == [tile], f"{receipt['tiles_changed']} of {receipt['tiles']} tiles, {receipt['files_written']} files written")
dead = W / 'dead/Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS'
dead.mkdir(parents=True)
(dead / 'UnrealEditor').write_text('#!/bin/sh\nexit 9\n')
(dead / 'UnrealEditor').chmod(0o755)
r, err = bring(clone, engine=W / 'dead', wrap=[])
check('an import that dies leaves the project as it was', r is None and rt.tree(PROJ, '1835') == now, err.strip()[-120:])
r, err = bring(clone, EXP, '--stop-swap-after', '1')
check('a swap cut off is undone', r is None and rt.tree(PROJ, '1835') == now, err.strip()[-120:])

# 5: the changed building, under its old name
t0 = time.time()
r, err = bring(clone)
check('the change goes in', r and r['import'] < first['import'], err or f"{r['import']} units of {first['import']}, {round(time.time() - t0)} s")
look2 = commandlet(LOOK)
want = [v[0] for k, v in look1.items() if k.split('__')[0] == donor['id']]
have = [v[0] for k, v in look2.items() if k.split('__')[0] == changed['id']]
was = [v[0] for k, v in look1.items() if k.split('__')[0] == changed['id']]
led = json.loads((PROJ / 'ChicagoTiles/1835.json').read_text())
other = [f for u in led['units'].values() for f, h in u['files'].items() if tb.sha256(PROJ / f) != h]
check('what the change did not bring is still what the ledger says', not other, f"{len(other)} files are not, {other[:3]}; {r and r.get('kept_files_put_back')} put back")
check('the building really is the new one', sorted(x[1] for x in have) == sorted(x[1] for x in want) and all(x[0] for x in have), f"{sum(x[1] for x in was)} triangles became {sum(x[1] for x in have)}")
check('nothing stands twice after an update', all(len(v) == 1 for v in ours(look2).values()) and len(ours(look2)) == len(ours(look1)) - len(was) + len(have))
check("a person's file and actor are still there, byte for byte", all(tb.sha256(PROJ / f) == h for f, h in held.items()) and 'a_person_put_this_here' in look2, f'{len(held)} files')

# 6: a tile that is gone
export(clone, '0,0,0,0')
r, err = bring(clone)
look3 = commandlet(LOOK)
left = {t for v in ours(look3).values() for x in v for t in x[3] if t.startswith('unit:tiles/')}
check('a tile that is gone takes its own actors and files with it', r and r['retire'] and left == {'unit:tiles/e0_n0'} and not list((PROJ / 'Content/WebSlice/1835/tiles/e1_n0').glob('*.uasset')), err or f"{r['retire']} units retired")
check("a person's work outlives that too", all(tb.sha256(PROJ / f) == h for f, h in held.items()) and 'a_person_put_this_here' in look3)

# 7: back to the import before
subprocess.run([sys.executable, str(HERE / 'run_tiles.py'), '--project-dir', str(PROJ), '--year', '1835', '--rollback'], check=True, stdout=subprocess.DEVNULL)
look4 = commandlet(LOOK)
check('a rollback brings the last import back', look4 == look2)

# 8: an option of the level's own, on a level that is there already
r, err = bring(clone, EXP, '--loading-range', '900')
look5 = commandlet(LOOK)
check('the streaming cells are the tiles', look1['the grid'][0][3] == ['20000', '120000'], str(look1['the grid'][0][3]))
check('a new loading range reaches a level made before', r and look5['the grid'][0][3] == ['20000', '90000'], err or f"{look5['the grid'][0][3]}, {r['import']} units imported")

(W / 'contract.json').write_text(json.dumps(done, indent=1))
bad = [d for d in done if not d['ok']]
print(f'{len(done) - len(bad)} of {len(done)} hold')
sys.exit(1 if bad else 0)
