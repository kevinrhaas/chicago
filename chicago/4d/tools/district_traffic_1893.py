#!/usr/bin/env python3
"""The wagons, street cars and trains of the outlying 1893 districts, in each plan's own metres.

build_district_contexts_1893.py writes what these return as `district.traffic`; the scene reads it in
js/district-traffic-1893.js. Rounds are street centrelines walked at a distance to the right, so
traffic keeps to the right, with the corners rounded. What is known and what is chosen is told in
docs/LIBERTIES.md, L-1893-district-transport-4935, and in the districts' README.
"""
from math import atan2, ceil, cos, hypot, sin, tan

LIBERTY = 'L-1893-district-transport-4935'
DRIVERS = {'driver': {'asset_id': 'anonymous_working_driver_1904'},
           'conductor': {'asset_id': 'glessner_john_j_1904', 'dress_of': ['pa1904_corwith_charles_r', 'pa1904_jones_fernando', 'pa1904_mcbean_a_j_f']},
           'liberty': LIBERTY}

# measures in metres, in the names horse-railway-1871.js reads; driver's seat top is box_m
BUGGY = {'kind': 'buggy', 'word': 'a buggy', 'body_m': 1.75, 'body_z_m': -.05, 'width_m': .78, 'floor_m': .8, 'eaves_m': 1.9, 'roof_m': 2.34, 'box_m': 1.24, 'box_z_m': -.12,
         'dash_z_m': .84, 'driver_x_m': -.14, 'wheel_d_m': [.98, 1.12], 'wheelbase_m': 1.6, 'track_m': 1.42, 'speed_m_s': 2.9, 'dwell_s': 20, 'horses': 1, 'shafts': True,
         'horse_ahead_m': 2.85, 'horse_half_spacing_m': .36}
DELIVERY = {'kind': 'delivery', 'word': 'a delivery wagon', 'body_m': 2.5, 'body_z_m': -.3, 'width_m': 1.3, 'floor_m': .84, 'eaves_m': 2.42, 'roof_m': 2.66, 'box_m': 1.36, 'box_z_m': .7,
            'dash_z_m': 1.24, 'driver_x_m': -.22, 'wheel_d_m': [.92, 1.16], 'wheelbase_m': 1.95, 'track_m': 1.5, 'speed_m_s': 2.6, 'dwell_s': 26, 'horses': 1, 'shafts': True,
            'horse_ahead_m': 3.35, 'horse_half_spacing_m': .36}
VAN = {**DELIVERY, 'kind': 'van', 'word': 'a packer’s wagon', 'body_m': 3.3, 'body_z_m': -.5, 'width_m': 1.42, 'eaves_m': 2.5, 'roof_m': 2.76, 'box_z_m': .92, 'dash_z_m': 1.46, 'wheelbase_m': 2.3,
       'speed_m_s': 2.3, 'horses': 2, 'shafts': False, 'horse_ahead_m': 3.95}
WAGON = {'kind': 'wagon', 'word': 'a farm wagon', 'body_m': 3.1, 'body_z_m': 0, 'width_m': 1.06, 'floor_m': .88, 'eaves_m': 1.34, 'roof_m': 1.34, 'box_m': 1.66, 'box_z_m': .82,
         'dash_z_m': 1.52, 'driver_x_m': -.2, 'wheel_d_m': [1.08, 1.3], 'wheelbase_m': 2.3, 'track_m': 1.5, 'speed_m_s': 2.3, 'dwell_s': 26, 'horses': 2, 'horse_ahead_m': 4.05,
         'horse_half_spacing_m': .36}
CARRIAGE = {'kind': 'carriage', 'word': 'a carriage', 'body_m': 1.85, 'body_z_m': -.42, 'width_m': 1.4, 'floor_m': .62, 'eaves_m': 1.78, 'roof_m': 1.9, 'box_m': 1.62, 'box_z_m': .74,
            'dash_z_m': 1.42, 'wheel_d_m': [.86, 1.18], 'wheelbase_m': 2.15, 'track_m': 1.5, 'windows': 3, 'speed_m_s': 2.9, 'dwell_s': 20, 'horses': 2, 'horse_ahead_m': 3.95,
            'horse_half_spacing_m': .36}
