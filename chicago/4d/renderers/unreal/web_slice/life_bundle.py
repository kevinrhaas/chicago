#!/usr/bin/env python3
"""Check the people of a year export (life_export.mjs) before anything is imported from them.

    python3 life_bundle.py verify <export dir> [--scene 1835] [--source <chicago/4d>]
    python3 life_bundle.py --self-test

Stdlib only. The digests are the tiles' own (tools/scene_bundle.py). `verify` refuses people with a missing,
cut-short or changed file, of another year or another kind of export, in a dress that is not there, or with a round
that does not add up; and, with --source, people made from files of the web that have changed since.
docs/unreal/TILES.md, "The people", has the contract.
"""
from __future__ import annotations

import argparse
import json
import math
import shutil
import struct
import sys
import tempfile
from pathlib import Path

from tiles_bundle import Refused, payload_digest, sha256

SCHEMA = 'chicago4d-life/1'
DOES = ('stand', 'talk', 'walk', 'work')
MOVES = ('stand', 'talk', 'walk')


def read_json(path: Path, what: str) -> dict:
    if not path.is_file():
        raise Refused(f'{path.name} is missing: {what}')
    try:
        m = json.loads(path.read_text())
    except ValueError as e:
        raise Refused(f'{path.name} is damaged: {e}') from None
    if not isinstance(m, dict):
        raise Refused(f'{path.name} is damaged: it holds no record')
    return m


def movements(path: Path) -> set[str]:
    """The names of the movements in a .glb, read from its own text."""
    with open(path, 'rb') as f:
        head = f.read(20)
        if len(head) < 20 or head[:4] != b'glTF' or struct.unpack('<I', head[8:12])[0] != path.stat().st_size:
            raise Refused(f'{path.name} is not a whole glb file')
        return {a.get('name') for a in json.loads(f.read(struct.unpack('<I', head[12:16])[0])).get('animations', [])}


def changed(m: dict, source: Path) -> list[str]:
    """Which files of the web are not as they were when the people were read."""
    return [e['path'] for e in m['inputs'] if not (source / e['path']).is_file() or sha256(source / e['path']) != e['sha256']] + \
        [f'{p} (new)' for p in m['absent'] if (source / p).exists()]


def person(p: dict, dresses: dict) -> str | None:
    """What is wrong with one person's record, or None."""
    numbers = [*p['place'], p['heading_deg'], p['looks']['height']]
    if len(p['place']) != 3 or not all(isinstance(v, (int, float)) and math.isfinite(v) for v in numbers):
        return 'a place, heading or height that is no number'
    if p['dress'] not in dresses:
        return f"the dress {p['dress']}, which is not here"
    if p['does'] not in DOES or p['plays'] not in MOVES:
        return f"{p['does']}, played as {p['plays']}, which this reader does not know"
    w = p.get('path')
    if (p['does'] == 'walk') != bool(w):
        return 'a walk without a way, or a way without a walk'
    if w:
        length, go = math.dist(w['from'], w['to']), w['length_m'] / w['speed_m_s']
        if abs(length - w['length_m']) > 0.001 or abs(2 * go + w['rest_at_to_s'] + w['rest_at_from_s'] - w['round_s']) > 0.001 or not 0 <= w['start_s'] < w['round_s'] + 1e-6:
            return 'a round that does not add up'
        if min(w['rest_at_to_s'], w['rest_at_from_s']) < w['turn_s'] or w['turns'] not in ('left', 'right'):
            return 'no time to turn round'
        s = [g[0] for g in w['ground']]
        if len(s) < 2 or s[0] != 0 or abs(s[-1] - length) > 0.001 or any(b <= a for a, b in zip(s, s[1:])):
            return 'ground that does not run from one end of the way to the other'
    return None


