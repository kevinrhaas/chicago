#!/usr/bin/env python3
"""The tall landmarks of the 1871 and 1904 context cities (T-3859).

    python3 tools/build_landmarks.py           # writes data/landmarks/1871.json and 1904.json
    python3 tools/build_landmarks.py --check   # rebuilds in memory and fails on drift or a clash

The owner, 2026-11-29: "In many of the top down views of the context city of 1904 and 1871 I
would think there would have been more church steeples and maybe more smokestacks ... do your
history research and add correct churches and other tall items like smokestacks or other
industrial sites working sites docks yards etc".

INPUT is the authored research file data/landmarks/research.json: each landmark's name, where a
source puts it (a street corner, a block face, a point the fire map already places, or a river
bank), its form (a church's size class and tower, an elevator, a gas works, a mill, a lumber
yard, a station's tower) and the sources for each. OUTPUT is one sidecar per scene: every
landmark placed in that scene's own local metres, as a list of primitive parts (box, gable,
pyramid, cylinder) the renderer instances (renderers/web/js/landmarks.js). Nothing here is a
model of the building: the parts are the shape a bird's-eye view reads, at heights that are
reconstructed unless a source states them, and each says which.

WHERE. Both scenes resolve a street corner on the 1871 context plan's own streets (the 1870
Mitchell map's lines, data/context/1871.json junctions), so a church lands on its block of the
town the visitor walks. 1904 then moves each landmark onto its own scene's street lines (the
1904 context's measured-and-filled grid, data/context/1904.json), never more than 45 m. A
landmark that would stand on a carriageway is refused (--check fails), as is one in the lake.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import statistics as st
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RESEARCH = ROOT / "data/landmarks/research.json"
OUT = {"1871": ROOT / "data/landmarks/1871.json", "1904": ROOT / "data/landmarks/1904.json"}

# Chicago's modern address grid for the streets a corner may name and the 1871 plan does not
# (8 blocks to the mile; State and Madison 0). Used only to interpolate between named lines of
# the plan itself, then snapped to the nearest street the plan draws.
GRID_X = {"State": 0, "Wabash": 50, "Michigan": 100, "Indiana": 200, "Prairie": 300, "Calumet": 400,
          "Dearborn": -36, "Clark": -100, "LaSalle": -140, "Fifth": -200, "Wells": -200, "Franklin": -300,
          "Canal": -500, "Clinton": -540, "Jefferson": -600, "Desplaines": -650, "Union": -700,
          "Halsted": -800, "Green": -832, "Peoria": -900, "Sangamon": -932, "Morgan": -1000,
          "Carpenter": -1032, "Aberdeen": -1100, "May": -1132, "Throop": -1300, "Loomis": -1400,
          "Ashland": -1600}
GRID_Y = {"Madison": 0, "Washington": 100, "Randolph": 150, "Lake": 200, "Kinzie": 400,
          "Monroe": -100, "Adams": -200, "Jackson": -300, "Van Buren": -400, "Congress": -500,
          "Harrison": -600, "Polk": -800, "Taylor": -1000, "Twelfth": -1200, "Fourteenth": -1400,
          "Sixteenth": -1600, "Eighteenth": -1800, "Twentieth": -2000, "Twenty-second": -2200,
          "Fifteenth": -1500, "Twenty-first": -2100, "Twenty-third": -2300, "Twenty-fourth": -2400,
          "Twenty-sixth": -2600, "Twenty-seventh": -2700, "Twenty-ninth": -2900, "Eleventh": -1100,
          "Thirteenth": -1300, "Chicago": 800, "Division": 1200, "Schiller": 1400, "North": 1600}

# Size classes of a church (metres). RECONSTRUCTED: bounded by the period's Chicago churches as
# the sources describe them (seating, "imposing", "plain", frame or stone) and by the sizes of
# the churches this project has already modelled from drawings (Second Presbyterian, 1936
# Michigan; St. Michael's 1871, 200 x 80 ft per Andreas vol. 2 p. 405).
CHURCH = {
    "large":  {"w": 22, "d": 44, "eave": 13, "rise": 9, "tower_s": 8, "tower_h": 34, "spire_h": 26},
    "medium": {"w": 18, "d": 34, "eave": 10, "rise": 7, "tower_s": 6, "tower_h": 26, "spire_h": 18},
    "small":  {"w": 13, "d": 26, "eave": 7, "rise": 5.5, "tower_s": 4, "tower_h": 14, "spire_h": 8},
}
GAP_M = 1.0          # from the walk's edge to the building line
MAX_1904_SHIFT_M = 60.0


def load(path):
    return json.loads(Path(path).read_text())


def canonical(v):
    """One landmark to a line, so a diff reads by landmark and the file stays small."""
    head = {k: x for k, x in v.items() if k not in ("landmarks", "grounds", "tracks")}
    one = lambda r: json.dumps(r, ensure_ascii=False, separators=(",", ":"))
    body = json.dumps(head, indent=1, ensure_ascii=False)[:-2]
    out = body + ',\n "landmarks": [\n  ' + ",\n  ".join(one(r) for r in v.get("landmarks", [])) + "\n ]"
    if "grounds" in v:
        out += ',\n "grounds": [\n  ' + ",\n  ".join(one(r) for r in v["grounds"]) + "\n ]"
        out += ',\n "tracks": ' + one(v["tracks"])
    return (out + "\n}\n").encode()


# ------------------------------------------------------------------------------------------
# the 1871 plan: named lines, street half-widths, river banks
# ------------------------------------------------------------------------------------------

def short(name):
    for p in ("North ", "South ", "West "):
        if name.startswith(p):
            name = name[len(p):]
    for s in (" Street", " Avenue", " Court", " Place", " Road"):
        if name.endswith(s):
            name = name[: -len(s)]
    return name


class Plan:
    def __init__(self, doc):
        self.doc = doc
        ori = defaultdict(list)
        self.segs = []
        for s in doc["streets"]:
            a, b = s["a"], s["b"]
            ns = abs(b[0] - a[0]) < abs(b[1] - a[1])
            self.segs.append((a, b, ns, s["width_m"] / 2 + s.get("walk_m", 0), s["width_m"] / 2))
            if s["name"]:
                ori[s["name"]].append(ns)
        self.ns_lines = defaultdict(list)   # full name -> [e]
        self.ew_lines = defaultdict(list)   # full name -> [n]
        for j in doc["junctions"]:
            e, n = j[0], j[1]
            for nm in j[2:4]:
                if ori.get(nm) and st.mean(ori[nm]) > 0.5:
                    self.ns_lines[nm].append((e, n))
                else:
                    self.ew_lines[nm].append((e, n))
        self.quays = defaultdict(list)
        for w in doc["walk_decks"]:
            if w["kind"] != "quay":
                continue
            le = w["land_edge"]
            mid = [(le[0][0] + le[1][0]) / 2, (le[0][1] + le[1][1]) / 2]
            cx = sum(p[0] for p in w["pts"]) / len(w["pts"])
            cy = sum(p[1] for p in w["pts"]) / len(w["pts"])
            ux, uy = mid[0] - cx, mid[1] - cy
            L = math.hypot(ux, uy) or 1
            ex, ey = le[1][0] - le[0][0], le[1][1] - le[0][1]
            self.quays[w["river_id"]].append({"mid": mid, "in": (ux / L, uy / L),
                                              "along": math.degrees(math.atan2(ex, ey)) % 180})

    def _named(self, table, want, side_prefix):
        """The plan's line for a short street name: the division's own prefixed name if the plan
        has one, else the bare name (never another division's)."""
        cands = [k for k in table if short(k) == want]
        if not cands:
            return None
        own = [k for k in cands if side_prefix and k.startswith(side_prefix)]
        bare = [k for k in cands if not k.startswith(("West ", "North ", "South "))]
        other = [k for k in cands if k not in own and k not in bare]
        pick = own or bare or ([] if side_prefix == "North " else [k for k in other if not k.startswith("North ")])
        return pick[0] if pick else None

    def ns_e(self, name, n, prefix=""):
        k = self._named(self.ns_lines, short(name), prefix)
        if k:
            pts = sorted(self.ns_lines[k], key=lambda p: abs(p[1] - n))[:2]
            return st.mean(p[0] for p in pts), k
        return None, None

    def ew_n(self, name, e, prefix=""):
        k = self._named(self.ew_lines, short(name), prefix)
        if k:
            pts = sorted(self.ew_lines[k], key=lambda p: abs(p[0] - e))[:2]
            return st.mean(p[1] for p in pts), k
        return None, None

    def interp_x(self, x, n):
        """e for a grid x, between the plan's named N-S lines near this n."""
        known = []
        for gname, gx in GRID_X.items():
            e, _ = self.ns_e(gname, n, "South " if n < 0 else "North ")
            if e is not None:
                known.append((gx, e))
        return interp(known, x)

    def interp_y(self, y, e):
        """n for a grid y, between the plan's named E-W lines near this e."""
        known = []
        for gname, gy in GRID_Y.items():
            n, _ = self.ew_n(gname, e, "West " if e < -100 else "")
            if n is not None:
                known.append((gy, n))
        return interp(known, y)

    def snap_ns(self, e, n, reach=60):
        """The nearest N-S street line the plan draws, its e at n and its half-width."""
        best = None
        for a, b, ns, hw, _cw in self.segs:
            if not ns:
                continue
            lo, hi = sorted((a[1], b[1]))
            if not (lo - 5 <= n <= hi + 5):
                continue
            t = (n - a[1]) / ((b[1] - a[1]) or 1)
            x = a[0] + t * (b[0] - a[0])
            if abs(x - e) <= reach and (best is None or abs(x - e) < abs(best[0] - e)):
                best = (x, hw, math.degrees(math.atan2(b[0] - a[0], b[1] - a[1])))
        return best

    def snap_ew(self, e, n, reach=60):
        best = None
        for a, b, ns, hw, _cw in self.segs:
            if ns:
                continue
            lo, hi = sorted((a[0], b[0]))
            if not (lo - 5 <= e <= hi + 5):
                continue
            t = (e - a[0]) / ((b[0] - a[0]) or 1)
            y = a[1] + t * (b[1] - a[1])
            if abs(y - n) <= reach and (best is None or abs(y - n) < abs(best[0] - n)):
                best = (y, hw)
        return best

    def on_carriageway(self, pts):
        """The carriageway a footprint reaches onto, if any (its edges walked every 2 m)."""
        for a, b, ns, hw, cw in self.segs:
            for p in edge_points(pts):
                if seg_dist(p, a, b) < cw:
                    return a, b
        return None


def edge_points(pts, step=2.0):
    out = []
    for k in range(len(pts)):
        p, q = pts[k], pts[(k + 1) % len(pts)]
        L = math.hypot(q[0] - p[0], q[1] - p[1]); m = max(1, int(L // step))
        out += [[p[0] + (q[0] - p[0]) * t / m, p[1] + (q[1] - p[1]) * t / m] for t in range(m)]
    out.append([sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)])
    return out


def interp(known, x):
    """Piecewise between known (grid, metres) pairs; past the last, the survey's own pitch
    (an eighth of a mile, 201.2 m, to 100 of the grid's numbers)."""
    known = sorted(set(known))
    lo = [k for k in known if k[0] <= x]; hi = [k for k in known if k[0] >= x]
    if lo and hi:
        a, b = lo[-1], hi[0]
        return a[1] if a == b else a[1] + (x - a[0]) * (b[1] - a[1]) / (b[0] - a[0])
    k = lo[-1] if lo else hi[0]
    return k[1] + (x - k[0]) * 2.012


def seg_dist(p, a, b):
    ax, ay = a; bx, by = b; px, py = p
    dx, dy = bx - ax, by - ay
    L2 = dx * dx + dy * dy or 1e-9
    t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / L2))
    return math.hypot(px - ax - t * dx, py - ay - t * dy)


