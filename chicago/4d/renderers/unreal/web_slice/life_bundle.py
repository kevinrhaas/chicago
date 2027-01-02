#!/usr/bin/env python3
"""Check the people of a year export (life_export.mjs) before anything is imported from them.

    python3 life_bundle.py verify <export dir> [--scene 1835] [--source <chicago/4d>]
    python3 life_bundle.py --self-test

Stdlib only. The digests are the tiles' own (tools/scene_bundle.py). `verify` refuses people with a missing,
cut-short, changed or unlisted file, of another year or another kind of export, in a dress that is not there, with a
record that lacks something or holds nonsense, standing in one another, or with a round that does not add up; and, with --source, people made from files of the web that have changed since.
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
APART_M = .6        # nearer than this, middle to middle, two bodies are in one another (life_capture.js keeps them .65 apart)


def no_number(said: str):
    raise ValueError(f'it has {said} where a number belongs')


def read_json(path: Path, what: str) -> dict:
    if not path.is_file():
        raise Refused(f'{path.name} is missing: {what}')
    try:
        m = json.loads(path.read_text(), parse_constant=no_number)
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


def off_line(at: list, line: list) -> float:
    """How far a place lies from a line of points, metres."""
    best = math.inf
    for (e, n), (f, o) in zip(line, line[1:]):
        long = (f - e) ** 2 + (o - n) ** 2
        k = min(1, max(0, ((at[0] - e) * (f - e) + (at[1] - n) * (o - n)) / long)) if long else 0
        best = min(best, math.dist(at[:2], (e + (f - e) * k, n + (o - n) * k)))
    return best


def person(p: dict, m: dict) -> str | None:
    """What is wrong with one person's record, or None. What a record lacks is a KeyError, for `verify` to put in words."""
    if len(p['place']) != 3 or not numbers(*p['place'], p['heading_deg'], p['looks']['height']):
        return 'a place, heading or height that is no number'
    if p['dress'] not in m['dresses']:
        return f"the dress {p['dress']}, which is not here"
    if p['does'] not in DOES or p['plays'] not in MOVES:
        return f"{p['does']}, played as {p['plays']}, which this reader does not know"
    if not .5 <= p['looks']['height'] <= 1.5:
        return f"a height of {p['looks']['height']} times their dress"
    for piece, rgb in p['looks']['colours'].items():
        if piece not in m['dresses'][p['dress']]['colours'] or len(rgb) != 3 or not numbers(*rgb) or not all(0 <= v <= 1 for v in rgb):
            return f'a colour for {piece} that their dress cannot take'
    if (bad := rgb_fault(p['looks']['skin_tint'], 4)) or (p['looks']['hair'] is not None and (bad := rgb_fault(p['looks']['hair'], 1))):
        return f'a colour of skin or hair that is none: {bad}'
    w = p.get('path')
    if (p['does'] == 'walk') != bool(w):
        return 'a walk without a way, or a way without a walk'
    # A way counts by its nearest metre; a ring of talkers is set a little off the spot the day names.
    n = min(10000, math.ceil(math.dist(w['from'], w['to']))) if w else 0
    spots = [[a + (b - a) * i / n for a, b in zip(w['from'], w['to'])] for i in range(n + 1)] if n else [p['place']]
    if min(off_line(x, m['route']) for x in spots) > m['options']['reach_m'] + 5:
        return f"a place farther from the route than {m['options']['reach_m']} m"
    if w:
        if not numbers(*w['from'], *w['to'], *(w[k] for k in ('length_m', 'speed_m_s', 'rest_at_to_s', 'rest_at_from_s', 'turn_s', 'round_s', 'start_s')), *(v for g in w['ground'] for v in g)):
            return 'a way with something in it that is no number'
        if w['speed_m_s'] <= 0 or w['length_m'] <= 0:
            return 'a way without a length or a pace'
        length, go = math.dist(w['from'], w['to']), w['length_m'] / w['speed_m_s']
        if abs(length - w['length_m']) > 0.001 or abs(2 * go + w['rest_at_to_s'] + w['rest_at_from_s'] - w['round_s']) > 0.001 or not 0 <= w['start_s'] < w['round_s'] + 1e-6:
            return 'a round that does not add up'
        if min(w['rest_at_to_s'], w['rest_at_from_s']) < w['turn_s'] or w['turns'] not in ('left', 'right'):
            return 'no time to turn round'
        s = [g[0] for g in w['ground']]
        if len(s) < 2 or s[0] != 0 or abs(s[-1] - length) > 0.001 or any(b <= a for a, b in zip(s, s[1:])):
            return 'ground that does not run from one end of the way to the other'
        if math.dist(p['place'], (*w['from'], w['ground'][0][1])) > 0.001:
            return 'a place that is not where their way begins'
    return None


