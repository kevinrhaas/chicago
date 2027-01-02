"""Applied stonework, brickwork and iron read off one house's picture, for parts no kit draws.

TICKET T-4953 (the image gate on sherman_house_2100_prairie). The K kits build a house from
variants that many houses share. 2100 Prairie's photograph shows parts that none of them has: a
gable whose rakes flare at their feet, a pavilion faced in stone and brick by turns, sloped hoods
over basement lights, a low fence of arched iron between stone piers. A record lays them as
`applied_work`, a list of pieces. Each piece has an `id`, the `part` it belongs to, a `face` that
sets its frame, a material slot, and one solid:

  boxes    [[s0, s1, y0, y1, d0, d1], ...]
  prism    {outline: [[s, y], ...], holes: [[[s, y], ...], ...], d: [d0, d1]}
  extrude  {section: [[d, y], ...], s: [s0, s1]}      a moulding or a weathering along the face
  lathe    {at: [s, d], profile: [[r, y], ...], sides, turn_deg}
  light    {s: [s0, s1], y: [y0, y1], d, rows, blind, frame_m, frame} a sash window: its frame
           0.06 m wide in the house's own sash paint unless the record says otherwise
  fence    {s: [s0, s1], y: [y0, y1], panel_m, band_m} iron panels: arched bars over a band of rings
  mesh     {pts: [[s, y, d], ...], faces: [[i, j, k, ...], ...]} flat faces, each wound
           anticlockwise as it is seen: a roof's slopes, a swept moulding
  clear    [[u0, u1, v0, v1, y0, y1], ...] no fabric of its own: inside these boxes of the
           footprint frame the kits' faces are left out, and this record's pieces stand instead

`repeat` {n, s_m} lays a piece n times, each s_m along the face from the last.

s runs along the face, y is metres over grade, d is metres out of it. A face is `front` (s from
the south corner) or {from: [u, v], to: [u, v]} in the footprint frame, its s running from the
one point to the other as seen from outside, left to right. `out_m` moves a face out.

The pieces stand on or before what the kits built, unless a `clear` takes that away. The record
states what each was read from, and docs/LIBERTIES.md what was not.
"""

from __future__ import annotations

import math

SOLIDS = ("boxes", "prism", "extrude", "lathe", "light", "fence", "mesh", "clear")
KEYS = {"id", "part", "face", "out_m", "mat", "repeat", *SOLIDS}
#: slots outside the envelope's materials: these parts stand proud of the walls it reads
SLOTS = ("dress_stone", "carved_trim", "bay_brick", "iron", "dormer_stone", "chimney_pot", "bay_slate", "bay_stone", "mansard_slate", "slate_covering", "k04_zinc_sheet", "backing")


class ParamError(ValueError):
    pass


def resolve(spec, *, depth: float, width: float, top: float = 24.0) -> tuple:
    """The record's `applied_work`, checked: known keys, one solid a piece, inside the lot."""
    if not isinstance(spec, list):
        raise ParamError("applied_work is a list of pieces")
    out, seen = [], set()
    for j, q in enumerate(spec):
        what = f"applied_work[{j}]"
        if not isinstance(q, dict) or not {"id", "part", "face"} <= set(q) <= KEYS:
            raise ParamError(f"{what} takes {sorted(KEYS)}")
        kinds = [k for k in SOLIDS if k in q]
        if len(kinds) != 1 or q["id"] in seen:
            raise ParamError(f"{what} ({q['id']}): one solid and an id of its own")
        seen.add(q["id"])
        if kinds[0] not in ("light", "clear") and q.get("mat") not in SLOTS:
            raise ParamError(f"{what} ({q['id']}): mat is one of {SLOTS}")
        if "clear" in q:
            for b in q["clear"]:
                if len(b) != 6 or not all(lo < hi for lo, hi in zip(b[::2], b[1::2])):
                    raise ParamError(f"{what} ({q['id']}): a clear box runs low to high in u, v and y: {b}")
            out.append(q)
            continue
        O, R, N = frame_of(q["face"], float(q.get("out_m", 0.0)), depth)
        rep = q.get("repeat", {"n": 1, "s_m": 0.0})
        if set(rep) != {"n", "s_m"} or not 1 <= rep["n"] <= 200:
            raise ParamError(f"{what} ({q['id']}): repeat takes n (1-200) and s_m")
        for s, y, d in ((s + k * rep["s_m"], y, d) for s, y, d in _points(q) for k in (0, rep["n"] - 1)):
            u, v = O[0] + R[0] * s + N[0] * d, -(O[2] + R[2] * s + N[2] * d)
            if not (-1.0 <= u <= depth + 9.0 and -9.0 <= v <= width + 3.0 and -0.2 <= y <= top):
                raise ParamError(f"{what} ({q['id']}) leaves the lot at u {u:.2f}, v {v:.2f}, {y:.2f} m")
        out.append(q)
    return tuple(out)


