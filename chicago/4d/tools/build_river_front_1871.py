#!/usr/bin/env python3
"""T-3947: the 1871 river front's buildings, dress and work places, from the city as laid out.

python3 tools/build_river_front_1871.py          # write data/context/1871/river_front_1871.json
python3 tools/build_river_front_1871.py --check  # compare with the committed file

The owner, 2026-12-01: "this whole area facing the river seems desolate and computer generated,
can you study what would have been around there and fix the whole riverfront? south water was
such a big deal in its day ... will be fairly nautical working industrial". The context city
(generators/city_1871_emit.py) lays its lots on the street grid's blocks, so the ground between
the river streets and the water, which was the wharfing lots and their warehouses, was left as
bare dock ground. This tool reads the laid-out city and writes, in one file drawn by
renderers/web/js/city-context.js and river-front-1871.js:

  * buildings: generic kit rows (city-context's own columns) on that ground:
      - South Water Street's north side, commission houses and stores fronting the street
        (Andreas vol. 2; Colbert & Chamberlin 1871 p. 175 for the docks and their goods), their
        backs to the river; and
      - river warehouses along every bank where dry ground lies free behind the quays, their
        loading fronts to the water (Carbutt No. 188, Copelin & Melander No. 71, Whitefield 1861).
    A lot is laid only where its whole footprint is dry, clear of every street, walk, quay, bridge,
    railway, landmark and its working ground, and of every building already standing.
  * dress: for every building whose wall faces a quay (and every warehouse's front), the walls that
    carry a column of loading doors under a hoist beam, and where the columns stand.
  * props: derricks on the docks, freight piled on the quay decks, goods on South Water Street's
    walks, awnings over its walks.
  * work_spots: where the river front's work is done, each a point, a heading and what is done
    there, for the figures (a separate pass): wagon bays at the doors, hoist doors, derricks,
    freight piles, mooring posts, gangplank places.

Everything placed here is reconstruction (L-1871-river-front-3947): no lot, firm or building is
identified; the kinds of work and the kinds of goods are the sources', their places are ours.
"""
from __future__ import annotations

import argparse
import collections
import hashlib
import json
import math
from pathlib import Path
import struct
import sys

ROOT = Path(__file__).resolve().parents[1]
DOC = ROOT / "data/context/1871.json"
PLAN = ROOT / "data/context/1871/plan.json"
WALLS = ROOT / "data/context/1871/street_walls.json"
LANDMARKS = ROOT / "data/landmarks/1871.json"
TRACKS = ROOT / "data/railway/1871.json"   # the laid tracks (tools/lay_railways_1871.py)
TRACK_CLEAR_M = 2.4                        # generators/city_1871_emit.py RAIL_CLEAR_M
COACH_M = 1.6                              # half a coach and a hand's breadth: what a pile keeps from a track's centre
REACH_M = {"derrick": .3, "freight": 2.8, "wagon": 4.5, "lumber": 2.9, "barrels": 2.4}   # each piece's reach about its spot
HF = ROOT / "data/terrain/epochs/e1871_prefire/heightfield.json"
OUT = ROOT / "data/context/1871/river_front_1871.json"
SPOTS = ROOT / "data/context/1871/river_work_spots.json"
LIBERTY = "L-1871-river-front-3947"
GRADE = 3.2
CORE = 2800.0            # as the quays: the river within this of the origin
SOURCES = ["mitchell_1870_chicago_map", "ruger_1868_chicago_panorama", "davis_harpers_1871_birds_eye_view",
           "colbert_chamberlin_1871_great_conflagration", "andreas_1885_v2",
           "loc_stereo_1s47906_carbutt_clark_street_bridge", "aic_198675_carbutt_river_from_rush_street_bridge",
           "loc_stereo_1s12616_copelin_melander_river_north_from_randolph", "loc_pga_08309_whitefield_rush_street_bridge_1861"]
# what each work spot is, in the figures' terms
WORK = {
    "wagon_bay": "a team and wagon backed to the door, loading or unloading produce and goods",
    "walk_goods": "porters and clerks sorting, weighing and marking crates, barrels and sacks on the walk",
    "hoist_door": "a door at a floor of the warehouse, goods swung in and out on the hoist's rope",
    "derrick": "a derrick on the dock swinging freight between a vessel's hold and the dock",
    "freight_pile": "freight piled on the dock, rolled, carried and trucked to and from vessels",
    "mooring_post": "a vessel's lines made fast to a snubbing post; deck hands and dock men at the lines",
    "gangplank": "the place a vessel lying at the dock puts out its gangplank",
    "team_yard": "a dray standing in the dock yard, its team being put to or the load being made fast",
}
WALK_Y, QUAY_Y = 3.38, 3.32