def verify(export: Path, scene: str | None = None, source: Path | None = None) -> dict:
    """LIFE.json with its `people`, once every claim in it has been checked. Raises Refused."""
    m = read_json(export / 'LIFE.json', f'{export} has no people, or their export did not finish')
    if m.get('schema') != SCHEMA:
        raise Refused(f"LIFE.json is {m.get('schema')!r}, this reader knows {SCHEMA!r}")
    if scene and m['scene']['id'] != scene:
        raise Refused(f"these are the people of {m['scene']['id']}, not of {scene}")
    if (export / 'MANIFEST.json').is_file():
        town = read_json(export / 'MANIFEST.json', '')
        if town.get('scene', {}).get('id') != m['scene']['id']:
            raise Refused(f"the people are of {m['scene']['id']}, the town beside them is of {town.get('scene', {}).get('id')}")
        mine = {e['path']: e['sha256'] for e in m['inputs']}
        other = [e['path'] for e in town.get('inputs', []) if e['path'].startswith('data/') and mine.get(e['path'], e['sha256']) != e['sha256']]
        if other:
            raise Refused(f"the people and the town were made from different records: {', '.join(other[:4])}")
    wrong = []
    for f in m['files']:
        p = export / f['path']
        if not p.is_file():
            wrong.append(f"{f['path']}: missing")
        elif p.stat().st_size != f['bytes']:
            wrong.append(f"{f['path']}: {p.stat().st_size} bytes, LIFE.json says {f['bytes']}")
        elif sha256(p) != f['sha256']:
            wrong.append(f"{f['path']}: not the bytes LIFE.json names")
    if wrong:
        raise Refused(f'{len(wrong)} files are not whole: ' + '; '.join(wrong[:5]))
    if payload_digest(m['files']) != m['payload_digest'] or payload_digest(m['inputs']) != m['source']['inputs_digest']:
        raise Refused('LIFE.json was changed: its digests do not name its files')
    listed = {f['path'] for f in m['files']}
    for name, d in m['dresses'].items():
        if d['file'] not in listed:
            raise Refused(f"the dress {name} is not among the files")
        if lacks := set(MOVES) - movements(export / d['file']):
            raise Refused(f"the dress {name} has no movement called {', '.join(sorted(lacks))}")
    told = read_json(export / 'life/people.json', 'the people themselves')
    if told.get('scene') != m['scene']['id']:
        raise Refused(f"life/people.json is of {told.get('scene')}, LIFE.json of {m['scene']['id']}")
    m['people'] = told['people']
    if len(m['people']) != m['totals']['people'] or len({p['id'] for p in m['people']}) != len(m['people']):
        raise Refused(f"{len(m['people'])} people, {len({p['id'] for p in m['people']})} of them different; LIFE.json says {m['totals']['people']}")
    for p in m['people']:
        if bad := person(p, m['dresses']):
            raise Refused(f"{p['id']} has {bad}")
    if source is not None and (moved := changed(m, source)):
        raise Refused(f"{len(moved)} of the web's files have changed since: {', '.join(moved[:5])}. Export the people again")
    return m


# ---------------------------------------------------------------- self test

def small(folder: Path, source: Path) -> dict:
    """A small whole export of one walker and one who stands, for the self test."""
    (folder / 'life/dresses').mkdir(parents=True)
    (source / 'data').mkdir(parents=True)
    (source / 'data/a.json').write_text('{}')
    text = json.dumps({'animations': [{'name': n} for n in MOVES]}).encode()
    (folder / 'life/dresses/figure_smock.glb').write_bytes(struct.pack('<4sIII4s', b'glTF', 2, 20 + len(text), len(text), b'JSON') + text)
    looks = {'height': 1.02, 'build': {}, 'colours': {}}
    path = {'from': [0, 0], 'to': [0, 5], 'length_m': 5, 'speed_m_s': 1.25, 'rest_at_to_s': 4, 'rest_at_from_s': 5, 'turn_s': .9, 'turns': 'left', 'round_s': 17, 'start_s': 3, 'ground': [[0, 1], [5, 1]]}
    people = [{'id': 'a', 'dress': 'smock', 'does': 'work', 'plays': 'stand', 'place': [1, 2, 3], 'heading_deg': 90, 'looks': looks},
              {'id': 'b', 'dress': 'smock', 'does': 'walk', 'plays': 'walk', 'place': [0, 0, 1], 'heading_deg': 0, 'looks': looks, 'path': path}]
    (folder / 'life/people.json').write_text(json.dumps({'scene': '1835', 'people': people}))
    return stamp(folder, source)


