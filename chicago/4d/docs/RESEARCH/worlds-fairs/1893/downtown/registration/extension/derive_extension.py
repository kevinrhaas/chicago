#!/usr/bin/env python3
"""Reproduce the bounded 1893 downtown terrain from period map readings."""

import argparse
import hashlib
import json
import math
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box, mapping, shape
from shapely.geometry.polygon import orient


ROOT = Path(__file__).resolve().parent
PILOT = ROOT.parent / 'parcel'
OUT = ROOT / 'derived'


def load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def affine(coefficients):
    a, b, c, d, e, f = (coefficients[key] for key in 'abcdef')
    return np.array(((a, d), (b, e), (c, f)))


def apply(points, transform):
    coords = np.asarray(points)
    return np.round(np.column_stack((coords, np.ones(len(coords)))) @ transform, 2)


def stats(errors):
    return {'count': len(errors), 'rms_m': round(math.sqrt(sum(v*v for v in errors)/len(errors)), 2),
            'maximum_m': round(max(abs(v) for v in errors), 2)}


def register_plate(plate, rand, index):
    landmarks = plate['landmarks']
    withheld = set(plate['withheld'])
    fit = [key for key in landmarks if key not in withheld]
    plate_pixels = np.asarray([landmarks[key]['plate_px'] for key in fit])
    design = np.column_stack((plate_pixels, np.ones(len(plate_pixels))))
    target = apply([landmarks[key]['rand_px'] for key in fit], rand)
    transform, _, rank, _ = np.linalg.lstsq(design, target, rcond=None)
    if rank != 3 or np.linalg.det(transform[:2]) >= 0:
        raise ValueError('The atlas plate requires three noncollinear controls in the correct axes')

    report = {}
    for keys, group in ((fit, 'fitted'), (plate['withheld'], 'withheld')):
        samples = []
        for key in keys:
            point = landmarks[key]
            prediction = apply([point['plate_px']], transform)[0]
            reference = apply([point['rand_px']], rand)[0]
            coarse = apply([point['index_px']], index)[0]
            samples.append({'name': key, 'atlas_detail_en_m': prediction.tolist(),
                            'rand_en_m': reference.tolist(), 'atlas_index_en_m': coarse.tolist(),
                            'detail_vs_rand_m': round(float(np.linalg.norm(prediction - reference)), 2),
                            'index_vs_rand_m': round(float(np.linalg.norm(coarse - reference)), 2)})
        report[group] = {'detail_vs_rand': stats([v['detail_vs_rand_m'] for v in samples]),
                         'index_vs_rand': stats([v['index_vs_rand_m'] for v in samples]), 'samples': samples}
    return apply(plate['outline_px'], transform), report


def register_river_sheet(sheet, street_controls):
    withheld = sheet['withheld']
    controls = sheet['controls_px']
    fit = [key for key in controls if key not in withheld]
    design = np.column_stack(([controls[key] for key in fit], np.ones(len(fit))))
    target = [street_controls[key]['local_en_m'] for key in fit]
    transform, _, rank, _ = np.linalg.lstsq(design, target, rcond=None)
    if rank != 3 or np.linalg.det(transform[:2]) >= 0:
        raise ValueError('The detailed river sheet is missing sound ground control')
    expected = np.asarray([street_controls[key]['local_en_m'] for key in withheld])
    observed = apply([controls[key] for key in withheld], transform)
    report = stats(np.linalg.norm(observed - expected, axis=1).tolist())
    if report['maximum_m'] > 20:
        raise ValueError('The detailed river sheet misses withheld street control by over 20 m')
    report['withheld_controls'] = withheld
    return LineString(apply(sheet['south_bank_px'], transform)), report


def strip_duplicate_points(points):
    coords = np.asarray(points)
    keep = np.concatenate(([True], np.any(coords[1:] != coords[:-1], axis=1)))
    return coords[keep].tolist()


def feature(name, geom, **properties):
    if geom.is_empty or not geom.is_valid or not geom.is_simple:
        raise ValueError(f'Invalid geometry for {name}')
    return {'type': 'Feature', 'id': name, 'properties': properties, 'geometry': mapping(geom)}


