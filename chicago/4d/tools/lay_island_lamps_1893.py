"""T-4441: the Wooded Island's incandescent lamp posts, laid along its main paths.

Barrett, Electricity at the Columbian Exposition (1894), p. 8: "The Wooded Island was lighted by 130
25-c.p. lamps ... A small special foundation was designed to receive the incandescent lamp posts and 101
of these were set at an average distance of thirty feet apart in main paths." Which paths were the main
ones is not said: these are the island's widest walks as Union News draws them (north-walks.json), the
central loop, the west garden walk and the two landing paths, with the 101 posts spread evenly along them,
a little off the walk's edge, side to side in turn (L-1893-island-lamps-4441). Where the other 29 of the 130
lamps burned is not said either: they stand on the same posts along the island's lesser paths, round the
Ho-o-den and through the gardens and meadows, spread evenly (L-1893-island-lamps-4441, Kevin 2026-12-20).

  python3 tools/lay_island_lamps_1893.py          # write renderers/web/js/island-lamps-1893-data.js
  python3 tools/lay_island_lamps_1893.py --check  # fail if it is stale
"""
import argparse
import json
import sys
from pathlib import Path

from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[1]
WALKS = ROOT / 'data/traces/fairgrounds/1893/north-walks.json'
OUT = ROOT / 'renderers/web/js/island-lamps-1893-data.js'
MAIN = ('Island central loop', 'Island west garden walk', 'Island south landing path', 'Wooded Island west landing')
POSTS = 101
LAMPS = 130  # Barrett p. 8: the island's lamps in all; the 29 not on the main paths stand along these
MINOR = ('Ho-o-den north path', 'Ho-o-den east path', 'Island north garden loop', 'Island east loop',
         'Island meadow path', 'Island central cross path', 'Island east cross path', 'Island eastern meadow path',
         'Island central meadow circuit', 'Island southern flower circuit', 'Island southern nursery loop')
KERB = 0.35  # from the walk's edge to the post's centre


def shares_of(paths, count):
    """Each path's share of `count` posts, by largest remainder so they sum to it."""
    total = sum(p.length for p, _ in paths)
    shares = [p.length / (total / count) for p, _ in paths]
    counts = [int(x) for x in shares]
    for j in sorted(range(len(paths)), key=lambda j: shares[j] - counts[j], reverse=True)[:count - sum(counts)]:
        counts[j] += 1
    return counts, total / count


def lay_group(feats, names, count, paved, k0=0, keep_off=()):
    paths = [(LineString(feats[n]['line']), feats[n]['width_m']) for n in names]
    counts, step = shares_of(paths, count)
    for _ in range(5):
        posts, missed = place(paths, counts, paved, k0, keep_off)
        if not missed:
            return posts, step
        # a post with nowhere off the paving (a landing's junction) goes to the group's first path instead
        for j in missed:
            counts[j] -= 1
            counts[0] += 1
    raise SystemExit('could not place the island posts')


def lay():
    every = json.loads(WALKS.read_text())['features']
    feats = {f['name']: f for f in every}
    # every walk and court, so a post near a junction never stands on the crossing path
    paved = unary_union([Polygon(f['polygon']) if 'polygon' in f else LineString(f['line']).buffer(f['width_m'] / 2)
                         for f in every]).buffer(0.1)
    main, step = lay_group(feats, MAIN, POSTS, paved)
    # the other 29 lamps, on the lesser paths, never within 3 m of a main-path post
    minor, _ = lay_group(feats, MINOR, LAMPS - POSTS, paved, k0=len(main), keep_off=[Point(p[0], p[1]) for p in main])
    return main + minor, step


def place(paths, counts, paved, k0=0, keep_off=()):
    posts, k, missed = [], k0, []
    clear = lambda q: not paved.contains(Point(q)) and all(o.distance(Point(q)) > 3 for o in keep_off)
    for j, ((line, width), count) in enumerate(zip(paths, counts)):
        for i in range(count):
            s0 = (i + .5) * line.length / count
            side = 1 if k % 2 == 0 else -1
            spot = None
            # its own side first, then the other, slid along the walk (back from a path's end by up to 11 m) to clear a crossing path
            for kerb, slide in [(KERB, x) for x in (0, 1, -1, 2, -2, 3, -3, 4, -4)] + [(KERB, -s) for s in range(5, 12)]:
                for sd in (side, -side):
                    s = min(max(s0 + slide, .5), line.length - .5)
                    a, b = line.interpolate(s - .5), line.interpolate(s + .5)
                    de, dn = b.x - a.x, b.y - a.y
                    L = (de * de + dn * dn) ** .5 or 1
                    off = sd * (width / 2 + kerb)
                    p = line.interpolate(s)
                    q = (p.x + dn / L * off, p.y - de / L * off)
                    if clear(q):
                        spot = q
                        break
                if spot:
                    break
            if spot is None:
                # a stretch that runs through a court or beside a parallel walk: the post stands at the
                # paving's edge, straight out from the walk on its own side
                s = min(max(s0, .5), line.length - .5)
                a, b = line.interpolate(s - .5), line.interpolate(s + .5)
                de, dn = b.x - a.x, b.y - a.y
                L = (de * de + dn * dn) ** .5 or 1
                p = line.interpolate(s)
                for out in [width / 2 + KERB + .25 * x for x in range(1, 40)]:
                    q = (p.x + dn / L * side * out, p.y - de / L * side * out)
                    if clear(q):
                        spot = q
                        break
            if spot is None:
                missed.append(j)
                continue
            posts.append([round(spot[0], 2), round(spot[1], 2), k % 5])
            k += 1
    return posts, missed


def render(posts, step):
    rows = ',\n'.join('  [' + ', '.join(str(v) for v in p) + ']' for p in posts)
    return ('// SPDX-License-Identifier: GPL-3.0-or-later\n'
            '// GENERATED by tools/lay_island_lamps_1893.py (T-4441); do not edit.\n'
            '// The Wooded Island\'s 130 incandescent lamps on posts (Barrett 1894 p. 8): [e, n, glass], glass an index\n'
            f'// into ISLAND_GLASS (island-lamps-1893.js); the first 101 one every {step:.1f} m along the main paths,\n'
            '// the other 29 along the lesser paths.\n'
            f'export const ISLAND_LAMP_POSTS_1893 = Object.freeze([\n{rows},\n]);\n')


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--check', action='store_true')
    args = cli.parse_args()
    posts, step = lay()
    text = render(posts, step)
    if args.check:
        if not OUT.exists() or OUT.read_text() != text:
            sys.exit(f'{OUT.relative_to(ROOT)} is stale: run python3 tools/lay_island_lamps_1893.py')
        print(f'island lamps 1893: {len(posts)} posts ({POSTS} on the main paths, one every {step:.1f} m): up to date')
        return
    OUT.write_text(text)
    print(f'island lamps 1893: wrote {len(posts)} posts ({POSTS} on the main paths, one every {step:.1f} m)')


if __name__ == '__main__':
    main()
