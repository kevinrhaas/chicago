"""Street junctions from Congress to Sixteenth on July 1, 1893.

Greeley-Carlson volume 1, sections 9, 11 and 13, controls which streets
join. The name-bearing 1871 survey supplies the intervening junctions.
See docs/RESEARCH/worlds-fairs/1893/downtown/SOUTH-STREETS.md.
"""
from itertools import pairwise

SOUTH_SOURCES = [
    'greeley_carlson_1891_92_volume_1', 'rm_1892_chicago_ne',
    'rand_mcnally_1893_downtown_views', 'mitchell_1870_chicago_map',
    'edwards_chicago_directory_1871',
]

# Local east and north at State and Wabash, then north at Michigan.
# The last avenue already has a continuous 1893 carriageway. Project
# onto that line instead of doubling the pavement. The 1871 Sixteenth
# crossing at Michigan is its southern endpoint.
_JUNCTIONS = {
    'Hubbard': ((850.5, -1519.5), (983.3, -1516.7), -1513.8),
    'Peck': ((852.8, -1662.2), (984.6, -1659.4), -1656.3),
    'Eldridge': ((854.4, -1803.6), (986.1, -1802.1), -1798.8),
    'Harmon': ((855.6, -1947.7), (987.7, -1944.8), -1941.4),
    'Twelfth': ((858.1, -2150.0), (990.0, -2149.0), -2147.3),
    'Thirteenth': ((859.7, -2335.6), (991.4, -2334.5), -2332.8),
    'Fourteenth': ((861.6, -2523.3), (993.8, -2522.5), -2518.8),
    'Sixteenth': ((865.2, -2953.4), (998.0, -2951.0), -2949.8),
}


def _on_michigan(batches, north):
    (row,) = [row for batch in batches for row in batch['rows'] if row[4] == 'prairie_michigan']
    e, n, end_e, end_n = row[:4]
    if not end_n <= north <= n:
        raise ValueError('Junction beyond the registered Michigan Avenue drive')
    return round(e + (end_e-e) * (north-n) / (end_n-n), 2), north


def south_nodes(batches):
    """Cross street keys run north to south, then avenue keys west to east."""
    congress = {}
    for street in ('State', 'Wabash', 'Michigan'):
        key = street.lower() + '_van_buren_congress_join'
        (row,) = [r for b in batches for r in b['rows'] if r[4] == key]
        congress[street] = tuple(row[2:4])

    def node(state, wabash, north):
        return {'State': state, 'Wabash': wabash, 'Michigan': _on_michigan(batches, north)}

    # Congress–Harrison spacing of about 110 pixels at 1.4 m/px on the
    # registered Rand NE sheet. Keep the elevated terminal and the whole
    # Harrison right of way on different sides of the south curb.
    grid = {'Congress': congress,
            'Harrison': node((848.2, round(congress['State'][1]-154, 2)),
                             (981.8, round(congress['Wabash'][1]-154, 2)),
                             round(congress['Michigan'][1]-154, 2))}
    grid.update({street: node(*controls) for street, controls in _JUNCTIONS.items()})
    return grid


def south_streets(streets, batches):
    """Return only new street strips, joined to the downtown and Prairie sets."""
    nodes = south_nodes(batches)
    controls = {f['id']: tuple(f['geometry']['coordinates'][-1]) for f in streets['features']}
    for name, node in nodes['Congress'].items():
        if node != controls[name.lower() + '_van_buren_congress_join']:
            raise ValueError(f'Southern approach no longer joins {name} at Congress')
    routes = {name: [cross[avenue] for cross in nodes.values()]
              for avenue, name in [('State', 'State Street'), ('Wabash', 'Wabash Avenue')]}
    # Indiana's northern limit is above Fourteenth on plate 13. Stop at
    # Fourteenth to leave the pump works and station approach unresolved.
    (indiana,) = [tuple(r[:2]) for b in batches for r in b['rows']
                  if r[4] == 'prairie_e16th' and tuple(r[:2]) != nodes['Sixteenth']['Michigan']]
    routes['Indiana Avenue'] = [(1265.6, -2516.9), indiana]
    crossings, end_streets = {}, {}
    for key, junction in nodes.items():
        if key == 'Congress':
            continue
        name = key + (' Court' if key in ('Hubbard', 'Peck', 'Eldridge', 'Harmon') else ' Street')
        if key == 'Sixteenth':
            name = 'East Sixteenth Street'
        group = end_streets if key in ('Twelfth', 'Sixteenth') else crossings
        group[name] = list(junction.values())
    # Truncate Twelfth, Thirteenth and Lake Park Place on the landward
    # side of the IC terminal, before the tracks or baggage court.
    end_streets['Twelfth Street'].append((1215.0, -2146.0))
    crossings['Thirteenth Street'].append((1191.3, -2332.0))
    crossings['Fourteenth Street'].append(routes['Indiana Avenue'][0])
    crossings['Lake Park Place'] = [_on_michigan(batches, -2050.0), (1255.0, -2048.0)]

    result = []
    for name, group, width, color, height in [
        ('avenues', routes, 12.0, '#807c73', .06),
        ('crossings', crossings, 10.5, '#948772', .05),
        ('end_streets', end_streets, 9.0, '#948772', .05),
    ]:
        rows = []
        for label, line in group.items():
            key = label.removeprefix('East ').rsplit(' ', 1)[0].lower().replace(' ', '_')
            for a, b in pairwise(line):
                rows.append([*a, *b, 'south_'+key, label])
        result.append(dict(id='south_'+name, map_street=True, width_m=width, color=color,
                           lift_m=height, width_confidence='reconstructed', rows=rows,
                           width_note='Estimated carriageway on the mapped approaches south of Congress.'))
    return result
