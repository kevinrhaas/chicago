#!/usr/bin/env python3
"""T-3877: the vessels of the port of Chicago on 8 October 1871, laid at the quays, in the
outer basin and in the offing.

Kevin, 2026-11-29 (after the working ground of T-3871, which named the gap): vessels in the 1871
river and harbour, "schooners, propellers and tugs at the quays and in the harbour, as the Ruger
1868 view shows them crowded".

What the sources give:

  - Andreas, History of Chicago II (1885), p. 73: 12,330 arrivals at the port in 1871, and the
    vessels owned at Chicago that year, 84 steam, 333 sail and 233 canal boats; the harbour shut
    for at least three months of the year.
  - Andreas II, p. 77, "Losses of Vessels in the Great Fire": "A number of vessels in the Chicago
    River, at the time of the fire, escaped by being towed up the North Branch, but the following
    were destroyed": the propeller Navarino, the schooners N. C. Ford, Stampede, Ellington and
    Eclipse, the barks Fontenelle, Glen Beulah and Valetta, and the barge Green Bay.
  - Colbert & Chamberlin, Chicago and the Great Conflagration (1871), pp. 130-131: over fifty
    arrivals a day in 1870, Sundays included; p. 224, sufferers "taken up by tugs and propellers";
    p. 232, "a stray schooner, which, for want of a tug, had been unable to escape earlier from the
    south branch" and a brig in the stream calling to every tug; p. 259, from the light-house, "a
    large propeller, fastened to the dock a short distance up the river, took fire and burned";
    p. 260, the tug Clifford steamed down the river on the Monday afternoon; p. 280, the river
    "encumbered ... with black hulks of vessels".
  - The Ruger view of 1868: masts thick along the main river and the branches near the forks,
    schooners, barks, propellers and tugs in the offing.

None of them puts a hull at a quay. So everything here is LAID, by a seeded hand inside those
bounds, and declared (liberty L-fleet-1871-3877): the kinds by reach, how thick they lie, which
way each points, its paint, where the nine named losses lay (on quays the fire reached; the
Navarino a short way up from the light-house, where Colbert's party watched a propeller burn).

Every berth is checked against the scene's own ground (the e1871_prefire heightfield, water
below 0), the quay decks, the landmarks (piers, breakwaters, sheds), the swing of every bridge,
the other hulls and the two working routes; a berth that fails is not laid.

    python3 tools/lay_fleet_1871.py          write data/boats/vessels_1871.json
    python3 tools/lay_fleet_1871.py --check  refuse a file that is not what this writes
"""
from __future__ import annotations

import argparse
import json
import math
import random
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import lay_vessels as lv  # noqa: E402  (the heightfield reader, as terrain.js reads it)

ROOT = HERE.parent
DATA = ROOT / "data"
OUT = DATA / "boats" / "vessels_1871.json"
TICKET = "T-3877"
LIBERTY = "L-fleet-1871-3877"
SEED = 18711008
lv.EPOCH["1871"] = "e1871_prefire"