def rect(e, n, w, d, bearing):
    """Corners of a w (across) x d (along the bearing) rectangle."""
    t = math.radians(bearing)
    u = (math.sin(t), math.cos(t)); v = (u[1], -u[0])
    return [[round(e + su * u[0] * d / 2 + sv * v[0] * w / 2, 2), round(n + su * u[1] * d / 2 + sv * v[1] * w / 2, 2)]
            for su, sv in ((1, 1), (1, -1), (-1, -1), (-1, 1))]


# ------------------------------------------------------------------------------------------
# forms -> parts. A part: [shape, dx, dz, y0, w, h, d, mat] in the landmark's own frame
# (x across, z along its bearing, y up from its ground), shape box|gable|pyramid|cylinder.
# A gable's ridge runs along z; a cylinder's w and d are its diameter.
# ------------------------------------------------------------------------------------------

def finish(parts):
    """Centre the parts on their footprint; give the footprint and the top."""
    x0 = min(p[1] - p[4] / 2 for p in parts); x1 = max(p[1] + p[4] / 2 for p in parts)
    z0 = min(p[2] - p[6] / 2 for p in parts); z1 = max(p[2] + p[6] / 2 for p in parts)
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    out = [[p[0], round(p[1] - cx, 2), round(p[2] - cz, 2)] + [round(v, 2) for v in p[3:7]] + [p[7]] for p in parts]
    return out, round(x1 - x0, 2), round(z1 - z0, 2), round(max(p[3] + p[5] for p in parts), 2)


def windows(parts, w, d, h, y0, n, mat="glass_dark", side_only=False):
    """Tall dark openings a little proud of a nave's long walls: what a bird's-eye view reads."""
    pitch = d / (n + 1)
    for k in range(n):
        z = -d / 2 + pitch * (k + 1)
        for sx in (-1, 1):
            parts.append(["box", sx * (w / 2 + 0.06), z, y0, 0.14, h, min(1.6, pitch * 0.45), mat])


def church_parts(f):
    c = dict(CHURCH[f.get("size", "medium")])
    c.update({k: v for k, v in f.items() if k in c})
    w, d, eave, rise = c["w"], c["d"], c["eave"], c["rise"]
    mat = f.get("mat", "brick")
    roof = f.get("roof_mat", "slate")
    parts = [["box", 0, 0, 0, w, eave, d, mat], ["gable", 0, 0, eave, w, rise, d, roof]]
    windows(parts, w, d, eave * 0.55, eave * 0.25, max(3, round(d / 7)))
    tower = f.get("tower", "spire")
    s, th, sp = c["tower_s"], c["tower_h"], c["spire_h"]
    front = -d / 2 - s * 0.35      # the tower stands out of the front wall, as most did
    def one(x):
        parts.append(["box", x, front, 0, s, th, s, mat])
        # the belfry's openings, one to a face, under the cap
        bh = min(4.0, th * 0.16)
        parts.append(["box", x, front, th - bh - 1.0, s + 0.12, bh, s * 0.34, "glass_dark"])
        parts.append(["box", x, front, th - bh - 1.0, s * 0.34, bh, s + 0.12, "glass_dark"])
        cap = {"spire": sp, "twin": sp, "flat": 1.0, "stump": 0.5, "belfry": sp}[tower]
        parts.append(["pyramid", x, front, th, s * 1.06, cap, s * 1.06, roof])
    if tower == "twin":
        for x in (-w / 2 + s / 2, w / 2 - s / 2):
            one(x)
    elif tower != "none":
        one({"left": -w / 2 + s / 2, "right": w / 2 - s / 2}.get(f.get("tower_at", "centre"), 0))
    if f.get("aisles"):
        for sx in (-1, 1):
            parts.append(["box", sx * (w / 2 + 3), 0, 0, 6, eave * 0.55, d * 0.86, mat])
    return finish(parts)


