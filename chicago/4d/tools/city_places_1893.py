"""The 1893 city buildings drawn one module each (renderers/web/js/city-1893), placed in a scene.

`data/city_places_1893/<id>.json` describes a building in its own frame: metres, u east and v north
from a lot corner. A scene's context compiler says where that corner stands and which way the
frame is turned, and gets back the `city_places` records js/city-places-1893.js draws.
"""
import json
from math import cos, radians, sin
from pathlib import Path

from shapely.geometry import Polygon

ROOT = Path(__file__).resolve().parents[1]
RECORDS = ROOT / 'data/city_places_1893'
GRADE = {'documented': 'attested'}


def records(scene):
    """Every place record of a scene, by id."""
    out = {}
    for path in sorted(RECORDS.glob('*.json')):
        record = json.loads(path.read_text(encoding='utf-8'))
        if record.get('scene') == scene and 'module' in record:
            if record['id'] != path.stem:
                raise ValueError(f'{path.name} names itself {record["id"]}')
            out[record['id']] = record
    return out


def at(place, point):
    """A point of a building's own frame, in scene metres east and north."""
    a = radians(place['deg'])
    u, v = point[:2]
    return [round(place['e']+u*cos(a)-v*sin(a), 3), round(place['n']+u*sin(a)+v*cos(a), 3)]


def city_places(scene, corners, land_box=None, road_bands=None):
    """`corners`: {id: (e, n, deg)}. Every record of the scene must have one."""
    found = records(scene)
    if set(found) != set(corners):
        raise ValueError(f'{scene}: places and corners differ: {sorted(set(found) ^ set(corners))}')
    places = []
    for key, record in found.items():
        e, n, deg = corners[key]
        place = {'id': key, 'module': record['module'], 'label': record['label'], 'note': record['note'],
                 'confidence': GRADE.get(record['confidence'], record['confidence']),
                 'source_ids': record['source_ids'], 'e': round(e, 3), 'n': round(n, 3), 'deg': round(deg, 4)}
        for extra in ('grade_m', 'address', 'trees', 'shrubs', 'pens', 'ground'):
            if extra in record:
                place[extra] = record[extra]
        place['parts'] = [{k: v for k, v in part.items() if k in ('ring', 'top', 'solid', 'base')}
                          for part in record.get('parts', [])]
        for part in place['parts']:
            outline = Polygon([at(place, p) for p in part['ring']])
            if not outline.is_valid or outline.area <= 0:
                raise ValueError(f'{key}: a broken plan ring')
            if land_box is not None and not land_box.covers(outline):
                raise ValueError(f'{key} leaves the district')
            if road_bands is not None and part.get('solid', True) and road_bands.intersection(outline).area > 1:
                raise ValueError(f'{key} stands in the carriageway')
        places.append(place)
    return places


def stand(place, record):
    """A visitor's standing point for a scene anchor: local_e, local_n and compass yaw."""
    from math import atan2, degrees
    s = record['stand']
    e, n = at(place, (s['u'], s['v']))
    look = at(place, s['look'])
    return e, n, round(degrees(atan2(look[0]-e, look[1]-n)) % 360, 1)