def rgb_fault(rgb, most: float) -> str | None:
    """What is wrong with a colour of three numbers, or None. A tint can make lighter, so it may be over 1."""
    return None if isinstance(rgb, list) and len(rgb) == 3 and numbers(*rgb) and all(0 <= v <= most for v in rgb) else json.dumps(rgb)


def too_near(people: list) -> list[tuple]:
    """Who stands in somebody else, or in the way of one who walks: [metres, who, whom], the nearest first."""
    still, ways = [p for p in people if not p.get('path')], [p for p in people if p.get('path')]
    out = [(math.dist(p['place'][:2], q['place'][:2]), p['id'], q['id']) for i, p in enumerate(still) for q in still[i + 1:]]
    out += [(off_line(p['place'], [w['path']['from'], w['path']['to']]), p['id'], w['id']) for p in still for w in ways]
    return sorted(x for x in out if x[0] < APART_M)


def numbers(*rows) -> bool:
    return all(isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) for v in rows)


def of_town(m: dict, town: dict) -> None:
    """Refuse people and a town (its MANIFEST.json) that were not made from the same records: they would stand over or under its ground."""
    if town.get('scene', {}).get('id') != m['scene']['id']:
        raise Refused(f"the people are of {m['scene']['id']}, the town beside them is of {town.get('scene', {}).get('id')}")
    mine = {e['path']: e['sha256'] for e in m['inputs']}
    other = [e['path'] for e in town.get('inputs', []) if e['path'].startswith('data/') and mine.get(e['path'], e['sha256']) != e['sha256']]
    if other:
        raise Refused(f"the people and the town were made from different records: {', '.join(other[:4])}")


def verify(export: Path, scene: str | None = None, source: Path | None = None) -> dict:
    """LIFE.json with its `people`, once every claim in it has been checked. Raises Refused, and nothing else."""
    try:
        return checked(export, scene, source)
    except KeyError as e:
        raise Refused(f'LIFE.json or life/people.json lacks {e}: this is not what life_export.mjs writes') from None
    except (TypeError, ValueError, AttributeError, IndexError, ArithmeticError) as e:
        raise Refused(f'LIFE.json or life/people.json is not in the form life_export.mjs writes: {e}') from None