def elevator_parts(f):
    """A grain elevator of the 1860s: a tall timber house of bins under a low roof, the cupola
    of its scales and garners along the ridge, the engine house's stack beside it."""
    w, d, eave, rise = f.get("w", 28), f.get("d", 55), f.get("eave", 27), f.get("rise", 5)
    mat = f.get("mat", "timber_grey")
    cw, cl, ch = w * 0.42, d * 0.7, f.get("cupola_h", 9)
    parts = [["box", 0, 0, 0, w, eave, d, mat],
             ["gable", 0, 0, eave, w, rise, d, "roof_dark"],
             ["box", 0, 0, eave + rise * 0.5, cw, ch + rise * 0.5, cl, mat],
             ["gable", 0, 0, eave + rise + ch, cw, 2.5, cl, "roof_dark"],
             ["box", w / 2 + 4, d / 2 - 7, 0, 7, 8, 10, "brick"],
             ["cylinder", w / 2 + 4, d / 2 - 4, 0, 2.6, f.get("stack_h", 32), 2.6, "brick_dark"]]
    windows(parts, w, d, 1.2, eave * 0.8, max(3, round(d / 9)))
    return finish(parts)


def works_parts(f):
    """A works: its long shops, its sheds, its stacks."""
    mat = f.get("mat", "brick")
    parts = []
    for (dx, dz, ww, dd, hh) in f["shops"]:
        parts.append(["box", dx, dz, 0, ww, hh, dd, mat])
        parts.append(["gable", dx, dz, hh, ww, min(4.0, ww * 0.22), dd, "roof_dark"])
    for (dx, dz, h, r) in f.get("stacks", []):
        parts.append(["cylinder", dx, dz, 0, r, h, r, "brick_dark"])
    return finish(parts)


def gasworks_parts(f):
    """A gas works: the retort house and its stack, the gas holders' iron bells in their tanks."""
    parts = [["box", 12, 18, 0, 14, 9, 40, "brick"], ["gable", 12, 18, 9, 14, 4, 40, "roof_dark"],
             ["box", 12, -14, 0, 12, 7, 16, "brick"], ["gable", 12, -14, 7, 12, 3, 16, "roof_dark"],
             ["cylinder", 18, 0, 0, 2.6, f.get("stack_h", 36), 2.6, "brick_dark"]]
    for dz, dia, h in f.get("holders", [[-24, 30, 15], [12, 26, 12]]):
        parts.append(["cylinder", -10, dz, 0, dia, h, dia, "iron"])
        parts.append(["cylinder", -10, dz, h, dia * 0.9, 1.4, dia * 0.9, "iron_dark"])
    return finish(parts)


def yard_parts(f, seed):
    """A lumber yard: piles in rows with alleys between, the yard office at one end."""
    w, d = f.get("w", 44), f.get("d", 90)
    rows, cols = f.get("rows", 3), f.get("cols", 8)
    pw, pd = (w - (rows + 1) * 3.2) / rows, (d - (cols + 1) * 2.4) / cols
    parts = []
    h = int(hashlib.sha256(seed.encode()).hexdigest()[:8], 16)
    for r in range(rows):
        for c in range(cols):
            h = (h * 1103515245 + 12345) & 0x7FFFFFFF
            if h % 9 == 0:
                continue          # a pile drawn down
            ph = 3.0 + (h % 1000) / 1000 * 3.5
            x = -w / 2 + 3.2 + pw / 2 + r * (pw + 3.2)
            z = -d / 2 + 2.4 + pd / 2 + c * (pd + 2.4)
            parts.append(["box", x, z, 0, pw, ph, pd, "lumber"])
    parts.append(["box", w / 2 - 4, d / 2 + 5, 0, 6, 4.5, 8, "frame_white"])
    parts.append(["gable", w / 2 - 4, d / 2 + 5, 4.5, 6, 2, 8, "roof_dark"])
    return finish(parts)


def tower_building_parts(f):
    parts = []
    for b in f["blocks"]:
        dx, dz, w, d, h = b["at"][0], b["at"][1], b["w"], b["d"], b["h"]
        parts.append(["box", dx, dz, 0, w, h, d, b.get("mat", "stone_pale")])
        if b.get("roof") == "gable":
            parts.append(["gable", dx, dz, h, w, b.get("rise", 6), d, "roof_dark"])
        # T-3879: a block may give its storeys and bays, drawn as rows of dark openings on its
        # long walls, and a crenellated parapet (merlons along its edges), as a photograph shows
        storeys, bays = b.get("storeys", 0), b.get("bays", 0)
        for k in range(storeys):
            sh = (h - b.get("parapet", 0)) / storeys
            wp = []
            windows(wp, w, d, sh * 0.5, k * sh + sh * 0.22, bays)
            parts += [[q[0], q[1] + dx, q[2] + dz] + q[3:] for q in wp]
        if b.get("parapet"):
            battlement(parts, dx, dz, w, d, h, b.get("mat", "stone_pale"))
    t = f["tower"]
    tx, tz = t["at"]
    tm = t.get("mat", "stone_pale")
    parts.append(["box", tx, tz, 0, t["s"], t["h"], t["s"], tm])
    parts.append(["box", tx, tz, t["h"] - 6, t["s"] + 0.14, 3.2, t["s"] * 0.5, "glass_dark"])
    parts.append(["box", tx, tz, t["h"] - 6, t["s"] * 0.5, 3.2, t["s"] + 0.14, "glass_dark"])
    for k, y in enumerate(t.get("stages", [])):        # an opening to a face at each stage
        parts.append(["box", tx, tz, y, t["s"] + 0.14, 2.0, t["s"] * 0.22, "glass_dark"])
        parts.append(["box", tx, tz, y, t["s"] * 0.22, 2.0, t["s"] + 0.14, "glass_dark"])
    if t.get("battlement"):
        battlement(parts, tx, tz, t["s"] + 0.6, t["s"] + 0.6, t["h"], tm)
    else:
        parts.append(["pyramid", tx, tz, t["h"], t["s"] * 1.05, t.get("cap", 6), t["s"] * 1.05, t.get("cap_mat", "slate")])
    for tx2, tz2, ts, th in f.get("turrets", []):      # small corner turrets over the parapet
        parts.append(["box", tx2, tz2, 0, ts, th, ts, tm])
        battlement(parts, tx2, tz2, ts + 0.3, ts + 0.3, th, tm, merlon=0.6)
    return finish(parts)


def battlement(parts, dx, dz, w, d, top, mat, merlon=1.0):
    """Merlons a metre high along a flat top's four edges, a merlon's width apart."""
    for along, span, fixed in ((True, d, w), (False, w, d)):
        n = max(2, int(span / (2 * merlon)))
        for k in range(n + 1):
            v = -span / 2 + merlon / 2 + k * (span - merlon) / n
            for side in (-1, 1):
                o = side * (fixed / 2 - 0.3)
                x, z = (o, v) if along else (v, o)
                parts.append(["box", dx + x, dz + z, top, 0.6 if along else merlon, merlon, merlon if along else 0.6, mat])


def shed_parts(f):
    """A depot's train shed or a railway's freight house: one long low house under a gable
    (a train shed's high roof), its doors or arches in a row along both sides; a passenger
    depot's head house across its front if the form gives one."""
    w, d, eave, rise = f.get("w", 20), f.get("d", 120), f.get("eave", 6.5), f.get("rise", 3.5)
    mat, roof = f.get("mat", "brick"), f.get("roof_mat", "roof_dark")
    parts = [["box", 0, 0, 0, w, eave, d, mat], ["gable", 0, 0, eave, w, rise, d, roof]]
    windows(parts, w, d, min(3.6, eave * 0.6), 0.2 if f.get("doors", True) else eave * 0.4,
            max(4, round(d / 12)))
    if f.get("lantern"):
        parts.append(["box", 0, 0, eave + rise * 0.55, w * 0.18, rise * 0.55, d * 0.9, roof])
    hd = f.get("head")
    if hd:
        parts.append(["box", 0, -d / 2 - hd["d"] / 2 + 0.5, 0, hd["w"], hd["h"], hd["d"], hd.get("mat", mat)])
        parts.append(["gable", 0, -d / 2 - hd["d"] / 2 + 0.5, hd["h"], hd["w"], hd.get("rise", 4), hd["d"], roof])
    return finish(parts)


