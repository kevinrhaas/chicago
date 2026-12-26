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
import re
import statistics as st
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STONE_DIR = ROOT / "assets" / "textures" / "prairie_1904_stone"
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
# T-4117 (Kevin 2026-12-09, State Street by Harmon Court: "the building is in the sidewalk"): a
# landmark set at its directory address ("local") stood where the number fell, and only the
# carriageway was ever cleared, so 220 stood on a plank walk. Each now steps to the nearest
# ground off the walk too, at most WALK_SHIFT_M; one that cannot (a works whose ground a drawn
# street crosses) is printed as a NOTE and left where its source puts it.
WALK_SHIFT_M = 24.0
WALK_GRACE_M = 0.15  # a footprint may touch the walk's outer edge, not stand on it
WALK_KEEP_KINDS = ("pier", "yard", "pens", "gasworks")
MAX_1904_SHIFT_M = 60.0


def load(path):
    return json.loads(Path(path).read_text())


def canonical(v):
    """One landmark to a line, so a diff reads by landmark and the file stays small."""
    head = {k: x for k, x in v.items() if k not in ("landmarks", "grounds", "tracks", "smoke_stacks")}
    one = lambda r: json.dumps(r, ensure_ascii=False, separators=(",", ":"))
    body = json.dumps(head, indent=1, ensure_ascii=False)[:-2]
    out = body + ',\n "landmarks": [\n  ' + ",\n  ".join(one(r) for r in v.get("landmarks", [])) + "\n ]"
    if "grounds" in v:
        out += ',\n "grounds": [\n  ' + ",\n  ".join(one(r) for r in v["grounds"]) + "\n ]"
        out += ',\n "tracks": ' + one(v["tracks"])
    if v.get("smoke_stacks"):
        out += ',\n "smoke_stacks": [\n  ' + ",\n  ".join(one(r) for r in v["smoke_stacks"]) + "\n ]"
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
        if not self.segs:
            return None
        samples = edge_points(pts)
        eastings, northings = zip(*samples)
        west, east, south, north = min(eastings), max(eastings), min(northings), max(northings)
        for a, b, ns, hw, cw in self.segs:
            if (axis_clear(west, east, a[0], b[0], cw)
                    or axis_clear(south, north, a[1], b[1], cw)):
                continue
            for p in samples:
                if seg_dist(p, a, b) < cw:
                    return a, b
        return None

    def on_walk(self, pts):
        """The street a footprint reaches onto, walk included (its edges walked every 2 m)."""
        if not self.segs:
            return None
        samples = edge_points(pts)
        eastings, northings = zip(*samples)
        west, east, south, north = min(eastings), max(eastings), min(northings), max(northings)
        for a, b, ns, hw, cw in self.segs:
            if (axis_clear(west, east, a[0], b[0], hw)
                    or axis_clear(south, north, a[1], b[1], hw)):
                continue
            for p in samples:
                if seg_dist(p, a, b) < hw - WALK_GRACE_M:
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


def axis_clear(lo, hi, a, b, width):
    """Can every sampled coordinate be ruled out on this axis alone?

    Match seg_dist's rounded (p - a) - t * (b - a). With t in [0, 1], the
    product lies between 0 and the rounded delta. Comparing to b + width
    instead can lose a first hit through cancellation at a long segment's end.
    """
    delta = b - a
    return (lo - a) - max(0, delta) > width or (hi - a) - min(0, delta) < -width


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

def finish(parts, frame=None):
    """Centre the parts on their footprint; give the footprint and the top. A `frame` (w, d) keeps
    the parts where they are and makes that outline, centred on the origin, the footprint."""
    x0 = min(p[1] - p[4] / 2 for p in parts); x1 = max(p[1] + p[4] / 2 for p in parts)
    z0 = min(p[2] - p[6] / 2 for p in parts); z1 = max(p[2] + p[6] / 2 for p in parts)
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    if frame:
        cx, cz = 0.0, 0.0
        x0, x1, z0, z1 = -frame[0] / 2, frame[0] / 2, -frame[1] / 2, frame[1] / 2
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
            # T-3947: a pile as the river views show them, built up off the ground on its bunks and
            # capped with a pitch of weathered boards to shed rain. T-4136: the pile itself is
            # `lumber_pile`, which the renderer draws in lifts of boards with the stickers (the
            # cross-sticks) between them, the boards' edges along it and their sawn ends at its ends
            # (heap-surfaces-1871.js); the boards run along d
            parts.append(["box", x, z, 0.35, pw, round(ph - 0.35, 2), pd, "lumber_pile"])
            parts.append(["box", x, z, 0, round(pw * 0.9, 2), 0.35, round(pd * 0.9, 2), "timber_pen_dark"])
            if (h >> 5) % 3 == 0:   # T-4136: a pile in three covered; the rest open, the top course showing
                parts.append(["gable", x, z, ph, round(pw + 0.3, 2), round(min(0.9, pw * 0.12), 2), round(pd + 0.4, 2), "roof_weathered"])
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
    if f.get("freight"):
        return freight_house_parts(f)
    w, d, eave, rise = f.get("w", 20), f.get("d", 120), f.get("eave", 6.5), f.get("rise", 3.5)
    mat, roof = f.get("mat", "brick"), f.get("roof_mat", "roof_dark")
    if f.get("open"):
        return finish(open_shed_parts(f, w, d, eave, rise, mat, roof))
    parts = [["box", 0, 0, 0, w, eave, d, mat], ["gable", 0, 0, eave, w, rise, d, roof]]
    windows(parts, w, d, min(3.6, eave * 0.6), 0.2 if f.get("doors", True) else eave * 0.4,
            max(4, round(d / 12)))
    if f.get("lantern"):
        parts.append(["box", 0, 0, eave + rise * 0.55, w * 0.18, rise * 0.55, d * 0.9, roof])
    hd = f.get("head")
    if hd:
        # the head house across the shed's front (-z), or across its far end if it says "far"
        sg = 1 if hd.get("end") == "far" else -1
        zc = sg * (d / 2 + hd["d"] / 2 - 0.5)
        parts.append(["box", 0, zc, 0, hd["w"], hd["h"], hd["d"], hd.get("mat", mat)])
        parts.append(["gable", 0, zc, hd["h"], hd["w"], hd.get("rise", 4), hd["d"], roof])
    ar = f.get("arches")
    if ar:
        # T-3888: a masonry front across the shed's near end (-z), its gable included, pierced by
        # `n` round-headed arches the tracks run in through: each a dark opening with its head
        # stepped in three courses, which is what a round arch reads as from the yard
        n, aw, ah = ar["n"], ar["w"], ar["h"]
        amat, t = ar.get("mat", "stone_pale"), 1.2
        zf = -d / 2 - t / 2
        parts.append(["box", 0, zf, 0, w + 1.0, eave + 1.0, t, amat])
        parts.append(["gable", 0, zf, eave + 1.0, w + 1.0, rise, t, amat])
        pitch = w / n
        for k in range(n):
            x = -w / 2 + pitch * (k + 0.5)
            parts.append(["box", x, zf - t / 2 - 0.04, 0, aw, ah, 0.12, "glass_dark"])
            y = ah
            for fw, fh in ((0.86, 0.17), (0.62, 0.12), (0.34, 0.08)):
                parts.append(["box", x, zf - t / 2 - 0.04, y, round(aw * fw, 2), round(aw * fh, 2), 0.12, "glass_dark"])
                y += aw * fh
    return finish(parts)


SHED_WALL_T = 0.3      # T-4184: an open train shed's long walls, boarded on studs
SHED_TIE_PITCH = 5.0   # and the tie beams across under its roof, about one to a truss


