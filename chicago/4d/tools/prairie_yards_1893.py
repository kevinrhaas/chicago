# SPDX-License-Identifier: GPL-3.0-or-later
"""T-4342. Register Greeley-Carlson 2S readings on the shared alley grid."""
from math import atan2, degrees, dist

from shapely.affinity import rotate, translate
from shapely.geometry import LineString, Polygon

from structure_timeline import DATA, read


def fittings():
    """Only the horse-drawn dimensions of the Prairie programme's K12 kit."""
    parts = read(DATA / 'components/prairie_1904/k12_coach_house.json')['parts']
    return {key: {k: v for k, v in parts[key].items() if k not in ('confidence', 'note')}
            for key in ('storeys', 'opening', 'carriage', 'hoist', 'roof', 'sash', 'workyard')}


def service_range(block, side, edge, reading, limits):
    """Wall centre and corners in e/n. K12 local +Z points out into the alley."""
    (x, y), (e, n) = edge
    length = dist(*edge)
    direction = -1 if side == 'west' else 1
    u, v = direction * (e-x)/length, direction * (n-y)/length
    start, end, depth, *fabric = reading
    a, b = limits
    if not a <= start < end <= b:
        raise ValueError(f'Out of range 2S reading in {block} {side}')
    t = ((start+end)/2-a)/(b-a)
    # Leave the registered public line clear of sills, and allow 15 cm
    # each side for adjoining gable ends and rounding of the atlas trace.
    east, north = round(x+t*(e-x)-v*.25, 3), round(y+t*(n-y)+u*.25, 3)
    w = round((end-start)*length/(b-a)-.3, 3)
    d = round(depth*length/(b-a), 3)

    if min(w, d) < 4 or abs(length/(b-a)-.3) > .015:
        raise ValueError(f'Check atlas registration for {block} {side}')

    def point(along, back):
        return [round(east + u*along - v*back, 3), round(north + v*along + u*back, 3)]

    pts = [point(-w/2, 0), point(w/2, 0), point(w/2, d), point(-w/2, d)]
    return dict(id=f'coach_1893_{block}_{side}_{start}', kind='coach', e=east, n=north,
                width=w, depth=d, rotation_deg=round(degrees(atan2(v, u)), 5), pts=pts,
                material=fabric[0] if fabric else 'brick')


def ames_stable():
    """The private stable north of the turn has its own pre-fair evidence."""
    source = read(DATA / 'sidecars/1904/coleman_ames_house_1811_prairie_coach_house.json')
    loc = source['placement']
    # Convert the earlier project's +u toward Prairie, +v south convention
    # to the K12 rear wall socket. The July scene takes the rectangle only.
    polygon = Polygon(source['footprint']['polygon'])
    ring = rotate(polygon, -loc['rotation_deg'], origin=(0, 0))
    a, b, c, d, _ = translate(ring, loc['local_e'], loc['local_n']).exterior.coords
    front = LineString([d, a])
    if not 8.5 <= front.length <= 11 or not 8 <= dist(a, b) <= 9.5:
        raise ValueError('Recheck 1811 Prairie against plate 16 and sheet 28')
    return dict(id='coach_1893_prairie_1811', kind='coach', material='brick',
                label='Stable · 1811 Prairie Avenue', confidence='reconstructed',
                source_ids=['greeley_carlson_1891_92_volume_1', 'carlson_greeley_1891_prairie_environs',
                            'chicago_tribune_1904_04_16_1811_prairie_to_rent', 'sanborn_1911_chicago_v3_sheet_28'],
                note='A two-storey stable behind 1811 appears on the pre-fair atlas and in a 1904 rental '
                     'advertisement. July survival is inferred. The service range uses the later registered '
                     'rectangle. Its roof, yard and openings are reconstructed.',
                block='prairie_calumet_18_20', plan_from=source['id'],
                e=round(front.centroid.x, 3), n=round(front.centroid.y, 3),
                pts=[[round(x, 3), round(y, 3)] for x, y in (d, a, b, c)],
                rotation_deg=round(270-loc['rotation_deg'], 5),
                width=round(front.length, 3), depth=round(dist(a, b), 3))


def prairie_yards(land_box, water, road_bands, houses):
    trace = read(DATA / 'traces/fairgrounds/1893/prairie-yards.json')
    grid = read(DATA / 'street_grid/1904.json')
    alleys = {row['id']: row for row in grid['alleys']}
    kit = fittings()
    plans = {h['id']: Polygon(h['pts']) for h in houses}
    yards = []
    for block, rows in trace['blocks'].items():
        line = alleys['alley_'+block]
        if line['printed_width_ft'] != rows['feet']:
            raise ValueError(f'Alley width disagreement on {block}')
        poly = line['polygon_local_m']
        # Only the straight reach on the 1891 plate is common to the
        # later survey at Calumet's bend. Leave the head of that alley out.
        if block == 'prairie_calumet_18_20':
            nw, sw, se, ne = (poly[i] for i in (10, 14, 15, 19))
        else:
            nw, sw, se, ne = poly
        metres = rows['feet']*.3048
        if max(abs(dist(a, b)-metres) for a, b in [(nw, ne), (sw, se)]) > 1.2:
            raise ValueError(f'Alley endpoints disagree with width on {block}')
        pts = [nw, sw, se, ne]
        a, b, first, last = block.split('_')
        suffix = {'21': 'st', '22': 'nd'}
        location = f'{a.title()} to {b.title()}, {first}{suffix.get(first, "th")}–{last}{suffix.get(last, "th")}'
        common = dict(block=block, source_ids=[trace['source_id'], *line['sources']],
                      confidence='reconstructed')
        e, n = Polygon(pts).centroid.coords[0]
        yards.append(dict(common, id='lane_1893_'+block, kind='lane', pts=pts,
                          e=round(e, 3), n=round(n, 3), kit=kit,
                          label=f'Service alley · {location}',
                          note=f'{rows["feet"]}-foot alley on Greeley-Carlson plate 16. '
                               'Registered to the later Sanborn lines. Surface inferred.'))
        for side, edge in (('west', (nw, sw)), ('east', (ne, se))):
            for reading in rows[side]:
                row = service_range(block, side, edge, reading, rows['extent'])
                yards.append(dict(common, **row, label=f'Coach house · {location}',
                                  note=f'{side.title()} side of the alley. Greeley-Carlson plate 16 '
                                       f'shows a two-storey {row["material"]} outbuilding. '
                                       'July 1893 survival, roof, doors and yard treatment inferred.'))
    yards.append(ames_stable())
    for yard in yards:
        p = Polygon(yard['pts'])
        if not land_box.covers(p) or p.intersects(water) or p.intersects(road_bands):
            raise ValueError(f'Off block: {yard["id"]}')
        for key, q in plans.items():
            if p.intersects(q):
                raise ValueError(f'{yard["id"]} overlaps {key}')
        plans[yard['id']] = p
    return yards
