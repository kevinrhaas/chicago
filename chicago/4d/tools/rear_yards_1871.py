"""The open ground behind downtown Chicago's buildings in 1871: the ways worn across it and what stands
on it (T-4643). Called by tools/lay_1871_lots.py, which writes the result into data/lots/1871.json.

The owner, 2026-12-25, behind the Lake Street stores west of Franklin: "another rear area that just looks so
fake ... no natural paths wear and objects". The house lots and store lots (T-3895, T-4627) stop where a
building backs on another, stands askew to its street or has no lot of its own; between them lay flat, bare
ground with nothing on it, and nowhere downtown did the ground show where people and wagons went.

WHAT THE EVIDENCE SAYS. No source draws one yard's goods or its ruts. The cupola view of about 1858 shows the
backs of the business blocks as bare trodden yards with sheds; the Board of Public Works (1871) and Andreas
have most ways unpaved; the 1868-9 insurance sheets draw the open ground itself, which the town's buildings
follow, but their small cells cannot be read as sheds (docs/RESEARCH/sanborn-yards-1871). So the ground is
the town's own and everything set on it is RECONSTRUCTED (L-1871-rear-yards-4643).

HOW IT IS LAID. The ground of the business blocks is cut into HALF-metre cells and everything that stands
there is taken out: buildings, named structures, tracks, parks and lawns, dock freight, and the lots'
own fences and sheds. What is left between the streets is walked:

  * paths: every building's back door takes the easiest way out to a street, keeping off the walls and
    wandering a little with the ground. Ways that meet run on as one, so a yard's paths join as they
    near the street, and the shared stretch is worn wider.
  * ruts: a yard with room for a wagon is crossed from its widest-apart openings, and a wagon's ruts turn
    in to the freight doors.
  * goods: loading platforms, cellar hatches, packing cases, hogsheads, lumber, coal and ash, along the walls
    and clear of every way; a dray left standing here and there; weeds where nobody treads.

Everything is a seeded draw on the building's id or the cell, so a run writes the same bytes.
"""
from __future__ import annotations

import collections
import hashlib
import heapq
import math

S = .5                       # a cell, metres
# The business blocks: street-surfaces-1871.js YARD_GROUND's downtown boxes, whose trodden ground this wears.
BOXES = [(100, -1100, 1108, -14), (100, -1300, 1000, -1100), (370, 120, 845, 420), (845, 250, 1000, 420)]
KEEPS = [(467, -384, 567, -265), (1047, -383, 1108, -267)]      # YARD_KEEP: the Court House square, Dearborn Park
MIN_AREA_M2 = 30
TILE_M = 40.0                # a row of the lots file holds one tile's pieces (the fire takes a row at a time)
FREE, WALL, WAY, OTHER, ITEM, FENCE = 0, 1, 2, 3, 4, 5
FOOT_CLEAR, WAGON_CLEAR = 2, 3                                  # cells from anything standing
FREIGHT_KITS = {"warehouse", "factory", "commercial_3", "commercial_4", "commercial_5"}
WEAR = {"foot": 1, "ruts": 2}
STANDS = {                    # along the wall, out from it (metres)
    "crates": (2.0, 1.3), "cases": (2.2, 1.6), "hogsheads": (2.1, 1.2), "lumber": (3.8, 1.0), "heap": (2.4, 1.7),
    "hatch": (1.5, 1.8), "platform": (3.2, 1.6), "clutter": (2.0, 1.0), "barrels": (1.8, 1.4), "woodpile": (2.4, .9),
    "handcart": (1.3, 2.1), "rain_barrel": (.7, .7), "ash_box": (1.0, .7)}
GOODS = {"crates": 1.5, "cases": 1.3, "barrels": 1.5, "hogsheads": .8, "lumber": .6, "heap": .9, "clutter": .8,
         "woodpile": .5, "handcart": .4, "rain_barrel": .7, "ash_box": .6}


