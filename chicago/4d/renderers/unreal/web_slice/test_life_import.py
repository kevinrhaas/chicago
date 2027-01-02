#!/usr/bin/env python3
"""Hold the import of a year's people (run_tiles.py, life_year.py, import_life.py) to its contract, in a real project with a real engine.

    /usr/bin/python3 test_life_import.py --engine <UE> --source <chicago/4d> --project <a project that holds the year and its people>
        --export <the tiles export it came from> --life <the life export it came from> --work <empty dir> [--wrap '<cmd>']

It works on a clone of the project, which costs no room, and never touches the project itself. It looks at what was imported, does what
must change nothing, what must change one dress alone, and what must be refused. Each refusal is asked for in its own words.
"""
import argparse
import json
import os
import shutil
import struct
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import life_bundle as lb  # noqa: E402
import life_year as ly  # noqa: E402
import run_tiles as rt  # noqa: E402
import tiles_bundle as tb  # noqa: E402

p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
for n in ('engine', 'source', 'project', 'export', 'life', 'work'):
    p.add_argument('--' + n, type=Path, required=True)
p.add_argument('--wrap', type=lambda s: s.split(), default=[])
a = p.parse_args()
W = a.work.resolve()
W.mkdir(parents=True, exist_ok=True)
if any(W.iterdir()):
    sys.exit(f'{W} is not empty')
PROJ, LIFE, TOWN = W / 'project', W / 'life', W / 'town'
subprocess.run(['cp', '-cR', str(a.project.resolve()), str(PROJ)], check=True)
shutil.copytree(a.life, LIFE)
done = []


def check(what, ok, more=''):
    done.append(bool(ok))
    print(('ok    ' if ok else 'FAIL  ') + what + (f'  ({more})' if more else ''), flush=True)


def bring(*more, life=LIFE, export=a.export):
    r = subprocess.run([sys.executable, str(HERE / 'run_tiles.py'), '--engine', str(a.engine), '--project-dir', str(PROJ), '--export', str(export), '--source', str(a.source), '--allow-partial',
                        *(['--life', str(life)] if life else []), *(['--wrap', ' '.join(a.wrap)] if a.wrap else []), *more], capture_output=True, text=True)
    return (json.loads(r.stdout.strip().splitlines()[-1]) if r.returncode == 0 else None), r.stderr


def ledger():
    return json.loads((PROJ / f'ChicagoTiles/{YEAR}.json').read_text())


def files():
    return {f: tb.sha256(PROJ / f) for f in rt.tree(PROJ, YEAR)}


def stamped():
    """Put the copy's own hashes into its stamp again, as an export of what it now holds would have them."""
    m = json.loads((LIFE / 'LIFE.json').read_text())
    for f in m['files']:
        f.update(bytes=(LIFE / f['path']).stat().st_size, sha256=tb.sha256(LIFE / f['path']))
    m['payload_digest'] = tb.payload_digest(m['files'])
    (LIFE / 'LIFE.json').write_text(json.dumps(m))


m = lb.verify(a.life)
YEAR = m['scene']['id']
LIST = PROJ / ly.life_dir(YEAR) / 'people.bin'

# ---------------------------------------------------------------- what is there
led = ledger()
mine = {u for u in led['units'] if u.startswith('life/')}
check('the ledger has the surfaces, each dress and the holder', mine == {ly.SURFACES, ly.HOLDER, *(f'life/dresses/{d}' for d in m['dresses'])}, f'{len(mine)} units')
check('each dress has three levels for copies, and its three movements', all(len(led['units'][u]['levels']) == 3 and len(led['units'][u]['plays_s']) == 3 and all(v['vertices'] and v['optimize_for_instancing'] for v in led['units'][u]['levels']) for u in mine if 'dresses' in u))
told = ly.unpacked(LIST.read_bytes())
by = {q['id']: q for q in told['people']}
garments = ly.garments_of(a.life, m)
check('the packed list has everybody once', len(told['people']) == len(m['people']) == len(by) and set(by) == {q['id'] for q in m['people']}, f'{len(by)} people')
far = max(abs(x - y) for q in m['people'] for x, y in zip((*q['place'], q['heading_deg'], q['looks']['height'], *ly.numbers(q['looks'], garments[q['dress']])),
                                                       (*by[q['id']]['place'], by[q['id']]['heading_deg'], by[q['id']]['height'], *by[q['id']]['own'])))