def collection(features, datum, **properties):
    return {'type': 'FeatureCollection', 'coordinate_system': 'local_enu_m', 'datum': datum,
            **properties, 'features': features}


def river_comparison(rand_south, alternative):
    results = []
    for easting in range(700, 1301, 50):
        transect = LineString([(easting, 0), (easting, 350)])
        left = rand_south.intersection(transect)
        right = alternative.intersection(transect)
        if left.geom_type == right.geom_type == 'Point' and not left.is_empty and not right.is_empty:
            results.append({'e_m': easting, 'rand_n_m': round(left.y, 2), 'comparison_n_m': round(right.y, 2),
                            'comparison_minus_rand_n_m': round(right.y - left.y, 2)})
    return {'summary': stats([row['comparison_minus_rand_n_m'] for row in results]), 'samples': results}


def rail_comparison(approach, alternative):
    results = []
    for northing in range(-475, -299, 25):
        transect = LineString([(1150, northing), (2000, northing)])
        left = approach.intersection(transect)
        right = alternative.intersection(transect)
        if left.geom_type == right.geom_type == 'Point' and not left.is_empty and not right.is_empty:
            results.append({'n_m': northing, 'rand_e_m': round(left.x, 2), 'atlas_index_e_m': round(right.x, 2),
                            'index_minus_rand_e_m': round(right.x - left.x, 2)})
    return {'summary': stats([row['index_minus_rand_e_m'] for row in results]), 'samples': results}


