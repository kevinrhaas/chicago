#!/usr/bin/env python3
"""T-4015: which of today's street lines the 1870 map prints, and what it calls them,
outside the inner city.

    python3 tools/read_1870_streets.py --write     # regenerate the reading
    python3 tools/read_1870_streets.py --check     # the committed reading is current

WHY. Inside the inner city (Halsted to the lake, Twenty-second to Division, and the
North Division up to Fullerton, T-3684/T-3896) every one of today's centrelines is an
1871 street and data/context/1871/street_names_1871.json names it. West of Halsted
that does not hold: the 1870 Mitchell map (plan.json map_control) prints a street on
most of today's lines, but not on all of them (Cortez, Walton, Rice and Haddon near
Western Avenue, Congress west of Ashland, Ogden north of Union Park were cut later),
and its names are often not today's (Ann for Racine, Curtis for Aberdeen, Robey for
Damen, First to Fourth for Superior to Ohio near Western).

HOW. Each of today's segments in the area is laid on the map through the affine and
the scan is read across it: a printed street is a light channel between two dark block
outlines, so the tool scores the best channel within 15 px (about 60 m, the fit's
local misfit) of the line (`score`, grey levels). Two of today's lines that find the
same printed channel are one 1871 street, so the nearer keeps it. A segment is drawn
when it scores at least THRESHOLD, when a hand reading in
data/context/1871/streets_1870_readings.json sits on it, or when an override says so;
otherwise the map prints no street there and it is left out (`not_on_map`).

NAMES come only from the hand readings: each reading is a name lettered on the scan at
a pixel, tied to the modern line it lies on. A segment takes the nearest reading of its
own modern line within NAME_REACH metres (basis mitchell_1870); a modern line listed in
`through` keeps the inner city's name rule (Madison, Lake, Twelfth ...: the map letters
W. Madison and so on along them); one listed in `carry` takes the name the map letters on
it either side of an unlettered stretch (Reuben); everything else drawn is `unread` (on the map, its
name not read), as street_names_1871.json uses the word.
"""
from __future__ import annotations

import argparse
import collections
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CTX = ROOT / "data/context/1871"
PLAN = CTX / "plan.json"
CLIP = CTX / "modern_clip.json"
NAMES = CTX / "street_names_1871.json"
READINGS = CTX / "streets_1870_readings.json"
OUT = CTX / "streets_1870_west.json"
# T-4016: the city below Twenty-second Street, read the same way from its own clip and its
# own hand readings.
CLIP_SOUTH = CTX / "modern_clip_south.json"
READINGS_SOUTH = CTX / "streets_1870_readings_south.json"
OUT_SOUTH = CTX / "streets_1870_south.json"
# T-4017: the Northwest Side, west of the North Branch from Division Street to Fullerton
# Avenue; the inner clip already reaches Western Avenue there.
READINGS_NORTHWEST = CTX / "streets_1870_readings_northwest.json"
OUT_NORTHWEST = CTX / "streets_1870_northwest.json"
THRESHOLD = 30.0
NAME_REACH = 1500.0
OFFSETS = np.arange(-20, 20.01, 0.5)
MAX_SHIFT = 15.0


def load(p):
    return json.loads(p.read_text())