def pier_parts(f):
    """A harbour pier or breakwater: a timber crib's deck a little over the lake (its parts rise
    from a metre under the water; landmarks.js), and the light-house on it if it carries one."""
    w, d, deck = f.get("w", 12), f.get("d", 200), f.get("deck", 2.8)
    parts = [["box", 0, 0, 0, w, deck, d, "timber_pier"]]
    lh = f.get("light")
    if lh:
        z = lh.get("at", d / 2 - 12)
        s, h = lh.get("s", 5.0), lh.get("h", 14.0)
        parts.append(["box", 0, z, deck, s, h, s, "frame_white"])
        parts.append(["box", 0, z, deck + h, s * 0.7, 2.4, s * 0.7, "glass_dark"])
        parts.append(["pyramid", 0, z, deck + h + 2.4, s * 0.9, 2.2, s * 0.9, "iron_dark"])
    return finish(parts)


def parts_for(L):
    k, f = L["kind"], L.get("form", {})
    if k == "shed":
        return shed_parts(f)
    if k == "pier":
        return pier_parts(f)
    if k == "church":
        return church_parts(f)
    if k == "elevator":
        return elevator_parts(f)
    if k == "works":
        return works_parts(f)
    if k == "gasworks":
        return gasworks_parts(f)
    if k == "yard":
        return yard_parts(f, L["id"])
    if k == "tower_building":
        return tower_building_parts(f)
    raise SystemExit(f"{L['id']}: unknown kind {k}")


# ------------------------------------------------------------------------------------------
# placing
# ------------------------------------------------------------------------------------------

FRONT_BEARING = {"n": 180.0, "s": 0.0, "e": 270.0, "w": 90.0}   # bearing of the along-axis, front at -z


def corner_point(plan, ns, ew, division, problems, lid):
    """Where two streets the source names cross, on the plan's own lines."""
    ns_pref = "North " if division == "n" else "South "
    ew_pref = "West " if division == "w" else ""
    def ns_at(n):
        k = plan._named(plan.ns_lines, short(ns), ns_pref)
        if k:
            return plan.ns_e(ns, n, ns_pref)[0], None
        gx = GRID_X.get(short(ns))
        if gx is None:
            return None, None
        x = plan.interp_x(gx, n)
        s = plan.snap_ns(x, n, 30)
        return (s[0] if s else x), "grid"
    def ew_at(e):
        k = plan._named(plan.ew_lines, short(ew), ew_pref)
        if k:
            return plan.ew_n(ew, e, ew_pref)[0], None
        gy = GRID_Y.get(short(ew))
        if gy is None:
            return None, None
        y = plan.interp_y(gy, e)
        s = plan.snap_ew(e, y, 30)
        return (s[0] if s else y), "grid"
    e, n, how = 0.0, -500.0, set()
    for _ in range(3):
        e1, h1 = ns_at(n)
        if e1 is None:
            problems.append(f"{lid}: {ns} has no line on the plan near n {n:.0f}"); return None
        n1, h2 = ew_at(e1)
        if n1 is None:
            problems.append(f"{lid}: {ew} has no line on the plan near e {e1:.0f}"); return None
        e, n = e1, n1
        how |= {h for h in (h1, h2) if h}
    # the drawn line itself where the plan draws one here (the junction medians drift)
    sn_ = plan.snap_ns(e, n, 25); se_ = plan.snap_ew(e, n, 25)
    return (sn_[0] if sn_ else e), (se_[0] if se_ else n), bool(how)


def place_1871(L, plan, problems):
    at = L["at"]
    parts, W, D, top = parts_for(L)
    front = L.get("form", {}).get("front")
    bearing = FRONT_BEARING.get(front, at.get("bearing", 0.0))
    ext_e = D if bearing % 180 == 90 else W
    ext_n = W if bearing % 180 == 90 else D
    if "local" in at:
        e, n = at["local"]
        basis = at.get("basis", "a point the 1871 fire map already places (data/fire/1871.json)")
    elif "river" in at:
        qs = [q for q in plan.quays[at["river"]]
              if {"e": q["in"][0] > 0.5, "w": q["in"][0] < -0.5, "n": q["in"][1] > 0.5, "s": q["in"][1] < -0.5}.get(at.get("inland"), True)]
        if not qs:
            problems.append(f"{L['id']}: no quay on the {at['river']} faces {at.get('inland')}"); return None
        q = min(qs, key=lambda q: math.hypot(q["mid"][0] - at["near"][0], q["mid"][1] - at["near"][1]))
        if math.hypot(q["mid"][0] - at["near"][0], q["mid"][1] - at["near"][1]) > 160:
            problems.append(f"{L['id']}: the nearest {at['river']} quay is far from {at['near']}"); return None
        bearing = q["along"] + at.get("turn", 0)
        back = (D if at.get("turn") else W) / 2 + at.get("back_m", 3)
        e = q["mid"][0] + q["in"][0] * back
        n = q["mid"][1] + q["in"][1] * back
        basis = f"on the {at['river'].replace('_', ' ')}'s bank, on the plan's quay nearest the place the source names"
    else:
        division = at.get("division", "s")
        if "between" in at:          # a block face of an avenue: ns, between two cross streets, side e|w
            ps = [corner_point(plan, at["ns"], x, division, problems, L["id"]) for x in at["between"]]
            if None in ps: return None
            e0, n0 = (ps[0][0] + ps[1][0]) / 2, (ps[0][1] + ps[1][1]) / 2
            grid = ps[0][2] or ps[1][2]
            sns = plan.snap_ns(e0, n0, 25) or (e0, 8.3, 0)
            se = 1 if at["side"] == "e" else -1
            e, n = e0 + se * (sns[1] + ext_e / 2 + GAP_M), n0 + at.get("along_m", 0)
        elif "between_ns" in at:     # a block face of a cross street: ew, between two avenues, side n|s
            ps = [corner_point(plan, x, at["ew"], division, problems, L["id"]) for x in at["between_ns"]]
            if None in ps: return None
            e0, n0 = (ps[0][0] + ps[1][0]) / 2, (ps[0][1] + ps[1][1]) / 2
            grid = ps[0][2] or ps[1][2]
            sew = plan.snap_ew(e0, n0, 25) or (n0, 8.3)
            sn = 1 if at["side"] == "n" else -1
            e, n = e0 + at.get("along_m", 0), n0 + sn * (sew[1] + ext_n / 2 + GAP_M)
        else:
            c = corner_point(plan, at["ns"], at["ew"], division, problems, L["id"])
            if c is None: return None
            e0, n0, grid = c
            sns = plan.snap_ns(e0, n0, 25) or (e0, 8.3, 0)
            sew = plan.snap_ew(e0, n0, 25) or (n0, 8.3)
            corner = at["corner"]
            se = 1 if "e" in corner else -1
            sn = 1 if "n" in corner else -1
            e = e0 + se * (sns[1] + ext_e / 2 + GAP_M) + at.get("along_e_m", 0)
            n = n0 + sn * (sew[1] + ext_n / 2 + GAP_M) + at.get("along_n_m", 0)
            if at.get("centred"):        # a station at the head of a street, on its line
                e = e0
        basis = "the corner or block face the source names, on the 1870 plan's own street lines"
        if grid:
            basis += " (a street the plan draws but does not name is the plan's street nearest the address grid's line)"
    if "nudge" in at:
        e += at["nudge"][0]; n += at["nudge"][1]
    anchor = (e0, n0) if "local" not in at and "river" not in at else (e, n)
    pts = rect(e, n, W, D, bearing)
    return {"e": round(e, 2), "n": round(n, 2), "bearing": round(bearing % 360, 2), "w": round(W, 2), "d": round(D, 2),
            "top": round(top, 2), "pts": pts, "parts": parts, "placed_by": basis, "_anchor": anchor}


