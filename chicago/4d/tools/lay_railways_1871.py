#!/usr/bin/env python3
"""lay_railways_1871.py — the 1871 city's steam railways as real track (T-3944).

The owner, 2026-12-01: "the train lines seem not great and there are not trains ... make 1871
perfect". Until T-3944 the lines were flat ribbons in rail.glb (generators/city_1871_emit.py) and
dark strips on the yard grounds (data/landmarks/research.json `tracks`).

This lays every track as a centreline the 1904 renderer (renderers/web/js/railway.js) draws with
ballast beds, hewn ties and iron rail, and that the trains (T-3945) run on:

  data/railway/1871_spec.json   AUTHORED: the lines, the yards' frames, every track as the plan
                                corridor it follows or the poses it passes through, the
                                switches (a track that branches off another), the depots'
                                sheds and the turntable.
  data/context/1871/plan.json   the 1870 plan's railway corridors (Mitchell), read as-is
  data/terrain/epochs/e1871_prefire/heightfield.*   where a track is over water: a deck
  data/railway/1871.json        GENERATED (this file's output)

A track is built from poses (a point and a heading): between two poses a cubic curve that leaves
the first along its heading and meets the second along its own, so a branch leaves its parent
tangent, as a switch's points do, and bends onto its own line. A plan corridor is the plan's
polyline offset to one side, its corners rounded. Where a track crosses water the heightfield is
under the land grade: those stretches are a `deck` (a pile trestle on the lake, a bridge on the
river) and carry no ballast.

  python3 tools/lay_railways_1871.py           write data/railway/1871.json
  python3 tools/lay_railways_1871.py --check   fail if it is stale, or if a track runs through a
                                               landmark it should not, or a switch is malformed
  python3 tools/lay_railways_1871.py --report  print clearances against the context buildings
"""
import argparse, json, math, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = ROOT / "data/railway/1871_spec.json"
PLAN = ROOT / "data/context/1871/plan.json"
HF = ROOT / "data/terrain/epochs/e1871_prefire/heightfield.json"
OUT = ROOT / "data/railway/1871.json"
GENERATOR = "tools/lay_railways_1871.py"

LAND_Y = 3.2          # the 1871 context's land grade (city_1871_emit GRADE)
STEP_M = 5.0          # vertex spacing along a track (curves are cut finer)


# --------------------------------------------------------------------------- terrain

class Field:
    def __init__(self):
        m = json.loads(HF.read_text())
        raw = (HF.parent / m["bin"]).read_bytes()
        import array
        a = array.array("h"); a.frombytes(raw)
        if sys.byteorder != "little":
            a.byteswap()
        self.m, self.h, self.scale = m, a, m["scale"]
        self.cols, self.rows, self.cell = m["cols"], m["rows"], m["cell_m"]

    def at(self, e, n):
        m = self.m
        x = (e - m["origin_e"]) / self.cell; y = (n - m["origin_n"]) / self.cell
        i = max(0, min(self.cols - 2, math.floor(x))); j = max(0, min(self.rows - 2, math.floor(y)))
        fx = min(1, max(0, x - i)); fy = min(1, max(0, y - j))
        H = lambda ii, jj: self.h[jj * self.cols + ii] * self.scale
        return (H(i, j) * (1 - fx) + H(i + 1, j) * fx) * (1 - fy) + (H(i, j + 1) * (1 - fx) + H(i + 1, j + 1) * fx) * fy


# --------------------------------------------------------------------------- geometry

def unit(dx, dn):
    L = math.hypot(dx, dn) or 1.0
    return dx / L, dn / L


def heading_vec(deg):
    r = math.radians(deg)
    return math.sin(r), math.cos(r)


def bezier(p0, t0, p1, t1, step=2.5):
    d = math.dist(p0, p1)
    if d < 1e-6:
        return [list(p0)]
    # straight when both headings lie along the chord
    cu = unit(p1[0] - p0[0], p1[1] - p0[1])
    if abs(t0[0] * cu[1] - t0[1] * cu[0]) < 1e-4 and abs(t1[0] * cu[1] - t1[1] * cu[0]) < 1e-4 and t0[0] * cu[0] + t0[1] * cu[1] > 0:
        k = max(1, math.ceil(d / 5.0))
        return [[p0[0] + (p1[0] - p0[0]) * i / k, p0[1] + (p1[1] - p0[1]) * i / k] for i in range(k + 1)]
    h = d * 0.38
    c0 = (p0[0] + t0[0] * h, p0[1] + t0[1] * h); c1 = (p1[0] - t1[0] * h, p1[1] - t1[1] * h)
    k = max(4, math.ceil(d * 1.1 / step))
    out = []
    for i in range(k + 1):
        t = i / k; s = 1 - t
        out.append([s ** 3 * p0[0] + 3 * s * s * t * c0[0] + 3 * s * t * t * c1[0] + t ** 3 * p1[0],
                    s ** 3 * p0[1] + 3 * s * s * t * c0[1] + 3 * s * t * t * c1[1] + t ** 3 * p1[1]])
    return out


def offset_poly(pts, off):
    """The polyline moved `off` metres to its right (east of a northward run), mitred."""
    out = []
    for i, p in enumerate(pts):
        a = pts[max(0, i - 1)]; b = pts[min(len(pts) - 1, i + 1)]
        if i == 0:
            a = p
        if i == len(pts) - 1:
            b = p
        d0 = unit(p[0] - a[0], p[1] - a[1]) if a != p else None
        d1 = unit(b[0] - p[0], b[1] - p[1]) if b != p else None
        d0 = d0 or d1; d1 = d1 or d0
        n0 = (d0[1], -d0[0]); n1 = (d1[1], -d1[0])
        nx, nn = unit(n0[0] + n1[0], n0[1] + n1[1])
        cos = max(0.5, nx * n0[0] + nn * n0[1])
        out.append([p[0] + nx * off / cos, p[1] + nn * off / cos])
    return out


