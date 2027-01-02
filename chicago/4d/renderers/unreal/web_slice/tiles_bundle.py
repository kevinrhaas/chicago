#!/usr/bin/env python3
"""Check a tiles export (export_tiles.mjs) and say what of it an engine must import.

    python3 tiles_bundle.py verify <export dir> [--source <chicago/4d>]
    python3 tiles_bundle.py --self-test

Stdlib only. The digests are tools/scene_bundle.py's own functions, so a tile, a file set
and a scene bundle are all named the same way. docs/unreal/TILES.md has the contract.

`verify` refuses an export with a missing, cut-short or changed file, a tile whose stamp is
not the stamp of its files, a placement of a prototype the export does not hold, counts that
do not add up, or (with --source) a building master that is not the one the export read.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2] / 'tools'))
from scene_bundle import payload_digest  # noqa: E402  the one digest scheme

SCHEMA = 'chicago4d-tiles/1'


class Refused(Exception):
    """The export is not whole; nothing may be imported from it."""


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for block in iter(lambda: f.read(1 << 20), b''):
            h.update(block)
    return h.hexdigest()


def canon(value) -> str:
    return json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=False)


def lies_flat(material: str) -> bool:
    """The ground, water and the trodden patches of 1893's lawns: none casts a shadow on the web. The patches lie 8 cm over the
    grass, as every walk does; with a shadow they would seem to float."""
    return '_baked_from_above' in material or 'water_surface' in material or 'fair_street_worn_' in material


def digest_of(value) -> str:
    return hashlib.sha256(canon(value).encode()).hexdigest()


def load(export: Path) -> dict:
    path = export / 'MANIFEST.json'
    if not path.is_file():
        raise Refused(f'{export} has no MANIFEST.json: the export did not finish')
    m = json.loads(path.read_text())
    if m.get('schema') != SCHEMA:
        raise Refused(f"schema {m.get('schema')!r}, this reader knows {SCHEMA!r}")
    return m


def tile_files(m: dict, key: str) -> list[dict]:
    return [f for f in m['files'] if f['path'].startswith(f'tiles/{key}/')]


def placements(export: Path, key: str) -> dict:
    path = export / 'tiles' / key / 'instances.json'
    return json.loads(path.read_text()) if path.is_file() else {'instances': [], 'structures': []}


def verify(export: Path, source: Path | None = None) -> dict:
    """The manifest, once every claim in it has been checked. Raises Refused."""
    m = load(export)
    wrong = []
    for f in m['files']:
        p = export / f['path']
        if not p.is_file():
            wrong.append(f"{f['path']}: missing")
        elif p.stat().st_size != f['bytes']:
            wrong.append(f"{f['path']}: {p.stat().st_size} bytes, the manifest says {f['bytes']}")
        elif sha256(p) != f['sha256']:
            wrong.append(f"{f['path']}: not the bytes the manifest names")
    if wrong:
        raise Refused(f'{len(wrong)} files are not whole: ' + '; '.join(wrong[:5]))
    if payload_digest(m['files']) != m['payload_digest']:
        raise Refused('payload_digest does not name these files')
    by = {f['path']: f for f in m['files']}
    read = {f['path']: f for f in m['inputs']}
    masters = {}
    for key, t in m['tiles'].items():
        stamp = dict(t['stamp'])
        digest = stamp.pop('digest')
        rows = placements(export, key)
        stands = {f"assets/{s['asset']}": s['id'] for s in rows['structures']}
        for path, who in stands.items():
            if path not in read:
                raise Refused(f'{who} stands on {path}, which the export never read')
        masters.update(stands)
        for name in t['uses']:
            if name not in by:
                raise Refused(f'tile {key} uses {name}, which the export does not hold')
        if payload_digest(tile_files(m, key)) != stamp['content'] or payload_digest([by[n] for n in t['uses']]) != stamp['uses'] or payload_digest([read[p] for p in stands]) != stamp['masters'] or digest_of(stamp) != digest:
            raise Refused(f'tile {key}: its stamp is not the stamp of its files')
        counts: dict[str, int] = {}
        for i in rows['instances']:
            if f"prototypes/{i['prototype']}.glb" not in t['uses']:
                raise Refused(f"tile {key} places {i['prototype']}, which it does not list")
            counts[i['layer']] = counts.get(i['layer'], 0) + len(i['rows'])
        if counts != t['instances'] or len(rows['structures']) != t['structures']:
            raise Refused(f'tile {key}: its placements do not add up to its counts')
    skies = [n for n in by if n.startswith('sky/')]
    if skies != ([m['sky']['file']] if m.get('sky') else []):
        raise Refused(f"the export's sky is {(m.get('sky') or {}).get('file')}, and it holds {skies}")
    m['masters'] = {}
    for path, who in sorted(masters.items()):
        m['masters'][path] = read[path]['sha256']
        if source is not None:
            p = source / path
            if not p.is_file():
                raise Refused(f'{path} ({who}) is not in {source}')
            if sha256(p) != read[path]['sha256']:
                raise Refused(f'{path} ({who}) is not the file the export read')
    return m


# ------------------------------------------------------------ units of import

def importable(m: dict, importer: str, options: dict, frame: str = '') -> dict[str, str]:
    """{unit: stamp}. A unit is the least an importer replaces: one material, prototype,
    building master or tile, and the year's frame (light, spawn). `importer` is the digest
    of the importing code, so a changed importer imports everything once more; `frame` is the
    digest of what only the frame is made by."""
    by = {f['path']: f['sha256'] for f in m['files']}
    units = {}
    for path, sha in by.items():
        kind = path.split('/')[0]
        if kind in ('materials', 'prototypes'):
            extra = m[kind].get(Path(path).stem) if kind == 'prototypes' else None
            units[f'{kind}/{Path(path).stem}'] = digest_of([importer, sha, extra])
    for path, sha in m['masters'].items():
        units[f'masters/{master_name(path)}'] = digest_of([importer, path, sha])
    for key, t in m['tiles'].items():
        units[f'tiles/{key}'] = digest_of([importer, t['stamp']['digest'], t['origin']])
    units['frame/year'] = digest_of([importer, frame, m['scene'], options, *([m['sky'], by[m['sky']['file']]] if m.get('sky') else [])])
    return units


def master_name(path: str) -> str:
    return ''.join(c if c.isalnum() else '_' for c in Path(path).name.removesuffix('.glb'))


def difference(units: dict[str, str], ledger: dict | None, broken: set[str] = frozenset()) -> dict:
    """What to import, what to retire and what to leave alone, against the last import."""
    had = {k: v['stamp'] for k, v in (ledger or {}).get('units', {}).items()}
    return {'import': sorted(k for k, s in units.items() if had.get(k) != s or k in broken),
            'retire': sorted(k for k in had if k not in units),
            'keep': sorted(k for k, s in units.items() if had.get(k) == s and k not in broken)}


# ------------------------------------------------------------------ self test

def _write(root: Path, tree: dict, inputs: list) -> None:
    files = []
    for name, data in tree.items():
        p = root / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
        files.append({'path': name, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()})
    by = {f['path']: f for f in files}
    uses = ['materials/m.glb', 'prototypes/p.glb']
    stamp = {'heightfield_sha256': 'h', 'content': payload_digest([f for f in files if f['path'].startswith('tiles/')]),
             'uses': payload_digest([by[u] for u in uses]), 'masters': payload_digest(inputs)}
    m = {'schema': SCHEMA, 'scene': {'id': '1835'}, 'files': files, 'payload_digest': payload_digest(files), 'inputs': inputs,
         'prototypes': {'p': {}}, 'materials': {'m': {}}, 'partial': False,
         'tiles': {'e0_n0': {'origin': [100, 0, -100], 'uses': uses, 'instances': {'trees': 2}, 'structures': 1, 'stamp': {**stamp, 'digest': digest_of(stamp)}}}}
    (root / 'MANIFEST.json').write_text(json.dumps(m))


def self_test() -> int:
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        root, src = Path(d) / 'x', Path(d) / 'src'
        (src / 'assets/gltf').mkdir(parents=True)
        (src / 'assets/gltf/a.glb').write_bytes(b'master')
        inputs = [{'path': 'assets/gltf/a.glb', 'bytes': 6, 'sha256': hashlib.sha256(b'master').hexdigest()}]
        rows = {'instances': [{'layer': 'trees', 'prototype': 'p', 'rows': [[0], [1]]}], 'structures': [{'id': 's', 'asset': 'gltf/a.glb'}]}
        tree = {'materials/m.glb': b'mm', 'prototypes/p.glb': b'pp', 'tiles/e0_n0/tile.glb': b'tt', 'tiles/e0_n0/instances.json': json.dumps(rows).encode()}
        _write(root, tree, inputs)
        m = verify(root, src)
        units = importable(m, 'i1', {})
        assert set(units) == {'materials/m', 'prototypes/p', 'masters/a', 'tiles/e0_n0', 'frame/year'}, units
        ledger = {'units': {k: {'stamp': s} for k, s in units.items()}}
        assert difference(units, ledger)['import'] == [], 'an unchanged export imports nothing'
        assert difference(units, ledger, {'prototypes/p'})['import'] == ['prototypes/p'], 'a damaged unit is imported again'
        assert len(difference(importable(m, 'i2', {}), ledger)['import']) == 5, 'a changed importer imports all'
        sky = {**m, 'sky': {'file': 'sky/web.gz'}, 'files': m['files'] + [{'path': 'sky/web.gz', 'sha256': 'one'}]}
        had = {'units': {k: {'stamp': s} for k, s in importable(sky, 'i1', {}).items()}}
        sky['files'][-1] = {'path': 'sky/web.gz', 'sha256': 'two'}
        assert difference(importable(sky, 'i1', {}), had)['import'] == ['frame/year'], 'another sky brings in the frame alone'
        gone = {'units': {**ledger['units'], 'tiles/e9_n9': {'stamp': 's'}}}
        assert difference(units, gone)['retire'] == ['tiles/e9_n9']

        def refused(change, why):
            _write(root, tree, inputs)
            change()
            try:
                verify(root, src)
            except Refused as e:
                assert why in str(e), f'{why!r} not in {e}'
                return
            raise AssertionError(f'took an export with: {why}')
        refused(lambda: (root / 'tiles/e0_n0/tile.glb').unlink(), 'missing')
        refused(lambda: (root / 'prototypes/p.glb').write_bytes(b'p'), 'bytes, the manifest says')
        refused(lambda: (root / 'prototypes/p.glb').write_bytes(b'pq'), 'not the bytes')
        refused(lambda: (root / 'MANIFEST.json').unlink(), 'did not finish')

        def edit(f):
            m = json.loads((root / 'MANIFEST.json').read_text())
            f(m)
            (root / 'MANIFEST.json').write_text(json.dumps(m))
        refused(lambda: edit(lambda m: m['tiles']['e0_n0']['instances'].update(trees=3)), 'do not add up')
        refused(lambda: edit(lambda m: m['tiles']['e0_n0']['stamp'].update(heightfield_sha256='z')), 'not the stamp')
        refused(lambda: edit(lambda m: m['tiles']['e0_n0']['uses'].append('prototypes/q.glb')), 'does not hold')
        refused(lambda: edit(lambda m: m.update(inputs=[])), 'never read')
        refused(lambda: edit(lambda m: m.update(sky={'file': 'sky/web.gz'})), "the export's sky")
        refused(lambda: (src / 'assets/gltf/a.glb').write_bytes(b'other'), 'not the file the export read')
    print('tiles_bundle self-test: 6 plan checks and 10 refusals hold')
    return 0


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--self-test', action='store_true')
    sub = p.add_subparsers(dest='cmd')
    v = sub.add_parser('verify')
    v.add_argument('export', type=Path)
    v.add_argument('--source', type=Path)
    a = p.parse_args()
    if a.self_test:
        return self_test()
    if a.cmd != 'verify':
        p.error('verify <export dir>, or --self-test')
    try:
        m = verify(a.export, a.source)
    except Refused as e:
        print(f'REFUSED: {e}', file=sys.stderr)
        return 1
    print(json.dumps({'scene': m['scene']['id'], 'payload_digest': m['payload_digest'], 'partial': m['partial'],
                      **m['totals'], 'web_scene': None, 'masters': len(m['masters'])}))
    return 0


if __name__ == '__main__':
    sys.exit(main())
