#!/usr/bin/env python3
"""T-4033: the readable documents in the town, held to the records they are read from.

Kevin, 2026-12-06, from The Dark Mod's readables: a newspaper on a counter, a handbill on a
wall, a letter on a desk; look at one, press the use key or tap it, and read it on a card with
its citation. The rule that makes it this project's and not a game's: NOTHING IS WRITTEN FOR
IT. Every line a reader card shows as the document's own is a line this project already holds
in a cited record, character for character:

  - a newspaper item is a claim's `normalized` reading in data/research/newspapers/extracted/
    (the transcriber's brackets kept, as the corpus rule asks);
  - a masthead is the lines of the issue's transcription in data/research/newspapers/text/;
  - anything else is a quotation printed inside a data/sources/ record (its locator, note,
    access notes or what-it-supplies), as that record's reader wrote it down.

`data/readables/<scene>.json` names, for each readable, the record (`source_id`, which must
resolve in data/sources/), the document's own date (never after the scene date), what it
shows (`excerpt`, each paragraph with `from` saying where its words are held), what is printed
large on the sheet in the town (`print.head`, held the same way), and where it hangs. The
placement is ours, always (docs/LIBERTIES.md L-readables-4033), and is derived here from the
building it belongs to:

  - `wall`: on the face of the building, clear of every door and window the archetype's own
    front-wall reader (tools/archetypes/facade_openings.py, which the signboards use) knows of;
    a wall nobody has read is refused rather than guessed at;
  - `board`: a notice board on a post standing `out` metres off a face, for a building whose
    wall has no reader;
  - `flat`: lying on the ground `out` metres off a face (a paper left on the front walk).

The derived numbers are in the structure's own frame, as its GLB is (x = footprint u, y up from
the base of its walls, z = -v), so renderers/web/js/readables.js carries them through
buildings.js's `matrixOf` exactly as house-numbers.js does, and `at_enu` is the same point in
local ENU for the Interact reach.

A retelling for a younger reader (`levels`) is ours too, and says the same thing in plainer
words: each is measured with the reading-level tools (tools/reading_levels.py `grade`) and must
read inside its age's band and easier than the words as printed.

    python3 tools/readables.py            # derive the placements and write data/readables/
    python3 tools/readables.py --check    # fail on drift, an unheld word, a bad date or source
    python3 tools/readables.py --self-test
"""
import argparse
import copy
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPO = ROOT.parents[1]
sys.path.insert(0, str(ROOT / 'tools'))

DATA = ROOT / 'data' / 'readables'
SOURCES = ROOT / 'data' / 'sources'
SIDECARS = ROOT / 'data' / 'sidecars'
STRUCTURES = ROOT / 'data' / 'structures'
EXTRACTED = ROOT / 'data' / 'research' / 'newspapers' / 'extracted'
CORPUS = ROOT / 'data' / 'research' / 'newspapers' / 'corpus.json'
LIBERTIES = ROOT / 'docs' / 'LIBERTIES.md'
SCENES = ('1812', '1835', '1871', '1904')
KINDS = ('newspaper', 'notice', 'statute', 'advert')
MOUNTS = ('wall', 'board', 'flat')
FACES = ('v1', 'v0', 'u1', 'u0')
SOURCE_FIELDS = ('citation', 'locator', 'note', 'access_notes', 'what_it_supplies')
AGES = ('8-10', '11-13', '14-15', '16-17')
WALL_CLEAR_M = 0.08      # a paper keeps this far off a door or window jamb
WALL_PROUD_M = 0.04      # and stands this far off the wall's face

norm = lambda s: re.sub(r'\s+', ' ', str(s or '')).strip()


