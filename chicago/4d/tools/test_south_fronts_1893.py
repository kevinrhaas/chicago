#!/usr/bin/env python3
"""Check address order, historical exclusions and street views south of Congress."""
from collections import defaultdict
from math import dist, hypot, radians, sin, cos
from unittest.mock import patch

from shapely.geometry import Polygon, LineString, box
from shapely.ops import unary_union

from south_fronts_1893 import ATLAS, CHURCH, DIMENSIONS, church_plan, read_table
from south_streets_1893 import south_nodes
from structure_timeline import DATA, read


def check():
    scene = read(DATA/'context/1893_downtown.json')
    nodes = south_nodes(scene['batches'])
    rows = scene['south_fronts']
    sites = {r['id'].removeprefix('south_1893_'): r for r in rows}
    assert len(sites) == len(rows) == 547
    assert all(r['confidence'] == 'reconstructed' and ATLAS in r['source_ids'] for r in rows)
    outlines = {key: Polygon(r['pts']) for key, r in sites.items()}
    land = unary_union(list(outlines.values()))
    assert abs(land.area-sum(shape.area for shape in outlines.values())) < .01
    assert land.disjoint(unary_union([Polygon(r['pts']) for r in scene['downtown_fronts']]))
    assert land.disjoint(box(1150, -2055, 1218, -1250))  # Lake Park
    assert land.disjoint(LineString([(810,-2895), (1200,-2889)]).buffer(10))  # railway
    assert land.disjoint(box(1060, -2949, 1130, -2900))  # First Regiment Armory
    assert land.disjoint(box(1150, -2696, 1190, -2684))  # unresolved synagogue

    addresses = read_table('addresses')
    assert len({r['id'] for r in addresses}) == len(addresses) == 182
    groups = defaultdict(list)
    for address in addresses:
        key = address['id']
        r = sites[key]
        assert r['label'] == address['label'] and r['kind'] == address['kind']
        assert {address['source_id'], *address['additional_sources'].split()} <= set(r['source_ids'])
        assert not address['stories'] or int(address['stories']) == r['stories']
        avenue, side = address['street'], address['side']
        a, b = nodes[address['from_street']][avenue], nodes[address['to_street']][avenue]
        assert b[1] < r['n'] < a[1]
        assert (r['e'] < a[0]) == (side == 'W')
        assert r['faces'][0] == (1 if side == 'W' else 3)
        groups[avenue, side, a].append((float(address['position']), -r['n']))
        if key in DIMENSIONS or key == 'st_marys':
            expected = (25.60, 36.58) if key == 'st_marys' else [ft*.3048 for ft in DIMENSIONS[key]]
            p = r['pts']
            assert dist(expected, [dist(p[1], p[2]), dist(p[0], p[1])]) < .003
    for group in groups.values():
        positions = [t for _, t in sorted(group)]
        assert positions == sorted(positions)
    assert [r['structure_id'] for r in rows if 'structure_id' in r] == [CHURCH]
    with patch('south_fronts_1893.reviewed_structures', return_value={CHURCH: {'july_1893': 'hold'}}):
        try:
            church_plan()
        except ValueError:
            pass
        else:
            raise AssertionError('An unreviewed 1871 exterior was reused')

    anchors = {a['id']: a for a in read(DATA/'scenes/1893_downtown.json')['anchors']}
    for key, target in [('central_station_approach',scene['south_station']), ('wabash_eldridge',sites['st_marys'])]:
        a = anchors[key]
        xy = a['local_e'], a['local_n']
        vec = target['e']-xy[0], target['n']-xy[1]
        yaw = radians(a['yaw_deg'])
        assert (sin(yaw)*vec[0]+cos(yaw)*vec[1])/hypot(*vec) > .96
        ray = LineString([xy, (target['e'], target['n'])])
        assert all(ray.disjoint(shape) for name, shape in outlines.items() if sites[name] is not target)
    print(f"{len(rows)} south fronts including {len(addresses)} addresses, both arrival views clear")


if __name__ == '__main__':
    check()
