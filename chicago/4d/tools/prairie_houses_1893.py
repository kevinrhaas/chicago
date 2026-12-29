"""Select July 1893 shells and derive medium-detail fronts from the Prairie kit."""
from collections import defaultdict
from datetime import date
from math import cos, pi, radians, sin, tan

from shapely.affinity import rotate, translate
from shapely.geometry import Polygon

from build_former_residents_1904 import (alpha_parts, load_readings, norm, street_surname,
                                         structures_by_number)
from prairie_fronts_1893 import EARLIER, RESIZE, earlier_front, earlier_outline
from structure_timeline import DATA, read, reviewed_houses, status


# Only use lots reviewed for conflict with the identity register. In particular,
# 2013 has matching names either side of July but its later house dates to 1894.
ADDRESS_ESTIMATES = (1600, 1608, 1619, 1628, 1634, 1637, 1726, 1730, 1906, 1945,
                     2003, 2010, 2018, 2021, 2027, 2101, 2109, 2120, 2123, 2130)


def bracketed_addresses():
    """Require four matching readings. Never pass the names into a scene."""
    street, alpha = defaultdict(set), defaultdict(set)
    for year, number, kind, line in load_readings():
        if year not in (1893, 1894):
            continue
        if kind == 'street':
            street[year, number].add(norm(street_surname(line)))
        elif kind == 'alpha' and (entry := alpha_parts(line)):
            alpha[year, number].add(norm(entry[0]))
    return {number for year, number in list(street) if year == 1893 and
            (street[year, number] & alpha[year, number] &
             street[1894, number] & alpha[1894, number]) - {''}}


def address_estimates():
    bracket = bracketed_addresses()
    lots = structures_by_number()
    for number in ADDRESS_ESTIMATES:
        if number not in bracket:
            raise ValueError(f'{number} lacks directory evidence either side of July')
        sources = ['chicago_blue_book_1893', 'chicago_blue_book_1894']
        evidence = ('The 1893 and 1894 Chicago Blue Books agree on this address. '
                    'The building’s identity in July is uncertain.')
        if number in (1726, 1730, 1906):
            side = '1816_1936' if number == 1906 else '1702_1812'
            sources.append('rand_mcnally_1893_views_prairie_west_' + side)
            evidence += ' Rand McNally also shows a front here in 1893.'
        yield lots[number], dict(address=number, sources=sources, evidence=evidence,
                                 july_1893='address')


def facade_details(attrs, width):
    # K01's opening numbers run in local v, whatever side of Prairie the lot
    # is on. Preserve those centres when reducing the K08 bays to outlines.
    bays = attrs.get('front_bays', [])
    entrance = attrs.get('entrance_bay', 'north')
    index = {'north': -1, 'south': 0, 'middle': 1}.get(entrance)
    door = bays[index if index is not None else entrance - 1] if bays else width - 1.15
    door = min(width - 1, max(1, door))
    features = []
    for bay in attrs.get('bays', []):
        if bay['wall'] != 'k01.wall.street_front' or not bay.get('plan'):
            continue
        plan, center = bay['plan'], bay['s_m']
        kind = bay['variant'].split('.')[1]
        if 'points' in plan:
            points = plan['points']
        elif 'width_m' in plan:
            a, p = plan['width_m']/2, plan['proud_m']
            points = [(-a, 0), (-a, p), (a, p), (a, 0)]
        elif 'chord_m' in plan or 'radius_m' in plan:
            a = plan.get('radius_m') or plan['chord_m']/2
            p = plan.get('rise_m', a)
            points = [(a*sin(i*pi/6), p*cos(i*pi/6)) for i in range(-3, 4)]
        else:
            continue
        # Compress the relief into the front yard, leaving the street clear.
        # Omit projections that would cross a party line or close the door.
        points = [[round(center+s, 3), round(min(1.35, max(0, t)), 3)] for s,t in points]
        lo, hi = points[0][0], points[-1][0]
        if lo < 0 or hi > width or hi <= lo or (kind != 'oriel' and lo-.78 < door < hi+.78):
            continue
        if any(lo < f['points'][-1][0] and hi > f['points'][0][0] for f in features):
            continue
        features.append(dict(kind=kind, points=points, sill=bay.get('base_m', 0)))
    gable = attrs.get('shaped_gable', {})
    return dict(door=door, bays=bays, projections=features,
                stone=attrs.get('stone_front', {}).get('fabric'),
                round_heads=bool(attrs.get('street_front_round_heads') or attrs.get('street_front_openings')),
                gable= max((p[1] for p in gable.get('profile_m', [])), default=0))


