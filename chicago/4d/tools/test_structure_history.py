"""Cross-year review and 1933 materialization checks. Run from tools or repo root."""
from datetime import date
from itertools import combinations

from shapely import STRtree
from shapely.affinity import rotate
from shapely.geometry import Point, Polygon, box

from fair_survivals_1933 import earlier_buildings, reserve_geometry
from structure_history import DATA, compatible_lifetime, evidence_for, read, register, supports_reuse


def test_history():
    day = date(1933, 7, 1)
    reviewed = evidence_for(day)
    rows = {r['id']: r for r in register(day)}
    assert set(rows) == {p.stem for p in (DATA/'structures').glob('*.json')}
    assert set(reviewed) <= rows.keys()
    # Surviving the fire says nothing about survival after another 62 years.
    assert rows['ogden_house_1871']['fire_1871']['fate'] == 'survives'
    assert reviewed['ogden_house_1871']['status'] == 'gone'
    assert rows['st_michaels_church_1871']['fire_1871']['fate'] == 'walls_stand'
    assert rows['chicago_pumping_station_1871']['fire_1871']['fate'] == 'roof_burns'
    direct = 'goodman_house_1612_prairie'
    assert rows[direct]['review']['status'] == 'direct'
    assert rows[direct]['identity']['construction_years'] == [1869, 1869]
    assert sum(bool(rows[key]['identity']) for key in reviewed) >= 35
    assert not compatible_lifetime({'loss_years': [1933, 1934]}, day)
    assert not compatible_lifetime({'construction_years': [1932, 1933]}, day)
    assert not compatible_lifetime({'lost_on': '1933-07-01'}, day)
    assert compatible_lifetime({'lost_on': '1933-07-02', 'loss_years': [1933, 1933]}, day)
    assert '1904' in rows[direct]['source_scenes']
    assert rows[direct]['review'].get('ended') is None
    assert reviewed['roloson_house_2109_prairie']['status'] == 'gone'
    assert not supports_reuse(reviewed['kellogg_house_1923_prairie'], day)
    assert not supports_reuse({'status':'direct','ended':1933}, day)
    assert not supports_reuse({'status':'direct','last_seen':1933}, day)
    assert not supports_reuse({'status':'direct'}, day)
    assert not supports_reuse({'status':'partial','ended':1974}, day)
    assert not supports_reuse({'status':'altered','last_seen':1950}, day)
    assert not supports_reuse({'status':'direct','built':1934,'ended':1974}, day)
    assert direct not in evidence_for(date(1933, 7, 2))
    assert any(r['review'] is None and r['phases'] for r in rows.values())
    print(len(rows), 'structures,',sum(len(r['phases']) for r in rows.values()), 'phases,',
          len(reviewed), 'individual date checks')


def test_context():
    context = read(DATA/'context/1933.json')
    rows = earlier_buildings()
    assert context['reused_structures'] == rows
    assert [r['id'] for r in rows] == context['reused_structure_ids']
    ids = set(context['reused_structure_ids'])
    assert len(ids) == len(rows) >= 56
    assert {"house_2120_prairie", "house_2120_prairie_coach_house", "law_house_1620_prairie_coach_house"} <= ids
    assert ids.isdisjoint({"house_213_e18th", "house_1809_indiana", "house_1921_indiana_coach_house",
                           "law_house_1620_prairie", "house_2016_calumet", "house_1727_indiana"})
    assert ids.isdisjoint(read(DATA/'scenes/1933.json')['structure_ids'])
    assert ids.isdisjoint({'pullman_house_1729_prairie','wheeler_house_1812_prairie',
                           'roloson_house_2109_prairie','kellogg_house_1923_prairie'})
    plans = {row['id']: reserve_geometry(row) for row in rows}
    # Points in actual rear wings beyond the nominal facade polygons.
    assert plans['marshall_field_jr_house_1919_prairie'].contains(Point(1455, -3411))
    assert plans['wheeler_kohn_house_2018_calumet'].contains(Point(1496, -3543))
    masses = STRtree([
        rotate(box(m['e']-m['w']/2, m['n']-m['d']/2,
                   m['e']+m['w']/2, m['n']+m['d']/2), -m['bearing_deg'])
        for m in context['background_massing']['masses']
    ])
    for key, plan in plans.items():
        assert not len(masses.query(plan, predicate='intersects')), key
    for a,b in combinations(rows,2):
        assert Polygon(a['pts']).disjoint(Polygon(b['pts'])), (a['id'], b['id'])
        assert plans[a['id']].disjoint(plans[b['id']]), (a['id'], b['id'])
    for row in rows:
        assert set(row['source_ids']) <= set(context['source_ids'])
        assert all((DATA/'sources'/(key+'.json')).is_file() for key in row['source_ids'])
        assert (DATA.parent/'assets'/row['asset']).is_file()
    print(len(rows),'non-overlapping houses with sources and assets')


if __name__ == '__main__':
    test_history()
    test_context()