def rng(seed):
    h = int(hashlib.sha256(seed.encode()).hexdigest()[:12], 16)
    def draw():
        nonlocal h
        h = (h * 6364136223846793005 + 1442695040888963407) & ((1 << 64) - 1)
        return (h >> 33) / float(1 << 31)
    return draw


def fnv(s):
    """river-front-1871.js's hash, so a column drawn there stands where it is written here."""
    h = 2166136261
    for ch in s.encode("utf-16-le")[::2]:
        h ^= ch
        h = (h * 16777619) & 0xFFFFFFFF
    return h / 4294967296


def segdist(p, a, b):
    x, y = b[0] - a[0], b[1] - a[1]
    d = x * x + y * y
    t = max(0., min(1., ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / d)) if d else 0.
    return math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y)


def inside(p, poly):
    c = False
    for i in range(len(poly)):
        a, b = poly[i], poly[i - 1]
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < a[0] + (p[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1]):
            c = not c
    return c


class Field:
    def __init__(self):
        m = json.loads(HF.read_text())
        self.m = m
        raw = (HF.parent / m["bin"]).read_bytes()
        self.f = struct.unpack("<%dh" % (m["cols"] * m["rows"]), raw)

    def __call__(self, e, n):
        m = self.m
        x = (e - m["origin_e"]) / m["cell_m"]; y = (n - m["origin_n"]) / m["cell_m"]
        i, j = int(math.floor(x)), int(math.floor(y))
        if not (0 <= i < m["cols"] - 1 and 0 <= j < m["rows"] - 1):
            return GRADE
        fx, fy = x - i, y - j
        g = lambda i, j: self.f[j * m["cols"] + i] * m["scale"]
        return (g(i, j) * (1 - fx) * (1 - fy) + g(i + 1, j) * fx * (1 - fy)
                + g(i, j + 1) * (1 - fx) * fy + g(i + 1, j + 1) * fx * fy)


def frame(bearing):
    """A building's frame as city-context.js lays it: x along the front, the front facing `bearing`."""
    r = -math.radians(bearing)
    c, s = math.cos(r), math.sin(r)
    return c, s


def corners(b, grow=0.):
    c, s = frame(b["bearing_deg"])
    w, d = b["width_m"] / 2 + grow, b["depth_m"] / 2 + grow
    return [(b["e"] + c * x + s * z, b["n"] + s * x - c * z) for x, z in ((-w, -d), (w, -d), (w, d), (-w, d))]


def samples(b, grow=0., step=2.5):
    c, s = frame(b["bearing_deg"])
    w, d = b["width_m"] / 2 + grow, b["depth_m"] / 2 + grow
    nx, nz = max(2, math.ceil(2 * w / step)), max(2, math.ceil(2 * d / step))
    return [(b["e"] + c * x + s * z, b["n"] + s * x - c * z)
            for x in (-w + 2 * w * i / nx for i in range(nx + 1)) for z in (-d + 2 * d * k / nz for k in range(nz + 1))]


class Grid:
    def __init__(self, cell=40.):
        self.cell, self.bins = cell, collections.defaultdict(list)

    def add(self, item, e0, e1, n0, n1):
        c = self.cell
        for i in range(math.floor(e0 / c), math.floor(e1 / c) + 1):
            for j in range(math.floor(n0 / c), math.floor(n1 / c) + 1):
                self.bins[i, j].append(item)

    def near(self, p):
        return self.bins.get((math.floor(p[0] / self.cell), math.floor(p[1] / self.cell)), ())