PAINT = {
    'buggy': {'buggy': ('#1f1d1c', '#1f1d1c', '#3a1a17')},
    'delivery': {'delivery_green': ('#d9cfae', '#2f4634', '#7c2c1d'), 'delivery_red': ('#cfc19a', '#6c2a20', '#2a211b'), 'delivery_blue': ('#d6d0bd', '#2c3f55', '#8a6a33')},
    'van': {'packer_cream': ('#dcd2b4', '#7a2f22', '#2e2a24'), 'packer_green': ('#cfc8ae', '#33503c', '#2a2620')},
    'wagon': {'farm_green': ('#4c6045', '#4c6045', '#7e3424'), 'farm_blue': ('#4a5c68', '#4a5c68', '#7a3a26')},
    'carriage': {'carriage_dark': ('#1b1e24', '#1c2636', '#121315'), 'carriage_wine': ('#1d1a1a', '#4a1d22', '#131111'), 'carriage_green': ('#1a1f1b', '#22382b', '#121412')},
}


def unit(a, b):
    l = hypot(b[0]-a[0], b[1]-a[1])
    return (b[0]-a[0])/l, (b[1]-a[1])/l


def rounded(points, radii, step=.9):
    """A closed line with each corner turned at its radius, or as wide as its legs allow."""
    out, n = [], len(points)
    for i, p in enumerate(points):
        a, b = unit(points[i-1], p), unit(p, points[(i+1) % n])
        turn = atan2(a[0]*b[1]-a[1]*b[0], a[0]*b[0]+a[1]*b[1])
        if abs(turn) < .02:
            out.append(p)
            continue
        room = .5*min(hypot(p[0]-points[i-1][0], p[1]-points[i-1][1]), hypot(points[(i+1) % n][0]-p[0], points[(i+1) % n][1]-p[1]))
        cut = min(radii[i]*abs(tan(turn/2)), room)
        r, side = cut/abs(tan(turn/2)), 1 if turn > 0 else -1
        start = (p[0]-a[0]*cut, p[1]-a[1]*cut)
        centre = (start[0]-a[1]*r*side, start[1]+a[0]*r*side)
        k = max(2, ceil(abs(turn)*r/step))
        for j in range(k+1):
            t = turn*j/k
            x, y = start[0]-centre[0], start[1]-centre[1]
            out.append((centre[0]+x*cos(t)-y*sin(t), centre[1]+x*sin(t)+y*cos(t)))
    return out


def circuit(legs, right=3.6, left=7.5):
    """A round of streets: [(corner u, v, distance to the right of the leg that leaves it)], turned at the corners."""
    n, lines = len(legs), []
    for i, (u, v, off) in enumerate(legs):
        d = unit((u, v), legs[(i+1) % n][:2])
        lines.append(((u+d[1]*off, v-d[0]*off), d))
    points, radii = [], []
    for i in range(n):
        (p, a), (q, b) = lines[i-1], lines[i]
        cross = a[0]*b[1]-a[1]*b[0]
        t = ((q[0]-p[0])*b[1]-(q[1]-p[1])*b[0])/cross
        points.append((p[0]+a[0]*t, p[1]+a[1]*t))
        radii.append(left if cross > 0 else right)
    return rounded(points, radii)


def along(points):
    out = [0]
    for a, b in zip(points, [*points[1:], points[0]]):
        out.append(out[-1]+hypot(b[0]-a[0], b[1]-a[1]))
    return out


def near(points, spot):
    """How far round the closed line its nearest place to `spot` lies, with that place."""
    s, best = along(points), None
    for i, a in enumerate(points):
        b = points[(i+1) % len(points)]
        l2 = (b[0]-a[0])**2+(b[1]-a[1])**2 or 1
        t = max(0, min(1, ((spot[0]-a[0])*(b[0]-a[0])+(spot[1]-a[1])*(b[1]-a[1]))/l2))
        p = (a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t)
        d = hypot(p[0]-spot[0], p[1]-spot[1])
        if best is None or d < best[0]:
            best = (d, s[i]+t*(s[i+1]-s[i]), i, p)
    return best[1:]


def run(key, operator, name, points, stand, other, count, spec):
    """One owner's vehicles on a round: it begins at `stand` and waits again at `other`, both on quiet streets."""
    _, i, p = near(points, stand)
    points = [p, *points[i+1:], *points[:i+1]]
    length = along(points)[-1]
    cusp = near(points, other)[0]
    headway = (2*spec['dwell_s']+length/spec['speed_m_s']+2*2.5+4)/count
    return {'id': key, 'operator': operator, 'name': name, 'headway_s': round(headway, 1), 'cusp_m': [0, round(cusp, 2)], 'loop': [[round(u, 2), round(v, 2)] for u, v in points]}


def fleet(spec, runs):
    used = {r['operator'] for r in runs}
    paint = {k: {'livery': dict(zip(('body', 'panel', 'trim'), v)) | {'letter': '#c9b27a'}} for k, v in PAINT[spec['kind']].items() if k in used}
    return {**spec, 'driver_posture': 'bench', 'liberty': LIBERTY, 'proprietors': paint, 'runs': runs}


