"""Downtown swing crossings, market, surface cable circuits and Lake Park rail corridor."""
import json
import math
from pathlib import Path

from shapely.geometry import LineString, box

TRACES = Path(__file__).resolve().parents[1] / 'docs/RESEARCH/worlds-fairs/1893/downtown/registration/source_traces.geojson'
SOURCES = ['rand_mcnally_1893_downtown_transport', 'rm_1892_chicago_ne']


def compile_transit(streets, land_box, water):
    rows = {f['properties']['street']: f['geometry']['coordinates'] for f in streets['features']}
    sites = []

    def site(key, kind, label, e, n, note, **data):
        references = SOURCES + ['cable_car_chicago_city'] if kind == 'cable' else SOURCES
        sites.append(dict(id='downtown_1893_'+key, kind=kind, label=label, e=e, n=n,
                          note=note, confidence='reconstructed', source_ids=references, **data))

    def check_land(area):
        if not land_box.covers(area) or water.intersects(area):
            raise ValueError(f'1893 transit leaves dry land at {area.bounds}')

    # Extend just the two documented through-street alignments to the north bank.
    for i, name in enumerate(('Dearborn', 'State')):
        e, n = rows['South Water'][i]
        cut = water.intersection(LineString([(e, n), (e, 170)]))
        if cut.geom_type != 'LineString' or not 48 < cut.length < 80:
            raise ValueError(f'Unresolved {name} crossing')
        _, near, _, far = cut.bounds
        a, b = round(near-16, 2), round(far+17, 2)
        check_land(box(e-7, n, e+7, a+4))
        check_land(box(e-7, b-4, e+7, b))
        site(name.lower()+'_bridge', 'bridge', name+' Street swing bridge', e,
             round((near+far)/2, 2), 'The 1893 river view identifies this pivotal crossing. '
             'Trusses, keeper shelter, pivot fenders and closed position reconstructed.', start=a, end=b, approach=n,
             lights=name == 'State')

    e = round(math.fsum(row[0] for row in rows['South Water'][:2])/2, 2)
    check_land(box(e-20, 40, e+20, 44))
    if not water.covers(box(e-20, 60, e+20, 76)):
        raise ValueError('Market quay requires an open berth')
    site('market_quay', 'quay', 'South Water Street market wharf', e, 52,
         'Market access from the river and steam tugs are described in 1893. '
         'Quay, fruit boat, cargo and passing tug are illustrative. No named berth or ship is asserted.')

    def railway(key, label, path, kind, note, **details):
        check_land(LineString(path).buffer(5))
        site(key, kind, label, *path[len(path)//2], note, path=path, **details)

    # Printed pp. 44–45. Retain the through tracks at the southern edge of the study.
    for i, (key, label, turn) in enumerate([
            ('state', 'State Street cable', ['Washington', 'Randolph', 'Lake']),
            ('wabash', 'Wabash and Cottage Grove cable', ['Washington', 'Randolph'])], 1):
        congress, van = rows['Congress'][i-1], rows['Van Buren'][i]
        start = [round(.8*a+.2*b, 2) for a, b in zip(congress, van)]
        stem = [start] + [rows[s][i] for s in ('Van Buren', 'Jackson', 'Adams', 'Monroe', 'Madison')]
        east = [rows[s][i+1] for s in ['Madison']+turn]
        west = [rows[s][i] for s in reversed(turn)]
        railway(key+'_cable', label, stem+east+west+stem[::-1], 'cable',
                'Surface cable route from the 1893 guide. Street sequence documented. '
                'Track spacing, curves, car designs and choice of trailers are illustrative.',
                trailer_count=1 if key == 'state' else 2,
                trailer_destination='ARCHER AVE.' if key == 'state' else 'JACKSON PARK')

    traces = json.loads(TRACES.read_text(encoding='utf-8'))
    crest = next(f for f in traces['features'] if f['id'] == 'lake_park_pilot_rail_crest_edge')
    path = [[round(e-20, 2), n] for e, n in crest['geometry']['coordinates']]
    railway('ic', 'Illinois Central lakefront tracks', path, 'rail',
            'Representative pair set inland of the mapped Lake Park embankment. '
            'Track count and exact centre lines unresolved.')
    return sites
