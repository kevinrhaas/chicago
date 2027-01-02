#!/usr/bin/env python3
"""T-4936. The streets west of Dearborn for July 1893, from the surveyed 1871 plan.

The 1871 scene draws the city's surviving centre lines under their period names
(data/context/1871.json). They are moved by one offset, the mean difference between the two
readings at Dearborn, and no scale or turn is applied. Run from anywhere; --check compares.
"""
import argparse
import json
from math import hypot
from pathlib import Path

from shapely.geometry import LineString
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
DOWNTOWN = HERE.parents[1]
ROOT = HERE.parents[6]
OUTPUT = DOWNTOWN / 'street_centerlines_west.geojson'
CROSS = ['South Water', 'Lake', 'Randolph', 'Washington', 'Madison', 'Monroe', 'Adams', 'Jackson', 'Van Buren']
LONG = ['Franklin', 'Fifth', 'LaSalle', 'Clark']
# 1871 name of the line read where the 1893 street had another or stood on the same line.
LINE = {'Fifth': 'Fifth Avenue', 'Dearborn south': 'Third Avenue', 'Custom House': 'Fourth Avenue',
        'Pacific': 'Griswold Street', 'Sherman': 'Sherman Street'}


def lines():
    doc = json.loads((ROOT / 'data/context/1871.json').read_text(encoding='utf-8'))
    found = {}
    for s in doc['streets']:
        if s['name'] and s['alignment'] == 'core_platted':
            found.setdefault(s['name'], []).append(LineString([s['a'], s['b']]))
    return {name: unary_union(parts) for name, parts in found.items()}


def crossing(plan, a, b, limit=(150, 900)):
    hit = plan[LINE.get(a, f'{a} Street')].intersection(plan[f'{b} Street'])
    points = [p.coords[0] for p in getattr(hit, 'geoms', [hit])] if not hit.is_empty else []
    points = [p for p in points if limit[0] < p[0] < limit[1]]
    if not points:
        raise ValueError(f'{a} does not meet {b} on the 1871 plan')
    return points[0]


def derive():
    plan = lines()
    period = json.loads((DOWNTOWN / 'street_centerlines.geojson').read_text(encoding='utf-8'))
    dearborn = {f['properties']['street']: f['geometry']['coordinates'][0]
                for f in period['features'] if f['properties']['street'] in CROSS}
    differences = {}
    for name in CROSS:
        line = 'Dearborn south' if name in ('Jackson', 'Van Buren') else 'Dearborn'
        e, n = crossing(plan, line, name)
        differences[name] = (dearborn[name][0]-e, dearborn[name][1]-n)
    # South Water is off by a whole lot on the 1892 sheet; it is left out of the fit.
    used = [d for name, d in differences.items() if name != 'South Water']
    offset = [sum(d[i] for d in used)/len(used) for i in (0, 1)]
    residuals = {name: [round(d[i]-offset[i], 2) for i in (0, 1)] for name, d in differences.items()}
    rms = (sum(hypot(*residuals[n])**2 for n in residuals if n != 'South Water')/len(used))**.5
    nodes = {}
    for name in CROSS:
        for i, street in enumerate(LONG):
            try:
                e, n = crossing(plan, street, name)
            except ValueError:
                if (street, name) == ('LaSalle', 'Van Buren'):
                    continue   # LaSalle ended at the Board of Trade
                if (street, name) != ('Franklin', 'South Water'):
                    raise
                e, n = crossing(plan, 'Franklin', 'Lake')[0]-.8, -3.0
            shift = 0
            if name == 'South Water':
                shift = residuals[name][1]*max(0, i-1)/3
            nodes[street, name] = [round(e+offset[0], 2), round(n+offset[1]+shift, 2)]
    for street in ('Sherman', 'Custom House'):
        for name in ('Jackson', 'Van Buren'):
            e, n = crossing(plan, street, name)
            # The Monadnock already stands on Dearborn's 1893 line. Its back street keeps clear of it.
            nodes[street, name] = [round(e+offset[0]-(3.7 if street == 'Custom House' else 0), 2), round(n+offset[1], 2)]
    e, n = crossing(plan, 'Pacific', 'Van Buren')
    nodes['Pacific', 'Van Buren'] = [round(e+offset[0], 2), round(n+offset[1], 2)]
    # Pacific Avenue is not yet cut north of Van Buren on the 1871 plan. It keeps Sherman Street's bearing.
    a, b = nodes['Sherman', 'Jackson'], nodes['Sherman', 'Van Buren']
    nodes['Pacific', 'Jackson'] = [round(nodes['Pacific', 'Van Buren'][0]+a[0]-b[0], 2), a[1]]
    # Hold those three streets to the cross streets as drawn here.
    for name in ('Jackson', 'Van Buren'):
        row = [dearborn[name]]+[nodes[s, name] for s in reversed(LONG) if (s, name) in nodes]
        for street in ('Sherman', 'Pacific', 'Custom House'):
            e = nodes[street, name][0]
            a, b = next((a, b) for a, b in zip(row, row[1:]) if b[0] <= e <= a[0])
            nodes[street, name][1] = round(a[1]+(b[1]-a[1])*(e-a[0])/(b[0]-a[0]), 2)
    features = []

    def add(key, street, coordinates, represents, basis='chicago_1871_plan_registered_at_dearborn'):
        features.append({'type': 'Feature', 'id': key,
                         'properties': {'grade': 'inferred', 'basis': basis, 'represents': represents,
                                        'street': street, 'describes': '1893-07-01'},
                         'geometry': {'type': 'LineString', 'coordinates': coordinates}})
    for street in LONG:
        add(f'west_{street.lower()}', street, [nodes[street, c] for c in CROSS if (street, c) in nodes],
            'period roadway centreline')
    for name in CROSS:
        add(f"west_{name.lower().replace(' ', '_')}", name,
            [dearborn[name]]+[nodes[s, name] for s in reversed(LONG) if (s, name) in nodes],
            'period roadway centreline, from Dearborn west to Franklin')
    quincy = [crossing(plan, s, 'Quincy') for s in reversed(LONG)]
    add('west_quincy', 'Quincy', [[round(e+offset[0], 2), round(n+offset[1], 2)] for e, n in quincy],
        'period roadway centreline, Clark to Franklin')
    for street, name in (('Sherman', 'Sherman'), ('Pacific', 'Pacific'), ('Custom House', 'Custom House')):
        add(f"west_{street.lower().replace(' ', '_')}", name,
            [nodes[street, 'Jackson'], nodes[street, 'Van Buren']], 'period roadway centreline, Jackson to Van Buren')
    return {
        'type': 'FeatureCollection', 'coordinate_system': period['coordinate_system'], 'datum': period['datum'],
        'note': 'Streets west of Dearborn for July 1893. The surveyed centre lines of the 1871 plan, moved by one '
                'offset fitted at eight Dearborn crossings. See WEST.md.',
        'fit': {'offset_en_m': [round(v, 2) for v in offset], 'rms_m': round(rms, 2),
                'residuals_en_m': residuals, 'left_out': ['South Water'],
                'south_water_let_out': 'The remaining difference at Dearborn is let out evenly over the three blocks to Fifth Avenue.'},
        'features': features}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    text = json.dumps(derive(), indent=1, ensure_ascii=False) + '\n'
    if args.check:
        if OUTPUT.read_text(encoding='utf-8') != text:
            parser.error(f'{OUTPUT.name} is stale')
    else:
        OUTPUT.write_text(text, encoding='utf-8')
    print(json.loads(text)['fit'])


if __name__ == '__main__':
    main()