def load(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def held_text(src, cache):
    """The words a `from` points at, whitespace run together; raises on a bad pointer."""
    if 'claim' in src:
        issue, _, cid = src['claim'].partition('#')
        doc = cache.setdefault(('x', issue), load(EXTRACTED / f'{issue}.json'))
        claim = next((c for c in doc.get('claims', []) if c.get('id') == cid), None)
        if not claim:
            raise ValueError(f'no claim {src["claim"]}')
        return norm(claim.get('normalized'))
    if 'file' in src:
        path = REPO / src['file'] if src['file'].startswith('chicago/') else ROOT / src['file']
        lines = path.read_text(encoding='utf-8').split('\n')
        a, b = src['lines']
        return norm(' '.join(lines[a - 1:b]))
    if 'source' in src:
        rec = cache.setdefault(('s', src['source']), load(SOURCES / f'{src["source"]}.json'))
        field = src.get('field')
        if field not in SOURCE_FIELDS:
            raise ValueError(f'field {field!r} is not one a record quotes in ({", ".join(SOURCE_FIELDS)})')
        value = rec.get(field)
        return norm(' '.join(value) if isinstance(value, list) else value)
    raise ValueError('a `from` names a claim, a file and its lines, or a source and its field')


def issue_of(src):
    return src['claim'].partition('#')[0] if 'claim' in src else None


def sidecar(scene, sid):
    p = SIDECARS / scene / f'{sid}.json'
    return load(p) if p.exists() else None


def front_wall(sid, date, face):
    """The archetype's own reading of the front wall (u along it, z up from its base), or None."""
    if face != 'v1':
        return None
    import generate_business_signboards as g  # noqa: PLC0415 — heavy, and only walls need it
    from archetypes import facade_openings  # noqa: PLC0415
    st = load(STRUCTURES / f'{sid}.json')
    arch = st.get('archetype')
    if arch not in g._RESOLVERS:  # noqa: SLF001 — the signboards' own resolvers, shared
        return None
    for ph in st.get('phases', []):
        rng = ph.get('documented_range') or {}
        if rng.get('from', '') <= date <= rng.get('to', '9999-99-99'):
            try:
                return facade_openings.front_wall(arch, g._RESOLVERS[arch](ph, st))  # noqa: SLF001
            except Exception:  # noqa: BLE001 — a record the param check owns
                return None
    return None


def face_frame(poly, face):
    """(along-axis start, end, fixed coordinate, outward sign) of a footprint face."""
    us = [p[0] for p in poly]
    vs = [p[1] for p in poly]
    if face in ('v1', 'v0'):
        v = max(vs) if face == 'v1' else min(vs)
        return min(us), max(us), v, 1 if face == 'v1' else -1
    u = max(us) if face == 'u1' else min(us)
    return min(vs), max(vs), u, 1 if face == 'u1' else -1


def to_enu(place, u, v):
    th = math.radians(place.get('rotation_deg') or 0.0)
    c, s = math.cos(th), math.sin(th)
    return place.get('local_e', 0.0) + u * c + v * s, place.get('local_n', 0.0) - u * s + v * c


def derive(scene, date, r):
    """The placement's numbers, from its building; raises with the reason it cannot be placed."""
    p = r['place']
    sc = sidecar(scene, p['structure'])
    if not sc:
        raise ValueError(f'no structure {p["structure"]} in the {scene} scene')
    poly = (sc.get('footprint') or {}).get('polygon')
    if not poly:
        raise ValueError(f'{p["structure"]} has no footprint polygon')
    face = p.get('face', 'v1')
    if face not in FACES:
        raise ValueError(f'face {face!r} is not one of {FACES}')
    mount = p.get('mount')
    if mount not in MOUNTS:
        raise ValueError(f'mount {mount!r} is not one of {MOUNTS}')
    w, h = p['size']
    a0, a1, fixed, sign = face_frame(poly, face)
    s = float(p['s'])
    if not a0 + w / 2 <= s <= a1 - w / 2:
        raise ValueError(f'{s} m along face {face} leaves the sheet off the {a1 - a0:.2f} m face')
    if mount == 'wall':
        wall = front_wall(p['structure'], date, face)
        if not wall:
            raise ValueError(f'{p["structure"]} face {face}: no reader knows this wall\'s doors and windows, '
                             'so a paper is not hung on it (use a board)')
        z = float(p['z'])
        for o in wall['openings']:
            if (s + w / 2 + WALL_CLEAR_M > o['u0'] and s - w / 2 - WALL_CLEAR_M < o['u1']
                    and z + h / 2 + WALL_CLEAR_M > o['z0'] and z - h / 2 - WALL_CLEAR_M < o['z1']):
                raise ValueError(f'{p["structure"]}: the paper at {s} m, {z} m covers its {o["kind"]} '
                                 f'({o["u0"]:.2f}-{o["u1"]:.2f} m, {o["z0"]:.2f}-{o["z1"]:.2f} m)')
        off, y = fixed + sign * (p.get('proud', WALL_PROUD_M)), z
    else:
        off, y = fixed + sign * float(p['out']), 0.0
    u, v = (s, off) if face in ('v1', 'v0') else (off, s)
    normal = {'v1': [0, 0, -1], 'v0': [0, 0, 1], 'u1': [1, 0, 0], 'u0': [-1, 0, 0]}[face]
    e, n = to_enu(sc['placement'], u, v)
    rot = sc['placement'].get('rotation_deg') or 0.0
    facing = (rot + {'v1': 0, 'u1': 90, 'v0': 180, 'u0': 270}[face]) % 360
    return {'at': [round(u, 3), round(y, 3), round(-v, 3)], 'normal': normal,
            'at_enu': [round(e, 3), round(n, 3)], 'facing_deg': round(facing, 2)}


def liberty_ids():
    return set(re.findall(r'^### (L-[\w-]+)', LIBERTIES.read_text(encoding='utf-8'), re.M))


def check_scene(doc, scene, problems, cache, corpus, liberties, measure=True):
    where = f'data/readables/{scene}.json'
    date = doc.get('scene_date', '')
    if doc.get('scene') != scene:
        problems.append(f'{where}: scene is {doc.get("scene")!r}, not {scene}')
    if doc.get('liberty') not in liberties:
        problems.append(f'{where}: liberty {doc.get("liberty")!r} is not in docs/LIBERTIES.md')
    seen = set()
    for r in doc.get('readables', []):
        rid = r.get('id', '?')
        at = f'{where} {rid}'
        if rid in seen:
            problems.append(f'{at}: id used twice')
        seen.add(rid)
        for k in ('title', 'kind', 'source_id', 'date', 'cite', 'about', 'excerpt', 'place', 'print'):
            if not r.get(k):
                problems.append(f'{at}: no {k}')
        if r.get('kind') not in KINDS:
            problems.append(f'{at}: kind {r.get("kind")!r} is not one of {KINDS}')
        src = SOURCES / f'{r.get("source_id")}.json'
        if not src.exists():
            problems.append(f'{at}: source {r.get("source_id")!r} does not resolve in data/sources/ (never invent one)')
            continue
        rec = cache.setdefault(('s', r['source_id']), load(src))
        if rec.get('rights_status') in ('check_required', 'restricted') and r.get('picture', {}).get('file'):
            problems.append(f'{at}: {r["source_id"]} is {rec["rights_status"]}; its picture may not be shipped')
        if str(r.get('date', '9999'))[:10] > date:
            problems.append(f'{at}: the document is dated {r.get("date")}, after the scene date {date}')
        paras = list(r.get('excerpt') or []) + [{'text': t, 'from': r.get('print', {}).get('from')}
                                                for t in (r.get('print', {}).get('head') or [])]
        for i, para in enumerate(paras):
            frm = para.get('from') or {}
            try:
                held = held_text(frm, cache)
            except Exception as err:  # noqa: BLE001
                problems.append(f'{at} paragraph {i + 1}: {err}')
                continue
            text = norm(para.get('text'))
            if not text or text not in held:
                problems.append(f'{at} paragraph {i + 1}: "{text[:60]}…" is not held word for word where '
                                f'its `from` points ({json.dumps(frm)})')
            issue = issue_of(frm)
            if issue:
                entry = corpus.get(issue)
                if not entry:
                    problems.append(f'{at}: issue {issue} is not in the newspaper corpus')
                else:
                    if entry['source_id'] != r['source_id']:
                        problems.append(f'{at}: {issue} is a reading of {entry["source_id"]}, not {r["source_id"]}')
                    if entry['date'] > date:
                        problems.append(f'{at}: {issue} is dated {entry["date"]}, after the scene date {date}')
            if measure and para.get('levels'):
                check_levels(at, i, para, problems)
        try:
            got = derive(scene, date, r)
        except Exception as err:  # noqa: BLE001
            problems.append(f'{at}: cannot place it: {err}')
            continue
        for k, v in got.items():
            if r.get(k) != v:
                problems.append(f'{at}: {k} is {r.get(k)}, derived {v} — run python3 tools/readables.py')
        pic = r.get('picture') or {}
        if pic.get('file') and not (DATA / pic['file']).exists():
            problems.append(f'{at}: picture {pic["file"]} is not in data/readables/')
        if pic and not pic.get('caption'):
            problems.append(f'{at}: a picture carries its caption')
        if pic.get('file') and not pic.get('credit'):
            problems.append(f'{at}: a shipped picture carries its credit')
        if pic and bool(pic.get('file')) == bool(pic.get('structure')):
            problems.append(f'{at}: a picture is either a shipped file or a structure\'s own pictures, not both')
        if pic.get('structure') and not (STRUCTURES / f'{pic["structure"]}.json').exists():
            problems.append(f'{at}: picture structure {pic["structure"]} is not a structure')


def check_levels(at, i, para, problems):
    import reading_levels as rl  # noqa: PLC0415
    from jaunt_reading_level import band_of, BANDS  # noqa: PLC0415
    g0 = rl.grade([para['text']])
    for age, words in para['levels'].items():
        if age not in AGES:
            problems.append(f'{at} paragraph {i + 1}: "{age}" is not an age ({", ".join(AGES)})')
            continue
        g = rl.grade([words])
        want = rl.AGES[age]
        if BANDS.index(band_of(g)) > BANDS.index(want):
            problems.append(f'{at} paragraph {i + 1} {age}: written for grades {want} but reads at grade {g}')
        if g >= g0:
            problems.append(f'{at} paragraph {i + 1} {age}: reads at grade {g}, no easier than as printed ({g0})')


def corpus_index():
    doc = load(CORPUS)
    return {i['id']: i for i in doc.get('issues', [])}


def run(write):
    problems, cache, corpus, libs = [], {}, corpus_index(), liberty_ids()
    for scene in SCENES:
        path = DATA / f'{scene}.json'
        if not path.exists():
            problems.append(f'data/readables/{scene}.json is missing: every scene has its first readables')
            continue
        doc = load(path)
        if write:
            for r in doc.get('readables', []):
                try:
                    r.update(derive(scene, doc.get('scene_date', ''), r))
                except Exception as err:  # noqa: BLE001
                    problems.append(f'{scene} {r.get("id")}: {err}')
            path.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
        check_scene(doc, scene, problems, cache, corpus, libs)
        print(f'{scene}: {len(doc.get("readables", []))} readables')
    for p in problems:
        print('FAIL', p)
    print(f'readables: {"FAIL" if problems else "PASS"} ({len(problems)} problems)')
    return 1 if problems else 0


def self_test():
    """Prove the refusals fire: each broken copy of a real readable must be refused."""
    cache, corpus, libs = {}, corpus_index(), liberty_ids()
    doc = load(DATA / '1835.json')
    base = doc['readables'][0]
    cases = {
        'an invented word': lambda r: r['excerpt'][0].__setitem__('text', r['excerpt'][0]['text'] + ' and free beer'),
        'a source that does not resolve': lambda r: r.__setitem__('source_id', 'chicago_gazette_1835'),
        'a document after the scene date': lambda r: r.__setitem__('date', '1835-08-26'),
        'a paper over a door': lambda r: r['place'].update({'mount': 'wall', 'face': 'v1', 's': 6.1, 'z': 1.2}),
        'a paper on a wall nobody read': lambda r: r['place'].update({'mount': 'wall', 'face': 'u0'}),
        'placement drift': lambda r: r.__setitem__('at_enu', [0, 0]),
        'a retelling harder than the print': lambda r: r['excerpt'][-1].__setitem__('levels', {'8-10': (
            'Notwithstanding the aforementioned considerations, subscriptions are indubitably receivable '
            'contemporaneously at the establishment of the aforementioned periodical publication.')}),
    }
    failed = 0
    for name, breaker in cases.items():
        r = copy.deepcopy(base)
        breaker(r)
        probe = {**doc, 'readables': [r]}
        problems = []
        check_scene(probe, '1835', problems, cache, corpus, libs)
        print(f'   self-test | {name}: {"refused — " + problems[0][:140] if problems else "NOT REFUSED"}')
        if not problems:
            failed += 1
    clean = []
    check_scene({**doc, 'readables': [copy.deepcopy(base)]}, '1835', clean, cache, corpus, libs)
    if clean:
        print('   self-test | the unbroken readable was refused:', clean[0])
        failed += 1
    print(f'readables self-test: {"FAIL" if failed else "PASS"}')
    return 1 if failed else 0


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--self-test', action='store_true')
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    return run(write=not a.check)


if __name__ == '__main__':
    sys.exit(main())