def nearest_clear(p, on_road, limit_m):
    """The nearest spot (2 m rings, 16 bearings) where the footprint is off every carriageway."""
    if not on_road(p["pts"]):
        return 0.0
    for r in range(2, int(limit_m) + 1, 2):
        for k in range(16):
            t = math.radians(k * 22.5)
            e, n = p["e"] + r * math.sin(t), p["n"] + r * math.cos(t)
            pts = rect(e, n, p["w"], p["d"], p["bearing"])
            if not on_road(pts):
                p["e"], p["n"], p["pts"] = round(e, 2), round(n, 2), pts
                return float(r)
    return 0.0


def settle(p, on_road, limit_m=24.0):
    """Step a footprint away from its corner until it is off every carriageway (at most limit_m)."""
    ax, ay = p["_anchor"]
    dx, dy = p["e"] - ax, p["n"] - ay
    L = math.hypot(dx, dy)
    if L < 1e-6 or not on_road(p["pts"]):
        return 0.0
    ux, uy = dx / L, dy / L
    for k in range(1, int(limit_m) + 1):
        pts = rect(p["e"] + ux * k, p["n"] + uy * k, p["w"], p["d"], p["bearing"])
        if not on_road(pts):
            p["e"] = round(p["e"] + ux * k, 2); p["n"] = round(p["n"] + uy * k, 2); p["pts"] = pts
            return float(k)
    return -1.0


class Grid1904:
    def __init__(self, doc):
        F = doc["fields"]["streets"]
        i = {k: j for j, k in enumerate(F)}
        self.ns, self.ew, self.lines = [], [], []
        for s in doc["streets"]:
            a, b = (s[i["e0"]], s[i["n0"]]), (s[i["e1"]], s[i["n1"]])
            (self.ns if abs(b[0] - a[0]) < abs(b[1] - a[1]) else self.ew).append((a, b))
            self.lines.append((a, b, s[i["name"]]))
        self.half = (doc["projection"]["network"].get("carriageway_m", 11.58)) / 2
        b = doc["buildings"]
        self.box = (min(r[0] for r in b), max(r[0] for r in b), min(r[1] for r in b), max(r[1] for r in b))

    def shift(self, e, n):
        """How far the nearest 1904 lines sit from the 1871 plan's at this point."""
        def near_ns():
            best = None
            for a, b in self.ns:
                lo, hi = sorted((a[1], b[1]))
                if lo - 5 <= n <= hi + 5:
                    t = (n - a[1]) / ((b[1] - a[1]) or 1); x = a[0] + t * (b[0] - a[0])
                    if best is None or abs(x - e) < abs(best - e):
                        best = x
            return best
        def near_ew():
            best = None
            for a, b in self.ew:
                lo, hi = sorted((a[0], b[0]))
                if lo - 5 <= e <= hi + 5:
                    t = (e - a[0]) / ((b[0] - a[0]) or 1); y = a[1] + t * (b[1] - a[1])
                    if best is None or abs(y - n) < abs(best - n):
                        best = y
            return best
        return near_ns(), near_ew()

    def on_carriageway(self, pts):
        for a, b, name in self.lines:
            for p in edge_points(pts):
                if seg_dist(p, a, b) < self.half:
                    return name
        return None


def overlaps(a, b):
    """Do two convex footprints overlap (separating axes)?"""
    for poly in (a, b):
        for k in range(len(poly)):
            p, q = poly[k], poly[(k + 1) % len(poly)]
            ax, ay = q[1] - p[1], p[0] - q[0]
            pa = [x * ax + y * ay for x, y in a]; pb = [x * ax + y * ay for x, y in b]
            if max(pa) <= min(pb) + 0.5 or max(pb) <= min(pa) + 0.5:
                return False
    return True


# ------------------------------------------------------------------------------------------
# the working ground (T-3871): rail yards, docks, the lumber district, the beach, made land
# ------------------------------------------------------------------------------------------

def in_poly(e, n, pts):
    ok = False
    j = len(pts) - 1
    for i in range(len(pts)):
        (xi, yi), (xj, yj) = pts[i], pts[j]
        if (yi > n) != (yj > n) and e < xi + (n - yi) * (xj - xi) / (yj - yi):
            ok = not ok
        j = i
    return ok


def offset_line(a, b, off):
    """The run a..b moved `off` metres to its right (east of a northward run)."""
    L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
    ue, un = (b[0] - a[0]) / L, (b[1] - a[1]) / L
    return [a[0] + un * off, a[1] - ue * off], [b[0] + un * off, b[1] - ue * off]


def clip_run(a, b, polys, step=2.0):
    """The parts of the run a..b that lie inside any of the polygons, as runs."""
    L = math.hypot(b[0] - a[0], b[1] - a[1])
    k = max(1, int(L / step))
    pts = [(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k) for i in range(k + 1)]
    inside = [any(in_poly(p[0], p[1], q) for q in polys) for p in pts]
    runs, start = [], None
    for i, ok in enumerate(inside):
        if ok and start is None:
            start = i
        if (not ok or i == k) and start is not None:
            end = i if ok else i - 1
            if end > start:
                runs.append([list(pts[start]), list(pts[end])])
            start = None
    return runs


def quay_band_polys(doc, inland_m, mix, seed):
    """Behind each of the plan's quays, a strip of the working bank the quay serves: the land
    edge moved inland, its kind drawn by a seeded hand from the mix the source names."""
    out = []
    h = int(hashlib.sha256(seed.encode()).hexdigest()[:8], 16)
    total = sum(w for _, w in mix)
    for w in doc["walk_decks"]:
        if w["kind"] != "quay":
            continue
        (a, b) = w["land_edge"]
        cx = sum(p[0] for p in w["pts"]) / len(w["pts"]); cy = sum(p[1] for p in w["pts"]) / len(w["pts"])
        mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        ux, uy = mid[0] - cx, mid[1] - cy
        L = math.hypot(ux, uy) or 1
        ux, uy = ux / L, uy / L
        h = (h * 1103515245 + 12345) & 0x7FFFFFFF
        r = (h % 10000) / 10000 * total
        kind = mix[-1][0]
        for k, wt in mix:
            if r < wt:
                kind = k; break
            r -= wt
        pts = [a, b, [b[0] + ux * inland_m, b[1] + uy * inland_m], [a[0] + ux * inland_m, a[1] + uy * inland_m]]
        out.append({"kind": kind, "pts": [[round(v, 1) for v in p] for p in pts]})
    return out


_TERRAIN = {}


def terrain_1871():
    """The 1871 ground's heights (the e1871_prefire heightfield, as the renderer samples it)."""
    if "g" not in _TERRAIN:
        sys.path.insert(0, str(ROOT / "tools"))
        import lay_vessels as lv
        lv.EPOCH.setdefault("1871", "e1871_prefire")
        _TERRAIN["g"] = lv.Ground("1871")
    return _TERRAIN["g"]


SHORE_Y = -0.10          # renderers/web/js/terrain.js: below this the ground is water