class Scan:
    def __init__(self, plan):
        mc = plan["map_control"]
        k = mc["coefficients"]
        self.a, self.b, self.c, self.d, self.e, self.f = (k[x] for x in "abcdef")
        self.det = self.a * self.e - self.b * self.d
        raster = (PLAN.parent / mc["raster"]).resolve()
        if not raster.exists():
            raster = (ROOT / mc["raster"]).resolve()
        self.g = np.asarray(Image.open(raster).convert("L"), dtype=np.float32)

    def pixel(self, e, n):
        x, y = e - self.c, n - self.f
        return ((self.e * x - self.b * y) / self.det, (-self.d * x + self.a * y) / self.det)

    def local(self, px, py):
        return (self.a * px + self.b * py + self.c, self.d * px + self.e * py + self.f)

    def sample(self, x, y):
        H, W = self.g.shape
        x0 = np.clip(np.floor(x).astype(int), 0, W - 2)
        y0 = np.clip(np.floor(y).astype(int), 0, H - 2)
        fx, fy = x - x0, y - y0
        g = self.g
        return (g[y0, x0] * (1 - fx) * (1 - fy) + g[y0, x0 + 1] * fx * (1 - fy)
                + g[y0 + 1, x0] * (1 - fx) * fy + g[y0 + 1, x0 + 1] * fx * fy)

    def channel(self, pts):
        """Best printed street channel across the line: (score, offset px, half width px)."""
        P = [self.pixel(*q) for q in pts]
        prof = np.zeros(len(OFFSETS))
        n = 0
        for (x1, y1), (x2, y2) in zip(P, P[1:]):
            L = math.hypot(x2 - x1, y2 - y1)
            if L < 1:
                continue
            ux, uy = (x2 - x1) / L, (y2 - y1) / L
            nx, ny = -uy, ux
            ts = np.arange(3, L - 3, 0.7) if L > 8 else np.array([L / 2])
            for t in ts:
                prof += self.sample(x1 + ux * t + nx * OFFSETS, y1 + uy * t + ny * OFFSETS)
                n += 1
        if not n:
            return (0.0, 0.0, 0.0)
        prof /= n
        at = []  # the best channel centred at each offset
        for i, o in enumerate(OFFSETS):
            here = (-1e9, float(o), 0.0)
            if abs(o) <= MAX_SHIFT:
                for hw in (2.0, 2.5, 3.0, 3.5, 4.0):
                    k = int(round(hw / 0.5))
                    if i - k < 0 or i + k >= len(OFFSETS):
                        continue
                    left = prof[max(0, i - k - 2):i - k + 3].min()
                    right = prof[i + k - 2:min(len(OFFSETS), i + k + 3)].min()
                    mid = prof[i - 1:i + 2].mean()
                    s = min(mid - left, mid - right)
                    if s > here[0]:
                        here = (float(s), float(o), hw)
            at.append(here)
        # The nearest printed channel, not the strongest: a line between two streets a block
        # apart would otherwise take its neighbour's darker channel and be shadowed by it.
        peaks = [at[i] for i in range(1, len(at) - 1)
                 if at[i][0] >= THRESHOLD and at[i][0] >= at[i - 1][0] and at[i][0] >= at[i + 1][0]]
        if peaks:
            return min(peaks, key=lambda c: (abs(c[1]), -c[0]))
        return max(at, key=lambda c: c[0])


def inside(p, poly):
    x, y = p
    c = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


def ring_distance(p, poly):
    best = math.inf
    for a, b in zip(poly, poly[1:] + poly[:1]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        L2 = dx * dx + dy * dy
        t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2))
        best = min(best, math.dist(p, (a[0] + dx * t, a[1] + dy * t)))
    return best


EDGE = 3.0  # a segment on the polygon's edge (Western, Division, Twenty-second) is the area's


def chains(clip):
    names = clip["names"]
    out = collections.defaultdict(list)
    for s in clip["segments"]:
        q = s[9]
        out[names[s[0]]].append([(q[i], q[i + 1]) for i in range(0, len(q), 2)])
    return out


def at(line, value, k):
    for a, b in zip(line, line[1:]):
        if min(a[k], b[k]) <= value <= max(a[k], b[k]) and a[k] != b[k]:
            t = (value - a[k]) / (b[k] - a[k])
            return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    return None


def west_polygon(ch):
    """Halsted Street to Western Avenue, Division Street to Twenty-second Street, each
    edge on today's centreline (the inner city's west edge is Halsted's)."""
    pts = lambda *ns: [q for n in ns for g in ch[n] for q in g]
    halsted = sorted(set(pts("S Halsted St", "N Halsted St")), key=lambda p: p[1])
    western = sorted(set(pts("S Western Ave", "N Western Ave")), key=lambda p: p[1])
    division = sorted(set(pts("W Division St")), key=lambda p: p[0])
    cermak = sorted(set(pts("W Cermak Rd")), key=lambda p: p[0])

    def corner(ns, ew):
        best = None
        for q in ew:
            r = at(ns, q[1], 1)
            if r and (best is None or math.dist(r, q) < best[0]):
                best = (math.dist(r, q), r)
        return best[1]
    ne, se = corner(halsted, division), corner(halsted, cermak)
    nw, sw = corner(western, division), corner(western, cermak)
    poly = ([sw] + [p for p in western if sw[1] < p[1] < nw[1]] + [nw]
            + [p for p in division if nw[0] < p[0] < ne[0]] + [ne]
            + [p for p in reversed(halsted) if se[1] < p[1] < ne[1]] + [se]
            + [p for p in reversed(cermak) if sw[0] < p[0] < se[0]])
    return [(round(x, 2), round(y, 2)) for x, y in poly]


