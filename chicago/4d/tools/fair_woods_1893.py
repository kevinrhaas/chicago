#!/usr/bin/env python3
"""Trees of the neighbourhoods round the 1893 fair (T-4620).

The audit of 2026-12-25 found the fair standing in a mown plain. Rand McNally's
bird's-eye view of July 1893 draws Hyde Park, Woodlawn and Washington Park as a
canopy of trees to the horizon, and Official Views plates 4 and 98 show the
streets beside the grounds in leaf. This writes that canopy as `outer_trees`
in data/street_trees/1893.json, the packed form the 1871 city's outer streets
use (renderers/web/js/street-canopy.js):

  * a file of trees behind the plank walk on both sides of every house street
    in the terrain box,
  * groves on the ground the 1895 Sanborn plan leaves vacant,
  * Washington Park's planted belt and clumps west of Cottage Grove Avenue,
  * and, beyond the terrain box, the same streets carried on to the north,
    west and south, with Oakwoods Cemetery's trees south of 67th Street.

Every spot is a reconstruction (L-1893-neighbourhood-woods-4620). No tree
stands on a building, a street, a walk, the fair, the Midway, the university's
open ground or the race track.

    python3 tools/fair_woods_1893.py          # write
    python3 tools/fair_woods_1893.py --check  # the gate's question
"""
import argparse
import json
from hashlib import sha256
from math import cos, hypot, radians, sin
from pathlib import Path
from random import Random

from shapely import STRtree
from shapely.affinity import rotate
from shapely.geometry import LineString, Point, Polygon, box

ROOT = Path(__file__).resolve().parents[1]
CONTEXT = ROOT / 'data/context/1893.json'
OUTPUT = ROOT / 'data/street_trees/1893.json'
EDGES = ROOT / 'renderers/web/js/edges-1893-data.js'
SPECIES = ['ulmus_americana', 'acer_saccharinum', 'populus_deltoides']
SPECIES_CODE, YARD_CODE, VARIANTS = 24, 12, 12
GROUND_M = 1.72          # the plain west of the park, and the apron that carries it outward
EAST, NORTH, SOUTH, WEST = 5990, -10400, -12650, 2470
MIDWAY = (-11203, -11010)        # 60th to 59th Street
REACH = 805                      # metres of Washington Park carried north of the terrain box
TRADE = ('63rd Street', 'Cottage Grove Avenue', 'Stony Island Avenue', 'Midway')


# Official Views plate 91 looks north-east from a roof on 60th Street over the back of the
# Ice Railway to the Ferris Wheel. Nothing but low shrubs stands in front of it (T-4953).
PLATE_91 = Polygon([(3033, -11226), (3080, -11160), (3250, -11158), (3165, -11196)])


# The same plate sees Hotel Epworth's west front over the trees between it and the wheel. Their
# tops reach about 13 m there, so that ground is planted with young trees (T-4953).
PLATE_91_HOTEL = Polygon([(3240, -11071), (3513, -10912), (3576, -10905), (3576, -10999), (3289, -11101)])
# Official Views plate 98 looks down on the lots south of 60th Street behind the Turkish Village:
# a close wood with only a stable roof showing, east of a mown plot (T-4953).
PLATE_98_WOOD = (3478, 3668, -11392, -11222)
MATURE = (.64, .88)      # of a full-grown elm: plate 91's canopy stands about 18 to 23 m tall


def rectangle(e, n, w, d, bearing):
    return rotate(box(e-w/2, n-d/2, e+w/2, n+d/2), -bearing)


def rng(*key):
    return Random(sha256('/'.join(str(k) for k in key).encode()).digest())


def fair_walls(doc):
    """Every fair building, landmark and furnishing as a plan outline."""
    from shapely.geometry import Polygon
    for district in doc['fair_districts']:
        for b in district['buildings']:
            for part in b['parts']:
                yield Polygon(part['pts'])
    for part in doc['fair_landmark']['footprints']:
        yield Polygon(part['pts'])
    for k, e, n, h, yaw, _, w, d in doc['fair_furnishings']:
        yield Point(e, n).buffer(max(w or 0, d or 0, 1.5)/2 + 1)


