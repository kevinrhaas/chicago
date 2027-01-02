#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Every 1893 fair walk ends somewhere (T-4406).

Kevin, 2026-12-18: walks "running parallel but ending" on lawn and stairs that
meet "ordinary grass". A walk end must meet another walk or court, a building,
or a bridge deck within REACH_M. The only ends allowed to stop short are listed
below with their reason: gates in the fence (their outside approaches belong to
T-4408), paths that start at an Intramural or building stair (the stair is a
deck the renderer builds, not a trace), two boat landings and the Ice Railway's ramp.
"""
import json, math, re, sys
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
TRACES = APP / 'data/traces/fairgrounds/1893'
REACH_M = 3.5
FENCE = {  # T-4408: the gate approaches stop at the fence until the streets outside are drawn
    'West subway entrance approach from 60th Street', 'West subway entrance approach from 59th Street',
    'South entrance by the bonded warehouse', 'Northern pier entrance', 'East viaduct alignment',
    'Woodlawn viaduct alignment', 'South entrance passage at Irish Industries',
    'Cottage Grove entrance to the Midway', 'North entrance', 'Service quarter link',
    'Sixty-second Street approach', 'Midway auxiliary entrance'}
LANDINGS = {'Inlet landing walk', 'Fisheries southern landing',  # end at a boat landing stage
            'Ice Railway entrance'}  # ends at the ride's own ramp (midway-rides-1893.js)
STAIR = re.compile(r'stair path')


def seg_d(p, a, b):
    dx, dy = b[0]-a[0], b[1]-a[1]
    L = dx*dx + dy*dy
    t = 0 if L == 0 else max(0, min(1, ((p[0]-a[0])*dx + (p[1]-a[1])*dy) / L))
    return math.hypot(p[0]-a[0]-t*dx, p[1]-a[1]-t*dy)


def inside(p, poly):
    c = False
    for i in range(len(poly)):
        a, b = poly[i], poly[(i+1) % len(poly)]
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1]) + a[0]:
            c = not c
    return c


def poly_d(p, poly):
    return 0 if inside(p, poly) else min(seg_d(p, poly[i], poly[(i+1) % len(poly)]) for i in range(len(poly)))


def main():
    walks = [f for d in ('honor', 'north', 'midway')
             for f in json.loads((TRACES / f'{d}-walks.json').read_text())['features']]
    ctx = json.loads((APP / 'data/context/1893.json').read_text())
    parts = [p['pts'] for d in ctx['fair_districts'] for b in d['buildings'] for p in b['parts']]
    parts += [p['pts'] for p in ctx['fair_landmark']['footprints']]
    src = ''.join((APP / f'renderers/web/js/{m}.js').read_text() for m in ('fair-crossings-1893', 'island-crossings-1893'))
    decks = [(list(map(float, m.group(1, 2))), list(map(float, m.group(3, 4))), float(m.group(5))/2)
             for m in re.finditer(r'a: \[([-\d.]+), ?([-\d.]+)\], b: \[([-\d.]+), ?([-\d.]+)\][^}]*?width: ([\d.]+)', src, re.S)]
    assert any(abs(a[0]-5248.667) < .01 for a, _, _ in decks), 'the South Inlet bridge is missing'
    loose, ends = [], 0
    for w in walks:
        line = w.get('line')
        if not line:
            continue
        hw = float(w.get('width_m', 4)) / 2
        for k, end in ((0, line[0]), (-1, line[-1])):
            ends += 1
            if w['name'] in FENCE or w['name'] in LANDINGS or (k == 0 and STAIR.search(w['name'])):
                continue
            gaps = []
            for o in walks:
                if o is w:
                    continue
                if o.get('line'):
                    L = o['line']
                    gaps.append(min(seg_d(end, L[i], L[i+1]) for i in range(len(L)-1)) - float(o.get('width_m', 4))/2)
                elif o.get('polygon'):
                    gaps.append(poly_d(end, o['polygon']))
            gaps += [poly_d(end, p) for p in parts]
            gaps += [seg_d(end, a, b) - half for a, b, half in decks]
            gap = min(gaps) - hw
            if gap > REACH_M:
                loose.append(f"{w['name']} ends {gap:.1f} m from any walk, building or bridge at {end}")
    for line in loose:
        print('FAIL', line)
    if loose:
        sys.exit(1)
    print(f'1893 walk ends: {ends} ends, each meets a walk, building or bridge within {REACH_M} m '
          f'or is a listed gate, landing or stair path')


if __name__ == '__main__':
    main()
