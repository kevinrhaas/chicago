#!/usr/bin/env python3
"""Check the July 1893 Congress–Sixteenth street bands and both neighboring grids."""
from collections import defaultdict
from itertools import pairwise
import json
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import unary_union

from south_streets_1893 import SOUTH_SOURCES, south_nodes, south_streets
from structure_timeline import compare_streets

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return json.loads((ROOT / path).read_text(encoding='utf-8'))


def check(scene):
    streets = read('docs/RESEARCH/worlds-fairs/1893/downtown/street_centerlines.geojson')
    batches = scene['batches']
    grid = south_nodes(batches)
    added = south_streets(streets, batches)
    assert [b for b in batches if b['id'].startswith('south_')] == added
    assert set(SOUTH_SOURCES) <= set(scene['source_ids'])
    assert list(grid) == ['Congress', 'Harrison', 'Hubbard', 'Peck', 'Eldridge',
                          'Harmon', 'Twelfth', 'Thirteenth', 'Fourteenth', 'Sixteenth']
    assert scene['date'] == '1893-07-01'
    lines, strips = defaultdict(list), []
    for batch in added:
        assert batch['map_street'] and batch['width_confidence'] == 'reconstructed'
        for e, n, x, y, key, name in batch['rows']:
            line = LineString([(e, n), (x, y)])
            assert line.length > 0
            lines[key].append(line)
            strips.append(line.buffer(batch['width_m']/2, cap_style=2))
    assert len(strips) == 41 and len(lines) == 13
    assert 'south_fifteenth' not in lines and 'south_polk' not in lines
    assert 'south_michigan' not in lines  # only the pre-existing avenue
    for name in ('State', 'Wabash'):
        assert [list(line.coords) for line in lines['south_'+name.lower()]] == [
            [a[name], b[name]] for a, b in pairwise(grid.values())]
    (michigan,) = [LineString([row[:2], row[2:4]]) for b in batches
                   for row in b['rows'] if row[4] == 'prairie_michigan']
    for key, row in grid.items():
        if key == 'Congress':
            continue
        cross = lines['south_'+key.lower()]
        assert list(cross[0].coords) == [row['State'], row['Wabash']]
        assert list(cross[1].coords) == [row['Wabash'], row['Michigan']]
        assert michigan.distance(Point(row['Michigan'])) < .005
    assert lines['south_lake_park'][0].coords[-1] == (1255, -2048)
    assert michigan.distance(Point(lines['south_lake_park'][0].coords[0])) < .005
    assert lines['south_twelfth'][-1].coords[-1] == (1215, -2146)
    assert lines['south_indiana'][0].coords[0] == lines['south_fourteenth'][-1].coords[-1]
    assert any(tuple(row[:2]) == lines['south_indiana'][0].coords[-1]
               for b in batches for row in b['rows'] if row[4] == 'prairie_indiana')
    surface = unary_union(strips)
    assert surface.is_valid
    assert surface.union(michigan.buffer(6, cap_style=2)).geom_type == 'Polygon'
    mask = read('data/terrain/epochs/e1893_downtown/water_mask.geojson')
    water = unary_union([shape(f['geometry']) for f in mask['features']])
    assert surface.distance(water) > 68
    parcels = read('data/street_grid/1904.json')['parcels']
    clearance = min(surface.distance(Polygon(p['polygon_local_m'])) for p in parcels)
    assert clearance > 8
    terminal = scene['congress_terminal']
    e, n = terminal['e'], terminal['n']
    assert surface.distance(box(e-17, n-terminal['length_m'], e+21, n+1)) > 5

    surveys = {year: read(f'data/context/{year}.json') for year in ('1871', '1904')}
    checked = 0
    for test in compare_streets({'batches': added}, surveys):
        route = test['route']
        offsets = test['start_middle_end_offsets_m']
        if route == 'south_lake_park':
            # Park Row is now Lake Park Place, compare to the station view.
            continue
        bound = 10
        if route == 'south_harrison':
            bound = 18  # follow the 1892 map below Congress
        if route == 'south_twelfth' and test['endpoints_m'][1][0] == 1215:
            # The new eastern approach extends past the older grid.
            assert max(offsets['1904']['measured']) < 11
        else:
            assert max(offsets['1871']['core_platted']) < bound, test
        if route in ('south_state', 'south_indiana', 'south_sixteenth'):
            assert max(offsets['1904']['measured']) < 12, test
        checked += 1
    assert checked == 40
    length = sum(line.length for segments in lines.values() for line in segments)
    print(f'{len(strips)} strips, {length:.2f} m south of Congress. Minimum margins '
          f'{surface.distance(water):.2f} m to water and {clearance:.2f} m to Prairie parcels.')


if __name__ == '__main__':
    check(read('data/context/1893_downtown.json'))
