"""Where each 1871 engine house, police station, jail and hospital stands on the 1871 plan.

Imported by build.py. Uses tools/build_landmarks.py's reading of the plan (data/context/1871.json):
its named street lines, and the modern address grid (8 blocks to the mile) for a line the plan
draws without a name.
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "tools"))
import build_landmarks as B  # noqa: E402

# Streets the build names that the landmark tool's grid lacks (modern grid values, State and
# Madison 0): Paulina 1700 W, May 1132 W (already), Arnold Street (later Federal Street, about
# 70 W south of Twelfth: reconstructed), Webster 2200 N, Pearson 800 N, Ontario 628 N, Erie
# 660 N, Huron 700 N, Elm 1150 N, Goethe 1300 N, Twenty-fifth 2500 S, Thirty-first 3100 S.
B.GRID_X.update({"Paulina": -1700, "Arnold": -70, "Reuben": -1600})
B.GRID_Y.update({"Pearson": 830, "Ontario": 628, "Erie": 660, "Huron": 700, "Superior": 734,
                 "Elm": 1132, "Goethe": 1300, "Oak": 1000, "Twenty-fifth": -2500,
                 "Thirty-first": -3100, "Michigan Street": 430, "Hubbard": 430,
                 "Eighteenth": -1800, "Fourteenth": -1400, "Fifteenth": -1500})

_interp = B.interp


def _interp_dedup(known, x):
    """B.interp, with two names at one grid number (Fifth Avenue and Wells Street) taken once."""
    by = {}
    for g, m in known:
        by.setdefault(g, []).append(m)
    return _interp([(g, sum(v) / len(v)) for g, v in by.items()], x)


B.interp = _interp_dedup
PLAN = B.Plan(B.load(ROOT / "data/context/1871.json"))
FACING = {"n": 0.0, "e": 90.0, "s": 180.0, "w": 270.0}


def _probs():
    return []


def corner(ns, ew, division):
    p = []
    c = B.corner_point(PLAN, ns, ew, division, p, "x")
    if c is None:
        raise SystemExit(f"no corner {ns} x {ew}: {p}")
    return c[0], c[1]


def ns_info(e, n):
    s = PLAN.snap_ns(e, n, 30)
    if not s:
        raise SystemExit(f"no N-S line near {e:.0f},{n:.0f}")
    return s   # (e on line, half-width to building line, bearing)


def ew_info(e, n):
    s = PLAN.snap_ew(e, n, 30)
    if not s:
        raise SystemExit(f"no E-W line near {e:.0f},{n:.0f}")
    return s   # (n on line, half-width to building line)


def tilt_ns(e, n):
    b = ns_info(e, n)[2] % 180.0
    return b if b < 90 else b - 180.0


def on_ns(e_line, n, side, depth, setback=0.6):
    """Centre of a building on a N-S street's `side` (e|w), its front on the building line."""
    x, hw, _ = ns_info(e_line, n)
    sg = 1 if side == "e" else -1
    return x + sg * (hw + setback + depth / 2), n, ("w" if side == "e" else "e")


def on_ew(e, n_line, side, depth, setback=0.6):
    y, hw = ew_info(e, n_line)
    sg = 1 if side == "n" else -1
    return e, y + sg * (hw + setback + depth / 2), ("s" if side == "n" else "n")


def face_between(ns, a, b, division, side, frac, depth):
    """A block face of a N-S street between cross streets a and b, `frac` of the way from a."""
    pa, pb = corner(ns, a, division), corner(ns, b, division)
    e = pa[0] + frac * (pb[0] - pa[0]); n = pa[1] + frac * (pb[1] - pa[1])
    return on_ns(e, n, side, depth)


def face_between_ew(ew, a, b, division, side, frac, depth):
    pa, pb = corner(a, ew, division), corner(b, ew, division)
    e = pa[0] + frac * (pb[0] - pa[0]); n = pa[1] + frac * (pb[1] - pa[1])
    return on_ew(e, n, side, depth)


def at_corner(ns, ew, division, corner_, width, depth, front):
    """A corner building, `front` (n|s|e|w) the street its front looks onto."""
    e0, n0 = corner(ns, ew, division)
    xs, hw_ns, _ = ns_info(e0, n0)
    ys, hw_ew = ew_info(e0, n0)
    se = 1 if "e" in corner_ else -1
    sn = 1 if "n" in corner_ else -1
    ext_e = width if front in "ns" else depth
    ext_n = depth if front in "ns" else width
    return xs + se * (hw_ns + 0.6 + ext_e / 2), ys + sn * (hw_ew + 0.6 + ext_n / 2), front


def grid_on_ew(ew, gx, division, side, depth):
    """On an E-W street at a modern grid x (a 1909 new number), on `side`."""
    prefix = "West " if division == "w" else ""
    n_guess = PLAN.interp_y(B.GRID_Y.get(B.short(ew), 0), gx) if B.short(ew) in B.GRID_Y else None
    e = n = None
    n = n_guess if n_guess is not None else 0.0
    for _ in range(3):
        e = PLAN.interp_x(gx, n)
        nn, _k = PLAN.ew_n(ew, e, prefix)
        if nn is None:
            raise SystemExit(f"{ew}: no line near e {e:.0f}")
        n = nn
    return on_ew(e, n, side, depth)


