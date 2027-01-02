#!/usr/bin/env python3
"""Compile the period downtown centerlines for the shared fair renderer."""

import argparse
from itertools import pairwise
import json
from pathlib import Path

from shapely.affinity import rotate, translate
from shapely.geometry import LineString, Polygon, box, shape
from shapely.ops import unary_union

from central_elevators_1893 import central_elevators
from south_streets_1893 import south_nodes, south_streets, SOUTH_SOURCES
from south_station_1893 import south_station
from south_fronts_1893 import south_fronts
from sixteenth_1893 import sixteenth_fronts
from south_additions_1893 import indiana_returns, south_additions
from congress_terminal_1893 import congress_terminal
from downtown_transit_1893 import compile_transit
from downtown_fronts_1893 import compile_fronts
from michigan_22nd_1893 import HOTEL, SOURCES as MICHIGAN_SOURCES, hotel_corner, michigan_batches, michigan_district
from downtown_west_1893 import alley_batch, compile_west, west_batches
from prairie_houses_1893 import compile_prairie
from prairie_yards_1893 import prairie_yards
from prairie_streets_1893 import prairie_streets, prairie_walks, PRAIRIE_SOURCES


ROOT = Path(__file__).resolve().parents[1]
SCENE = '1893_downtown'
EPOCH = 'e1893_downtown'
STREETS = ROOT / 'docs/RESEARCH/worlds-fairs/1893/downtown/street_centerlines.geojson'
WEST = STREETS.with_name('street_centerlines_west.geojson')
MASSING = STREETS.with_name('auditorium_massing.json')
TERRAIN = ROOT / 'data/terrain/epochs' / EPOCH
OUTPUT = ROOT / 'data/context' / f'{SCENE}.json'
PROFILES = {
    'downtown_streets': {'width_m': 10.5, 'color': '#8e8574', 'lift_m': 0.050,
                         'width_note': 'Reconstructed carriageway bands within the mapped streets.'},
    'downtown_main_streets': {'width_m': 12.0, 'color': '#807c73', 'lift_m': 0.060,
                              'width_note': 'Reconstructed bands for State Street and Wabash and Michigan avenues.'},
}
MAIN = {'State', 'Wabash', 'Michigan'}
AVENUES = {'Wabash', 'Michigan'}


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def street_name(raw):
    return f'{raw} Avenue' if raw in AVENUES else f'{raw} Street'


def compile_massing(record, land_box, water, roads):
    massing = record['background_massing']
    outlines = []
    for part in massing['masses']:
        half_width = part['w'] / 2
        half_depth = part['d'] / 2
        footprint = box(-half_width, -half_depth, half_width, half_depth)
        footprint = rotate(footprint, -part['bearing_deg'], origin=(0, 0))
        outlines.append(translate(footprint, part['e'], part['n']))
    footprint = unary_union(outlines)
    period_outline = Polygon(record['registration']['outline_en'])
    if not land_box.covers(footprint) or not period_outline.covers(footprint):
        raise ValueError('Auditorium massing must stay inside the registered outline and terrain')
    if footprint.intersects(water) or footprint.distance(roads) < 1.5:
        raise ValueError('Auditorium massing must stay dry and clear the street bands by at least 1.5 m')
    return massing