def checked(export: Path, scene: str | None, source: Path | None) -> dict:
    m = read_json(export / 'LIFE.json', f'{export} has no people, or their export did not finish')
    if m.get('schema') != SCHEMA:
        raise Refused(f"LIFE.json is {m.get('schema')!r}, this reader knows {SCHEMA!r}")
    if scene and m['scene']['id'] != scene:
        raise Refused(f"these are the people of {m['scene']['id']}, not of {scene}")
    if (export / 'MANIFEST.json').is_file():
        of_town(m, read_json(export / 'MANIFEST.json', ''))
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
    if 'life/people.json' not in listed:
        raise Refused('life/people.json is not among the files LIFE.json names')
    if stray := sorted(str(f.relative_to(export)) for f in (export / 'life').rglob('*') if f.is_file() and f.name[0] != '.' and str(f.relative_to(export)) not in listed):
        raise Refused(f"{len(stray)} files LIFE.json does not name lie among the people's: {', '.join(stray[:5])}. Take them away")
    for name, d in m['dresses'].items():
        if d['file'] not in listed:
            raise Refused(f"the dress {name} is not among the files")
        if len(d['farther']) != 2 or not set(d['farther']) <= listed:
            raise Refused(f"the dress {name} has not both its farther levels among the files")
        if lacks := set(MOVES) - movements(export / d['file']):
            raise Refused(f"the dress {name} has no movement called {', '.join(sorted(lacks))}")
        if not numbers(d['movements']['walk']['speed_m_s'], *(d['movements'][k]['seconds'] for k in MOVES)) or min(d['movements']['walk']['speed_m_s'], *(d['movements'][k]['seconds'] for k in MOVES)) <= 0:
            raise Refused(f'the dress {name} has a movement without a length or a pace')
    told = read_json(export / 'life/people.json', 'the people themselves')
    if told.get('scene') != m['scene']['id']:
        raise Refused(f"life/people.json is of {told.get('scene')}, LIFE.json of {m['scene']['id']}")
    m['people'] = told['people']
    if len(m['people']) != m['totals']['people'] or len({p['id'] for p in m['people']}) != len(m['people']):
        raise Refused(f"{len(m['people'])} people, {len({p['id'] for p in m['people']})} of them different; LIFE.json says {m['totals']['people']}")
    for p in m['people']:
        if bad := person(p, m):
            raise Refused(f"{p['id']} has {bad}")
    if tight := too_near(m['people']):
        raise Refused(f"{len(tight)} pairs of people are in one another, first {tight[0][1]} and {tight[0][2]}, {tight[0][0]:.2f} m apart. Export the people again")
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
    looks = {'height': 1.02, 'build': {}, 'skin_tint': [1, .9, .8], 'hair': [.1, .1, .1], 'colours': {'linen': [.3, .2, .1]}}
    path = {'from': [0, 0], 'to': [0, 5], 'length_m': 5, 'speed_m_s': 1.25, 'rest_at_to_s': 4, 'rest_at_from_s': 5, 'turn_s': .9, 'turns': 'left', 'round_s': 17, 'start_s': 3, 'ground': [[0, 1], [5, 1]]}
    people = [{'id': 'a', 'dress': 'smock', 'does': 'work', 'plays': 'stand', 'place': [1, 2, 3], 'heading_deg': 90, 'looks': looks},
              {'id': 'b', 'dress': 'smock', 'does': 'walk', 'plays': 'walk', 'place': [0, 0, 1], 'heading_deg': 0, 'looks': looks, 'path': path}]
    for k in (2, 3):
        shutil.copy(folder / 'life/dresses/figure_smock.glb', folder / f'life/dresses/figure_smock.lod{k}.glb')
    (folder / 'life/people.json').write_text(json.dumps({'scene': '1835', 'people': people}))
    return stamp(folder, source)