check('where the export has them, in its colours', far < 1e-4, f'at most {far:.6f} off')
check('in the dress and the movement it says', all(by[q['id']]['dress'] == q['dress'] and by[q['id']]['plays'] == q['plays'] and bool(by[q['id']].get('path')) == bool(q.get('path')) for q in m['people']))
starts = [q['start'] for q in told['people'] if 'path' not in q]
check('and no two who stand begin at one moment', len(set(starts)) == len(starts), f'{len(starts)} stand')


def held():
    """{dress: [mesh, movements, copies, collides]} of the holder in the level, or None without one."""
    f, out = W / 'look.py', W / 'look.json'
    out.unlink(missing_ok=True)
    f.write_text(f"""import json, os, unreal
unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).load_level('{led['level']}')
found = [x for x in unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors() if 'ChicagoLife' in [str(t) for t in x.tags]]
json.dump([{{str(c.component_tags[0])[6:]: [c.get_editor_property('skinned_asset').get_name(), c.get_editor_property('transform_provider').get_name(), c.get_instance_count(), str(c.get_collision_profile_name())]
            for c in x.get_components_by_class(unreal.InstancedSkinnedMeshComponent)}} for x in found], open(os.environ['OUT'], 'w'))
""")
    with open(W / 'look.log', 'w') as log:
        subprocess.run([*a.wrap, str(a.engine / 'Engine/Binaries/Mac/UnrealEditor.app/Contents/MacOS/UnrealEditor'), str(next(PROJ.glob('*.uproject'))), '-run=pythonscript', f'-script={f}',
                        '-unattended', '-nullrhi', '-nosplash', '-nosound', rt.QUIET], env=dict(os.environ, OUT=str(out)), stdout=log, stderr=subprocess.STDOUT)
    return json.loads(out.read_text()) if out.is_file() else None


h = held()
check('the level has one holder, which names each dress and its movements and draws nobody itself', h is not None and len(h) == 1 and h[0] == {d: [f'dress_{d}', f'dress_{d}_Movements', 0, 'NoCollision'] for d in m['dresses']}, str(h)[:200])

# ---------------------------------------------------------------- what must change nothing
was, t = files(), (PROJ / f'ChicagoTiles/{YEAR}.json').stat().st_mtime_ns
got, said = bring()
check('the same people again change nothing and start no editor', got and got.get('unchanged') and files() == was and (PROJ / f'ChicagoTiles/{YEAR}.json').stat().st_mtime_ns == t, said[-200:] or f"{got['seconds']} s")
town = tb.verify(a.export, a.source)
plain = rt.wanted_units(town, rt.importer_digest(True), led['options'], True)
check("no other unit's stamp knows of the people: a year without them is built as before", all(led['units'][u]['stamp'] == s for u, s in plain.items()) and not any(u.startswith('life/') for u in plain), f'{len(plain)} units')

# ---------------------------------------------------------------- a list that was spoilt is brought again
whole = LIST.read_bytes()
LIST.write_bytes(whole[:-50])
got, said = bring('--plan')
check('a packed list that was cut short is brought again by the same command, and nothing else', got and got.get('units') == [ly.HOLDER] and not got['retired'], said[-150:] or str(got)[:150])
LIST.write_bytes(whole)

