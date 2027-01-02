"""Check the Rand McNally 1892 shore continuation and preservation of the Congress field."""

from hashlib import sha256
from itertools import pairwise
import json
from pathlib import Path

from shapely.affinity import translate
from shapely.geometry import LineString, shape

TERRAIN = Path(__file__).resolve().parents[7] / 'data/terrain'
EPOCH = TERRAIN / 'epochs/e1893_downtown'

# Full-resolution northeast sheet pixels, west edge of the water hatching.
# Start at the last point of the original Lake Park trace in parcel/readings.json.
SHORE = [
    (3062, 10895), (3064, 11200), (3064, 11517), (3096, 11520),
    (3109, 11566), (3168, 11608), (3316, 11608), (3316, 11690),
    (3152, 11690), (3204, 11851), (3177, 11865), (3201, 11941),
    (3236, 11937), (3237, 11947), (3132, 11968), (3149, 12032),
    (3192, 12152), (3248, 12319), (3308, 12544), (3391, 12769), (3476, 13053),
]
PRAIRIE = [('16th', 3118, 12136), ('18th', 3121, 12314), ('cermak', 3122, 12738)]


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def project(x, y, controls):
    # Continue the last strip beyond 22nd. Use the parcel fit's east-west pixel vector.
    for a, b in pairwise(controls):
        if y <= b[1]:
            break
    t = (y - a[1]) / (b[1] - a[1])
    px, _, e, n = (p + t * (q - p) for p, q in zip(a, b))
    return [round(e + 1.37630563 * (x - px), 2), round(n - 0.031452042 * (x - px), 2)]


def main():
    features = {f['id']: f['geometry']['coordinates']
                for f in read(EPOCH / 'shore_breaklines.geojson')['features']}
    readings = {r['id']: r for r in read(TERRAIN / 'e1871_grade_readings.json')['readings']}
    controls = [(*SHORE[0], *features['south_physical_shore_adopted'][-1])]
    for street, x, y in PRAIRIE:
        corner = readings[f'prairie_{street}_centre']
        controls.append((x, y, corner['local_e'], corner['local_n']))

    points = [project(*pixel, controls) for pixel in SHORE]
    if points != features['illinois_central_prairie_shore']:
        raise ValueError('The southern bank differs from the registered sheet')
    mask = read(EPOCH / 'water_mask.geojson')
    water = shape(mask['features'][0]['geometry'])
    # The last segment is clipped at the southern edge of the grid.
    edge = LineString(points).intersection(water.envelope)
    if not water.is_valid or edge.difference(water.boundary.buffer(1e-6)).length > 1e-5:
        raise ValueError('Water boundary must follow the registered bank')

    field = read(EPOCH / 'heightfield.json')
    if (field['box_local_enu_m'] != {'e': [198, 2206], 'n': [-4148, 344]} or
            (field['cols'], field['rows'], field['cell_m'], field['offset'], field['scale'])
            != (503, 1124, 4, 0.192, 0.01)):
        raise ValueError('Downtown sampling grid or vertical datum changed')
    data = (EPOCH / 'heightfield.bin').read_bytes()
    # T-4936 added 113 columns west of E 650. The first field begins after them in each row.
    original = b''.join(data[(row * 503 + 113) * 2:(row + 1) * 503 * 2] for row in range(1124 - 412, 1124))
    if sha256(original).hexdigest() != '98087ce63da656b38394fd22c6942cc56688cbbc389fbd2219337ca9644b099c':
        raise ValueError('The extension changed the original 160,680 downtown heights')

    prior = read(TERRAIN / 'epochs/e1871_postfire/shoreline.geojson')
    line = next(shape(f['geometry']) for f in prior['features'] if f['id'] == 'ic_edge_1886_plate_10')
    e0, n0 = mask['datum']['origin_utm_e_n_m']
    reference = translate(line, -e0, -n0)
    for (street, _, _), (_, _, _, n) in zip(PRAIRIE[:2], controls[1:]):
        cut = LineString([(1380, n), (1650, n)])
        delta = edge.intersection(cut).x - reference.intersection(cut).x
        print(f'At Prairie and {street} latitude the 1892 trace lies {delta:.1f} m east of Robinson 1886.')
    print('Verified the Prairie bank, water polygon and all original downtown heights.')


if __name__ == '__main__':
    main()