# The hulls, as fleet-model.js FLEET_KINDS builds them (metres).
KINDS = {
    "schooner": {"L": 33, "B": 8.0, "T": 2.4},
    "schooner3": {"L": 41, "B": 8.8, "T": 2.7},
    "bark": {"L": 43, "B": 9.2, "T": 2.8},
    "propeller": {"L": 58, "B": 9.6, "T": 2.9},
    "tug": {"L": 22, "B": 5.4, "T": 2.1},
    "canal_boat": {"L": 29.5, "B": 5.3, "T": 1.3},
    # T-4145: B is her breadth over the guards (fleet-model.js: hull 9.0 m, guards 2.6 m each side).
    "sidewheeler": {"L": 60, "B": 14.2, "T": 2.4},
}
KIND_WORDS = {
    "schooner": "schooner", "schooner3": "three-masted schooner", "bark": "bark",
    "propeller": "propeller", "tug": "tug", "canal_boat": "canal boat", "sidewheeler": "side-wheel steamer",
}
# Which kinds lie in each reach, and how thickly (the Ruger view's crowding: the main river and
# the branches near the forks thickest, thinning upstream). All reconstructed.
MIX = {
    "main_stem": {"propeller": 0.24, "schooner": 0.3, "schooner3": 0.16, "bark": 0.1, "tug": 0.14, "canal_boat": 0.06},
    "north_branch": {"schooner": 0.44, "schooner3": 0.2, "tug": 0.12, "propeller": 0.08, "bark": 0.06, "canal_boat": 0.1},
    "south_branch": {"schooner": 0.34, "schooner3": 0.14, "canal_boat": 0.3, "tug": 0.1, "propeller": 0.06, "bark": 0.06},
    "north_branch_canal": {"schooner": 0.45, "canal_boat": 0.35, "tug": 0.2},
}
FORKS = (-34.16, -33.42)
# T-4005: the hulls along the Illinois Central's slips at the mouth (plan.json `slips` whose id
# starts ic_): grain vessels at the elevators, propellers at the freight houses. Reconstructed.
SLIP_MIX = {"schooner": 0.3, "schooner3": 0.25, "propeller": 0.25, "bark": 0.12, "tug": 0.08}
SLIP_FILL = 0.85        # the share of each wall's berths taken
PAINT = {   # sRGB topsides, with weights (the lakes' general practice: L-fleet-1871-3877)
    "sail": [([222, 218, 206], 0.45), ([30, 29, 28], 0.35), ([36, 54, 44], 0.1), ([118, 120, 116], 0.1)],
    "bark": [([30, 29, 28], 0.7), ([222, 218, 206], 0.3)],
    "propeller": [([226, 222, 210], 0.55), ([30, 29, 28], 0.3), ([196, 182, 150], 0.15)],
    "tug": [([28, 27, 26], 0.6), ([84, 42, 32], 0.2), ([34, 52, 42], 0.2)],
    "canal_boat": [([222, 218, 206], 0.3), ([60, 92, 64], 0.25), ([128, 48, 36], 0.2), ([180, 140, 72], 0.25)],
    "sidewheeler": [([234, 230, 218], 0.8), ([214, 204, 178], 0.2)],
}
# T-4145: the passenger side-wheelers of the lake lines among the main river's steamers. Laid last,
# over propellers already at the main river's quays (none with a hull rafted outboard), so nothing
# else in the port moves: each takes her propeller's berth, stood off by the extra reach of her
# guards, and only where her guards clear every quay, pier, hull and route. Reconstructed
# (L-fleet-sidewheelers-1871-4145): which berths, and that there were this many.
SIDEWHEELERS = 6
SIDEWHEEL_SEED = 4145
CLEAR_HULL_M = 1.2        # a hull's side to another's (moored alongside, rafted)
CLEAR_FIXED_M = 2.5       # to a pier, a breakwater, a shed, another quay
CLEAR_ROUTE_M = 9.0        # to a working route's line (a tug's half beam and room to pass)
BRIDGE_PAD_M = 8.0        # past a swing bridge's half length, all round its pivot
WIND_FROM = 225           # the accounts' south-west wind of the 8th (data/fire/1871.json)

SRC = {
    "andreas_73": {"source": "andreas_1885_v2", "locator": "p. 73: arrivals at the port in 1871, 12,330; owned at Chicago in 1871, 84 steam vessels, 333 sail and 233 canal boats; the harbour closed at least three months of the year."},
    "andreas_77": {"source": "andreas_1885_v2", "locator": "p. 77, 'Losses of Vessels in the Great Fire': 'A number of vessels in the Chicago River, at the time of the fire, escaped by being towed up the North Branch, but the following were destroyed': the propeller Navarino; the schooners N. C. Ford, Stampede, Ellington and Eclipse; the barks Fontenelle, Glen Beulah and Valetta; the barge Green Bay."},
    "colbert_130": {"source": "colbert_chamberlin_1871_great_conflagration", "locator": "pp. 130-131: 12,739 vessel arrivals in 1870; from April to December, 'an average of over 50 per day, including Sundays'; 644 vessels owned in Chicago."},
    "colbert_259": {"source": "colbert_chamberlin_1871_great_conflagration", "locator": "p. 259: from the light-house pier, 'A large propeller, fastened to the dock a short distance up the river, took fire and burned'; 'Several propellers moved down near the mouth of the river, and took on board several hundred fugitives and steamed out into the lake'."},
    "colbert_260": {"source": "colbert_chamberlin_1871_great_conflagration", "locator": "p. 260: 'Between three and four o'clock P. M., the tug “Clifford” steamed down the river, having escaped from the burning district, and tied up to the dock near the light-house.'"},
    "colbert_232": {"source": "colbert_chamberlin_1871_great_conflagration", "locator": "p. 232: 'a stray schooner, which, for want of a tug, had been unable to escape earlier from the south branch, came up, and the bridge must be opened'."},
    "colbert_280": {"source": "colbert_chamberlin_1871_great_conflagration", "locator": "p. 280: 'The turbid river was encumbered with masses of charred wood, with black hulks of vessels, and skeletons of fallen bridges.'"},
    "ruger": {"source": "ruger_1868_chicago_panorama", "locator": "The 1868 view: masts thick along the main river and the branches near the forks; schooners, barks, propellers and tugs at anchor and under way in the offing."},
}
# The nine the fire destroyed (Andreas II p. 77), each with the kind he names. The barge's rig is
# not given: lake barges of 1871 were sailing hulls towed in consort, so she is drawn as a big
# schooner (our reading). The Navarino lies a short way up from the light-house (Colbert p. 259's
# propeller is ours to identify with her: neither book says it was she).
NAMED_LOSSES = [
    ("navarino", "Navarino", "propeller", "north_mouth", "The propeller"),
    ("n_c_ford", "N. C. Ford", "schooner", "burnt", "The schooner"),
    ("stampede", "Stampede", "schooner", "burnt", "The schooner"),
    ("ellington", "Ellington", "schooner", "burnt", "The schooner"),
    ("eclipse", "Eclipse", "schooner", "burnt", "The schooner"),
    ("fontenelle", "Fontenelle", "bark", "burnt", "The bark"),
    ("glen_beulah", "Glen Beulah", "bark", "burnt", "The bark"),
    ("valetta", "Valetta", "bark", "burnt", "The bark"),
    ("green_bay", "Green Bay", "schooner3", "burnt", "The barge"),
]