def _resample(line, step):
    out = [tuple(line[0])]
    carry = 0.0
    for a, b in zip(line, line[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        d = step - carry
        while d <= L:
            t = d / L
            out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
            d += step
        carry = L - (d - step)
    return out


def _cross(p, q, r, s):
    """Do segments pq and rs cross?"""
    def o(a, b, c):
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    return (o(p, q, r) > 0) != (o(p, q, s) > 0) and (o(r, s, p) > 0) != (o(r, s, q) > 0)


def mix_first(mix):
    return max(mix, key=lambda x: x[1])[0]


def river_bank_runs(rivers, ids, inland_m, step_m, explicit, box):
    """T-3894: both banks of each named reach, sampled every `step_m` along its centre line.
    At each sample the bank's water edge is found on the heightfield the renderer draws (the
    first dry ground going out from the channel), and the working ground runs from a few metres
    under the water's face, over the bank's slope, `inland_m` inland (less where another
    channel's water comes first). Returns runs of [water_point, normal, reach_m] per side."""
    T = terrain_1871()
    dry = lambda e, n: T.h(e, n) > SHORE_Y + 0.05
    runs = []
    for r in rivers:
        if r["id"] not in ids:
            continue
        pts = _resample(r["points"], step_m)
        search = max(90.0, float(r.get("width_m", 60)) * 1.4)
        for side in (1, -1):
            run = []
            for i, c in enumerate(pts):
                a = pts[max(0, i - 2)]; b = pts[min(len(pts) - 1, i + 2)]
                tx, ty = b[0] - a[0], b[1] - a[1]
                L = math.hypot(tx, ty) or 1
                nx, ny = -ty / L * side, tx / L * side
                hit = None
                if not dry(*c):
                    k = 1.0
                    while k <= search:
                        if dry(c[0] + nx * k, c[1] + ny * k):
                            hit = (c[0] + nx * k, c[1] + ny * k); break
                        k += 1.0
                ok = hit is not None and (not box or box[0] <= hit[0] <= box[1] and box[2] <= hit[1] <= box[3])
                if ok:
                    reach = 0.0
                    while reach < inland_m and dry(hit[0] + nx * (reach + 1), hit[1] + ny * (reach + 1)):
                        reach += 1.0
                    mid = (hit[0] + nx * reach / 2, hit[1] + ny * reach / 2)
                    ok = reach >= 6 and not any(in_poly(mid[0], mid[1], x) for x in explicit)
                    if ok and run and math.hypot(hit[0] - run[-1][0][0], hit[1] - run[-1][0][1]) > step_m * 3:
                        runs.append(run); run = []
                if ok:
                    run.append((hit, (nx, ny), reach))
                elif run:
                    runs.append(run); run = []
            if run:
                runs.append(run)
    return [r for r in runs if len(r) >= 2]


def river_bank_polys(runs, kind, wet_m):
    """One four-sided piece between each two samples of a run: its water side `wet_m` under the
    water's face (so it never frays), its inland side the ground's feathered edge, and the two
    sides it shares with its neighbours listed as `seams`, which do not fray. A piece whose
    sides would cross (the inside of a tight bend) runs out along its two normals' mean."""
    out = []
    for run in runs:
        pieces = []
        for (w0, n0, r0), (w1, n1, r1) in zip(run, run[1:]):
            a0 = (w0[0] - n0[0] * wet_m, w0[1] - n0[1] * wet_m)
            a1 = (w1[0] - n1[0] * wet_m, w1[1] - n1[1] * wet_m)
            b0 = (w0[0] + n0[0] * r0, w0[1] + n0[1] * r0)
            b1 = (w1[0] + n1[0] * r1, w1[1] + n1[1] * r1)
            if _cross(a0, b0, a1, b1) or _cross(a0, a1, b1, b0):
                # the inside of a tight bend: the piece's two sides would cross, so both run
                # out along their mean normal instead, overlapping the pieces either side
                mx, my = n0[0] + n1[0], n0[1] + n1[1]
                L = math.hypot(mx, my) or 1
                m = (mx / L, my / L)
                a0 = (w0[0] - m[0] * wet_m, w0[1] - m[1] * wet_m)
                a1 = (w1[0] - m[0] * wet_m, w1[1] - m[1] * wet_m)
                b0 = (w0[0] + m[0] * r0, w0[1] + m[1] * r0)
                b1 = (w1[0] + m[0] * r1, w1[1] + m[1] * r1)
                if _cross(a0, b0, a1, b1) or _cross(a0, a1, b1, b0):
                    pieces.append(None); continue
            pieces.append([a0, a1, b1, b0])
        for i, q in enumerate(pieces):
            if q is None:
                continue
            seams = []
            if i + 1 < len(pieces) and pieces[i + 1] is not None:
                seams.append(1)       # a1 -> b1, shared with the next piece
            if i > 0 and pieces[i - 1] is not None:
                seams.append(3)       # b0 -> a0, shared with the last
            out.append({"kind": kind, "pts": [[round(v, 1) for v in p] for p in q], "seams": seams})
    return out


def dock_heap_polys(runs, mix, seed, every_m, size, on_road):
    """Heaps on the docks (Colbert and Chamberlin p. 175's lumber, coal and cord wood): a ragged
    patch every so often along each run, its kind drawn by a seeded hand from the mix, set back
    from the water's edge onto the dock and kept off the carriageways."""
    h = int(hashlib.sha256(seed.encode()).hexdigest()[:8], 16)

    def rnd():
        nonlocal h
        h = (h * 1103515245 + 12345) & 0x7FFFFFFF
        return (h % 10000) / 10000

    total = sum(w for _, w in mix)
    out = []
    for run in runs:
        walked, nxt = 0.0, every_m[0] * rnd()
        for (w0, n0, r0), (w1, n1, r1) in zip(run, run[1:]):
            seg = math.hypot(w1[0] - w0[0], w1[1] - w0[1])
            walked += seg
            if walked < nxt:
                continue
            nxt = walked + every_m[0] + (every_m[1] - every_m[0]) * rnd()
            reach = min(r0, r1)
            L, W = size[0] * (0.7 + 0.6 * rnd()), size[1] * (0.7 + 0.6 * rnd())
            if reach < W + 8:
                continue
            back = 5 + W / 2 + (reach - W - 8) * 0.5 * rnd()
            cx, cy = w1[0] + n1[0] * back, w1[1] + n1[1] * back
            ax, ay = n1[1], -n1[0]          # along the bank
            pts = []
            for k in range(9):
                t = 2 * math.pi * k / 9
                f = 0.8 + 0.35 * rnd()
                x, y = math.cos(t) * L / 2 * f, math.sin(t) * W / 2 * f
                pts.append([round(cx + ax * x + n1[0] * y, 1), round(cy + ay * x + n1[1] * y, 1)])
            if on_road(pts):
                continue
            r = rnd() * total
            kind = mix[-1][0]
            for k2, wt in mix:
                if r < wt:
                    kind = k2; break
                r -= wt
            out.append({"kind": kind, "pts": pts})
    return out


def band_polys(line, width, kind):
    out = []
    for a, b in zip(line, line[1:]):
        l0, l1 = offset_line(a, b, -width / 2)
        r0, r1 = offset_line(a, b, width / 2)
        out.append({"kind": kind, "pts": [[round(v, 1) for v in p] for p in (l0, r0, r1, l1)]})
    return out


def ic_fill_1904_polys(rail_doc, step_m, kind, n_min=-1e9):
    """1904: the made ground of the new lake front east of the Illinois Central's right of way,
    from its east verge to the crest of the lake's edge, where the two stand apart."""
    made = {round(s[1]): s for s in rail_doc["right_of_way"]["made_ground"]}
    face = {round(s[1]): s for s in rail_doc["lake_edge"]["face"]}
    ns = sorted((n for n in set(made) & set(face) if n >= n_min), reverse=True)
    rows = []
    last = None
    for n in ns:
        if last is not None and last - n < step_m:
            continue
        w, f = made[n][2], face[n][2]
        rows.append((n, w, f)); last = n
    out, run = [], []
    for n, w, f in rows + [(None, 0, 0)]:
        if n is not None and f - w > 8:
            run.append((n, w, f)); continue
        if len(run) >= 2:
            pts = [[round(w, 1), n] for n, w, f in run] + [[round(f, 1), n] for n, w, f in reversed(run)]
            out.append({"kind": kind, "pts": pts})
        run = []
    return out


def in_slip(pts, slips, bank_m=10.0):
    """T-3880: the name of the lumber-district slip whose water or bank (the terrain's 10 m
    transition) a footprint reaches, or None. The footprint's edges are walked every 2 m."""
    ring = [q[:2] for q in pts]
    samples = []
    for a, b in zip(ring, ring[1:] + ring[:1]):
        k = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / 2))
        samples += [(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k) for i in range(k)]
    for sl in slips:
        reach = sl["width_m"] / 2 + bank_m
        for a, b in zip(sl["points"], sl["points"][1:]):
            L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 or 1
            for e, n in samples + ([] if not ring else [(sum(q[0] for q in ring) / len(ring), sum(q[1] for q in ring) / len(ring))]):
                t = max(0, min(1, ((e - a[0]) * (b[0] - a[0]) + (n - a[1]) * (b[1] - a[1])) / L2))
                if math.hypot(e - a[0] - t * (b[0] - a[0]), n - a[1] - t * (b[1] - a[1])) < reach:
                    return sl["name"]
    return None