def h01(*parts) -> float:
    return int(hashlib.sha256(":".join(map(str, parts)).encode()).hexdigest()[:12], 16) / float(1 << 48)


def pick(table, *key):
    x = h01(*key) * sum(table.values())
    for k, w in table.items():
        x -= w
        if x < 0:
            return k
    return next(iter(table))


class Ground:
    """One box of the business blocks as cells."""

    def __init__(self, box):
        self.e0, self.n0, self.e1, self.n1 = box
        self.W, self.H = int((self.e1 - self.e0) / S), int((self.n1 - self.n0) / S)
        self.g = bytearray(self.W * self.H)

    def cell(self, e, n):
        i, j = math.floor((e - self.e0) / S), math.floor((n - self.n0) / S)
        return j * self.W + i if 0 <= i < self.W and 0 <= j < self.H else -1

    def at(self, c):
        return self.e0 + (c % self.W + .5) * S, self.n0 + (c // self.W + .5) * S

    def fill(self, pts, v, only=None):
        """Every cell whose centre lies in the polygon (even-odd) becomes v."""
        ys = [p[1] for p in pts]
        for j in range(max(0, math.floor((min(ys) - self.n0) / S)), min(self.H, math.ceil((max(ys) - self.n0) / S) + 1)):
            y, xs = self.n0 + (j + .5) * S, []
            for k, a in enumerate(pts):
                b = pts[k - 1]
                if (a[1] > y) != (b[1] > y):
                    xs.append(a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]))
            xs.sort()
            for x0, x1 in zip(xs[::2], xs[1::2]):
                i0, i1 = max(0, math.ceil((x0 - self.e0) / S - .5)), min(self.W, math.floor((x1 - self.e0) / S - .5) + 1)
                if i1 <= i0:
                    continue
                if only is None:
                    self.g[j * self.W + i0:j * self.W + i1] = bytes([v]) * (i1 - i0)
                else:
                    for c in range(j * self.W + i0, j * self.W + i1):
                        if self.g[c] == only:
                            self.g[c] = v

    def line(self, a, b, v):
        for k in range(int(math.dist(a, b) / .2) + 1):
            t = min(1, k * .2 / (math.dist(a, b) or 1))
            c = self.cell(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
            if c >= 0 and self.g[c] == FREE:
                self.g[c] = v

    def around(self, c):
        i, j = c % self.W, c // self.W
        for di, dj, w in ((1, 0, 1.), (-1, 0, 1.), (0, 1, 1.), (0, -1, 1.),
                          (1, 1, 1.414), (1, -1, 1.414), (-1, 1, 1.414), (-1, -1, 1.414)):
            if 0 <= i + di < self.W and 0 <= j + dj < self.H:
                yield c + dj * self.W + di, w

    def clearance(self, most=8):
        """Cells to the nearest thing standing, up to `most` (streets are open ground)."""
        far = bytearray([most]) * len(self.g)
        edge = [c for c, v in enumerate(self.g) if v not in (FREE, WAY)]
        for c in edge:
            far[c] = 0
        for d in range(1, most):
            nxt = []
            for c in edge:
                for m, _ in self.around(c):
                    if far[m] > d:
                        far[m] = d
                        nxt.append(m)
            edge = nxt
        return far

    def yards(self):
        """The pieces of open ground, each a list of cells."""
        seen = bytearray(len(self.g))
        out = []
        for c0, v in enumerate(self.g):
            if v != FREE or seen[c0]:
                continue
            seen[c0] = 1
            comp = [c0]
            for c in comp:
                for m in (c + 1, c - 1, c + self.W, c - self.W):
                    if 0 <= m < len(self.g) and abs(m % self.W - c % self.W) <= 1 and self.g[m] == FREE and not seen[m]:
                        seen[m] = 1
                        comp.append(m)
            if len(comp) * S * S >= MIN_AREA_M2:
                out.append(comp)
        return out


def lattice(seed):
    """A smooth field in [0, 1] over the ground, its hills some six metres across."""
    memo = {}

    def corner(i, j):
        if (i, j) not in memo:
            memo[i, j] = h01(seed, i, j)
        return memo[i, j]

    def field(e, n):
        x, y = e / 6.0, n / 6.0
        i, j = math.floor(x), math.floor(y)
        fx, fy = x - i, y - j
        fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
        return ((corner(i, j) * (1 - fx) + corner(i + 1, j) * fx) * (1 - fy)
                + (corner(i, j + 1) * (1 - fx) + corner(i + 1, j + 1) * fx) * fy)
    return field


def flood(gr, cells, far, least, starts, field, toll):
    """The easiest way from every cell of the yard back to a start: {cell: the next cell}, {cell: cost}.
    `toll` keeps what each cell costs to cross, so one ground is reckoned once however often it is crossed."""
    cost, back, heap = {}, {}, []
    W, room = gr.W, 5 if least == WAGON_CLEAR else 3         # a wagon leaves the walls their goods
    # no cell on the box's own edge is crossed, so a step never leaves the row it is on
    steps = ((1, 1.), (-1, 1.), (W, 1.), (-W, 1.), (W + 1, 1.414), (1 - W, 1.414), (W - 1, 1.414), (-W - 1, 1.414))
    push, pop, inf = heapq.heappush, heapq.heappop, float("inf")
    for c in starts:
        cost[c], back[c] = 0.0, -1
        heapq.heappush(heap, (0.0, c))
    while heap:
        d, c = pop(heap)
        if d > cost[c]:
            continue
        for step, w in steps:
            m = c + step
            k = toll.get(m)
            if k is None:
                i = m % W
                if m not in cells or far[m] < least or i == 0 or i == W - 1:
                    k = inf
                else:
                    k = 1 + 2.6 * field(*gr.at(m)) + .5 * max(0, least + room - far[m])
                toll[m] = k
            nd = d + w * k
            if nd < cost.get(m, inf) - 1e-9:
                cost[m], back[m] = nd, c
                push(heap, (nd, m))
    return back, cost


def smooth(pts, tol=.3):
    """The cells' steps taken out of a way: thinned, then its corners cut twice."""
    def thin(a, b):
        if b - a < 2:
            return []
        (x0, y0), (x1, y1) = pts[a], pts[b]
        L = math.hypot(x1 - x0, y1 - y0) or 1e-9
        k, best = max(((k, abs((pts[k][0] - x0) * (y1 - y0) - (pts[k][1] - y0) * (x1 - x0)) / L) for k in range(a + 1, b)),
                      key=lambda q: q[1])
        return thin(a, k) + [k] + thin(k, b) if best > tol else []
    out = [pts[k] for k in [0] + thin(0, len(pts) - 1) + [len(pts) - 1]]
    for _ in range(2):
        if len(out) < 3:
            break
        cut = [out[0]]
        for a, b in zip(out, out[1:]):
            cut += [(a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25), (a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75)]
        out = cut + [out[-1]]
    keep = [out[0]]
    for p in out[1:-1]:
        if math.dist(p, keep[-1]) >= .7:
            keep.append(p)
    if len(keep) > 1 and math.dist(keep[-1], out[-1]) < .35:
        keep.pop()
    return keep + [out[-1]]


class RearYards:
    """`buildings` and `solids` are world polygons with what the pieces need; `rows` the lots already laid."""

    def __init__(self, buildings, solids, ways, rows, item_codes, ground_codes, item_size):
        self.buildings, self.solids, self.ways, self.rows = buildings, solids, ways, rows
        self.I, self.G, self.size = item_codes, ground_codes, item_size
        self.stats = collections.Counter()
        self.tiles = collections.defaultdict(lambda: ([], []))
        self.wear = []

    def tile(self, e, n):
        i, j = math.floor(e / TILE_M), math.floor(n / TILE_M)
        return self.tiles[i, j], (i + .5) * TILE_M, (j + .5) * TILE_M

    def put(self, kind, e, n, bearing, var=0):
        (items, _), ce, cn = self.tile(e, n)
        items.extend([self.I[kind], round((e - ce) * 10), round((n - cn) * 10), int(round(bearing / 15)) % 24, var])
        self.stats["rear." + kind] += 1

    def stain(self, kind, e, n, w, l):
        (_, grounds), ce, cn = self.tile(e, n)
        grounds.extend([self.G[kind], round((e - ce) * 10), round((n - cn) * 10), round(w * 10), round(l * 10)])

    @staticmethod
    def struck(gr, pts):
        """Whether a way along these points runs into a wall, a fence or a named thing's ground."""
        for a, b in zip(pts, pts[1:]):
            for k in range(int(math.dist(a, b) / .2) + 1):
                t = min(1, k * .2 / (math.dist(a, b) or 1))
                c = gr.cell(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
                if c >= 0 and gr.g[c] in (WALL, FENCE, OTHER):
                    return True
        return False

    def way(self, gr, kind, cells, use, tol=.3):
        pts = smooth(cells, tol)
        if self.struck(gr, pts):                    # a corner cut too fine: keep to the cells walked
            pts = cells[::2] + cells[-1:] if len(cells) % 2 == 0 else cells[::2]
            if self.struck(gr, pts):
                pts = cells
        if len(pts) < 2:
            return
        width = min(2.0, .75 + .16 * use) if kind == "foot" else 2.3
        flat = [WEAR[kind], round(width * 10)]
        for e, n in pts:
            flat += [round(e * 10), round(n * 10)]
        self.wear.append(flat)
        self.stats[f"rear.{kind}_m"] += sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))

    # ---- the ground --------------------------------------------------------------------------
    def survey(self, box):
        gr = Ground(box)
        near = lambda pts: (min(p[0] for p in pts) < gr.e1 and max(p[0] for p in pts) > gr.e0
                            and min(p[1] for p in pts) < gr.n1 and max(p[1] for p in pts) > gr.n0)
        for pts in self.ways:
            if near(pts):
                gr.fill(pts, WAY)
        for e0, n0, e1, n1 in KEEPS:
            gr.fill([(e0, n0), (e1, n0), (e1, n1), (e0, n1)], OTHER)
        for pts in self.solids:
            if near(pts):
                gr.fill(pts, OTHER)
        for b in self.buildings:
            if near(b["pts"]):
                gr.fill(b["pts"], WALL)
        for r in self.rows:
            if not (gr.e0 - 50 < r[1] < gr.e1 + 50 and gr.n0 - 50 < r[2] < gr.n1 + 50):
                continue
            t = math.radians(r[3])
            f, q = (math.sin(t), math.cos(t)), (math.cos(t), -math.sin(t))
            at = lambda x, y: (r[1] + q[0] * x + f[0] * y, r[2] + q[1] * x + f[1] * y)
            for k in range(0, len(r[8]), 5):
                a = r[8][k + 1:k + 5]
                gr.line(at(a[0] / 10, a[1] / 10), at(a[2] / 10, a[3] / 10), FENCE)
            for k in range(0, len(r[9]), 5):
                kind, x, y, yaw, _ = r[9][k:k + 5]
                w, d = self.size.get(kind, (.6, .6))
                if yaw * 15 % 180:
                    w, d = d, w
                gr.fill([at(x / 10 + sx * w / 2, y / 10 + sy * d / 2) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))], ITEM)
        return gr

    # ---- one box -----------------------------------------------------------------------------
    def lay(self, box):
        gr = self.survey(box)
        doors = self.set_doors(gr)
        far = gr.clearance()
        yard_of = {}
        yards = gr.yards()
        for k, comp in enumerate(yards):
            for c in comp:
                yard_of[c] = k
        by_yard = collections.defaultdict(list)
        for door in doors:
            c = self.nearest(gr, door["out"], lambda m: m in yard_of and far[m] >= FOOT_CLEAR)
            if c is not None:
                by_yard[yard_of[c]].append((c, door))
        trod = bytearray(len(gr.g))
        for k, comp in enumerate(yards):
            self.walk(gr, set(comp), far, by_yard.get(k, []), trod)
        self.stats["rear.yards"] += len(yards)
        self.goods(gr, far, yard_of, trod)
        self.weeds(gr, yard_of, trod)

    @staticmethod
    def nearest(gr, p, good, reach=6):
        c0 = gr.cell(*p)
        if c0 < 0:
            return None
        best = None
        i0, j0 = c0 % gr.W, c0 // gr.W
        for dj in range(-reach, reach + 1):
            for di in range(-reach, reach + 1):
                if 0 <= i0 + di < gr.W and 0 <= j0 + dj < gr.H:
                    m = (j0 + dj) * gr.W + i0 + di
                    if good(m) and (best is None or di * di + dj * dj < best[0]):
                        best = (di * di + dj * dj, m)
        return best and best[1]

    def set_doors(self, gr):
        """Each building's back door: where it opens, and the platform or cellar hatch at it."""
        out = []
        for b in self.buildings:
            t = math.radians(b["bearing_deg"])
            f, q = (math.sin(t), math.cos(t)), (math.cos(t), -math.sin(t))
            w, d = b["width_m"], b["depth_m"]
            at = lambda x, y: (b["e"] + q[0] * x + f[0] * y, b["n"] + q[1] * x + f[1] * y)
            free = lambda p: (lambda c: c >= 0 and gr.g[c] == FREE)(gr.cell(*p))
            if not (gr.e0 < b["e"] < gr.e1 and gr.n0 < b["n"] < gr.n1):
                continue
            back = b["bearing_deg"] + 180
            for x in (0, -w / 4, w / 4):
                if all(free(at(x, -d / 2 - y)) for y in (.8, 1.4, 2.0)):
                    break
            else:
                continue
            freight = b["kit"] in FREIGHT_KITS and w >= 6
            reach = .9
            room = lambda half, deep: all(free(at(x + sx, -d / 2 - y / 2)) for sx in (-half, 0, half) for y in range(1, int(deep * 2)))
            if freight and h01(b["id"], "platform") < .45 and room(1.7, 4.5):
                pw, pd = STANDS["platform"]
                self.put("platform", *at(x, -d / 2 - pd / 2 - .05), back, int(h01(b["id"], "pv") * 2))
                gr.fill([at(x + sx * pw / 2, -d / 2 - y) for sx, y in ((-1, 0), (1, 0), (1, pd), (-1, pd))], ITEM)
                reach = pd + .6
                self.stain("stain_straw", *at(x, -d / 2 - pd - 1.0), 4.0, 2.6)
            elif h01(b["id"], "hatch") < .4:
                hw, hd = STANDS["hatch"]
                hx = x + (2.0 if x + 2.0 + hw / 2 < w / 2 else -2.0)
                if abs(hx) + hw / 2 < w / 2 and all(free(at(hx + sx, -d / 2 - y)) for sx in (-.7, .7) for y in (.4, 1.2, 2.0)):
                    self.put("hatch", *at(hx, -d / 2 - hd / 2 - .02), back)
                    gr.fill([at(hx + sx * hw / 2, -d / 2 - y) for sx, y in ((-1, 0), (1, 0), (1, hd), (-1, hd))], ITEM)
            out.append({"out": at(x, -d / 2 - reach), "id": b["id"], "freight": freight})
        return out

    def walk(self, gr, comp, far, doors, trod):
        """Wear one yard: the doors' ways out, and a wagon's."""
        # out to a street, or on over the river docks and the like where the open ground runs past the box
        mouth = [c for c in comp if c // gr.W in (0, gr.H - 1) or c % gr.W in (1, gr.W - 2) or any(gr.g[m] == WAY for m, _ in gr.around(c))]
        area = len(comp) * S * S
        key = min(comp)

        def mark(cells, reach):
            for c in cells:
                i, j = c % gr.W, c // gr.W
                for dj in range(-reach, reach + 1):
                    for di in range(-reach, reach + 1):
                        if di * di + dj * dj <= reach * reach and 0 <= i + di < gr.W and 0 <= j + dj < gr.H:
                            trod[(j + dj) * gr.W + i + di] = 1

        # the doors' paths; a yard with no way out is crossed from door to door
        starts = sorted(c for c in mouth if far[c] >= FOOT_CLEAR) or [c for c, _ in doors[:1]]
        if starts and doors:
            back, _ = flood(gr, comp, far, FOOT_CLEAR, starts, lattice("foot"), {})
            use = collections.Counter()
            runs = []
            for c, door in sorted(doors, key=lambda q: q[1]["id"]):
                if c not in back:
                    continue
                run = [c]
                while back[run[-1]] >= 0:
                    run.append(back[run[-1]])
                runs.append((run, door))
                use.update(run)
            worn = set()
            for run, door in sorted(runs, key=lambda q: (-len(q[0]), q[1]["id"])):
                piece = []
                for c in run:
                    piece.append(c)
                    if c in worn:
                        break
                worn.update(piece)
                pts = [gr.at(c) for c in piece]
                if len(pts) > 1 and not self.struck(gr, [door["out"], pts[1]]):
                    pts[0] = door["out"]
                # split where the way is shared by more doors, so it widens as they join
                cut, last = [], use[piece[0]]
                for k, c in enumerate(piece):
                    if use[c] >= last + 2 and k - (cut[-1] if cut else 0) >= 6:
                        cut.append(k)
                        last = use[c]
                for a, b in zip([0] + cut, cut + [len(pts) - 1]):
                    if b > a:
                        self.way(gr, "foot", pts[a:b + 1], use[piece[min(b, len(piece) - 1)]])
                mark(piece, 1)
        # a wagon's ruts
        gates = []
        wide = {c for c in mouth if far[c] >= WAGON_CLEAR}
        while wide:
            c0 = min(wide)
            wide.discard(c0)
            group = [c0]
            for c in group:
                for m, _ in gr.around(c):
                    if m in wide:
                        wide.discard(m)
                        group.append(m)
            gates.append(sorted(group)[len(group) // 2])
        if not gates or area < 90:
            return
        gates.sort()
        ends, field, toll = [], lattice("ruts"), {}
        for lane in range(1 + (area > 350) + (area > 900)):
            back, cost = flood(gr, comp, far, WAGON_CLEAR, [gates[lane % len(gates)]], field, toll)
            others = sorted((cost[g], g) for g in gates if g in cost and cost[g] > 16)
            if others:
                ends.append((back, others[-1 - lane % len(others)][1], None))
            inside = sorted(((h01(d["id"], "team"), d["id"], c) for c, d in doors if d["freight"]))
            for _, bid, c in inside[lane::3][:2 + int(area / 700)]:
                m = self.nearest(gr, gr.at(c), lambda m: m in cost, 8)
                if m is not None and cost[m] > 12:
                    ends.append((back, m, bid))
            if cost and (len(ends) <= lane or area > 900):       # and in to the back of the yard, to turn there
                m = max(cost, key=lambda c: (cost[c] * (.6 + .8 * h01("turn", key, lane, c // gr.W // 24, c % gr.W // 24)), c))
                if cost[m] > 16:
                    ends.append((back, m, f"yard{key}.{lane}"))
        for back, c, bid in ends:
            run = [c]
            while back[run[-1]] >= 0:
                run.append(back[run[-1]])
            pts = [gr.at(c) for c in run]
            self.way(gr, "ruts", pts, 1, .45)
            mark(run, 3)
            if bid and len(pts) > 16 and h01(bid, "stands") < .5:
                # left standing on its own ruts, at the first place from the door with room for it
                for k in range(len(pts) // 2):
                    a, b = pts[k], pts[min(k + 8, len(pts) - 1)]
                    t = math.atan2(b[0] - a[0], b[1] - a[1])
                    f, q = (math.sin(t), math.cos(t)), (math.cos(t), -math.sin(t))
                    at = lambda x, y: (a[0] + q[0] * x + f[0] * y, a[1] + q[1] * x + f[1] * y)
                    if any(m < 0 or gr.g[m] != FREE for m in (gr.cell(*at(x, y)) for x in (-1.1, 0, 1.1) for y in (-3, -2, -1, 0, 1, 2, 3, 4))):
                        continue
                    self.put("dray" if h01(bid, "rig") < .6 else "wagon", *a, math.degrees(t), int(h01(bid, "rigv") * 4))
                    gr.fill([at(-.9, -2.8), at(.9, -2.8), at(.9, 2.8), at(-.9, 2.8)], ITEM)
                    self.stain("stain_straw", a[0], a[1], 3.6, 3.6)
                    break

    def goods(self, gr, far, yard_of, trod):
        """What is stacked along the walls that look on a yard, clear of every way."""
        for b in self.buildings:
            if not (gr.e0 < b["e"] < gr.e1 and gr.n0 < b["n"] < gr.n1):
                continue
            t = math.radians(b["bearing_deg"])
            f, q = (math.sin(t), math.cos(t)), (math.cos(t), -math.sin(t))
            w, d = b["width_m"], b["depth_m"]
            # each wall: its middle, its run, the way it looks, and how much is stood along it
            for name, ox, oy, run, look, share in (("back", 0, -d / 2, w, 180, .9), ("left", -w / 2, 0, d, 270, .8),
                                                   ("right", w / 2, 0, d, 90, .8)):
                ang = math.radians(b["bearing_deg"] + look)
                out, along = (math.sin(ang), math.cos(ang)), (math.cos(ang), -math.sin(ang))
                me, mn = b["e"] + q[0] * ox + f[0] * oy, b["n"] + q[1] * ox + f[1] * oy
                at = lambda s, o: (me + along[0] * s + out[0] * o, mn + along[1] * s + out[1] * o)
                s, k = -run / 2 + .4, 0
                while s < run / 2 - .8:
                    k += 1
                    if h01(b["id"], name, k, "gap") > share:
                        s += 1.6 + 2.4 * h01(b["id"], name, k, "skip")
                        continue
                    kind = pick(GOODS, b["id"], name, k, "kind")
                    gw, gd = STANDS[kind]
                    c = s + gw / 2
                    off = .12 + .3 * h01(b["id"], name, k, "off")
                    ok = c + gw / 2 < run / 2 - .2
                    if ok:
                        spots = [at(c + sx * gw / 2, off + y) for sx in (-1, -.33, .33, 1) for y in (.15, gd / 2, gd, gd + .7)]
                        cells = [gr.cell(*p) for p in spots]
                        # the side walls' goods keep to the yards: not in the strip along a street's walk
                        ok = (all(m >= 0 and m in yard_of and gr.g[m] == FREE and not trod[m] for m in cells)
                              and all(gr.g[m] == FREE for m in [gr.cell(*at(c, off + y)) for y in (1.5, 2.5)] if m >= 0))
                    if not ok:
                        s += .8
                        continue
                    var = int(h01(b["id"], name, k, "var") * 4)
                    if kind == "woodpile":
                        var = 18 + 2 * var
                    turn = 15 if gw < 2.3 and h01(b["id"], name, k, "turn") < .3 else 0
                    e, n = at(c, off + gd / 2)
                    self.put(kind, e, n, b["bearing_deg"] + look + turn, var)
                    gr.fill([at(c + sx * gw / 2, off + y) for sx, y in ((-1, 0), (1, 0), (1, gd), (-1, gd))], ITEM)
                    if kind == "heap":
                        self.stain("stain_ash", e, n, gw + 1.8, gd + 2.0)
                    elif kind in ("crates", "cases", "lumber", "woodpile") and h01(b["id"], name, k, "chips") < .6:
                        self.stain("stain_straw", *at(c, off + gd + .4), gw + 1.0, 2.0)
                    elif kind in ("rain_barrel", "hogsheads") or h01(b["id"], name, k, "damp") < .3:
                        self.stain("stain_damp", *at(c, off + gd / 2 + .5), gw + 1.0, gd + 1.4)
                    s += gw + .3 + 1.8 * h01(b["id"], name, k, "after")
        self.loose(gr, far, yard_of, trod)
        # and damp, in the hollows of the open ground
        field = lattice("damp")
        for c in sorted(yard_of):
            i, j = c % gr.W, c // gr.W
            if i % 14 == 0 and j % 14 == 0 and far[c] >= 3:
                e, n = gr.at(c)
                if field(e, n) > .6 and h01("pool", i, j) < .55:
                    self.stain("stain_damp", e + 2 * h01("pe", i, j), n + 2 * h01("pn", i, j), 2 + 3 * h01("pw", i, j), 1.5 + 2.4 * h01("pl", i, j))

    def loose(self, gr, far, yard_of, trod):
        """In the wider yards, what was set down out on the ground: a stack or a cart beside a way."""
        for c0 in sorted(yard_of):
            i, j = c0 % gr.W, c0 // gr.W
            if i % 9 or j % 9 or h01("loose", i, j) > .5:
                continue
            kind = pick({"crates": 1.4, "cases": 1, "hogsheads": .9, "lumber": 1, "barrels": 1.1, "handcart": .6, "wagon": .5, "dray": .5}, "loosek", i, j)
            w, d = STANDS.get(kind) or self.size[self.I[kind]]
            for go in range(6):                                  # the first place in its square that is clear
                c = c0 + int(h01("loosee", i, j, go) * 9) + gr.W * int(h01("loosen", i, j, go) * 9)
                if c not in yard_of or far[c] < 5 or trod[c]:
                    continue
                turn, (e, n) = math.radians(15 * int(h01("looset", i, j, go) * 24)), gr.at(c)
                f, q = (math.sin(turn), math.cos(turn)), (math.cos(turn), -math.sin(turn))
                at = lambda x, y: (e + q[0] * x + f[0] * y, n + q[1] * x + f[1] * y)
                cells = [gr.cell(*at(sx * (w / 2 + .3), sy * (d / 2 + .3))) for sx in (-1, -.5, 0, .5, 1) for sy in (-1, -.5, 0, .5, 1)]
                if not all(m >= 0 and m in yard_of and gr.g[m] == FREE and not trod[m] for m in cells):
                    continue
                self.put(kind, e, n, math.degrees(turn), int(h01("loosev", i, j) * 4))
                gr.fill([at(-w / 2, -d / 2), at(w / 2, -d / 2), at(w / 2, d / 2), at(-w / 2, d / 2)], ITEM)
                self.stain("stain_straw", e, n, w + 2.2, d + 2.2)
                self.stats["rear.loose"] += 1
                break

    def weeds(self, gr, yard_of, trod):
        """Weeds along the foot of walls, fences and stacked goods, where no way runs."""
        field = lattice("weeds")
        for c in sorted(yard_of):
            if trod[c] or gr.g[c] != FREE:
                continue
            i, j = c % gr.W, c // gr.W
            if h01("weed", i, j) > .075 or not any(0 <= m < len(gr.g) and gr.g[m] in (WALL, FENCE, ITEM) for m in (c + 1, c - 1, c + gr.W, c - gr.W)):
                continue
            e, n = gr.at(c)
            if field(e, n) < .42:
                continue
            self.put("weeds", e, n, 15 * int(h01("wy", i, j) * 12), int(h01("wv", i, j) * 4))

    def build(self, near_ring):
        for box in BOXES:
            self.lay(box)
        rows = []
        for (i, j), (items, grounds) in sorted(self.tiles.items()):
            e, n = (i + .5) * TILE_M, (j + .5) * TILE_M
            rows.append([f"rear_{i}_{j}", e, n, 0.0, 1, 0, 0, near_ring((e, n)), [], items, grounds])
        return rows, self.wear