def south_polygon(ch, plan):
    """Twenty-second Street to Thirty-first, Western Avenue to the lake: the clip's top edge
    (n = -3900, the inner city's last line), Western Avenue's centreline, Thirty-first Street's
    (the last street the 1870 map prints before its frame) and the 1871 shore."""
    pts = lambda *ns: [q for n in ns for g in ch[n] for q in g]
    top = -3900.0
    western = sorted(set(pts("S Western Ave")), key=lambda p: -p[1])
    thirty_first = sorted(set(pts("W 31st St", "E 31st St")), key=lambda p: p[0])
    shore = sorted((tuple(q) for q in plan["shoreline"]), key=lambda p: p[1])
    sw = None
    for q in thirty_first:
        r = at(western, q[1], 1)
        if r and (sw is None or math.dist(r, q) < sw[0]):
            sw = (math.dist(r, q), r)
    sw = sw[1]
    se = at(shore, at(thirty_first, thirty_first[-1][0], 0)[1], 1) or shore[0]
    se = min(thirty_first, key=lambda q: abs(q[0] - se[0])) if thirty_first[-1][0] >= se[0] else (se[0], thirty_first[-1][1])
    nw = at(western, top, 1)
    ne = at(shore, top, 1)
    # Today's Thirty-first Street stops well short of Western Avenue. Over that gap the
    # edge runs 40 m north of the plan's own trace of Thirty-first off the 1870 map, so
    # that trace stays the street there and meets today's line where it begins.
    gap = []
    first = min((p for p in thirty_first if p[0] > sw[0]), key=lambda p: p[0])
    trace = sorted(next(r["points"] for r in plan["streets"] if r["id"] == "thirty_first_street"), key=lambda p: p[0])
    if first[0] - sw[0] > 100 and at(trace, sw[0], 0) and at(trace, first[0], 0):
        c1 = (sw[0], at(trace, sw[0], 0)[1] + 40)
        sw = at(western, c1[1], 1) or c1
        gap = [(first[0], at(trace, first[0], 0)[1] + 40)]
    poly = ([nw] + [p for p in western if sw[1] < p[1] < top] + [sw] + gap
            + [p for p in thirty_first if sw[0] < p[0] < se[0]] + [se]
            + [p for p in shore if se[1] < p[1] < top] + [ne])
    return [(round(x, 2), round(y, 2)) for x, y in poly]


