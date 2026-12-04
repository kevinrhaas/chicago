#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""T-3553: no staged figure stands in, or walks through, a building (the owner, 2026-12-04:
people "walking through objects or walls").

A jaunt stop's `stage` (renderers/web/js/jaunt-stage.js) places each castmate at a mark and walks
them along the ways its beats give, in straight lines. Nothing at run time stops a straight line
crossing a house: the stage drives its figures itself. So this reads every stage of every jaunt
telling, follows each castmate from its mark through its walks and placings, and samples the way
every SAMPLE_M against the scene's building footprints (data/sidecars/<scene>/*.json: the
footprint and every rectangle of the draft plan, placed by its placement, compass-rotated). A
sample more than DEEP_M inside a building is a finding, unless the castmate is out of sight
there (hidden, or gone in or come out at a door: a doorway's leaf or step within DOOR_M, from
data/humans/doors_<scene>.json, or the end of a walk that hides them).

    python3 tools/check_stage_walls.py              # report every finding
    python3 tools/check_stage_walls.py --gate       # exit 1 on any finding
    python3 tools/check_stage_walls.py --scene 1904 --jaunt field-and-mrs-caton
"""
import argparse
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SAMPLE_M = 0.25
DEEP_M = 0.3
DOOR_M = 1.4
# A structure that is not a wall to walk into: a monument, a fence line, an open shed's roof.
OPEN_KINDS = re.compile(r'monument|parade|picket|stockade|palisade|_green|_bank|terrace|cemetery|grounds|fence|pump|well|flagpole|privy_pit|yard|garden|lawn|platform|wharf|pier|dock|bridge|ferry|boat|street|walk|square|park', re.I)


def footprints(scene):
    """Every building of the scene as a list of polygons in local E/N."""
    out = []
    for f in sorted((ROOT / 'data' / 'sidecars' / scene).glob('*.json')):
        try:
            d = json.loads(f.read_text())
        except Exception:
            continue
        if not isinstance(d, dict):
            continue
        p = d.get('placement') or {}
        fp = (d.get('footprint') or {}).get('polygon')
        if not isinstance(p, dict) or not fp or not all(isinstance(p.get(k), (int, float)) for k in ('local_e', 'local_n')):
            continue
        sid = d.get('id') or f.stem
        if OPEN_KINDS.search(sid) or OPEN_KINDS.search(str(d.get('archetype') or '')):
            continue
        a = -math.radians(p.get('rotation_deg') or 0)
        ca, sa = math.cos(a), math.sin(a)
        place = lambda u, v: (p['local_e'] + u * ca - v * sa, p['local_n'] + u * sa + v * ca)
        polys = [[place(u, v) for u, v in fp]]
        plan = (((d.get('attributes') or {}).get('draft_plan') or {}).get('value') or {}).get('parts') or []
        for part in plan:
            r = part.get('rect')
            if isinstance(r, list) and len(r) == 4:
                u0, v0, u1, v1 = r
                polys.append([place(u0, v0), place(u1, v0), place(u1, v1), place(u0, v1)])
        out.append((sid, polys))
    return out


def inside_depth(poly, e, n):
    """How far inside `poly` the point is (m); <= 0 outside."""
    inside = False
    j = len(poly) - 1
    for i in range(len(poly)):
        (xi, yi), (xj, yj) = poly[i], poly[j]
        if (yi > n) != (yj > n) and e < (xj - xi) * (n - yi) / ((yj - yi) or 1e-12) + xi:
            inside = not inside
        j = i
    if not inside:
        return 0.0
    best = math.inf
    for i in range(len(poly)):
        (x0, y0), (x1, y1) = poly[i - 1], poly[i]
        vx, vy = x1 - x0, y1 - y0
        L = vx * vx + vy * vy or 1e-12
        t = max(0.0, min(1.0, ((e - x0) * vx + (n - y0) * vy) / L))
        best = min(best, math.hypot(e - (x0 + t * vx), n - (y0 + t * vy)))
    return best


def doors(scene):
    try:
        d = json.loads((ROOT / 'data' / 'humans' / f'doors_{scene}.json').read_text())
    except Exception:
        return []
    pts = []
    for s in d.get('structures', []):
        for x in s.get('doors', []):
            for k in ('leaf', 'step'):
                q = x.get(k) or {}
                if isinstance(q.get('local_e'), (int, float)):
                    pts.append((q['local_e'], q['local_n']))
    return pts


def check(scene, only=None, builds=None, door_pts=None, jaunts=None):
    builds = footprints(scene) if builds is None else builds
    door_pts = doors(scene) if door_pts is None else door_pts
    near_door = lambda e, n: any(math.hypot(e - a, n - b) < DOOR_M for a, b in door_pts)

    def deepest(e, n):
        hit = None
        for sid, polys in builds:
            for poly in polys:
                dep = inside_depth(poly, e, n)
                if dep > DEEP_M and (hit is None or dep > hit[1]):
                    hit = (sid, dep)
        return hit

    findings = []
    docs = jaunts if jaunts is not None else []
    if jaunts is None:
        for f in sorted((ROOT / 'data' / 'jaunts').glob('*.json')):
            try:
                docs.append((f.stem, json.loads(f.read_text())))
            except Exception:
                continue
    for stem, j in docs:
        if str(j.get('scene')) != scene or not j.get('stops'):
            continue
        if only and not stem.startswith(only):
            continue
        for stop in j['stops']:
            stage = stop.get('stage') or {}
            for c in stage.get('cast', []):
                who = c.get('person') or c.get('extra') or '?'
                at = c.get('at')
                if not (isinstance(at, list) and len(at) >= 2):
                    continue
                pos = (float(at[0]), float(at[1]))
                hidden = bool(c.get('hidden'))
                beats = sorted(c.get('beats') or [], key=lambda b: b.get('t', 0))
                seen = set()

                def flag(e, n, what, t):
                    if hidden or near_door(e, n):
                        return
                    hit = deepest(e, n)
                    if hit and (hit[0], what) not in seen:
                        seen.add((hit[0], what))
                        findings.append({'jaunt': stem, 'stop': stop.get('id'), 'who': who, 't': t, 'what': what,
                                         'at': [round(e, 2), round(n, 2)], 'building': hit[0], 'depth_m': round(hit[1], 2)})

                flag(pos[0], pos[1], 'stands', 0)
                for b in beats:
                    t = b.get('t', 0)
                    if b.get('show'):
                        hidden = False
                        flag(pos[0], pos[1], 'shown', t)
                    if isinstance(b.get('place'), list) and len(b['place']) >= 2:
                        pos = (float(b['place'][0]), float(b['place'][1]))
                        flag(pos[0], pos[1], 'placed', t)
                    way = b.get('walk')
                    if isinstance(way, list) and way:
                        pts = [pos] + [(float(q[0]), float(q[1])) for q in way if isinstance(q, list) and len(q) >= 2]
                        last = len(pts) - 1
                        for i in range(1, len(pts)):
                            (x0, y0), (x1, y1) = pts[i - 1], pts[i]
                            L = math.hypot(x1 - x0, y1 - y0)
                            k = max(1, int(L / SAMPLE_M))
                            for s in range(k + 1):
                                e, n = x0 + (x1 - x0) * s / k, y0 + (y1 - y0) * s / k
                                # The last stretch of a walk that hides them goes in at a door.
                                if b.get('hide') and i == last and s > k * 0.5:
                                    continue
                                flag(e, n, 'walks through' if (i < last or s < k) else 'stops', t)
                        pos = pts[-1]
                    if b.get('hide'):
                        hidden = True
    return findings


def self_test():
    """The check refuses a figure stood in a house, one walked through it, and one shown inside
    it; and passes one walked round it, one going in at a door, and one hidden inside."""
    house = [('h', [[(0, 0), (10, 0), (10, 8), (0, 8)]])]
    door = [(10.0, 4.0)]
    def run(cast):
        return check('x', builds=house, door_pts=door, jaunts=[('t', {'scene': 'x', 'stops': [{'id': 's', 'stage': {'cast': cast}}]})])
    bad = [
        [{'extra': 'a', 'at': [5, 4]}],
        [{'extra': 'a', 'at': [-3, 4], 'beats': [{'t': 1, 'walk': [[13, 4]]}]}],
        [{'extra': 'a', 'at': [5, 4], 'hidden': True, 'beats': [{'t': 1, 'show': True}]}],
    ]
    good = [
        [{'extra': 'a', 'at': [-3, 4], 'beats': [{'t': 1, 'walk': [[-3, 10], [13, 10], [13, 4]]}]}],
        [{'extra': 'a', 'at': [14, 4], 'beats': [{'t': 1, 'walk': [[10.5, 4], [9.5, 4]], 'hide': True}]}],
        [{'extra': 'a', 'at': [5, 4], 'hidden': True}],
    ]
    ok = all(run(c) for c in bad) and not any(run(c) for c in good)
    print(f"check_stage_walls --self-test: {'PASS' if ok else 'FAIL'}")
    return 0 if ok else 1


def main():
    if '--self-test' in sys.argv:
        return self_test()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--scene', action='append')
    ap.add_argument('--jaunt')
    ap.add_argument('--gate', action='store_true')
    ap.add_argument('--json', action='store_true')
    a = ap.parse_args()
    scenes = a.scene or sorted({str(json.loads(f.read_text()).get('scene')) for f in (ROOT / 'data' / 'jaunts').glob('*.json')
                                 if f.name not in ('schema.json', 'daybook.json')} - {'None'})
    allf = []
    for s in scenes:
        fs = check(s, a.jaunt)
        allf += fs
        if not a.json:
            for x in fs:
                print(f"  {s} {x['jaunt']} #{x['stop']} {x['who']} t={x['t']}: {x['what']} {x['building']} "
                      f"{x['depth_m']} m in at {x['at']}")
    if a.json:
        print(json.dumps(allf, indent=1))
    print(f"check_stage_walls: {'FAIL' if allf else 'PASS'} — {len(allf)} staged figures in a building")
    return 1 if (a.gate and allf) else 0


if __name__ == '__main__':
    sys.exit(main())
