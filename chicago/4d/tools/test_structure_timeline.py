"""Regressions for dated reuse, 1835–1904, without rebuilding source scenes."""
from datetime import date
from unittest.mock import patch

from prairie_houses_1893 import ADDRESS_ESTIMATES, bracketed_addresses
from structure_timeline import DATA, inventory, read, reviewed_houses, status


def main():
    date1893 = date(1893, 7, 1)
    bounds = read(DATA / 'terrain/epochs/e1893_downtown/heightfield.json')['box_local_enu_m']
    rows = list(inventory(date1893, bounds))
    by_id = {r['id']: r for r in rows}
    assert len(by_id) == len(list((DATA / 'structures').glob('*.json')))
    assert len({(r['id'], r['phase']) for r in rows}) == len(rows)
    hotel = {r['phase']: r for r in rows if r['id'] == 'sauganash_hotel'}
    assert hotel['log_1829']['local_en_m'] is None and not hotel['log_1829']['assets_by_scene']
    assert '1835' in hotel['frame_1831']['assets_by_scene']
    assert by_id['batehams_mill_1871']['status'] == 'fire loss'
    assert by_id['howes_stable_1871']['status'] == 'fire damage, check rebuild'
    tower = by_id['chicago_water_tower_1871']
    assert tower['fire_1871']['fate'] == 'survives' and not tower['within_bounds']
    assert tower['structure_built_claim']['value'] == 1869
    assert tower['phase_end'] is None and tower['status'] == 'after evidence'
    hotel1871 = by_id['michigan_avenue_hotel_1871']
    assert hotel1871['within_bounds'] and hotel1871['status'] == 'lost'
    assert by_id['wabash_avenue_methodist_church_1871']['status'] == 'lost'
    for day, expected in [(13, 'same building, check appearance'), (14, 'lost on this date'), (15, 'lost')]:
        assert status(hotel1871['documented_range'], date(1874, 7, day), hotel1871['identity']) == expected
    elevator = by_id['central_elevator_b_1871']
    assert elevator['fire_1871']['fate'] == 'survives'
    assert elevator['status'] == 'same building, check appearance'
    assert status(elevator['documented_range'], date(1893, 7, 2), elevator['identity']) == 'after evidence'
    assert by_id['fort_dearborn_massacre_monument_1893']['status'] == 'completion date uncertain'

    # 1871 models beyond the fire simulation have separate histories.
    for key in ('plymouth_congregational_church_1871', 'moseley_school_1871'):
        item = by_id[key]
        assert item['within_bounds'] and item['status'] == 'same building, check appearance'
        assert item['identity']['july_1893'] == ('context' if key.startswith('plymouth_') else 'hold')
        assert status(item['documented_range'], date(1893, 7, 2), item['identity']) == 'after evidence'
    baptist = by_id['first_baptist_church_1871']
    assert baptist['status'] == 'lost'
    assert status(baptist['documented_range'], date(1874, 7, 14), baptist['identity']) == 'lost on this date'
    haven = by_id['haven_school_1871']
    assert haven['status'] == 'lost'
    assert status(haven['documented_range'], date(1884, 7, 1), haven['identity']) == 'loss date uncertain'

    example = {'from': '1893-06-30', 'to': '1893-07-01', 'to_is': 'seen'}
    assert status(example, date1893) == 'in phase'
    assert status(example, date(1893, 7, 2)) == 'after evidence'
    example['to_is'] = 'ended'
    assert status(example, date(1893, 7, 2)) == 'phase ended'
    assert status(example, date1893, dict(loss_years=[1893, 1894])) == 'loss date uncertain'
    assert status(example, date(1895, 1, 1), dict(loss_years=[1893, 1894])) == 'lost'

    ledger = reviewed_houses()
    scene = read(DATA / 'scenes/1893_downtown.json')
    for sid in scene['structure_ids']:
        assert by_id[sid]['status'] == 'in phase' and by_id[sid]['within_bounds']
        assert by_id[sid]['assets_by_scene']['1893_downtown']
        assert ledger[sid]['july_1893'] == 'asset'
    holds = {v['address']: by_id[k]['status'] for k, v in ledger.items()
             if v['july_1893'] == 'hold'}
    assert holds[1919] == 'same building, check appearance'
    assert holds[2013] == holds[2126] == 'not built'
    addresses = bracketed_addresses()
    assert 2013 in addresses and 2013 not in ADDRESS_ESTIMATES
    assert set(ADDRESS_ESTIMATES) <= addresses
    assert not set(ADDRESS_ESTIMATES).intersection(v['address'] for v in ledger.values())
    one = next(iter(ledger.values()))
    for invalid in ([one, one], [dict(one, loss_years=[1850, 1855])]):
        with patch('structure_timeline.read', return_value={'houses': invalid}):
            try:
                reviewed_houses()
            except ValueError:
                continue
            raise AssertionError('Conflicting identity evidence passed')
    print(len(rows), 'phases checked against dated assets, fire effects and Prairie replacements')


if __name__ == '__main__':
    main()
