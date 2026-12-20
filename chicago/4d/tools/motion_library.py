#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""T-4312 (People H27): validate the reference motion library.

    python3 tools/motion_library.py              the summary
    python3 tools/motion_library.py --check      the gate (check.sh)
    python3 tools/motion_library.py --self-test  prove each refusal fires

data/humans/motion_library/manifest.json names six body or activity profiles, the clips
that stand for them and the rights each clip rests on. A reference clip that is captured
or licensed later drops in as one more `clips[]` entry; this tool says whether it may be
called approved. It refuses:

  * a manifest that does not follow manifest.schema.json;
  * a profile set other than the six (idle, walk_slow, walk_brisk, walk_loaded, run,
    transitions), or a ticket motion (idle, slow, brisk and loaded walks, run, pivot,
    reach, seated transition) no profile covers;
  * a clip that names an unknown profile, a duplicate id, a contact or phase marker
    outside its duration, or a foot whose touchdown and toe-off are the same instant;
  * an APPROVED clip whose rights are not cleared or project-authored, that carries no
    licence, holder or evidence, is not fitted to the shared rig, a locomotion clip with
    no contacts or a moving one with no root track, or one that
    data/humans/motion_library/comparison.json does not show within one 60 Hz frame on
    its contacts and closed as a loop;
  * rights left blank: `unknown` must say what is unknown, and an unknown or
    check_required clip may never be approved (AGENTS.md hard rule 6);
  * an embedded clip whose GLB in assets/humans/web does not carry it, or carries it with
    another duration, key count, loop flag or ground speed, or whose GLB declares a
    licence other than the one the entry claims;
  * a baseline count (35 bodies, 32 with only idle and walk, 3 seated) that the exports
    no longer give;
  * a candidate source with a web address (names only: nothing is fetched or licensed by
    a run), and a comparison file whose profiles are not the manifest's.
