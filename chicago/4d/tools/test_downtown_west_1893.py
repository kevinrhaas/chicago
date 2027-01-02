#!/usr/bin/env python3
"""T-4936. Checks the 1893 blocks west of Dearborn against the lots and sizes that were not used to fit them."""
import json
from math import dist
from pathlib import Path
import subprocess
import sys

from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
from city_places_1893 import at, records  # noqa: E402

FT = .3048
DOWNTOWN = ROOT / 'docs/RESEARCH/worlds-fairs/1893/downtown'


def main():
    subprocess.run([sys.executable, DOWNTOWN / 'registration/west/derive_west.py', '--check'], check=True, stdout=subprocess.DEVNULL)
    doc = json.loads((ROOT / 'data/context/1893_downtown.json').read_text())
    west, places = doc['west_fronts'], {p['id']: p for p in doc['city_places']}
    assert set(places) == set(records('1893_downtown')), 'every downtown place record stands in the scene'
    fit = json.loads((DOWNTOWN / 'street_centerlines_west.geojson').read_text())['fit']
    assert fit['rms_m'] < 5 and fit['left_out'] == ['South Water']

    lots = {w['id']: w['lot'] for w in doc['west_walks']}
    for key, east_west, north_south in (('B2', 320, 380), ('C3', 320, 380), ('P7', 217, None)):
        sw, se, ne, nw = lots[key]
        assert abs((dist(sw, se)+dist(nw, ne))/2/FT-east_west) < 12, key
        assert north_south is None or abs((dist(sw, nw)+dist(se, ne))/2/FT-north_south) < 12, key

    # Lot corners. Each building's own origin against the lot line it was surveyed from.
    def origin(key):
        return places[key]['e'], places[key]['n']
    assert dist(origin('rookery_1893'), lots['B6n'][3]) < .01
    assert dist(origin('womans_temple_1893'), lots['C5'][2]) < .01
    hall = [at(places['city_hall_county_building_1893'], p) for p in ((0, 0), (97.9, 0), (97.9, 113.8), (0, 113.8))]
    assert all(dist(a, b) < 3 for a, b in zip(hall, lots['B2'])), 'City Hall fills its block'
    bank = next(r for r in doc['downtown_fronts'] if r['id'] == 'downtown_1893_first_national')
    montauk = places['montauk_block_1893']
    assert dist(at(montauk, (63.62, 0)), bank['pts'][1]) < .01
    assert abs(at(montauk, (34.45, 0))[0]-bank['pts'][0][0]) < .3, 'the 24 ft passage stays open'
    club, corner = places['whitechapel_club_1893'], lots['C3'][1]
    assert abs(dist(origin('whitechapel_club_1893'), corner)-(43.3**2+54.65**2)**.5) < .6
    alley = next(r for b in doc['batches'] if b['id'] == 'downtown_west_alleys' for r in b['rows'] if r[4] == 'west_alley_c3')
    assert alley[5] == 'Calhoun Place'
    assert abs(LineString([alley[:2], alley[2:4]]).distance(Point(origin('whitechapel_club_1893')))-2.75) < .1

    # Nothing stands in a street, in another building or on a measured lot.
    bands = unary_union([LineString([r[:2], r[2:4]]).buffer(b['width_m']/2, cap_style='flat')
                         for b in doc['batches'] for r in b['rows'] if b['id'] != 'downtown_west_alleys'])
    shapes = [Polygon(r['pts']) for r in [*west, *doc['downtown_fronts'], *doc['south_fronts']]]
    tree = STRtree(shapes)
    for i, r in enumerate(west):
        assert shapes[i].distance(bands) > 2.5, r['id']
        for j in tree.query(shapes[i]):
            assert i == j or shapes[i].intersection(shapes[j]).area < .7, (r['id'], j)
    for key, place in places.items():
        for part in place['parts']:
            ring = Polygon([at(place, p) for p in part['ring']])
            for j in tree.query(ring):
                assert ring.intersection(shapes[j]).area < 4, (key, j)
    station = Polygon([(688, -1624), (752, -1624), (752, -1874), (688, -1874)])
    assert not any(s.intersects(station) for s in shapes[:len(west)]), 'the ground at Polk Street stays clear'

    sizes = {r['id'].removeprefix('downtown_1893_west_'): r for r in west}
    for key, height, stories in (('home_insurance', 180, 12), ('tacoma', 165, 13), ('ashland', 200, 16), ('opera_house', 130, 10),
                                 ('field_wholesale', 130, 7), ('chamber_commerce', 190, 13)):
        assert sizes[key]['stories'] == stories and abs(sizes[key]['height_m']-height*FT) < .01, key
    named = [r for r in west if r['confidence'] == 'reconstructed']
    assert len(named) == 74 and len({r['id'] for r in west}) == len(west) == 609
    assert all('_fill_' in r['id'] and 'No picture or address' in r['note'] for r in west if r not in named)
    assert set(doc['west_signs']) <= {r['id'] for r in named}
    for r in [*west, *doc['city_places']]:
        for s in r['source_ids']:
            assert (ROOT / f'data/sources/{s}.json').exists(), s
    print(f'{len(named)} named buildings, {len(west)-len(named)} business blocks and {len(places)} measured places stand clear west of Dearborn.')


if __name__ == '__main__':
    main()
