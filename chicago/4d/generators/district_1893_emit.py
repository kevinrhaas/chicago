#!/usr/bin/env python3
"""Build the flat ground of the outlying 1893 districts: Englewood, Ashland Boulevard, the Stock Yards, the North Side.

Each district has its own small terrain epoch (data/terrain/epochs/e1893_*). Its specification gives
one grade for the district, the frame its buildings are measured in (an origin in the project datum and
a turn), and the few places where the ground leaves that grade: carriageways below the walks, a railroad
strip, a sunk yard. There is no open water inside any of the boxes.

Run from chicago/4d: python3 generators/district_1893_emit.py [--check]
"""

import argparse
import json
from math import cos, radians, sin
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import Polygon

from fair_terrain_emit import MIN_APRON_M, Mesh, glb, grid_coordinates, ground_mesh, sample_field
from terrain_inputs import terrain_inputs_sha


ROOT = Path(__file__).resolve().parents[1]
GENERATOR = 'generators/district_1893_emit.py'
EPOCHS = ('e1893_englewood', 'e1893_ashland', 'e1893_stock_yards', 'e1893_north_side')


def load(path):
    return json.loads(path.read_text(encoding='utf-8'))


def encode(value):
    return (json.dumps(value, indent=2, ensure_ascii=False, allow_nan=False) + '\n').encode()


def framed(registration, e, n):
    """Scene metres to the district's own frame: u east and v north from its origin."""
    a = radians(registration['deg'])
    x, y = e - registration['local_e'], n - registration['local_n']
    return x*cos(a) + y*sin(a), y*cos(a) - x*sin(a)


def build_field(spec):
    east, north = grid_coordinates(spec['grid'])
    e, n = np.meshgrid(east, north)
    u, v = framed(spec['registration'], e, n)
    setup = spec['reconstruction']
    surface = np.full(e.shape, float(setup['grade_m']))
    for fall in spec.get('falls', []):
        # a change of grade across a street: nothing at v0, the whole of it at v1 and beyond
        surface += fall['by_m']*np.clip((v - fall['v0'])/(fall['v1'] - fall['v0']), 0, 1)
    cut = np.zeros(e.shape)
    for level in spec.get('cuts', []):
        inside = shapely.intersects_xy(Polygon(level['ring']), u, v)
        cut = np.where(inside, np.maximum(cut, level['drop_m']), cut)
    water_y, scale = setup['water_surface_m'], setup['scale_m']
    samples = np.rint((surface - cut - water_y)/scale)
    if not np.isfinite(samples).all() or samples.min() <= 0 or samples.max() > 32767:
        raise ValueError('a district of 1893 is dry ground above the lake')
    raw = samples.astype('<i2')
    return east, north, raw, raw*scale + water_y


def outputs(epoch):
    folder = ROOT / 'data/terrain/epochs' / epoch
    spec = load(folder / 'terrain_spec.json')
    if spec['epoch'] != epoch or spec['generator'] != GENERATOR:
        raise ValueError(f'{epoch}: the specification must select this generator')
    east, north, raw, height = build_field(spec)
    setup = spec['reconstruction']
    water_y, scale = setup['water_surface_m'], setup['scale_m']
    controls = [{**point, 'ground_m': round(float(sample_field(east, north, height, point['local_e'], point['local_n'])), 4)}
                for point in spec['controls']]
    e0, e1, n0, n1 = (float(x) for x in (east[0], east[-1], north[0], north[-1]))
    cell = spec['grid']['cell_m']
    span = max(e1-e0, n1-n0)
    rung = cell/16
    while rung*32767 - span/2 < MIN_APRON_M:
        rung *= 2
    margin = rung*32767 - span/2
    ground, error = ground_mesh(east, north, height, margin)
    water = Mesh('water', tiled=False)
    water.face('water', [(e0-margin, water_y, -n0+margin), (e1+margin, water_y, -n0+margin),
                         (e1+margin, water_y, -n1-margin), (e0-margin, water_y, -n1-margin)], 'water')
    digest = terrain_inputs_sha(folder)
    ground_file, water_file = f'gltf/terrain__{epoch}.glb', f'gltf/water__{epoch}.glb'
    field = {
        '_doc': 'Generated district field. Columns east and rows north in project metres.',
        'epoch': epoch, 'spec': 'terrain_spec.json', 'bin': 'heightfield.bin', 'encoding': 'int16',
        'scale': scale, 'offset': water_y, 'cols': len(east), 'rows': len(north), 'cell_m': cell,
        'origin_e': e0, 'origin_n': n0, 'box_local_enu_m': {'e': [e0, e1], 'n': [n0, n1]},
        'min_m': round(float(height.min()), 4), 'max_m': round(float(height.max()), 4),
        'water_surface_m': water_y, 'water_fraction': 0.0,
        'preserve_relief': True, 'bounded_walk': True, 'mesh_max_interpolation_error_m': round(float(error), 6),
        'inputs_sha256': digest, 'controls': controls,
        'skirt': {'margin_m': margin, 'position_rung_m': rung, 'terminations': {}},
        'glb': {'ground': ground_file, 'water': water_file},
    }
    masters = {ROOT / 'assets' / ground_file: glb(ground, 'ground', spec, digest),
               ROOT / 'assets' / water_file: glb(water, 'water', spec, digest)}
    records = {path.name: {'baked_ao': False, 'bytes': len(data), 'generator': GENERATOR,
                           'inputs_sha256': digest, 'kind': 'generated', 'terrain_epoch': epoch}
               for path, data in masters.items()}
    return {folder / 'heightfield.json': encode(field), folder / 'heightfield.bin': raw.tobytes(), **masters}, records


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='rederive every product and write nothing')
    args = parser.parse_args()
    registry_path = ROOT / 'assets/manifest.json'
    registry = load(registry_path)
    stale = []
    for epoch in EPOCHS:
        products, entries = outputs(epoch)
        if args.check:
            stale += [str(path.relative_to(ROOT)) for path, data in products.items()
                      if not path.is_file() or path.read_bytes() != data]
            stale += [f'assets/manifest.json:{name}' for name, record in entries.items()
                      if registry['assets'].get(name) != record]
        else:
            for path, data in products.items():
                path.write_bytes(data)
            registry['assets'].update(entries)
    if stale:
        parser.exit(1, 'Stale district outputs: ' + ', '.join(stale) + '\n')
    if not args.check:
        registry_path.write_text(json.dumps(registry, indent=2, sort_keys=True) + '\n', encoding='utf-8')
    print(f'{len(EPOCHS)} districts: fields, ground meshes and master records {"verified" if args.check else "generated"}')


if __name__ == '__main__':
    main()
