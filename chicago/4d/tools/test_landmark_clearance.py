"""Keep the footprint shortcut equivalent to testing each street in source order."""
import math
import unittest
from types import SimpleNamespace

from build_landmarks import Grid1904, Plan, edge_points, seg_dist


class LandmarkClearanceTest(unittest.TestCase):
    def check_first_hit(self, lines, width, footprint):
        expected = next((i for i, (a, b) in enumerate(lines)
                         if any(seg_dist(p, a, b) < width for p in edge_points(footprint))), None)
        plan = SimpleNamespace(segs=[(a, b, False, width, width) for a, b in lines])
        grid = SimpleNamespace(lines=[(a, b, i) for i, (a, b) in enumerate(lines)], half=width)
        self.assertEqual(Plan.on_carriageway(plan, footprint), lines[expected] if expected is not None else None)
        self.assertEqual(Grid1904.on_carriageway(grid, footprint), expected)

    def test_rounded_endpoint_and_source_order(self):
        a, b, width = -9151.280048410783, 8354.988781294496, 11.303579846959327
        endpoint = math.nextafter(b + width, math.inf)
        self.assertLess(seg_dist((endpoint, 0), (a, 0), (b, 0)), width)
        for sign in (-1, 1):
            for north_south in (False, True):
                def point(value):
                    return (0, sign * value) if north_south else (sign * value, 0)
                for p in (math.nextafter(endpoint, -math.inf), endpoint, math.nextafter(endpoint, math.inf)):
                    lines = [(point(a), point(b)), (point(p), point(p))]
                    self.check_first_hit(lines, width, [point(p)])
                    self.check_first_hit(lines[::-1], width, [point(p)])

    def test_width_boundaries_and_empty_streets(self):
        self.check_first_hit([], 1, [])
        for distance in (math.nextafter(1, 0), 1, math.nextafter(1, math.inf)):
            self.check_first_hit([((0, 0), (0, 0))], 1, [(0, distance)])

    def test_footprint_samples_and_centre(self):
        square = [(-10, -10), (-10, 10), (10, 10), (10, -10)]
        for lines in ([((0, 0), (0, 0))], [((0, 10), (1, 10))], [((11, 11), (13, 13))]):
            self.check_first_hit(lines, 1, square)


if __name__ == '__main__':
    unittest.main()