LOCO = ['loco', 'tender']
VEHICLES = (DELIVERY, BUGGY, WAGON, VAN)


def paced(pace, *specs):
    """Vehicles that share a round keep one pace and one stand, or the quick would all end up behind the slow."""
    return [{**spec, 'speed_m_s': pace, 'dwell_s': 24} for spec in specs]


def englewood_traffic():
    DELIVERY, BUGGY, WAGON = paced(2.6, *VEHICLES[:3])
    w, s, q = 3.84, 2.1, 10.06   # lanes on 63rd and on the quiet streets; 63rd's centreline
    both = circuit([(210, -195.3, s), (210, q, w), (-71.5, q, s), (-71.5, -195.3, s), (-274, -195.3, s), (-274, q, w), (108.4, q, s), (108.4, -195.3, s)])
    west = circuit([(-71.5, -195.3, s), (-71.5, q, w), (-274, q, s), (-274, -195.3, s)])
    east = circuit([(108.4, -195.3, s), (108.4, q, w), (210, q, s), (210, -195.3, s)])
    over = 'Along 63rd Street over the tracks, and back round 64th Street'
    wagons = [
        fleet(DELIVERY, [run('delivery-a', 'delivery_green', over, both, (210, -120), (-170, -195.3), 2, DELIVERY),
                         run('delivery-b', 'delivery_red', over, both, (-274, -90), (150, -195.3), 2, DELIVERY),
                         run('delivery-c', 'delivery_blue', 'The west blocks', west, (-170, -195.3), (-274, -60), 1, DELIVERY)]),
        fleet(BUGGY, [run('buggy-a', 'buggy', over, both, (-71.5, -90), (108.4, -90), 2, BUGGY), run('buggy-b', 'buggy', 'The east blocks', east, (160, -195.3), (108.4, -60), 1, BUGGY)]),
        fleet(WAGON, [run('farm-a', 'farm_green', over, both, (108.4, -140), (-71.5, -130), 1, WAGON)]),
    ]
    tracks, poles = (q-1.6, q+1.6), [u for u in range(-673, 680, 38)]
    motor = {'kind': 'street', 'consist': ['motor', 'trailer'], 'speed_m_s': 5.2, 'accel_m_s2': .7, 'brake_m_s2': .9, 'from_min': 330, 'to_min': 1430, 'every_s': 300}
    ccr = {'name': 'Chicago City Railway', 'board': 'CHICAGO CITY RAILWAY', 'ink': '#2a211b', 'livery': {'coach': '#5c2a1e', 'loco': '#5c2a1e', 'freight': '#5c2a1e'}}
    stops = lambda *us: [{'s': 1500+u, 'dwell_s': d} for u, d in us]
    street = {
        'liberty': LIBERTY, 'stock_kinds': ['motor', 'trailer'],
        'rails': [[[-1500, v], [-258, v], [354, v], [1500, v]] for v in tracks],
        'ways': {'east': [[-1500, tracks[0]], [1500, tracks[0]]], 'west': [[1500, tracks[1]], [-1500, tracks[1]]]},
        'roads': [{'id': 'ccr_367', 'initials': '367', **ccr}, {'id': 'ccr', 'initials': '', **ccr}],
        'through': [{'id': 'east', 'way': 'east', 'roads': ['ccr_367', 'ccr', 'ccr'], 'stops': stops((-283, 8), (-80, 8), (-3, 12), (200, 8)), **motor},
                    {'id': 'west', 'way': 'west', 'roads': ['ccr', 'ccr', 'ccr_367'], 'stops': stops((-218, 8), (-117, 8), (-27, 12), (63, 8)), **motor, 'from_min': 331.9}],
        'wires': {'v': list(tracks), 'curb_v': [4.1, 16.0], 'poles': [u for u in poles if not 0 < u < 27]},
    }
    steam = {'speed_m_s': 9, 'from_min': 0, 'to_min': 1440}
    roads = [('cei', 'CHICAGO & EASTERN ILLINOIS', 'C. & E. I.', '#4a3a24', '#6b3524'), ('wabash', 'WABASH', 'W. R. R.', '#3a2a22', '#5e3326'), ('erie', 'CHICAGO & ERIE', 'C. & E.', '#5a2a20', '#6a3a25'),
             ('lna', 'LOUISVILLE, NEW ALBANY & CHICAGO', 'L. N. A. & C.', '#5a1f1b', '#70402c')]
    trains = {
        'liberty': LIBERTY, 'stock_kinds': ['loco', 'tender', 'coach', 'baggage', 'box'],
        'ways': {'north': [[14.8, -1500], [14.8, 1500]], 'south': [[10.3, 1500], [10.3, -1500]], 'freight': [[6.2, 1500], [6.2, -1500]]},
        'roads': [{'id': i, 'name': b.title(), 'board': b, 'initials': n, 'fuel': 'coal', 'livery': {'coach': c, 'loco': '#20211f', 'freight': f}} for i, b, n, c, f in roads],
        'through': [{'id': 'north', 'way': 'north', 'kind': 'accommodation', 'roads': ['cei', 'lna', 'wabash', 'erie'], 'consist': [*LOCO, 'baggage', 'coach', 'coach'], 'every_s': 480, 'stops': [{'s': 1497, 'dwell_s': 45}], **steam},
                    {'id': 'south', 'way': 'south', 'kind': 'accommodation', 'roads': ['wabash', 'erie', 'cei', 'lna'], 'consist': [*LOCO, 'baggage', 'coach', 'coach'], 'every_s': 480, 'stops': [{'s': 1610, 'dwell_s': 45}], **steam, 'from_min': 4.2},
                    {'id': 'freight', 'way': 'freight', 'kind': 'freight', 'roads': ['cei', 'erie', 'wabash', 'lna'], 'consist': [*LOCO, *['box']*9], 'every_s': 1440, 'stops': [], **steam, 'speed_m_s': 7, 'from_min': 6}],
    }
    # the strip no vehicle may stand on: from gate to gate across the four main tracks
    crossing = {'c': [12.4, q], 'half': 11, 'wide': 8, 'track_half': 9.6, 'warn_s': 24, 'near_m': 26,
                'gates': [[2.2, 4.0, 5.6, 90], [1.2, 16.1, 5.6, 270], [22.6, 4.0, 5.6, 90], [22.4, 16.1, 5.6, 270]]}
    return {'liberty': LIBERTY, 'note': '63rd Street, 1 July 1893: the Chicago City Railway’s electric cars on two tracks, motor car and closed trailer. That the horse cars had been taken off this far west by July is inferred.',
            'source_ids': ['street_railway_review_1893', 'chicago_street_railway_ordinance_map_1897'], 'area': [-258, -209, 354, 196], 'rail_lift_m': .2, 'crew': DRIVERS,
            'hours': {'service_hours': [5.5, 23]}, 'wagons': wagons, 'street_railway': street, 'trains': trains, 'crossing': crossing}


