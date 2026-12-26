"""Occupied ground behind the Midway fronts. See MIDWAY-LOTS.md for the plan readings.

Local metres, rounded well inside the registered boundaries. These are areas of
wear, not new paths for the router or inferred solid building footprints.
"""
from shapely.geometry import LineString, box
from shapely.ops import unary_union


def service_verges():
    # Keep a metre of turf for the service pails in fair-verges-1893.js.
    # The route audit checks their centres and rotated corners in both tiers.
    for e, n in ((3266.43, -11047.55),  # Street in Cairo
                 (3429.33, -11055.30),  # German Village
                 (3704.39, -11058.30),  # Javanese Village
                 (4073.64, -11161.49)):  # Irish Industries passage kiosk
        yield box(e - .5, n - .5, e + .5, n + .5)


def midway_yards():
    def track(width, *points):
        return LineString(points).buffer(width / 2, cap_style='square', join_style='bevel')

    # Western nursery. Beds flank a cross aisle in each half, leaving the
    # grass plots along the promenade and the Cottage Grove entrance clear.
    for n in (-11059, -11160):
        yield track(3, (2641, n), (2739, n))
        yield track(4, (2705, n), (2705, -11110))
        yield track(2, (2680, n - 21), (2680, n + 21))

    # Each yard has its own depth. Keep turf around the balloon and a clear
    # run down to its deck from the opening between the two board fences.
    yield box(2779, -11091, 2836, -11046)
    yield track(5, (2800, -11105), (2800, -11039), (2832, -11039))
    yield box(2845, -11073, 2882, -11042)
    yield track(4, (2922.5, -11102), (2922.5, -11061), (2935, -11049))
    yield track(4, (2922.5, -11062), (2911, -11047), (2911, -11034))
    yield box(2909, -11073, 2935, -11051)
    yield box(3005, -11089, 3044, -11049)
    yield track(4, (3024, -11104), (3024, -11040))
    yield box(2838, -11173, 2877, -11142)
    yield box(2884, -11177, 2922, -11147)
    yield track(5, (2877, -11129), (2877, -11167), (2898, -11170))
    # Vienna's courts, the stands south of the wheel and the ice track.
    yield box(2933, -11170, 3072, -11134)
    yield box(3087, -11178, 3112, -11143)
    yield track(5, (3113, -11133), (3113, -11162), (3239, -11162))
    yield box(3117, -11184, 3241, -11165)
    yield box(3098, -11087, 3171, -11054)
    yield box(3193, -11065, 3355, -11034)
    # Plate 98: do not join the grass plots at the tower and viaduct to
    # the walk. Inside the German village the long court is interrupted
    # by trees; retain two planted islands beside the crossing.
    yield box(3314, -11179, 3352, -11159)
    yield box(3394, -11084, 3606, -11042).difference(unary_union([
        box(3492, -11076, 3512, -11060), box(3534, -11074, 3562, -11058)]))
    yield box(3394, -11171, 3506, -11130)
    yield track(5, (3520, -11122), (3520, -11170), (3563, -11170))
    # Separate courts on both sides of the Java entrance. The gate
    # paths and the traversable gap in the south range already exist.
    yield box(3626, -11076, 3752, -11028)
    yield box(3652, -11171, 3750, -11143)
    yield track(6, (3700, -11124), (3700, -11164))
    yield track(4, (3789, -11041), (3833, -11036), (3849, -11043))
    yield box(3792, -11179, 3839, -11162)
    yield box(3853, -11168, 3892, -11137)
    yield track(4, (3892, -11125), (3886, -11174), (3850, -11174))
    # Ticket yards on both sides of the Illinois Central. Stay off the
    # embankment and the two subways. These are approaches, not stands.
    yield track(6, (3921, -11037), (3944, -11038), (3936, -11082), (3910, -11082))
    yield track(5, (3919, -11136), (3940, -11136), (3934, -11174), (3916, -11174))
    yield track(5, (4055, -11075), (4060, -11037), (4088, -11037))
    yield track(5, (4042, -11131), (4036, -11164), (4074, -11164))
    yield box(4121, -11053, 4160, -11030)
    yield box(4086, -11179, 4151, -11154)
