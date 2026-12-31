#!/usr/bin/env python3
"""Lay the 1871 town's animals: cows by their sheds, pigs in their pens, hens in their runs, the
O'Learys' five cows and their calf in the yard before their barn, and dogs and cats about the
yards and walks (T-3553, item P11).

    python3 tools/lay_1871_animals.py           # write data/lots/1871.animals.json
    python3 tools/lay_1871_animals.py --check   # the committed file is what this writes
    python3 tools/lay_1871_animals.py --stats   # counts by kind and behaviour

WHY. The audit of 2026-12-14: the lots (tools/lay_1871_lots.py) lay 549 cow sheds, 161 pig pens
and 4,215 hen houses, "but nothing lives in them: no cows, pigs, hens, dogs or cats, not even the
O'Learys' five cows in the barn where the fire began". Colbert and Chamberlin (1871, p. 226) give
the ground north of DeKoven Street as "thickly studded with one-story frame dwellings,
cow-stables, pig-sties, corn-cribs, sheds"; the O'Learys swore that "they had five cows, a horse
and wagon" and that Mrs. O'Leary "milked her cows at 4:30 p.m. and 5 a.m." and peddled the milk
(Andreas vol. 2, p. 708, their affidavit); the barn "contained several cows, a calf and a horse"
(p. 708); Sullivan "attempted to cut loose the horse and cows, but failed to save anything but a
half-burned calf" (p. 709). So the cows are in the barn at night (the fire's hour) and the herd
is drawn in the forty-foot yard by day (reconstructed: no source says where they stood by day).

WHAT IT WRITES. One row an animal or a flock, in decimetres and whole degrees (compass bearing:
0 north, 90 east), deterministic (every draw a hash of the lot's id):

    [species, e, n, heading, seed, behaviour, a, b, count]

  species    1 cow, 2 calf, 3 pig, 4 hen, 5 dog, 6 cat (the renderer's SPECIES codes)
  behaviour  0 stands where it is (a cow tethered at its shed door, a cat at the back step);
             1 roams a box: (e, n) its centre, heading its long axis, a and b its half-length
               and half-width (dm) for the CENTRE of each animal, count animals in it (a flock
               of hens in its run, a yard dog, the O'Learys' herd);
             2 walks a line: from (e, n) along heading for a dm and back (a dog on the walk, a
               pig shuffling along its pen); b is then the animal's scale in hundredths (0: 100).

Every footprint is checked here, with its whole roaming room, against every building of the
context city, every named structure and landmark, every lot's fences, items and yard trees, and
the street trees: nothing stands in a wall, a shed or a fence, and nothing is on a roof. Cows and
hens are in their sheds and coops from dusk to dawn (the renderer draws none then); the herd is
in the barn.

Every animal is RECONSTRUCTED (docs/LIBERTIES.md L-1871-town-animals-3553); the look of each
kind is drawn from period engravings (`SOURCE_IDS`), and its numbers from the lots' own sheds,
pens and coops.
"""
from __future__ import annotations

import argparse
import collections
import hashlib
import json
import math
import sys
from pathlib import Path

from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon, box
from shapely.affinity import rotate, translate

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import lay_1871_lots as lots_tool  # noqa: E402  (its landmark and yard-tree readers)

LOTS = ROOT / "data" / "lots" / "1871.json"
CONTEXT = ROOT / "data" / "context" / "1871.json"
TREES = ROOT / "data" / "street_trees" / "1871.json"
SIDECARS = ROOT / "data" / "sidecars" / "1871"
SOURCES = ROOT / "data" / "sources"
OUT = ROOT / "data" / "lots" / "1871.animals.json"
TICKET = "T-3553"
ITEM = "P11"
LIBERTY = "L-1871-town-animals-3553"
SOURCE_IDS = ["colbert_chamberlin_1871_great_conflagration", "andreas_1885_v2",
              "chicago_board_police_fire_1871_report", "allen_1868_american_cattle",
              "harris_1870_on_the_pig", "browne_1855_american_poultry_yard", "youatt_1871_the_dog",
              "currier_favorite_cat_met_63_550_159"]

