"""Register the two Central elevators against the 1893 slip edges."""
import json
import math
from pathlib import Path

import numpy as np
from shapely.affinity import rotate, translate
from shapely.geometry import LineString, Polygon

REGISTER = Path(__file__).resolve().parents[1]/'docs/RESEARCH/worlds-fairs/1893/downtown/registration'
SOURCES = ['greeley_carlson_1891_92_volume_1', 'rand_mcnally_1893_downtown_views', 'rm_1892_chicago_ne']

# Greeley-Carlson, plate 6 at 1,400 px width. NW, NE, SE, SW on the
# main body. Keep the guide's dimensions in feet after registration.
BODIES = {
    'A': (200, [[505,514], [557,518], [545,633], [492,628]]),
    'B': (300, [[645,609], [695,619], [658,800], [609,790]]),
}


def _registration():
    # Recover the exact transform used for the docks from the retained
    # pixel/metre pairs. The metre values were rounded to centimetres.
    plate = json.loads((REGISTER/'extension/readings.json').read_text())['rail_plate6']
    traces = json.loads((REGISTER/'source_traces.geojson').read_text())['features']
    target = next(f['geometry']['coordinates'] for f in traces if f['id']=='rail_docks_atlas_slips_abc')
    design = np.array([[x, y, 1] for x, y in plate['outline_px']])
    matrix, _, rank, _ = np.linalg.lstsq(design, target, rcond=None)
    if rank != 3 or np.max(np.abs(design@matrix - target)) > .01:
        raise ValueError('Review dock registration against plate 6')
    return matrix


def central_elevators(land, water, roads, transit):
    matrix = _registration()
    reserved = [water, roads] + [LineString(s['path']).buffer(5) for s in transit if 'path' in s]
    sites = []
    for letter, (length_ft, corners) in BODIES.items():
        points = np.c_[corners, np.ones(4)] @ matrix
        e, n = points.mean(axis=0).round(3).tolist()
        vector = points[:2].mean(axis=0) - points[2:].mean(axis=0)
        bearing = round(math.degrees(math.atan2(*vector)), 5)
        w, d = 100*.3048, round(length_ft*.3048, 3)
        x, z = w/2, d/2
        # The map gives each building a short north projection. B's eastern
        # crib row occupies the south part of the east elevation.
        extension = 7.6 if letter == 'B' else 0
        outline = [(-x,-z), (-x,z-4), (-6,z-4), (-6,z), (6,z), (6,z-4), (x,z-4)]
        if extension:
            outline.extend([(x,z-10), (x+extension,z-10)])
        outline.append((x+extension,-z))
        # The visible rails stop at the cropped study of each siding.
        def place(shape):
            return translate(rotate(shape, -bearing, origin=(0,0)), e, n)

        plan = place(Polygon(outline))
        # Reserve the apron for the two west leads at A, east lead at B.
        siding = place(Polygon([(-10,-z), (10,-z), (10,-z-45), (-10,-z-45)]))
        area = plan.union(siding)
        if not land.covers(area) or any(area.distance(item) < 2 for item in reserved):
            raise ValueError(f'Central Elevator {letter} needs dry ground clear of transport')
        reserved.append(area)
        note = ('Elevator A was rebuilt in 1872 and held one million bushels.' if letter=='A' else
                'Elevator B survived the 1871 fire. Its bins held 1,500,000 bushels and the crib annex another 400,000.')
        sites.append(dict(id=f'central_elevator_{letter.lower()}_1893', letter=letter,
                          label='Illinois Central Elevator '+letter, confidence='reconstructed',
                          note=note+' The 1893 guide and atlas plate 6 supply the dimensions and slip. '
                                    'The exterior detail, siding length and operating condition are estimated.',
                          source_ids=SOURCES, e=e, n=n, w=w, d=d, h=45.72, annex=extension, bearing_deg=bearing,
                          pts=[[round(a,3),round(b,3)] for a,b in list(plan.exterior.coords)[:-1]]))
    return sites