def ground_lanes(plan, polys, alleys):
    """The plan's streets where they cross a working ground, as worn lanes [e0, n0, e1, n1, w]
    (Kevin 2026-11-29: a yard's ground had covered its streets, a smooth field with no way
    through it). With `alleys`, a lane of that width midway between each pair of the plan's
    neighbouring east-west streets inside the ground, as the city's blocks had their alleys."""
    clip = [p["pts"] for p in polys]
    lanes = []
    ew = []
    for st in plan.doc["streets"]:
        a, b = st["a"], st["b"]
        runs = clip_run(a, b, clip)
        for r in runs:
            lanes.append([*r[0], *r[1], st["width_m"]])
        if runs and abs(b[0] - a[0]) > abs(b[1] - a[1]):
            ew.append((a, b))
    if alleys:
        # each east-west street as n(e); an alley midway between two neighbours 60-260 m apart
        e0 = min(q[0] for c in clip for q in c); e1 = max(q[0] for c in clip for q in c)
        em = (e0 + e1) / 2
        def n_at(a, b, e):
            return a[1] + (b[1] - a[1]) * (e - a[0]) / (b[0] - a[0])
        lines = {}
        for a, b in ew:   # a street the plan draws in pieces is one line
            lines.setdefault(round(n_at(a, b, em) / 4), (a, b))
        order = sorted(lines.values(), key=lambda ab: n_at(*ab, em))
        for (a1, b1), (a2, b2) in zip(order, order[1:]):
            gap = n_at(a2, b2, em) - n_at(a1, b1, em)
            if 60 <= gap <= 260:
                p0 = [e0, (n_at(a1, b1, e0) + n_at(a2, b2, e0)) / 2]
                p1 = [e1, (n_at(a1, b1, e1) + n_at(a2, b2, e1)) / 2]
                for r in clip_run(p0, p1, clip):
                    lanes.append([*r[0], *r[1], alleys])
    lanes = [piece for x in lanes for piece in lane_off_slips(x)]
    return [[round(v, 1) for v in x] for x in lanes if math.hypot(x[2] - x[0], x[3] - x[1]) > 3]


def lane_off_slips(lane, bank_m=10.0):
    """T-3880: a lane [e0, n0, e1, n1, w] cut where it would cross a slip of the lumber district
    or its bank (the terrain's 10 m fall to the water), with room for the lane's trodden verge
    either side, so a way stops at the slip's edge as the blocks' alleys did and no lane is
    laid over the water. Sampled every metre along the lane."""
    e0, n0, e1, n1, w = lane
    L = math.hypot(e1 - e0, n1 - n0)
    k = max(1, int(L))
    def dry(t):
        e, n = e0 + (e1 - e0) * t, n0 + (n1 - n0) * t
        for sl in SLIPS:
            reach = sl["width_m"] / 2 + bank_m + w / 2 + 6
            for a, b in zip(sl["points"], sl["points"][1:]):
                L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 or 1
                u = max(0, min(1, ((e - a[0]) * (b[0] - a[0]) + (n - a[1]) * (b[1] - a[1])) / L2))
                if math.hypot(e - a[0] - u * (b[0] - a[0]), n - a[1] - u * (b[1] - a[1])) < reach:
                    return False
        return True
    out, start = [], None
    for i in range(k + 1):
        t = i / k
        if dry(t):
            start = t if start is None else start
            last = t
        elif start is not None:
            out.append((start, last)); start = None
    if start is not None:
        out.append((start, last))
    return [[e0 + (e1 - e0) * a, n0 + (n1 - n0) * a, e0 + (e1 - e0) * b, n0 + (n1 - n0) * b, w] for a, b in out]


SLIPS = load(ROOT / "data/context/1871/plan.json").get("slips", [])


def build_grounds(R, year, plan, rail04, box, src_ids, problems):
    rows, tracks = [], []
    explicit = []
    for g in R.get("grounds", []):
        if year in g["years"] and ("polys" in g or "outline" in g):
            explicit += [p["pts"] for p in g.get("polys", [])] + ([g["outline"]] if "outline" in g else [])
    queue = list(R.get("grounds", []))
    extra = []        # grounds a derivation makes beside its own (the docks' heaps)
    while queue or extra:
        if extra:
            queue.insert(0, extra.pop(0))
        g = queue.pop(0)
        if year not in g["years"]:
            continue
        for s in g["sources"]:
            if s["id"] not in src_ids:
                problems.append(f"ground {g['id']}: source {s['id']} not in data/sources")
        polys = [dict(p) for p in g.get("polys", [])]
        if "outline" in g:
            polys.append({"kind": g["kind"], "pts": g["outline"]})
        dv = g.get("derive")
        if dv and dv["from"] == "quays":
            polys += [p for p in quay_band_polys(plan.doc, dv["inland_m"], dv["mix"], g["id"])
                      if not any(in_poly(sum(q[0] for q in p["pts"]) / 4, sum(q[1] for q in p["pts"]) / 4, x) for x in explicit)]
        elif dv and dv["from"] == "river_banks":
            runs = river_bank_runs(load(ROOT / "data/context/1871/plan.json")["rivers"], dv["rivers"],
                                   dv["inland_m"], dv["step_m"], explicit, box)
            polys += river_bank_polys(runs, g["kind"], dv["wet_m"])
            if dv.get("heaps"):
                hp = dv["heaps"]
                heaps = dock_heap_polys(runs, hp["mix"], g["id"] + ":heaps", hp["every_m"], hp["size_m"], plan.on_carriageway)
                extra.append({**{k: g[k] for k in ("years", "sources", "grade", "position_grade", "surface_grade")},
                              "id": hp["id"], "name": hp["name"], "where": hp["where"], "says": hp["says"],
                              "surface": hp["surface"], "placed_by": hp["placed_by"], "note": hp.get("note", ""),
                              "feather_m": hp["feather_m"], "lift_m": hp["lift_m"], "kind": mix_first(hp["mix"]),
                              "polys": heaps})
        elif dv and dv["from"] == "railways":
            lines = {r["id"]: r["points"] for r in load(ROOT / "data/context/1871/plan.json")["railways"]}
            for rid in dv["ids"]:
                line = lines.get(rid)
                if not line:
                    problems.append(f"ground {g['id']}: no railway {rid} on the 1871 plan"); continue
                for p in band_polys(line, dv["width_m"], g["kind"]):
                    c = (sum(q[0] for q in p["pts"]) / 4, sum(q[1] for q in p["pts"]) / 4)
                    if not any(in_poly(c[0], c[1], x) for x in explicit):
                        polys.append(p)
                for a, b in zip(line, line[1:]):
                    for off in dv.get("tracks", []):
                        tracks.append(offset_line(a, b, off))
        elif dv and dv["from"] == "ic_fill_1904":
            polys += ic_fill_1904_polys(rail04, dv["step_m"], g["kind"], dv.get("n_min", -1e9))
        elif dv:
            problems.append(f"ground {g['id']}: unknown derivation {dv['from']}")
        for t in g.get("tracks", []):
            clip = [x for x in ([p["pts"] for p in polys] if t.get("clip", True) else [])]
            for off in t["offsets"]:
                a, b = offset_line(t["a"], t["b"], off)
                tracks += clip_run(a, b, clip) if clip else [[a, b]]
        if not polys:
            problems.append(f"ground {g['id']} ({year}): no ground drawn"); continue
        lanes = ground_lanes(plan, polys, g.get("alleys_m")) if (year == "1871" and g.get("lanes")) else []
        for p in polys:
            if len(p["pts"]) < 3:
                problems.append(f"ground {g['id']}: a polygon of fewer than three points")
            if p["kind"] not in R["ground_kinds"]:
                problems.append(f"ground {g['id']}: unknown ground kind {p['kind']}")
            if box and not all(box[0] - 150 <= q[0] <= box[1] + 150 and box[2] - 150 <= q[1] <= box[3] + 150 for q in p["pts"]):
                problems.append(f"ground {g['id']} ({year}): outside the context's extent")
        rows.append({"id": g["id"], "name": g["name"], "where": g["where"], "says": g["says"],
                     "surface": g["surface"], "grade": g["grade"],
                     "position_grade": g.get("position_grade", g["grade"]),
                     "surface_grade": g.get("surface_grade", "reconstructed"),
                     "placed_by": g["placed_by"], "sources": g["sources"], "note": g.get("note", ""),
                     **({"feather_m": g["feather_m"]} if g.get("feather_m") else {}),
                     # T-3894: a ground drawn over another lies a little higher; a riverbank's
                     # ground darkens down its slope to the water
                     **({"lift_m": g["lift_m"]} if g.get("lift_m") else {}),
                     **({"wet_bank": True} if g.get("wet_bank") else {}),
                     # T-3879: a yard the sources fill with the railway's own tracks and houses
                     # clears the context city's generic stand-ins off its ground (landmarks.js)
                     **({"clears": True} if g.get("clears") else {}),
                     **({"lanes": lanes} if lanes else {}),
                     "polys": [{"kind": p["kind"], "pts": [[round(v, 1) for v in q] for q in p["pts"]],
                                **({"seams": p["seams"]} if p.get("seams") else {})} for p in polys]})
    tracks = [[round(a[0], 1), round(a[1], 1), round(b[0], 1), round(b[1], 1)] for a, b in tracks
              if math.hypot(b[0] - a[0], b[1] - a[1]) > 3]
    return rows, tracks


