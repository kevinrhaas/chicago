"""Geometric checks for the fair's reconstructed pavement bends."""
from math import dist, hypot
from shapely.geometry import LineString, Point
from fair_walks import ROOT, read, round_bends, rounded_forks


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
    test_forks()
    test_survey()