# ---------------------------------------------------------------- what must be refused
got, said = bring(life=None)
check('a run that brings no people is refused while the level has them', got is None and '--drop-life' in said and files() == was, said.strip()[-170:])
got, said = bring('--plan', '--drop-life', life=None)
check('and takes them out, and nothing else, when it is told to', got and not got['units'] and set(got['retired']) == mine, said[-100:] or f"{len(got['retired'])} units")
got, said = bring('--plan', '--drop-life')
check('but not when it is told to bring some as well', got is None and 'one of the two' in said, said.strip()[-120:])
subprocess.run(['cp', '-cR', str(a.export.resolve()), str(TOWN)], check=True)
(TOWN / 'LIFE.json').write_text('{')
got, said = bring('--plan', life=None, export=TOWN)
check('people beside the tiles are read without --life', got is None and 'LIFE.json is damaged' in said, said.strip()[-120:])
got, said = bring('--plan', '--drop-life', life=None, export=TOWN)
check('and with --drop-life they are not looked at, and those in the level go', got and not got['units'] and set(got['retired']) == mine, said[-150:] or f"{len(got['retired'])} units")
(TOWN / 'LIFE.json').unlink()
stray = LIFE / 'life/dresses/extra.glb'
stray.write_bytes(b'x')
got, said = bring()
check('a file the export does not name is refused', got is None and 'does not name' in said and files() == was, said.strip()[-150:])
stray.unlink()
row = LIFE / 'life/people.json'
kept = row.read_bytes()
row.write_bytes(kept.replace(b'"stand"', b'"sit"', 1))
got, said = bring()
check('changed people without a new stamp are refused', got is None and 'not whole' in said and files() == was, said.strip()[-150:])
row.write_bytes(kept)
stamp = json.loads((TOWN / 'MANIFEST.json').read_text())
both = next(e for e in stamp['inputs'] if e['path'].startswith('data/') and e['path'] in {x['path'] for x in m['inputs']})
both['sha256'] = '0' * 64
(TOWN / 'MANIFEST.json').write_text(json.dumps(stamp))
got, said = bring(export=TOWN)
check('a town made from other records is refused, though the people lie in a folder of their own', got is None and 'different records' in said and both['path'] in said and files() == was, said.strip()[-170:])

name = min(m['dresses'], key=lambda d: m['dresses'][d]['worn_by'])
glb = LIFE / m['dresses'][name]['file']
data = glb.read_bytes()
n = struct.unpack('<I', data[12:16])[0]


def cut_anew(doc):
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    glb.write_bytes(struct.pack('<4sII', b'glTF', 2, len(data) - n + len(text)) + struct.pack('<I4s', len(text), b'JSON') + text + data[20 + n:])
    stamped()


doc = json.loads(data[20:20 + n])
cut_anew({**doc, 'materials': doc['materials'] + [{'name': f'garment_upper__more_{k}', 'pbrMetallicRoughness': {'roughnessFactor': 1}} for k in range(10)]})
LOG = W / 'refused.log'
got, said = bring('--log', str(LOG))
check('a dress with more garments than there is room for is refused in plain words, before an editor starts', got is None and said.startswith('NOT IMPORTED') and f'the dress {name} cannot be joined' in said and 'Traceback' not in said and not LOG.exists(), said.strip()[-200:])
check('and leaves the project as it was, and no staging copy', files() == was and not (W / f'project.staging-{YEAR}').exists())

# ---------------------------------------------------------------- what must change one dress alone
hair = next(x for x in doc['materials'] if x['name'] == 'hair_cards')
hair['pbrMetallicRoughness']['baseColorFactor'][:3] = [.5, .3, .1]
cut_anew(doc)
got, said = bring()
now, after = ledger(), files()
changed = {u for u in now['units'] if now['units'][u]['stamp'] != led['units'].get(u, {}).get('stamp')}
check('a dress that was cut anew is joined and imported anew, with the holder, and no other', got and changed == {f'life/dresses/{name}', ly.HOLDER} and got['people']['dresses_imported'] == 1, said[-300:] or f"{sorted(changed)}, {got['seconds']} s, {got['people']['editor_starts']} start(s) of the editor")
others = {f for u, r in now['units'].items() if u not in changed for f in r['files']}
check('and the files of everything else stay as they were, byte for byte', all(after[f] == was[f] for f in others), f'{len(others)} files')
h = held()
check('and the level still has one holder with every dress', h is not None and len(h) == 1 and set(h[0]) == set(m['dresses']), str(h)[:120])
print(f"{done.count(False)} failed" if not all(done) else 'all passed')
if all(done):
    shutil.rmtree(PROJ)
    shutil.rmtree(TOWN)
sys.exit(not all(done))