SPECIES = {"cow": 1, "calf": 2, "pig": 3, "hen": 4, "dog": 5, "cat": 6}
BEHAVIOURS = {"stand": 0, "box": 1, "line": 2}
# Each kind's footprint (length nose to tail, width), metres, at the scale it is drawn: the
# renderer's shapes are measured against these by tools/test_town_animals_1871.mjs.
FOOT = {"cow": (2.45, .78), "calf": (1.5, .5), "pig": (1.25, .5), "hen": (.42, .22), "dog": (1.05, .36),
        "cat": (.75, .24)}
PIG_SCALE = (.78, .92)       # town hogs and shoats, smaller than Harris's prize Berkshire
PAD = .12                    # clear air kept round every footprint
ITEM_KINDS = {v: k for k, v in lots_tool.ITEMS.items()}
GROUND_KINDS = {v: k for k, v in lots_tool.GROUNDS.items()}
# The lots' items as obstacles: their footprint (w, d) in their own frame, from the renderer's far
# boxes (lots-1871.js FAR_BOX); a clothes line is two posts, the line over head.
ITEM_FOOT = {
    "privy": (1.25, 1.35), "woodshed": (3.0, 2.0), "coalshed": (2.2, 1.8), "woodpile": (2.4, .9), "coop": (1.8, 1.4),
    "cowshed": (3.6, 3.0), "pigpen": (3.0, 2.4), "pump": (.9, .9), "rain_barrel": (.6, .6), "wagon": (1.8, 4.6),
    "dray": (1.7, 5.4), "buggy": (1.7, 4.4), "carriage": (1.9, 5.2), "handcart": (1.1, 1.9), "shrub": (1.3, 1.3),
    "ash_box": (.9, .6), "hitching_post": (.25, .25), "barrels": (1.6, 1.2), "bench": (1.5, .5),
    "clothes_line": (.3, .3), "rear_cottage": (7.3, 5.5), "shanty": (4.9, 3.7), "summer_kitchen": (3.0, 3.2),
    "greenhouse": (3.8, 12.0), "conservatory": (3.4, 6.0),
    # the goods behind the business blocks (T-4643); weeds are no obstacle
    "crates": (2.0, 1.3), "cases": (2.2, 1.6), "hogsheads": (2.1, 1.2), "lumber": (3.8, 1.0), "heap": (2.4, 1.7),
    "hatch": (1.5, 1.8), "platform": (3.2, 1.6), "clutter": (2.0, 1.0),
}
# Dogs and cats a lot keeps, by its class: modest numbers, reconstructed. A share of the dogs
# trots the plank walk before the house instead of keeping the yard.
DOG_SHARE = {"genteel": .05, "trade": .06, "labour": .075}
CAT_SHARE = {"genteel": .07, "trade": .08, "labour": .09}
STREET_DOG = .3
WALK_LINE_M = 1.0            # a dog on the walk keeps this far out from the lot's front line
WALK_RUN_M = (8.0, 22.0)     # how far along the walk it trots before it turns
# The O'Learys' herd (Andreas vol. 2, p. 708: "five cows, a horse and wagon"; "several cows, a
# calf and a horse"): five cows and the calf, in the yard between the cottages and the barn.
OLEARY_COWS = 5


def h01(*parts) -> float:
    s = ":".join(str(p) for p in parts)
    return int(hashlib.sha256(s.encode()).hexdigest()[:12], 16) / float(1 << 48)


def dm(v: float) -> int:
    return int(round(v * 10))


def rect(cx, cy, length, width, bearing_deg):
    """An oriented rectangle in (e, n): `length` along the compass bearing, `width` across."""
    g = box(-width / 2, -length / 2, width / 2, length / 2)      # long axis along +n before turning
    return translate(rotate(g, -bearing_deg, origin=(0, 0)), cx, cy)


class Frame:
    """A lot's frame: x to the house's right as the street sees it, y out of its front."""

    def __init__(self, e, n, bearing):
        b = math.radians(bearing)
        self.e, self.n, self.bearing = e, n, bearing
        self.fe, self.fn = math.sin(b), math.cos(b)
        self.se, self.sn = self.fn, -self.fe

    def w(self, x, y):
        return (self.e + self.se * x + self.fe * y, self.n + self.sn * x + self.fn * y)

    def heading(self, local_deg):
        """The compass bearing of a direction `local_deg` clockwise from the lot's +y (its front)."""
        return (self.bearing + local_deg) % 360