# The working routes (local E/N metres). The tug's round runs out of the river between the
# piers on the south half of the channel, round the pier heads in the offing and in again on the
# north half. The sailing round is a long reach across the wind well out in the offing.
TUG_MARKS = [(1150, 192), (1350, 170), (1560, 162), (1800, 148), (2040, 146), (2250, 140), (2420, 180),
             (2450, 270), (2340, 300), (2220, 240), (2160, 176), (2060, 174), (1800, 174), (1560, 180), (1340, 188)]
OFFING = {"centre": (2850, 300), "along_deg": 135, "a": 560, "b": 170}
ANCHOR_AREAS = {
    # inside the 1870 breakwater: the outer basin off the Illinois Central's ground
    "outer_basin": {"poly": [(1600, 60), (2075, 30), (2075, -540), (1600, -540)], "count": 9,
                    "mix": {"schooner": 0.35, "schooner3": 0.25, "propeller": 0.2, "bark": 0.12, "canal_boat": 0.08}},
    # the open lake off the harbour, where vessels waited for a tug or a berth
    "offing": {"poly": [(2200, -700), (3300, -700), (3300, 1100), (2200, 1100)], "count": 12,
               "mix": {"schooner": 0.35, "schooner3": 0.3, "bark": 0.2, "propeller": 0.15}},
}
MOVERS = [
    # (id, kind, route, start fraction, speed m/s)
    ("tug_round_1", "tug", "tug_round", 0.0, 3.2),
    ("tug_round_2", "tug", "tug_round", 0.47, 3.2),
    ("tug_tow", "tug", "tug_round", 0.24, 2.6),
    ("offing_1", "schooner3", "offing_round", 0.0, 3.0),
    ("offing_2", "schooner", "offing_round", 0.26, 3.0),
    ("offing_3", "schooner3", "offing_round", 0.52, 3.0),
    ("offing_4", "schooner", "offing_round", 0.77, 3.0),
]
TOW_GAP_M = 48.0


def r2(v):
    return round(v + 0.0, 2)


def inside(pt, poly):
    return lv.inside(pt, poly)


def poly_dist(p, poly):
    return lv.poly_dist(p, poly)


def outline(e, n, bearing, L, B):
    """The hull's waterline outline, every 2 m round it (bow to stern down both sides)."""
    return lv.hull_points(e, n, bearing, L, B, step=2.0)


def unit(b):
    return math.sin(math.radians(b)), math.cos(math.radians(b))


def pick(rng, table):
    items = list(table.items()) if isinstance(table, dict) else table
    total = sum(w for _, w in items)
    x = rng.random() * total
    for k, w in items:
        if x < w:
            return k
        x -= w
    return items[-1][0]


def catmull_closed(marks, step):
    """A closed curve through `marks`, every `step` metres, each point with its heading."""
    pts, _total = lv.catmull_closed(marks, step)
    n = len(pts)
    return [(p[0], p[1], lv.bearing_of(pts[(i - 1) % n], pts[(i + 1) % n])) for i, p in enumerate(pts)]


def route_len(pts):
    return sum(math.hypot(pts[(i + 1) % len(pts)][0] - p[0], pts[(i + 1) % len(pts)][1] - p[1]) for i, p in enumerate(pts))


def route_tug():
    pts = catmull_closed(TUG_MARKS, 6.0)
    return pts


def route_offing():
    c, a, b = OFFING["centre"], OFFING["a"], OFFING["b"]
    ue, un = unit(OFFING["along_deg"])
    ve, vn = un, -ue
    marks = []
    for i in range(24):
        t = 2 * math.pi * i / 24
        x, y = a * math.cos(t), b * math.sin(t)
        marks.append((c[0] + ue * x + ve * y, c[1] + un * x + vn * y))
    return catmull_closed(marks, 8.0)


def seg_points(pts):
    return [(p[0], p[1]) for p in pts]