class Site:
    def __init__(self):
        self.doc = json.loads(DOC.read_text())
        self.plan = json.loads(PLAN.read_text())
        self.field = Field()
        self.lines = Grid()      # capsules: streets, walks, crossings, railways
        self.polys = Grid()      # polygons: decks, landmarks and their non-dock grounds, buildings
        for w in self.doc["walk_surfaces"]:
            # a wall may stand at a walk's back edge; nothing stands on a roadway or crossing
            a, b, r = w["a"], w["b"], w["width_m"] / 2 + (0.0 if w["kind"] == "walk" else 0.6)
            self.lines.add((a, b, r), min(a[0], b[0]) - r, max(a[0], b[0]) + r, min(a[1], b[1]) - r, max(a[1], b[1]) + r)
        for rw in self.plan.get("railways", []):
            pts = rw.get("points") or []
            r = (rw.get("width_m") or 5) / 2 + 3
            for a, b in zip(pts, pts[1:]):
                self.lines.add((a, b, r), min(a[0], b[0]) - r, max(a[0], b[0]) + r, min(a[1], b[1]) - r, max(a[1], b[1]) + r)
        # the tracks as they are laid, which the plan's traced railway lines run up to 30 m off (the
        # owner, 2026-12-25: "no lines should be blocked by buildings")
        self.tracks = []
        for tr in json.loads(TRACKS.read_text())["tracks"]:
            pts = tr["centreline_local_m"]
            for a, b in zip(pts, pts[1:]):
                self.tracks.append((a, b))
                self.lines.add((a, b, TRACK_CLEAR_M), min(a[0], b[0]) - TRACK_CLEAR_M, max(a[0], b[0]) + TRACK_CLEAR_M,
                               min(a[1], b[1]) - TRACK_CLEAR_M, max(a[1], b[1]) + TRACK_CLEAR_M)
        for d in self.doc["walk_decks"]:
            # a bridge's approach and its landing stay open ground, as the views show them
            self.add_poly(d["pts"], 6.0 if d["kind"] == "bridge" else 0.6)
        for u in self.doc.get("unbuilt_ground", []):
            self.add_poly(u["polygon"], 0.5)
        for sl in self.plan.get("slips", []):
            pts, r = sl.get("points") or [], (sl.get("width_m") or 20) / 2 + 2
            for a, b in zip(pts, pts[1:]):
                self.lines.add((a, b, r), min(a[0], b[0]) - r, max(a[0], b[0]) + r, min(a[1], b[1]) - r, max(a[1], b[1]) + r)
        lm = json.loads(LANDMARKS.read_text())
        for L in lm["landmarks"]:
            self.add_poly(L["pts"], 1.5)
        for g in lm["grounds"]:
            if g["id"] in ("river_docks_1871",):
                continue
            for p in g["polys"]:
                if p["kind"] in ("walk", "path", "park_path"):
                    continue
                self.add_poly(p["pts"], 0.5)
        for t in lm.get("tracks", []):
            a, b = (t[0], t[1]), (t[2], t[3])
            self.lines.add((a, b, 3.), min(a[0], b[0]) - 3, max(a[0], b[0]) + 3, min(a[1], b[1]) - 3, max(a[1], b[1]) + 3)
        self.standing = list(self.doc["buildings"])
        walls = json.loads(WALLS.read_text()) if WALLS.exists() else {}
        for row in walls.get("fill", []):
            self.standing.append({"id": row[0], "e": row[1], "n": row[2], "width_m": row[3], "depth_m": row[4], "bearing_deg": row[6]})
        for b in self.standing:
            self.add_poly(corners(b), 0.4)

    def off_track(self, e, n, kind):
        """Does a piece of the docks' goods, whichever way it lies, leave the laid tracks clear?"""
        return all(segdist((e, n), a, b) > COACH_M + REACH_M[kind] for a, b in self.tracks)

    def add_poly(self, pts, pad):
        e0 = min(p[0] for p in pts) - pad; e1 = max(p[0] for p in pts) + pad
        n0 = min(p[1] for p in pts) - pad; n1 = max(p[1] for p in pts) + pad
        self.polys.add((pts, pad, (e0, e1, n0, n1)), e0, e1, n0, n1)

    def clear(self, b):
        """Is a footprint dry, and clear of everything standing or laid?"""
        pts = samples(b, 0.3)
        for p in pts:
            if self.field(*p) < GRADE - 0.03:
                return False
            for a, bb, r in self.lines.near(p):
                if segdist(p, a, bb) <= r:
                    return False
            for poly, pad, (e0, e1, n0, n1) in self.polys.near(p):
                if not (e0 <= p[0] <= e1 and n0 <= p[1] <= n1):
                    continue
                if inside(p, poly) or (pad and min(segdist(p, poly[i], poly[i - 1]) for i in range(len(poly))) < pad):
                    return False
        return True

    def take(self, b):
        self.standing.append(b)
        self.add_poly(corners(b), 0.4)