def fillet(pts, radius):
    """Round each interior corner with an arc of `radius` (shrunk where the legs are short)."""
    if len(pts) < 3 or radius <= 0:
        return [list(p) for p in pts]
    out = [list(pts[0])]
    for i in range(1, len(pts) - 1):
        a, b, c = pts[i - 1], pts[i], pts[i + 1]
        d0 = unit(b[0] - a[0], b[1] - a[1]); d1 = unit(c[0] - b[0], c[1] - b[1])
        turn = math.acos(max(-1, min(1, d0[0] * d1[0] + d0[1] * d1[1])))
        if turn < 1e-3:
            out.append(list(b)); continue
        t = radius * math.tan(turn / 2)
        t = min(t, 0.45 * math.dist(a, b), 0.45 * math.dist(b, c))
        p0 = (b[0] - d0[0] * t, b[1] - d0[1] * t); p1 = (b[0] + d1[0] * t, b[1] + d1[1] * t)
        arc = bezier(p0, d0, p1, d1, 2.0)
        out.extend(arc)
    out.append(list(pts[-1]))
    return out


def resample(pts, step=STEP_M):
    """Vertices no more than `step` apart, keeping every given vertex's place along the line."""
    out = [list(pts[0])]
    for a, b in zip(pts, pts[1:]):
        L = math.dist(a, b)
        if L < 0.05:
            continue
        k = max(1, math.ceil(L / step))
        for i in range(1, k + 1):
            out.append([a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k])
    return out


def cumulative(pts):
    s = [0.0]
    for a, b in zip(pts, pts[1:]):
        s.append(s[-1] + math.dist(a, b))
    return s


def point_at(pts, cum, s):
    s = max(0.0, min(cum[-1], s))
    lo, hi = 0, len(cum) - 1
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if cum[mid] <= s: lo = mid
        else: hi = mid
    seg = max(cum[hi] - cum[lo], 1e-9); f = (s - cum[lo]) / seg
    a, b = pts[lo], pts[hi]
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], unit(b[0] - a[0], b[1] - a[1])


def nearest_s(pts, cum, p):
    best = (1e18, 0.0)
    for i, (a, b) in enumerate(zip(pts, pts[1:])):
        dx, dn = b[0] - a[0], b[1] - a[1]; L2 = dx * dx + dn * dn or 1e-9
        f = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dn) / L2))
        d = math.hypot(p[0] - a[0] - dx * f, p[1] - a[1] - dn * f)
        if d < best[0]:
            best = (d, cum[i] + f * math.sqrt(L2))
    return best[1], best[0]


def clip_by(pts, key, lo=-1e18, hi=1e18):
    """The polyline cut to lo <= coord <= hi (coord = e or n), its first run inside."""
    idx = 0 if key == "e" else 1
    out = []
    for a, b in zip(pts, pts[1:]):
        ia = lo <= a[idx] <= hi; ib = lo <= b[idx] <= hi
        def cut(p, q, v):
            t = (v - p[idx]) / ((q[idx] - p[idx]) or 1e-9)
            return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
        if ia and not out:
            out.append(list(a))
        if ia and ib:
            out.append(list(b))
        elif ia and not ib:
            out.append(cut(a, b, hi if b[idx] > hi else lo)); break
        elif ib and not ia:
            out.append(cut(a, b, lo if a[idx] < lo else hi)); out.append(list(b))
    return out


def avoid_water(line, field, opt):
    """A plan corridor read across the river by the map's registration (the North Branch line
    runs in the channel for some hundreds of metres) is moved sideways onto the nearer bank:
    each wet station is shifted to the smallest offset whose cross-section is all land, and the
    shifts are eased along the line so the track bends gently round the bank."""
    clear = opt.get("clear_m", 9.0); ease = int(opt.get("ease_m", 120) / 5)
    pts = resample(line, 5.0)
    lo, hi = opt.get("only_n", [-1e9, 1e9])
    def dry(p, d):
        if not lo <= p[1] <= hi:
            return True
        return all(field.at(p[0] + d[1] * k, p[1] - d[0] * k) >= 3.0 for k in (-clear, -clear / 2, 0, clear / 2, clear))
    shifts = []
    for i, p in enumerate(pts):
        a = pts[max(0, i - 1)]; b = pts[min(len(pts) - 1, i + 1)]
        d = unit(b[0] - a[0], b[1] - a[1])
        if dry(p, d):
            shifts.append(0.0); continue
        best = 0.0
        for k in range(1, 60):
            hit = None
            for sgn in (1, -1):
                off = sgn * k * 2.0
                if dry([p[0] + d[1] * off, p[1] - d[0] * off], d):
                    hit = off; break
            if hit is not None:
                best = hit; break
        shifts.append(best)
    n = len(pts)
    dil = []
    for i in range(n):
        w = [shifts[j] for j in range(max(0, i - ease), min(n, i + ease + 1)) if shifts[j]]
        dil.append(max(w, key=abs) if w else 0.0)
    out = []
    for i, p in enumerate(pts):
        num = den = 0.0
        for j in range(max(0, i - ease), min(n, i + ease + 1)):
            wgt = ease + 1 - abs(i - j); num += dil[j] * wgt; den += wgt
        off = num / den if den else 0.0
        if shifts[i]:
            off = shifts[i] if abs(shifts[i]) > abs(off) else off
        a = pts[max(0, i - 1)]; b = pts[min(n - 1, i + 1)]
        d = unit(b[0] - a[0], b[1] - a[1])
        out.append([p[0] + d[1] * off, p[1] - d[0] * off])
    # thin back to every fourth station: the fillet rounds what is left
    return out[::4] + ([out[-1]] if (n - 1) % 4 else [])