class World:
    def __init__(self):
        self.ground = lv.Ground("1871")
        ctx = json.loads((DATA / "context" / "1871.json").read_text())
        plan = json.loads((DATA / "context" / "1871" / "plan.json").read_text())
        marks = json.loads((DATA / "landmarks" / "1871.json").read_text())
        fire = json.loads((DATA / "fire" / "1871.json").read_text())
        self.quays = [w for w in ctx["walk_decks"] if w["kind"] == "quay"]
        self.decks = [w["pts"] for w in ctx["walk_decks"]]
        self.fixed = [L["pts"] for L in marks["landmarks"]]
        self.bridges = [(b["point"], (b.get("reported_length_m") or 55.0) / 2 + BRIDGE_PAD_M) for b in plan["bridges"]]
        self.burnt = [z["local"] for z in fire["zones"] if z["id"] in ("south_division", "north_division", "west_division")]
        self.hulls = []          # outlines laid so far
        self.routes = []         # sampled route points

    def wet(self, pt, depth=0.3):
        return self.ground.h(pt[0], pt[1]) < -depth

    def ok(self, pts, centre_line, why):
        for p in centre_line:
            if not self.wet(p, 1.0):
                return f"{why}: the keel at ({p[0]:.0f}, {p[1]:.0f}) is not in water a metre deep"
        for p in pts:
            if not self.wet(p, 0.1):
                return f"{why}: ({p[0]:.0f}, {p[1]:.0f}) is ashore"
        for (bp, r) in self.bridges:
            if any(math.hypot(p[0] - bp[0], p[1] - bp[1]) < r for p in pts):
                return f"{why}: in a bridge's swing"
        for d in self.decks:
            if any(inside(p, d) for p in pts) or any(poly_dist(p, d) < 0.3 for p in centre_line):
                return f"{why}: on a quay deck"
        for f in self.fixed:
            if any(inside(p, f) or poly_dist(p, f) < CLEAR_FIXED_M for p in pts):
                return f"{why}: on a pier, breakwater or shed"
        for h in self.hulls:
            if any(inside(p, h) or poly_dist(p, h) < CLEAR_HULL_M for p in pts):
                return f"{why}: on another hull"
        for q in self.routes:
            if any(math.hypot(p[0] - q[0], p[1] - q[1]) < CLEAR_ROUTE_M for p in pts):
                return f"{why}: across a working route"
        return None

    def burnt_at(self, pt):
        return any(inside(pt, z) for z in self.burnt)


def water_edge(q):
    """A quay's water edge (the side of its deck away from its land edge), its outward unit
    vector and the land edge's middle."""
    le = q["land_edge"]
    pts = q["pts"]
    lm = ((le[0][0] + le[1][0]) / 2, (le[0][1] + le[1][1]) / 2)
    far = sorted(pts, key=lambda p: -abs((p[0] - le[0][0]) * (le[1][1] - le[0][1]) - (p[1] - le[0][1]) * (le[1][0] - le[0][0])))[:2]
    wm = ((far[0][0] + far[1][0]) / 2, (far[0][1] + far[1][1]) / 2)
    ux, uy = wm[0] - lm[0], wm[1] - lm[1]
    L = math.hypot(ux, uy) or 1
    return far, (ux / L, uy / L), lm, wm


def quay_key(q):
    # quay_<river words>_<seg>_<side>_<bay>, and a bay a slip or a lot line cuts carries
    # its piece after it (_p0, _l0: T-3947): (river, side, seg, (bay, piece)).
    m = re.match(r"^.*_(\d+)_(left|right)_(\d+)(?:_([a-z]\d+))?$", q["id"])
    if not m:
        raise ValueError(f"quay id {q['id']!r} is not quay_<river>_<seg>_<side>_<bay>[_<piece>]")
    return (q["river_id"], m.group(2), int(m.group(1)), (int(m.group(3)), m.group(4) or ""))


def rng_paint(rng, kind):
    table = PAINT["sail"] if kind in ("schooner", "schooner3") else PAINT[kind]
    return pick(rng, [(tuple(c), w) for c, w in table])


