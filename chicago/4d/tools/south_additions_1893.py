"""Indiana Avenue at Fourteenth. See downtown/INDIANA.md for crop controls."""
import csv
from math import hypot

from shapely.geometry import Polygon

from south_fronts_1893 import ATLAS, SURVEY

GUIDE = 'rand_mcnally_1893_downtown_views'
PHONE = 'chicago_telephone_1892_downtown'
HISTORY = 'moses_kirkland_history_of_chicago_v2'


def south_additions(batches, land_box, water, road_bands, southern):
    (axis,) = [r for b in batches for r in b['rows'] if r[4] == 'south_indiana']
    e, n, a, b = axis[:4]
    length = hypot(a-e, b-n)
    dx, dy = (a-e)/length, (b-n)/length
    occupied = {r['id']: Polygon(r['pts']) for r in southern}
    records = []
    with (SURVEY/'indiana_lots.csv').open(encoding='utf-8', newline='') as f:
        readings = list(csv.DictReader(f))

    def point(offset, along):
        return [round(e-dy*offset+dx*along, 3), round(n+dx*offset+dy*along, 3)]

    for row in readings:
        key, kind = row['key'], row['kind']
        section, x0, x1, y0, y1, stories = (int(row[k]) for k in
                                            ('section','x0','x1','y0','y1','stories'))
        # Rectify the sloping west building line by block face. Keep 1.6 m
        # between walks and walls for projections, including the 1.44 m stoop.
        if section == 13:
            origin = 520
            right = 438 if y0 < 780 else 444 if y0 < 2150 else 450
            west, east = [-10.6-(right-x)*.147 for x in (x0, x1)]
        elif section == 14:
            origin = 180
            west, east = [10.6+(x-120)*.147 for x in (x0, x1)]
        else:
            raise ValueError(row)
        south, north = (y1-origin)*.16-.07, (y0-origin)*.16+.07
        pts = [point(west+.07, south), point(east-.07, south),
               point(east-.07, north), point(west+.07, north)]
        poly = Polygon(pts)
        if (east <= west or south <= north or not land_box.covers(poly)
                or water.intersects(poly) or road_bands.distance(poly) < 3):
            raise ValueError(f'Indiana lot {key} leaves the dry street block')
        for other, wall in occupied.items():
            if poly.intersects(wall):
                raise ValueError(f'Indiana lot {key} overlaps {other}')
        occupied[key] = poly

        ids = [ATLAS]
        if key == 'pumps':
            ids.append(GUIDE)
            detail = 'The 1893 guide gives two floors, cut stone and red brick. The atlas labels the parcel only.'
        elif kind == 'hospital':
            ids.extend([GUIDE, PHONE, HISTORY])
            detail = ('The guide lists St Luke’s at 1420–34. The 1885 hospital replaced an earlier '
                      'building here. The two heights follow the later complex on the atlas.')
        elif key == 'paper':
            ids.append(PHONE)
            detail = 'The 1892 telephone directory gives 1450 and 1452–56 for the same paper merchant.'
        elif key in ('ice', '1522'):
            ids.append(PHONE)
            detail = 'The directory locates an ice dealer at 1522. The ice house stood at the rear.'
        elif section == 14 and kind != 'house':
            detail = 'The atlas shows this railway building before the new Central Station opened.'
        else:
            detail = 'Atlas lot and storey marks guide the model.'
        height = dict(pumps=11.4, shops=6.7, ice=9.3, office=4.4).get(key, .75+stories*3.55)
        records.append(dict(id=f'south_1893_indiana_{key}', label=row['label'], confidence='reconstructed',
                            e=round(poly.centroid.x, 3), n=round(poly.centroid.y, 3), pts=pts,
                            faces=['SENW'.index(row['face'])], kind=kind, stories=stories,
                            height_m=round(height, 2), style=row['style'], source_ids=ids,
                            note=f'Atlas section {section}. {detail} July survival and the exterior are estimates.'))
    return records