# Kits and faces: South Water Street's commission houses were four- and five-storey brick and
# stone fronts (Andreas vol. 2; the river views), the warehouses behind the docks brick or frame.
ROW_KITS = (("commercial_4", .45), ("commercial_5", .35), ("commercial_3", .2))
ROW_FACADES = (("brick", .55), ("painted", .25), ("stone", .2))
STOREY_M = {"commercial_3": 11.5, "commercial_4": 15., "commercial_5": 18.5, "warehouse": 13.5, "industrial_shed": 5.5}


def pick(r, mix):
    x = r()
    for k, p in mix:
        x -= p
        if x <= 0:
            return k
    return mix[-1][0]


def district(doc_buildings_grid, e, n):
    best = None
    for b in doc_buildings_grid.near((e, n)):
        d = math.hypot(b["e"] - e, b["n"] - n)
        if best is None or d < best[0]:
            best = (d, b.get("district"))
    return best[1] if best else "river_industry"


def south_water_row(site, out):
    """South Water Street's north side, between the street and the river, as the city lays it."""
    segs = [s for s in site.doc["streets"] if s.get("name") == "South Water Street"]
    count = 0
    for si, s in enumerate(segs):
        a, b = s["a"], s["b"]
        L = math.dist(a, b)
        if L < 8:
            continue
        ue, un = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        ne, nn = -un, ue
        if nn < 0:
            ne, nn = -ne, -nn           # the north side
        off = s["width_m"] / 2 + (s.get("walk_m") or 0) + 0.4
        r = rng(f"south-water-{si}")
        t = 1.0
        while t < L - 6:
            w = 7.3 + r() * 3.6
            if t + w > L - 0.5:
                break
            kit = pick(r, ROW_KITS)
            placed = None
            for depth in (26, 22, 18, 15, 12, 10):
                c = (a[0] + ue * (t + w / 2) + ne * (off + depth / 2), a[1] + un * (t + w / 2) + nn * (off + depth / 2))
                bearing = math.degrees(math.atan2(-ne, -nn)) % 360
                cand = {"e": round(c[0], 2), "n": round(c[1], 2), "width_m": round(w - 0.06, 2), "depth_m": float(depth), "bearing_deg": round(bearing, 2)}
                if site.clear(cand):
                    placed = cand
                    break
            if placed:
                count += 1
                placed.update({"id": f"river_front_1871_south_water_{si}_{count:03}", "eave_m": round(STOREY_M[kit] * (0.94 + 0.1 * r()), 2),
                               "kit": kit, "tone": int(r() * 5), "facade": pick(r, ROW_FACADES), "district": "central_business",
                               "base_m": GRADE, "row": "attached", "walk_gap_m": 0.06, "street": "South Water Street", "use": "commission_house"})
                site.take(placed)
                out.append(placed)
            t += w
    return count


def water_edge(q):
    """The river edge, in the same along-bank order as the recorded land edge.

    Decks wind around their footprint. On the opposite bank the first
    pair of points is the river edge, not the approach (T-4388).
    """
    a, b, c, d = q["pts"]
    land = tuple(q["land_edge"])
    if land == (a, b):
        return d, c
    if land == (d, c):
        return a, b
    raise ValueError(f"unrecognized quay land edge: {q['id']}")


def water_mid(q):
    a, b = water_edge(q)
    return (a[0] + b[0]) / 2, (a[1] + b[1]) / 2


