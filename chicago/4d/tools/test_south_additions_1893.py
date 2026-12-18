"""Indiana Avenue, Fourteenth to Twenty-second."""
from collections import Counter
from math import dist
from shapely.geometry import LineString, Polygon, box

from south_additions_1893 import ATLAS, DIRECTORY, GUIDE, HISTORY, PHONE
from structure_timeline import DATA, read


def check():
    scene = read(DATA/'context/1893_downtown.json')
    prefix = 'south_1893_indiana_'
    sites = {r['id'][len(prefix):]: r for r in scene['south_fronts'] if r['id'].startswith(prefix)}
    west = {k.removeprefix('west_'): r for k,r in sites.items() if k.startswith('west_')}
    sites = {k:r for k,r in sites.items() if not k.startswith('west_')}
    assert len(sites) == 56
    assert Counter(r['kind'] for r in sites.values()) == {
        'house': 30, 'industry': 7, 'outbuilding': 15, 'hospital': 3, 'office': 1}
    (row,) = [r for b in scene['batches'] for r in b['rows'] if r[4]=='south_indiana']
    line = LineString([row[:2],row[2:4]])
    rail = box(1195,-2907,1350,-2870)
    for key,r in sites.items():
        assert ATLAS in r['source_ids'] and r['confidence']=='reconstructed'
        assert 'structure_id' not in r  # The old hospital's survival ruling is still open.
        p = Polygon(r['pts'])
        assert line.distance(p) > 10.5, key
        assert rail.disjoint(p)
        assert p.centroid.y > row[1] if key == 'pumps' else p.centroid.y < row[1]
        if key.isdigit():
            assert (p.centroid.x < row[2]) == (int(key)%2==0)
            assert r['faces'] == ([1] if int(key)%2==0 else [3])
    assert sites['shops']['n'] > sites['oil']['n'] > sites['1475']['n']
    assert sites['shops']['e'] < sites['office']['e'] < sites['oil']['e']
    assert sites['pumps']['stories']==2 and GUIDE in sites['pumps']['source_ids']
    for key in ('paper','ice','1522'):
        assert PHONE in sites[key]['source_ids']
    assert sites['ice']['e'] < sites['1522']['e']
    assert sites['paper']['stories']==4
    for key,height in [('luke',5), ('ward',6), ('link',6)]:
        assert {ATLAS, GUIDE, PHONE, HISTORY} <= set(sites[key]['source_ids'])
        assert sites[key]['stories']==height
    assert sites['ward']['e'] < sites['link']['e'] < sites['luke']['e']
    for wing in ('luke','ward'):
        gap = Polygon(sites['link']['pts']).distance(Polygon(sites[wing]['pts']))
        assert .13 < gap < .15
    assert 48 < dist(*sites['luke']['pts'][1:3]) < 49
    assert len(west) == 100
    assert Counter(r['kind'] for r in west.values()) == {
        'house': 64, 'outbuilding': 34, 'flats': 1, 'store': 1}
    assert Counter(r['stories'] for r in west.values()) == {1:3, 2:52, 3:39, 4:5, 5:1}
    assert len([r for r in west.values() if DIRECTORY in r['source_ids']]) == 33
    assert DIRECTORY in west['carleton']['source_ids'] and west['carleton']['stories'] == 5
    assert west['carleton']['faces'] == [2] and west['18th_66']['faces'] == [0]
    assert west['18th_66']['n'] > -3208 > west['carleton']['n']
    assert west['18th_66']['e'] < west['18th_60']['e'] < west['1736']['e']
    marks = sorted(int(k) for k in west if k.isnumeric())
    assert len(marks) == 58 and all(n % 2 == 0 for n in marks)
    assert all(west[str(a)]['n'] > west[str(b)]['n'] for a,b in zip(marks,marks[1:]))
    axes = [r for b in scene['batches'] for r in b['rows'] if r[4]=='prairie_indiana']
    street = LineString([axes[0][:2], *(r[2:4] for r in axes)])
    for key,r in west.items():
        assert ATLAS in r['source_ids'] and r['confidence']=='reconstructed'
        p = Polygon(r['pts'])
        assert street.distance(p) > 10.3 and r['e'] < 1262, key
        assert p.disjoint(box(1200,-3608,1269,-3473))  # open lots in the earlier survey
        assert p.disjoint(box(1200,-3642,1269,-3609))  # disputed Sinai site
        if key.isdigit():
            assert r['faces'] == [1] and r['label'] == key+' Indiana Avenue'
        if r['kind'] == 'outbuilding':
            assert r['faces'] == [3] and r['e'] < 1225
    print('Indiana Avenue: 156 atlas envelopes including 33 new directory addresses OK')


if __name__ == '__main__':
    check()
