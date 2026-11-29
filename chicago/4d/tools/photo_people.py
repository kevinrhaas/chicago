#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""A person-by-year photo audit and standalone review/intake page (T-3861).

python3 tools/photo_people.py
Writes work/photo-people/index.html and coverage.json; no runtime assets change.
The report reads exact IDs and scene bindings. Names never establish an identity.
"""
import argparse
from collections import Counter
from functools import lru_cache
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
YEARS = ('1812', '1835', '1871', '1904')
VARIATION = ROOT / 'data/humans/variation'


@lru_cache(maxsize=None)
def read(relative):
    path = ROOT / relative
    return json.loads(path.read_text()) if path.is_file() else None


def named(document, key):
    if isinstance(document, dict):
        if key in (document.get('id'), document.get('person_id'), document.get('person')):
            return document
        for value in document.values():
            result = named(value, key)
            if result is not None:
                return result
    elif isinstance(document, list):
        for value in document:
            result = named(value, key)
            if result is not None:
                return result
    return None


def display_name(person, key):
    label = person.get('name') or person.get('label') or key
    return label.get('display', key) if isinstance(label, dict) else str(label)


def audit():
    read.cache_clear()
    bank = read('data/humans/variation/historical_photo_faces.json')
    entries = {(str(f['historical']['scene']), f['id']): f for f in bank['faces']}
    people = {}
    for suffix in ('', '_1835', '_1871'):
        file = f'assets/humans/web/hm08_variation_persons{suffix}.json'
        for key, row in read(file)['persons'].items():
            year = str(row['scene'])
            if year in YEARS:
                people[(year, key)] = (row, file)
    rows = []
    placed = {year: {p['person'] for p in (read(f'data/humans/inside_{year}.json') or {}).get('people', []) if p.get('asset_id')}
              for year in YEARS}
    for (year, key), (row, registry) in sorted(people.items()):
        document = read(row['record']) if row.get('record') else None
        person = named(document, key) or {}
        portrait = read(f'data/humans/variation/portraits/{key}.json') or {}
        # Portrait files are keyed by ID; a same ID in another year is not a binding.
        if str(portrait.get('scene')) != year:
            portrait = {}
        entry = entries.get((year, key))
        historical = (entry or {}).get('historical', {})
        skin_path = row.get('skin', {}).get('record')
        skin = read(skin_path) if skin_path else None
        valid_skin = bool(skin and skin.get('person_id') == key and str(skin.get('scene')) == year)
        active_entry = bool(entry and not historical.get('superseded_by_skin')
                            and not row.get('looks', {}).get('face_pick') and not valid_skin)
        mapped = valid_skin or active_entry
        stand_in = portrait.get('stand_in') or historical.get('stand_in')
        kind = ('owner_reference' if valid_skin and stand_in else 'stand_in' if stand_in else 'own_portrait') if mapped else 'missing'
        source_id = (skin or {}).get('source') if valid_skin else historical.get('original_source') or portrait.get('source')
        source = read(f'data/sources/{source_id}.json') if source_id else None
        source = source or {}
        stored = person.get('portrait') or {}
        flags = []
        if skin_path and not valid_skin:
            flags.append('Skin record missing or person/year differs')
        if entry and historical.get('superseded_by_skin') and not valid_skin:
            flags.append('Archived mapping has no matching compiled replacement')
        if source_id and not source:
            flags.append('Source record missing')
        if source.get('rights_status') == 'check_required':
            flags.append('Rights require checking; no derivative permitted')
        if source.get('asset_use') == 'text_only':
            flags.append('Current source record permits text only')
        if stored.get('image') and not mapped:
            flags.append('Stored portrait reference is not mapped')
        age = row.get('age')
        scene_age = historical.get('scene_age', age)
        age_basis = age or 'No scene age stated; runtime uses a seeded appearance estimate'
        if mapped and age is None:
            flags.append('Scene age is not attested; reference age and seeded appearance need review')
        rows.append({'year': year, 'id': key, 'name': display_name(person, key),
                     'kind': kind, 'mapped': mapped, 'compiled': True,
                     'active': bool(row.get('drawn_as')) or key in placed[year],
                     'registry': registry, 'record': row.get('record'),
                     'skin': skin_path if valid_skin else None, 'source': source_id,
                     'source_date': source.get('date'), 'describes_date': source.get('describes_date'),
                     'rights': source.get('rights_status'), 'asset_use': source.get('asset_use'),
                     'source_url': source.get('url'), 'scene_age': scene_age,
                     'scene_age_basis': age_basis,
                     'reference_age': portrait.get('age_at_picture_years', (entry or {}).get('age')),
                     'age_note': portrait.get('age_note') or historical.get('photo_age_basis'),
                     'stand_in': stand_in, 'stored_portrait': stored or None,
                     'archived_atlas': bool(historical.get('superseded_by_skin')),
                     'flags': flags})
    # Carded people may not yet have a compiled/drawn figure. Retain that distinction.
    indexed = {(r['year'], r['id']): r for r in rows}
    for folder, year in [('data/residents_1812/households', '1812'), ('data/residents/households', '1835'),
                         ('data/residents_1871/households', '1871'), ('data/residents_1904/households', '1904')]:
        for path in sorted((ROOT / folder).glob('*.json')):
            document = read(str(path.relative_to(ROOT)))
            for person in document.get('persons', []):
                stored = person.get('portrait')
                if not isinstance(stored, dict) or not stored.get('image'):
                    continue
                key = person['id']
                if (year, key) in indexed:
                    row = indexed[(year, key)]
                    row['stored_portrait'] = stored
                    continue
                alias = indexed.get((year, person.get('own_card')))
                source_id = stored.get('source_id') or (alias or {}).get('source')
                source = read(f'data/sources/{source_id}.json') if source_id else {}
                source = source or {}
                rows.append({'year': year, 'id': key, 'name': display_name(person, key),
                             'kind': 'linked_card' if alias else 'missing', 'mapped': False, 'compiled': False, 'active': False,
                             'alias_of': person.get('own_card') if alias else None,
                             'record': str(path.relative_to(ROOT)), 'stored_portrait': stored,
                             'source': source_id, 'source_date': source.get('date'),
                             'describes_date': source.get('describes_date'),
                             'rights': source.get('rights_status'), 'asset_use': source.get('asset_use'),
                             'source_url': source.get('url'),
                             'flags': (['Historical-address card links explicitly to ' + alias['id'] + '; no separate figure'] if alias else
                                       ['Stored portrait; no compiled person binding in this year',
                                        'Portrait date and scene age need review'])
                                      + (['Current source record permits text only'] if source.get('asset_use') == 'text_only' else [])})
    references = {}
    for row in rows:
        if row.get('stored_portrait') and not row.get('alias_of'):
            references.setdefault(row['id'], []).append({'card_year': row['year'], 'portrait': row['stored_portrait']})
    for row in rows:
        if row['kind'] == 'missing' and not row.get('stored_portrait') and row['id'] in references:
            # An explicit ID is a research lead, not an automatic photo/year binding.
            row['available_portrait_references'] = references[row['id']]
            row['flags'].append('Same-ID portrait exists on another year card; verify identity and age before mapping')
    rows.sort(key=lambda r: (not r['mapped'], not bool(r.get('stored_portrait') or r.get('available_portrait_references')), r['year'], r['name'], r['id']))
    summary = {}
    for year in YEARS:
        own = [r for r in rows if r['year'] == year]
        summary[year] = {'compiled_people': sum(r['compiled'] for r in own),
                         'by_kind': dict(Counter(r['kind'] for r in own if r['compiled'])),
                         'active_mapped': sum(r['mapped'] and r['active'] for r in own),
                         'stored_unmapped': sum(bool(r.get('stored_portrait')) and not r['mapped'] and not r.get('alias_of') for r in own),
                         'available_unmapped': sum(bool(r.get('stored_portrait') or r.get('available_portrait_references')) and not r['mapped'] and not r.get('alias_of') for r in own)}
    return {'format': 'chicago4d_photo_people_audit_v1', 'ticket': 'T-3861',
            'not_a_reading': 'Exact-ID coverage inventory of existing committed metadata; no new identification or archival reading.',
            'limits': ['Generic photographic faces are not historical likenesses.',
                       'Compiled people are not a count of actors loaded at once.',
                       'Publication dates are not necessarily photographic exposure dates.',
                       'A mapped portrait does not certify a perfect match or unseen angles.',
                       'Generated angles, colour inferred from monochrome and changes of age remain reconstruction.'],
            'summary': summary, 'people': rows}


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--out', type=Path, default=ROOT / 'work/photo-people')
    ap.add_argument('--summary', type=Path, help='also write a compact review record (no missing-person roster)')
    args = ap.parse_args()
    report = audit()
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / 'coverage.json').write_text(json.dumps(report, ensure_ascii=False, separators=(',', ':')) + '\n')
    template = (ROOT / 'tools/photo_people.html').read_text()
    # This is inert JSON, not HTML. Escape script-closing input even in trusted data.
    payload = json.dumps(report, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
    (args.out / 'index.html').write_text(template.replace('/* PHOTO_PEOPLE_DATA */null', payload))
    if args.summary:
        compact = {**report, 'people': [r for r in report['people'] if r['mapped'] or r.get('stored_portrait') or r['flags']]}
        args.summary.parent.mkdir(parents=True, exist_ok=True)
        args.summary.write_text(json.dumps(compact, indent=1, ensure_ascii=False) + '\n')
    for year, counts in report['summary'].items():
        print(year, json.dumps(counts))
    print('Review and intake:', args.out / 'index.html')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