def _points(q):
    if "boxes" in q:
        for s0, s1, y0, y1, d0, d1 in q["boxes"]:
            if not (s0 < s1 and y0 < y1 and d0 < d1):
                raise ParamError(f"{q['id']}: a box runs low to high: {[s0, s1, y0, y1, d0, d1]}")
            yield from ((s0, y0, d0), (s1, y1, d1))
    elif "prism" in q:
        d0, d1 = q["prism"]["d"]
        for s, y in q["prism"]["outline"]:
            yield from ((s, y, d0), (s, y, d1))
    elif "extrude" in q:
        for s in q["extrude"]["s"]:
            yield from ((s, y, d) for d, y in q["extrude"]["section"])
    elif "lathe" in q:
        s, d = q["lathe"]["at"]
        yield from ((s, y, d) for _, y in q["lathe"]["profile"])
    elif "fence" in q:
        g = q["fence"]
        if not (g["s"][0] < g["s"][1] and g["y"][0] + g["band_m"] + 0.2 < g["y"][1] and 0.3 <= g["panel_m"] <= 2.0):
            raise ParamError(f"{q['id']}: a fence runs s0-s1 and y0-y1, its panels 0.3-2.0 m over a ring band")
        yield from ((s, y, 0.0) for s in g["s"] for y in g["y"])
    elif "mesh" in q:
        n = len(q["mesh"]["pts"])
        if any(len(f) < 3 or not all(0 <= i < n for i in f) for f in q["mesh"]["faces"]):
            raise ParamError(f"{q['id']}: a mesh face names three or more of its points")
        yield from (tuple(p) for p in q["mesh"]["pts"])
    else:
        L = q["light"]
        yield from ((s, y, L["d"]) for s in L["s"] for y in L["y"])


def fence_parts(g) -> tuple[list, list]:
    """An iron fence's (boxes, prisms): posts and three rails, two quarter arches a panel
    springing from its posts to meet under the top rail, and small rings along the foot band."""
    (a, b), (y0, y1), band = g["s"], g["y"], g["band_m"]
    n = max(1, round((b - a) / g["panel_m"]))
    p = (b - a) / n
    boxes = [(a, b, y1 - 0.03, y1, -0.02, 0.02), (a, b, y0 + 0.05, y0 + 0.075, -0.012, 0.012),
             (a, b, y0 + band, y0 + band + 0.025, -0.012, 0.012)]
    boxes += [(a + i * p - 0.018, a + i * p + 0.018, y0, y1 + 0.06, -0.018, 0.018) for i in range(n + 1)]
    ring = lambda c, y, r: [(c + r * math.cos(math.pi * k / 4), y + r * math.sin(math.pi * k / 4)) for k in range(8)]
    prisms, foot, rise = [], y0 + band + 0.03, y1 - y0 - band - 0.06
    for i in range(n):
        for sign, c in ((1, a + i * p), (-1, a + (i + 1) * p)):
            arc = [(c + sign * p / 2 * (1 - math.cos(math.pi * k / 12)), foot + rise * math.sin(math.pi * k / 12))
                   for k in range(7)]
            prisms.append(([(s - sign * 0.009, y + 0.009) for s, y in arc]
                           + [(s + sign * 0.009, y - 0.009) for s, y in arc[::-1]], []))
        m = max(2, round(p / 0.15))
        for k in range(m):
            c, y = a + (i + (k + 0.5) / m) * p, y0 + (0.075 + band) / 2
            prisms.append((ring(c, y, 0.052), [ring(c, y, 0.034)]))
    return boxes, prisms


def _newell(pts):
    """A polygon's unit normal by its own winding, or None where it has no area."""
    n = [0.0, 0.0, 0.0]
    for p, q in zip(pts, pts[1:] + pts[:1]):
        for j in range(3):
            k, m = (j + 1) % 3, (j + 2) % 3
            n[j] += (p[k] - q[k]) * (p[m] + q[m])
    ln = math.sqrt(sum(x * x for x in n))
    return None if ln < 1e-9 else tuple(x / ln for x in n)


def _flat(pts) -> bool:
    n = _newell(pts)
    return n is not None and all(abs(sum(n[j] * (p[j] - pts[0][j]) for j in range(3))) < 1e-3 for p in pts)


