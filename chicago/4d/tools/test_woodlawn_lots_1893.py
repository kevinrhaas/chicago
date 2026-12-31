"""Check the house survey against the delivered footprints and paved approaches."""
from collections import Counter
from math import cos, radians, sin
from shapely import STRtree
from shapely.geometry import Point, Polygon

from fair_neighbors_1893 import ROOT, read, plan, rectangle
from woodlawn_addresses_1893 import address_checks
from woodlawn_yards_1893 import rear_lots, service_lanes
from woodlawn_lots_1893 import StreetSurvey, survey_rows


def test_lots():
    doc = read(ROOT / 'data/context/1893.json')
    streets = next(b for b in doc['batches'] if b['id'] == 'streets')
    grid = StreetSurvey(streets['rows'])
    district = doc['neighborhood']
    rows = district['rows']
    records = list(survey_rows())
    first = records[:353]
    assert Counter((s['route'].split('_')[-1], bool(s['locator'])) for s in first) == {
        ('north', True): 76, ('north', False): 66, ('south', True): 86, ('south', False): 125}
    extra = records[len(first):]
    assert Counter(site['route'] for site in extra) == {
        'cottage_grove': 12, 'ellis_north': 2, 'ellis_south': 61, 'woodlawn_south': 67}
    assert sum(bool(site['locator']) for site in extra) == 25
    # The lots measured by hand. T-4620's outlines read off the same sheets by tint
    # carry their sheet too, under use 'plan', and are checked with every wall below.
    measured = [r for r in rows if district['faces'][r[8]].get('sheet') and district['faces'][r[8]]['use'] != 'plan']
    assert len(measured) == len(records) + 6
    assert [r[9] for r in measured[:6]] == ['6403', None, None, None, '6411', '6417']
    for site, row in zip(records, measured[6:], strict=True):
        bearing, position = grid.site(site)
        assert row[:3] == [*position(float(site['offset_m'])), bearing]
        assert row[3] == site['kind']
        assert row[5:7] == [float(site['width_m']), float(site['depth_m'])]
        assert row[9:13] == [site['number'] if site['locator'] else None,
                           int(site['stories']), site['profile'], site['number']]
        assert district['faces'][row[8]]['sheet'] == int(site['sheet'])

    checks = address_checks()
    for i, row in enumerate(measured):
        route = 'oglesby_south' if i < 6 else records[i-6]['route']
        citation = checks.get((route,row[12]))
        assert row[13:] == ([list(citation)] if citation else [])
    assert sum(len(row)>13 for row in measured) == 53

    yards = district['yards']
    assert yards == list(rear_lots(grid))
    assert Counter(r[6] for r in yards) == {'frame': 47, 'shed': 42, 'brick': 4}
    walls = [rectangle(e,n,w,d,a) for e,n,a,_,_,w,d,*_ in rows]
    walls.extend(rectangle(e,n,w,d,a) for e,n,a,w,d,*_ in yards)
    walls.extend(plan(h) for h in district['hotel']['parts'])
    walls.extend(plan(district[k]) for k in ('epworth','thomas','ingram','worlds_inn'))
    lots = STRtree(walls)
    for i, wall in enumerate(walls[:len(rows)+len(yards)]):
        assert list(lots.query(wall, predicate='intersects')) == [i], wall

    # Test the final paving after union, clipping and centimetre rounding.
    # Follow the actual model's offset doorway back toward the street.
    surfaces = []
    for batch in doc['fair_walks']:
        coords = iter(map(int,batch['en_cm'].split()))
        vertices = [(x/100, y/100) for x,y in zip(coords,coords,strict=True)]
        points = (vertices[int(i)] for i in batch['triangles'].split())
        surfaces.extend(Polygon(tri) for tri in zip(points,points,points,strict=True))
    paved = STRtree(surfaces)
    for i, row in enumerate(measured):
        e,n,a,kind,v,w,d = row[:7]
        offset = float(records[i-6]['offset_m']) if i>=6 else (28.3,30.6,30.6,30.6,29,33.5)[i]
        shift = (-1 if v%2 else 1)*.29*(8.2-.586)*w/8.2 if kind=='flat' else 0
        if kind=='store' and v%2:
            shift = (-1 if v==1 else 1)*(3.744-.886)*w/7.5
        x,y = sin(radians(a)),cos(radians(a))
        distance = d/2+.15
        while distance < offset-streets['width_m']/2-.5:
            p = Point(e+x*distance-y*shift, n+y*distance+x*shift)
            assert paved.query(p, predicate='intersects').size, (row,p)
            assert not lots.query(p, predicate='intersects').size, (row,p)
            distance += .35
    # Follow each alley to both street edges and clear the backs of every lot.
    for (x,y),(u,v) in service_lanes(grid):
        for i in range(5,96):
            p = Point(x+(u-x)*i/100,y+(v-y)*i/100)
            assert not lots.query(p.buffer(1.5),predicate='intersects').size, p
            assert paved.query(p,predicate='intersects').size, p
    for wall in walls[len(rows):len(rows)+len(yards)]:
        assert not paved.query(wall.buffer(-.02),predicate='intersects').size, wall
    print(f'{len(rows)} street buildings, {len(measured)} paved approaches, 190 Blue Book and 53 Lakeside numbers, {len(yards)} rear buildings')


if __name__ == '__main__':
    test_lots()