def terrain_outline(readings, registration, pilot_traces, street_controls, datum, bounds):
    ids = readings['map_ids']
    rand = affine(registration['maps'][ids['rand']]['pixel_to_local_en'])
    index = affine(registration['maps'][ids['atlas_index']]['pixel_to_local_en'])
    tribune = affine(registration['maps'][ids['tribune']]['pixel_to_local_en'])
    bank = apply(readings['south_river_rand_px'], rand)
    bank_atlas = apply(readings['south_river_atlas_index_px'], index)
    bank_tribune = LineString(apply(readings['south_river_tribune_px'], tribune))
    river_sheets = {number: register_river_sheet(sheet, street_controls)
                    for number, sheet in readings['south_river_atlas_detail'].items()}
    north_atlas = apply(readings['north_river_atlas_index_px'], index)
    north = apply(readings['north_river_rand_px'], rand).tolist()
    plate6, fit6 = register_plate(readings['rail_plate6'], rand, index)
    plate7, fit7 = register_plate(readings['rail_plate7'], rand, index)
    approach = apply(readings['south_rail_approach_rand_px'], rand)
    approach_index = LineString(apply(readings['south_rail_approach_atlas_index_px'], index))
    park = next(item['geometry']['coordinates'] for item in pilot_traces['features']
                if item['id'] == 'lake_park_rail_embankment_1892')

    # Keep the continuous outer alignment where the independently drawn Rand sheet
    # joins its rail approach to the pilot. Preserve atlas notch and pier geometry.
    plate6_source, plate7_source = plate6.copy(), plate7.copy()
    plate6[0] = bank[-1]
    plate7[0] = plate6[-1]
    plate7[-1] = approach[0]
    if np.linalg.norm(approach[-1] - park[0]) > 0.04:
        raise ValueError('The rail approach fails to join the checked Lake Park pilot')
    south = strip_duplicate_points(np.vstack((bank, plate6, plate7, approach, park)))
    west, bottom, east, top = bounds
    room = box(west, bottom, east, top)
    south_land = Polygon(south + [[south[-1][0], bottom-60], [south[0][0], bottom-60]])
    north_land = Polygon(north + [[north[-1][0], top+100], [north[0][0], top+100]])
    for name, dry in (('north', north_land), ('south', south_land)):
        if not dry.is_valid:
            raise ValueError(f'Invalid {name} shore closure: {shapely.is_valid_reason(dry)}')
    water = room.difference(south_land.union(north_land))
    if water.geom_type != 'Polygon' or not water.is_valid:
        raise ValueError('River, dock slips and lake should form one connected water polygon')

    atlas = readings['sources']['atlas']
    rand_url = readings['sources']['rand']
    date = readings['target_date']
    shores = collection([
        feature('south_main_stem', LineString(bank), grade='inferred', source=rand_url,
                independent_reading='Greeley–Carlson index and plates 34 and 5'),
        feature('south_main_stem_atlas_index', LineString(bank_atlas), grade='mapped', source=atlas,
                represents='South edge with bridge deck gaps interpolated along adjacent dock lines'),
        feature('south_main_stem_tribune_1893', bank_tribune, grade='mapped', source=readings['sources']['tribune'],
                represents='Fair-year secondary source. Docking areas beyond its generalized bank termination are unresolved.'),
        *(feature(f'south_main_stem_greeley_carlson_plate_{number}', line, grade='mapped', source=atlas,
                  plate=int(number), represents='Bank edge independently registered at surviving street crossings.')
          for number, (line, _) in river_sheets.items()),
        feature('north_main_stem_context', LineString(north), grade='inferred', source=rand_url,
                independent_reading='Atlas index and plates 34, 5, 6 and 7',
                represents='North bank and general harbor limit for background context.'),
        feature('north_main_stem_atlas_index', LineString(north_atlas), grade='mapped', source=atlas,
                represents='Independently placed atlas trace of the north bank.'),
        feature('rail_docks_atlas_slips_abc', LineString(plate6_source), grade='mapped', source=atlas,
                plate=6, represents='Independent atlas tracing georeferenced to Rand dock control features'),
        feature('rail_docks_atlas_piers_123_slips_12', LineString(plate7_source), grade='mapped', source=atlas,
                plate=7, represents='Independent atlas tracing georeferenced to Rand dock control features'),
        feature('outer_rail_approach_to_lake_park', LineString(approach), grade='mapped', source=rand_url,
                independent_reading='Greeley–Carlson plate 10 and atlas index confirm the built edge west of the legal line.'),
        feature('outer_rail_approach_atlas_index', approach_index, grade='mapped', source=atlas,
                represents='Separate index tracing at the convex rail fill and Lake Park transition.'),
        feature('lake_park_pilot_rail_crest_edge', LineString(park), grade='mapped', source=rand_url,
                represents='Unchanged pilot coastline, previously checked against the Tribune and atlas'),
        feature('south_physical_shore_adopted', LineString(south), grade='inferred', source=rand_url,
                independent_reading='Atlas plates 5, 6, 7, 10 and 34'),
    ], datum)
    footprint = collection([feature('chicago_river_and_lake_michigan_downtown_1893', orient(water, sign=1),
                            grade='inferred', describes=date,
                            scope='Clipped main stem, railroad slips and Lake Michigan. Grid closure is an extent limit.',
                            excluded='Fixed decks, bridge spans and the offshore breakwater.')], datum)
    shore = LineString(south).union(LineString(north))
    comparison = {
        'riverbank_atlas_index_vs_rand': river_comparison(LineString(bank), LineString(bank_atlas)),
        'riverbank_tribune_vs_rand': river_comparison(LineString(bank), bank_tribune),
        'riverbank_atlas_detail_vs_rand': {
            number: {'georegistration_withheld': report, 'bank': river_comparison(LineString(bank), line)}
            for number, (line, report) in river_sheets.items()
        },
        'rail_approach_atlas_index_vs_rand': rail_comparison(LineString(approach), approach_index),
        'slips_abc_plate_6': fit6,
        'piers_123_and_slips_12_plate_7': fit7,
        'seam_adjustments_m': {
            'plate_6_west_to_rand': round(float(np.linalg.norm(plate6_source[0] - plate6[0])), 2),
            'plate_7_west_to_plate_6': round(float(np.linalg.norm(plate7_source[0] - plate7[0])), 2),
            'plate_7_south_to_rand': round(float(np.linalg.norm(plate7_source[-1] - plate7[-1])), 2),
        },
        'limits': ['Plates and Rand were independently drawn. Rand sets the location frame for detailed plate fitting.',
                   'Withheld dock points were excluded from each affine fit. Atlas index vs Rand is an independent layer comparison.',
                   'Recognizable dock topology carries forward to the initial July 1893 reconstruction. A July dock survey is unresolved.'],
    }
    return water, shore, footprint, shores, comparison


