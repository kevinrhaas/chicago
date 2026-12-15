#!/usr/bin/env python3
"""Read the common structure register and dated checks of later survival.

Use --date YYYY-MM-DD to export the register. Output is an audit, not a
replacement for scene_selection. A phase's upper bound can be the last
map consulted, a move or a remodel. It is never a default demolition date.
"""
from datetime import date
import json
from pathlib import Path

from structure_timeline import reviewed_structures

DATA = Path(__file__).resolve().parents[1] / 'data'


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def fire_history(data=DATA):
    """Register the named outcomes only. An unlisted site has unknown status."""
    doc = read(data/'fire/1871.json')
    named = {key: {'fate': 'survives'} for key in doc['survivors']}
    named.update(doc['structures'])
    return {key: {**outcome, 'sources': doc['sources'], 'liberty': doc['liberty']}
            for key, outcome in named.items()}


def compatible_lifetime(identity, target):
    """An earlier sighting cannot override a recorded loss or uncertain build year."""
    if not identity:
        return True
    if identity.get('construction_years') and identity['construction_years'][1] >= target.year:
        return False
    if identity.get('lost_on'):
        return target.isoformat() < identity['lost_on']
    return not identity.get('loss_years') or target.year < identity['loss_years'][0]


def evidence_index(data=DATA):
    """Index the separate dated reviews without collapsing their date precision."""
    result = {}
    identities = reviewed_structures()
    fire = fire_history(data)
    for path in sorted((data/'traces/structure_history').glob('*.json')):
        doc = read(path)
        target = date.fromisoformat(doc['as_of'])
        by_id = result.setdefault(target, {})
        for key, item in doc['evidence'].items():
            if key in by_id or not (data/'structures'/f'{key}.json').is_file():
                raise ValueError(f'Unknown or repeated structure {key}')
            if item['status'] not in {'direct', 'altered', 'partial', 'review', 'gone', 'proxy'}:
                raise ValueError(f'Unknown ruling for {key}')
            if not item['note'].strip() or not item['sources']:
                raise ValueError(f'Missing support for {key}')
            for source in item['sources']:
                if not (data/'sources'/f'{source}.json').is_file():
                    raise ValueError(f'Unknown source {source} at {key}')
            if item['status'] == 'direct' and not supports_reuse(item, target):
                raise ValueError(f'Insufficient date evidence for {key}')
            if item['status'] == 'direct' and not compatible_lifetime(identities.get(key), target):
                raise ValueError(f'Check shared construction or loss evidence at {key}')
            if item['status'] == 'direct' and target > date(1871, 10, 10):
                # Keep a damaged 1871 phase out of straight re-use. A documented
                # rebuilding needs its own later phase or an altered-site model.
                if key in fire and fire[key]['fate'] != 'survives':
                    raise ValueError(f'Check post-fire replacement at {key}')
            by_id[key] = item
    return result


def evidence_for(target, data=DATA):
    """Do not transfer a historical decision to any other day."""
    return evidence_index(data).get(target, {})


def supports_reuse(item, target):
    """Test conservative year bounds after a review of continuity at the same site."""
    if item.get('status') != 'direct':
        return False
    if item.get('built', 0) >= target.year or item.get('ended', 9999) <= target.year:
        return False
    return (item.get('last_seen', 0) > target.year or
            item.get('standing_through', 0) >= target.year or
            item.get('ended', 0) > target.year)


def register(target, data=DATA):
    """One row per structure with separate phase dates, construction and recorded loss."""
    reviews = evidence_index(data)
    identities = reviewed_structures()
    fire = fire_history(data)
    decisions = reviews.get(target, {})
    # The ordinary resolver owns scene selection. Enumerate its products,
    # rather than assuming that every phase between two dates was drawn.
    appearances = {}
    for directory in sorted((data/'sidecars').iterdir()):
        if directory.is_dir() and directory.name[:4].isdigit():
            for card in directory.glob('*.json'):
                appearances.setdefault(card.stem, []).append(directory.name)
    for path in sorted((data/'structures').glob('*.json')):
        record = read(path)
        key = record['id']
        review = decisions.get(key)
        phases = []
        for phase in record['phases']:
            bounds = phase['documented_range']
            phases.append({
                'phase': phase['id'], 'documented_range': bounds,
                'within_bounds': bounds['from'] <= target.isoformat() <= bounds['to'],
                'position': phase['position'],
            })
        yield {'id': key, 'name': record['name'], 'built': record.get('built'),
               'phases': phases, 'source_scenes': sorted(appearances.get(key, [])),
               'fire_1871': fire.get(key), 'identity': identities.get(key),
               'history': {day.isoformat(): records[key] for day, records in reviews.items()
                           if key in records}, 'review': review}


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--date', type=date.fromisoformat, required=True)
    parser.add_argument('--reviewed', action='store_true', help='only individually researched continuities or losses')
    parser.add_argument('--id', help='look up a single structure id')
    parser.add_argument('--from-scene', action='append', help='restrict to earlier named scene records')
    args = parser.parse_args()
    for row in register(args.date):
        if args.id and args.id != row['id']:
            continue
        if args.from_scene and not set(args.from_scene).intersection(row['source_scenes']):
            continue
        if not args.reviewed or row['review']:
            print(json.dumps(row, ensure_ascii=False))