# --------------------------------------------------------------------------- frames

class Frame:
    def __init__(self, origin, bearing):
        self.o = origin; self.a = heading_vec(bearing); self.n = (self.a[1], -self.a[0]); self.bearing = bearing

    def world(self, u, v):
        return [self.o[0] + self.a[0] * u + self.n[0] * v, self.o[1] + self.a[1] * u + self.n[1] * v]

    def uv(self, p):
        d = (p[0] - self.o[0], p[1] - self.o[1])
        return d[0] * self.a[0] + d[1] * self.a[1], d[0] * self.n[0] + d[1] * self.n[1]


# --------------------------------------------------------------------------- build


# --------------------------------------------------------------------------- the lake edge

def crib_edges(ce, field):
    """The railway's made ground against the lake (the owner's 2026-12-01 note: the edge fell
    into the water as a raw slope). The heightfield's bank is traced as its mid-height contour
    inside `box`; each station along it gets the line where the bank is under water (`face`, the
    crib's outer face) and the line where the ground is at grade (`inner`, where its top meets the
    yard). railway-decks.js stands the crib between them: its top level with the yard, its face
    sheer from below the water to the cap."""
    m = field.m; cell = field.cell
    e0, e1, n0, n1 = ce["box"]
    lvl = ce.get("level_m", 1.6)
    i0 = math.floor((e0 - m["origin_e"]) / cell); i1 = math.ceil((e1 - m["origin_e"]) / cell)
    j0 = math.floor((n0 - m["origin_n"]) / cell); j1 = math.ceil((n1 - m["origin_n"]) / cell)
    H = lambda i, j: field.h[j * field.cols + i] * field.scale
    P = lambda i, j: (m["origin_e"] + i * cell, m["origin_n"] + j * cell)
    def cut(a, b):
        (ia, ja), (ib, jb) = a, b
        ha, hb = H(ia, ja), H(ib, jb)
        f = (lvl - ha) / (hb - ha)
        pa, pb = P(ia, ja), P(ib, jb)
        return (round(pa[0] + (pb[0] - pa[0]) * f, 3), round(pa[1] + (pb[1] - pa[1]) * f, 3))
    segs = []
    for j in range(j0, j1):
        for i in range(i0, i1):
            c = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            edges = [(c[k], c[(k + 1) % 4]) for k in range(4)]
            hits = [cut(a, b) for a, b in edges if (H(*a) >= lvl) != (H(*b) >= lvl)]
            if len(hits) == 2:
                segs.append(tuple(hits))
            elif len(hits) == 4:          # a saddle: pair them in order round the cell
                segs.append((hits[0], hits[1])); segs.append((hits[2], hits[3]))
    # chain the cells' pieces into runs
    nbr = {}
    for a, b in segs:
        nbr.setdefault(a, []).append(b); nbr.setdefault(b, []).append(a)
    seen = set(); runs = []
    for a, b in segs:
        if (a, b) in seen or (b, a) in seen:
            continue
        run = [a, b]; seen.add((a, b))
        for end in (1, 0):
            while True:
                tip = run[-1] if end else run[0]
                prev = run[-2] if end else run[1]
                nxt = [q for q in nbr.get(tip, []) if q != prev and (tip, q) not in seen and (q, tip) not in seen]
                if not nxt:
                    break
                seen.add((tip, nxt[0]))
                if end:
                    run.append(nxt[0])
                else:
                    run.insert(0, nxt[0])
        runs.append(run)
    keep = ce.get("min_e", -1e9)
    out = []
    step = ce.get("step_m", 4.0)
    for run in runs:
        pts = [list(q) for q in run]
        # only the railway's own bank: the city's shore of the basin west of it is not its
        pieces = []; cur = []
        for q in pts:
            if q[0] >= keep and q[1] <= n1:
                cur.append(q)
            elif cur:
                pieces.append(cur); cur = []
        if cur:
            pieces.append(cur)
        for pc in pieces:
            if len(pc) < 3:
                continue
            for _ in range(3):                        # Chaikin: off the 10 m cells' corners
                sm = [pc[0]]
                for a, b in zip(pc, pc[1:]):
                    sm.append([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25])
                    sm.append([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75])
                sm.append(pc[-1]); pc = sm
            cum = cumulative(pc); L = cum[-1]
            if L < ce.get("min_run_m", 30):
                continue
            k = max(2, round(L / step) + 1)
            pc = [point_at(pc, cum, L * i / (k - 1))[0] for i in range(k)]
            if L < ce.get("min_run_m", 30):
                continue
            face = []; inner = []; outward = []
            douts = []; dins = []; norms = []
            for k, p in enumerate(pc):
                a = pc[max(0, k - 1)]; b = pc[min(len(pc) - 1, k + 1)]
                d = unit(b[0] - a[0], b[1] - a[1])
                nrm = (d[1], -d[0])                   # right of running
                if field.at(p[0] + nrm[0] * 3, p[1] + nrm[1] * 3) > field.at(p[0] - nrm[0] * 3, p[1] - nrm[1] * 3):
                    nrm = (-nrm[0], -nrm[1])          # outward is downhill
                dout = 0.0
                while dout < ce.get("reach_m", 24) and field.at(p[0] + nrm[0] * dout, p[1] + nrm[1] * dout) > ce.get("outer_below_m", -0.6):
                    dout += 0.5
                din = 0.0
                while din < ce.get("reach_m", 24) and field.at(p[0] - nrm[0] * din, p[1] - nrm[1] * din) < ce.get("inner_above_m", 3.15):
                    din += 0.5
                douts.append(dout); dins.append(din + ce.get("inner_pad_m", 1.0)); norms.append(nrm)
            # the face runs straight along the bank: its offset is the reach's largest, eased
            W = 4
            dsm = [max(douts[max(0, k - W):k + W + 1]) for k in range(len(douts))]
            dsm = [sum(dsm[max(0, k - W):k + W + 1]) / len(dsm[max(0, k - W):k + W + 1]) for k in range(len(dsm))]
            for p, nrm, do, di in zip(pc, norms, dsm, dins):
                face.append([round(p[0] + nrm[0] * do, 2), round(p[1] + nrm[1] * do, 2)])
                inner.append([round(p[0] - nrm[0] * di, 2), round(p[1] - nrm[1] * di, 2)])
                outward.append([round(nrm[0], 4), round(nrm[1], 4)])
            out.append({"face": face, "inner": inner, "outward": outward,
                        "length_m": round(cumulative(face)[-1], 1)})
    return out