def stamp(folder: Path, source: Path, people: int = 2) -> dict:
    row = lambda root, p: {'path': p, 'bytes': (root / p).stat().st_size, 'sha256': sha256(root / p)}
    files, inputs = [row(folder, f'life/dresses/figure_smock{k}.glb') for k in ('', '.lod2', '.lod3')] + [row(folder, 'life/people.json')], [row(source, 'data/a.json')]
    m = {'schema': SCHEMA, 'scene': {'id': '1835'}, 'source': {'inputs_digest': payload_digest(inputs)}, 'totals': {'people': people}, 'dresses': {'smock': {'file': files[0]['path'], 'farther': [f['path'] for f in files[1:3]], 'colours': {'linen': [.5, .5, .5]}, 'movements': {'stand': {'seconds': 8}, 'talk': {'seconds': 10}, 'walk': {'seconds': 2, 'speed_m_s': 1.25}}}}, 'route': [[0, 0], [50, 0]], 'options': {'reach_m': 20},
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
        one = lambda change, i=0: edit('life/people.json', lambda m: change(m['people'][i]))
        way = lambda **new: one(lambda p: p['path'].update(new), 1)
        refuses('a person without looks', "lacks 'looks'", one(lambda p: p.pop('looks')))
        refuses('a person without a dress', "lacks 'dress'", one(lambda p: p.pop('dress')))
        refuses('a way without a pace', "lacks 'speed_m_s'", one(lambda p: p['path'].pop('speed_m_s'), 1))
        refuses('a pace of nought', 'without a length or a pace', way(speed_m_s=0))
        refuses('no people at all', "lacks 'people'", edit('life/people.json', lambda m: m.pop('people')))
        refuses('people that are no list', 'not in the form', edit('life/people.json', lambda m: m.update(people=7)))
        refuses('a stamp without files', "lacks 'files'", edit('LIFE.json', lambda m: m.pop('files')))
        refuses('a stamp without a scene', "lacks 'scene'", edit('LIFE.json', lambda m: m.pop('scene')))
        refuses('a place in words', 'no number', one(lambda p: p.update(place=['1', '2', '3'])))
        refuses('a height of nought', 'height of 0', one(lambda p: p['looks'].update(height=0)))
        refuses('a giant', 'height of 5', one(lambda p: p['looks'].update(height=5)))
        refuses('a place 99 km off', 'farther from the route', one(lambda p: p.update(place=[99000, 0, 0])))
        refuses('a walker who is not at the start of the way', 'where their way begins', one(lambda p: p.update(place=[0, 2, 1]), 1))
        refuses('ground that is no number', 'NaN', way(ground=[[0, math.nan], [5, 1]]))
        refuses('a colour for a piece the dress has not', 'cannot take', one(lambda p: p['looks']['colours'].update(velvet=[0, 0, 0])))
        for what, harm in (('a skin tint of two numbers', {'skin_tint': [1, 1]}), ('a skin tint in words', {'skin_tint': 'fair'}), ('no skin tint', {'skin_tint': None}),
                           ('a hair colour of two numbers', {'hair': [.1, .1]}), ('a hair colour in words', {'hair': ['a', 'b', 'c']})):
            refuses(what, 'skin or hair', one(lambda p, h=harm: p['looks'].update(h)))
        refuses('a person without a word on their hair', "lacks 'hair'", one(lambda p: p['looks'].pop('hair')))
        bald = Path(tmp) / 'bald'
        shutil.copytree(whole, bald)
        one(lambda p: p['looks'].update(hair=None))(bald)
        ok('a person whose hair is that of their dress is taken', verify(bald, '1835', source)['people'][0]['looks']['hair'] is None)
        refuses('a dress with one farther level', 'farther levels', edit('LIFE.json', lambda m: m['dresses']['smock']['farther'].pop()))
        refuses('a dress without movements', "lacks 'movements'", edit('LIFE.json', lambda m: m['dresses']['smock'].pop('movements')))
        refuses('a dress whose walk has no pace', 'without a length or a pace', edit('LIFE.json', lambda m: m['dresses']['smock']['movements']['walk'].update(speed_m_s=0)))

        def crowd(at):
            f = at / 'life/people.json'
            m = json.loads(f.read_text())
            m['people'].append({**m['people'][0], 'id': 'c', 'place': [1.3, 2, 3]})
            f.write_text(json.dumps(m))
            stamp(at, source, 3)
        refuses('two who stand in one another', 'a and c, 0.30 m apart', crowd)
        refuses('somebody in the way of a walker', 'a and b, 0.50 m apart', one(lambda p: p.update(place=[.5, 2, 3])))
        refuses('a file nobody lists', 'does not name', lambda at: (at / 'life/dresses/figure_zzz.glb').write_bytes(b'x'))

        def unlisted(at):
            m = json.loads((at / 'LIFE.json').read_text())
            m['files'] = m['files'][:3]
            (at / 'LIFE.json').write_text(json.dumps({**m, 'payload_digest': payload_digest(m['files'])}))
        refuses('people left off the list of files', 'not among the files', unlisted)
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