def open_shed_parts(f, w, d, eave, rise, mat, roof):
    """T-4184 (Kevin 2026-12-13, "fix union depots shed"): a passenger train shed open at both
    ends where its tracks run in, as the Great Central's and the Wells Street sheds are drawn: two
    long board walls with their windows inside and out, the roof drawn from below too
    (`gable_in`: its two slopes, faced both ways), each gable end boarded down to the eaves over
    the open mouth, and tie beams across under the roof. The walker meets the walls alone
    (`walk_parts`); the tracks, their platform and the coach standing at it are walked to from
    either end. Which ends were open and the truss pitch are this project's
    (L-1871-union-shed-open-4184)."""
    t = SHED_WALL_T
    parts = [["box", sx * (w / 2 - t / 2), 0, 0, t, eave, d, mat] for sx in (-1, 1)]
    parts.append(["gable_in", 0, 0, eave, w, rise, d, roof])
    for sz in (-1, 1):
        parts.append(["gable", 0, sz * (d / 2 - 0.1), eave, w - 0.02, rise - 0.02, 0.2, mat])
    n = max(4, round(d / 12))
    windows(parts, w, d, min(3.6, eave * 0.6), eave * 0.4, n)
    pitch = d / (n + 1)
    for k in range(n):
        z = -d / 2 + pitch * (k + 1)
        for sx in (-1, 1):
            parts.append(["box", sx * (w / 2 - t - 0.06), z, eave * 0.4, 0.14, min(3.6, eave * 0.6), min(1.6, pitch * 0.45), "glass_dark"])
    ties = max(2, round(d / SHED_TIE_PITCH))
    for k in range(ties):
        z = -d / 2 + d * (k + 0.5) / ties
        parts.append(["box", 0, z, eave - 0.3, w - 2 * t, 0.3, 0.25, "timber_grey"])
    if f.get("lantern"):
        parts.append(["box", 0, 0, eave + rise * 0.55, w * 0.18, rise * 0.55, d * 0.9, roof])
    return parts


def _opening(parts, x_face, side, z, y0, ow, oh, arched, t=0.14):
    """A dark door or window opening a little proud of a long wall (x = side * x_face), its head
    stepped in three courses where it is a round arch, which is how one reads from the yard."""
    x = side * (x_face + 0.05)
    parts.append(["box", x, z, y0, t, oh, ow, "glass_dark"])
    if arched:
        y = y0 + oh
        for fw, fh in ((0.84, 0.16), (0.58, 0.11), (0.3, 0.07)):
            parts.append(["box", x, z, y, t, round(ow * fh, 2), round(ow * fw, 2), "glass_dark"])
            y += ow * fh