def bank_warehouses(site, out):
    """Warehouses on the dry ground behind the quays, their loading fronts to the water."""
    count = 0
    quays = [d for d in site.doc["walk_decks"] if d["kind"] == "quay"]
    near = Grid(120.)
    for b in site.doc["buildings"]:
        near.add(b, b["e"], b["e"], b["n"], b["n"])
    for q in quays:
        (p0, p1) = q["land_edge"]
        mid_w = water_mid(q)
        L = math.dist(p0, p1)
        if L < 8 or max(abs(p0[0]), abs(p0[1])) > CORE:
            continue
        ue, un = (p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L
        ne, nn = -un, ue
        mid = ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)
        if (mid_w[0] - mid[0]) * ne + (mid_w[1] - mid[1]) * nn > 0:
            ne, nn = -ne, -nn           # inland
        r = rng(q["id"])
        lots = 2 if L > 20 else 1
        for k in range(lots):
            w = L / lots - 1.2
            t = (k + 0.5) * L / lots
            dist_ = district(near, mid[0], mid[1])
            frame_share = {"central_business": 0.15, "river_industry": 0.7}.get(dist_, 0.85)
            kit = "industrial_shed" if r() < frame_share else "warehouse"
            placed = None
            for depth in (30, 24, 19, 15, 12):
                c = (p0[0] + ue * t + ne * (1.8 + depth / 2), p0[1] + un * t + nn * (1.8 + depth / 2))
                bearing = math.degrees(math.atan2(-ne, -nn)) % 360
                cand = {"e": round(c[0], 2), "n": round(c[1], 2), "width_m": round(w, 2), "depth_m": float(depth), "bearing_deg": round(bearing, 2)}
                if site.clear(cand):
                    placed = cand
                    break
            if not placed:
                continue
            count += 1
            storeys = 1 if kit == "industrial_shed" else (3 + int(r() * 2.2))
            eave = STOREY_M[kit] * (0.95 + 0.1 * r()) if kit == "industrial_shed" else storeys * 4.4
            placed.update({"id": f"river_front_1871_{q['id']}_{k}", "eave_m": round(eave, 2), "kit": kit, "tone": int(r() * 5),
                           "district": dist_ or "river_industry", "base_m": GRADE, "use": "river_warehouse", "faces": q["id"]})
            site.take(placed)
            out.append(placed)
    return count


def walls_of(b):
    c, s = frame(b["bearing_deg"])
    e, n, w, d = b["e"], b["n"], b["width_m"], b["depth_m"]
    at = lambda x, z: (e + c * x + s * z, n + s * x - c * z)
    def make(cx, cz, ax, az, ox, oz, length):
        p = at(cx, cz); a1 = at(cx + ax, cz + az); o1 = at(cx + ox, cz + oz)
        return {"en": p, "u": (a1[0] - p[0], a1[1] - p[1]), "s": (o1[0] - p[0], o1[1] - p[1]), "len": length}
    return {"front": make(0, -d / 2, 1, 0, 0, -1, w), "back": make(0, d / 2, -1, 0, 0, 1, w),
            "right": make(w / 2, 0, 0, 1, 1, 0, d), "left": make(-w / 2, 0, 0, -1, -1, 0, d)}


DRESS_KITS = {"warehouse", "factory", "industrial_shed", "commercial_2", "commercial_3", "commercial_4", "commercial_5", "commercial_6"}
KIT_STOREYS = {"warehouse": 3, "factory": 3, "industrial_shed": 1, "commercial_2": 2, "commercial_3": 3, "commercial_4": 4, "commercial_5": 5, "commercial_6": 6}


def dress(site, rows):
    """Which walls carry a column of loading doors, and where the columns stand along them."""
    quays = [d for d in site.doc["walk_decks"] if d["kind"] == "quay"]
    g = Grid(60.)
    for q in quays:
        a, b = q["land_edge"]
        water = water_mid(q)
        g.add((a, b, water), min(a[0], b[0]) - 40, max(a[0], b[0]) + 40, min(a[1], b[1]) - 40, max(a[1], b[1]) + 40)
    out = {}
    for b in rows:
        if b.get("kit") not in DRESS_KITS:
            continue
        W = walls_of(b)
        keys = []
        best = None
        for key in ("front", "back", "left", "right"):
            wall = W[key]
            if wall["len"] < 6:
                continue
            p = wall["en"]
            for a, bb, water in g.near(p):
                dd = segdist(p, a, bb)
                if dd >= 34:
                    continue
                to = (water[0] - p[0], water[1] - p[1])
                Lt = math.hypot(*to) or 1
                sl = math.hypot(*wall["s"]) or 1
                facing = (wall["s"][0] * to[0] + wall["s"][1] * to[1]) / Lt / sl
                if facing >= 0.6 and (best is None or dd < best[0]):
                    best = (dd, key)
        if best:
            keys.append(best[1])
        if not keys:
            continue
        entry = []
        for key in keys:
            length = W[key]["len"]
            seed = f"{b['id']}:{key}"
            cols = [-length / 4, length / 4] if length > 17 else [((fnv(seed + "c") - 0.5) * 0.3) * length]
            entry.append([key, [round(x, 2) for x in cols]])
        out[b["id"]] = entry
    return out


