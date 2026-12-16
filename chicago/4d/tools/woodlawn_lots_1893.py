"""Fit the two later Sanborn surveys to the corresponding 1893 street knots.

Coordinates are measured metres along a street, positive north, then a
positive perpendicular offset into the lot. The Blue Book independently
controls which street numbers the walker may display on July 1.
"""
import csv
from collections import defaultdict
from math import atan2, degrees, hypot

from shapely.geometry import LineString, Point

from fair_districts import ROOT

SURVEY = ROOT / 'docs/RESEARCH/worlds-fairs/1893'
# Intervals reviewed in their entirety, including vacant stretches. Only
# table entries are offered for these faces. Other routes retain their
# representative fronts unless a measured site has already claimed the lot.
INTERVALS = {
    **{(avenue+'_north', side): ('59th_st', '57th_st')
       for avenue in ('woodlawn','kimbark','monroe','madison','washington') for side in 'EW'},
    ('cottage_grove','E'): ('59th_st','57th_st'),
    ('ellis_north','W'): ('59th_st','57th_st'),
    **{('ellis_south', side): ('65th_st_west','60th_st') for side in 'EW'},
    **{('woodlawn_south', side): ('67th_st_west','60th_st') for side in 'EW'},
    **{('oglesby_south', side): ('66th_st_west','60th_st') for side in 'EW'},
    ('sheridan_south','E'): ('66th_st_west','61st_st_west'),
    ('sheridan_south','W'): ('66th_st_west','60th_st'),
    ('madison_south','W'): ('63rd_st','61st_st_west'),
    ('madison_south','E'): ('63rd_st','61st_st_west'),
    ('washington_south','W'): ('61st_st_west','60th_st'),
    ('washington_south','E'): ('61st_st_west','60th_st'),
}


def survey_rows():
    for district in ('north', 'south', 'hyde', 'woodlawn'):
        with (SURVEY / (district+'_lots.csv')).open(encoding='utf-8',newline='') as f:
            yield from csv.DictReader(f)


class StreetSurvey:
    def __init__(self, streets):
        lines = defaultdict(list)
        self.names = {}
        for e,n,x,y,route,name in streets:
            lines[route].append(((e,n),(x,y)))
            self.names[route] = name.split(' north of ')[0].split(' south of ')[0]
        self.axes = {}
        for route, segments in lines.items():
            points = [segments[0][0]] + [s[1] for s in segments]
            if points[0][1] > points[-1][1]:
                points.reverse()
            self.axes[route] = LineString(points)
        self.intervals = {
            key: tuple(self.knot(key[0], cross)[1] for cross in ends)
            for key, ends in INTERVALS.items()
        }

    def knot(self, route, cross):
        # Use the original survey junction on the avenue. The two readings
        # of a crossing may differ by a few metres on the small-scale plan.
        other = self.axes[cross]
        p = min(self.axes[route].coords, key=lambda xy: other.distance(Point(xy)))
        if other.distance(Point(p)) > 10:
            raise ValueError(f'Check the intersection of {route} and {cross}')
        return p

    def surveyed(self, span, north):
        bounds = self.intervals.get((span['route'],span['side']))
        return bounds is not None and bounds[0] <= north <= bounds[1]

    def site(self, row):
        route, side = row['route'], row['side']
        axis = self.axes[route]
        distance = axis.project(Point(self.knot(route, row['cross']))) + float(row['along_m'])
        if side not in ('E','W') or not 0 < distance < axis.length:
            raise ValueError(f"Outside {route}: {row['number']}")
        center = axis.interpolate(distance)
        point = axis.interpolate(distance + .01)
        u, v = point.x-center.x, point.y-center.y
        sign = 1 if side == 'E' else -1
        length = hypot(u,v)
        x, y = sign*v/length, -sign*u/length
        angle = round(degrees(atan2(-x,-y))%360, 4)
        def position(offset, shift=0):
            return (round(center.x+offset*x+shift*y,3), round(center.y+offset*y-shift*x,3))
        return angle, position
