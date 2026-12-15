"""T-4272. Sparse survivors on the near South Side. See PARKWAYS.md."""
from math import dist
from shapely.geometry import LineString, Point

SOURCES = {
    'picturesque_chicago_1892_prairie_avenue', 'chicagology_2115_armour_photo',
    'chicagology_donnelley_aerial_1935', 'aic_reed_prairie_1820_1941',
    'chicagology_field_school_prairie',
}

# Use the earlier grid's along-street distances, not its full tree cover.
# Heights and station choices are estimates, including the gaps between them.
# The 1935 view shows scattered crowns on and near East 21st. Reed's later
# view is largely open beside Glessner and Keith. Do not repopulate 18th.
STATIONS = (
    # 1905 and 2115 Prairie. Keep the gate intervals open on the east side.
    ('prairie__prairie_calumet_18_20#15', 8.9),
    ('prairie__prairie_calumet_21_22#05', 11.7),
    # At the lot corners and east along East 21st, then by the Calumet yards.
    ('e21st__indiana_prairie_20_21#10', 8.6),
    ('e21st__prairie_calumet_21_22#10', 9.7),
    ('e21st__prairie_calumet_21_22#03', 7.8),
    ('calumet__prairie_calumet_20_21#04', 10.3),
    ('calumet__prairie_calumet_20_21#07', 7.1),
)


def plant(context, earlier, protected, buildings, trees):
    """Keep a full public walk. The old 6.6 m offset falls on today's mesh."""
    streets = next(b for b in context['batches'] if b['id'] == 'streets')
    axes = [LineString((r[:2], r[2:4])) for r in streets['rows'] if r[4].startswith('prairie_grid_')]
    offset = streets['width_m']/2 + 1.9 + 1.1  # public walk plus inner grass verge
    source = {row['id']: row for row in earlier['trees']}
    for key, height in STATIONS:
        station = source[key]
        p = Point(station['e'], station['n'])
        street = min(axes, key=p.distance)
        centre = street.interpolate(street.project(p))
        k = offset/p.distance(centre)
        e, n = (round(a+(b-a)*k, 2) for a, b in zip(centre.coords[0], p.coords[0]))
        point = Point(e, n)
        if (protected.intersects(point) or buildings.query(point, predicate='dwithin', distance=height*.35).size
                or any(dist((e, n), other) < 7 for other in trees)):
            raise ValueError(f'Review clearance at {key}')
        context['fair_furnishings'].append(['deciduous', e, n, height, 0, None, 0, 0])
        trees.append((e, n))
    context['source_ids'] = sorted(set(context['source_ids']) | SOURCES)