"""
from __future__ import annotations

import copy
import hashlib
import json
import struct
import sys
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
LIB = APP / 'data/humans/motion_library'
MANIFEST = LIB / 'manifest.json'
SCHEMA = LIB / 'manifest.schema.json'
COMPARISON = LIB / 'comparison.json'
WEB = APP / 'assets/humans/web'

PROFILES = ('idle', 'walk_slow', 'walk_brisk', 'walk_loaded', 'run', 'transitions')
MOTIONS = ('idle', 'slow_walk', 'brisk_walk', 'loaded_walk', 'run', 'pivot', 'reach', 'seated_transition')
LOCOMOTION = ('walk_slow', 'walk_brisk', 'walk_loaded', 'run')
APPROVABLE_RIGHTS = ('project_authored', 'cleared')
FIXTURE = 'c4d_fixture'
FRAME_S = 1 / 60


def glb_json(path: Path) -> dict:
    data = path.read_bytes()
    if data[:4] != b'glTF':
        raise ValueError(f'{path.name}: not a GLB')
    n = struct.unpack('<I', data[12:16])[0]
    return json.loads(data[20:20 + n])


def human_meta(doc: dict) -> dict:
    meta = (doc.get('scenes') or [{}])[0].get('extras', {}).get('chicago4d_human')
    if isinstance(meta, str):
        meta = json.loads(meta)
    return meta or {}


def clip_facts(doc: dict, name: str):
    """Duration, key count and extras of the named animation, read from accessor bounds."""
    for anim in doc.get('animations', []):
        if anim.get('name') != name:
            continue
        inputs = [doc['accessors'][s['input']] for s in anim['samplers']]
        return {'duration_s': max(a['max'][0] for a in inputs) - min(a['min'][0] for a in inputs),
                'keys': max(a['count'] for a in inputs), 'extras': anim.get('extras', {})}
    return None


def exports(web: Path = WEB) -> dict:
    """asset id -> parsed web LOD0 JSON, the fixture left out."""
    out = {}
    for path in sorted(web.glob('*.lod0.glb')):
        asset = path.name[:-len('.lod0.glb')]
        if asset != FIXTURE:
            out[asset] = glb_json(path)
    return out


def validate(manifest: dict, schema: dict, comparison: dict | None, docs: dict) -> list[str]:
    errs: list[str] = []
    try:
        from jsonschema import Draft202012Validator
    except ImportError:
        return ['jsonschema is not installed (pip install jsonschema); a skip is not a pass']
    Draft202012Validator.check_schema(schema)
    for e in sorted(Draft202012Validator(schema).iter_errors(manifest), key=lambda e: list(e.path)):
        errs.append(f"schema: {'/'.join(str(p) for p in e.path) or '(root)'}: {e.message}")
    if errs:
        return errs

    # Profiles: the six, and every ticket motion in one of them.
    ids = [p['id'] for p in manifest['profiles']]
    if sorted(ids) != sorted(PROFILES) or len(ids) != len(set(ids)):
        errs.append(f'profiles: {ids}, want each of {list(PROFILES)} once')
    covered = {m for p in manifest['profiles'] for m in p['motions']}
    for m in MOTIONS:
        if m not in covered:
            errs.append(f'profiles: the ticket motion {m!r} is in no profile')

    clips = manifest['clips']
    by_id = {}
    for c in clips:
        if c['id'] in by_id:
            errs.append(f"clips: {c['id']} twice")
        by_id[c['id']] = c
    for p in manifest['profiles']:
        for cid in p['comparison']['clips']:
            if cid not in by_id:
                errs.append(f"profiles.{p['id']}: compares an unknown clip {cid}")
        for b in p['comparison']['bodies']:
            if b['asset'] not in docs:
                errs.append(f"profiles.{p['id']}: body {b['asset']} has no web LOD0 export")
        if p['id'] in LOCOMOTION and not p['comparison']['procedural']:
            errs.append(f"profiles.{p['id']}: a locomotion profile must drive the procedural solver")

    for c in clips:
        where = f"clips.{c['id']}"
        if c['profile'] not in ids:
            errs.append(f"{where}: unknown profile {c['profile']}")
        d = c['duration_s']
        for pm in c['phase_markers']:
            if pm['t_s'] > d + 1e-9:
                errs.append(f"{where}: phase marker {pm['name']} at {pm['t_s']} s is past the clip's {d} s")
        if c['contacts']:
            for side, m in c['contacts']['markers'].items():
                for k in ('touchdown_s', 'toe_off_s'):
                    if m[k] >= d - 1e-9:
                        errs.append(f'{where}: {side} {k} {m[k]} s is not inside the {d} s cycle')
                if abs(m['touchdown_s'] - m['toe_off_s']) < FRAME_S:
                    errs.append(f'{where}: {side} touches down and lifts off within one frame')
        r = c['rights']
        if r['status'] == 'unknown' and len(r['note'].strip()) < 20:
            errs.append(f'{where}: rights unknown must say what is unknown')
        if c['speed_m_s'] > 0 and not c['in_place'] and c['root_track']['kind'] == 'in_place':
            errs.append(f'{where}: a moving clip that is not in place must carry its root track')

        if c['kind'] == 'reference':
            src = c['source']
            if not src.get('file') or not src.get('sha256'):
                errs.append(f'{where}: a reference clip names its file and sha256')
            else:
                f = APP / src['file']
                if not f.is_file():
                    errs.append(f"{where}: {src['file']} does not exist")
                elif hashlib.sha256(f.read_bytes()).hexdigest() != src['sha256']:
                    errs.append(f"{where}: {src['file']} does not match its sha256")
        if c['status'] == 'approved':
            if c['kind'] != 'reference':
                errs.append(f'{where}: only a reference clip may be approved; an embedded project clip stays baseline')
            if r['status'] not in APPROVABLE_RIGHTS:
                errs.append(f"{where}: approved with rights {r['status']} (hard rule 6: no asset without licence provenance)")
            if not r['license'] or not r['holder'] or not r['evidence']:
                errs.append(f'{where}: approved without a licence, holder and evidence')
            if c['rig_fit']['status'] not in ('native', 'fitted'):
                errs.append(f"{where}: approved but {c['rig_fit']['status']} to the shared rig")
            if c['profile'] in LOCOMOTION and not c['contacts']:
                errs.append(f'{where}: an approved locomotion clip carries no contacts')
            if c['speed_m_s'] > 0 and c['root_track']['kind'] == 'in_place' and not c['in_place']:
                errs.append(f'{where}: approved moving clip with no root track')
            rows = [cl for p in (comparison or {}).get('profiles', []) for b in p['bodies'] for cl in b['clips']
                    if cl['clip_id'] == c['id']]
            if not rows:
                errs.append(f'{where}: approved but not measured in {COMPARISON.name} (run tools/motion_reference_compare.mjs --write)')
            for row in rows:
                if not row['closure']['pass'] and c['loop']:
                    errs.append(f'{where}: approved loop does not close ({row["closure"]})')
                if c['contacts'] and not (row.get('markers') or {}).get('within_one_frame'):
                    errs.append(f"{where}: approved but its contacts are not within one 60 Hz frame ({(row.get('markers') or {}).get('worst_frames')} frames)")

        # Embedded clips: re-read every export they claim.
        if c['kind'] == 'embedded':
            emb = c.get('embedded')
            if not emb:
                errs.append(f'{where}: embedded clip with no `embedded` block')
                continue
            assets = sorted(docs) if '*' in emb['assets'] else emb['assets']
            for asset in assets:
                doc = docs.get(asset)
                if doc is None:
                    errs.append(f'{where}: {asset} has no web LOD0 export')
                    continue
                facts = clip_facts(doc, emb['clip'])
                if facts is None:
                    errs.append(f"{where}: {asset} does not carry {emb['clip']}")
                    continue
                if abs(facts['duration_s'] - d) > 1e-3:
                    errs.append(f"{where}: {asset} {emb['clip']} lasts {facts['duration_s']:.4f} s, the entry says {d}")
                if 'keys' in c and facts['keys'] != c['keys']:
                    errs.append(f"{where}: {asset} {emb['clip']} has {facts['keys']} keys, the entry says {c['keys']}")
                ex = facts['extras']
                if 'loop' in ex and bool(ex['loop']) != c['loop']:
                    errs.append(f"{where}: {asset} loop {ex['loop']}, the entry says {c['loop']}")
                want = (c.get('speed_overrides') or {}).get(asset, c['speed_m_s'])
                if want > 0 and abs(float(ex.get('speed_m_s', -1)) - want) > 1e-9:
                    errs.append(f"{where}: {asset} walks at {ex.get('speed_m_s')} m/s, the entry says {want}")
                lic = human_meta(doc).get('license')
                if c['rights']['status'] == 'project_authored' and lic != c['rights']['license']:
                    errs.append(f"{where}: {asset} declares licence {lic!r}, the entry {c['rights']['license']!r}")
            for asset in (c.get('speed_overrides') or {}):
                if asset not in assets:
                    errs.append(f'{where}: speed override for {asset}, which the clip does not list')

    # The baseline counts, re-derived.
    names = {a: {x.get('name') for x in doc.get('animations', [])} for a, doc in docs.items()}
    got = {'non_fixture_lod0': len(names),
           'idle_walk_only': sum(1 for n in names.values() if n == {'idle', 'walk'}),
           'with_seated': sum(1 for n in names.values() if 'sit_drive' in n)}
    for k, v in got.items():
        if manifest['baseline'][k] != v:
            errs.append(f"baseline.{k}: {manifest['baseline'][k]} recorded, the exports give {v}")

    for s in manifest['candidate_sources']:
        if '://' in s['name'] + s['note'] or 'www.' in s['name'] + s['note']:
            errs.append(f"candidate_sources: {s['name']!r} carries an address; name sources only")
        if s['status'] == 'licensed' and not any(c['status'] in ('candidate', 'approved') and c['source']['type'].startswith('licensed')
                                                 for c in clips):
            errs.append(f"candidate_sources: {s['name']!r} marked licensed with no licensed clip entry")

    if comparison is None:
        errs.append(f'{COMPARISON.name} is missing (run tools/motion_reference_compare.mjs --write)')
    else:
        cids = [p['id'] for p in comparison.get('profiles', [])]
        if cids != ids:
            errs.append(f'{COMPARISON.name}: profiles {cids}, the manifest {ids}')
    return errs


def load():
    manifest = json.loads(MANIFEST.read_text())
    schema = json.loads(SCHEMA.read_text())
    comparison = json.loads(COMPARISON.read_text()) if COMPARISON.exists() else None
    return manifest, schema, comparison, exports()


def self_test() -> int:
    manifest, schema, comparison, docs = load()
    base = validate(manifest, schema, comparison, docs)
    if base:
        print('self-test: the committed library is not clean to begin with:')
        for e in base:
            print(f'  {e}')
        return 1

    def clip(m, cid):
        return next(c for c in m['clips'] if c['id'] == cid)

    def approve(m, cid='embedded_walk'):
        c = clip(m, cid)
        c['status'] = 'approved'
        return c

    cases = []

    def case(name, mutate, expect, comp=None):
        cases.append((name, mutate, expect, comp))

    case('schema refuses an unknown field', lambda m: m.update(extra=1), 'schema:')
    case('a missing profile', lambda m: m['profiles'].pop(), 'profiles:')
    case('a ticket motion with no profile', lambda m: m['profiles'][-1]['motions'].remove('reach'), "'reach' is in no profile")
    case('an unknown clip compared', lambda m: m['profiles'][0]['comparison']['clips'].append('nope'), 'unknown clip nope')
    case('a marker past the cycle', lambda m: clip(m, 'embedded_walk')['contacts']['markers']['l'].update(toe_off_s=1.5), 'not inside')
    case('touchdown and toe-off together', lambda m: clip(m, 'embedded_walk')['contacts']['markers']['l'].update(toe_off_s=0.001), 'within one frame')
    case('unknown rights with no reason', lambda m: clip(m, 'embedded_idle')['rights'].update(status='unknown', note='?'), 'must say what is unknown')
    case('approved on unknown rights', lambda m: approve(m)['rights'].update(status='unknown', note='the dataset terms were never read by anyone'), 'hard rule 6')
    case('approved with no licence', lambda m: approve(m)['rights'].update(license=None), 'without a licence')
    case('approved unfitted', lambda m: approve(m)['rig_fit'].update(status='unfitted'), 'unfitted to the shared rig')
    case('approved locomotion with no contacts', lambda m: approve(m).update(contacts=None), 'carries no contacts')
    case('approved off by more than a frame', lambda m: approve(m), 'not within one 60 Hz frame')
    def unmeasure(c):
        for p in c['profiles']:
            for b in p['bodies']:
                b['clips'] = [x for x in b['clips'] if x['clip_id'] != 'embedded_sit_drive']
    case('approved but never measured', lambda m: approve(m, 'embedded_sit_drive'), 'not measured', comp=unmeasure)
    case('a clip the export lacks', lambda m: clip(m, 'embedded_sit_drive')['embedded']['assets'].append('lady_1812'), 'does not carry sit_drive')
    case('a wrong duration', lambda m: clip(m, 'embedded_idle').update(duration_s=2.5), 'lasts')
    case('a wrong key count', lambda m: clip(m, 'embedded_walk').update(keys=36), 'keys')
    case('a wrong ground speed', lambda m: clip(m, 'embedded_walk').update(speed_m_s=0.7), 'walks at')
    case('a wrong licence', lambda m: clip(m, 'embedded_idle')['rights'].update(license='CC-BY-4.0'), 'declares licence')
    case('a stale baseline', lambda m: m['baseline'].update(idle_walk_only=31), 'baseline.idle_walk_only')
    case('an address on a candidate', lambda m: m['candidate_sources'][0].update(note='see https://example.org'), 'carries an address')
    case('a moving clip with no root track', lambda m: clip(m, 'embedded_walk').update(in_place=False), 'root track')
    case('a comparison with other profiles', lambda m: None, 'comparison.json: profiles',
         comp=lambda c: c['profiles'].pop())
    case('no comparison at all', lambda m: None, 'is missing', comp=lambda c: 'drop')

    case('an embedded project clip approved', lambda m: approve(m, 'embedded_idle'), 'only a reference clip')

    def reference(m, sha=None):
        # A stand-in reference idle: Otis's own export as its file, cleared rights, fitted.
        f = 'assets/humans/web/bardwell_otis_1835.lod0.glb'
        c = copy.deepcopy(clip(m, 'embedded_idle'))
        c.update(id='ref_idle_selftest', kind='reference', status='approved', clip_name='idle')
        c.pop('embedded', None)
        c['source'] = {'type': 'licensed_dataset', 'citation': 'self-test stand-in', 'file': f,
                       'sha256': sha or hashlib.sha256((APP / f).read_bytes()).hexdigest()}
        c['rights'] = {'status': 'cleared', 'license': 'stand-in', 'holder': 'stand-in', 'evidence': ['self-test'], 'note': 'self-test stand-in'}
        m['clips'].append(c)
        m['profiles'][0]['comparison']['clips'].append(c['id'])

    def measured(comp):
        row = copy.deepcopy(comp['profiles'][0]['bodies'][0]['clips'][0])
        row['clip_id'] = 'ref_idle_selftest'
        comp['profiles'][0].setdefault('reference_clips', []).append(row)
        comp['profiles'][0]['bodies'][0]['clips'].append(row)
    case('a reference whose file changed', lambda m: reference(m, '0' * 64), 'does not match its sha256', comp=measured)

    failed = 0
    for name, mutate, expect, comp in cases:
        m = copy.deepcopy(manifest)
        mutate(m)
        c = copy.deepcopy(comparison)
        if comp:
            c = None if comp(c) == 'drop' else c
        found = validate(m, schema, c, docs)
        if any(expect in e for e in found):
            print(f'self-test: {name}: refused')
        else:
            failed += 1
            print(f'self-test: FAIL {name}: expected a refusal with {expect!r}, got {found[:3]}')
    # A reference clip that meets every rule passes.
    m = copy.deepcopy(manifest)
    c = copy.deepcopy(comparison)
    reference(m)
    measured(c)
    found = validate(m, schema, c, docs)
    if found:
        failed += 1
        print(f'self-test: FAIL a cleared, measured, closed reference idle is refused: {found[:3]}')
    else:
        print('self-test: a cleared, hashed, measured and closed reference idle may be approved')
    print('motion library self-test: ' + ('PASS' if not failed else f'{failed} FAILED'))
    return 1 if failed else 0


def main(argv: list[str]) -> int:
    if '--self-test' in argv:
        return self_test()
    manifest, schema, comparison, docs = load()
    errs = validate(manifest, schema, comparison, docs)
    if '--check' in argv:
        if errs:
            print(f'motion library: {len(errs)} problem(s) in {MANIFEST.relative_to(APP)}:')
            for e in errs:
                print(f'  {e}')
            return 1
    else:
        for e in errs:
            print(f'  problem: {e}')
    by_status = {}
    for c in manifest['clips']:
        by_status[c['status']] = by_status.get(c['status'], 0) + 1
    print(f"motion library: {len(manifest['profiles'])} profiles, {len(manifest['clips'])} clips "
          f"({', '.join(f'{v} {k}' for k, v in sorted(by_status.items()))}), "
          f"{len(manifest['candidate_sources'])} candidate sources, decision {manifest['decision']['status']}"
          + (': PASS' if not errs else ''))
    return 1 if errs else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
