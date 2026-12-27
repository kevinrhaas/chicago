"""Geometric checks for the fair's reconstructed pavement bends."""
from math import dist, hypot
from shapely.geometry import LineString, Point, Polygon
from fair_walks import ROOT, read, drive_curbs, road_plans, round_bends, rounded_forks


def test_viewing_positions():
    """T-4461. Leave the viewer room to stop, with the paving still reaching the wall."""
    walks = {f['name']: f for district in ('burnham', 'lagoon', 'south')
             for f in read(ROOT/'data/traces/fairgrounds/1933'/f'{district}-walks.json')['features']}
    buildings = {b['id']: b for district in read(ROOT/'data/context/1933.json')['fair_districts']
                 for b in district['buildings']}
    # The end facing the exhibit can be the first vertex of the surveyed line.
    stops = [
        ('Administration rear walk', -1, 'administration_1933'),
        ('Temple and press club promenade', -1, 'press_publishers_club'),
        ('Science Bridge and Sky Ride transfer', -1, 'sky_ride_1933'),
        ('Edison Memorial south walk', -1, 'edison_memorial'),
        ('Western sample house approach', -1, 'sample_residence_d'),
        ('Home Planning Hall terrace spur', 0, 'home_planning_hall'),
        ('Viaduct crossing to General Motors', -1, 'general_motors'),
        ('Air Show side passage', -1, 'air_show'),
        ('Air Show crossing', 0, 'air_show'),
        ('Travel and Transport gallery terrace', -1, 'travel_and_transport'),
        ('Travel and Transport north garden approach', -1, 'travel_and_transport'),
    ]
    for name, end, building in stops:
        walk = walks[name]
        stop = Point(walk['line'][end])
        distance = min(stop.distance(Polygon(p['pts'])) for p in buildings[building]['parts']
                       if not p.get('base_m') and not p.get('walkable'))
        # Leave the full 19 cm arrival tolerance outside the facing limit.
        # The rounded cap must also overlap the 1.8 m apron past its 42 cm curb.
        assert 2.5 + .19 <= distance <= walk['width_m']/2 + 1.8 - .42, (name, distance)
    assert walks['Temple and press club promenade']['line'][-1] == walks['Press club terrace walk']['line'][0]


def test_tangents():
    for sign in [1, -1]:
        # A 90-degree bend with room for a 5 m radius and straight ends.
        pts = round_bends([(0, 0), (20, 0), (20, sign*20)], 8, 5)
        assert len(pts) >= 12
        assert dist(pts[1], (15, 0)) < 1e-9
        assert dist(pts[-2], (20, sign*5)) < 1e-9
        for x, y in pts[1:-1]:
            assert abs(hypot(x-15, y-sign*5)-5) < 1e-9
    tight = [(0, 0), (1, 0), (1, 1)]
    assert tight == round_bends(tight, 6, 8)


def test_forks():
    west = LineString([(-9, 0), (9, 0)]).buffer(2)
    north = LineString([(0, 0), (0, 9)]).buffer(2)
    returns = list(rounded_forks([west, north]))
    assert any(r.contains(Point(2.2, 2.2)) for r in returns)
    assert any(r.contains(Point(-2.2, 2.2)) for r in returns)
    parallel = LineString([(-9, 5), (9, 5)]).buffer(2)
    assert not list(rounded_forks([west, parallel]))


def test_washrooms():
    # T-4459. The old paving was clipped, but its centerline still crossed the wall.
    source = ROOT / 'data/traces/fairgrounds/1933'
    path, = (f for f in read(source/'lagoon-walks.json')['features']
             if f['name'] == 'Midway washrooms approach')
    buildings = {b['id']: b for b in read(source/'lagoon.json')['buildings']}
    width, line = path['width_m'], path['line']
    assert width == 6
    assert (line[0], line[-1]) == ([2163.66, -4375.41], [2133.13, -4385.82])
    curve = round_bends(line, width, path['bend_radius_m'])
    assert len(curve) > len(line)
    trace, rounded = LineString(line), LineString(curve)
    for name in ('scenic_railway_lot_1933', 'midway_games', 'midway_funhouse'):
        for part in buildings[name]['parts']:
            wall = Polygon(part['pts'])
            assert min(trace.distance(wall), rounded.distance(wall)) > width/2, name
    # A visitor using Go to should arrive on the same path, clear of the curb.
    places = {p['id']: p for p in read(ROOT/'data/goto/1933.json')['places']}
    for name in ('midway_washrooms', 'scenic_railway_lot_1933'):
        p = places[name]
        assert rounded.distance(Point(p['e'], p['n'])) < width/2 - 1, name