def compile_prairie(land_box, water, road_bands):
    scene = read(DATA / 'scenes/1893_downtown.json')
    target = date.fromisoformat(scene['target_date'])
    if target != date(1893, 7, 1):
        raise ValueError('Review the Prairie selection for the new date')
    reviews = reviewed_houses()
    if {key for key,r in reviews.items() if r['july_1893']=='asset'} != set(scene['structure_ids']):
        raise ValueError('Prairie model selection has drifted from the July review')
    for key, address in address_estimates():
        if key in reviews:
            raise ValueError(f'{key}: cannot estimate over a reviewed house')
        reviews[key] = address
    for number, key in EARLIER.items():
        if key in reviews and reviews[key]['july_1893'] != 'hold':
            raise ValueError(f'{number}: review the earlier front before changing model selection')
        reviews[key] = dict(address=number, sources=[], evidence='', july_1893='earlier')
    facades, plans = [], {}
    for key, review in reviews.items():
        if review['july_1893'] == 'hold':
            continue
        sc = read(DATA / 'sidecars/1904' / f'{key}.json')
        number = review['address']
        earlier = review['july_1893'] == 'earlier'
        estimate = earlier or review['july_1893'] == 'address'
        validity = status(sc['documented_range'], target, None if estimate else review)
        if not estimate and validity not in ('in phase', 'same building, check appearance'):
            raise ValueError(f'{key}: {validity}')
        where = sc['placement']
        e, n, angle = where['local_e'], where['local_n'], where['rotation_deg']
        outline = Polygon(sc['footprint']['polygon'])
        # The later traced party walls at 2033/35 overlap by up to 8 mm.
        # Shift the 2035 shell one centimetre south within its own lot.
        if key == 'stone_house_2035_prairie':
            n = round(n - .01, 3)
        # Sanborn outlines at 2027 and 2031 share a wall, with 6.8 cm
        # duplicated in the registration. Trim only the estimated front.
        if key == "house_2027_prairie" and estimate:
            outline = Polygon([(x, y-.07 if y > 0 else y)
                               for x, y in outline.exterior.coords])
        if number in RESIZE:
            outline = Polygon(earlier_outline(number, outline.bounds))
        plan = translate(rotate(outline, -angle, origin=(0,0)), e, n)
        if not land_box.covers(plan) or plan.intersects(water) or plan.intersects(road_bands):
            raise ValueError(f'{key}: outside terrain or on a street or water')
        for other, placed in plans.items():
            if plan.intersection(placed).area > .01:
                raise ValueError(f'{key} overlaps {other}')
        plans[key] = plan
        if review['july_1893'] == 'asset':
            if validity != 'in phase':
                raise ValueError(f'{key} cannot use a later asset')
            continue
        if not outline.equals(outline.envelope):
            raise ValueError(f'{key} needs its own geometry review')
        attrs = {k:a.get('value') for k,a in sc['attributes'].items() if isinstance(a,dict)}
        # A frame block can have a non-zero rear corner in kit coordinates.
        x0, y0, x1, y1 = outline.bounds
        depth, width = round(x1-x0, 3), round(y1-y0, 3)
        e, n = (round(v, 3) for v in plan.exterior.coords[0])
        changes, explanation, sources = earlier_front(number, attrs)
        if attrs.get('frame_house') and not earlier:
            frame = attrs['frame_house']
            block = frame['blocks'][0]
            base = frame['foundation_m']
            storeys = [round((block['wall_top_m'] - base)/attrs['stories'], 3)]*attrs['stories']
            roof, pitch = block['roof']['kind'], block['roof'].get('pitch_deg', 0)
        else:
            base = changes.pop('base', attrs.get('principal_floor_m'))
            storeys = changes.pop('storeys', attrs.get('storey_heights_m'))
            roof = changes.pop('roof', attrs.get('roof_form'))
            pitch = changes.pop('pitch', attrs.get('roof_pitch_deg'))
        if roof not in ('hip','gable','flat','mansard'):
            raise ValueError(f'{key}: unknown roof {roof}')
        rise = {'flat':.32, 'mansard':2.8}.get(roof, min(width,depth)*.5*tan(radians(pitch)))
        sources = list(dict.fromkeys(review['sources'] + sources + sc['footprint']['sources']))
        if not estimate:
            for k in ('bays', 'stone_front', 'shaped_gable', 'roof_form', 'front_bays'):
                sources.extend(sc['attributes'].get(k, {}).get('sources', []))
            sources = list(dict.fromkeys(sources))
        if explanation:
            details = ' '.join(filter(None, [review['evidence'], explanation]))
            mapped = 'Plot registration follows the later survey. Dimensions and finish are estimates.'
        else:
            details = review['evidence']
            original = ('an 1886 atlas' if 'robinson_1886_chicago_plate_10' in sources
                        else 'a 1911 Sanborn insurance map')
            mapped = (f'The outline follows {original}. '
                      'Heights, materials and details are estimates for 1893.')
        basis = review['july_1893'] if estimate else 'identity'
        details_3d = facade_details(attrs if not estimate else {}, width)
        details_3d.update(wall=attrs['construction'])
        details_3d.update(changes)
        if key == 'marshall_field_house_1905_prairie':
            # The separate glass bow begins at the principal floor. Carry
            # the stone base on the fallback house too, in case only the
            # conservatory GLB loads. Its local x axis opposes the house's.
            glass = read(DATA / 'sidecars/1904/marshall_field_house_1905_prairie_conservatory.json')
            bay = next(b for b in attrs['bays'] if b['id'] == 'south_conservatory')
            center = depth - bay['s_m']
            details_3d['plinth'] = [[round(center-x, 3), round(width-v, 3)]
                                    for x, v in glass['footprint']['polygon']]
            sources = list(dict.fromkeys(sources + glass['footprint']['sources']))
        facades.append(dict(
            id=f'prairie_1893_{basis}_{number}' if estimate else key,
            basis=basis, label=f'{number} Prairie Avenue',
            note=f'{details} {mapped}',
            confidence='reconstructed', source_ids=sources, e=e,n=n,
            pts=[[round(x,3), round(y,3)] for x,y in list(plan.exterior.coords)[:-1]],
            rotation_deg=angle, width=width, depth=depth, base=base, storeys=storeys,
            roof=roof, rise=round(rise,3), **details_3d))
    return facades
