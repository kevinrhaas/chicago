#!/usr/bin/env python3
"""Rebuild the signed July 1893 downtown field, ground and water meshes."""

import argparse
import json
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import shape

from fair_terrain_emit import MIN_APRON_M, Mesh, glb, grid_coordinates, ground_mesh, sample_field
from terrain_inputs import terrain_inputs_sha


ROOT = Path(__file__).resolve().parents[1]
EPOCH = 'e1893_downtown'
EPOCH_DIR = ROOT / 'data/terrain/epochs' / EPOCH
GENERATOR = 'generators/downtown_1893_emit.py'


def load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def encode(value):
    return (json.dumps(value, indent=2, ensure_ascii=False, allow_nan=False) + '\n').encode()


def vectors(path):
    return [shape(feature['geometry']) for feature in load(path)['features']]


def build_field(spec, water, bank, anchors):
    east, north = grid_coordinates(spec['grid'])
    e, n = np.meshgrid(east, north)
    setup = spec['reconstruction']
    water_y, scale = setup['water_surface_m'], setup['scale_m']
    wet = shapely.intersects_xy(water, e, n)
    ramp = np.minimum(1, shapely.distance(shapely.points(e, n), bank)/setup['bank_transition_m'])
    weighted = np.zeros(e.shape)
    total = np.zeros(e.shape)
    smoothing = setup['grade_softening_radius_m']**2
    for feature in anchors:
        x, y = feature['geometry']['coordinates']
        grade = feature['properties']['height_above_july_water_m']
        w = 1/((e-x)**2 + (n-y)**2 + smoothing)
        weighted += w*grade
        total += w
    surface = ramp*np.where(wet, -setup['bed_depth_m'], weighted/total)
    samples = np.rint(surface/scale)
    if not (wet.any() and (~wet).any() and np.isfinite(samples).all()) or np.abs(samples).max() > 32767:
        raise ValueError('Downtown field requires finite signed centimetres, open water and dry ground')
    raw = samples.astype('<i2')
    return east, north, raw, raw*scale + water_y


def outputs():
    spec = load(EPOCH_DIR / 'terrain_spec.json')
    if spec['epoch'] != EPOCH or spec['generator'] != GENERATOR:
        raise ValueError('The terrain specification must select the downtown generator')
    water = shapely.union_all(vectors(EPOCH_DIR / 'water_mask.geojson'))
    bank = shapely.union_all(vectors(EPOCH_DIR / 'shore_breaklines.geojson'))
    anchors = load(EPOCH_DIR / 'grade_anchors.geojson')['features']
    east, north, raw, height = build_field(spec, water, bank, anchors)
    setup = spec['reconstruction']
    water_y, scale = setup['water_surface_m'], setup['scale_m']
    controls = []
    for point in spec['controls']:
        h = sample_field(east, north, height, point['local_e'], point['local_n'])
        sides = {'dry': h-water_y, 'wet': water_y-h}
        if sides[point['surface']] <= 0.1:
            raise ValueError(f'{point["id"]} disagrees with its checked dry or wet class')
        controls.append({**point, 'ground_m': round(h, 4)})

    e0, e1, n0, n1 = east[0], east[-1], north[0], north[-1]
    cell = spec['grid']['cell_m']
    span = max(e1-e0, n1-n0)
    rung = cell/16
    while rung*32767 - span/2 < MIN_APRON_M:
        rung *= 2
    margin = rung*32767 - span/2
    ground, error = ground_mesh(east, north, height, margin)
    water_plane = Mesh('water', tiled=False)
    water_plane.face('water', [(e0-margin, water_y, -n0+margin), (e1+margin, water_y, -n0+margin),
                              (e1+margin, water_y, -n1-margin), (e0-margin, water_y, -n1-margin)], 'water')
    digest = terrain_inputs_sha(EPOCH_DIR)
    ground_file, water_file = f'gltf/terrain__{EPOCH}.glb', f'gltf/water__{EPOCH}.glb'
    field = {
        '_doc': 'Generated downtown field. Columns east and rows north in project metres.',
        'epoch': EPOCH, 'spec': 'terrain_spec.json', 'bin': 'heightfield.bin', 'encoding': 'int16',
        'scale': scale, 'offset': water_y, 'cols': len(east), 'rows': len(north), 'cell_m': cell,
        'origin_e': e0, 'origin_n': n0, 'box_local_enu_m': {'e': [e0, e1], 'n': [n0, n1]},
        'min_m': round(float(height.min()), 4), 'max_m': round(float(height.max()), 4),
        'water_surface_m': water_y, 'water_fraction': round(float((raw < 0).mean()), 5),
        'preserve_relief': True, 'bounded_walk': True, 'mesh_max_interpolation_error_m': round(error, 6),
        'inputs_sha256': digest, 'controls': controls,
        'skirt': {'margin_m': margin, 'position_rung_m': rung, 'terminations': {}},
        'glb': {'ground': ground_file, 'water': water_file},
    }
    masters = {
        ROOT / 'assets' / ground_file: glb(ground, 'ground', spec, digest),
        ROOT / 'assets' / water_file: glb(water_plane, 'water', spec, digest),
    }
    records = {path.name: {'baked_ao': False, 'bytes': len(data), 'generator': GENERATOR,
                           'inputs_sha256': digest, 'kind': 'generated', 'terrain_epoch': EPOCH}
               for path, data in masters.items()}
    return {EPOCH_DIR / 'heightfield.json': encode(field), EPOCH_DIR / 'heightfield.bin': raw.tobytes(),
            **masters}, records


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Check four terrain outputs and their master records')
    args = parser.parse_args()
    products, entries = outputs()
    registry_path = ROOT / 'assets/manifest.json'
    registry = load(registry_path)
    if args.check:
        paths = [str(path.relative_to(ROOT)) for path, data in products.items()
                 if not path.is_file() or path.read_bytes() != data]
        paths.extend(f'assets/manifest.json:{name}' for name, record in entries.items()
                     if registry['assets'].get(name) != record)
        if paths:
            parser.exit(1, 'Stale downtown outputs: ' + ', '.join(paths) + '\n')
    else:
        for path, data in products.items():
            path.write_bytes(data)
        registry['assets'].update(entries)
        registry_path.write_text(json.dumps(registry, indent=2, sort_keys=True) + '\n', encoding='utf-8')
    print(f'{EPOCH}: four terrain products and both master records {"verified" if args.check else "generated"}')


if __name__ == '__main__':
    main()