def freight_house_parts(f):
    """T-3947: a railway freight house of the 1860s, as the period's prints and the post-fire
    photographs of the burnt ones show the type: one long house under a low gable with a
    ventilating monitor along its ridge; on its track side a row of great sliding-door openings,
    arched where the walls are brick, over a low platform at car-floor height; on its team side
    a row of wagon doors over a raised loading platform under a pent roof on posts; pilasters
    between the bays of a brick wall; a wide door and a name board in each gable end. The bay
    pitch, the doors' sizes and the platforms are this project's (L-skyline-landmarks-3859)."""
    w, d, eave, rise = f.get("w", 20), f.get("d", 120), f.get("eave", 6.5), f.get("rise", 3.5)
    mat, roof = f.get("mat", "brick"), f.get("roof_mat", "roof_dark")
    fr = f["freight"] if isinstance(f["freight"], dict) else {}
    track = fr.get("track_side", -1)          # +x or -x: which long wall the cars stand at
    team = -track
    brick = mat.startswith("brick") or mat.startswith("stone")
    pitch = fr.get("pitch", 6.4)
    bays = max(4, int(d // pitch))
    pitch = d / bays
    parts = [["box", 0, 0, 0, w, eave, d, mat], ["gable", 0, 0, eave, w, rise, d, roof]]
    # the monitor: a raised clerestory along the ridge with its own low gable and a run of lights
    if fr.get("monitor", True):
        mw, mh = round(w * 0.24, 2), round(min(2.0, rise * 0.55), 2)
        md = round(d - 2 * pitch, 2)
        y0 = eave + rise * 0.62
        parts.append(["box", 0, 0, y0, mw, mh, md, mat if not brick else "timber_grey"])
        parts.append(["gable", 0, 0, y0 + mh, mw + 0.6, 0.9, md + 0.4, roof])
        n = max(3, int(md // 2.4))
        for k in range(n):
            z = -md / 2 + (k + 0.5) * md / n
            for sx in (-1, 1):
                parts.append(["box", sx * (mw / 2 + 0.04), z, y0 + mh * 0.25, 0.1, mh * 0.5, md / n * 0.62, "glass_dark"])
    # bays: pilasters on a brick wall, the openings between
    for k in range(bays):
        z = -d / 2 + (k + 0.5) * pitch
        _opening(parts, w / 2, track, z, 1.1, min(3.6, pitch * 0.58), min(4.4, eave * 0.62), brick)
        _opening(parts, w / 2, team, z, 1.25, min(3.0, pitch * 0.5), min(3.3, eave * 0.48), brick)
    # T-4139: each long wall's iron door track. landmarks.js hangs a sliding plank door on it over
    # every opening on its face, shut over two bays in three and run back along the wall beside the
    # third (one part a wall, not one a door: the site budget)
    for side, y0, oh in ((track, 1.1, min(4.4, eave * 0.62)), (team, 1.25, min(3.3, eave * 0.48))):
        parts.append(["box", side * (w / 2 + 0.2), 0, y0 + oh + 0.12, 0.1, 0.12, d - 0.4, "iron_slide_track"])
    if brick:
        for k in range(bays + 1):
            z = -d / 2 + k * pitch
            for sx in (-1, 1):
                parts.append(["box", sx * (w / 2 + 0.12), z, 0, 0.3, eave, 0.7, mat])
        # a corbelled cornice course along both eaves
        for sx in (-1, 1):
            parts.append(["box", sx * (w / 2 + 0.16), 0, eave - 0.55, 0.36, 0.4, d + 0.6, mat])
    # the track-side platform at car-floor height
    if fr.get("platform", True):
        pw = fr.get("track_platform_w", 2.4)
        parts.append(["box", track * (w / 2 + pw / 2), 0, 0, pw, 1.1, d, "timber_pier"])
    # the team-side platform and its pent roof on posts
    tw = fr.get("team_platform_w", 3.6)
    parts.append(["box", team * (w / 2 + tw / 2), 0, 0, tw, 1.2, d, "timber_pier"])
    if fr.get("canopy", True):
        cy = min(eave - 1.2, 5.0)
        parts.append(["box", team * (w / 2 + tw / 2 + 0.2), 0, cy, tw + 0.4, 0.22, d, roof])
        for k in range(bays + 1):
            z = -d / 2 + k * pitch
            parts.append(["box", team * (w / 2 + tw - 0.2), z, 1.2, 0.22, cy - 1.2, 0.22, "timber_grey"])
    # each gable end: a wide door and a pale name board under the gable. T-4139 (the owner: "a plain
    # brick box, flat black door"): the door is a framed opening with its two plank leaves run back
    # on their track, a loading platform before it at car-floor height with its steps, and the
    # windows each side have their sills, heads and sash bars
    dw, dh = round(min(4.2, w * 0.25), 2), round(min(4.6, eave * 0.66), 2)
    for sz in (-1, 1):
        z = sz * (d / 2 + 0.05)
        parts.append(["box", 0, z, 1.1, dw, dh - 0.2, 0.14, "glass_dark"])
        for sx in (-1, 1):
            parts.append(["box", sx * (dw / 2 + 0.12), z + sz * 0.06, 1.0, 0.24, dh, 0.2, "timber_grey"])   # the jambs
            # a leaf, run back; landmarks.js draws a `timber_slide` leaf's rails on its outer face
            parts.append(["box", sx * (dw * 0.75 + 0.1), z + sz * 0.16, 1.15, dw / 2, dh - 0.35, 0.09, "timber_slide"])
        parts.append(["box", 0, z + sz * 0.06, 1.0 + dh, dw + 0.6, 0.3, 0.22, "timber_grey"])              # the head
        parts.append(["box", 0, z + sz * 0.2, 1.0 + dh + 0.32, dw * 2.2, 0.1, 0.12, "iron_dark"])          # the door track
        if fr.get("end_platform", True):
            parts.append(["box", 0, z + sz * (1.3 + 0.07), 0, dw + 2.4, 1.1, 2.6, "timber_pier"])          # the end platform
            for k in range(3):
                parts.append(["box", dw / 2 + 0.6, z + sz * (2.85 + 0.35 * k), 0, 1.2, 0.8 - 0.3 * k, 0.35, "timber_pier"])
        parts.append(["box", 0, z, eave - 0.2, round(w * 0.5, 2), 0.9, 0.16, "frame_white"])
        if brick:
            for k in (-1, 1):
                x = k * w * 0.32
                parts.append(["box", x, z, 2.0, 1.0, 2.2, 0.14, "glass_dark"])
                parts.append(["box", x, z + sz * 0.08, 1.88, 1.25, 0.14, 0.24, "stone_pale"])           # the sill
                parts.append(["box", x, z + sz * 0.06, 4.2, 1.3, 0.3, 0.2, "brick_dark"])               # the head
                parts.append(["box", x, z + sz * 0.1, 2.0, 0.07, 2.2, 0.05, "timber_grey"])            # the sash bars
                parts.append(["box", x, z + sz * 0.1, 3.05, 1.0, 0.07, 0.05, "timber_grey"])
    _platform_goods(parts, w, d, track, team, fr)
    return finish(parts)


def _platform_goods(parts, w, d, track, team, fr):
    """T-4139: the freight on a house's platforms, set out for the cars or the wagons: crates and
    cases, barrels on end, sacks and bales, in lots along the platform with room to work between.
    The goods and their places are this project's (L-1871-rail-yards-4139). Each platform gets one
    `stock_goods` band (the strip its goods may stand in: clear of a car's side, room to pass);
    landmarks.js sets out the lots along it from the band's seed (one part a platform: the site budget)."""
    if fr.get("goods") is False:
        return
    for side, y0, pw in ((track, 1.1, fr.get("track_platform_w", 2.4)), (team, 1.2, fr.get("team_platform_w", 3.6))):
        if side == track and not fr.get("platform", True):
            continue
        lim = pw * 0.42 if side == track else pw - 1.3
        span = max(0.05, lim - 0.5)
        xc = side * (w / 2 + 0.3 + 0.5 + span / 2)
        parts.append(["box", round(xc, 2), 0, y0, round(span + 0.9, 2), 1.2, round(d - 8, 2), "stock_goods"])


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


def massing_parts(f):
    """T-3888: a building drawn as the parts its sources and pictures give, in its own frame:
    `parts` as authored ([shape, dx, dz, y0, w, h, d, material]), a parapet's battlements along
    a block's top (`crenels`: [dx, dz, w, d, top, mat]), and a ball ground's board `fence`
    ({w, d, h, t, gate}) round its field, open at its gate."""
    parts = [list(p) for p in f.get("parts", [])]
    for (dx, dz, w, d, top, mat) in f.get("crenels", []):
        for sx, sz, L, along_x in ((0, -d / 2, w, True), (0, d / 2, w, True), (-w / 2, 0, d, False), (w / 2, 0, d, False)):
            n = max(2, int(L // 2.4))
            for k in range(n):
                if k % 2:
                    continue
                o = -L / 2 + (k + 0.5) * L / n
                cx, cz = (dx + o, dz + sz) if along_x else (dx + sx, dz + o)
                parts.append(["box", cx, cz, top, 0.9 if along_x else 0.5, 0.9, 0.5 if along_x else 0.9, mat])
    # T-3915: a post-and-board fence along a polyline in the landmark's frame (Lake Park's fence on
    # Michigan Avenue): a post every `post_m` (each stretch divided evenly), and between each pair of
    # posts its boards, each [height of its centre, its width]
    for rf in f.get("rail_fences", []):
        line, step = rf["line"], rf.get("post_m", 2.44)
        pw, ph = rf.get("post", [0.16, 1.15])
        bt, mat = rf.get("board_t", 0.05), rf.get("mat", "frame_white")
        posts = []
        for a, b in zip(line, line[1:]):
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            k = max(1, round(L / step))
            posts += [(a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k) for i in range(0 if not posts else 1, k + 1)]
        for i, (x, z) in enumerate(posts):
            parts.append(["box", x, z, 0, pw, ph, pw, mat])
            if i:
                x0, z0 = posts[i - 1]
                along_x = abs(x - x0) > abs(z - z0)
                span = math.hypot(x - x0, z - z0) - 0.02
                for (y, w) in rf.get("boards", [[0.42, 0.2], [0.86, 0.2]]):
                    parts.append(["box", (x + x0) / 2, (z + z0) / 2, y - w / 2,
                                  span if along_x else bt, w, bt if along_x else span, mat])
    fc = f.get("fence")
    if fc:
        w, d, h, t = fc["w"], fc["d"], fc.get("h", 3.6), fc.get("t", 0.3)
        gate = fc.get("gate", 0)
        mat = fc.get("mat", "timber_grey")
        parts.append(["box", 0, d / 2, 0, w, h, t, mat])
        for sx in (-1, 1):
            parts.append(["box", sx * w / 2, 0, 0, t, h, d, mat])
        if gate:
            for sx in (-1, 1):
                parts.append(["box", sx * (w + gate) / 4, -d / 2, 0, (w - gate) / 2, h, t, mat])
        else:
            parts.append(["box", 0, -d / 2, 0, w, h, t, mat])
    return finish(parts)


def pens_layout(f):
    """T-3874: a stock-yard's pens in its own frame (x across, z along): blocks of pens between
    alleys, cut in two by the yard's main avenue. Returns the blocks [x0, z0, x1, z1, covered,
    kept_clear] and the clear ground between them as rectangles [x0, z0, x1, z1]."""
    w, d = f["w"], f["d"]
    bw, bd = f["block"]
    a = f.get("alley", 8.0)
    av = f.get("avenue")
    bands = [(-d / 2, d / 2)]
    if av:
        bands = [(-d / 2, av["z"] - av["w"] / 2), (av["z"] + av["w"] / 2, d / 2)]
    ncols = max(1, round((w - a) / (bw + a)))
    cw = (w - a) / ncols - a
    blocks, clear = [], []
    if av:
        clear.append([-w / 2, bands[0][1], w / 2, bands[1][0]])
    covered = [tuple(r) for r in f.get("covered", [])]       # [c0, r0, c1, r1] block-index rects, rows counted from the south
    keep = f.get("buildings", [])
    row0 = 0
    for z0, z1 in bands:
        nrows = max(1, round((z1 - z0 - a) / (bd + a)))
        rh = (z1 - z0 - a) / nrows - a
        for r in range(nrows + 1):            # the alleys across the band
            zz = z0 + r * (rh + a)
            clear.append([-w / 2, zz, w / 2, zz + a])
        for r in range(nrows):
            bz0 = z0 + a + r * (rh + a)
            for c in range(ncols + 1):        # the alleys along the band, between its blocks
                xx = -w / 2 + c * (cw + a)
                clear.append([xx, bz0, xx + a, bz0 + rh])
            for c in range(ncols):
                bx0 = -w / 2 + a + c * (cw + a)
                rect_ = [bx0, bz0, bx0 + cw, bz0 + rh]
                cov = any(c0 <= c <= c1 and r0 <= row0 + r <= r1 for c0, r0, c1, r1 in covered)
                held = any(abs((rect_[0] + rect_[2]) / 2 - b[0]) < (cw + b[2]) / 2 + 2
                           and abs((rect_[1] + rect_[3]) / 2 - b[1]) < (rh + b[3]) / 2 + 2 for b in keep)
                blocks.append(rect_ + [cov, held])
        row0 += nrows
    return blocks, clear


def _rng(seed):
    """A seeded hand: the same draws for the same record, so the file rebuilds to its bytes."""
    h = [int(hashlib.sha256(str(seed).encode()).hexdigest()[:8], 16)]
    def draw():
        h[0] = (h[0] * 1103515245 + 12345) & 0x7FFFFFFF
        return h[0] / 0x7FFFFFFF
    return draw


STOCK_COATS = [("stock_red", 0.34), ("stock_brown", 0.24), ("stock_black", 0.18), ("stock_roan", 0.14), ("stock_white", 0.10)]


def _pick(rnd, mix):
    r = rnd() * sum(w for _, w in mix)
    for k, w in mix:
        if r < w:
            return k
        r -= w
    return mix[-1][0]


def pens_parts(f, seed="pens"):
    """A stock-yard's pens. In each open block the fences of its pens: plank fences on the pen
    lines, in runs of a few pens at a time with a gate standing open between them, each run its
    own height and weathering; the stock standing in about half the pens, a few head to a pen.
    Each covered block is its two long low sheds, broken where their doors and passages are,
    their roofs of two weatherings. The yard's own buildings stand in the blocks kept clear."""
    rnd = _rng(seed)
    blocks, _ = pens_layout(f)
    pw, pd = f.get("pen", [12.0, 12.0])
    fh, ft = f.get("fence_h", 1.6), f.get("fence_t", 0.3)
    share = f.get("stock_share", 0.55)
    parts = []
    def fence_line(a0, a1, at, along_x):
        """One pen line from a0 to a1 (across x, or along z), in runs with open gates between."""
        n = max(1, round((a1 - a0) / (pw if along_x else pd)))
        step = (a1 - a0) / n
        run0 = a0
        for k in range(n):
            last = k == n - 1
            gate = not last and rnd() < 0.18
            if gate or last:
                end_ = a0 + (k + 1) * step - (3.2 if gate else 0)
                if end_ - run0 > 1.0:
                    h = fh * (0.85 + 0.3 * rnd())
                    mat = "timber_pen_dark" if rnd() < 0.35 else "timber_pen"
                    c, L = (run0 + end_) / 2, end_ - run0
                    parts.append(["box", c, at, 0, L, h, ft, mat] if along_x else ["box", at, c, 0, ft, h, L, mat])
                run0 = a0 + (k + 1) * step
    for x0, z0, x1, z1, cov, held in blocks:
        bw, bd = x1 - x0, z1 - z0
        cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
        if held:
            continue
        if cov:
            # two sheds back to back down the block, ridges along it, broken at their passages
            for sx in (-1, 1):
                pieces = 2 + int(rnd() * 2)
                gap = 2.5 + 2 * rnd()
                L = (bd - gap * (pieces - 1)) / pieces
                for k in range(pieces):
                    z = z0 + k * (L + gap) + L / 2
                    eave = f.get("shed_eave", 3.2) * (0.85 + 0.3 * rnd())
                    w = bw / 2 - 0.6 - rnd() * 1.5
                    roof = "roof_weathered" if rnd() < 0.45 else "roof_dark"
                    parts.append(["box", cx + sx * bw / 4, z, 0, w, eave, L, "timber_grey"])
                    parts.append(["gable", cx + sx * bw / 4, z, eave, w, f.get("shed_rise", 1.8), L, roof])
            continue
        nx, nz = max(1, round(bw / pw)), max(1, round(bd / pd))
        for k in range(nz + 1):
            fence_line(x0, x1, z0 + k * bd / nz, True)
        for k in range(nx + 1):
            fence_line(z0, z1, x0 + k * bw / nx, False)
        # the stock: a few head standing about in about half the pens
        for i in range(nx):
            for j in range(nz):
                if rnd() > share:
                    continue
                px0, pz0 = x0 + i * bw / nx, z0 + j * bd / nz
                for _ in range(1 + int(rnd() * 4)):
                    coat = _pick(rnd, STOCK_COATS)
                    lx, lz = (0.8, 2.3) if rnd() < 0.5 else (2.3, 0.8)
                    x = px0 + 1.6 + rnd() * (bw / nx - 3.2)
                    z = pz0 + 1.6 + rnd() * (bd / nz - 3.2)
                    parts.append(["box", round(x, 1), round(z, 1), 0, lx, round(1.2 + 0.3 * rnd(), 1), lz, coat])
    for b in f.get("buildings", []):
        x, z, w, d, h = b[:5]
        bmat = b[5] if len(b) > 5 else "brick"
        parts.append(["box", x, z, 0, w, h, d, bmat])
        parts.append(["gable", x, z, h, w, min(4.0, w * 0.22), d, "roof_dark"])
    for x, z, w, d, h in f.get("platforms", []):    # the railways' unloading platform and its chutes
        parts.append(["box", x, z, 0, w, h, d, "timber_grey"])
    # the yard keeps its own frame: its footprint is its outline, whatever its outer blocks hold
    return finish(parts, frame=(f["w"], f["d"]))


def building_parts(f):
    """A plain building of the period: its blocks under low roofs (a hotel, an exchange, a pavilion)."""
    parts = []
    for (dx, dz, ww, dd, hh) in f["blocks"]:
        parts.append(["box", dx, dz, 0, ww, hh, dd, f.get("mat", "brick")])
        parts.append(["gable", dx, dz, hh, ww, min(f.get("rise", 4.0), ww * 0.22), dd, f.get("roof_mat", "roof_dark")])
        # Each block's windows on its own walls (Kevin, 2026-12-06, the Adams Mills: "a building with
        # hovering windows"): laid about the origin, a rear block's and a front block's both fell
        # on the middle of the mill, the top row over the lower roof.
        wp = []
        windows(wp, ww, dd, 1.4, 1.2, max(3, round(dd / 5)))
        for k in range(1, int(hh // 3.6)):
            windows(wp, ww, dd, 1.4, 1.2 + k * 3.6, max(3, round(dd / 5)))
        parts += [[q[0], q[1] + dx, q[2] + dz] + q[3:] for q in wp]
    for (dx, dz, h, r) in f.get("stacks", []):
        parts.append(["cylinder", dx, dz, 0, r, h, r, "brick_dark"])
    if f.get("dome"):
        dm = f["dome"]
        parts.append(["pyramid", dm.get("at", [0, 0])[0], dm.get("at", [0, 0])[1], dm["y0"], dm["w"], dm["h"], dm["d"], dm.get("mat", "glass_dark")])
    return finish(parts)


WALLED_KINDS = ("building", "tower_building", "church")


def hovering_windows(kind, parts):
    """The dark openings of a walled landmark that lie on no wall: past every box's top or ends
    (Kevin, 2026-12-06, the Adams Mills' "hovering windows"). A pier's lantern, a lamp, a glass
    house, a tomb's door are glass of their own, so only the walled kinds are held to it."""
    if kind not in WALLED_KINDS:
        return []
    walls = [w for w in parts if w[0] == "box" and w[7] != "glass_dark"]
    out = []
    for g in parts:
        if g[0] != "box" or g[7] != "glass_dark":
            continue
        if not any(abs(g[1] - w[1]) <= w[4] / 2 + 0.3 and abs(g[2] - w[2]) <= w[6] / 2 + 0.3
                   and w[3] <= g[3] + 0.01 and w[3] + w[5] >= g[3] + g[5] - 0.01 for w in walls):
            out.append(g)
    return out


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
    if k == "massing":
        return massing_parts(f)
    if k == "pens":
        return pens_parts(f, L["id"])
    if k == "building":
        return building_parts(f)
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


# Kevin 2026-12-06 (Metropolitan Hall from Couch Place: "this does not look right it is a big
# block prevent those kinds of things from happening"): every landmark's walls are opened at load
# by renderers/web/js/landmark-openings.js, in the period's common pattern for its kind. Which
# pattern is read here from its kind and the words that name it; reconstructed
# (L-landmark-openings). `shops` is a block with shop fronts in its ground storey.
WALL_CLASS_WORDS = [
    ("icehouse", r"ice house"),
    ("church", r"church|chapel|cathedral|synagogue|temple|congregation|meeting house|convent|bethel|tabernacle|mission"),
    ("house", r"parsonage|sexton|house in its grounds|rectory|tomb"),
    ("elevator", r"grain elevator"),
    ("shed", r"shed|round house|platform|stand\b|stores|coal stage|water tank|cordwood|fence|railing|back yards|shanty|tool house"),
    ("shops", r"hotel|public hall|concert hall|society hall|workingmen|museum"),
    ("block", r"hall|theatre|college|seminary|warehouse"),
    ("works", r"mill|works|foundry|factory|brewery|tannery|distillery|rectifying|malt|packing|slaughter|shops|cooperage|yard"),
]
WALL_CLASS_KIND = {"church": "church", "elevator": "elevator", "works": "works", "gasworks": "works", "shed": "shed",
                   "pens": "shed", "pier": "shed", "yard": "works", "tower_building": "block", "building": "block"}


def wall_class(L):
    words = (L.get("kind_words") or "").lower()
    for cls, pat in WALL_CLASS_WORDS:
        if words and re.search(pat, words):
            return cls
    return WALL_CLASS_KIND.get(L["kind"], "block")


DRESS_SIDES = {"+x", "-x", "+z", "-z"}
DRESS_TOKEN = re.compile(r"^(?:-|o|c|d|df|s|w[23]?|f[23]?)$")
DRESS_YARD = {"barrel", "crate", "packing_case", "pole"}


def check_dress(lid, D):
    """T-3879: a landmark dressed to its picture (renderers/web/js/landmark-dress.js): its
    masses, faces, bay tokens and yard goods are ones the builder knows."""
    bad = []
    if D.get("stone") and not (STONE_DIR / D["stone"] / "material.json").exists():
        bad.append(f"{lid}: dress stone {D['stone']} is not a K02 fabric")
    if D.get("trim") and not (STONE_DIR / D["trim"] / "material.json").exists():
        bad.append(f"{lid}: dress trim {D['trim']} is not a K02 fabric")
    for m in D.get("masses", []):
        if not (len(m.get("x", [])) == 2 and len(m.get("z", [])) == 2 and m["x"][0] < m["x"][1] and m["z"][0] < m["z"][1]):
            bad.append(f"{lid}: dress mass {m.get('id')} has no x/z extent"); continue
        if not isinstance(m.get("top"), (int, float)) or m["top"] <= m.get("y0", 0):
            bad.append(f"{lid}: dress mass {m.get('id')} has no top above its foot")
        n = len(m.get("storeys", []))
        for f in m.get("faces", []):
            if f.get("side") not in DRESS_SIDES:
                bad.append(f"{lid}: dress face {f.get('side')} on {m.get('id')} is not a side")
            for b in f.get("bays", []):
                for t in b.get("s", []):
                    if not DRESS_TOKEN.match(t or "-"):
                        bad.append(f"{lid}: dress bay token {t!r} on {m.get('id')} {f.get('side')}")
                if len(b.get("s", [])) > n:
                    bad.append(f"{lid}: a bay on {m.get('id')} {f.get('side')} names more storeys than the mass has")
    for g in D.get("yard", []):
        if g.get("kind") not in DRESS_YARD or len(g.get("at", [])) != 2:
            bad.append(f"{lid}: dress yard item {g}")
    return bad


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
        if not self.lines:
            return None
        samples = edge_points(pts)
        eastings, northings = zip(*samples)
        west, east, south, north = min(eastings), max(eastings), min(northings), max(northings)
        for a, b, name in self.lines:
            if (axis_clear(west, east, a[0], b[0], self.half)
                    or axis_clear(south, north, a[1], b[1], self.half)):
                continue
            for p in samples:
                if seg_dist(p, a, b) < self.half:
                    return name
        return None


def scene_structure_polys():
    """The 1871 scene's own structures' footprints (data/sidecars/1871), ground-standing ones only:
    the squares, grounds and yards drawn round other things are not judged."""
    out = []
    scene = load(ROOT / "data/scenes/1871.json")["structure_ids"]
    for sid in scene:
        f = ROOT / "data/sidecars/1871" / f"{sid}.json"
        if not f.exists():
            continue
        sc = load(f)
        pl, fp = sc.get("placement"), sc.get("footprint")
        if not pl or not fp or sc.get("drawn_by") or pl.get("vertical_anchor") == "water":
            continue
        if any(k in f"_{sid}_" for k in ("_square_", "_grounds_", "_cemetery_", "_park_", "_yard_")):
            continue
        th = math.radians(pl.get("rotation_deg", 0))
        c, s_ = math.cos(th), math.sin(th)
        for poly in (fp.get("polygons") or [fp.get("polygon")]):
            if poly:
                out.append((sid, [(pl["local_e"] + u * c + v * s_, pl["local_n"] - u * s_ + v * c) for u, v in poly]))
    return out


def scene_smoke_stacks():
    """T-4629: the stacks of the 1871 scene's own structures that smoke. A landmark_1871 record's
    tower may carry `smoke` ({kind, rate 0..1}); the archetype does not draw it. Each is listed where
    its top stands (scene metres, and metres over the structure's ground), for
    renderers/web/js/stack-smoke-1871.js."""
    out = []
    for sid in load(ROOT / "data/scenes/1871.json")["structure_ids"]:
        f = ROOT / "data/structures" / f"{sid}.json"
        if not f.exists():
            continue
        rec = load(f)
        if rec.get("archetype") != "landmark_1871":
            continue
        ph = rec["phases"][-1]
        towers = ((ph.get("form") or {}).get("composition") or {}).get("value", {}).get("towers", [])
        pos = ph["position"]
        e0, n0 = pos["utm_e"] - 447072.7, pos["utm_n"] - 4637395.8
        th = math.radians(pos.get("rotation_deg", 0))
        c, s_ = math.cos(th), math.sin(th)
        for k, t in enumerate(towers):
            sm = t.get("smoke")
            if not sm:
                continue
            u, v = t["at"]
            out.append({"id": f"{sid}:{k}", "structure": sid, "what": t.get("name", "a stack"),
                        "e": round(e0 + u * c + v * s_, 2), "n": round(n0 - u * s_ + v * c, 2),
                        "top_m": round(t.get("z0", 0.0) + math.fsum(st["h"] for st in t["stages"]), 2),
                        "w_m": t["stages"][-1]["w"], "kind": sm.get("kind", "coal"), "rate": sm["rate"]})
    return out


def same_family(sid, lid):
    """A scene structure and a generated landmark that are one place (the Great Central's house and
    its shed, a square and its fences)."""
    a, b = sid.replace("_1871", ""), lid.replace("_1871", "")
    return a == b or b.startswith(a + "_")


def poly_cross(P, Q):
    """Do footprints P (any polygon) and Q overlap by more than half a metre (edge samples inside)?"""
    def deep(A, B):
        for x, y in edge_points(A, 1.0):
            if in_poly(x, y, B) and min(seg_dist((x, y), B[i], B[(i + 1) % len(B)]) for i in range(len(B))) > 0.5:
                return True
        return False
    e0, e1 = min(p[0] for p in P), max(p[0] for p in P)
    if e1 < min(q[0] for q in Q) or e0 > max(q[0] for q in Q):
        return False
    n0, n1 = min(p[1] for p in P), max(p[1] for p in P)
    if n1 < min(q[1] for q in Q) or n0 > max(q[1] for q in Q):
        return False
    return deep(P, Q) or deep(Q, P)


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
LEVEL_Y = 3.15           # the 1871 city's level land (data/context/1871.json surface_heights_m.ground 3.2)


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


def _clip_half(poly, q0, q1, keep_left):
    """Sutherland-Hodgman: the part of `poly` on one side of the line q0 -> q1."""
    side = lambda p: (q1[0] - q0[0]) * (p[1] - q0[1]) - (q1[1] - q0[1]) * (p[0] - q0[0])
    inside = (lambda p: side(p) >= 0) if keep_left else (lambda p: side(p) <= 0)
    out = []
    for i, cur in enumerate(poly):
        prev = poly[i - 1]
        ci, pi = inside(cur), inside(prev)
        if ci != pi:
            s0, s1 = side(prev), side(cur)
            t = s0 / (s0 - s1)
            out.append((prev[0] + (cur[0] - prev[0]) * t, prev[1] + (cur[1] - prev[1]) * t))
        if ci:
            out.append(tuple(cur))
    return out


def _area(poly):
    return abs(sum(poly[i - 1][0] * poly[i][1] - poly[i][0] * poly[i - 1][1] for i in range(len(poly)))) / 2


def clear_of_decks(polys, decks, pad=0.05):
    """T-3947 (the owner, 2026-12-01: "flashy jagged edge along the bridge"): a bank's working ground
    ran on under a bridge's deck where the deck lies over land (Clark Street's north approach),
    and, lifted over the bank's top, its grey fought the deck's planks. Each piece a bridge deck
    (grown `pad`) overlaps is cut back to the deck's edge: the pieces of it outside the deck, whose
    cut edges are seams (they meet the deck and their neighbours, not the grass, so do not fray)."""
    rects = []
    for d in decks:
        if d.get("kind") != "bridge":
            continue
        pts = d["pts"]
        cx = sum(p[0] for p in pts) / 4; cy = sum(p[1] for p in pts) / 4
        grown = []
        for p in pts:
            L = math.hypot(p[0] - cx, p[1] - cy) or 1
            grown.append((p[0] + (p[0] - cx) / L * pad, p[1] + (p[1] - cy) / L * pad))
        if (grown[1][0] - grown[0][0]) * (grown[2][1] - grown[0][1]) - (grown[1][1] - grown[0][1]) * (grown[2][0] - grown[0][0]) < 0:
            grown.reverse()                 # counter-clockwise: its inside is left of each edge
        rects.append((grown, min(p[0] for p in grown), max(p[0] for p in grown), min(p[1] for p in grown), max(p[1] for p in grown)))
    out = []
    for poly in polys:
        pts = [tuple(p) for p in poly["pts"]]
        hits = [r for r in rects if not (max(p[0] for p in pts) < r[1] or min(p[0] for p in pts) > r[2]
                                         or max(p[1] for p in pts) < r[3] or min(p[1] for p in pts) > r[4])]
        pieces = [pts]
        cut = False
        for rect, *_ in hits:
            nxt = []
            for piece in pieces:
                rest = piece
                inside_r = _clip_half(_clip_half(_clip_half(_clip_half(piece, rect[0], rect[1], True), rect[1], rect[2], True), rect[2], rect[3], True), rect[3], rect[0], True)
                if len(inside_r) < 3 or _area(inside_r) < 0.01:
                    nxt.append(piece); continue
                cut = True
                for i in range(4):
                    outside = _clip_half(rest, rect[i], rect[(i + 1) % 4], False)
                    if len(outside) >= 3 and _area(outside) >= 0.05:
                        nxt.append(outside)
                    rest = _clip_half(rest, rect[i], rect[(i + 1) % 4], True)
                    if len(rest) < 3:
                        break
            pieces = nxt
        if not cut:
            out.append(poly); continue
        # an edge on one of the piece's own fraying sides (its inland edge) still frays; every other
        # edge (the cut at the deck, the sides it shares with its neighbours) is a seam
        own = [(pts[i], pts[(i + 1) % len(pts)]) for i in range(len(pts)) if i not in set(poly.get("seams", []))]
        def on(p, a, b):
            L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
            return abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L < 0.05
        for piece in pieces:
            rounded = [[round(v, 1) for v in p] for p in piece]
            seams = [i for i in range(len(piece))
                     if not any(on(piece[i], a, b) and on(piece[(i + 1) % len(piece)], a, b) for a, b in own)]
            out.append({"kind": poly["kind"], "pts": rounded, "seams": seams})
    return out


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


LAID_TRACKS = ROOT / "data/railway/1871.json"   # tools/lay_railways_1871.py; no heap decides where a track runs
HEAP_TRACK_CLEAR_M = 2.4                        # generators/city_1871_emit.py RAIL_CLEAR_M


def on_laid_track(pts):
    """Does a patch lie on, or within HEAP_TRACK_CLEAR_M of, a railway track as it is laid?"""
    e, n = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
    reach = max(math.hypot(p[0] - e, p[1] - n) for p in pts) + HEAP_TRACK_CLEAR_M
    samples = edge_points(pts)
    for tr in load(LAID_TRACKS)["tracks"]:
        line = tr["centreline_local_m"]
        for a, b in zip(line, line[1:]):
            if seg_dist((e, n), a, b) < reach and (in_poly(*a, pts) or in_poly(*b, pts)
                                                   or any(seg_dist(p, a, b) < HEAP_TRACK_CLEAR_M for p in samples)):
                return True
    return False


def dock_heap_polys(runs, mix, seed, every_m, size, on_road):
    """Heaps on the docks (Colbert and Chamberlin p. 175's lumber, coal and cord wood): a ragged
    patch every so often along each run, its kind drawn by a seeded hand from the mix, set back
    from the water's edge onto the dock and kept off the carriageways and the railways' tracks."""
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
            if not on_laid_track(pts):      # after its goods are drawn, so the other heaps keep theirs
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


def ragged(pts, step, amp, seed):
    """An outline made ragged: each edge cut every `step` metres and its points pushed in or out
    by up to `amp` (two slow swells and a little scatter), so a yard's edge wanders into the
    prairie as trodden ground does, instead of keeping a ruled line."""
    rnd = _rng(seed)
    ph = [rnd() * 6.2832 for _ in range(3)]
    out, s0 = [], 0.0
    for k in range(len(pts)):
        p, q = pts[k], pts[(k + 1) % len(pts)]
        L = math.hypot(q[0] - p[0], q[1] - p[1]) or 1.0
        nx_, ny_ = (q[1] - p[1]) / L, -(q[0] - p[0]) / L
        m = max(1, int(L // step))
        for i in range(m):
            t = i / m; s_ = s0 + t * L
            d = amp * (0.55 * math.sin(s_ / 41.0 + ph[0]) + 0.3 * math.sin(s_ / 13.7 + ph[1]) + 0.15 * (2 * rnd() - 1))
            # T-4155: a point never moves further than it stands from its edge's nearer corner, so
            # the outline cannot fold back over itself there. Halving the corner's own push was not
            # enough: the stock yards' outlines folded at three corners and laid their ground twice.
            reach = min(t * L, (1 - t) * L)
            if abs(d) > reach:
                d = math.copysign(reach, d)
            out.append([round(p[0] + (q[0] - p[0]) * t + nx_ * d, 1), round(p[1] + (q[1] - p[1]) * t + ny_ * d, 1)])
        s0 += L
    return out


PEN_FLOOR_LIFT_M = 0.12     # a pen's planked floor over the yard's trodden ground (landmarks.js)
YARD_LIFT_M = 0.05          # a yard's alleys over the worn ground at its edge


def pens_ground_polys(row, form, kinds):
    """T-3874: the ground of a stock-yard, from the same layout its fences are drawn on. Under it
    all the yard's trodden ground, its edge ragged where it wanders into the prairie; on it, each
    open pen's own floor, drawn by a seeded hand from the mix of planks, trampled mud and dung,
    wet ground and straw, so that no two neighbouring pens need read alike from above."""
    blocks, _ = pens_layout(form)
    rnd = _rng(row["id"] + ":floor")
    t = math.radians(row["bearing"])
    u = (math.sin(t), math.cos(t)); v = (u[1], -u[0])
    world = lambda x, z: [round(row["e"] + x * v[0] + z * u[0], 1), round(row["n"] + x * v[1] + z * u[1], 1)]
    quad = lambda x0, z0, x1, z1: [world(x0, z0), world(x1, z0), world(x1, z1), world(x0, z1)]
    w, d, m = form["w"] / 2, form["d"] / 2, kinds.get("margin_m", 10.0)
    out = []
    if kinds.get("halo"):          # the worn ground the yard's edge fades into, under its alleys
        hm = m + kinds.get("halo_m", 16.0)
        out.append({"kind": kinds["halo"], "pts": ragged(quad(-w - hm, -d - hm, w + hm, d + hm), 6.0, 1.6 * kinds.get("ragged_m", 7.0), row["id"] + ":halo"),
                    "feather": kinds.get("feather_m", 18.0)})
    out.append({"kind": kinds["clear"], "pts": ragged(quad(-w - m, -d - m, w + m, d + m), 6.0, kinds.get("ragged_m", 7.0), row["id"]),
                "lift": YARD_LIFT_M})
    pw, pd = form.get("pen", [12.0, 12.0])
    for x0, z0, x1, z1, cov, held in blocks:
        if cov or held:
            continue
        nx, nz = max(1, round((x1 - x0) / pw)), max(1, round((z1 - z0) / pd))
        for i in range(nx):
            for j in range(nz):
                a0, b0 = x0 + i * (x1 - x0) / nx, z0 + j * (z1 - z0) / nz
                a1, b1 = a0 + (x1 - x0) / nx, b0 + (z1 - z0) / nz
                out.append({"kind": _pick(rnd, kinds["pen_mix"]), "pts": quad(a0 + 0.2, b0 + 0.2, a1 - 0.2, b1 - 0.2),
                            "lift": PEN_FLOOR_LIFT_M})
    return out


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


def build_grounds(R, year, plan, rail04, box, src_ids, problems, placed=None):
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
        if g.get("ragged"):            # T-3874: a worked edge wanders, it is not ruled
            rg = g["ragged"]
            polys = [{**p, "pts": ragged(p["pts"], rg.get("step_m", 6.0), rg["amp_m"], f"{g['id']}:{k}")} for k, p in enumerate(polys)]
        dv = g.get("derive")
        if dv and dv["from"] == "quays":
            polys += [p for p in quay_band_polys(plan.doc, dv["inland_m"], dv["mix"], g["id"])
                      if not any(in_poly(sum(q[0] for q in p["pts"]) / 4, sum(q[1] for q in p["pts"]) / 4, x) for x in explicit)]
        elif dv and dv["from"] == "river_banks":
            runs = river_bank_runs(load(ROOT / "data/context/1871/plan.json")["rivers"], dv["rivers"],
                                   dv["inland_m"], dv["step_m"], explicit, box)
            polys += clear_of_decks(river_bank_polys(runs, g["kind"], dv["wet_m"]), plan.doc.get("walk_decks", []))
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
        elif dv and dv["from"] == "pens":
            hit = (placed or {}).get(dv["landmark"])
            if not hit:
                problems.append(f"ground {g['id']} ({year}): no placed landmark {dv['landmark']}")
            else:
                polys += pens_ground_polys(hit[0], hit[1], dv["kinds"])
        elif dv and dv["from"] == "works_yards":
            # T-4140 (the owner's 1871 walk, 2026-12-11: "grass around a heavy works", "a grass
            # field in the working yard"): the trodden yard round each works and lumber yard the
            # landmarks place, its own footprint grown by the kind's margin and made ragged, so the
            # ground a works stands in is cinders and the ground between a lumber yard's piles and
            # its street is bark, sawdust and earth, not lawn. A landmark already standing in an
            # authored ground (the lumber district) is left to it.
            for lid, (row, form) in sorted((placed or {}).items()):
                spec = dv["kinds"].get(row.get("kind"))
                if not spec or any(in_poly(row["e"], row["n"], x) for x in explicit):
                    continue
                t = math.radians(row["bearing"])
                u = (math.sin(t), math.cos(t)); v = (u[1], -u[0])
                # each side grows only over level land: a yard by the river stops at the bank's
                # top, where the river front's own ground (the docks) takes over (T-3951: a ground
                # laid down a bank stood over the street that ends at it)
                T = terrain_1871(); slack = spec.get("ragged_m", 5.0)
                at = lambda x, z: (row["e"] + x * v[0] + z * u[0], row["n"] + x * v[1] + z * u[1])
                def level(x0, z0, x1, z1):
                    k = max(2, int(math.hypot(x1 - x0, z1 - z0) / 3))
                    return all(T.h(*at(x0 + (x1 - x0) * i / k, z0 + (z1 - z0) * i / k)) >= LEVEL_Y
                               for i in range(k + 1))
                w2, d2, M = row["w"] / 2, row["d"] / 2, spec["margin_m"]
                def grow(edge):
                    m = M
                    while m > 0 and not edge(m + slack):
                        m -= 2
                    return max(m, 0)
                xl = w2 + grow(lambda m: level(-w2 - m, -d2 - M, -w2 - m, d2 + M))
                xr = w2 + grow(lambda m: level(w2 + m, -d2 - M, w2 + m, d2 + M))
                zb = d2 + grow(lambda m: level(-w2 - M, -d2 - m, w2 + M, -d2 - m))
                zf = d2 + grow(lambda m: level(-w2 - M, d2 + m, w2 + M, d2 + m))
                quad = [list(at(x, z)) for x, z in ((-xl, -zb), (xr, -zb), (xr, zf), (-xl, zf))]
                polys.append({"kind": spec["ground"], "pts": ragged(quad, 6.0, spec.get("ragged_m", 5.0), lid + ":yard"),
                              "feather": spec.get("feather_m", 10.0)})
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
            if box and not g.get("beyond_context") and not all(box[0] - 150 <= q[0] <= box[1] + 150 and box[2] - 150 <= q[1] <= box[3] + 150 for q in p["pts"]):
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
                     # T-4139: or only the part of it an outline gives (a yard whose street front keeps its houses)
                     **({"clears_pts": [[round(v, 1) for v in q] for q in g["clears"]]} if isinstance(g.get("clears"), list) else {}),
                     **({"lanes": lanes} if lanes else {}),
                     # T-3888 round 5: lines drawn over the ground in order (a ball field's chalk)
                     **({"lines": [{"a": [round(v, 2) for v in ln["a"]], "b": [round(v, 2) for v in ln["b"]],
                                    "w": ln["w"], "kind": ln["kind"]} for ln in g["lines"]]} if g.get("lines") else {}),
                     "polys": [{"kind": p["kind"], "pts": [[round(v, 1) for v in q] for q in p["pts"]],
                                **{k: p[k] for k in ("lift", "feather", "seams") if p.get(k)}} for p in polys],
                     **({"liberty": g["liberty"], "ticket": g.get("ticket")} if g.get("liberty") else {})})
    tracks = [[round(a[0], 1), round(a[1], 1), round(b[0], 1), round(b[1], 1)] for a, b in tracks
              if math.hypot(b[0] - a[0], b[1] - a[1]) > 3]
    return rows, tracks


# T-3946: river-placed kinds whose reach onto a street is printed as a NOTE, not a failure
RIVER_STREET_NOTE = ("works", "gasworks")

KIND_WORDS = {"church":"A church", "elevator": "A grain elevator", "works": "A works", "gasworks": "A gas works",
              "yard": "A lumber yard", "tower_building": "A tower", "shed": "A railway's depot or freight house",
              "pier": "A harbour pier", "pens": "A stock-yard's pens", "building": "A building", "massing": "A building"}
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
    beyond_h = {"1871": load(ROOT / "data/context/1871.json")["surface_heights_m"]["ground"],
                **{y: v["ground_h"] for y, v in R.get("beyond_ground", {}).items()}}
    # T-4117: where each 1871 landmark first falls, so one stepped off a walk never lands on
    # a landmark placed after it.
    later_pts = {}
    # T-4167 (W7): a generated 1871 landmark never stands inside one of the scene's own
    # structures (data/sidecars/1871: St Peter's school stood inside the church this file draws).
    scene_polys = scene_structure_polys()
    for L0 in R["landmarks"]:
        if "1871" in L0["years"]:
            L = dict(L0)
            L["form"] = {**L0.get("form", {}), **L0.get("form_by_year", {}).get("1871", {})}
            q = place_1871(L, plan, [])
            if q is not None:
                later_pts[L["id"]] = q["pts"]
    placed_ids = set()
    for year in ("1871", "1904"):
        rows = []
        placed = {}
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
            for g in hovering_windows(L["kind"], p["parts"]):
                problems.append(f"{L['id']} ({year}): a window at x {g[1]}, z {g[2]}, y {g[3]} is on no wall")
            if year == "1871":
                if "river" not in L["at"] and "local" not in L["at"]:
                    settle(p, plan.on_carriageway)
                own = [q for sid, q in scene_polys if not same_family(sid, L["id"])]
                if ("river" not in L["at"] and L["kind"] not in WALK_KEEP_KINDS
                        and (plan.on_walk(p["pts"]) or any(poly_cross(q, p["pts"]) for q in own))):
                    later = later_pts if year == "1871" else {}
                    taken = [o["pts"] for o in rows] + [q for lid, q in later.items()
                                                        if lid != L["id"] and lid not in placed_ids]
                    on_walk = bool(plan.on_walk(p["pts"]))
                    moved = nearest_clear(p, lambda pts: plan.on_walk(pts) or any(overlaps(o, pts) for o in taken)
                                          or any(poly_cross(q, pts) for q in own), WALK_SHIFT_M)
                    if moved > 0:
                        p["placed_by"] += (f"; stepped {moved:.0f} m off the plank walk" if on_walk else
                                           f"; stepped {moved:.0f} m clear of a building the scene draws in full")
                    else:
                        print(f"NOTE {L['id']} (1871): stands on a walk or in a scene building at {p['e']:.0f},{p['n']:.0f}, "
                              f"no clear ground within {WALK_SHIFT_M:.0f} m")
                hit = plan.on_carriageway(p["pts"])
                if hit and "river" in L["at"]:
                    # T-3946: a river-placed landmark is set off the bank, not settled off the
                    # streets, and was never tested: T-3859's Galena elevator stood across North
                    # Dearborn's line to the river (owner's report 2026-12-01). A building on a
                    # street's line fails; a works' or gas works' ground, whose sheds the sources
                    # do not fix, is noted for its owner; a yard draws the street as a lane, a
                    # pier runs out from a street's end.
                    if L["kind"] in RIVER_STREET_NOTE:
                        print(f"NOTE {L['id']} (1871): its river ground reaches a carriageway at "
                              f"{p['e']:.0f},{p['n']:.0f} ({hit})")
                        hit = None
                    elif L["kind"] in ("yard", "pier"):
                        hit = None
                if hit:
                    problems.append(f"{L['id']} (1871): stands on a carriageway at {p['e']:.0f},{p['n']:.0f} ({hit})")
                wet = in_slip(p["pts"], slips)
                if wet and L["kind"] != "pier":
                    problems.append(f"{L['id']} (1871): stands in {wet} or on its bank at {p['e']:.0f},{p['n']:.0f}")
            elif L.get("beyond_context"):
                # T-3874: past the 1904 context's last street, on the scene's own lines carried
                # south at their pitch (the record's `placed_by` says how); no street to clear
                pass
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
            says = (f"{L.get('kind_words') or KIND_WORDS[L['kind']]} {GRADE_WORDS[L['position_grade']]}: {L['where']}. "
                    + (L.get("form_note", "") + " " if L.get("form_note") else "")
                    + (L["dress"].get("says", "") if L.get("dress")
                       else ("Built to its picture: " + L["form"]["facade"]["says"] if L["form"].get("facade", {}).get("says")
                             else "Drawn as a few plain masses at the period's common heights, not a model of it; "
                                  "its windows, doors and trim are the period's common pattern for its kind.")))
            p.pop("_anchor", None)
            row = {"id": L["id"], "name": name, "kind": L["kind"], **p,
                   "grade": L["grade"], "position_grade": L["position_grade"], "form_grade": L["form_grade"],
                   "where": L["where"], "says": says, "sources": L["sources"], "note": L.get("note", "")}
            if L.get("burned_1871") and year == "1871":
                row["burned_1871"] = True
            if year == "1871":
                # T-4625: one whose middle stands on ground a fire had burned before the scene's
                # own hour (the fire file's zones with `burnt_at`: the Saturday night fire of
                # 7 October) is drawn as its ruin from then (landmarks.js setBurnt)
                before = burnt_before(row["e"], row["n"])
                if before:
                    row["burnt_before"] = before
            if L.get("beyond_context"):
                row["beyond_context"] = True
            if L.get("walk_parts"):      # T-3888 round 5: the walker meets its parts, not its whole box
                row["walk_parts"] = True
            if L.get("liberty"):          # a record under its own ticket's liberty (T-3874, T-3888)
                row["liberty"], row["ticket"] = L["liberty"], L.get("ticket")
            if L.get("dress"):
                problems.extend(check_dress(L["id"], L["dress"]))
                row["dress"] = L["dress"]
            else:
                row["wall_class"] = wall_class(L)
                if L["form"].get("facade"):      # a front read from a picture of it
                    row["facade"] = L["form"]["facade"]
                if L["form"].get("blank_faces"):   # a party wall, with its reason
                    row["blank_faces"] = L["form"]["blank_faces"]
            rows.append(row)
            if year == "1871":
                placed_ids.add(L["id"])
            placed[L["id"]] = (row, L["form"])
        grounds, tracks = build_grounds(R, year, plan, rail04, None if year == "1871" else g04.box, src_ids, problems, placed)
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
            # T-3874: the height of the scene's ground past its terrain's grid (the land grade
            # its skirt carries on at), for what is drawn beyond the context's edge
            "beyond_h": beyond_h.get(year),
            "materials": R["materials"],
            "ground_kinds": R["ground_kinds"],
            "count": len(rows),
            "parts": sum(len(r["parts"]) for r in rows),
            "landmarks": rows,
            "grounds": grounds,
            "tracks": tracks,
        }
        if year == "1871":
            smokes = scene_smoke_stacks()
            if smokes:      # T-4629: the smoking stacks of the scene's own works (stack-smoke-1871.js)
                doc["smoke_stacks"] = smokes
        outs[year] = doc
    return outs, problems


_BURNT_ZONES = None


def burnt_before(e, n):
    """T-4625: the fire file's zone already burnt (`burnt_at`) that holds (e, n), as the
    landmark's own note of it, or None. The same rule the Great Fire's clock applies at every
    fire time (fire-map.js catchAt: such a zone's ground is burnt from `burnt_at`)."""
    global _BURNT_ZONES
    if _BURNT_ZONES is None:
        fire = json.loads((ROOT / "data/fire/1871.json").read_text())
        _BURNT_ZONES = [z for z in fire.get("zones", []) if z.get("burnt_at") and len(z.get("local") or []) >= 3]
    for z in _BURNT_ZONES:
        poly, inside = z["local"], False
        for i in range(len(poly)):
            (xi, yi), (xj, yj) = poly[i], poly[i - 1]
            if (yi > n) != (yj > n) and e < (xj - xi) * (n - yi) / ((yj - yi) or 1e-12) + xi:
                inside = not inside
        if inside:
            return {"zone": z["id"], "at": z["burnt_at"], "sources": z.get("sources", []),
                    "note": "Its place in the scene lies on the ground the fire of Saturday night, 7 October 1871, "
                            "burned (Clinton Street to the river, Adams Street to a quarter of a block north of Van Buren; "
                            "Andreas vol. 2 pp. 705-706). That it stood inside those blocks rests on where this "
                            "project places it, not on an account naming it."}
    return None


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