def northwest_polygon(ch, plan):
    """Division Street to Fullerton Avenue, Western Avenue to the North Branch: today's
    centrelines for the three streets, and the plan's North Branch (the 1870 map's river,
    the North Division's west edge) for the fourth."""
    pts = lambda *ns: [q for n in ns for g in ch[n] for q in g]
    western = sorted(set(pts("N Western Ave")), key=lambda p: p[1])
    division = sorted(set(pts("W Division St")), key=lambda p: p[0])
    fullerton = sorted(set(pts("W Fullerton Ave")), key=lambda p: p[0])
    river = [tuple(p) for p in next(r for r in plan["rivers"] if r["id"] == "north_branch")["points"]]

    def corner(ns, ew):
        best = None
        for q in ew:
            r = at(ns, q[1], 1)
            if r and (best is None or math.dist(r, q) < best[0]):
                best = (math.dist(r, q), r)
        return best[1]

    def crossing(line):
        for a, b in zip(river, river[1:]):
            for c, d in zip(line, line[1:]):
                den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])
                if den == 0:
                    continue
                t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den
                u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den
                if 0 <= t <= 1 and 0 <= u <= 1:
                    return river.index(a), (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
        return None
    sw, nw = corner(western, division), corner(western, fullerton)
    ri, se = crossing(division)
    # the river's last point is the North Division's corner on Fullerton Avenue
    ne = river[-1]
    poly = ([sw] + [p for p in western if sw[1] < p[1] < nw[1]] + [nw]
            + [p for p in fullerton if nw[0] < p[0] < ne[0]] + [ne]
            + list(reversed(river[ri + 1:-1])) + [se]
            + [p for p in reversed(division) if sw[0] < p[0] < se[0]])
    return [(round(x, 2), round(y, 2)) for x, y in poly]


AREAS = {
    "west": {"ticket": "T-4015", "clip": CLIP, "readings": READINGS, "out": OUT, "skip": ("S Halsted St", "N Halsted St"),
             "polygon": lambda ch, plan: west_polygon(ch),
             "what": "today's street lines between Halsted Street and Western Avenue, Division and Twenty-second streets",
             "laid": "the West Division's platted streets"},
    "south": {"ticket": "T-4016", "clip": CLIP_SOUTH, "readings": READINGS_SOUTH, "out": OUT_SOUTH, "skip": ("W Cermak Rd", "E Cermak Rd"),
              "polygon": south_polygon,
              "what": "today's street lines below Twenty-second Street, Western Avenue to the lake, down to Thirty-first Street where the map's frame cuts it",
              "laid": "the platted streets below Twenty-second Street"},
    "northwest": {"ticket": "T-4017", "clip": CLIP, "readings": READINGS_NORTHWEST, "out": OUT_NORTHWEST, "skip": ("W Division St",),
                  "polygon": northwest_polygon,
                  "what": "today's street lines west of the North Branch, Western Avenue to the river, Division Street to Fullerton Avenue",
                  "laid": "the Northwest Side's platted streets"},
}


def rule_for(rules, modern, mid):
    for r in rules.get(modern, []):
        w = r.get("where", {})
        if all(lo <= mid[k] <= hi for k, (lo, hi) in ((0, w.get("e", (-1e9, 1e9))), (1, w.get("n", (-1e9, 1e9))))):
            return r
    return None


def base(modern):
    """Today's name without its directions: N and S Western Avenue are one street, and so are
    the two roadways of a divided one (W Randolph St N and S)."""
    words = modern.split(" ")
    if words[0] in ("N", "S", "E", "W"):
        words = words[1:]
    if len(words) > 2 and words[-1] in ("N", "S", "E", "W"):
        words = words[:-1]
    return " ".join(words)


def segment_key(pts):
    return [round(pts[0][0], 1), round(pts[0][1], 1), round(pts[-1][0], 1), round(pts[-1][1], 1)]


def build(area="west", scan=None):
    A = AREAS[area]
    plan, clip, readings = load(PLAN), load(A["clip"]), load(A["readings"])
    scan = scan or Scan(plan)
    names = clip["names"]
    ch = chains(clip)
    poly = A["polygon"](ch, plan)
    rules = collections.defaultdict(list)
    for r in load(NAMES)["rules"]:
        rules[r["modern"]].append(r)
    through = set(readings["through"])
    # a line the map letters on both sides of a stretch it prints unlettered carries the name across
    carry = {c["modern"]: c["name"] for c in readings.get("carry", [])}
    # hand readings, in local metres
    labels = collections.defaultdict(list)
    for i, lab in enumerate(readings["labels"]):
        if lab["modern"] not in ch:
            raise ValueError(f"{A['ticket']}: reading {i} names {lab['modern']!r}, not a modern line in the clip")
        labels[lab["modern"]].append((scan.local(*lab["pixel"]), lab["read"], i, lab.get("where", {})))
    rows = []
    for s in clip["segments"]:
        q = s[9]
        pts = [(q[i], q[i + 1]) for i in range(0, len(q), 2)]
        mid = pts[len(pts) // 2] if len(pts) > 2 else ((pts[0][0] + pts[-1][0]) / 2, (pts[0][1] + pts[-1][1]) / 2)
        modern = names[s[0]]
        # The inner city's edge (Halsted Street, Twenty-second), drawn there already.
        if modern in A["skip"] or not (inside(mid, poly) or ring_distance(mid, poly) < EDGE):
            continue
        score, off, hw = scan.channel(pts)
        rows.append({"modern": modern, "key": segment_key(pts), "pts": pts, "mid": mid, "axis": s[1],
                     "score": round(score, 1), "offset_px": off, "edge": ring_distance(mid, poly) < EDGE})
    # Two of today's lines on one printed channel: the one nearer it keeps it.
    for r in rows:
        P = [scan.pixel(*q) for q in (r["pts"][0], r["pts"][-1])]
        dx, dy = P[1][0] - P[0][0], P[1][1] - P[0][1]
        L = math.hypot(dx, dy) or 1
        nx, ny = -dy / L, dx / L
        cx, cy = (P[0][0] + P[1][0]) / 2 + nx * r["offset_px"], (P[0][1] + P[1][1]) / 2 + ny * r["offset_px"]
        r["_chan"] = (cx, cy, abs(dx / L), abs(dy / L), L)
    shadowed = {}
    cells = collections.defaultdict(list)
    for i, r in enumerate(rows):
        cells[int(r["_chan"][0] // 40), int(r["_chan"][1] // 40)].append(i)
    for i, r in enumerate(rows):
        if r["score"] < THRESHOLD:
            continue
        cx, cy, ux, uy, L = r["_chan"]
        for j in (j for di in (-1, 0, 1) for dj in (-1, 0, 1) for j in cells[int(cx // 40) + di, int(cy // 40) + dj]):
            if j == i or base(rows[j]["modern"]) == base(r["modern"]) or rows[j]["score"] < THRESHOLD:
                continue
            o = rows[j]
            ox, oy, vx, vy, M = o["_chan"]
            if abs(ux * vx + uy * vy) < .9 and abs(ux * vy - uy * vx) > .3:
                continue  # not parallel
            # perpendicular distance between the two found channels, and overlap along them
            perp = abs((ox - cx) * (-uy if ux >= uy else uy) + (oy - cy) * (ux if ux >= uy else -ux))
            along = abs((ox - cx) * ux + (oy - cy) * uy)
            if perp < 3 and along < (L + M) / 2:
                if (abs(o["offset_px"]), -o["score"]) < (abs(r["offset_px"]), -r["score"]):
                    shadowed[i] = o["modern"]
    out = []
    for i, r in enumerate(rows):
        modern, mid = r["modern"], r["mid"]
        rule = rule_for(rules, modern, mid)
        # T-4016: a reading with `where` names its line only there (Main Street is Throop Street's
        # line south of the river, not north of it).
        lab = min((t for t in labels.get(modern, []) if all(
            lo <= mid[k] <= hi for k, (lo, hi) in ((0, t[3].get("e", (-1e9, 1e9))), (1, t[3].get("n", (-1e9, 1e9)))))),
            key=lambda t: math.dist(t[0], mid), default=None)
        near = lab and math.dist(lab[0], mid) <= NAME_REACH
        on_label = lab and math.dist(lab[0], mid) <= 150
        override = next((o for o in readings["overrides"] if o["modern"] == modern and all(
            lo <= mid[k] <= hi for k, (lo, hi) in ((0, o.get("where", {}).get("e", (-1e9, 1e9))), (1, o.get("where", {}).get("n", (-1e9, 1e9)))))), None)
        # T-4017: a hand reading that the map prints a line outranks a later-street rule written
        # for the other side of the river (T-3896's North Division rules carry no east bound).
        if override and override["drawn"]:
            drawn, why = True, "override: " + override["note"]
        elif rule and rule["basis"] in ("later", "made_land") and not on_label:
            drawn, why = False, f"street_names_1871: {rule['basis']}"
        elif override:
            drawn, why = override["drawn"], "override: " + override["note"]
        elif r["edge"] and (modern in through or modern in labels):
            drawn, why = True, "the area's edge street"
        elif on_label:
            drawn, why = True, "a reading lies on it"
        elif i in shadowed:
            drawn, why = False, f"its printed channel is {shadowed[i]}'s"
        elif r["score"] >= THRESHOLD:
            drawn, why = True, "printed channel"
        else:
            drawn, why = False, "not_on_map"
        name, basis = None, None
        if drawn:
            if near and lab[1]:
                name, basis = lab[1], "mitchell_1870"
            elif modern in through and rule and rule["name"]:
                name, basis = rule["name"], rule["basis"]
            elif modern in carry:
                name, basis = carry[modern], "mitchell_1870"
            else:
                name, basis = None, "unread"
        out.append({"key": r["key"], "modern": modern, "score": r["score"], "drawn": drawn,
                    "name": name, "basis": basis, "why": why,
                    **({"reading": lab[2]} if drawn and near and lab[1] else {})})
    out.sort(key=lambda x: (x["modern"], x["key"]))
    return {
        "_doc": (f"{A['ticket']}: the 1870 map's reading of {A['what']}. Generated by "
                 f"tools/read_1870_streets.py --write from the scan, the clip and the hand readings in "
                 f"{A['readings'].name}; city_1871_emit.py lays the drawn segments as {A['laid']}. "
                 "See the tool's docstring."),
        "ticket": A["ticket"],
        "generated_by": "tools/read_1870_streets.py --write",
        "threshold": THRESHOLD, "name_reach_m": NAME_REACH,
        "polygon": poly,
        "counts": dict(collections.Counter(("drawn" if s["drawn"] else "left_out") for s in out)),
        "segments": out,
    }


def dump(doc):
    return json.dumps(doc, indent=0, separators=(",", ":")) + "\n"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    scan = Scan(load(PLAN))
    bad = 0
    for area, A in AREAS.items():
        if not A["readings"].exists():
            continue
        doc = build(area, scan)
        out = A["out"]
        if a.write:
            out.write_text(dump(doc))
            print(f"wrote {out.relative_to(ROOT)}: {doc['counts']}")
        elif a.check:
            if not out.exists() or out.read_text() != dump(doc):
                print(f"{A['ticket']}: {out.name} is stale: run tools/read_1870_streets.py --write", file=sys.stderr)
                bad = 1
            else:
                print(f"{out.name} current", doc["counts"])
        else:
            print(area, json.dumps(doc["counts"]))
    return bad


if __name__ == "__main__":
    sys.exit(main())