def breakwater_runs(bw, byid):
    """T-4005: the Illinois Central's breakwater outside its trestle, a free-standing line of stone-filled
    timber cribs in the lake (the court's statement of the case, 146 U.S. 387 at 403: 'a breakwater east of
    its roadway'; Ruger 1868 draws it beyond the pile trestle). It is laid as two crib runs back to back, a
    face on each side and their tops meeting on its centre line `offset_m` east of the track `along`, so
    railway-decks.js draws it as it draws the made ground's edge; `top_m` is its own, below the rails."""
    t = byid[bw["along"]]
    pts = [p[:2] for p in t["centreline_local_m"]]
    lo, hi = bw["from_n"], bw["to_n"]
    cum = cumulative(pts); step = bw.get("step_m", 4.0)
    pc = [p for p in (point_at(pts, cum, i * step)[0] for i in range(int(cum[-1] // step) + 1)) if lo <= p[1] <= hi]
    if len(pc) < 3:
        return []
    half = bw["width_m"] / 2
    east = {"face": [], "inner": [], "outward": []}; west = {"face": [], "inner": [], "outward": []}
    for k, p in enumerate(pc):
        a = pc[max(0, k - 1)]; b = pc[min(len(pc) - 1, k + 1)]
        d = unit(b[0] - a[0], b[1] - a[1])
        nrm = (d[1], -d[0])
        if nrm[0] < 0:
            nrm = (-nrm[0], -nrm[1])                  # east, to the lake
        c = (p[0] + nrm[0] * bw["offset_m"], p[1] + nrm[1] * bw["offset_m"])
        for run, sgn in ((east, 1), (west, -1)):
            run["face"].append([round(c[0] + sgn * nrm[0] * half, 2), round(c[1] + sgn * nrm[1] * half, 2)])
            run["inner"].append([round(c[0], 2), round(c[1], 2)])
            run["outward"].append([round(sgn * nrm[0], 4), round(sgn * nrm[1], 4)])
    out = []
    for run in (east, west):
        out.append({**run, "length_m": round(cumulative(run["face"])[-1], 1), "top_m": bw["top_m"], "kind": "breakwater"})
    return out


def build(spec, plan, field):
    frames = {k: Frame(v["origin"], v["bearing_deg"]) for k, v in spec["frames"].items()}
    corridors = {r["id"]: r for r in plan["railways"]}
    built = {}          # id -> dict(pts, cum)
    switches = []
    problems = []

    def pose(p, prev_dir=None):
        """A pose's point and heading (unit vector or None)."""
        if "frame" in p:
            f = frames[p["frame"]]; pt = f.world(p["u"], p["v"])
            hd = f.a if p.get("heading", "frame") == "frame" else None
            if p.get("heading") == "reverse":
                hd = (-f.a[0], -f.a[1])
        else:
            pt = list(p["at"]); hd = None
        if "heading_deg" in p:
            hd = heading_vec(p["heading_deg"])
        return pt, hd

    def locate(parent, at):
        """s on a built track where `at` says the branch leaves it."""
        pts, cum = parent["pts"], parent["cum"]
        if "s" in at:
            return at["s"]
        if "s_from_end" in at:
            return cum[-1] - at["s_from_end"]
        if "frame" in at:
            f = frames[at["frame"]]; key = "u" if "u" in at else "v"; want = at[key]
            vals = [f.uv(p)[0 if key == "u" else 1] for p in pts]
        else:
            key = "n" if "n" in at else "e"; want = at[key]; vals = [p[1 if key == "n" else 0] for p in pts]
        for i in range(len(vals) - 1):
            if (vals[i] - want) * (vals[i + 1] - want) <= 0 and vals[i] != vals[i + 1]:
                f_ = (want - vals[i]) / (vals[i + 1] - vals[i])
                return cum[i] + f_ * (cum[i + 1] - cum[i])
        raise ValueError(f"{at} not on the parent track")

    for t in spec["tracks"]:
        tid = t["id"]
        if "plan" in t:
            line = [list(p) for p in corridors[t["plan"]]["points"]]
            if t.get("reverse"):
                line = line[::-1]
            if t.get("prepend"):
                line = [list(p) for p in t["prepend"]] + line
            if t.get("append"):
                line = line + [list(p) for p in t["append"]]
            # carried straight on past the plan's last mapped point to the city's boundary, where
            # the map's line stops short of it (the owner's rule: a line ends at the city's edge)
            for which, m in (t.get("extend_m") or {}).items():
                a, b = (line[0], line[1]) if which == "start" else (line[-1], line[-2])
                L = math.dist(a, b) or 1.0
                q = [a[0] + (a[0] - b[0]) / L * m, a[1] + (a[1] - b[1]) / L * m]
                line = [q] + line if which == "start" else line + [q]
            if t.get("avoid_water"):
                line = avoid_water(line, field, t["avoid_water"])
            line = offset_poly(line, t.get("offset_m", 0.0))
            for key in ("n", "e"):
                c = t.get("clip_" + key)
                if c:
                    line = clip_by(line, key, c[0], c[1])
            pts = fillet(line, t.get("fillet_m", 200.0))
            if "join" in t:
                tgt = built[t["join"]["track"]]
                js = locate(tgt, t["join"]["at"])
                jp, jd = point_at(tgt["pts"], tgt["cum"], js)
                if t["join"].get("against"):
                    jd = (-jd[0], -jd[1])
                # leave the corridor a little short of its end, along its own heading
                back = t["join"].get("leave_m", 0)
                if back:
                    cum0 = cumulative(pts); keep = [q for q, c in zip(pts, cum0) if c <= cum0[-1] - back]
                    pts = keep
                ed = unit(pts[-1][0] - pts[-2][0], pts[-1][1] - pts[-2][1])
                pts += bezier(pts[-1], ed, jp, jd)[1:]
            # then optional poses continuing from its end
            if t.get("then"):
                end_dir = unit(pts[-1][0] - pts[-2][0], pts[-1][1] - pts[-2][1])
                cur, cd = pts[-1], end_dir
                for p in t["then"]:
                    q, qd = pose(p)
                    qd = qd or unit(q[0] - cur[0], q[1] - cur[1])
                    pts += bezier(cur, cd, q, qd)[1:]
                    cur, cd = q, qd
        else:
            seq = []
            if "branch" in t:
                parent = built[t["branch"]["track"]]
                s = locate(parent, t["branch"]["at"])
                p, d = point_at(parent["pts"], parent["cum"], s)
                if t["branch"].get("against"):
                    d = (-d[0], -d[1])
                seq.append((p, d))
            for p in t["poses"]:
                if "du" in p:
                    f = frames[p["frame"]]
                    p = dict(p, u=f.uv(seq[-1][0])[0] + p["du"])
                seq.append(pose(p))
            if "join" in t:
                tgt = built[t["join"]["track"]]
                s = locate(tgt, t["join"]["at"])
                p, d = point_at(tgt["pts"], tgt["cum"], s)
                if t["join"].get("against"):
                    d = (-d[0], -d[1])
                seq.append((p, d))
            # headings not given: along the chord through the neighbours
            fixed = []
            for i, (p, d) in enumerate(seq):
                if d is None:
                    a = seq[max(0, i - 1)][0]; b = seq[min(len(seq) - 1, i + 1)][0]
                    d = unit(b[0] - a[0], b[1] - a[1])
                fixed.append((p, d))
            pts = [list(fixed[0][0])]
            for (p0, d0), (p1, d1) in zip(fixed, fixed[1:]):
                pts += bezier(p0, d0, p1, d1)[1:]
        pts = resample(pts)
        pts = [[round(p[0], 2), round(p[1], 2)] for p in pts]
        dedup = [pts[0]]
        for p in pts[1:]:
            if math.dist(p, dedup[-1]) > 0.05:
                dedup.append(p)
        pts = dedup
        built[tid] = {"pts": pts, "cum": cumulative(pts), "spec": t}

    # switches and joins
    for tid, b in built.items():
        t = b["spec"]
        for key, end in (("branch", "start"), ("join", "end")):
            if key not in t:
                continue
            par = built[t[key]["track"]]
            p = b["pts"][0] if end == "start" else b["pts"][-1]
            s, miss = nearest_s(par["pts"], par["cum"], p)
            if miss > 0.3:
                problems.append(f"{tid}: its {end} misses {t[key]['track']} by {miss:.2f} m")
            # which hand: the child's side of the parent a little way into the child
            q = b["pts"][min(6, len(b["pts"]) - 1)] if end == "start" else b["pts"][max(0, len(b["pts"]) - 7)]
            _, d = point_at(par["pts"], par["cum"], s)
            side = (q[0] - p[0]) * d[1] - (q[1] - p[1]) * d[0]   # >0: right of the parent's running
            switches.append({"id": f"sw_{tid}_{end}", "at": [round(p[0], 2), round(p[1], 2)],
                             "through": t[key]["track"], "through_s": round(s, 2), "diverging": tid,
                             "diverging_end": end, "hand": "right" if side > 0 else "left"})

    # decks over water, rail heights
    dk = spec["deck"]
    tracks = []
    for tid, b in built.items():
        t = b["spec"]; pts, cum = b["pts"], b["cum"]
        wet = []
        for p, s in zip(pts, cum):
            lo = min(field.at(p[0] + dx, p[1] + dn) for dx, dn in ((0, 0), (1.5, 0), (-1.5, 0), (0, 1.5), (0, -1.5)))
            wet.append(lo < dk["water_below_m"])
        ranges = []
        i = 0
        while i < len(wet):
            if wet[i]:
                j = i
                while j + 1 < len(wet) and wet[j + 1]:
                    j += 1
                ranges.append([cum[i], cum[j]]); i = j + 1
            else:
                i += 1
        merged = []
        for r in ranges:
            if merged and r[0] - merged[-1][1] < dk["merge_gap_m"]:
                merged[-1][1] = r[1]
            else:
                merged.append(list(r))
        # a short wet run whose centre never leaves the bank is the track grazing a shoulder,
        # not a crossing: it stays on the bank's ballast
        def deep(a, z):
            return any(field.at(p[0], p[1]) < dk.get("deep_below_m", 1.0)
                       for p, s in zip(pts, cum) if a <= s <= z)
        merged = [r for r in merged if r[1] - r[0] > dk.get("graze_max_m", 40.0) or deep(*r)]
        decks = []
        for a, z in merged:
            a = max(0.0, a - dk["abutment_m"]); z = min(cum[-1], z + dk["abutment_m"])
            kind = t.get("deck_kind") or ("trestle" if z - a > dk["bridge_max_m"] else "bridge")
            decks.append({"from_s": round(a, 2), "to_s": round(z, 2), "kind": kind})
        top = {"trestle": dk["trestle_top_m"], "bridge": dk["bridge_top_m"]}
        bed = []
        for s in cum:
            y = LAND_Y
            for d in decks:
                ramp = dk["ramp_m"]
                if d["from_s"] - ramp <= s <= d["to_s"] + ramp:
                    dt = top[d["kind"]] + dk["tie_on_deck_m"]
                    f = 1.0 if d["from_s"] <= s <= d["to_s"] else 1 - min(abs(s - d["from_s"]), abs(s - d["to_s"])) / ramp
                    y = max(y, LAND_Y + (dt - LAND_Y) * f)
            bed.append(round(y, 3))
        r = spec["rail"]; seat = spec["ballast"]["lift_m"] + spec["ties"]["exposed_m"]
        line = spec["lines"][t["line"]]
        rec = {"id": tid, "line": t["line"], "company": line["company"], "kind": t["kind"],
               "centreline_local_m": pts, "bed_m": bed,
               "top_of_rail_m": [round(y + seat + r["height_m"], 3) for y in bed],
               "length_m": round(cum[-1], 1), "deck": decks,
               "from": None, "to": None, "ends": [t.get("start", "joined"), t.get("end", "joined")],
               "geometry_tier": t.get("tier", "reconstructed"), "sources": t.get("sources", line["sources"])}
        if "branch" in t:
            rec["from"] = {"track": t["branch"]["track"], "s": round(nearest_s(built[t["branch"]["track"]]["pts"], built[t["branch"]["track"]]["cum"], pts[0])[0], 2)}
            rec["ends"][0] = "joined"
        if "join" in t:
            rec["to"] = {"track": t["join"]["track"], "s": round(nearest_s(built[t["join"]["track"]]["pts"], built[t["join"]["track"]]["cum"], pts[-1])[0], 2)}
            rec["ends"][1] = "joined"
        if t.get("continues_from"):
            rec["from"] = {"track": t["continues_from"], "s": round(built[t["continues_from"]]["cum"][-1], 2)}
            rec["ends"][0] = "joined"
        if t.get("note"):
            rec["note"] = t["note"]
        tracks.append(rec)

    # a continuation's parent's far end points on to it
    byid = {t["id"]: t for t in tracks}
    for t in tracks:
        if t["from"] and t["from"]["s"] >= byid[t["from"]["track"]]["length_m"] - 0.5 and byid[t["from"]["track"]]["to"] is None:
            byid[t["from"]["track"]]["to"] = {"track": t["id"], "s": 0.0}
            byid[t["from"]["track"]]["ends"][1] = "joined"
        # a track branched off another's first metre (start to start) is that one's way on
        if t["from"] and t["from"]["s"] <= 0.5 and byid[t["from"]["track"]]["from"] is None and byid[t["from"]["track"]]["ends"][0] == "joined":
            byid[t["from"]["track"]]["from"] = {"track": t["id"], "s": 0.0}
    for t in tracks:
        if t["ends"][1] == "joined" and t["to"] is None:
            problems.append(f"{t['id']}: says its end is joined but nothing continues it")

    # the right-of-way's cinders along the plan corridors (the yards draw their own ground)
    cinder_runs, verges = [], []
    row = spec["right_of_way"]
    for c in row["corridors"]:
        ids = c["tracks"]
        a = byid[ids[0]]; b = byid[ids[1]]
        pts = a["centreline_local_m"]; cum = cumulative(pts)
        half = c["half_width_m"]; vw = row["verge_m"]
        run, vl, vr = [], [], []
        s = 0.0
        def flush():
            if len(run) >= 2:
                cinder_runs.append(run[:]); verges.append({"side": "left", "stations": vl[:]}); verges.append({"side": "right", "stations": vr[:]})
            run.clear(); vl.clear(); vr.clear()
        while s <= cum[-1]:
            p, d = point_at(pts, cum, s)
            sb, _ = nearest_s(b["centreline_local_m"], cumulative(b["centreline_local_m"]), p) if False else (0, 0)
            ondeck = any(dd["from_s"] - 2 <= s <= dd["to_s"] + 2 for dd in a["deck"])
            # centre between the pair: b lies `spacing` to a's right or left
            mid = [p[0] + d[1] * c["centre_right_m"], p[1] - d[0] * c["centre_right_m"]]
            L = [mid[0] - d[1] * half, mid[1] + d[0] * half]; R = [mid[0] + d[1] * half, mid[1] - d[0] * half]
            inyard = any(lo <= s <= hi for lo, hi in c.get("skip_s", []))
            if ondeck or inyard:
                flush()
            else:
                run.append([round(v, 1) for v in L + R])
                LL = [mid[0] - d[1] * (half + vw), mid[1] + d[0] * (half + vw)]
                RR = [mid[0] + d[1] * (half + vw), mid[1] - d[0] * (half + vw)]
                vl.append([round(v, 1) for v in LL + L]); vr.append([round(v, 1) for v in R + RR])
            s += row.get("station_m", 10.0)
        flush()

    stations = spec.get("stations", [])
    for st in stations:
        for tid in st["shed_track_ids"]:
            if tid not in byid:
                problems.append(f"station {st['id']}: no track {tid}")

    doc = {"_doc": "GENERATED by tools/lay_railways_1871.py from data/railway/1871_spec.json and the 1870 plan's railway corridors (data/context/1871/plan.json); drawn by renderers/web/js/railway.js. Do not edit: edit the spec and re-run.",
           "scene": "1871", "target_date": "1871-10-08", "ticket": "T-3944", "generated_by": GENERATOR,
           "frame": "local ENU metres, data/datum.json",
           "liberty": spec["liberty"], "sources": spec["sources"],
           "zone_grid_m": spec["zone_grid_m"],
           **{k: spec[k] for k in ("gauge_m", "gauge_note", "rail", "ties", "ballast", "verges", "deck_spec") if k in spec},
           "deck_spec": spec["deck"],
           "lines": spec["lines"],
           "tracks": tracks, "switches": switches,
           "right_of_way": {"stations_doc": "Each ribbon is a run of stations [e_left, n_left, e_right, n_right] every 5 m along the corridor; cut where the track is on a deck or in a yard (whose ground landmarks.js draws).",
                            "cinder_runs": cinder_runs, "verges": verges, "tier": "reconstructed",
                            "note": row["note"]},
           "stations": stations, "turntables": spec.get("turntables", []),
           **({"crib_edge": {**{k: v for k, v in spec["crib_edge"].items() if k not in ("box", "level_m", "min_e", "reach_m", "inner_pad_m", "outer_below_m", "inner_above_m", "min_run_m")},
                             "runs": crib_edges(spec["crib_edge"], field) + (breakwater_runs(spec["breakwater"], byid) if "breakwater" in spec else [])}} if "crib_edge" in spec else {}),
           **({"breakwater": {k: v for k, v in spec["breakwater"].items() if k not in ("along", "from_n", "to_n", "step_m")}} if "breakwater" in spec else {}),
           "statistics": {"tracks": len(tracks), "track_km": round(math.fsum(t["length_m"] for t in tracks) / 1000, 2),
                          "switches": len(switches),
                          "deck_m": {k: round(math.fsum(d["to_s"] - d["from_s"] for t in tracks for d in t["deck"] if d["kind"] == k), 1) for k in ("trestle", "bridge")}}}
    return doc, problems


def clearance_report(doc, limit=3.4):
    ctx = json.loads((ROOT / "data/context/1871.json").read_text())
    lm = json.loads((ROOT / "data/landmarks/1871.json").read_text())
    segs = []
    for t in doc["tracks"]:
        P = t["centreline_local_m"]
        for a, b in zip(P, P[1:]):
            segs.append((a, b, t["id"]))
    bins = {}
    for a, b, tid in segs:
        for e in range(math.floor(min(a[0], b[0]) / 50) - 1, math.floor(max(a[0], b[0]) / 50) + 2):
            for n in range(math.floor(min(a[1], b[1]) / 50) - 1, math.floor(max(a[1], b[1]) / 50) + 2):
                bins.setdefault((e, n), []).append((a, b, tid))
    def dist(p):
        best = (1e9, None)
        for a, b, tid in bins.get((math.floor(p[0] / 50), math.floor(p[1] / 50)), []):
            dx, dn = b[0] - a[0], b[1] - a[1]; L2 = dx * dx + dn * dn or 1e-9
            f = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dn) / L2))
            d = math.hypot(p[0] - a[0] - dx * f, p[1] - a[1] - dn * f)
            if d < best[0]:
                best = (d, tid)
        return best
    hits = []
    for bdg in ctx["buildings"]:
        r = min(bdg["width_m"], bdg["depth_m"]) / 2
        d, tid = dist((bdg["e"], bdg["n"]))
        if d < r + limit - 1.0:
            hits.append(("building", bdg["id"], tid, round(d, 1)))
    for l in lm["landmarks"]:
        pts = l.get("pts") or []
        if not pts:
            continue
        # sample the footprint's inside
        cx = sum(p[0] for p in pts) / len(pts); cn = sum(p[1] for p in pts) / len(pts)
        for f in (0.0, 0.5):
            for p in pts:
                q = (cx + (p[0] - cx) * f, cn + (p[1] - cn) * f)
                d, tid = dist(q)
                if d < 1.8:
                    hits.append(("landmark", l["id"], tid, round(d, 1))); break
            else:
                continue
            break
    return hits



def gate(doc):
    """The owner's rule (2026-12-01, "the train ends at a wall?"): every track ends at a depot,
    a yard, a turntable, a bumper or the city's edge, and no generic building stands on one.
    `joined` ends are the generator's own check; a `buffer` end has its bumper drawn
    (railway-decks.js) and no building within a few metres past it; a `turntable` end is at a
    turntable; an `edge` end is at or beyond the modelled city's boundary. The context's
    generic buildings (data/context/1871.json) are tested with the emitter's own rule
    (generators/city_1871_emit.py on_track), which drops any it would put on a track."""
    sys.path.insert(0, str(ROOT / "generators"))
    import city_1871_emit as ce
    out = []
    ctx = json.loads((ROOT / "data/context/1871.json").read_text())
    boundary = [tuple(q) for q in ctx["boundary"]]
    def near_boundary(p, reach=150.0):
        if not ce.inside(p, boundary):
            return True
        return min(ce.segdist(p, a, b) for a, b in zip(boundary, boundary[1:] + boundary[:1])) <= reach
    bins = ce.collections.defaultdict(list)
    for t in doc["tracks"]:
        P = t["centreline_local_m"]
        for a, b in zip(P, P[1:]):
            for i in range(math.floor((min(a[0], b[0]) - 3) / 50), math.floor((max(a[0], b[0]) + 3) / 50) + 1):
                for j in range(math.floor((min(a[1], b[1]) - 3) / 50), math.floor((max(a[1], b[1]) + 3) / 50) + 1):
                    bins[i, j].append((tuple(a), tuple(b)))
    feet = []
    for bd in ctx["buildings"]:
        c = ce.corners(bd["e"], bd["n"], bd["width_m"], bd["depth_m"], bd["bearing_deg"])[:4]
        feet.append((bd["id"], c))
        if ce.on_track(c, bins):
            out.append(f"building {bd['id']} stands on a track (within {ce.RAIL_CLEAR_M} m of its centreline)")
    tts = [(t["id"], t["at"], t.get("diameter_m", 15)) for t in doc.get("turntables", [])]
    for t in doc["tracks"]:
        P = t["centreline_local_m"]
        for k, end in enumerate(t["ends"]):
            p = tuple(P[0] if k == 0 else P[-1]); q = tuple(P[1] if k == 0 else P[-2])
            where = f"track {t['id']} {'start' if k == 0 else 'end'} at ({p[0]:.0f}, {p[1]:.0f})"
            if end == "joined":
                continue
            if end == "turntable":
                if not any(math.dist(p, at) <= d / 2 + 12 for _, at, d in tts):
                    out.append(f"{where}: says turntable, but none is there")
            elif end == "edge":
                # at the boundary, or running out where the built city has stopped: no generic
                # building in the 300 m beyond its end, within 150 m of its line carried on
                L = math.hypot(p[0] - q[0], p[1] - q[1]) or 1.0
                ue, un = (p[0] - q[0]) / L, (p[1] - q[1]) / L
                def beyond(x):
                    de, dn = x[0] - p[0], x[1] - p[1]
                    along = de * ue + dn * un
                    return 0 < along < 300 and abs(-de * un + dn * ue) < 150
                if not near_boundary(p) and any(beyond((bd["e"], bd["n"])) for bd in ctx["buildings"]):
                    out.append(f"{where}: says the city's edge, but the city goes on past it")
            elif end == "buffer":
                d = ce.unit(p[0] - q[0], p[1] - q[1]) if hasattr(ce, "unit") else None
                L = math.hypot(p[0] - q[0], p[1] - q[1]) or 1.0
                ahead = [(p[0] + (p[0] - q[0]) / L * f, p[1] + (p[1] - q[1]) / L * f) for f in (1.5, 3.0, 4.5)]
                for bid, c in feet:
                    if any(ce.inside(a, c) for a in ahead):
                        out.append(f"{where}: its bumper stands against building {bid}"); break
            else:
                out.append(f"{where}: ends '{end}', which is not a depot, yard, turntable, bumper or edge")
    # the State Street viaduct's track (viaducts_1871.json) is one of these, so the trains run under it
    vj = ROOT / "data/context/1871/viaducts_1871.json"
    if vj.exists():
        for vt in json.loads(vj.read_text()).get("tracks", []):
            a, b = vt["line"][0], vt["line"][-1]
            mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            best = min(ce.segdist(mid, x, y) for t in doc["tracks"] for x, y in zip(t["centreline_local_m"], t["centreline_local_m"][1:]))
            if best > 3.0:
                out.append(f"viaduct track {vt['id']} is {best:.1f} m from any laid track")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--report", action="store_true")
    a = ap.parse_args()
    spec = json.loads(SPEC.read_text()); plan = json.loads(PLAN.read_text())
    doc, problems = build(spec, plan, Field())
    text = json.dumps(doc, separators=(",", ":"), ensure_ascii=False) + "\n"
    if a.report:
        for h in clearance_report(doc):
            print(*h)
    for p in problems:
        print("PROBLEM", p)
    if a.check:
        if not OUT.exists() or OUT.read_text() != text:
            print("STALE data/railway/1871.json: run python3 tools/lay_railways_1871.py"); sys.exit(1)
        bad = gate(doc)
        for p in bad[:40]:
            print("FAIL", p)
        if len(bad) > 40:
            print(f"FAIL ... and {len(bad) - 40} more")
        if problems or bad:
            sys.exit(1)
        print(f"railways 1871 OK: {doc['statistics']}")
        return
    OUT.write_text(text)
    print(f"wrote {OUT.relative_to(ROOT)} ({len(text) // 1024} KB): {doc['statistics']}")
    if problems:
        sys.exit(1)


if __name__ == "__main__":
    main()