def frame_of(face, out: float, depth: float):
    """(origin, along, outward) in the model's axes: +x is u, -z is v."""
    if face == "front":
        O, R = (depth, 0.0, 0.0), (0.0, 0.0, -1.0)
    elif isinstance(face, dict) and set(face) == {"from", "to"}:
        (u0, v0), (u1, v1) = face["from"], face["to"]
        ln = math.hypot(u1 - u0, v1 - v0)
        if ln < 1e-6:
            raise ParamError(f"a face runs from one point to another: {face}")
        O, R = (u0, 0.0, -v0), ((u1 - u0) / ln, 0.0, -(v1 - v0) / ln)
    else:
        raise ParamError(f"face {face!r}: front, or {{from, to}}")
    N = (-R[2], 0.0, R[0])                       # R x up
    return tuple(o + out * n for o, n in zip(O, N)), R, N


def _clear(a, boxes, laid):
    """Leave out of every slot the faces the kits laid inside `boxes`, and the points only they
    used. `laid` gives the run of each slot's index list that the record's own pieces wrote."""
    def inside(x, y, z):
        return any(b[0] <= x <= b[1] and b[2] <= -z <= b[3] and b[4] <= y <= b[5] for b in boxes)
    for name, pr in a.prims.items():
        lo, hi = laid.get(name, (0, 0))
        keep = []
        for i in range(0, len(pr.idx), 3):
            tri = pr.idx[i:i + 3]
            if lo <= i < hi or not inside(*(sum(pr.pos[k][j] for k in tri) / 3 for j in range(3))):
                keep += tri
        new = {}
        for k in keep:
            new.setdefault(k, len(new))
        for what in ("pos", "nrm", "uv", "conf", "tone"):
            have = getattr(pr, what)
            getattr(pr, what)[:] = [have[k] for k in new]
        pr.idx[:] = [new[k] for k in keep]


def dress(a, pieces, conf):
    before = {name: len(pr.idx) for name, pr in a.prims.items()}
    _lay(a, [q for q in pieces if "clear" not in q], conf)
    boxes = [b for q in pieces for b in q.get("clear", ())]
    if boxes:
        # the kits lay on after this: the build's last call is the one that may leave things out
        laid = {name: (before.get(name, 0), len(pr.idx)) for name, pr in a.prims.items()}
        last = a.condition_tones

        def clear_then_tone():
            _clear(a, boxes, laid)
            last()
        a.condition_tones = clear_then_tone


