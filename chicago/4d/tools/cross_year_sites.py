"""Join named phases to independent survival reviews and compiled scene uses.

Exact IDs establish a relationship to a model. A reconstruction may borrow a
shape without establishing that the same building ever stood at the address.
"""
from collections import defaultdict
import re

from structure_history import evidence_for
from structure_timeline import DATA, classify, fire_records, read, reviewed_structures


def _downtown(index, context):
    """Mirror placedPrairieModels for successful loads. Retain fallback provenance."""
    shells = {item['id']: item for item in context['prairie_houses']}
    for item in index['context_models']:
        key, reuse = item['id'], item['model_reuse']
        address = reuse['address']
        fallback = shells.pop(key, None)
        if re.fullmatch('[0-9]{4}', address):
            alias = shells.pop('prairie_1893_address_'+address, None)
            if alias and fallback:
                raise ValueError(f'Multiple context shells at {address}')
            fallback = alias or fallback
        yield key, dict(kind='borrowed_exterior', id=key, asset=item['asset'], model_reuse=reuse,
                        fallback=fallback and fallback['id'], note=item['history'], sources=item['citation_ids'],
                        local_e=item['placement']['local_e'], local_n=item['placement']['local_n'])
    for item in shells.values():
        # Street numbers alone cannot establish continuity with a named house.
        if item['basis'] == 'identity':
            yield item['id'], _context(item)
    for item in context['south_fronts']:
        if 'structure_id' in item:
            yield item['structure_id'], _context(item)
    for item in context['central_elevators']:
        # A was replaced on the same slip. Only B has a continuity reading.
        if item['id'] == 'central_elevator_b_1893':
            yield 'central_elevator_b_1871', _context(item)


def _context(item):
    return dict(kind='reconstruction', id=item['id'], note=item['note'], sources=item['source_ids'],
                local_e=item['e'], local_n=item['n'])


def _placements(scenes):
    by_id = defaultdict(list)
    for scene, day in scenes.items():
        index = read(DATA / 'sidecars' / scene / 'index.json')
        if index['target_date'] != day:
            raise ValueError(f'Check the compiled date for {scene}')
        entries = [(s['id'], dict(kind='scene_asset', id=s['id'], asset=s['asset'], sidecar=s['sidecar']))
                   for s in index['structures']]
        if scene == '1893_downtown':
            entries.extend(_downtown(index, read(DATA/'context/1893_downtown.json')))
        elif scene == '1933':
            for s in read(DATA/'context/1933.json')['reused_structures']:
                entries.append((s['id'], dict(kind='reviewed_exterior', id=s['id'], asset=s['asset'],
                                              local_e=s['e'], local_n=s['n'], note=s['note'], sources=s['source_ids'])))
        seen = set()
        for key, placement in entries:
            if key in seen:
                raise ValueError(f'Duplicate structure {key} in {scene}')
            seen.add(key)
            by_id[key].append(dict(scene=scene, **placement))
    return by_id


def _successors(reviews, scenes, target):
    """Resolve dated replacement models separately from the predecessor's placements."""
    contexts = {}
    result = {}
    for key, review in reviews.items():
        link = review.get('successor')
        if not link or link['scene'] not in scenes:
            continue
        scene = link['scene']
        if (review['status'] != 'gone' or link['built'] >= target.year
                or scenes[scene] != target.isoformat() or link['id'] == key):
            raise ValueError(f'Check replacement date and identity for {key}')
        if scene not in contexts:
            contexts[scene] = read(DATA / 'context' / f'{scene}.json')
        context = contexts[scene]
        matches = [s for s in context[link['layer']] if s['id'] == link['id']]
        if (context['date'] != target.isoformat() or len(matches) != 1
                or matches[0].get('structure_id') == key
                or not set(matches[0]['source_ids']).intersection(review['sources'])):
            raise ValueError(f'Check replacement evidence for {key} in {scene}')
        result[key] = {**link, **_context(matches[0])}
    return result


def sites(rows, target, scenes):
    """Summarize registry.select decisions by identity without changing eligibility."""
    placements = _placements({key: day for key, day in scenes.items() if day == target.isoformat()})
    identities = reviewed_structures()
    reviews = evidence_for(target)
    successors = _successors(reviews, scenes, target)
    fire = fire_records()
    result = {}
    for row in rows:
        key = row['id']
        identity = identities.get(key)
        entry = result.setdefault(key, dict(id=key, name=row['name'], built=row['built'],
                                           demolition=row['demolition'], identity=identity,
                                           review=reviews.get(key), fire_1871=fire.get(key),
                                           placements=placements.get(key, []), phases=[]))
        if key in successors:
            if entry['placements']:
                raise ValueError(f'Replaced structure {key} still placed on {target}')
            entry['successor'] = successors[key]
        status = ('unknown range' if row['invalid_history'] else
                  classify(row['documented_range'], target, identity, fire.get(key), row['built']))
        fields = ('phase', 'version', 'eligible', 'reason', 'asset', 'documented_range', 'local_e',
                  'local_n', 'selected_scenes', 'position_confidence', 'asset_registered')
        entry['phases'].append({'status': status, **{field: row[field] for field in fields}})
    return list(result.values())