def street_nodes(streets):
    lines = {item['id']: shape(item['geometry']) for item in streets['features']}
    return {f'{name}_{cross}': lines[f'{name}_street'].intersection(lines[f'{cross}_street'])
            for name in ('dearborn', 'state', 'wabash', 'michigan')
            for cross in ('lake', 'randolph', 'washington', 'adams', 'jackson', 'van_buren')}


def grades_and_streets(readings, streets, blocks, registration, datum):
    controls = street_nodes(streets)
    congress = next(item['geometry']['coordinates'] for item in streets['features'] if item['id'] == 'congress_east_segment')
    controls.update({f'{name}_congress': Point(point) for name, point in zip(('state', 'wabash', 'michigan'), congress)})
    vertical = readings['vertical']
    cal = vertical['working_ccd_zero_navd88_ft'] - vertical['project_zero_navd88_ft']
    anchors = []
    for mark in readings['street_grade_feet']:
        key = mark['period_node']
        project_z = (mark['ccd_ft'] + cal)*0.3048
        scene_z = project_z - vertical['working_lake_project_z_m'] + vertical['scene_water_z_m']
        anchors.append(feature(key, controls[key], grade='mapped', source=readings['sources']['atlas'],
                               plate=mark['plate'], grade_crop_url=readings['grade_crop_urls'][str(mark['plate'])],
                               grade_marker_px=mark['marker_px'], ccd_ft=mark['ccd_ft'],
                               project_z_m=round(project_z, 3), scene_z_m=round(scene_z, 3),
                               represents='Adjacent corner street grade assigned to the period intersection'))

    extra_streets = []
    congress_line = LineString(congress)
    state_van_buren = controls['state_van_buren']
    wabash_van_buren = controls['wabash_van_buren']
    for name, end, index in (('state', state_van_buren, 0), ('wabash', wabash_van_buren, 1),
                             ('michigan', controls['michigan_van_buren'], 2)):
        extra_streets.append(feature(f'{name}_van_buren_congress_join', LineString([end, Point(congress[index])]),
                                     grade='inferred', source=readings['sources']['rand'],
                                     street=name.title(), represents='Straight segment along the mapped street from Fifth to Sixth.'))
    rand = affine(registration['maps'][readings['map_ids']['rand']]['pixel_to_local_en'])
    bankside = {name: Point(apply([px], rand)[0]) for name, px in readings['south_water_street_rand_px'].items()}
    main_name = 'South Water'
    extra_streets.append(feature('south_water_street', LineString(list(bankside.values())), grade='inferred',
                                 source=readings['sources']['rand'], independent_reading='Atlas plates 34 and 5',
                                 street=main_name, represents='Period waterfront approach along the first dry street row.'))
    for name, corner in bankside.items():
        extra_streets.append(feature(f'{name}_lake_south_water_join', LineString([controls[f'{name}_lake'], corner]),
                                     grade='inferred', source=readings['sources']['rand'],
                                     street=name.title(), represents=f'Street centerline terminates at {main_name}.'))
    southern_names = list(bankside)
    new_blocks = []
    for left, right in zip(southern_names, southern_names[1:]):
        polygon = Polygon([bankside[left], controls[f'{left}_lake'], controls[f'{right}_lake'], bankside[right]])
        new_blocks.append(feature(f'{left}_{right}__south_water_lake', orient(polygon, sign=1), grade='inferred',
                                  source=readings['sources']['rand'], represents='Period centerline block envelope.'))
    start = congress_line.interpolate(readings['spawn_offset_east_from_state_m'])
    route = LineString([start, Point(congress[1]), wabash_van_buren, state_van_buren, Point(congress[0]), start])
    walking_context = collection(streets['features'] + extra_streets, datum,
                                 note='Period street centerlines and short Congress connections. Road surfaces and bridge decks remain to be built.')
    block_context = collection(blocks['features'] + new_blocks, datum,
                               note='Period street-centerline block envelopes. Parcel boundaries are unresolved.')
    return anchors, start, route, walking_context, block_context, extra_streets


