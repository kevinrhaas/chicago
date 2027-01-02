#!/usr/bin/env python3
"""Check the July 1893 drive from Congress to Prairie against both adjacent epochs."""
from collections import defaultdict
import json

from shapely.affinity import rotate, translate
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.ops import unary_union

from structure_timeline import compare_streets
from prairie_streets_1893 import ROOT, PRAIRIE_SOURCES, prairie_streets, prairie_walks


def read(name):
    return json.loads((ROOT / 'data' / name).read_text())


def main():
    batches = prairie_streets()
    context = read('context/1893_downtown.json')
    assert [b for b in context['batches'] if b['id'].startswith('prairie_')] == batches
    assert set(PRAIRIE_SOURCES) <= set(context['source_ids'])
    earlier = defaultdict(list)
    contexts = {year: read(f'context/{year}.json') for year in ('1871', '1904')}
    segments = list(compare_streets(context, contexts))
    south = [b for b in context['batches'] if b['id'].startswith('south_')]
    assert sum(len(b['rows']) for b in south) == 41
    west, = [b for b in context['batches'] if b['id']=='indiana_returns']
    # T-4936: LaSalle, Clark and the cross streets west of Dearborn are checked in
    # test_downtown_west_1893.py and counted from their own batches here.
    added = [b for b in context['batches'] if b['id'].startswith('downtown_west_')]
    lasalle = len(list(compare_streets({'batches': added}, contexts)))
    # T-4958: Michigan Avenue from Sixteenth down to the Lexington Hotel, and the streets that cross it.
    avenue = list(compare_streets({'batches': [b for b in context['batches'] if b['id'] == 'lexington_michigan']}, contexts))
    across = list(compare_streets({'batches': [b for b in context['batches'] if b['id'] == 'lexington_crossings']}, contexts))
    assert len(avenue) == 5 and len(across) == 8
    assert max(x for r in avenue[:-1] for x in r['start_middle_end_offsets_m']['1871']['core_platted']) < 1
    assert max(x for r in across for x in r['start_middle_end_offsets_m']['1871']['core_platted']) < 6.1
    assert lasalle > 0 and len(segments) == 96 + 41 + 4 + lasalle + 13
    returns = list(compare_streets({'batches':[west]}, contexts))
    assert len(returns) == 4
    junctions = {tuple(row[2:4]) for batch in batches for row in batch['rows']
                 if row[4]=='prairie_indiana'}
    assert {tuple(r['endpoints_m'][1]) for r in returns} == junctions
    for r in returns:
        offsets = r['start_middle_end_offsets_m']
        assert max(offsets['1871']['core_platted']) < 6.1
        assert max(offsets['1904']['measured'][:2]) < 1.7
        assert offsets['1904']['district_grid'][2] < .02
    prairie = [s['start_middle_end_offsets_m'] for s in segments if s['name'] == 'Prairie Avenue']
    assert len(prairie) == 4
    for offsets in prairie:
        assert max(offsets['1871']['core_platted']) < 8
        assert max(offsets['1904']['district_grid']) < 1
    for row in contexts['1871']['streets']:
        if row['name'] and row['alignment'] in ('core_platted', 'mapped_arterial'):
            earlier[row['name']].append(LineString([row['a'], row['b']]))
    # 1871 divides the continuous bend at a different point.
    earlier['Calumet Avenue'].extend(earlier['Eighteenth Street'])

    adjacent, roads, strips = defaultdict(set), defaultdict(list), []
    for batch in batches:
        for e, n, x, y, key, name in batch['rows']:
            a, b = (e, n), (x, y)
            line = LineString([a, b])
            assert line.length > 0 and b not in adjacent[a], key
            adjacent[a].add(b)
            adjacent[b].add(a)
            roads[name].append(line)
            strips.append(line.buffer(batch['width_m']/2, cap_style=2))
            # Check all junctions against the older named streets. The older
            # grid forks on 22nd east of Prairie, so compare endpoints only.
            prior = earlier[name.removeprefix('East ')]
            for node in (a, b):
                assert min(Point(node).distance(edge) for edge in prior) < 8, (name, node)

    assert len(roads) == 9 and len(strips) == 32
    congress = next(tuple(r[2:4]) for b in context['batches'] for r in b['rows']
                    if r[4] == 'michigan_van_buren_congress_join')
    pending, seen = [congress], set()
    while pending:
        node = pending.pop()
        seen.add(node)
        pending.extend(adjacent[node] - seen)
    assert seen == set(adjacent)
    prairie = unary_union(roads['Prairie Avenue'])
    assert prairie.intersects(unary_union(roads['East Twenty-second Street']))
    for stop in [(1402.08, -3229), (1406.03, -3629)]:
        assert prairie.distance(Point(stop)) < .1

    surface = unary_union(strips)
    mask = read('terrain/epochs/e1893_downtown/water_mask.geojson')
    water = unary_union([shape(f['geometry']) for f in mask['features']])
    parcels = read('street_grid/1904.json')['parcels']
    clearance = min(surface.distance(Polygon(p['polygon_local_m'])) for p in parcels)
    assert clearance > 3 and surface.distance(water) > 4
    faces = prairie_walks()
    assert context['prairie_walks'] == faces and len(faces) == 31
    bands = [Polygon([a,b,f,e]) for face in faces for a,b,_,_,e,f in face['runs']]
    paving = unary_union(bands)
    assert paving.is_valid and abs(paving.area-sum(p.area for p in bands)) < .001
    assert paving.distance(surface) > .04 and paving.distance(water) > 4
    assert all(paving.distance(Polygon(p['polygon_local_m'])) > .27 for p in parcels)
    scene = read('scenes/1893_downtown.json')
    assert 'street_trees' in scene['layers']
    assert read('street_trees/1893_downtown.json')['scene'] == scene['id']
    for key in scene['structure_ids']:
        sidecar = read(f'sidecars/1893_downtown/{key}.json')
        place = sidecar['placement']
        plan = Polygon(sidecar['footprint']['polygon'])
        footprint = translate(rotate(plan, -place['rotation_deg'], origin=(0,0)),
                              place['local_e'], place['local_n'])
        assert paving.distance(footprint) > .25, key

    print(f'{sum(s.length for rows in roads.values() for s in rows):.2f} m joined at Congress, '
          f'{surface.distance(water):.2f} m clear of water and {clearance:.2f} m '
          f'clear of {len(parcels)} registered parcels.')


if __name__ == '__main__':
    main()
