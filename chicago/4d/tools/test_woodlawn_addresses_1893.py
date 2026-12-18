"""Check every previous atlas-only frontage, including shared envelopes."""
from collections import Counter
import csv
import json

from woodlawn_addresses_1893 import CHECKS, SOURCE, address_checks
from woodlawn_lots_1893 import survey_rows, ROOT


def test_address_checks():
    source = json.loads((ROOT / 'data/sources' / f'{SOURCE}.json').read_text(encoding='utf-8'))
    assert source['id'] == SOURCE and source['verified'] and source['date'] == '1892'
    expected = {(row['route'], row['number']): row['sheet']
                for row in survey_rows() if not row['locator']}
    expected.update({('oglesby_south', number): '44' for number in ('6405', '6407', '6409')})
    checks = address_checks()
    assert len(checks) == 311 and checks.keys() == expected.keys()
    assert Counter(route for (route, _), value in checks.items() if value) == {
        'monroe_north': 7, 'kimbark_north': 5, 'madison_north': 6, 'washington_north': 1,
        'oglesby_south': 8, 'sheridan_south': 13, 'madison_south': 2,
        'cottage_grove': 2, 'ellis_north': 2, 'ellis_south': 2, 'woodlawn_south': 5}
    used = set()
    with CHECKS.open(encoding='utf-8', newline='') as f:
        for row in csv.DictReader(f):
            key = row['route'], row['number']
            assert expected[key] == row['sheet']
            leaf, x, y = row['lakeside_leaf'], row['x_pt'], row['y_pt']
            if not leaf:
                assert not x and not y and checks[key] is None
                continue
            assert 48 <= int(leaf) <= 844 and float(x) > 0 and float(y) > 0
            assert (leaf, x, y) not in used
            used.add((leaf, x, y))
            assert checks[key] == (SOURCE, f'1892 Lakeside directory, PDF leaf {leaf}')
    assert len(used) == 53
    assert checks['woodlawn_south', '6410'] == (SOURCE, '1892 Lakeside directory, PDF leaf 659')
    # Conflicting 1893 Blue Book entries. Only Monroe has independent support.
    assert checks['washington_north', '5732'] is None
    assert checks['monroe_north', '5756'] == (SOURCE, '1892 Lakeside directory, PDF leaf 338')
    for number in ('6405', '6409'):
        assert checks['oglesby_south', number] is None
    assert checks['oglesby_south', '6407'] == (SOURCE, '1892 Lakeside directory, PDF leaf 521')
    assert [v for (_, number), v in checks.items() if '-' in number] == [None]*9


if __name__ == '__main__':
    test_address_checks()