def height_bytes(grid, vertical, water, shore, anchors):
    cols, rows, cell = grid['cols'], grid['rows'], grid['cell_m']
    e, n = np.meshgrid(grid['origin_e'] + np.arange(cols)*cell, grid['origin_n'] + np.arange(rows)*cell)
    sample_points = shapely.points(e, n)
    wet = shapely.intersects_xy(water, e, n)
    distance = shapely.distance(sample_points, shore)
    ramp = np.minimum(1, distance/vertical['bank_transition_m'])
    weighted = np.zeros((rows, cols))
    total = np.zeros((rows, cols))
    smooth2 = vertical['grade_softening_radius_m']**2
    stage = vertical['scene_water_z_m']
    for anchor in anchors:
        x, y = anchor['geometry']['coordinates']
        w = 1/((e-x)**2 + (n-y)**2 + smooth2)
        weighted += w*(anchor['properties']['scene_z_m'] - stage)
        total += w
    surface = np.where(wet, -vertical['wet_bed_below_working_water_m'], weighted/total)
    return np.rint((stage + ramp*surface)*100).astype('<i2')


def bilinear(raw, grid, point):
    west, south = grid['origin_e'], grid['origin_n']
    x, y = (point.x-west)/grid['cell_m'], (point.y-south)/grid['cell_m']
    i, j = int(x), int(y)
    if min(x, y) < 0 or i >= raw.shape[1]-1 or j >= raw.shape[0]-1:
        raise ValueError('Sample is outside the interior of the modeled area')
    u, v = x-i, y-j
    return (raw[j:j+2, i:i+2] * np.outer([1-v, v], [1-u, u])).sum()/100


def verify(readings, raw, grid, water, shore, anchors, start, route, extra_streets, datum):
    samples = [
        ('dearborn_south_bank_land', 710, 0, False), ('main_stem_dearborn_water', 710, 86, True),
        ('main_stem_dearborn_north_bank', 710, 200, False),
        ('slip_a_water', 1346, 95, True), ('slip_b_water', 1418, 93, True),
        ('slip_c_water', 1530, 0, True), ('pier_1_land', 1810, 75, False),
        ('slip_1_water', 1810, 12, True), ('pier_2_land', 1810, -60, False),
        ('slip_2_water', 1810, -138, True), ('pier_3_land', 1810, -229, False),
        ('lake_park', 1200, -700, False), ('off_lake_park', 1550, -700, True),
        ('off_dock_lake_michigan', 2060, -120, True),
    ]
    stage = readings['vertical']['scene_water_z_m']
    checks = []
    for name, e, n, expected_water in samples:
        point = Point(e, n)
        elevation = bilinear(raw, grid, point)
        if water.covers(point) != expected_water or (elevation < stage) != expected_water:
            raise ValueError(f'{name} at {e}, {n} has unexpected water classification with ground {elevation:.2f} m')
        checks.append({'id': name, 'local_en_m': [e, n], 'scene_ground_z_m': round(elevation, 3),
                       'water': expected_water})

    route_points = [route.interpolate(i/(math.ceil(route.length/4)), normalized=True)
                    for i in range(math.ceil(route.length/4)+1)]
    elevations = [bilinear(raw, grid, point) for point in route_points]
    minimum_shore_margin = min(shore.distance(point) for point in route_points)
    if min(elevations) < stage + 2 or minimum_shore_margin < 100 or any(water.covers(point) for point in route_points):
        raise ValueError('Congress route must stay dry on the generated field')
    maximum_grade_residual = max(abs(bilinear(raw, grid, shape(anchor['geometry'])) - anchor['properties']['scene_z_m'])
                                 for anchor in anchors)
    if maximum_grade_residual > 0.22:
        raise ValueError('The generated surface disagrees with an adopted street-grade point')
    street_data = []
    for item in extra_streets:
        line = shape(item['geometry'])
        points = [line.interpolate(v) for v in np.linspace(0, line.length, math.ceil(line.length/4)+1)]
        min_z = min(float(bilinear(raw, grid, p)) for p in points)
        if min_z < stage + 1 or line.intersects(water):
            raise ValueError(f'Expected dry pedestrian terrain along {item["id"]} with measured ground {min_z:.2f} m')
        street_data.append({'id': item['id'], 'checked_samples': len(points), 'minimum_scene_z_m': round(min_z, 3)})
    start_z = round(float(bilinear(raw, grid, start)), 3)
    jump = collection([
        feature('congress_alley_elevated_approach', start, grade='inferred', height_relative_to_scene_water_m=start_z-stage,
                represents='Street-level start just east of State, close to the documented Congress elevated terminal',
                documented_trip='South Side Rapid Transit from Congress to Jackson Park, five cents on June 1, 1893.'),
        feature('congress_dry_route_check', route, grade='inferred', represents='Ground-only test loop on mapped Congress, Wabash, Van Buren and State.'),
    ], datum, transport_evidence='../../parcel/transport_evidence.json')
    return {'wet_dry_samples': checks, 'added_dry_streets': street_data,
            'grade_maximum_abs_residual_m': round(float(maximum_grade_residual), 3),
            'walk': {'samples': len(route_points), 'distance_m': round(route.length, 2),
                     'minimum_scene_z_m': round(float(min(elevations)), 3),
                     'maximum_scene_z_m': round(float(max(elevations)), 3), 'start_scene_z_m': start_z,
                     'minimum_distance_to_shore_m': round(minimum_shore_margin, 2)}}, jump