def spots_and_props(site, rows, dressed, new_rows):
    spots, props = [], {"derricks": [], "freight": [], "walk_goods": [], "yard": []}
    byid = {b["id"]: b for b in rows}
    # hoist doors: a spot at the ground door of each dressed column, facing out of the wall
    for bid, entry in dressed.items():
        b = byid[bid]
        W = walls_of(b)
        storeys = KIT_STOREYS.get(b["kit"], 3)
        for key, cols in entry:
            wall = W[key]
            ul = math.hypot(*wall["u"]) or 1; sl = math.hypot(*wall["s"]) or 1
            u = (wall["u"][0] / ul, wall["u"][1] / ul); s = (wall["s"][0] / sl, wall["s"][1] / sl)
            for a in cols:
                e, n = wall["en"][0] + u[0] * a + s[0] * 1.2, wall["en"][1] + u[1] * a + s[1] * 1.2
                spots.append({"kind": "hoist_door", "e": round(e, 2), "n": round(n, 2),
                              "heading_deg": round(math.degrees(math.atan2(-s[0], -s[1])) % 360, 1),
                              "building": bid, "wall": key, "floors": storeys})
    # South Water Street's fronts, both sides: a wagon bay at the kerb, goods on the walk, an awning
    sw = [s for s in site.doc["streets"] if s.get("name") == "South Water Street"]
    def on_south_water(b):
        W = walls_of(b)
        f = W["front"]
        for s in sw:
            half = s["width_m"] / 2 + (s.get("walk_m") or 0)
            if abs(segdist(f["en"], s["a"], s["b"]) - half) < 2.5:
                return s
        return None
    for b in rows:
        if b.get("kit") not in DRESS_KITS and b.get("kit") not in ("frame_shop",):
            continue
        s = on_south_water(b)
        if not s:
            continue
        W = walls_of(b)
        f = W["front"]
        sl = math.hypot(*f["s"]) or 1; ul = math.hypot(*f["u"]) or 1
        o = (f["s"][0] / sl, f["s"][1] / sl); u = (f["u"][0] / ul, f["u"][1] / ul)
        walk = s.get("walk_m") or 4.2
        r = rng(b["id"] + ":sw")
        heading_in = round(math.degrees(math.atan2(-o[0], -o[1])) % 360, 1)
        kerb = walk + 2.2
        e, n = f["en"][0] + o[0] * kerb, f["en"][1] + o[1] * kerb
        spots.append({"kind": "wagon_bay", "e": round(e, 2), "n": round(n, 2), "heading_deg": heading_in, "building": b["id"]})
        gx = (r() - 0.5) * max(0., f["len"] - 3)
        ge, gn = f["en"][0] + o[0] * (walk * 0.45) + u[0] * gx, f["en"][1] + o[1] * (walk * 0.45) + u[1] * gx
        mix = ["crates", "barrels", "sacks", "baskets"][int(r() * 4)]
        props["walk_goods"].append({"e": round(ge, 2), "n": round(gn, 2), "heading_deg": heading_in, "goods": mix, "seed": int(r() * 1e6), "y": WALK_Y, "building": b["id"]})
        spots.append({"kind": "walk_goods", "e": round(ge, 2), "n": round(gn, 2), "heading_deg": heading_in, "goods": mix, "building": b["id"]})
    # the docks: derricks every few bays, freight on the decks, posts and gangplank places at the edge
    quays = [d for d in site.doc["walk_decks"] if d["kind"] == "quay"]
    for i, q in enumerate(quays):
        r = rng(q["id"] + ":dock")
        p0, p1 = q["land_edge"]
        a, b = water_edge(q)
        L = math.dist(a, b)
        if L < 4:
            continue
        u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); land = ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)
        s = (-u[1], u[0])
        if s[0] * (mid[0] - land[0]) + s[1] * (mid[1] - land[1]) < 0:
            s = (-s[0], -s[1])
        to_water = round(math.degrees(math.atan2(s[0], s[1])) % 360, 1)
        posts = max(1, round(L / 10))
        for k in range(posts):
            t = -L / 2 + (k + 0.5) * L / posts
            e, n = mid[0] + u[0] * t - s[0] * 0.55, mid[1] + u[1] * t - s[1] * 0.55
            spots.append({"kind": "mooring_post", "e": round(e, 2), "n": round(n, 2), "heading_deg": to_water, "quay": q["id"]})
        e, n = mid[0] - s[0] * 1.2, mid[1] - s[1] * 1.2
        spots.append({"kind": "gangplank", "e": round(e, 2), "n": round(n, 2), "heading_deg": to_water, "quay": q["id"]})
        if i % 3 == 0 and L > 12:
            t = (r() - 0.5) * L * 0.5
            e, n = mid[0] + u[0] * t - s[0] * 2.2, mid[1] + u[1] * t - s[1] * 2.2
            derrick = {"e": round(e, 2), "n": round(n, 2), "heading_deg": to_water, "mast_m": round(9 + r() * 3, 1), "boom_m": round(7 + r() * 3, 1),
                       "swing_deg": round((r() - 0.5) * 70, 1), "y": q.get("y", QUAY_Y), "quay": q["id"]}
            if site.off_track(e, n, "derrick"):
                props["derricks"].append(derrick)
                spots.append({"kind": "derrick", "e": round(e, 2), "n": round(n, 2), "heading_deg": to_water, "quay": q["id"]})
        depth = math.dist(mid, land)
        for k in range(1 + int(r() * 2.2)):
            t = (r() - 0.5) * L * 0.75
            back = 3.0 + r() * max(0.5, depth - 6.5)
            e, n = mid[0] + u[0] * t - s[0] * back, mid[1] + u[1] * t - s[1] * back
            goods = ["crates", "barrels", "sacks", "bales"][int(r() * 4)]
            pile = {"e": round(e, 2), "n": round(n, 2), "heading_deg": round(math.degrees(math.atan2(u[0], u[1])) % 360, 1), "goods": goods,
                    "seed": int(r() * 1e6), "y": q.get("y", QUAY_Y), "quay": q["id"]}
            if not site.off_track(e, n, "freight"):
                continue
            props["freight"].append(pile)
            spots.append({"kind": "freight_pile", "e": round(e, 2), "n": round(n, 2), "heading_deg": to_water, "goods": goods, "quay": q["id"]})
    yard(site, quays, spots, props)
    return spots, props