KIND_WORDS = {"church": "A church", "elevator": "A grain elevator", "works": "A works", "gasworks": "A gas works",
              "yard": "A lumber yard", "tower_building": "A tower", "shed": "A railway's depot or freight house",
              "pier": "A harbour pier"}
GRADE_WORDS = {"documented": "named at this corner in words", "inferred": "named on this block or stretch",
               "reconstructed": "of a sort the sources name here, its spot this project's choice"}


def build(check=False):
    R = load(RESEARCH)
    plan = Plan(load(ROOT / "data/context/1871.json"))
    g04 = Grid1904(load(ROOT / "data/context/1904.json"))
    rail04 = load(ROOT / "data/railway/1904_context.json")
    src_ids = {p.stem for p in (ROOT / "data/sources").glob("*.json")}
    slips = load(ROOT / "data/context/1871/plan.json").get("slips", [])
    problems = []
    outs = {}
    for year in ("1871", "1904"):
        rows = []
        for L0 in R["landmarks"]:
            if year not in L0["years"]:
                continue
            L = dict(L0)
            L["form"] = {**L0.get("form", {}), **L0.get("form_by_year", {}).get(year, {})}
            for s in L["sources"]:
                if s["id"] not in src_ids:
                    problems.append(f"{L['id']}: source {s['id']} not in data/sources")
            p = place_1871(L, plan, problems)
            if p is None:
                continue
            if year == "1871":
                if "river" not in L["at"] and "local" not in L["at"]:
                    settle(p, plan.on_carriageway)
                hit = None if "river" in L["at"] else plan.on_carriageway(p["pts"])
                if hit:
                    problems.append(f"{L['id']} (1871): stands on a carriageway at {p['e']:.0f},{p['n']:.0f} ({hit})")
                wet = in_slip(p["pts"], slips)
                if wet and L["kind"] != "pier":
                    problems.append(f"{L['id']} (1871): stands in {wet} or on its bank at {p['e']:.0f},{p['n']:.0f}")
            else:
                # the 1904 context draws its own street lines (measured south of Twelfth Street,
                # filled at an even pitch north of it): a landmark that falls on one of them
                # moves to the nearest clear ground, never more than MAX_1904_SHIFT_M
                moved = nearest_clear(p, g04.on_carriageway, MAX_1904_SHIFT_M)
                if moved > 0:
                    p["placed_by"] += f"; moved {moved:.0f} m off the 1904 context's street lines"
                e0, e1, n0, n1 = g04.box
                if not (e0 <= p["e"] <= e1 and n0 <= p["n"] <= n1):
                    problems.append(f"{L['id']} (1904): outside the 1904 context's extent at {p['e']:.0f},{p['n']:.0f}")
                    continue
                hit = g04.on_carriageway(p["pts"])
                if hit:
                    problems.append(f"{L['id']} (1904): stands on {hit} at {p['e']:.0f},{p['n']:.0f}")
            for other in rows:
                if L["kind"] == "pier" and other["kind"] == "pier":
                    continue      # a breakwater runs on from the pier it is built out from
                if overlaps(other["pts"], p["pts"]):
                    problems.append(f"{L['id']} ({year}) overlaps {other['id']}")
            name = L.get("names", {}).get(year, L["name"])
            says = (f"{KIND_WORDS[L['kind']]} {GRADE_WORDS[L['position_grade']]}: {L['where']}. "
                    + (L.get("form_note", "") + " " if L.get("form_note") else "")
                    + "Drawn as a few plain masses at the period's common heights, not a model of it.")
            p.pop("_anchor", None)
            row = {"id": L["id"], "name": name, "kind": L["kind"], **p,
                   "grade": L["grade"], "position_grade": L["position_grade"], "form_grade": L["form_grade"],
                   "where": L["where"], "says": says, "sources": L["sources"], "note": L.get("note", "")}
            if L.get("burned_1871") and year == "1871":
                row["burned_1871"] = True
            rows.append(row)
        grounds, tracks = build_grounds(R, year, plan, rail04, None if year == "1871" else g04.box, src_ids, problems)
        doc = {
            "_doc": f"GENERATED by tools/build_landmarks.py from data/landmarks/research.json -- do not hand-edit. "
                    f"The tall landmarks of the {year} context city: each a few primitive parts in its own frame "
                    f"(x across, z along `bearing`, front at -z, y up from its ground; [shape, dx, dz, y0, w, h, d, material]). "
                    f"And its working ground (T-3871): `grounds`, each a sourced record with polygons of a kind "
                    f"(`ground_kinds`), and `tracks`, straight runs [e0, n0, e1, n1]. "
                    f"Drawn by renderers/web/js/landmarks.js.",
            "ticket": R["ticket"], "liberty": R["liberty"], "scene": year,
            "ground_ticket": R["ground_ticket"], "ground_liberty": R["ground_liberty"],
            "fade": year == "1904",
            "materials": R["materials"],
            "ground_kinds": R["ground_kinds"],
            "count": len(rows),
            "parts": sum(len(r["parts"]) for r in rows),
            "landmarks": rows,
            "grounds": grounds,
            "tracks": tracks,
        }
        outs[year] = doc
    return outs, problems


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    outs, problems = build()
    for p in problems:
        print("PROBLEM", p)
    drift = []
    for year, doc in outs.items():
        data = canonical(doc)
        if a.check:
            if not OUT[year].exists() or OUT[year].read_bytes() != data:
                drift.append(str(OUT[year].relative_to(ROOT)))
        else:
            OUT[year].write_bytes(data)
            print(f"{OUT[year].relative_to(ROOT)}: {doc['count']} landmarks")
    if drift:
        print("DRIFT (re-run tools/build_landmarks.py):", ", ".join(drift))
    if problems or drift:
        sys.exit(1)
    if a.check:
        print("landmarks: PASS")


if __name__ == "__main__":
    main()