def products(readings):
    registration = load(PILOT / 'derived' / 'registration.json')
    pilot_traces = load(PILOT / 'derived' / 'source_traces.geojson')
    streets = load(PILOT / 'derived' / 'street_centerlines.geojson')
    blocks = load(PILOT / 'derived' / 'block_envelopes.geojson')
    street_controls = load(PILOT / 'readings.json')['controls']['modern_nodes']
    datum = registration['datum']
    grid = readings['grid']
    vertical = readings['vertical']
    west, south = grid['origin_e'], grid['origin_n']
    bounds = (west, south, west + grid['cell_m']*(grid['cols']-1), south + grid['cell_m']*(grid['rows']-1))
    water, shore, footprint, traces, comparison = terrain_outline(readings, registration, pilot_traces, street_controls, datum, bounds)
    anchors, start, route, street_context, block_context, extra_streets = grades_and_streets(readings, streets, blocks, registration, datum)
    raw = height_bytes(grid, vertical, water, shore, anchors)
    report, jump = verify(readings, raw, grid, water, shore, anchors, start, route, extra_streets, datum)
    data = raw.tobytes()
    meta = {**grid, 'encoding': 'int16', 'byte_order': 'little', 'scale': 0.01, 'offset': 0,
            'bin': 'heightfield.bin', 'sha256': hashlib.sha256(data).hexdigest(),
            'frame': 'Local EN metres in the project datum, Z relative to reconstructed July 1893 water.',
            'export_to_project_z_add_m': vertical['working_lake_project_z_m'] - vertical['scene_water_z_m'],
            'bounds_local_en_m': bounds, 'scene_target': readings['target_date'],
            'range_scene_z_m': [raw.min().item()/100, raw.max().item()/100]}
    return {'water_mask.geojson': footprint, 'source_traces.geojson': traces,
            'grade_anchors.geojson': collection(anchors, datum), 'street_context.geojson': street_context,
            'block_context.geojson': block_context,
            'congress_approach.geojson': jump, 'comparison.json': comparison,
            'verification.json': report, 'heightfield.json': meta, 'heightfield.bin': data}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Compare against the existing products byte for byte')
    parser.add_argument('--verify-scans', action='store_true', help='Check hashes for locally retained primary source crops')
    args = parser.parse_args()
    readings = load(ROOT / 'readings.json')
    if args.verify_scans:
        for name, expected in readings['scan_sha256'].items():
            with (ROOT / name).open('rb') as source:
                actual = hashlib.file_digest(source, 'sha256').hexdigest()
            if actual != expected:
                raise ValueError(f'Scan bytes disagree with the source reading for {name}')
    generated = products(readings)
    if not args.check:
        OUT.mkdir(exist_ok=True)
    for name, result in generated.items():
        content = result if isinstance(result, bytes) else (json.dumps(result, indent=2) + '\n').encode()
        path = OUT / name
        if args.check:
            if path.read_bytes() != content:
                raise ValueError(f'Non-reproducible or stale product {path}')
        else:
            path.write_bytes(content)
    print(f'{"Checked" if args.check else "Built"} {len(generated)} downtown products. '
          f'Congress ground is {generated["verification.json"]["walk"]["start_scene_z_m"]:.2f} m above July water.')


if __name__ == '__main__':
    main()