def build():
    W = World()
    rng = random.Random(SEED)
    tug_pts = route_tug()
    off_pts = route_offing()
    for p in tug_pts:
        if not W.wet(p, 1.5):
            raise SystemExit(f"lay_fleet_1871: the tug's round runs ashore at ({p[0]:.0f}, {p[1]:.0f})")
        for f in W.fixed:
            if inside(p[:2], f) or poly_dist(p[:2], f) < 10:
                raise SystemExit(f"lay_fleet_1871: the tug's round runs onto a pier at ({p[0]:.0f}, {p[1]:.0f})")
    for p in off_pts:
        if not W.wet(p, 1.5):
            raise SystemExit(f"lay_fleet_1871: the sailing round runs ashore at ({p[0]:.0f}, {p[1]:.0f})")
    W.routes = seg_points(tug_pts) + seg_points(off_pts)

    vessels, refused = [], {}

    def refuse(why):
        k = why.split(": ", 1)[1] if ": " in why else why
        refused[k] = refused.get(k, 0) + 1

    def moored_at(q, kind, along_shift=0.0, flip=None, side=None):
        """A hull alongside quay `q`: her inner side `side` metres off the deck's water edge, or
        (None) as near it as the bank under the deck lets her float, at most 8 m off. Returns
        (e, n, bearing, bank point, the side's offset)."""
        far, (ox, oy), lm, wm = water_edge(q)
        ex, ey = far[1][0] - far[0][0], far[1][1] - far[0][1]
        el = math.hypot(ex, ey) or 1
        ex, ey = ex / el, ey / el
        k = KINDS[kind]
        b = math.degrees(math.atan2(ex, ey)) % 360
        if flip if flip is not None else rng.random() < 0.5:
            b = (b + 180) % 360
        def at(sd):
            off = sd + k["B"] / 2
            return wm[0] + ox * off + ex * along_shift, wm[1] + oy * off + ey * along_shift
        if side is None:
            side = 0.7
            while side < 8.0:
                cx, cy = at(side)
                inner = [(cx - ox * k["B"] * 0.45 + ex * u, cy - oy * k["B"] * 0.45 + ey * u) for u in (-k["L"] * 0.35, 0, k["L"] * 0.35)]
                keel = [(cx + ex * u, cy + ey * u) for u in (-k["L"] * 0.38, 0, k["L"] * 0.38)]
                if all(W.wet(p, 0.4) for p in inner) and all(W.wet(p, 1.0) for p in keel):
                    break
                side += 0.5
        cx, cy = at(side)
        return cx, cy, b, lm, side

    def try_lay(cx, cy, b, kind, why):
        k = KINDS[kind]
        pts = outline(cx, cy, b, k["L"], k["B"])
        ue, un = unit(b)
        keel = [(cx + ue * s, cy + un * s) for s in (-k["L"] * 0.38, 0, k["L"] * 0.38)]
        bad = W.ok(pts, keel, why)
        if bad:
            refuse(bad)
            return None
        W.hulls.append(pts)
        return pts

    # --- the nine named losses first, on quays the fire reached ----------------------------------
    by_side = {}
    for q in W.quays:
        if q.get("slip"):
            continue                  # T-4169: the lumber slips' docks take no hulls of this draw
        river, side, seg, bay = quay_key(q)
        by_side.setdefault((river, side), []).append(q)
    for v in by_side.values():
        v.sort(key=lambda q: (quay_key(q)[2], quay_key(q)[3]))
    taken = set()
    burnt_quays = [q for q in W.quays if W.burnt_at(water_edge(q)[2]) and q["river_id"] in ("main_stem", "south_branch", "north_branch")
                   and math.hypot(water_edge(q)[2][0] - FORKS[0], water_edge(q)[2][1] - FORKS[1]) < 1500]
    burnt_quays.sort(key=lambda q: q["id"])
    lrng = random.Random(SEED + 77)
    for vid, name, kind, where, word in NAMED_LOSSES:
        if where == "north_mouth":
            cands = [q for q in W.quays if q["river_id"] == "main_stem" and "_left_" in q["id"] and water_edge(q)[2][0] > 1300]
            cands.sort(key=lambda q: -water_edge(q)[2][0])
        else:
            cands = burnt_quays[:]
            lrng.shuffle(cands)
        laid = None
        for q in cands:
            if q["id"] in taken:
                continue
            cx, cy, b, lm, _ = moored_at(q, kind, flip=lrng.random() < 0.5)
            pts = try_lay(cx, cy, b, kind, vid)
            if pts:
                laid = (q, cx, cy, b, lm)
                break
        if not laid:
            raise SystemExit(f"lay_fleet_1871: no burnt quay would take the {name}")
        q, cx, cy, b, lm = laid
        taken.add(q["id"])
        vessels.append({
            "id": f"v1871_{vid}", "kind": kind, "state": "moored", "e": r2(cx), "n": r2(cy), "bearing": r2(b),
            "paint": list(rng_paint(lrng, kind)), "reach": q["river_id"], "quay": q["id"], "bank": [r2(lm[0]), r2(lm[1])],
            "name": name, "title": f"{word} {name}",
            "presence": "attested", "fate": "burned",
            "sources": ["andreas_77"] + (["colbert_259"] if vid == "navarino" else []) + ["colbert_280"],
            "note": (f"{word} {name} is one of the nine vessels Andreas lists as destroyed in the river by the fire. Which quay she lay at is not recorded: "
                     + ("Colbert and Chamberlin's party on the light-house pier watched a large propeller burn at a dock a short way up the river, so she is laid there; that it was the Navarino is our reading."
                        if vid == "navarino" else "she is laid at a quay the fire reached.")
                     + (" Andreas calls her a barge; the lake barges of 1871 were sailing hulls towed in consort, so she is drawn as a three-masted schooner (our reading)." if vid == "green_bay" else "")),
        })

    # The tug Clifford, named by Colbert and Chamberlin the day after; laid near the light-house end.
    for q in sorted([q for q in W.quays if q["river_id"] == "main_stem" and "_left_" in q["id"]], key=lambda q: -water_edge(q)[2][0]):
        if q["id"] in taken:
            continue
        cx, cy, b, lm, _ = moored_at(q, "tug", flip=False)
        if try_lay(cx, cy, b, "tug", "clifford"):
            taken.add(q["id"])
            vessels.append({
                "id": "v1871_clifford", "kind": "tug", "state": "moored", "e": r2(cx), "n": r2(cy), "bearing": r2(b),
                "paint": [28, 27, 26], "reach": "main_stem", "quay": q["id"], "bank": [r2(lm[0]), r2(lm[1])],
                "name": "Clifford", "title": "The tug Clifford", "presence": "inferred", "fate": "escaped",
                "sources": ["colbert_260"],
                "note": "Colbert and Chamberlin name the tug Clifford steaming down the burning river on the Monday afternoon and tying up near the light-house. That she was in port on the Sunday is our reading of that; where she lay is ours.",
            })
            break

    # --- the crowd at the quays ------------------------------------------------------------------
    serial = 0
    hull_of = {}
    for (river, side), qs in sorted(by_side.items()):
        i = 0
        while i < len(qs):
            q = qs[i]
            if q["id"] in taken:
                i += 1
                continue
            wm = water_edge(q)[3]
            d = math.hypot(wm[0] - FORKS[0], wm[1] - FORKS[1])
            dens = 0.92 if river == "main_stem" else 0.3 if river == "north_branch_canal" else (0.85 if d < 1500 else 0.6 if d < 3000 else 0.3)
            if rng.random() > dens:
                i += 1
                continue
            kind = pick(rng, MIX[river])
            k = KINDS[kind]
            # A hull longer than its bay runs on along the next one, which it then takes.
            span = max(1, math.ceil((k["L"] + 2) / 33.0))
            nxt = qs[i:i + span]
            if len(nxt) < span or any(x["id"] in taken for x in nxt):
                i += 1
                continue
            shift = (span - 1) * 16.5
            # Which way along the bank the next bay lies.
            far0, _, _, wm0 = water_edge(q)
            if span > 1:
                wm1 = water_edge(nxt[-1])[3]
                ex, ey = far0[1][0] - far0[0][0], far0[1][1] - far0[0][1]
                if (wm1[0] - wm0[0]) * ex + (wm1[1] - wm0[1]) * ey < 0:
                    shift = -shift
            cx, cy, b, lm, side1 = moored_at(q, kind, along_shift=shift)
            serial += 1
            vid = f"v1871_{river}_{serial:03d}"
            pts1 = try_lay(cx, cy, b, kind, vid)
            if pts1:
                hull_of[vid] = pts1
                for x in nxt:
                    taken.add(x["id"])
                fate = "towed" if W.burnt_at(lm) else "spared"
                vessels.append({
                    "id": vid, "kind": kind, "state": "moored", "e": r2(cx), "n": r2(cy), "bearing": r2(b),
                    "paint": list(rng_paint(rng, kind)), "reach": river, "quay": q["id"], "bank": [r2(lm[0]), r2(lm[1])],
                    "presence": "reconstructed", "fate": fate,
                    "sources": ["andreas_73", "colbert_130", "ruger"] + (["andreas_77"] if fate == "towed" else []),
                })
                # Now and then a second hull lies outboard of the first, on the main river.
                if (river == "main_stem" or d < 1200) and rng.random() < 0.4:
                    kind2 = pick(rng, {"schooner": 0.5, "schooner3": 0.2, "canal_boat": 0.15, "tug": 0.15})
                    cx2, cy2, _, _, _ = moored_at(q, kind2, along_shift=shift, flip=False, side=side1 + k["B"] + 0.6)
                    # keep the channel: a working hull's width past her must still be water
                    _, (ox, oy), _, _ = water_edge(q)
                    probe = (cx2 + ox * (KINDS[kind2]["B"] / 2 + 22), cy2 + oy * (KINDS[kind2]["B"] / 2 + 22))
                    serial += 1
                    vid2 = f"v1871_{river}_{serial:03d}"
                    if W.wet(probe, 1.0) and not any(inside(probe, h) for h in W.hulls):
                        if try_lay(cx2, cy2, b, kind2, vid2):
                            vessels.append({
                                "id": vid2, "kind": kind2, "state": "moored", "e": r2(cx2), "n": r2(cy2), "bearing": r2(b),
                                "paint": list(rng_paint(rng, kind2)), "reach": river, "quay": q["id"], "bank": [r2(lm[0]), r2(lm[1])],
                                "alongside": vid, "presence": "reconstructed", "fate": fate,
                                "sources": ["andreas_73", "colbert_130", "ruger"] + (["andreas_77"] if fate == "towed" else []),
                            })
                i += span
            else:
                i += 1

    # --- along the walls of the Illinois Central's slips (T-4005) ---------------------------------
    # Davis 1871 and Ruger 1868 draw the railway's slips at the mouth full of vessels lying along
    # their walls, at the elevators and the freight houses. Each wall's berths are laid from the
    # slip's head toward the river, a hull's length and a few metres apart, her side as near the
    # wall as the bank under it lets her float; her own seed, so no other draw moves.
    srng = random.Random(SEED + 4005)
    plan = json.loads((DATA / "context/1871/plan.json").read_text())
    for sl in [x for x in plan.get("slips", []) if x["id"].startswith("ic_")]:
        (me, mn), (he, hn) = sl["points"][0], sl["points"][-1]
        ax, ay = me - he, mn - hn
        L0 = math.hypot(ax, ay)
        ax, ay = ax / L0, ay / L0                    # from the head toward the mouth
        nx, ny = ay, -ax                             # to the right of that
        axis_b = math.degrees(math.atan2(ax, ay)) % 360
        for side in (-1, 1):
            t = 6.0
            serial = 0
            while True:
                kind = pick(srng, SLIP_MIX)
                k = KINDS[kind]
                if t + k["L"] > L0 - 12:             # keep the slip's mouth open to the river
                    break
                c = t + k["L"] / 2
                take = srng.random() < SLIP_FILL
                if take:
                    laid = None
                    for off in (2.5, 3.5, 4.5, 5.5, 6.5):
                        lateral = sl["width_m"] / 2 - k["B"] / 2 - off
                        cx, cy = he + ax * c + nx * side * lateral, hn + ay * c + ny * side * lateral
                        b = axis_b if srng.random() < 0.5 else (axis_b + 180) % 360
                        serial += 1
                        vid = f"v1871_{sl['id']}_{'e' if side > 0 else 'w'}_{serial:02d}"
                        if try_lay(cx, cy, b, kind, vid):
                            laid = (cx, cy, b, vid)
                            break
                    if laid:
                        cx, cy, b, vid = laid
                        wall = (he + ax * c + nx * side * sl["width_m"] / 2, hn + ay * c + ny * side * sl["width_m"] / 2)
                        vessels.append({
                            "id": vid, "kind": kind, "state": "moored", "e": r2(cx), "n": r2(cy), "bearing": r2(b),
                            "paint": list(rng_paint(srng, kind)), "reach": sl["id"], "slip": sl["id"],
                            "bank": [r2(wall[0]), r2(wall[1])], "presence": "reconstructed",
                            "fate": "towed" if W.burnt_at(wall) else "spared",
                            "sources": ["andreas_73", "colbert_130", "ruger"],
                        })
                t += k["L"] + srng.uniform(3.0, 7.0)

    # --- at anchor in the outer basin and the offing ----------------------------------------------
    for area_id, area in ANCHOR_AREAS.items():
        es = [p[0] for p in area["poly"]]
        ns = [p[1] for p in area["poly"]]
        laid = 0
        tries = 0
        while laid < area["count"] and tries < 600:
            tries += 1
            e = rng.uniform(min(es), max(es))
            n = rng.uniform(min(ns), max(ns))
            if not inside((e, n), area["poly"]):
                continue
            kind = pick(rng, area["mix"])
            b = (WIND_FROM + rng.uniform(-14, 14)) % 360
            # room to swing at her cable: no hull, pier or shore within a length of her
            k = KINDS[kind]
            ring = [(e + math.sin(t) * (k["L"] * 0.6 + 10), n + math.cos(t) * (k["L"] * 0.6 + 10)) for t in [i * math.pi / 6 for i in range(12)]]
            if not all(W.wet(p, 1.0) for p in ring) or any(inside(p, h) for h in W.hulls for p in ring):
                refuse(f"x: {area_id}: no room to swing at anchor")
                continue
            vid = f"v1871_{area_id}_{laid + 1:02d}"
            if try_lay(e, n, b, kind, vid):
                laid += 1
                vessels.append({
                    "id": vid, "kind": kind, "state": "anchored", "e": r2(e), "n": r2(n), "bearing": r2(b),
                    "paint": list(rng_paint(rng, kind)), "reach": area_id, "presence": "reconstructed", "fate": "lake",
                    "sources": ["andreas_73", "colbert_130", "ruger"],
                })

    # --- under way ----------------------------------------------------------------------------------
    routes = {
        "tug_round": {"points": [[r2(p[0]), r2(p[1]), r2(p[2])] for p in tug_pts], "length_m": r2(route_len(tug_pts)), "step_m": 6.0,
                      "about": "A tug's round: out of the river between the piers on the south half of the channel, round the pier heads and in again on the north half."},
        "offing_round": {"points": [[r2(p[0]), r2(p[1]), r2(p[2])] for p in off_pts], "length_m": r2(route_len(off_pts)), "step_m": 8.0,
                         "about": "A long reach across the south-west wind well out in the offing, tacking at each end."},
    }
    for vid, kind, route, frac, speed in MOVERS:
        vessels.append({
            "id": f"v1871_{vid}", "kind": kind, "state": "underway", "route": route, "s0": r2(frac * routes[route]["length_m"]),
            "speed_m_s": speed, "paint": list(rng_paint(rng, kind)), "reach": "harbour" if route == "tug_round" else "offing",
            "presence": "reconstructed", "fate": "lake", "sources": ["andreas_73", "colbert_130", "ruger"],
        })
        if vid == "tug_tow":
            vessels.append({
                "id": "v1871_tug_tow_schooner", "kind": "schooner3", "state": "towed", "route": route, "tow_of": f"v1871_{vid}",
                "s0": r2(frac * routes[route]["length_m"] - TOW_GAP_M), "speed_m_s": speed,
                "paint": [222, 218, 206], "reach": "harbour", "presence": "reconstructed", "fate": "lake",
                "sources": ["andreas_73", "colbert_232", "ruger"],
                "note": "A schooner on a tug's line: the sailing vessels were towed through the bridges and out between the piers (Colbert and Chamberlin's stray schooner had to wait for one).",
            })

    # --- the side-wheelers (T-4145) ---------------------------------------------------------------
    swrng = random.Random(SEED + SIDEWHEEL_SEED)
    outboard = {v["alongside"] for v in vessels if v.get("alongside")}
    cands = [v for v in vessels if v["kind"] == "propeller" and v["state"] == "moored" and v["reach"] == "main_stem"
             and v["id"] in hull_of and v["id"] not in outboard and not v.get("name")]
    cands.sort(key=lambda v: v["id"])
    made = 0
    for v in cands:
        if made >= SIDEWHEELERS:
            break
        k0, k1 = KINDS["propeller"], KINDS["sidewheeler"]
        ue, un = unit(v["bearing"])
        # her side toward the river: square to her keel, away from the bank
        pe, pn = un, -ue
        if (v["bank"][0] - v["e"]) * pe + (v["bank"][1] - v["n"]) * pn > 0:
            pe, pn = -pe, -pn
        d = (k1["B"] - k0["B"]) / 2
        cx, cy = v["e"] + pe * d, v["n"] + pn * d
        old = hull_of[v["id"]]
        W.hulls.remove(old)
        pts = outline(cx, cy, v["bearing"], k1["L"], k1["B"])
        keel = [(cx + ue * s, cy + un * s) for s in (-k1["L"] * 0.38, 0, k1["L"] * 0.38)]
        bad = W.ok(pts, keel, v["id"])
        if bad:
            W.hulls.append(old)
            continue
        W.hulls.append(pts)
        v["kind"], v["e"], v["n"] = "sidewheeler", r2(cx), r2(cy)
        v["paint"] = list(rng_paint(swrng, "sidewheeler"))
        made += 1

    census = {}
    for v in vessels:
        census[v["kind"]] = census.get(v["kind"], 0) + 1
    by_state = {}
    for v in vessels:
        by_state[v["state"]] = by_state.get(v["state"], 0) + 1
    return {
        "_doc": "GENERATED by tools/lay_fleet_1871.py (T-3877) — do not hand-edit; change the tool and re-run it. Read by renderers/web/js/vessels.js, which hands a doc of kind 'fleet' to fleet.js: each kind drawn as instances of one template (fleet-model.js).",
        "kind": "fleet", "scene": "1871", "scene_date": "1871-10-08", "ticket": TICKET, "liberty": LIBERTY,
        "coordinates": "Local East/North metres from data/datum.json's origin; the water surface is 0.",
        "sources": SRC,
        "wind": {"from_bearing": WIND_FROM, "note": "The accounts' south-west wind of the 8th (data/fire/1871.json); vessels at anchor lie head to it."},
        "sailing_hours": {"from": 6.0, "to": 19.0},
        "laid_up_in": ["winter"],
        "routes": routes,
        "census": {"vessels": len(vessels), "by_kind": dict(sorted(census.items())), "by_state": dict(sorted(by_state.items())),
                   "named": sum(1 for v in vessels if v.get("name")), "refused": dict(sorted(refused.items()))},
        "vessels": vessels,
    }


