#!/usr/bin/env python3
"""Index model phases, dated sightings and independently identified buildings.

Run with --date YYYY-MM-DD --output path.json to export the cross-year inventory.
No output is committed or carried in the browser. A context building is a sample
of a district's massing and cannot establish the life of a named structure.
"""
import argparse
from collections import Counter, defaultdict
from datetime import date
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
REVIEW = DATA / 'traces' / 'structure_lifetimes.json'


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def reviewed_houses():
    return validate_records(read(REVIEW)['houses'])


def reviewed_structures():
    ledger = read(REVIEW)
    return validate_records(ledger['houses'] + ledger['other_structures'])


def validate_records(rows):
    by_id = {}
    addresses = set()
    for row in rows:
        if 'address' in row and row['address'] in addresses:
            raise ValueError(f"Review overlapping Prairie identities at {row['address']}")
        if 'address' in row:
            addresses.add(row['address'])
        sid = row['id']
        if sid in by_id or not (DATA / 'structures' / (sid + '.json')).is_file():
            raise ValueError(f'{sid}: missing or duplicate identity')
        if not row['sources'] or not row['evidence']:
            raise ValueError(f'{sid}: a dated identity requires a source and a reading')
        for source in row['sources']:
            if not (DATA / 'sources' / (source+'.json')).is_file():
                raise ValueError(f'{sid}: missing source {source}')
        for field in ('construction_years', 'loss_years'):
            years = row.get(field)
            if years and years[1] < years[0]:
                raise ValueError(f'{sid}: reversed {field}')
        last = date.fromisoformat(row['standing_until']).year if row.get('standing_until') else row['standing_by']
        if last < row['standing_by']:
            raise ValueError(f'{sid}: reversed survival interval')
        if row.get('loss_years') and row['loss_years'][0] <= last:
            raise ValueError(f'{sid}: contradictory survival evidence')
        built = row.get('construction_years')
        if built and built[0] > row['standing_by']:
            raise ValueError(f'{sid}: built after its first sighting')
        if row.get('standing_on') and date.fromisoformat(row['standing_on']).year != row['standing_by']:
            raise ValueError(f'{sid}: inconsistent first sighting')
        if row.get('lost_on'):
            year = date.fromisoformat(row['lost_on']).year
            if row['loss_years'] != [year, year]:
                raise ValueError(f'{sid}: inconsistent loss date')
        by_id[sid] = row
    return by_id


def status(span, target, review=None):
    """Phase validity is separate from survival. A year alone cannot place a day."""
    if review:
        loss = review.get('loss_years')
        built = review.get('construction_years')
        if review.get('lost_on'):
            if target.isoformat() >= review['lost_on']:
                return 'lost' if target.isoformat() > review['lost_on'] else 'lost on this date'
            if span['to'] < target.isoformat():
                return 'same building, check appearance'
        elif loss and target.year >= loss[0]:
            return 'lost' if target.year > loss[1] else 'loss date uncertain'
        if built and target.year <= built[1]:
            return 'not built' if target.year < built[0] else 'completion date uncertain'
    if span['from'] <= target.isoformat() <= span['to']:
        return 'in phase'
    if (review and target.isoformat() < span['from']
            and (review['standing_by'] < target.year or
                 review.get('standing_on', '9999-12-31') <= target.isoformat())):
        # Only bridge a gap to the *same* later building, never two occupants
        # of the same address. This says nothing about the later facade.
        return 'same building, check appearance'
    if target.isoformat() > span['to']:
        if review and target.isoformat() <= review.get('standing_until', ''):
            return 'same building, check appearance'
        return 'phase ended' if span.get('to_is') == 'ended' else 'after evidence'
    return 'before evidence'


def fire_records():
    """A disaster changes condition. Standing walls alone do not date a rebuild."""
    fire = read(DATA / 'fire/1871.json')
    records = dict(fire['structures'])
    for sid in fire['survivors']:
        records.setdefault(sid, {'fate': 'survives'})
    return records


def classify(span, target, review, fire, built):
    if fire and target > date(1871, 10, 10):
        if fire['fate'] == 'collapses':
            return 'fire loss'
        if fire['fate'] in ('roof_burns', 'walls_stand'):
            return 'fire damage, check rebuild'
    decision = status(span, target, review)
    if (decision == 'in phase' and not review and built
            and built['value'] == target.year and span['from'].endswith('-01-01')
            and span.get('from_is') != 'began'):
        return 'completion date uncertain'
    return decision


def local_position(pos, datum):
    if pos.get('utm_e') is None or pos.get('utm_n') is None:
        return None
    return [round(pos['utm_'+axis] - datum['origin_utm_'+axis], 3) for axis in 'en']


def inside(point, bounds):
    return point is not None and all(bounds[k][0] <= v <= bounds[k][1]
                                     for k, v in zip('en', point))


