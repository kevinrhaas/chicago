#!/usr/bin/env python3
"""The people of a year on their way into its level: what belongs to them in run_tiles.py's ledger, and the packed list.

    python3 life_year.py --self-test

run_tiles.py asks here which units a life export (life_export.mjs) makes: `life/surfaces`, one `life/dresses/<dress>` for each
dress and `life/year`, the actor that holds them and the packed list. A dress's stamp is what it is joined from, so a dress that
was cut anew is joined and imported anew and the others stay.

The list is `Content/ChicagoData/Life/<year>/people.bin`, little endian, read by Source/Chicago4D/ChicagoLife.cpp:

  "CHLF", version 1, dresses, people, numbers to a person (uint32 each)
  each dress   its name; the metres a second its walk covers at its own size (float)
  each person  their id; dress, plays (0 stand, 1 talk, 2 walk), 1 if they walk (uint8 each)
               east, north, up (metres), heading (degrees clockwise from north), times their dress's height, start (0 to 1, where in
               their movement they begin), then the numbers of people_assets.py (floats)
    a walker   from, to (east, north), metres a second, rest at `to`, rest at `from`, seconds of a turn, 1 to turn right or -1,
               seconds of a round, seconds into it at nought (floats); how many points of ground (uint32) and each: metres along, up (floats)

A name is its length (uint32) and its bytes in UTF-8. The ground of a way has the 10 cm steps of a board walk in it; here they are
eased over the length of a stride's landing, so that nobody jumps, and stay within EASED_M of the ground that was exported.
"""
from __future__ import annotations

import math
import struct
import sys
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import life_bundle as lb  # noqa: E402
import tiles_bundle as tb  # noqa: E402

MAGIC, VERSION = b'CHLF', 1
PLAYS = ('stand', 'talk', 'walk')
NUMBERS = 33            # three for the skin, three for the hair, three for each of nine garments
SURFACES, HOLDER = 'life/surfaces', 'life/year'
WINDOW_M, STEP_M, EASED_M, THIN_M = .3, .05, .03, .002


def life_dir(year: str) -> str:
    return f'Content/ChicagoData/Life/{year}'


def made_by(*names: str) -> list:
    return [[n, tb.sha256(HERE / n)] for n in names]


def units(export: Path, m: dict) -> dict[str, str]:
    """Each unit of a verified life export, with its stamp."""
    from join_people import ASSETS, sources
    sha = {f['path']: f['sha256'] for f in m['files']}
    out = {SURFACES: tb.digest_of(made_by('people_assets.py'))}
    how = made_by('join_people.py', 'people_assets.py', 'gltf_import.py')
    for name, d in m['dresses'].items():
        levels = [tb.sha256(f) for f in sources(export / d['file'], ASSETS)[2][1:]]
        out[f'life/dresses/{name}'] = tb.digest_of([sha[d['file']], levels, how])
    out[HOLDER] = tb.digest_of([sha['life/people.json'], sorted(out.items()), {k: d['movements']['walk']['speed_m_s'] for k, d in m['dresses'].items()}, made_by('import_life.py', 'life_year.py')])
    return out


def eased(ground: list) -> list:
    """The ground of a way without its hard edges: the mean over WINDOW_M, held within EASED_M of what was exported."""
    import numpy as np
    s, y = np.array(ground, float).T
    n = max(2, math.ceil(s[-1] / STEP_M) + 1)
    at, half = np.linspace(0, s[-1], n), max(1, round(WINDOW_M / 2 / STEP_M))
    flat = np.interp(at, s, y)
    wide = np.concatenate([np.full(half, flat[0]), flat, np.full(half, flat[-1])])
    soft = np.convolve(wide, np.ones(2 * half + 1) / (2 * half + 1), 'valid')
    soft = np.clip(soft, flat - EASED_M, flat + EASED_M)
    keep, todo = {0, n - 1}, [(0, n - 1)]
    while todo:
        i, j = todo.pop()
        if j - i < 2:
            continue
        off = abs(soft[i + 1:j] - np.interp(at[i + 1:j], (at[i], at[j]), (soft[i], soft[j])))
        if off.max() > THIN_M:
            k = i + 1 + int(off.argmax())
            keep.add(k)
            todo += [(i, k), (k, j)]
    return [(float(at[k]), float(soft[k])) for k in sorted(keep)]


def numbers(looks: dict, garments: list[str]) -> list[float]:
    """A person's own colours in the order the surfaces read them; -1 where the dress keeps its own."""
    own = [*looks['skin_tint'], *(looks['hair'] or [-1, -1, -1])]
    if len(own) != 6:
        raise ValueError('a colour of skin or hair that is not three numbers')
    for g in garments:
        own += looks['colours'].get(g, [-1, -1, -1])
    if unknown := set(looks['colours']) - set(garments):
        raise ValueError(f'colours for {sorted(unknown)}, which the joined dress has no number for')
    return own + [-1] * (NUMBERS - len(own))


def start_of(who: str) -> float:
    """Where in their movement somebody begins: always the same for them, and another for the next."""
    return zlib.crc32(who.encode()) / 2 ** 32


def text(s: str) -> bytes:
    b = s.encode()
    return struct.pack('<I', len(b)) + b