def dump(doc):
    return json.dumps(doc, indent=1, ensure_ascii=False) + "\n"


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    doc = build()
    text = dump(doc)
    # Every source a vessel cites resolves.
    for key, s in doc["sources"].items():
        if not (DATA / "sources" / f"{s['source']}.json").exists():
            print(f"lay_fleet_1871: source {s['source']} ({key}) is not in data/sources/", file=sys.stderr)
            return 1
    for v in doc["vessels"]:
        for s in v["sources"]:
            if s not in doc["sources"]:
                print(f"lay_fleet_1871: {v['id']} cites {s}, which is not listed", file=sys.stderr)
                return 1
    if a.check:
        if not OUT.exists() or OUT.read_text() != text:
            print(f"lay_fleet_1871: {OUT.relative_to(ROOT)} is not what this tool writes; run python3 tools/lay_fleet_1871.py", file=sys.stderr)
            return 1
        c = doc["census"]
        print(f"lay_fleet_1871: OK, {c['vessels']} vessels ({c['by_kind']}), {c['named']} named")
        return 0
    OUT.write_text(text)
    c = doc["census"]
    print(f"lay_fleet_1871: wrote {OUT.relative_to(ROOT)}: {c['vessels']} vessels {c['by_kind']} {c['by_state']}, named {c['named']}, refused {c['refused']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