def structure_polys():
    polys = []
    scene = json.loads((ROOT / "data" / "scenes" / "1871.json").read_text())
    for sid in scene.get("structure_ids", []):
        p = SIDECARS / f"{sid}.json"
        if not p.exists():
            continue
        sc = json.loads(p.read_text())
        poly = (sc.get("footprint") or {}).get("polygon")
        if not poly:
            continue
        pl = sc.get("placement") or {}
        th = math.radians(pl.get("rotation_deg", 0))
        c, s = math.cos(th), math.sin(th)
        e0, n0 = pl.get("local_e", 0), pl.get("local_n", 0)
        polys.append((sid, [(e0 + u * c + v * s, n0 - u * s + v * c) for u, v in poly]))
    return polys


class Town:
    def __init__(self):
        self.ctx = json.loads(CONTEXT.read_text())
        self.lots = json.loads(LOTS.read_text())
        self.bld = {b["id"]: b for b in self.ctx["buildings"]}
        geoms, tags = [], []

        def add(g, tag):
            geoms.append(g)
            tags.append(tag)

        for b in self.ctx["buildings"]:
            add(rect(b["e"], b["n"], b["depth_m"], b["width_m"], b["bearing_deg"]), ("building", b["id"]))
        self.structures = structure_polys()
        for sid, pts in self.structures:
            add(Polygon(pts).buffer(0), ("structure", sid))
        landmark, _grounds = lots_tool.landmark_polys()
        for pts in landmark:
            if len(pts) >= 3:
                add(Polygon(pts).buffer(0), ("landmark", None))
        for t in self.ctx.get("trees", []):
            add(Point(t["e"], t["n"]).buffer(.5, 6), ("tree", t["id"]))
        trees = json.loads(TREES.read_text()) if TREES.exists() else {}
        for t in (trees.get("trees") or []) + (trees.get("ground_trees") or []):
            add(Point(t["e"], t["n"]).buffer(.45, 6), ("tree", t.get("id")))
        for e, n in lots_tool.yard_trees():
            add(Point(e, n).buffer(.45, 6), ("tree", "yard"))
        # Every lot's fences and items, in the world.
        self.frames = []
        for li, row in enumerate(self.lots["lots"]):
            bid, e, n, bearing = row[0], row[1], row[2], row[3]
            fr = Frame(e, n, bearing)
            self.frames.append(fr)
            fl, il = row[8], row[9]
            for k in range(0, len(fl) - 4, 5):
                a, c = fr.w(fl[k + 1] / 10, fl[k + 2] / 10), fr.w(fl[k + 3] / 10, fl[k + 4] / 10)
                if math.dist(a, c) > .05:
                    add(LineString([a, c]).buffer(.08, 2), ("fence", li))
            for k in range(0, len(il) - 4, 5):
                kind = ITEM_KINDS.get(il[k])
                if not kind or kind == "weeds":
                    continue
                w, d = ITEM_FOOT[kind]
                if kind == "woodpile":
                    w = max(1.2, il[k + 4] / 10)            # its length rides in its variant
                cx, cy = fr.w(il[k + 1] / 10, il[k + 2] / 10)
                # the item's own x runs along the lot's x turned by its yaw (lots-1871.js rot = theta - yaw)
                hd = fr.heading(il[k + 3] * 15)
                add(rect(cx, cy, d, w, hd), ("item", (li, k // 5, kind)))
        self.geoms, self.tags = geoms, tags
        self.tree = STRtree(geoms)

    def clear(self, g, allow=()):
        """Whether `g` is clear of every obstacle (but those `allow` accepts)."""
        for i in self.tree.query(g, predicate="intersects"):
            if self.tags[i] in allow or any(a(self.tags[i]) for a in allow if callable(a)):
                continue
            return False
        return True


def lay():
    T = Town()
    rows, stats = [], collections.Counter()
    placed = []          # footprints laid so far (their roaming room), so no two kinds share ground
    placed_tree = None

    def free(g):
        return all(not g.intersects(p) for p in placed_near(g))

    grid = collections.defaultdict(list)

    def placed_near(g):
        x0, y0, x1, y1 = g.bounds
        out = []
        for gx in range(int(x0 // 20) - 1, int(x1 // 20) + 2):
            for gy in range(int(y0 // 20) - 1, int(y1 // 20) + 2):
                out.extend(grid.get((gx, gy), ()))
        return out

    def take(g):
        x0, y0, x1, y1 = g.bounds
        for gx in range(int(x0 // 20), int(x1 // 20) + 1):
            for gy in range(int(y0 // 20), int(y1 // 20) + 1):
                grid[(gx, gy)].append(g)

    def row(sp, e, n, heading, seed, beh, a=0, b=0, count=1):
        rows.append([SPECIES[sp], dm(e), dm(n), int(round(heading)) % 360, seed, BEHAVIOURS[beh], dm(a), dm(b), count])
        stats[f"{sp}.{beh}"] += count
        stats[sp] += count

    def room(cx, cy, heading, a, b, sp, pad=PAD):
        """The ground a roamer's footprint can cover: its centre's box grown by half its length."""
        L, W = FOOT[sp]
        r = L / 2 + pad
        return rect(cx, cy, 2 * a + 2 * r, 2 * b + 2 * r, heading)

    # ---- the O'Learys' herd --------------------------------------------------------------------
    def sc(sid):
        return json.loads((SIDECARS / f"{sid}.json").read_text())
    barn, cottage = sc("oleary_barn_1871"), sc("oleary_cottage_1871")
    bp, cp = barn["placement"], cottage["placement"]
    bw, bd = barn["footprint"]["polygon"][2]
    cw, cd = cottage["footprint"]["polygon"][2]
    rot = bp["rotation_deg"]
    # The yard between the cottages' backs and the barn's south wall, the barn's own width and the
    # cottage's west wall: in the barn's frame (u east, v north), barn at v 0..bd.
    th = math.radians(rot)
    c, s = math.cos(th), math.sin(th)
    to_world = lambda u, v: (bp["local_e"] + u * c + v * s, bp["local_n"] - u * s + v * c)  # noqa: E731
    cot_back = cp["local_n"] + cd - bp["local_n"]          # the cottage's back, in the barn's v
    u0, u1 = min(0.0, cp["local_e"] - bp["local_e"]) + .25, bw + .35
    v0, v1 = cot_back + .5, -.45
    ucen, vcen = (u0 + u1) / 2, (v0 + v1) / 2
    ya, yb = (v1 - v0) / 2, (u1 - u0) / 2                   # long axis north-south
    # the herd's centres keep a cow's half-width from the side walls and half its length from the ends
    a, b = ya - FOOT["cow"][0] / 2, yb - FOOT["cow"][1] / 2 - .1
    cen = to_world(ucen, vcen)
    yard = rect(*cen, 2 * ya, 2 * yb, rot % 360)
    own = {("structure", "oleary_barn_1871"), ("structure", "oleary_cottage_1871")}
    if not T.clear(yard.buffer(-.05), allow=own):
        hits = [T.tags[i] for i in T.tree.query(yard.buffer(-.05), predicate="intersects")]
        raise SystemExit(f"the O'Leary yard is not clear: {hits[:6]}")
    row("cow", *cen, rot, 0, "box", a, b, OLEARY_COWS)
    row("calf", *cen, rot, 1, "box", a, b, 1)
    stats["oleary_herd"] = OLEARY_COWS + 1
    take(yard)
    oleary = {"structure": "oleary_barn_1871", "centre": [round(cen[0], 2), round(cen[1], 2)],
              "half_m": [round(a, 2), round(b, 2)], "bearing_deg": round(rot % 360, 2), "cows": OLEARY_COWS, "calves": 1,
              "yard_m": [round(2 * yb, 2), round(2 * ya, 2)]}

    # ---- the lots ------------------------------------------------------------------------------
    for li, lot in enumerate(T.lots["lots"]):
        bid, e, n, bearing, cls_i = lot[0], lot[1], lot[2], lot[3], lot[4]
        if bid.startswith("rear_"):
            continue                  # the shared ground behind the business blocks is nobody's yard (T-4643)
        cls = T.lots["classes"][cls_i]
        fr = T.frames[li]
        fl, il, gl = lot[8], lot[9], lot[10]
        b = T.bld.get(bid)
        items = [(ITEM_KINDS.get(il[k]), il[k + 1] / 10, il[k + 2] / 10, il[k + 3], il[k + 4], k // 5)
                 for k in range(0, len(il) - 4, 5)]
        grounds = [(GROUND_KINDS.get(gl[k]), gl[k + 1] / 10, gl[k + 2] / 10, gl[k + 3] / 10, gl[k + 4] / 10)
                   for k in range(0, len(gl) - 4, 5)]
        mine = lambda tag, kinds=None: tag[0] == "item" and tag[1][0] == li and (kinds is None or tag[1][2] in kinds)  # noqa: E731
        seed = int(h01(bid, "animal-seed") * 1000)

        for kind, x, y, yaw, var, idx in items:
            if kind == "cowshed":
                # One cow at the shed's door, tethered, standing along the shed's front (the door
                # faces the house, the lot's +y; lots-1871.js's model -z): a cow a shed.
                own = ("item", (li, idx, "cowshed"))
                done = False
                for dy, dx, turn in ((2.15, 0, 90), (2.15, .5, 90), (2.15, -.5, 90), (2.45, 0, 90), (2.8, 0, 90), (2.9, .4, 0)):
                    cx, cy = fr.w(x + dx, y + dy)
                    hd = fr.heading(turn + (180 if h01(bid, "cowside") < .5 else 0))
                    g = rect(cx, cy, FOOT["cow"][0] + 2 * PAD, FOOT["cow"][1] + 2 * PAD, hd)
                    if T.clear(g) and free(g):
                        row("cow", cx, cy, hd, seed, "stand")
                        take(g)
                        done = True
                        break
                if not done:
                    stats["cow_in_shed"] += 1     # stays in its shed: no clear ground before the door
            elif kind == "pigpen":
                # Two pigs in the pen's open half (lots-1871.js: its front wall at model z -1.15, the
                # lean-to at x 0.5..1.5, the trough at (-0.6, -0.6)), side by side, shuffling along
                # their own lines; a third, a shoat, in some.
                own = ("item", (li, idx, "pigpen"))
                # the pen's model +x runs along the lot's +x (lay_1871_lots lays every pen unturned)
                ax_hd = fr.heading(90 + yaw * 15)
                spots = [(-.5, .72, 0, PIG_SCALE[1]), (-.5, .26, 180, PIG_SCALE[0])]
                if h01(bid, "shoat") < .3:
                    spots.append((-.42, -.16, 0, .52))
                ok = 0
                th_i = math.radians(yaw * 15)
                for mx, mz, turn, scale in spots:
                    # model (x, z) -> lot (x, y): model x along the lot's x, model -z along its +y,
                    # both turned clockwise by the pen's yaw
                    lx = x + mx * math.cos(th_i) - mz * math.sin(th_i)
                    ly = y - mx * math.sin(th_i) - mz * math.cos(th_i)
                    cx, cy = fr.w(lx, ly)
                    hd = (ax_hd + turn) % 360
                    L = FOOT["pig"][0] * scale
                    g = rect(cx, cy, L, FOOT["pig"][1] * scale, hd)
                    if T.clear(g, allow=(own,)) and free(g):
                        # shuffles 0.15 m either way along its line: the line starts 0.15 back
                        sx, sy = cx - .15 * math.sin(math.radians(hd)), cy - .15 * math.cos(math.radians(hd))
                        rows.append([SPECIES["pig"], dm(sx), dm(sy), int(round(hd)) % 360, seed + ok,
                                     BEHAVIOURS["line"], 3, int(round(scale * 100)), 1])
                        stats["pig.line"] += 1
                        stats["pig"] += 1
                        take(g)
                        ok += 1
                if not ok:
                    stats["pig_pen_empty"] += 1
            elif kind == "coop":
                own = ("item", (li, idx, "coop"))
                count = 3 + int(h01(bid, "hens") * 4)        # three to six hens
                run = next(((gx, gy, gw, gl_) for gk, gx, gy, gw, gl_ in grounds
                            if gk == "run" and abs(gx - x) < .05 and gy > y), None)
                if run:
                    gx, gy, gw, gl_ = run
                    cx, cy = fr.w(gx, gy)
                    hd = fr.heading(0)
                    a_, b_ = gl_ / 2 - FOOT["hen"][0] / 2 - .2, gw / 2 - FOOT["hen"][0] / 2 - .2
                    g = room(cx, cy, hd, a_, b_, "hen", pad=.02)
                    # the run's own lath fence is its bound: inside it, nothing else may stand
                    if a_ > .2 and b_ > .2 and T.clear(g.buffer(-.02)) and free(g):
                        row("hen", cx, cy, hd, seed, "box", a_, b_, count)
                        take(g)
                        continue
                # no run: two or three hens scratching about the hen house, before its ramp first
                laid = False
                for dx, dy, turn, a_, b_ in ((0, 1.95, 90, .45, .3), (.7, 1.9, 90, .4, .25), (-.7, 1.9, 90, .4, .25),
                                             (0, 2.5, 90, .45, .3), (1.55, .1, 0, .35, .2), (-1.55, .1, 0, .35, .2),
                                             (0, 1.85, 90, .2, .15), (1.4, 1.4, 0, .2, .15), (-1.4, 1.4, 0, .2, .15)):
                    cx, cy = fr.w(x + dx, y + dy)
                    hd = fr.heading(turn)
                    g = room(cx, cy, hd, a_, b_, "hen")
                    if T.clear(g) and free(g):
                        row("hen", cx, cy, hd, seed, "box", a_, b_, min(count, 2 + int(h01(bid, "hens2") * 2)))
                        take(g)
                        laid = True
                        break
                if not laid:
                    stats["hens_in_coop"] += count

        if b is None:
            continue
        hw, d = b["width_m"] / 2, b["depth_m"]
        # ---- a dog ----------------------------------------------------------------------------
        if h01(bid, "dog") < DOG_SHARE[cls]:
            laid = False
            if h01(bid, "streetdog") < STREET_DOG and b.get("yard_m") is not None:
                # on the walk before the house: from the lot's front line, out along the walk
                y_line = d / 2 + float(b.get("yard_m") or 0) + WALK_LINE_M
                run = WALK_RUN_M[0] + (WALK_RUN_M[1] - WALK_RUN_M[0]) * h01(bid, "walkrun")
                x_start = -run / 2 + (h01(bid, "walkoff") - .5) * 4
                a0, a1 = fr.w(x_start, y_line), fr.w(x_start + run, y_line)
                hd = fr.heading(90)
                line = LineString([a0, a1]).buffer(FOOT["dog"][1] / 2 + PAD, 2)
                cap = LineString([fr.w(x_start - .6, y_line), fr.w(x_start + run + .6, y_line)]).buffer(FOOT["dog"][1] / 2 + PAD, 2)
                if T.clear(cap) and free(cap):
                    row("dog", *a0, hd, seed, "line", run, 0)
                    take(cap)
                    stats["dog_on_walk"] += 1
                    laid = True
            if not laid:
                # the yard: the clear ground inside the back gate (lay_1871_lots keeps it free)
                gate = next(((gx, gy, gw, gl_) for gk, gx, gy, gw, gl_ in grounds
                             if gk == "worn" and abs(gw - 3.2) < .06 and abs(gl_ - 3.0) < .06), None)
                if gate:
                    gx, gy, gw, gl_ = gate
                    cx, cy = fr.w(gx, gy + .25)
                    hd = fr.heading(90)
                    a_, b_ = .55, .35
                    g = room(cx, cy, hd, a_, b_, "dog")
                    if T.clear(g) and free(g):
                        row("dog", cx, cy, hd, seed, "box", a_, b_)
                        take(g)
                        stats["dog_in_yard"] += 1
                        laid = True
            if not laid:
                stats["dog_no_room"] += 1
        # ---- a cat ----------------------------------------------------------------------------
        if h01(bid, "cat") < CAT_SHARE[cls]:
            laid = False
            side = 1 if h01(bid, "catside") < .5 else -1
            for x, y, turn in ((side * hw * .45, -d / 2 - .55, 90), (-side * hw * .45, -d / 2 - .55, 270),
                               (0, -d / 2 - .8, 180), (side * (hw - .5), -d / 2 - 1.3, 0)):
                cx, cy = fr.w(x, y)
                hd = fr.heading(turn + 40 * (h01(bid, "catturn") - .5))
                g = rect(cx, cy, FOOT["cat"][0] + 2 * PAD, FOOT["cat"][0] * .8 + 2 * PAD, hd)  # room to turn and lie
                if T.clear(g) and free(g):
                    row("cat", cx, cy, hd, seed, "stand")
                    take(g)
                    laid = True
                    break
            if not laid:
                stats["cat_no_room"] += 1

    stats["lots"] = len(T.lots["lots"])
    return rows, stats, oleary


def load_sources(ids):
    out = {}
    for sid in ids:
        rec = json.loads((SOURCES / f"{sid}.json").read_text())
        out[sid] = {k: rec[k] for k in ("citation", "url", "locator", "rights_status") if k in rec}
    return out


def generate():
    rows, stats, oleary = lay()
    digest = hashlib.sha256()
    for p in (LOTS, CONTEXT, TREES, SIDECARS / "oleary_barn_1871.json", SIDECARS / "oleary_cottage_1871.json"):
        if p.exists():
            digest.update(p.read_bytes())
    doc = {
        "_doc": (__doc__ or "").strip().split("\n\n")[0],
        "kind": "chicago4d_town_animals_1871_v1",
        "scene": "1871",
        "target_date": "1871-10-08",
        "ticket": TICKET,
        "item": ITEM,
        "liberty": LIBERTY,
        "generated_by": "tools/lay_1871_animals.py",
        "grade": "reconstructed",
        "inputs_sha256": digest.hexdigest(),
        "sources": load_sources(SOURCE_IDS),
        "units": "decimetres in the scene's local metres (e east, n north); heading a compass bearing in degrees",
        "row": ["species", "e", "n", "heading", "seed", "behaviour", "a", "b", "count"],
        "species": SPECIES,
        "behaviours": BEHAVIOURS,
        "footprint_m": {k: list(v) for k, v in FOOT.items()},
        "hours": {"cow": ["05:30", "19:00"], "calf": ["05:30", "19:00"], "hen": ["06:00", "18:30"]},
        "hours_note": ("Mrs. O'Leary milked at 4:30 p.m. and 5 a.m. (Andreas vol. 2, p. 708); cows and hens are in their "
                       "sheds, barn and coops outside these hours, and none is drawn. Pigs, dogs and cats are about at "
                       "every hour (lying down at night)."),
        "oleary": oleary,
        "card": {
            "title": "Town animals, 1871",
            "grade": "reconstructed",
            "says": ("No source records the animals of any lot but one: the O'Learys swore to five cows, a horse and "
                     "wagon at 137 DeKoven Street. The West Division's blocks were 'thickly studded with ... cow-stables, "
                     "pig-sties, corn-cribs, sheds' (Colbert and Chamberlin, 1871). Every cow, pig, hen, dog and cat here "
                     "stands by a shed, pen or coop the lots lay, or in a yard or on a walk, in numbers we chose; their "
                     "looks are drawn from engravings in period books on cattle, pigs, poultry and dogs, and a print of a cat."),
        },
        "statistics": dict(sorted(stats.items())),
        "rows": rows,
    }
    text = json.dumps(doc, separators=(",", ":"), ensure_ascii=False) + "\n"
    return text, stats


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--stats", action="store_true")
    a = ap.parse_args()
    text, stats = generate()
    if a.stats:
        for k, v in sorted(stats.items()):
            print(f"{k:24} {v}")
    if a.check:
        if not OUT.exists() or OUT.read_text() != text:
            print(f"{OUT.relative_to(ROOT)} is stale: run python3 tools/lay_1871_animals.py", file=sys.stderr)
            return 1
        print(f"1871 town animals: {len(json.loads(text)['rows'])} rows re-derived, {OUT.relative_to(ROOT)} current")
        return 0
    OUT.write_text(text)
    print(f"1871 town animals: {len(json.loads(text)['rows'])} rows written to {OUT.relative_to(ROOT)} ({len(text) / 1e3:.0f} kB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