def grid_on_ns(ns, gy, division, side, depth):
    prefix = "North " if division == "n" else "South "
    e = 0.0
    n = PLAN.interp_y(gy, e)
    for _ in range(3):
        ee, _k = PLAN.ns_e(ns, n, prefix)
        if ee is None:
            raise SystemExit(f"{ns}: no line near n {n:.0f}")
        e = ee
        n = PLAN.interp_y(gy, e)
    return on_ns(e, n, side, depth)


def polyline(name):
    return [(s["a"], s["b"]) for s in PLAN.doc["streets"] if s["name"] == name]


def cross(name_a, name_b, near):
    """Where two named (diagonal) streets cross, the crossing nearest `near`."""
    best = None
    for a0, a1 in polyline(name_a):
        for b0, b1 in polyline(name_b):
            d = (a1[0] - a0[0]) * (b1[1] - b0[1]) - (a1[1] - a0[1]) * (b1[0] - b0[0])
            if abs(d) < 1e-9:
                continue
            t = ((b0[0] - a0[0]) * (b1[1] - b0[1]) - (b0[1] - a0[1]) * (b1[0] - b0[0])) / d
            u = ((b0[0] - a0[0]) * (a1[1] - a0[1]) - (b0[1] - a0[1]) * (a1[0] - a0[0])) / d
            if -0.02 <= t <= 1.02 and -0.02 <= u <= 1.02:
                p = (a0[0] + t * (a1[0] - a0[0]), a0[1] + t * (a1[1] - a0[1]))
                dd = math.hypot(p[0] - near[0], p[1] - near[1])
                if best is None or dd < best[0]:
                    best = (dd, p)
    if best is None:
        raise SystemExit(f"{name_a} does not cross {name_b}")
    return best[1]


def along(name, start, metres, toward):
    """A point `metres` along the named street from `start`, heading toward `toward`; and the
    street's half width there and its bearing."""
    segs = polyline(name)
    # the segment through start
    best = min(segs, key=lambda s: B.seg_dist(start, s[0], s[1]))
    a, b = best
    ux, uy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(ux, uy); ux /= L; uy /= L
    if (toward[0] - start[0]) * ux + (toward[1] - start[1]) * uy < 0:
        ux, uy = -ux, -uy
    p = (start[0] + ux * metres, start[1] + uy * metres)
    w = next(s for s in PLAN.doc["streets"] if s["name"] == name and [s["a"], s["b"]] == [a, b])
    return p, (ux, uy), w["width_m"] / 2 + w.get("walk_m", 0)


def on_diagonal(name, start, metres, toward, side_sign, depth, setback=0.6):
    """Centre of a building on a diagonal street: side_sign +1 to the right of travel."""
    p, (ux, uy), hw = along(name, start, metres, toward)
    rx, ry = uy, -ux                    # right of travel
    off = hw + setback + depth / 2
    c = (p[0] + side_sign * rx * off, p[1] + side_sign * ry * off)
    # the front looks back to the street: bearing of (-right*side)
    fx, fy = -side_sign * rx, -side_sign * ry
    facing = math.degrees(math.atan2(fx, fy)) % 360
    return c[0], c[1], facing


def on_ew_line(e, n_line, hw, side, depth, setback=0.6):
    """On an E-W street the plan does not draw at this e (a block past its drawn end), on the
    line's own n, with the street's half-width to the building line as given."""
    sg = 1 if side == "n" else -1
    return e, n_line + sg * (hw + setback + depth / 2), ("s" if side == "n" else "n")


def corner_lines(e_guess, n_guess, corner_, width, depth, front, reach=75):
    """A corner building at the crossing of the plan's nearest drawn lines (named or the
    reconstructed grid's) to a guessed point: for corners the plan draws without names."""
    xs, hw_ns, _ = PLAN.snap_ns(e_guess, n_guess, reach) or (None, None, None)
    ys, hw_ew = PLAN.snap_ew(e_guess, n_guess, reach) or (None, None)
    if xs is None or ys is None:
        raise SystemExit(f"no lines near {e_guess:.0f},{n_guess:.0f}")
    se = 1 if "e" in corner_ else -1
    sn = 1 if "n" in corner_ else -1
    ext_e = width if front in "ns" else depth
    ext_n = depth if front in "ns" else width
    return xs + se * (hw_ns + 0.6 + ext_e / 2), ys + sn * (hw_ew + 0.6 + ext_n / 2), front


def on_street_at_n(name, n, side_sign, depth, toward_dn=-1.0):
    """On a diagonal street (Cottage Grove Avenue) where it passes n: side_sign +1 to the right
    of travel, travel heading toward decreasing n when toward_dn < 0."""
    for a, b in polyline(name):
        lo, hi = sorted((a[1], b[1]))
        if lo <= n <= hi:
            t = (n - a[1]) / (b[1] - a[1])
            p = (a[0] + t * (b[0] - a[0]), n)
            far = a if (a[1] - b[1]) * toward_dn > 0 else b
            return on_diagonal(name, p, 0.0, far, side_sign, depth)
    raise SystemExit(f"{name} does not pass n {n:.0f}")