def compile_context(streets, mask, heightfield, massing, west=None):
    west = west or read(WEST)
    if streets['coordinate_system'] != mask['coordinate_system'] or streets['datum'] != mask['datum']:
        raise ValueError('Period centerlines and water geometry must use the same local datum')
    if heightfield['epoch'] != EPOCH or not heightfield['bounded_walk']:
        raise ValueError('Downtown context requires its own bounded terrain epoch')
    e0, e1 = heightfield['box_local_enu_m']['e']
    n0, n1 = heightfield['box_local_enu_m']['n']
    land_box = box(e0, n0, e1, n1)
    water = unary_union([shape(feature['geometry']) for feature in mask['features']])
    minimum_clearance = float('inf')
    strip_length = 0.0
    strips = []
    map_names = set()
    batches = {name: {'id': name, **profile, 'width_confidence': 'reconstructed', 'map_street': True, 'rows': []}
               for name, profile in PROFILES.items()}
    for feature in streets['features']:
        key = feature['id']
        raw = feature['properties']['street']
        name = street_name(raw)
        map_names.add(name)
        batch = batches['downtown_main_streets' if raw in MAIN else 'downtown_streets']
        for a, b in pairwise(shape(feature['geometry']).coords):
            segment = LineString([a, b])
            if segment.length <= 0:
                raise ValueError(f'Zero-length source segment in {key}')
            strip = segment.buffer(batch['width_m']/2, cap_style='flat')
            clearance = water.distance(strip)
            if not land_box.covers(strip) or clearance < heightfield['cell_m']:
                raise ValueError(f'Dry width for {key} leaves the district or comes within one cell of water')
            minimum_clearance = min(minimum_clearance, clearance)
            strip_length += segment.length
            strips.append(strip)
            batch['rows'].append([*a, *b, key, name])

    if len(streets['features']) != 21 or len(map_names) != 14:
        raise ValueError('A documented route was lost or a street name changed')
    extension = prairie_streets(streets)
    extension.extend(south_streets(streets, list(batches.values()) + extension))
    extension.append(indiana_returns(extension))
    extension.extend(michigan_batches(extension))
    for batch in extension:
        batches[batch['id']] = batch
        for x, y, e, n, key, name in batch['rows']:
            line = LineString([(x,y), (e,n)])
            strip = line.buffer(batch['width_m']/2, cap_style=2)
            if not land_box.covers(strip) or strip.intersects(water):
                raise ValueError(f'{key} lies outside the dry ground')
            minimum_clearance = min(minimum_clearance, strip.distance(water))
            strips.append(strip)
            strip_length += line.length
            map_names.add(name)
    # T-4936. Clark, LaSalle, Fifth and Franklin, and every cross street carried on from Dearborn.
    for batch in west_batches(west):
        batches[batch['id']] = batch
        for x, y, e, n, key, name in batch['rows']:
            line = LineString([(x, y), (e, n)])
            strip = line.buffer(batch['width_m']/2, cap_style='flat')
            if not land_box.covers(strip) or water.distance(strip) < heightfield['cell_m']:
                raise ValueError(f'{key} leaves the district or comes within one cell of water')
            minimum_clearance = min(minimum_clearance, strip.distance(water))
            strips.append(strip)
            strip_length += line.length
            map_names.add(name)
    if len(west['features']) != 17 or not {'Clark Street', 'LaSalle Street', 'Fifth Avenue', 'Quincy Street'} <= map_names:
        raise ValueError('A street west of Dearborn was lost')
    road_bands = unary_union(strips)
    houses = compile_prairie(land_box, water, road_bands)
    sources = ['rm_1892_chicago_ne', 'greeley_carlson_1891_92_volume_1',
               'rand_mcnally_1893_downtown_views', *PRAIRIE_SOURCES]
    terminal = congress_terminal(land_box, water, road_bands)
    central = south_station(land_box, water, road_bands)
    sources.extend(central['source_ids'])
    sources.extend(SOUTH_SOURCES)
    transit = compile_transit(streets, land_box, water)
    sources.extend(s for site in transit for s in site["source_ids"])
    elevators = central_elevators(land_box, water, road_bands, transit)
    sources.extend(s for site in elevators for s in site["source_ids"])
    sources.extend(terminal["source_ids"])
    fronts = compile_fronts(streets, land_box, water, road_bands)
    sources.extend(source for front in fronts for source in front['source_ids'])
    lexington = hotel_corner(extension)
    lasalle = compile_west(streets, west, land_box, water, road_bands, fronts, {HOTEL: lexington})
    sources.extend(lasalle['sources'])
    batches['downtown_west_alleys'] = alley_batch(lasalle['alleys'])
    southern = south_fronts(south_nodes(batches.values()), land_box, water, road_bands, fronts, terminal)
    southern.extend(sixteenth_fronts(batches.values(), land_box, water, road_bands, southern))
    southern.extend(south_additions(batches.values(), land_box, water, road_bands, southern))
    sources.extend(source for site in southern for source in site['source_ids'])
    sources.extend(source for house in houses for source in house['source_ids'])
    yards = prairie_yards(land_box, water, road_bands, houses)
    sources.extend(s for yard in yards for s in yard['source_ids'])
    district = michigan_district(extension, lexington, [p for p in lasalle['places'] if p['id'] == HOTEL])
    sources.extend(MICHIGAN_SOURCES)
    return {
        'id': SCENE, 'kind': 'fair_neighborhood', 'date': '1893-07-01', 'terrain_epoch': EPOCH,
        'source_ids': list(dict.fromkeys(sources)),
        'central_elevators': elevators,
        'congress_terminal': terminal,
        'downtown_transit': transit,
        'prairie_houses': houses,
        'prairie_yards': yards,
        'prairie_walks': prairie_walks(),
        'downtown_fronts': fronts,
        'west_fronts': lasalle['fronts'],
        'west_signs': lasalle['signs'],
        'west_walks': lasalle['walks'],
        'west_ground': {'id': 'downtown_1893_west_walks', 'label': 'Sidewalks and lamps west of Dearborn', 'confidence': 'conjectural',
                        'source_ids': ['rand_mcnally_1893_west_views'],
                        'note': 'Stone walks run from the building line to the curb. Their width, slabs, curbs and gas lamps are reconstructed.'},
        'city_places': lasalle['places'],
        'district': district,
        'south_fronts': southern,
        'south_station': central,
        'liberty': 'L-1893-downtown-street-bands', 'alignment_confidence': 'inferred',
        'note': 'Period centerlines from Franklin to Michigan and South Water to Van Buren and Congress, continuing past Central Station and the southern blocks to Prairie Avenue and 22nd Street. The widths and surface colours are reconstructed.',
        'fields': ['e0', 'n0', 'e1', 'n1', 'route_id', 'name'],
        'batches': list(batches.values()),
        'buildings': [],
        'background_massing': compile_massing(massing, land_box, water, road_bands),
        'area': {'bounds_local_en_m': [round(value, 2) for value in road_bands.bounds],
                 'terrain_bounds_local_en_m': [e0, n0, e1, n1]},
        'counts': {'routes': len({row[4] for batch in batches.values() for row in batch['rows']}), 'street_names': len(map_names),
                   'segments': sum(len(batch['rows']) for batch in batches.values()),
                   'strip_length_m': round(strip_length, 2), 'minimum_clearance_to_water_m': round(minimum_clearance, 2)},
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--streets', type=Path, default=STREETS)
    parser.add_argument('--massing', type=Path, default=MASSING)
    parser.add_argument('--epoch', type=Path, default=TERRAIN)
    parser.add_argument('--output', type=Path, default=OUTPUT)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    doc = compile_context(read(args.streets), read(args.epoch / 'water_mask.geojson'),
                          read(args.epoch / 'heightfield.json'), read(args.massing))
    # The district's lists of rings and houses go one entry to a line.
    flat = {**doc, 'district': {k: f'@{k}@' if isinstance(v, list) else v for k, v in doc['district'].items()}}
    output = json.dumps(flat, indent=2, ensure_ascii=False, allow_nan=False) + '\n'
    for key, rows in doc['district'].items():
        if isinstance(rows, list):
            lines = ',\n'.join('      '+json.dumps(row, ensure_ascii=False, allow_nan=False) for row in rows)
            output = output.replace(f'"@{key}@"', f'[\n{lines}\n    ]')
    if args.check:
        if args.output.read_text(encoding='utf-8') != output:
            parser.error(f'{args.output} is stale')
    else:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(output, encoding='utf-8')
    counts = doc['counts']
    print(f"Downtown context built from {counts['routes']} readings and {counts['street_names']} street names; "
          f"{counts['segments']} dry segments, at least {counts['minimum_clearance_to_water_m']} m from water.")


if __name__ == '__main__':
    main()