YARD_KINDS = (("freight", .42), ("wagon", .26), ("lumber", .14), ("barrels", .18))


def yard(site, quays, spots, props):
    """The open dock and team-yard ground left behind the quays: freight, drays standing, lumber,
    rows of barrels, as the river views show such ground. Each piece takes its footprint, so none
    stands on another, a street, a building or a yard of the railways'."""
    seen = set()
    for q in quays:
        p0, p1 = q["land_edge"]
        L = math.dist(p0, p1)
        if L < 6:
            continue
        ue, un = (p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L
        ne, nn = -un, ue
        water = water_mid(q)
        mid = ((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)
        if (water[0] - mid[0]) * ne + (water[1] - mid[1]) * nn > 0:
            ne, nn = -ne, -nn
        r = rng(q["id"] + ":yard")
        for row in range(4):
            back = 4.5 + row * 8.5
            for k in range(max(1, int(L // 9))):
                t = (k + 0.5) * L / max(1, int(L // 9)) + (r() - 0.5) * 2.5
                e, n = p0[0] + ue * t + ne * back, p0[1] + un * t + nn * back
                cell = (round(e / 6), round(n / 6))
                if cell in seen:
                    continue
                if r() < 0.3:
                    continue
                kind = pick(r, YARD_KINDS)
                along = math.degrees(math.atan2(ue, un)) % 360
                w, d = {"freight": (3.4, 2.6), "wagon": (2.0, 4.6), "lumber": (4.6, 2.4), "barrels": (4.2, 1.8)}[kind]
                bearing = (along + (90 if kind == "wagon" else 0) + (r() - 0.5) * 16) % 360
                cand = {"e": e, "n": n, "width_m": w, "depth_m": d, "bearing_deg": bearing}
                if not site.clear(cand) or not site.off_track(e, n, kind):
                    continue
                seen.add(cell)
                site.take({**cand, "id": f"yard:{q['id']}:{row}:{k}"})
                y = round(max(GRADE, site.field(e, n)), 3)
                item = {"kind": kind, "e": round(e, 2), "n": round(n, 2), "heading_deg": round(bearing, 1), "w": w, "d": d, "y": y,
                        "seed": int(r() * 1e6), "quay": q["id"]}
                if kind == "freight":
                    item["goods"] = ["crates", "barrels", "sacks", "bales"][int(r() * 4)]
                props["yard"].append(item)
                face = round((math.degrees(math.atan2(-ne, -nn)) + 180) % 360, 1)
                if kind == "wagon":
                    spots.append({"kind": "team_yard", "e": item["e"], "n": item["n"], "heading_deg": round(bearing, 1), "quay": q["id"]})
                else:
                    spots.append({"kind": "freight_pile", "e": item["e"], "n": item["n"], "heading_deg": face, "goods": item.get("goods", kind), "quay": q["id"]})


def build():
    site = Site()
    new = []
    sw = south_water_row(site, new)
    bw = bank_warehouses(site, new)
    rows = list(site.doc["buildings"]) + new
    dressed = dress(site, rows)
    spots, props = spots_and_props(site, rows, dressed, new)
    fields = ["id", "e", "n", "width_m", "depth_m", "eave_m", "bearing_deg", "kit", "tone", "facade", "district", "base_m", "use"]
    doc = {
        "_doc": "GENERATED by tools/build_river_front_1871.py from data/context/1871.json (T-3947). The 1871 river front: "
                "`buildings` are generic kit rows laid on the free ground between the river streets and the water (drawn by "
                "renderers/web/js/city-context.js with the city's own rows and kit templates, burning with them); `loading_columns` "
                "names, for each building whose wall faces a quay's water within 34 m, that wall and the places along it (metres "
                "from the wall's centre, as city-context lays the building: front at local -z, x across) where a column of loading "
                "doors under a hoist beam stands, for whoever draws the fronts (this file draws none); `props` are the docks' "
                "derricks and freight, the goods on South Water Street's walks, and the dock yards' freight, drays, lumber and "
                "barrels (renderers/web/js/river-front-1871.js; each with its ground height y); "
                "`work_spots` are where the river front's work is done, for the figures: each {kind, e, n, heading_deg (the way "
                "a worker there faces), the building or quay it belongs to, and for some the goods or floors}; `work_kinds` says "
                "what work each kind is. Local ENU metres; heading clockwise from north.",
        "ticket": "T-3947", "scene": "1871", "liberty": LIBERTY, "confidence": "reconstructed", "sources": SOURCES,
        "generated_by": "tools/build_river_front_1871.py",
        "inputs_sha256": hashlib.sha256(DOC.read_bytes() + LANDMARKS.read_bytes() + TRACKS.read_bytes() + (WALLS.read_bytes() if WALLS.exists() else b"") + Path(__file__).read_bytes()).hexdigest(),
        "census": {"south_water_fronts": sw, "bank_warehouses": bw, "dressed_buildings": len(dressed), "work_spots": len(spots),
                   "by_kind": dict(sorted(collections.Counter(s["kind"] for s in spots).items())),
                   "derricks": len(props["derricks"]), "freight": len(props["freight"]), "walk_goods": len(props["walk_goods"]), "yard": len(props["yard"])},
        "buildings": new,
        "loading_columns": dressed,
        "props": props,
    }
    for sp in spots:
        sp["e"], sp["n"] = round(sp["e"], 1), round(sp["n"], 1)
    work = {
        "_doc": "GENERATED by tools/build_river_front_1871.py (T-3947) beside river_front_1871.json: where the 1871 river front's "
                "work is done, for whoever places the figures. Each spot is {kind, e, n (local east/north metres, as "
                "data/context/1871.json), heading_deg (the way a worker there faces, clockwise from north), and the `building` "
                "or `quay` id it belongs to; a hoist_door also names its `wall` and `floors`, a freight pile or walk goods its "
                "`goods`}. `work_kinds` says what is done at each kind. Ground heights: a quay's deck is 3.32 m, a walk 3.38 m, "
                "open ground the terrain's.",
        "ticket": "T-3947", "scene": "1871", "liberty": LIBERTY, "confidence": "reconstructed",
        "inputs_sha256": doc["inputs_sha256"], "work_kinds": WORK,
        "census": doc["census"]["by_kind"],
        "work_spots": spots,
    }
    dump = lambda d: (json.dumps(d, separators=(",", ":"), ensure_ascii=False) + "\n").encode()
    return {OUT: dump(doc), SPOTS: dump(work)}, doc["census"]


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    blobs, census = build()
    print(json.dumps(census))
    if args.check:
        stale = [path for path, blob in blobs.items() if not path.exists() or path.read_bytes() != blob]
        for path in stale:
            print(f"{path.relative_to(ROOT)} is stale: run python3 tools/build_river_front_1871.py", file=sys.stderr)
        if stale:
            return 1
        print("river front 1871: up to date")
        return 0
    for path, blob in blobs.items():
        path.write_bytes(blob)
        print(f"wrote {path.relative_to(ROOT)} ({len(blob):,} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