def stamp(folder: Path, source: Path) -> dict:
    row = lambda root, p: {'path': p, 'bytes': (root / p).stat().st_size, 'sha256': sha256(root / p)}
    files, inputs = [row(folder, 'life/dresses/figure_smock.glb'), row(folder, 'life/people.json')], [row(source, 'data/a.json')]
    m = {'schema': SCHEMA, 'scene': {'id': '1835'}, 'source': {'inputs_digest': payload_digest(inputs)}, 'totals': {'people': 2}, 'dresses': {'smock': {'file': files[0]['path']}},
         'files': files, 'payload_digest': payload_digest(files), 'inputs': inputs, 'absent': ['data/b.json']}
    (folder / 'LIFE.json').write_text(json.dumps(m))
    return m


def self_test() -> int:
    bad = []

    def ok(what, yes, more=''):
        print(('ok    ' if yes else 'FAIL  ') + what + (f'  ({more})' if more else ''))
        bad.extend([] if yes else [what])

    with tempfile.TemporaryDirectory() as tmp:
        whole, source = Path(tmp) / 'whole', Path(tmp) / 'source'
        small(whole, source)
        ok('a whole export is taken', len(verify(whole, '1835', source)['people']) == 2)

        def refuses(what, says, harm, **how):
            at = Path(tmp) / 'harmed'
            shutil.rmtree(at, ignore_errors=True)
            shutil.copytree(whole, at)
            harm(at)
            try:
                verify(at, **{'scene': '1835', **how})
                ok(what, False, 'taken')
            except Refused as e:
                ok(what, says in str(e), str(e))

        def edit(name, change):
            def harm(at):
                m = json.loads((at / name).read_text())
                change(m)
                (at / name).write_text(json.dumps(m))
                if name != 'LIFE.json':
                    stamp(at, source)
            return harm

        refuses('no stamp', 'did not finish', lambda at: (at / 'LIFE.json').unlink())
        refuses('a stamp cut short', 'damaged', lambda at: (at / 'LIFE.json').write_text('{"schema": "chic'))
        refuses('another kind of export', 'this reader knows', edit('LIFE.json', lambda m: m.update(schema='chicago4d-tiles/1')))
        refuses('another year', 'not of 1812', lambda at: None, scene='1812')
        refuses('beside the town of another year', 'the town beside them', lambda at: (at / 'MANIFEST.json').write_text('{"scene": {"id": "1871"}}'))
        refuses('beside a town of other records', 'different records', lambda at: (at / 'MANIFEST.json').write_text('{"scene": {"id": "1835"}, "inputs": [{"path": "data/a.json", "sha256": "0"}]}'))
        refuses('a missing file', 'missing', lambda at: (at / 'life/dresses/figure_smock.glb').unlink())
        refuses('a file cut short', 'bytes', lambda at: (at / 'life/people.json').write_bytes((at / 'life/people.json').read_bytes()[:-9]))
        refuses('a changed file of the same size', 'not the bytes', lambda at: (at / 'life/people.json').write_bytes((at / 'life/people.json').read_bytes().replace(b'work', b'walk')))
        refuses('a changed list of sources', 'digests', edit('LIFE.json', lambda m: m['inputs'][0].update(sha256='0')))
        refuses('a dress that is not there', 'not here', edit('life/people.json', lambda m: m['people'][0].update(dress='coat')))
        refuses('a round that does not add up', 'add up', edit('life/people.json', lambda m: m['people'][1]['path'].update(rest_at_to_s=9)))
        refuses('one person twice', 'different', edit('life/people.json', lambda m: m['people'][1].update(id='a')))
        (source / 'data/b.json').write_text('{}')
        refuses('a source that was not there before', 'changed since', lambda at: None, source=source)
        (source / 'data/b.json').unlink()
        (source / 'data/a.json').write_text('{"new": 1}')
        refuses('a changed source', 'changed since', lambda at: None, source=source)
    print('FAILED: ' + '; '.join(bad) if bad else 'passed: life_bundle self-test')
    return 1 if bad else 0


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('what', nargs='?', choices=['verify'])
    p.add_argument('export', nargs='?', type=Path)
    p.add_argument('--scene')
    p.add_argument('--source', type=Path)
    p.add_argument('--self-test', action='store_true')
    a = p.parse_args()
    if a.self_test:
        sys.exit(self_test())
    if not a.export:
        p.error('verify <export dir>')
    try:
        got = verify(a.export, a.scene, a.source)
    except Refused as e:
        print(f'REFUSED: {e}', file=sys.stderr)
        sys.exit(1)
    print(json.dumps({'scene': got['scene']['id'], **got['totals'], 'payload_digest': got['payload_digest']}))
