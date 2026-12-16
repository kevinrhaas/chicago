"""Indiana Avenue from Fourteenth to Twenty-second. See downtown/INDIANA.md for crop controls."""
import csv
from math import hypot

from shapely.geometry import Polygon

from south_fronts_1893 import ATLAS, SURVEY
from sixteenth_1893 import DIRECTORY

GUIDE = 'rand_mcnally_1893_downtown_views'
PHONE = 'chicago_telephone_1892_downtown'
HISTORY = 'moses_kirkland_history_of_chicago_v2'


def indiana_returns(batches):
    """Continue the Prairie cross streets west from Indiana to the alley."""
    original, = [b for b in batches if b['id'] == 'prairie_crossings']
    rows = []
    for e, n, u, v, key, name in original['rows']:
        if e > 1300:  # Ignore the portion east of Prairie.
            continue
        # A 33 ft half-reservation and roughly 162 ft lots reach the alley.
        # Keep the four traced crossing bearings. End just beyond each lane.
        scale = 66/hypot(u-e, v-n)
        rows.append([round(e-(u-e)*scale, 2), round(n-(v-n)*scale, 2), e, n, key, name])
    if len(rows) != 4:
        raise ValueError('Expect four cross streets on Indiana Avenue south of Sixteenth')
    return dict(original, id='indiana_returns', rows=rows,
                width_note='The west approaches on atlas section 15 use the adjacent Prairie carriageway width.')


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
    records.extend(_west_fronts(batches, land_box, water, road_bands, occupied))
    return records


# Greeley–Carlson I, section 15. Units are pixels in the half-size crop.
# Each Indiana block is fitted separately to the registered Prairie grid.
# The third block (20th to 21st) is deliberately unpopulated.
_WEST_BLOCKS = (
    # segment, north edge, south edge, east lot line, north offset in metres
    (0, 687, 2265, 401, 9.5),
    (1, 2402, 4005, 401, 11.5),
    (3, 4986, 5829, 424, 11.5),
)


def _west_fronts(batches, land_box, water, roads, occupied):
    axes = sorted((r for b in batches for r in b['rows'] if r[4] == 'prairie_indiana'),
                  key=lambda r: -r[1])
    if len(axes) != 4 or any(a[2:4] != b[:2] for a, b in zip(axes, axes[1:])):
        raise ValueError('Check Indiana Avenue registration south of Sixteenth')

    with (SURVEY/'indiana_west.csv').open(encoding='utf-8', newline='') as f:
        readings = list(csv.DictReader(f))

    for row in readings:
        key = row['key']
        x0, x1, y0, y1, stories = (int(row[k]) for k in ('x0','x1','y0','y1','stories'))
        block, = [r for r in _WEST_BLOCKS if r[1] <= y0 < y1 <= r[2]]
        index, top, bottom, right, start = block
        e, n, u, v = axes[index][:4]
        length = hypot(u-e, v-n)
        dx, dy = (u-e)/length, (v-n)/length
        # Reserve the cross streets on both sides of the avenue. The east
        # faces of these houses stand behind the west walk on Indiana.
        def point(x, y):
            across = 10.6 + (right-x)*.147
            along = start + (length-start-11.5)*(y-top)/(bottom-top)
            return [round(e+dy*across+dx*along, 3), round(n-dx*across+dy*along, 3)]

        # Inset the walls by half a reading pixel for the shared edges.
        west, east = x0+.5, x1-.5
        north, south = y0+.5, y1-.5
        pts = [point(west, south), point(east, south), point(east, north), point(west, north)]
        poly = Polygon(pts)
        if (east <= west or not land_box.covers(poly) or water.intersects(poly)
                or roads.distance(poly) < 3):
            raise ValueError(f'Indiana west lot {key} leaves the dry street block')
        # The new lots lie entirely south of the Sixteenth Street crossing.
        if poly.bounds[3] >= axes[0][1] or poly.bounds[2] >= e:
            raise ValueError(f'Indiana west lot {key} crosses the avenue or Sixteenth')
        for other, wall in occupied.items():
            if poly.intersects(wall):
                raise ValueError(f'Indiana west lot {key} overlaps {other}')
        occupied['west_'+key] = poly
        face = 'SENW'.index(row['face'])
        ids = [ATLAS]
        note = 'Atlas section 15. '
        if row['blue_book_line']:
            ids.append(DIRECTORY)
            note += 'The 1893 Blue Book also lists this address. '
        if row['kind'] == 'outbuilding':
            note += 'The carriage doors are inferred. '
        elif key != 'carleton':
            note += 'House divisions and numbering are approximate. '
        note += 'Survival into July and elevations are estimated.'
        yield dict(id=f'south_1893_indiana_west_{key}', label=row['label'] or f'{key} Indiana Avenue',
                   confidence='reconstructed', e=round(poly.centroid.x, 3), n=round(poly.centroid.y, 3),
                   pts=pts, faces=[face], kind=row['kind'], stories=stories,
                   height_m=round(.75+stories*3.55, 2), style=row['style'], source_ids=ids, note=note)