def inventory(target, bounds=None):
    fire = fire_records()
    datum = read(DATA / 'datum.json')
    reviewed = reviewed_structures()
    assets = defaultdict(dict)
    for path in sorted((DATA / 'sidecars').glob('*/index.json')):
        for row in read(path)['structures']:
            if 'asset' in row:
                sidecar = read(DATA / row['sidecar'])
                assets[row['id'], sidecar['phase']][path.parent.name] = row['asset']
    for path in sorted((DATA / 'structures').glob('*.json')):
        structure = read(path)
        sid = structure['id']
        review = reviewed.get(sid)
        for phase in structure['phases']:
            span = phase['documented_range']
            pos = phase['position']
            point = local_position(pos, datum)
            # A structure-level date can refer to just one build, e.g. the
            # Sauganash frame block. Never use it to date a separate phase.
            built = structure.get('built') if len(structure['phases']) == 1 else None
            event = fire.get(sid) if span['from'] <= '1871-10-10' and span['to'] >= '1871-10-08' else None
            yield {
                'local_en_m': point, 'within_bounds': inside(point, bounds) if bounds else None,
                'rotation_deg': pos.get('rotation_deg'), 'footprint_uv_m': phase['footprint'].get('polygon'),
                'location': pos.get('symbolic_location'), 'position_confidence': pos.get('confidence'),
                'structure_built_claim': structure.get('built'), 'fire_1871': event,
                'phase_history': phase.get('change_note'), 'build_note': phase.get('build_note'),
                'review_required': structure.get('review_required', False),
                'id': sid, 'phase': phase['id'], 'name': structure['name'],
                'archetype': structure['archetype'], 'utm_m': [pos.get('utm_e'), pos.get('utm_n')],
                'documented_range': span, 'identity': review,
                'phase_start': span['from'] if span.get('from_is') == 'began' else None,
                'phase_end': span['to'] if span.get('to_is') == 'ended' else None,
                'geometry_sources': sorted(set(pos.get('sources', []) + phase['footprint'].get('sources', []))),
                'assets_by_scene': assets[sid, phase['id']], 'status': classify(span, target, review, event, built),
            }


def street_key(name):
    # The three surveys use written and numbered forms on the south side.
    # Limit aliases to this comparison. Later names
    # must not silently become evidence about Chicago's earlier grid.
    numbers = {'Twelfth': 12, 'Thirteenth': 13, 'Fourteenth': 14, 'Sixteenth': 16, 'Eighteenth': 18, 'Twentieth': 20,
               'Twenty-first': 21, 'Twenty-second': 22}
    stem = name.removeprefix('East ').removesuffix(' Street')
    if stem in numbers:
        return str(numbers[stem])
    if stem[:-2].isdigit() and stem[-2:] in ('st', 'nd', 'rd', 'th'):
        return stem[:-2]
    return name


def compare_streets(scene, contexts):
    """Report offsets from named lines, never infer continuity by name alone."""
    from shapely.geometry import LineString, MultiLineString, Point
    from prairie_streets_1893 import carriageway_axis
    nets = {}
    for year, doc in contexts.items():
        groups = defaultdict(list)
        for row in doc['streets']:
            if year == '1871':
                name, grade = row['name'], row['alignment']
                line = row['a'], row['b']
            else:
                x, y, u, v, label, tier = row
                name = doc['enums']['street_name'][label]
                grade = doc['enums']['street_tier'][tier]
                line = (x, y), (u, v)
            if name:
                groups[street_key(name), grade].append(line)
        if year == '1904':
            # The regional context ends at the district. Include the detailed
            # block survey as a separate grade rather than measuring only to
            # an extension of the same street hundreds of metres away.
            grid = read(DATA / 'street_grid/1904.json')
            for road in grid['carriageways']:
                name = grid['streets'][road['street']]['name_1904']
                groups[street_key(name), 'district_grid'].append(carriageway_axis(road))
        nets[year] = {k: MultiLineString(lines) for k, lines in groups.items()}
    for batch in scene['batches']:
        if not batch.get('map_street'):
            continue
        for x, y, u, v, route, name in batch['rows']:
            line = LineString([(x, y), (u, v)])
            samples = Point(x, y), line.interpolate(.5, normalized=True), Point(u, v)
            offsets = {year: {grade: [round(p.distance(road), 2) for p in samples]
                              for (key, grade), road in network.items() if key == street_key(name)}
                       for year, network in nets.items()}
            yield dict(route=route, name=name, endpoints_m=[[x, y], [u, v]],
                       start_middle_end_offsets_m=offsets)


def context_counts(doc):
    # Nearby streets are alignment candidates. Never import their period
    # names, surfaces, fixtures or households on coordinate coincidence.
    return {'buildings': len(doc['buildings']), 'streets': len(doc['streets']),
            'sources': doc['sources'], 'eligible_by_proximity': False}


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--date', type=date.fromisoformat, required=True)
    cli.add_argument('--output', type=Path)
    cli.add_argument('--terrain', help='Epoch ID for a geographic check on the placement point')
    cli.add_argument('--streets', action='store_true',
                     help='Also compare 1893 downtown street segments against 1871 and 1904')
    args = cli.parse_args()
    bounds = None
    if args.terrain:
        bounds = read(DATA / 'terrain/epochs' / args.terrain / 'heightfield.json')['box_local_enu_m']
    rows = list(inventory(args.date, bounds))
    contexts = {year: read(DATA / 'context' / f'{year}.json') for year in ('1871', '1904')}
    summary = {'date': args.date.isoformat(), 'structures': len({r['id'] for r in rows}),
               'crs': read(DATA / 'datum.json')['crs'], 'bounds_local_m': bounds,
               'inside': sum(r['within_bounds'] is True for r in rows) if bounds else None,
               'unplaced': sum(r['local_en_m'] is None for r in rows),
               'fire_sources': read(DATA / 'fire/1871.json')['sources'],
               'fire_fates': Counter(r['fire_1871']['fate'] for r in rows if r['fire_1871']),
               'phases': len(rows), 'status': Counter(r['status'] for r in rows),
               'context': {year: context_counts(doc) for year, doc in contexts.items()}}
    if args.streets:
        streets = read(DATA / 'context/1893_downtown.json')
        summary['streets_1893'] = list(compare_streets(streets, contexts))
        summary['street_segments'] = len(summary['streets_1893'])
    if args.output:
        args.output.write_text(json.dumps({**summary, 'records': rows}, indent=2, ensure_ascii=False)+'\n')
    print(json.dumps({k: v for k,v in summary.items() if k not in ('context', 'streets_1893')}))


if __name__ == '__main__':
    main()