def test_village_aisle():
    # T-4460. The four-metre path can pinch to 3.87 m between the southern
    # village rows. Its old return used a 1.26 m opening beside the theatre.
    source = ROOT / 'data/traces/fairgrounds/1933'
    walk, = (f for f in read(source/'lagoon-walks.json')['features']
             if f['name'] == 'Lakeside village and rides route')
    village, = (b for d in read(ROOT/'data/context/1933.json')['fair_districts']
                for b in d['buildings'] if b['id'] == 'oriental_village_1933')
    line, width = walk['line'], walk['width_m']
    assert width == 4
    assert (line[0], line[-1]) == ([2234.32, -4296.4], [2277.27, -4335.61])
    curve = LineString(round_bends(line, width, walk['bend_radius_m']))
    assert curve.is_simple and len(curve.coords) > len(line)
    for part in village['parts']:
        wall = Polygon(part['pts'])
        assert curve.distance(wall) > 1.8
        assert LineString(line).distance(wall) > 1.5


def test_drive_curbs():
    """The old square road ends let a triangle of sidewalk through at the exhibit."""
    batch = next(b for b in read(ROOT/'data/context/1933.json')['batches']
                 if b['id'] == 'leif_eriksen')
    runs = batch['curbs_cm']
    assert runs == drive_curbs(batch['rows'], batch['width_m'])
    assert len(runs) == 3  # retain both real breaks
    for run in runs:
        for pair in run:
            assert abs(dist(pair[:2], pair[2:]) / 100 - batch['width_m']) < .02
    plans = list(road_plans(batch))
    assert all(p.is_valid for p in plans)
    assert sum(p.contains(Point(2143, -3819.6).buffer(1.8)) for p in plans) == 1
    assert all(p.disjoint(Point(2127.42, -3806.5).buffer(.17)) for p in plans)
    assert all(p.disjoint(Point(2129.46, -3812).buffer(.17)) for p in plans)


def test_survey():
    changed = set()
    keep_square = {
        'Field Museum perimeter terrace', 'Hall of Science north stair walk',
        'Court of States perimeter', 'Chrysler viewing terrace steps',
        'Pageant audience north aisle', 'Pageant audience south aisle',
    }
    for district in ('burnham', 'lagoon', 'south'):
        survey = read(ROOT/'data/traces/fairgrounds/1933'/f'{district}-walks.json')
        for f in survey['features']:
            if f['name'] in keep_square:
                assert 'bend_radius_m' not in f, f['name']
                keep_square.remove(f['name'])
            if 'bend_radius_m' not in f:
                continue
            width = f['width_m']
            line = f['line']
            pts = round_bends(line, width, f['bend_radius_m'])
            if line[0] == line[-1]:
                assert pts[0] == pts[-1]
            else:
                assert (pts[0], pts[-1]) == (line[0], line[-1])
            curve = LineString(pts)
            # A circle replaces the inscribed polygon and is slightly longer.
            if line[0] == line[-1]:
                assert curve.length <= LineString(line).length * 1.01
                if f['name']=='Aquarium outer walk':
                    for n in [-2119.6, -2150.08]:
                        assert curve.distance(Point(1892.65, n)) > .34
            else:
                assert curve.length <= LineString(line).length + 1e-6
            assert all(curve.distance(Point(p)) < .33*width for p in line), f['name']
            if pts != line:
                changed.add(f['name'])
    assert not keep_square, keep_square
    assert len(changed) >= 128, len(changed)
    assert {'Avenue of Flags', 'General Exhibits western gallery',
            'Electrical Group lagoon promenade', 'Enchanted Island entrance',
            'Flying Turns and Lindy Loop bypass', 'Maya Temple outer circuit'} <= changed
    print(f'{len(changed)} curved walks keep survey corners inside the paving band')


if __name__ == '__main__':
    test_tangents()
    test_viewing_positions()
    test_forks()
    test_washrooms()
    test_village_aisle()
    test_drive_curbs()
    test_survey()