def packed(m: dict, garments: dict[str, list[str]]) -> bytes:
    """The list of a verified life export. `garments`: of each dress, in the order of their numbers."""
    names = sorted(m['dresses'])
    out = [MAGIC, struct.pack('<4I', VERSION, len(names), len(m['people']), NUMBERS)]
    for n in names:
        out.append(text(n) + struct.pack('<f', m['dresses'][n]['movements']['walk']['speed_m_s']))
    for p in m['people']:
        w, looks = p.get('path'), p['looks']
        out.append(text(p['id']) + struct.pack('<3B', names.index(p['dress']), PLAYS.index(p['plays']), bool(w)))
        out.append(struct.pack(f'<{6 + NUMBERS}f', *p['place'], p['heading_deg'], looks['height'], start_of(p['id']), *numbers(looks, garments[p['dress']])))
        if w:
            out.append(struct.pack('<11f', *w['from'], *w['to'], w['speed_m_s'], w['rest_at_to_s'], w['rest_at_from_s'], w['turn_s'], 1 if w['turns'] == 'right' else -1, w['round_s'], w['start_s']))
            ground = eased(w['ground'])
            out.append(struct.pack('<I', len(ground)) + b''.join(struct.pack('<2f', *g) for g in ground))
    return b''.join(out)


def unpacked(data: bytes) -> dict:
    """What the engine reads from a packed list, for the tests."""
    at = 0

    def take(form):
        nonlocal at
        got = struct.unpack_from('<' + form, data, at)
        at += struct.calcsize('<' + form)
        return got

    def name():
        nonlocal at
        n, = take('I')
        at += n
        return data[at - n:at].decode()
    if take('4s')[0] != MAGIC:
        raise ValueError('this is no packed list of people')
    version, dresses, people, count = take('4I')
    worn = [(name(), *take('f')) for _ in range(dresses)]
    rows = []
    for _ in range(people):
        who = name()
        dress, plays, walks = take('3B')
        e, n, up, heading, height, start, *own = take(f'{6 + count}f')
        row = {'id': who, 'dress': worn[dress][0], 'plays': PLAYS[plays], 'place': [e, n, up], 'heading_deg': heading, 'height': height, 'start': start, 'own': own}
        if walks:
            v = take('11f')
            row['path'] = {'from': v[0:2], 'to': v[2:4], **dict(zip(('speed_m_s', 'rest_at_to_s', 'rest_at_from_s', 'turn_s', 'right', 'round_s', 'start_s'), v[4:]))}
            row['path']['ground'] = [take('2f') for _ in range(take('I')[0])]
        rows.append(row)
    if at != len(data):
        raise ValueError(f'{len(data) - at} bytes too many')
    return {'version': version, 'dresses': worn, 'people': rows}


def garments_of(export: Path, m: dict) -> dict[str, list[str]]:
    from join_people import Glb, garments
    return {n: garments(Glb(export / d['file'])) for n, d in m['dresses'].items()}


def self_test() -> int:
    bad = []

    def ok(what, yes, more=''):
        print(('ok    ' if yes else 'FAIL  ') + what + (f'  ({more})' if more else ''))
        bad.extend([] if yes else [what])
    import numpy as np
    step = [[0, 1], [2, 1], [2.05, 1.1], [5, 1.1]]
    e = eased(step)
    at = np.linspace(0, 5, 2001)
    new, old = np.interp(at, *zip(*e)), np.interp(at, *zip(*step))
    ok('a step of a board walk is eased and stays near the ground', abs(new - old).max() < .05 and np.diff(new).max() < np.diff(old).max() / 2, f'{abs(new - old).max() * 100:.1f} cm off at most')
    ok('and even ground stays as it was', np.allclose(eased([[0, 1], [5, 1]]), [(0, 1), (5, 1)]))
    looks = {'height': 1.02, 'skin_tint': [1, .9, .8], 'hair': [.1, .1, .1], 'colours': {'b': [.1, .2, .3]}}
    w = {'from': [0, 0], 'to': [0, 5], 'speed_m_s': 1.25, 'rest_at_to_s': 4, 'rest_at_from_s': 5, 'turn_s': .9, 'turns': 'left', 'round_s': 17, 'start_s': 3, 'ground': [[0, 1], [5, 1]]}
    m = {'dresses': {'smock': {'movements': {'walk': {'speed_m_s': 1.2}}}},
         'people': [{'id': 'Mme \u00c9', 'dress': 'smock', 'plays': 'stand', 'place': [1, 2, 3], 'heading_deg': 90, 'looks': looks},
                    {'id': 'b', 'dress': 'smock', 'plays': 'walk', 'place': [0, 0, 1], 'heading_deg': 0, 'looks': looks, 'path': w}]}
    got = unpacked(packed(m, {'smock': ['a', 'b']}))
    a, b = got['people']
    ok('a list comes back as it was packed', a['id'] == 'Mme \u00c9' and a['place'] == [1, 2, 3] and b['path']['round_s'] == 17 and b['path']['right'] == -1 and np.allclose(a['own'][6:12], [-1, -1, -1, .1, .2, .3]))
    try:
        packed(m, {'smock': ['a']})
        ok('a colour for a garment without a number is refused', False)
    except ValueError as x:
        ok('a colour for a garment without a number is refused', True, str(x))
    try:
        numbers({**looks, 'skin_tint': [1, 1]}, ['b'])
        ok('a tint of two numbers is refused, and shifts nobody\'s coat', False)
    except ValueError as x:
        ok('a tint of two numbers is refused, and shifts nobody\'s coat', True, str(x))
    ok("who has no colour of hair keeps the dress's", numbers({**looks, 'hair': None}, ['b'])[:9] == [1, .9, .8, -1, -1, -1, .1, .2, .3])
    return len(bad)


if __name__ == '__main__':
    sys.exit(self_test() if '--self-test' in sys.argv else __doc__)
