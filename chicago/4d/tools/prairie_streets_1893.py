"""Reconstruct the 1893 drive from Congress to Prairie and Twenty-second.

Rand McNally's 1893 guide pp. 231–235 gives the route. Compare the
1891 Greeley-Carlson plate for the turns, cross streets and absent blocks.
The registered Prairie carriageways keep the streets on the same local
grid as the house fronts. See docs/RESEARCH/worlds-fairs/1893/downtown/PRAIRIE-STREETS.md.
"""
from itertools import pairwise
import json
from pathlib import Path
from statistics import mean

from shapely.geometry import LineString

ROOT = Path(__file__).resolve().parents[1]
PRAIRIE_SOURCES = [
    'rand_mcnally_1893_guide_prairie_avenue_text',
    'carlson_greeley_1891_prairie_environs',
    'robinson_1886_chicago_plate_10',
    'mitchell_1870_chicago_map', 'edwards_chicago_directory_1871',
    'sanborn_1911_chicago_v3_sheet_20', 'sanborn_1911_chicago_v3_sheet_27',
    'sanborn_1911_chicago_v3_sheet_28', 'sanborn_1911_chicago_v3_sheet_35',
    'picturesque_chicago_1892_prairie_avenue', 'chicago_revised_municipal_code_1905',
]


def carriageway_axis(part):
    """Average facing curb points. Only the turn into Calumet needs more than one quad."""
    def middle(a, b):
        return [(x+y)/2 for x, y in zip(a, b)]

    if part['id'] == 'calumet_18_20':
        quads = part['quads_local_m']
        points = [middle(q[0], q[3]) for q in quads]
        points.append(middle(quads[-1][1], quads[-1][2]))
        return LineString(points).simplify(.23)
    a, b, c, d = part['polygon_local_m']
    return LineString([middle(a, d), middle(b, c)])


def prairie_streets(downtown=None):
    grid = json.loads((ROOT/'data/street_grid/1904.json').read_text())
    parts = {p['id']: carriageway_axis(p) for p in grid['carriageways']}
    streets = {key: item['name_1904'] for key, item in grid['streets'].items()}
    streets['michigan'] = 'Michigan Avenue'
    # In 1871 the printed names were already in use. Use the name readings,
    # never the generic generated grid or its fire-era pavement.
    earlier = json.loads((ROOT/'data/context/1871/street_names_1871.json').read_text())
    names = {r['name'] for r in earlier['rules']}
    for name in streets.values():
        if name.removeprefix('East ') not in names:
            raise ValueError(f'Missing 1871 street ruling for {name}')

    # The adjoining Sanborn sheets overlap at 18th and 20th. Give both
    # directions exactly the same node, averaging the two sheet readings.
    def junction(avenue, cross):
        hits = [av.intersection(st) for a, av in parts.items() if a.startswith(avenue+'_')
                for b, st in parts.items() if b.startswith(cross+'_') and av.intersects(st)]
        if not hits or any(p.geom_type != 'Point' or p.distance(hits[0]) > 1 for p in hits):
            raise ValueError(f'Check registered curb lines at {avenue} and {cross}')
        return (mean(p.x for p in hits), mean(p.y for p in hits))

    cross = ['e16th', 'e18th', 'e20th', 'e21st', 'e22nd']
    routes = {avenue: [junction(avenue, c) for c in cross]
              for avenue in ['indiana', 'prairie']}
    # The north end of Calumet is a bend into Eighteenth, not a crossing.
    bend = list(parts['calumet_18_20'].coords)
    calumet_nodes = {'e18th': bend[0]}
    calumet_nodes.update({c: junction('calumet', c) for c in cross[2:]})
    routes['calumet'] = [*bend[:-1], *(calumet_nodes[c] for c in cross[2:])]
    for i, c in enumerate(cross):
        routes[c] = [routes['indiana'][i], routes['prairie'][i]]
        if c in calumet_nodes:
            routes[c].append(calumet_nodes[c])

    # The guide turns east at Sixteenth. Join the period Congress
    # endpoint to the Sixteenth crossing in the 1871 street registration.
    if downtown is None:
        source = ROOT/'docs/RESEARCH/worlds-fairs/1893/downtown/street_centerlines.geojson'
        downtown = json.loads(source.read_text())
    feature = next(f for f in downtown['features']
                   if f['id'] == 'michigan_van_buren_congress_join')
    routes['michigan'] = [feature['geometry']['coordinates'][-1], (1137.1, -2949.8)]
    routes['e16th'].insert(0, routes['michigan'][-1])

    # Preserve the narrower reservation on Sixteenth and differentiate
    # the two crossing directions by one centimetre at the intersections.
    batches = []
    for key, roads, width, color, height in [
        ('avenues', ['indiana', 'prairie', 'calumet'], 11.5, '#847b69', .06),
        ('crossings', cross[1:], 11.5, '#948772', .05),
        ('sixteenth', ['e16th'], 9.0, '#948772', .05),
        ('michigan', ['michigan'], 12.0, '#807c73', .06),
    ]:
        rows = []
        for road in roads:
            for a, b in pairwise(routes[road]):
                rows.append([*(round(v, 2) for v in [*a, *b]), 'prairie_'+road, streets[road]])
        batches.append(dict(id='prairie_'+key, map_street=True, width_m=width, color=color,
                            lift_m=height, width_confidence='reconstructed', rows=rows,
                            width_note='Estimated carriageway between the registered street fronts.'))
    return batches


def prairie_walks():
    """Return bands running from the parcel side to the curb on each registered face."""
    grid = json.loads((ROOT/'data/street_grid/1904.json').read_text())

    def curb(walk, edge):
        # Reserve the outer quarter of the later parkway for the gutter and
        # registration differences, especially around the tight Calumet turn.
        return [round(x + .75*(y-x), 2) for x, y in zip(walk, edge)]

    faces = []
    for face in grid['faces']:
        bands = face['bands']
        runs = []
        for (a, b, c, d), edge in zip(bands['walk'], bands['curb'], strict=True):
            runs.append([a, b, c, d, curb(d, edge[3]), curb(c, edge[2])])
        faces.append(dict(id=face['id'], street=face['street'], runs=runs))
    return faces