def paved(doc):
    """The fair's laid walks inside the Midway, as their triangles."""
    from shapely.geometry import Polygon
    out = []
    for surface in doc['fair_walks']:
        v = [int(x)/100 for x in surface['en_cm'].split()]
        index = [int(x) for x in surface['triangles'].split()]
        for i in range(0, len(index)-2, 3):
            pts = [(v[2*k], v[2*k+1]) for k in index[i:i+3]]
            if all(MIDWAY[0]-20 < n < MIDWAY[1]+20 for _, n in pts):
                tri = Polygon(pts)
                if tri.is_valid and tri.area > .01:
                    out.append(tri)
    return out


def compile_woods(doc):
    streets = next(b for b in doc['batches'] if b['id'] == 'streets')
    half = streets['width_m']/2
    rail = [LineString([r[:2], r[2:4]]) for b in doc['batches'] if b['id'] != 'streets' for r in b['rows']]
    roads = [LineString([r[:2], r[2:4]]) for r in streets['rows']]
    hood = doc['neighborhood']
    walls = [rectangle(*r[:2], r[5], r[6], r[2]) for r in hood['rows']]
    walls += [rectangle(e, n, w, d, a) for e, n, a, w, d, *_ in hood['yards']]
    walls += [rectangle(p['e'], p['n'], p['w'], p['d'], p['bearing_deg']) for p in hood['hotel']['parts']]
    walls += [rectangle(m['e'], m['n'], m['w'], m['d'], m['bearing_deg']) for m in doc['background_massing']['masses']]
    for key in ('epworth', 'thomas', 'ingram', 'worlds_inn'):
        s = hood[key]
        walls.append(rectangle(s['e'], s['n'], s['w'], s['d'], s['bearing_deg']))
    # T-4408's stands, panorama, tower, gate paths and fence outside the fair (tools/edges_1893.py).
    edge = EDGES.read_text()
    edge = json.loads(edge[edge.index('{'):edge.rindex('}')+1])
    walls += [rectangle(e, n, w, d, a).buffer(1.5) for e, n, a, _, w, d, _ in edge['stands']]
    walls += [Point(f['at']).buffer(f.get('r', f.get('w', 8)) + 4) for f in edge['named']]
    walls += [LineString(f['pts']).buffer(2.5) for f in edge['fence'] + edge['paths']]
    walls += [Point(g['at']).buffer(max(9, g['span'])) for g in edge['gates']]
    stems = [Point(t[1], t[2]) for t in doc['fair_furnishings'] if t[0] in ('deciduous', 'elm', 'shrub', 'conifer', 'willow')]
    built = STRtree(walls)
    # The ground in front of each house, the same 5 m the stands keep clear (tools/edges_1893.py).
    fronts = STRtree([rectangle(r[0] + sin(radians(r[2]))*(r[6]+5)/2, r[1] + cos(radians(r[2]))*(r[6]+5)/2, r[5], 5, r[2])
                      for r in hood['rows']])
    road = STRtree(roads)
    rails = STRtree(rail)
    stony = max(r[0] for r in streets['rows'] if r[4] == 'stony_island')
    cottage = min(r[0] for r in streets['rows'] if r[4] == 'cottage_grove')
    # Ground kept open: the university's blocks, and the Wild West's lot.
    campus = box(2972, -11008, 3232, -10611)
    wild = Point(4049, -11683).buffer(96)
    planted = {}

    def crowded(e, n, r):
        return any(hypot(e-a, n-b) < r for i in range(int(e//12)-1, int(e//12)+2)
                   for j in range(int(n//12)-1, int(n//12)+2) for a, b in planted.get((i, j), ()))

    for p in stems:
        planted.setdefault((int(p.x//12), int(p.y//12)), []).append((p.x, p.y))
    rows = []

    def plant(e, n, r, species, young, scale, yard=True, clear=3.2):
        if crowded(e, n, clear):
            return False
        planted.setdefault((int(e//12), int(n//12)), []).append((e, n))
        variant = r.randrange(VARIANTS)
        if PLATE_91_HOTEL.contains(Point(e, n)):
            young, scale = True, min(scale, .5)
        rows.extend([round(e*100), round(n*100), species*SPECIES_CODE + (YARD_CODE if yard else 0) + variant,
                     round(scale*100) * (-1 if young else 1)])
        return True

    def open_ground(e, n, wall=2.6, way=None):
        p = Point(e, n)
        if not (WEST+3 < e < stony-half-2 and SOUTH+3 < n < NORTH-3):
            return False
        if MIDWAY[0]-half < n < MIDWAY[1]+half and e > cottage:
            return False
        if campus.contains(p) or wild.contains(p):
            return False
        if built.query(p.buffer(wall), predicate='intersects').size:
            return False
        if rails.query(p.buffer(19), predicate='intersects').size:
            return False
        if fronts.query(p.buffer(.4), predicate='intersects').size:
            return False
        return not road.query(p.buffer(half+2.9 if way is None else way), predicate='intersects').size

    def kind(r, old):
        pick = r.random()
        species = 0 if pick < (.5 if old else .34) else 1 if pick < (.8 if old else .64) else 2
        young = r.random() > (.72 if old else .5)
        scale = r.uniform(.5, .68) if young else r.uniform(*MATURE)
        return species, young, scale

    # 1. A file behind the walk on each side of every house street.
    for r_ in streets['rows']:
        (e0, n0, e1, n1, route, name) = r_[:6]
        if any(name.startswith(k) for k in TRADE) or route.startswith('midway'):
            continue
        length = hypot(e1-e0, n1-n0)
        if length < 30:
            continue
        u, v = (e1-e0)/length, (n1-n0)/length
        old = (n0+n1)/2 > MIDWAY[1]
        r = rng('file', route, round(e0), round(n0))
        for side in (1, -1):
            t = 11 + r.uniform(0, 4)
            while t < length-11:
                e, n = e0+u*t - v*side*(half+3.7), n0+v*t + u*side*(half+3.7)
                t += 9.14 * r.uniform(.94, 1.08)
                if r.random() > (.66 if old else .5):
                    continue
                if open_ground(e, n, 2.2, half+2.9):
                    plant(e, n, r, *kind(r, old), clear=4)
    files = len(rows)//4

    # 2. Groves on the vacant ground, and a tree or two behind the built lots.
    r = rng('groves')
    area = (stony-WEST)*(NORTH-SOUTH)
    for _ in range(round(area/5200)):
        ce, cn = r.uniform(WEST, stony), r.uniform(SOUTH, NORTH)
        vacant = not built.query(Point(ce, cn).buffer(22), predicate='intersects').size
        count = r.randint(7, 26) if vacant else r.randint(1, 4)
        spread = r.uniform(13, 34) if vacant else 9
        lean = r.randrange(3)
        for _ in range(count):
            e, n = ce + r.gauss(0, spread), cn + r.gauss(0, spread)
            species, young, scale = kind(r, cn > MIDWAY[1])
            if vacant and r.random() < .6:
                species = lean
            if open_ground(e, n, 3.4):
                plant(e, n, r, species, young, scale, clear=4.6)
    r = rng('plate 98 wood')
    for _ in range(420):
        e, n = r.uniform(*PLATE_98_WOOD[:2]), r.uniform(*PLATE_98_WOOD[2:])
        if open_ground(e, n, 3.4):
            plant(e, n, r, r.randrange(3), r.random() < .45, r.uniform(.5, .74), clear=6.4)
    groves = len(rows)//4 - files

    # 3. Washington Park inside the box: the planted belt along Cottage Grove.
    r = rng('washington park')
    for _ in range(900):
        e, n = r.uniform(WEST+2, cottage-half-4), r.uniform(MIDWAY[0]+8, NORTH-4)
        if not road.query(Point(e, n).buffer(half+3), predicate='intersects').size:
            plant(e, n, r, *kind(r, True), clear=5.5)
    park = len(rows)//4 - files - groves

    # 3b. The Midway's back lots (audit 93-67): behind the concessions' board fences
    # the scene had bare lawn to the boundary. Official Views plate 98 shows grass
    # plots and trees beside the walk; a file inside each boundary fence and a few
    # trees in the open back lots, clear of every building, walk and planted tree.
    r = rng('midway back lots')
    fair = [box(*poly.bounds).buffer(4) for poly in fair_walls(doc)] + paved(doc)
    fair = STRtree(fair)

    def back_lot(e, n, reach=3.5):
        p = Point(e, n).buffer(reach)
        return not fair.query(p, predicate='intersects').size and not rails.query(p.buffer(16), predicate='intersects').size \
            and not road.query(p.buffer(half+1.5), predicate='intersects').size
    for n, lean in ((MIDWAY[1]-half-7.5, 1), (MIDWAY[0]+half+7.5, -1)):
        e = cottage + 40
        while e < stony - 60:
            if r.random() < .6 and back_lot(e, n):
                plant(e, n, r, *kind(r, True), clear=4)
            e += 9.14 * r.uniform(.94, 1.08)
    for _ in range(1500):
        e, n = r.uniform(cottage+30, stony-50), r.uniform(MIDWAY[0]+half+12, MIDWAY[1]-half-12)
        if abs(n-(MIDWAY[0]+MIDWAY[1])/2) > 52 and back_lot(e, n, 7):
            plant(e, n, r, *kind(r, True), clear=7)
    midway = len(rows)//4 - files - groves - park

    # 4. Beyond the box. The apron is level ground at the box's own edge height.
    def beyond(e, n):
        return not (WEST-1 < e < EAST+1 and SOUTH-1 < n < NORTH+1)

    out = hood['outskirts']
    far_walls = STRtree([rectangle(*h[:2], h[5], h[6], h[2]) for h in out['rows']])
    far_roads = STRtree([LineString([l[1:3], l[3:5]]) for l in out['streets']])
    far_rail = STRtree([LineString([t[:2], t[2:]]) for t in out['tracks']])

    def far_ground(e, n, way=half+2.9):
        p = Point(e, n)
        return beyond(e, n) and not far_walls.query(p.buffer(2.6), predicate='intersects').size \
            and not far_roads.query(p.buffer(way), predicate='intersects').size \
            and not far_rail.query(p.buffer(out['track_width_m']/2+5), predicate='intersects').size
    # A file behind the walk on each side of every street carried past the box.
    for name, e0, n0, e1, n1 in out['streets']:
        length = hypot(e1-e0, n1-n0)
        u, v = (e1-e0)/length, (n1-n0)/length
        old = n0 >= NORTH or n1 > NORTH
        r = rng('far file', name, round(e0), round(n0))
        for side in (1, -1):
            t = 11 + r.uniform(0, 4)
            while t < length-6:
                e, n = e0+u*t - v*side*(half+3.7), n0+v*t + u*side*(half+3.7)
                t += 9.14 * r.uniform(.94, 1.08)
                if r.random() < (.62 if old else .42) and far_ground(e, n, half+2.9):
                    plant(e, n, r, *kind(r, old), clear=4)
    # Yard and lot trees between them: Hyde Park, the streets west of Cottage Grove, the south.
    r = rng('far yards')
    for e_lo, e_hi, n_lo, n_hi, each, old in (
            (cottage, cottage+2040, NORTH, NORTH+4*201.2, 620, True),
            (cottage-812, WEST, SOUTH-2.5*201.2, -11822, 1500, False),
            (cottage-812, cottage, SOUTH-2.5*201.2, SOUTH, 1500, False),
            (cottage-520, WEST, -11426, MIDWAY[0], 1500, False),
            (3800, 4215, SOUTH-2.5*201.2, SOUTH, 1700, False)):
        for _ in range(round((e_hi-e_lo)*(n_hi-n_lo)/each)):
            e, n = r.uniform(e_lo, e_hi), r.uniform(n_lo, n_hi)
            if far_ground(e, n, half+4):
                plant(e, n, r, *kind(r, old), clear=5)
    # Washington Park: belt, clumps and the open meadow between them.
    r = rng('washington park beyond')
    for _ in range(2600):
        e, n = r.uniform(cottage-820, cottage-half-4), r.uniform(MIDWAY[0]+8, NORTH+REACH)
        edge = min(cottage-e, e-(cottage-820), n-MIDWAY[0])
        clump = (sin(e/61)+cos(n/47)+sin((e+n)/83)) > 1.05
        if beyond(e, n) and (edge < 46 or clump):
            plant(e, n, r, *kind(r, True), clear=5.5)
    # The race track between 61st and 63rd is left open, with a file along its fences.
    r = rng('race track')
    for n in (-11426-9, -11822+9):
        e = cottage-812
        while e < WEST:
            if r.random() < .5:
                plant(e, n, r, *kind(r, False), clear=4)
            e += 9.14
    # South of 67th Street: Oakwoods Cemetery between Cottage Grove and the railway.
    r = rng('oakwoods')
    for _ in range(2400):
        e, n = r.uniform(cottage+26, 3640), r.uniform(SOUTH-2.5*201.2, SOUTH-22)
        if e < 3636 - (SOUTH-n)*.2:
            plant(e, n, r, *kind(r, True), clear=6)
    total = len(rows)//4
    keep = [k for k in range(0, len(rows), 4) if not PLATE_91.contains(Point(rows[k]/100, rows[k+1]/100))]
    midway -= (total - len(keep))
    rows, total = [v for k in keep for v in rows[k:k+4]], len(keep)
    return rows, dict(street_files=files, groves=groves, washington_park_in_box=park, midway_back_lots=midway,
                      beyond_the_box=total-files-groves-park-midway, outer_trees=total,
                      outer_young=sum(1 for s in rows[3::4] if s < 0))


def main():
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    cli.add_argument('--check', action='store_true')
    args = cli.parse_args()
    doc = json.loads(OUTPUT.read_text())
    rows, summary = compile_woods(json.loads(CONTEXT.read_text()))
    doc['summary'] = summary
    doc['outer_trees'] = dict(
        tier='reconstructed', liberty='L-1893-neighbourhood-woods-4620', ticket='T-4620',
        generated_by='tools/fair_woods_1893.py',
        card=dict(name='A neighbourhood tree', young_name='A young neighbourhood tree',
                  note=("A tree of the streets and lots round the fair. Rand McNally's bird's-eye view of 1893 draws "
                        "Hyde Park, Woodlawn and Washington Park in trees to the horizon; this tree's spot, and the "
                        "kind it is drawn as, are our reconstruction.")),
        yard_card=dict(name='A neighbourhood tree', young_name='A young neighbourhood tree',
                       note=("A tree of the streets and lots round the fair. Rand McNally's bird's-eye view of 1893 "
                             "draws Hyde Park, Woodlawn and Washington Park in trees to the horizon; this tree's "
                             "spot, and the kind it is drawn as, are our reconstruction.")),
        yard_note=('Behind the plank walk on both sides of the house streets, in groves on the ground the 1895 '
                   'Sanborn plan leaves vacant, in Washington Park, and on the same streets carried beyond the '
                   'modelled ground. Reconstructed.'),
        sources=['rand_mcnally_birds_eye_wce_1893', 'official_views_columbian_1893', 'sanborn_1895_woodlawn_volume16'],
        note=('One file a side about 30 ft apart behind the walk, with a third to a half of the places empty; '
              'groves on vacant ground; none on a building, a street, the fair, the Midway, the university '
              'blocks or the race track. Reconstructed.'),
        species=SPECIES, species_code=SPECIES_CODE, yard_code=YARD_CODE, y_m=GROUND_M,
        # The phone's tier draws a full crown to 90 m and a two-face mass from 260 m, and stands
        # 56 grown stems round the eye (street-trees.js; the shared figures are 220 m, 600 m and
        # 80), to hold its triangle cost.
        light=dict(far_m=90, blob_m=260, pool_k=56),
        fields=['e_cm', 'n_cm', 'species_yard_variant', 'scale_pct_neg_young'], rows=rows)
    head = {k: v for k, v in doc.items() if k != 'outer_trees'}
    outer = {k: v for k, v in doc['outer_trees'].items() if k != 'rows'}
    text = (json.dumps(head, indent=2, ensure_ascii=False)[:-2] + ',\n  "outer_trees": '
            + json.dumps(outer, indent=2, ensure_ascii=False).replace('\n', '\n  ')[:-4]
            + ',\n    "rows": [\n'
            + ',\n'.join('      ' + ', '.join(str(v) for v in rows[i:i+16]) for i in range(0, len(rows), 16))
            + '\n    ]\n  }\n}\n')
    json.loads(text)
    if args.check:
        if OUTPUT.read_text() != text:
            cli.error(f'{OUTPUT} is stale: run tools/fair_woods_1893.py')
    else:
        OUTPUT.write_text(text)
    print('1893 neighbourhood trees: ' + ', '.join(f'{v} {k}' for k, v in summary.items()))


if __name__ == '__main__':
    main()