def _lay(a, pieces, conf):
    from .k01_frontage import Y, _add, _mul, _unit, _cross
    from .k09_trim import area2, triangulate
    D = a.p.depth_m
    for q, k0 in ((q, k) for q in pieces for k in range(q.get("repeat", {}).get("n", 1))):
        O, R, N = frame_of(q["face"], float(q.get("out_m", 0.0)), D)
        O = _add(O, _mul(R, k0 * q.get("repeat", {}).get("s_m", 0.0)))
        at = lambda s, y, d: _add(_add(_add(O, _mul(R, s)), _mul(Y, y)), _mul(N, d))
        seed = a.instance(f"k01.applied.{q['part']}", "applied", {"piece": q["id"]}, {"at": at(*next(iter(_points(q))))})

        def face(mat, pts, n):
            """One plane polygon, its fabric laid level on an upright face, along R on a flat one."""
            au = R if abs(n[1]) > 0.9 else _unit(_cross(Y, n))
            av = N if abs(n[1]) > 0.9 else _unit(_cross(n, au))
            a.prim(mat).face(pts, n, a.basis(mat, O, au, av, seed), conf)

        def box(mat, s0, s1, y0, y1, d0, d1):
            P = lambda i: at((s0, s1)[i & 1], (y0, y1)[i >> 1 & 1], (d0, d1)[i >> 2 & 1])
            for idx, n in (((4, 5, 7, 6), N), ((0, 1, 3, 2), _mul(N, -1)), ((0, 2, 6, 4), _mul(R, -1)),
                           ((1, 3, 7, 5), R), ((2, 3, 7, 6), Y), ((0, 1, 5, 4), _mul(Y, -1))):
                face(mat, [P(i) for i in idx], n)

        def edges(ring, out_sign):
            """Each edge of a closed ring of 2D points, with its outward normal."""
            m = len(ring)
            for i in range(m):
                p0, p1 = ring[i], ring[(i + 1) % m]
                dx, dy = p1[0] - p0[0], p1[1] - p0[1]
                if math.hypot(dx, dy) > 1e-9:
                    yield p0, p1, (dy * out_sign, -dx * out_sign)

        def prism(outer, holes, d0, d1):
            pts = outer + [p for h in holes for p in h]
            for tri in triangulate(outer, holes):
                face(q["mat"], [at(*pts[i], d1) for i in tri], N)
                face(q["mat"], [at(*pts[i], d0) for i in tri], _mul(N, -1))
            for ring, sign in [(outer, 1.0)] + [(h, -1.0) for h in holes]:
                turn = sign if area2(ring) > 0 else -sign
                for p0, p1, (nx, ny) in edges(ring, turn):
                    n = _unit(_add(_mul(R, nx), _mul(Y, ny)))
                    face(q["mat"], [at(*p0, d0), at(*p1, d0), at(*p1, d1), at(*p0, d1)], n)

        if "boxes" in q:
            for b in q["boxes"]:
                box(q["mat"], *b)
        elif "prism" in q:
            g = q["prism"]
            prism([tuple(p) for p in g["outline"]], [[tuple(p) for p in h] for h in g.get("holes", ())], *g["d"])
        elif "fence" in q:
            boxes, bars = fence_parts(q["fence"])
            for b in boxes:
                box(q["mat"], *b)
            for outer, holes in bars:
                prism(outer, holes, -0.009, 0.009)
        elif "mesh" in q:
            P = [at(*p) for p in q["mesh"]["pts"]]
            for f in q["mesh"]["faces"]:
                for tri in ([f] if _flat([P[i] for i in f]) else [[f[0], f[i], f[i + 1]] for i in range(1, len(f) - 1)]):
                    n = _newell([P[i] for i in tri])
                    if n is not None:
                        face(q["mat"], [P[i] for i in tri], n)
        elif "extrude" in q:
            sec, (s0, s1) = [tuple(p) for p in q["extrude"]["section"]], q["extrude"]["s"]
            turn = 1.0 if area2(sec) > 0 else -1.0
            for p0, p1, (nx, ny) in edges(sec, turn):
                n = _unit(_add(_mul(N, nx), _mul(Y, ny)))
                face(q["mat"], [at(s0, p0[1], p0[0]), at(s1, p0[1], p0[0]), at(s1, p1[1], p1[0]), at(s0, p1[1], p1[0])], n)
            for tri in triangulate(sec):
                for s, n in ((s0, _mul(R, -1)), (s1, R)):
                    face(q["mat"], [at(s, sec[i][1], sec[i][0]) for i in tri], n)
        elif "lathe" in q:
            g = q["lathe"]
            (s, d), m, t0 = g["at"], int(g["sides"]), math.radians(g.get("turn_deg", 0.0))
            P = lambda r, y, k: at(s + r * math.cos(t0 + 2 * math.pi * k / m), y, d + r * math.sin(t0 + 2 * math.pi * k / m))
            for (r0, y0), (r1, y1) in zip(g["profile"], g["profile"][1:]):
                for k in range(m):
                    am = t0 + 2 * math.pi * (k + 0.5) / m
                    rad = _add(_mul(R, math.cos(am)), _mul(N, math.sin(am)))
                    n = _unit(_add(_mul(rad, (y1 - y0) or 1e-9), _mul(Y, (r0 - r1) * math.cos(math.pi / m))))
                    quad = [P(r0, y0, k), P(r0, y0, k + 1), P(r1, y1, k + 1), P(r1, y1, k)]
                    quad = quad[:2] + quad[2:3] if r1 < 1e-9 else quad[1:] if r0 < 1e-9 else quad
                    face(q["mat"], quad, n)
        else:
            L = q["light"]
            (s0, s1), (y0, y1), d = L["s"], L["y"], L["d"]
            f, rows, fr = L.get("frame_m", 0.06), L.get("rows", 2), L.get("frame", "sash")
            box(fr, s0, s0 + f, y0, y1, d, d + 0.05)
            box(fr, s1 - f, s1, y0, y1, d, d + 0.05)
            for k in range(rows + 1):
                y = y0 + (y1 - y0 - f) * k / rows
                box(fr, s0 + f, s1 - f, y, y + f, d, d + 0.05)
            quad = lambda ya, yb, dd: [at(s0 + f, ya, dd), at(s1 - f, ya, dd), at(s1 - f, yb, dd), at(s0 + f, yb, dd)]
            face("backing", quad(y0 + f, y1 - f, d + 0.004), N)
            if L.get("blind"):
                face("blind", quad(y1 - f - L["blind"] * (y1 - y0), y1 - f, d + 0.012), N)
            face("glass", quad(y0 + f, y1 - f, d + 0.03), N)