def ashland_traffic():
    a, j, s, q = 3.6, 2.6, 2.1, 10.06
    north = circuit([(15.24, q, a), (15.24, 149.6, s), (-190, 149.6, s), (-190, q, j)])
    south = circuit([(-91.4, -131, s), (-91.4, q, j), (15.24, q, a), (15.24, -131, s)])
    drive = circuit([(15.24, -232, a), (15.24, 251, s), (-190, 251, s), (-190, -232, s)])
    back = circuit([(15.24, 251, a), (15.24, -232, s), (222, -232, s), (222, 251, s)])
    up, blocks = 'Up and down Ashland Boulevard', 'Ashland Boulevard and Jackson Boulevard'
    wagons = [
        fleet(CARRIAGE, [run('carriage-a', 'carriage_dark', up, drive, (-190, 20), (-100, 251), 2, CARRIAGE), run('carriage-b', 'carriage_wine', up, back, (222, 30), (120, -232), 2, CARRIAGE),
                         run('carriage-c', 'carriage_green', blocks, north, (-90, 149.6), (-190, 80), 1, CARRIAGE), run('carriage-d', 'carriage_wine', blocks, south, (-91.4, -70), (-40, -131), 1, CARRIAGE)]),
        fleet(BUGGY, [run('buggy-a', 'buggy', up, drive, (-190, -150), (-60, -232), 1, BUGGY), run('buggy-b', 'buggy', up, back, (222, -120), (130, 251), 1, BUGGY)]),
    ]
    return {'liberty': LIBERTY, 'note': 'Carriages only. No source read puts a street railway on Ashland Boulevard.', 'area': [-162, -152, 162, 166], 'rail_lift_m': 0, 'crew': DRIVERS,
            'hours': {'service_hours': [6, 23]}, 'wagons': wagons}


