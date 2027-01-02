"""Check the placement register before sending just drawing dimensions to the visitor."""
from math import isfinite
import re
from shapely.affinity import rotate
from shapely.geometry import Polygon, Point, shape, box
from shapely.ops import unary_union
from shapely.prepared import prep
from fair_districts import DIRECTORIES, ROOT, read

TREES = {'elm', 'deciduous', 'poplar', 'conifer', 'cypress', 'palm', 'shrub', 'hedge', 'flowerbed'}
KINDS = set('elm deciduous poplar conifer cypress palm shrub hedge flowerbed planter urn globe cluster lantern '
            'standard flag us_flag avenue_flag banner bench kiosk awning parasol pool speaker balustrade rope bandstand lido lido_floor lido_wall '
            'umbrella chair table drinking can'.split())
# T-4403: furniture on the open lawns, in a register of its own beside the three surveys.
EXTRA_REGISTERS = {'1933': ('lawns',)}
LAWN = {'umbrella', 'chair', 'table', 'drinking', 'can'}
BEDS = {'hedge', 'flowerbed', 'pool', 'balustrade', 'rope', 'lido', 'lido_floor', 'lido_wall'}


def outline(kind, e, n, height, yaw, width, depth):
    if kind in {'kiosk', 'awning'}:
        width, depth = height*1.15, height*.85
    elif kind == 'bandstand':
        width = depth = height*1.02
    elif kind == 'bench':
        width, depth = 1.90, .60
    elif kind == 'table':
        width, depth = height*2.44, height*2.16
    elif kind == 'drinking':
        width = depth = height*1.8
    elif kind not in BEDS:
        return Point(e, n).buffer(.18, quad_segs=2)
    return rotate(box(e-width/2, n-depth/2, e+width/2, n+depth/2), -yaw)


def compile_planting(year, context, water, cleared=None, bare=None):
    source = ROOT / 'data/traces/fairgrounds' / year
    scene = read(ROOT / 'data/scenes' / (year + '.json'))
    stops = [Point(a['local_e'], a['local_n']) for a in [scene['spawn'], *scene['anchors']]]
    obstacles = [shape(f['geometry']) for f in water['features']]
    obstacles += [Polygon(p['pts']) for p in context['fair_landmark']['footprints']]
    for district in context['fair_districts']:
        for group in district['buildings']:
            obstacles.extend(Polygon(p['pts']) for p in group['parts'] if not p.get('base_m'))
    for m in context.get('background_massing', {}).get('masses', []):
        e, n, w, d = m['e'], m['n'], m['w']/2, m['d']/2
        obstacles.append(rotate(box(e-w, n-d, e+w, n+d), -m['bearing_deg']))
    reserved = prep(unary_union(obstacles))
    result, seen, solids = [], set(), []
    terraces, tables = [], []
    for name in (*DIRECTORIES[year], *EXTRA_REGISTERS.get(year, ())):
        doc = read(source / (name + '-details.json'))
        if not doc['notes'] or not doc['sites'] or not doc['references']:
            raise ValueError(f'Empty photograph survey for {name}')
        for ref in doc['references']:
            if not ref['url'].startswith('https://') or not ref['title'] or not ref['reading']:
                raise ValueError(f'Unidentified reference for {name}')
        for item in doc['sites']:
            kind = item['kind']
            e, n, h, yaw = (item[k] for k in ('e','n','height','yaw'))
            color = item.get('color')
            # A thin young tree may carry the spread the photograph shows.
            w, d = (item[k] for k in ('width','depth')) if kind in BEDS else (item.get('spread', 0) if kind == 'deciduous' else 0, 0)
            key = (kind, e, n)
            if (kind not in KINDS or (kind.startswith('lido') and year!='1933') or (kind in LAWN and year!='1933') or key in seen or not 0 <= item['ref'] < len(doc['references'])
                    or not all(isfinite(x) for x in (e,n,h,yaw,w,d)) or not 0 < h < 60
                    or (color and not re.fullmatch(r'#[a-fA-F0-9]{6}', color))
                    or (kind in BEDS and min(w,d) <= 0)):
                raise ValueError(f'Invalid planting or furnishing at {key}')
            seen.add(key)
            foot = outline(kind,e,n,h,yaw,w,d)
            # T-4600: seats and shrubs set out on a plot that now has its buildings.
            # The street lamps and signs along its edge stay.
            if cleared is not None and kind != 'standard' and cleared.contains(foot):
                continue
            if bare is not None and kind in TREES and bare.intersects(foot):
                continue
            if kind == 'lido_floor':
                terraces.append(foot)
            elif kind == 'lido':
                tables.append(foot)
            if reserved.intersects(foot) or any(p.distance(foot)<.7 for p in stops):
                raise ValueError(f'Furnishing obstructs a building, water or a visitor stop: {key}')
            if kind in {'bandstand','balustrade','kiosk','awning','pool','lido','lido_wall','table','drinking'}:
                if any(other.intersection(foot).area>.05 for other in solids):
                    raise ValueError(f'Overlapping stands or rails at {key}')
                solids.append(foot)
            if 'lunch_diagonal' in item:
                if kind != 'table' or item['lunch_diagonal'] not in (-1, 1):
                    raise ValueError(f'Invalid picnic setting at {key}')
                context.setdefault('picnic_lunches', []).append([e, n, item['lunch_diagonal']])
            result.append([kind,e,n,h,yaw,color,w,d])
    if any(not any(deck.contains(table) for deck in terraces) for table in tables):
        raise ValueError('A Lido setting is missing a supporting terrace')
    return result
