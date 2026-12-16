"""Indiana Avenue, Fourteenth to the Sixteenth Street rail reserve."""
from collections import Counter
from math import dist
from shapely.geometry import LineString, Polygon, box

from south_additions_1893 import ATLAS, GUIDE, HISTORY, PHONE
from structure_timeline import DATA, read


def check():
    scene = read(DATA/'context/1893_downtown.json')
    prefix = 'south_1893_indiana_'
    sites = {r['id'][len(prefix):]: r for r in scene['south_fronts'] if r['id'].startswith(prefix)}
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
    print('Indiana Avenue: 56 atlas envelopes, hospital, waterworks, railway and directory sites OK')


if __name__ == '__main__':
    check()