def north_side_traffic():
    DELIVERY, BUGGY, WAGON = paced(2.5, *VEHICLES[:3])
    c, d, k, m, i, n, a = -111.25, 12.19, -101.16, -11.28, 77.69, 166.68, 3.4
    court = circuit([(d, m, a), (d, i, a), (c, i, a), (c, m, a)])
    south = circuit([(c, m, a), (c, k, a), (d, k, a), (d, m, a)])
    long = circuit([(d, k, a), (d, n, a), (c, n, a), (c, k, a)])
    east = circuit([(d, i, a), (d, m, a), (151, m, a), (151, i, a)])
    wagons = [
        fleet(DELIVERY, [run('delivery-a', 'delivery_green', 'Dearborn Avenue and Clark Street', long, (-50, k), (-50, n), 2, DELIVERY), run('delivery-b', 'delivery_red', 'Round the county’s block', court, (-60, i), (c, 30), 1, DELIVERY),
                         run('delivery-c', 'delivery_blue', 'Michigan Street to State', east, (80, i), (80, m), 1, DELIVERY)]),
        fleet(WAGON, [run('farm-a', 'farm_green', 'Kinzie and Michigan streets', south, (-50, k), (c, -55), 1, WAGON)]),
        fleet(BUGGY, [run('buggy-a', 'buggy', 'Dearborn Avenue and Clark Street', long, (c, 120), (d, -60), 1, BUGGY), run('buggy-b', 'buggy', 'Michigan Street to State', east, (151, 30), (60, m), 1, BUGGY)]),
    ]
    return {'liberty': 'L-1893-north-side-4958', 'note': 'Wagons and buggies only. The cable cars of Clark Street are not drawn yet.', 'area': [-225, -115, 141, 180], 'rail_lift_m': 0, 'crew': DRIVERS,
            'hours': {'service_hours': [5.5, 23]}, 'wagons': wagons}


def yards_traffic():
    WAGON, VAN, BUGGY = paced(2.3, VEHICLES[2], VEHICLES[3], VEHICLES[1])
    # in by Exchange Avenue through the gate's main arch, round before the Exchange and out again; the round
    # closes by the next streets south and east of Halsted
    gate = 1.25
    points = [(223.6, -205.9, 4), (223.6, .6, 7), (26, .6, 30), (10, gate, 30), (-128, gate, 20), (-141, 9.4, 8), (-154.5, 9.4, 5), (-154.5, -gate, 5), (-120, -gate, 20), (10, -gate, 30), (26, -4.6, 30),
              (205, -4.6, 30), (222, -6.8, 30), (340.9, -6.8, 4), (340.9, -205.9, 4)]
    loop = rounded([p[:2] for p in points], [p[2] for p in points])
    name = 'Exchange Avenue, through the gate to the Exchange and back'
    wagons = [
        fleet(WAGON, [run('drover-a', 'farm_green', name, loop, (341, -120), (223.6, -110), 2, WAGON), run('drover-b', 'farm_blue', name, loop, (300, -205.9), (223.6, -60), 1, WAGON)]),
        fleet(VAN, [run('packer-a', 'packer_cream', name, loop, (341, -60), (280, -205.9), 2, VAN), run('packer-b', 'packer_green', name, loop, (223.6, -150), (341, -160), 1, VAN)]),
        fleet(BUGGY, [run('buggy-a', 'buggy', name, loop, (250, -205.9), (341, -30), 2, BUGGY)]),
    ]
    line = [(-4, -120), (1.5, -100), (4, -85), (4.6, -60), (4.6, -10), (5.2, 8), (7, 25), (10.6, 50), (17, 75), (26, 100), (38, 125), (52, 150), (67, 177)]
    trains = {
        'liberty': LIBERTY, 'stock_kinds': ['loco', 'tender', 'stockcar'],
        'roads': [{'id': 'yards', 'name': 'Union Stock Yard and Transit Company', 'board': 'UNION STOCK YARD & TRANSIT CO.', 'initials': '', 'fuel': 'coal', 'livery': {'coach': '#5e3a26', 'loco': '#20211f', 'freight': '#7a4a30'}}],
        # drawn up a car's length at a time beside the shipping pens, never so far back as Exchange Avenue
        'locals': [{'id': 'cattle', 'road': 'yards', 'name': 'a cattle train at the shipping pens', 'line': [list(p) for p in line], 'consist': [*LOCO, *['stockcar']*8], 'a_s': 234, 'b_s': 295,
                    'dwell_s': 75, 'phase_s': 40, 'speed_m_s': 1.4}],
    }
    return {'liberty': LIBERTY, 'note': 'Drovers’ and packers’ wagons on Exchange Avenue, and a cattle train drawn up at the shipping pens.', 'source_ids': ['rascher_1891_stock_yards_atlas'], 'area': [-655, -345, 258, 205], 'rail_lift_m': .09, 'crew': DRIVERS,
            'hours': {'service_hours': [5, 21]}, 'wagons': wagons, 'trains': trains}
