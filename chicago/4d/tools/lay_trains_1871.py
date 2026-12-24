#!/usr/bin/env python3
"""lay_trains_1871.py — lay the 1871 trains on the 1871 track (T-3945).

The owner, 2026-12-01: "the train lines seem not great and there are not trains ... make 1871
perfect". This writes data/transport/trains_1871.json, which renderers/web/js/trains-1871.js
draws and runs, from data/transport/trains_1871_spec.json (the roads, depots, rolling stock and
the reading of the time-tables) laid on the 1871 track:

  * data/railway/1871.json (T-3944's track pieces, joined by `from`/`to`, with `stations` and
    their shed tracks) when it is present;
  * otherwise the 1871 plan's railway corridors (data/context/1871/plan.json `railways`), each
    taken as a double track 4.6 m between centres (the landmarks' cinder ground draws them so),
    with the Great Central Depot's shed tracks run in from the Illinois Central's.

For each road it finds the way out of its depot: from the stop a few metres short of a shed
track's buffer, along the joined pieces, to a track that runs on out of the modelled city
(Dijkstra over the pieces' lengths; the incoming way is searched with the outgoing one's pieces
made dear, so on double track the two take a track each). A way that ends inside the terrain's
extent is carried on straight past it (`country`, drawn by the renderer as plain track), so a
train always comes from and goes to beyond the edge of what is drawn.

The trips are the spec's time-table: the trains read from Appletons' guide of February 1869
and the reconstructed accommodation trains between them, kept a few minutes apart on a shared
way. Standing cars are strung along the yard and siding pieces, clear of the running ways.

  python3 tools/lay_trains_1871.py          # write
  python3 tools/lay_trains_1871.py --check  # fail if the written file is not current
"""
import hashlib
import heapq
import json
import math
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = ROOT / "data/transport/trains_1871_spec.json"
OUT = ROOT / "data/transport/trains_1871.json"
TRACK = ROOT / "data/railway/1871.json"
PLAN = ROOT / "data/context/1871/plan.json"
LANDMARKS = ROOT / "data/landmarks/1871.json"
CONTEXT = ROOT / "data/context/1871.json"
GENERATOR = "tools/lay_trains_1871.py"
RAIL_TOP_M = 3.34          # the context railway's rail head (city_1871_emit.py: ROAD_Y + 0.11)
HALF_SPACING_M = 2.3       # the landmarks' double track (research.json railway_lines_1871)
BEYOND_M = 260.0           # how far past the terrain's extent a way is carried
STOP_SHORT_M = 4.0         # a train stops this far short of a buffer
FREIGHT_STOP_M = 8.0       # a freight train stops this far short of its track's stub end
VIADUCTS = ROOT / "data/context/1871/viaducts_1871.json"
PORTAL_DEPTH_M = 300.0
MIN_PLATFORM_M = 40.0      # T-4157: a platform shorter than this (a junction in the way) is not laid     # an "edge" this far short of the modelled city's edge is a portal


def load(p):
    return json.loads(Path(p).read_text())


# ---- polylines ---------------------------------------------------------------------------------

def plen(pts):
    return sum(math.dist(a, b) for a, b in zip(pts, pts[1:]))


def cumul(pts):
    c = [0.0]
    for a, b in zip(pts, pts[1:]):
        c.append(c[-1] + math.dist(a, b))
    return c


def at_s(pts, c, s):
    s = max(0.0, min(c[-1], s))
    for i in range(1, len(pts)):
        if c[i] >= s:
            L = (c[i] - c[i - 1]) or 1e-9
            f = (s - c[i - 1]) / L
            return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]
    return list(pts[-1])


def slice_pl(pts, ys, s0, s1):
    """The polyline (and its heights) from s0 to s1 along it; reversed when s1 < s0."""
    c = cumul(pts)
    lo, hi = min(s0, s1), max(s0, s1)
    out, oy = [], []

    def y_at(s):
        s = max(0.0, min(c[-1], s))
        for i in range(1, len(pts)):
            if c[i] >= s:
                L = (c[i] - c[i - 1]) or 1e-9
                return ys[i - 1] + (ys[i] - ys[i - 1]) * (s - c[i - 1]) / L
        return ys[-1]
    out.append(at_s(pts, c, lo)); oy.append(y_at(lo))
    for i, s in enumerate(c):
        if lo < s < hi:
            out.append(list(pts[i])); oy.append(ys[i])
    out.append(at_s(pts, c, hi)); oy.append(y_at(hi))
    if s1 < s0:
        out.reverse(); oy.reverse()
    return out, oy


def offset_pl(pts, offs):
    """Each vertex moved offs[i] to the right of the running direction (mitred)."""
    out = []
    n = len(pts)
    for i in range(n):
        a = pts[max(0, i - 1)]; b = pts[min(n - 1, i + 1)]
        if i == 0:
            a, b = pts[0], pts[1]
        elif i == n - 1:
            a, b = pts[-2], pts[-1]
        d1 = (pts[i][0] - pts[max(0, i - 1)][0], pts[i][1] - pts[max(0, i - 1)][1]) if i > 0 else (b[0] - a[0], b[1] - a[1])
        d2 = (pts[min(n - 1, i + 1)][0] - pts[i][0], pts[min(n - 1, i + 1)][1] - pts[i][1]) if i < n - 1 else d1
        def unit(d):
            L = math.hypot(*d) or 1e-9
            return (d[0] / L, d[1] / L)
        u1, u2 = unit(d1), unit(d2)
        r1, r2 = (u1[1], -u1[0]), (u2[1], -u2[0])
        m = (r1[0] + r2[0], r1[1] + r2[1]); mL = math.hypot(*m) or 1e-9
        m = (m[0] / mL, m[1] / mL)
        cos = max(0.35, m[0] * r1[0] + m[1] * r1[1])
        o = offs[i] / cos
        out.append([pts[i][0] + m[0] * o, pts[i][1] + m[1] * o])
    return out


def fillet(pts, radius):
    """Round each corner with an arc of `radius` (shortened where its legs are short)."""
    if len(pts) < 3:
        return [list(p) for p in pts]
    out = [list(pts[0])]
    for i in range(1, len(pts) - 1):
        a, b, c = pts[i - 1], pts[i], pts[i + 1]
        u = (b[0] - a[0], b[1] - a[1]); v = (c[0] - b[0], c[1] - b[1])
        Lu, Lv = math.hypot(*u), math.hypot(*v)
        if Lu < 1e-6 or Lv < 1e-6:
            continue
        u = (u[0] / Lu, u[1] / Lu); v = (v[0] / Lv, v[1] / Lv)
        turn = math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])
        if abs(turn) < math.radians(0.8):
            out.append(list(b)); continue
        t = radius * math.tan(abs(turn) / 2)
        t = min(t, 0.45 * Lu, 0.45 * Lv)
        r = t / math.tan(abs(turn) / 2)
        p0 = (b[0] - u[0] * t, b[1] - u[1] * t)
        steps = max(2, int(abs(turn) * r / 6))
        # the arc from p0 (tangent u) turning by `turn`
        side = 1 if turn > 0 else -1
        cx, cy = p0[0] - u[1] * r * side, p0[1] + u[0] * r * side
        a0 = math.atan2(p0[1] - cy, p0[0] - cx)
        for k in range(steps + 1):
            ang = a0 + turn * k / steps
            out.append([cx + math.cos(ang) * r, cy + math.sin(ang) * r])
    out.append(list(pts[-1]))
    return out


def simplify(pts, ys, tol=0.04, max_gap=40.0):
    """Douglas-Peucker on the plan line (heights carried), keeping no gap longer than max_gap."""
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1:
            continue
        a, b = pts[i], pts[j]
        L = math.dist(a, b) or 1e-9
        best, bi = -1, -1
        for k in range(i + 1, j):
            p = pts[k]
            d = abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L
            dy = abs(ys[k] - (ys[i] + (ys[j] - ys[i]) * (k - i) / (j - i)))
            d = max(d, dy)
            if d > best:
                best, bi = d, k
        if best > tol or L > max_gap:
            keep[bi] = True
            stack += [(i, bi), (bi, j)]
    P = [[round(p[0], 2), round(p[1], 2)] for p, k in zip(pts, keep) if k]
    Y = [round(y, 3) for y, k in zip(ys, keep) if k]
    return P, Y


def dedupe(pts, ys):
    P, Y = [list(pts[0])], [ys[0]]
    for p, y in zip(pts[1:], ys[1:]):
        if math.dist(p, P[-1]) > 0.05:
            P.append(list(p)); Y.append(y)
    return P, Y


def dist_to_pl(p, pts):
    best = 1e18
    for a, b in zip(pts, pts[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        L2 = dx * dx + dy * dy or 1e-9
        t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2))
        best = min(best, math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t))
    return best


# ---- the track -------------------------------------------------------------------------------

def structure_station(sid):
    """A depot built as its own structure: its placed footprint from the 1871 sidecar, in the landmarks' shape."""
    p = ROOT / "data" / "sidecars" / "1871" / f"{sid}.json"
    if not p.exists():
        return None
    sc = json.loads(p.read_text())
    pl = sc.get("placement") or {}
    poly = (sc.get("footprint") or {}).get("polygon") or []
    th = math.radians(pl.get("rotation_deg", 0))
    c, s = math.cos(th), math.sin(th)
    e0, n0 = pl.get("local_e", 0), pl.get("local_n", 0)
    pts = [[round(e0 + u * c + v * s, 2), round(n0 - u * s + v * c, 2)] for u, v in poly]
    if not pts:
        return None
    return {"e": round(math.fsum(p[0] for p in pts) / len(pts), 2), "n": round(math.fsum(p[1] for p in pts) / len(pts), 2), "pts": pts}


def landmark(landmarks, lid):
    for x in landmarks["landmarks"]:
        if x["id"] == lid:
            return x
    return None


def shed_axis(lm, inner):
    """The shed's long axis as (inner-end mid, outer-end mid, width): the inner end is the
    depot's head (its buffers), named by compass word."""
    pts = lm["pts"]
    mids = [((pts[i][0] + pts[(i + 1) % 4][0]) / 2, (pts[i][1] + pts[(i + 1) % 4][1]) / 2, math.dist(pts[i], pts[(i + 1) % 4])) for i in range(4)]
    # the two short sides are the ends
    ends = sorted(mids, key=lambda m: m[2])[:2]
    want = {"north": (0, 1), "south": (0, -1), "east": (1, 0), "west": (-1, 0)}[inner]
    ends.sort(key=lambda m: -(m[0] * want[0] + m[1] * want[1]))
    return [ends[0][0], ends[0][1]], [ends[1][0], ends[1][1]], ends[0][2]


def fallback_track(spec, plan, landmarks, extent):
    """The track in T-3944's form, from the plan's corridors, while data/railway/1871.json is not
    there: each corridor two main tracks 4.6 m apart (`ends` "edge" at its outer end), and the
    Great Central Depot's shed tracks run in from the Illinois Central's (the only depot the
    plan's corridors reach)."""
    tracks, stations = [], []
    for r in plan["railways"]:
        pts = r["points"]
        for side, sgn in (("r", 1), ("l", -1)):
            c = offset_pl(fillet(pts, 400), [sgn * HALF_SPACING_M] * len(fillet(pts, 400)))
            tracks.append({"id": f"{r['id']}_{side}", "line": r["id"], "kind": "main", "centreline_local_m": c,
                           "top_of_rail_m": [RAIL_TOP_M] * len(c), "from": None, "to": None, "ends": None,
                           "geometry_tier": "reconstructed", "sources": r.get("sources", [])})
    # each corridor's end nearer the extent's edge runs on out of the city
    def edge_gap(p):
        return min(p[0] - extent["e"][0], extent["e"][1] - p[0], p[1] - extent["n"][0], extent["n"][1] - p[1])
    for t in tracks:
        a, b = t["centreline_local_m"][0], t["centreline_local_m"][-1]
        if edge_gap(a) < edge_gap(b):
            t["centreline_local_m"].reverse()
        t["ends"] = "edge"
    # the Great Central's shed tracks, from its buffers out of the shed's south end onto the IC's
    lm = landmark(landmarks, "great_central_depot_1871")
    st = next(s for s in spec["stations"] if s["id"] == "great_central")
    inner, outer, width = shed_axis(lm, st["inner"])
    ax = (outer[0] - inner[0], outer[1] - inner[1]); L = math.hypot(*ax); ax = (ax[0] / L, ax[1] / L)
    right = (ax[1], -ax[0])
    shed_ids = []
    for k, (off, main) in enumerate(((6.0, "illinois_central_lakefront_r"), (-6.0, "illinois_central_lakefront_l"))):
        mt = next(t for t in tracks if t["id"] == main)
        mc = mt["centreline_local_m"]
        # join the main where it is 330 m past the shed's outer end
        cm = cumul(mc)
        # the main runs out from its inner end at the depot: find the s nearest the outer end, then on
        best = min(range(len(mc)), key=lambda i: math.dist(mc[i], outer))
        s_join = cm[best] + 330.0
        j = at_s(mc, cm, s_join)
        p0 = [inner[0] + ax[0] * 2 + right[0] * off, inner[1] + ax[1] * 2 + right[1] * off]
        p1 = [outer[0] + right[0] * off, outer[1] + right[1] * off]
        p2 = [outer[0] + ax[0] * 90 + right[0] * off * 0.6, outer[1] + ax[1] * 90 + right[1] * off * 0.6]
        c = fillet([p0, p1, p2, j], 160)
        tid = f"great_central_shed_{k + 1}"
        shed_ids.append(tid)
        tracks.append({"id": tid, "line": "illinois_central_lakefront", "kind": "shed", "centreline_local_m": c,
                       "top_of_rail_m": [RAIL_TOP_M] * len(c), "from": None, "to": {"track": main, "s": round(s_join, 2)},
                       "ends": "buffer", "geometry_tier": "reconstructed", "sources": ["mitchell_1870_chicago_map"]})
    stations.append({"id": "great_central", "name": st["name"], "shed_track_ids": shed_ids, "structure_ids": [lm["id"]]})
    # yard tracks: the landmarks' tracks within 600 m of a depot or freight house (the depots'
    # cinder yards), standing ground only; the corridors' own double track is the running way
    sheds = [(x["e"], x["n"]) for x in landmarks["landmarks"] if x.get("kind") == "shed"]
    for k, (e0, n0, e1, n1) in enumerate(landmarks.get("tracks", [])):
        mid = ((e0 + e1) / 2, (n0 + n1) / 2)
        if not any(math.dist(mid, q) < 600 for q in sheds):
            continue
        tracks.append({"id": f"landmark_track_{k}", "line": "yard", "kind": "yard", "centreline_local_m": [[e0, n0], [e1, n1]],
                       "top_of_rail_m": [3.25, 3.25], "from": None, "to": None, "ends": None,
                       "geometry_tier": "reconstructed", "sources": []})
    return {"tracks": tracks, "stations": stations, "_fallback": True}


class Graph:
    """The track pieces as a graph: a node at each piece's ends and at every point another piece
    joins it; edges along each piece between consecutive nodes, and a zero-length edge at each join."""

    def __init__(self, track, extra_marks=()):
        self.t = {t["id"]: t for t in track["tracks"] if len(t.get("centreline_local_m", [])) >= 2}
        self.len = {k: plen(t["centreline_local_m"]) for k, t in self.t.items()}
        marks = {k: {0.0, round(self.len[k], 3)} for k in self.t}
        # T-4157: a through depot's stop (a point along a main track, not a stub's end) is a node too
        for k, s_ in extra_marks:
            if k in marks:
                marks[k].add(round(s_, 3))
        joins = []
        for k, t in self.t.items():
            for end in ("from", "to"):
                j = t.get(end)
                if j and j.get("track") in self.t:
                    s_here = 0.0 if end == "from" else round(self.len[k], 3)
                    s_there = round(min(max(float(j.get("s", 0.0)), 0.0), self.len[j["track"]]), 3)
                    marks[j["track"]].add(s_there)
                    joins.append(((k, s_here), (j["track"], s_there)))
        self.adj = {}
        for k, ss in marks.items():
            ss = sorted(ss)
            for a, b in zip(ss, ss[1:]):
                self._edge((k, a), (k, b), b - a)
        for a, b in joins:
            self._edge(a, b, 0.0)

    def _edge(self, a, b, w):
        self.adj.setdefault(a, []).append((b, w))
        self.adj.setdefault(b, []).append((a, w))

    def path(self, start, goals, dear=frozenset()):
        """Shortest path from node `start` to any node in `goals`; pieces in `dear` cost 4x."""
        dist, prev = {start: 0.0}, {}
        q = [(0.0, start)]
        while q:
            d, u = heapq.heappop(q)
            if d > dist.get(u, 1e18):
                continue
            if u in goals:
                out = [u]
                while out[-1] in prev:
                    out.append(prev[out[-1]])
                return list(reversed(out)), d
            for v, w in self.adj.get(u, []):
                ww = w * (4.0 if (u[0] == v[0] and u[0] in dear) else 1.0) * (3.0 if (u[0] == v[0] and self.t[u[0]].get("kind") == "turnout") else 1.0)
                nd = d + ww
                if nd < dist.get(v, 1e18):
                    dist[v] = nd; prev[v] = u
                    heapq.heappush(q, (nd, v))
        return None, None

    def polyline(self, nodes):
        pts, ys, used = [], [], []
        for a, b in zip(nodes, nodes[1:]):
            if a[0] != b[0] or abs(a[1] - b[1]) < 1e-6:
                continue
            t = self.t[a[0]]
            p, y = slice_pl(t["centreline_local_m"], t.get("top_of_rail_m") or [RAIL_TOP_M] * len(t["centreline_local_m"]), a[1], b[1])
            if pts:
                p, y = p[1:], y[1:]
            pts += p; ys += y
            if a[0] not in used:
                used.append(a[0])
        return pts, ys, used


def project_s(pts, p):
    """How far along polyline `pts` the point nearest `p` is."""
    best, c = (1e18, 0.0), cumul(pts)
    for i in range(1, len(pts)):
        a, b = pts[i - 1], pts[i]
        dx, dy = b[0] - a[0], b[1] - a[1]
        L2 = dx * dx + dy * dy or 1e-9
        u = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2))
        d = math.dist(p, (a[0] + dx * u, a[1] + dy * u))
        if d < best[0]:
            best = (d, c[i - 1] + u * math.sqrt(L2))
    return best[1]


def way_out(G, shed_id, heading_deg, extent, dear=frozenset(), strict=False, start=None):
    """The way from the stop on a shed track to beyond the edge: (pts, ys, pieces). `start`: a
    through depot's stop on a main track (T-4157), its s along `shed_id`."""
    t = G.t[shed_id]
    L = G.len[shed_id]
    # the buffer end: the end marked `buffer` (T-3944 names it in `ends`), else the end with no join
    ends = t.get("ends")
    if isinstance(ends, list) and len(ends) == 2 and "buffer" in ends:
        start_s = round(L, 3) if ends[1] == "buffer" else 0.0
    elif isinstance(ends, list) and len(ends) == 2 and "edge" in ends:
        # no stub end: the inner end is the one that is not the edge (a junction)
        start_s = round(L, 3) if ends[0] == "edge" else 0.0
    else:
        start_s = round(L, 3) if (t.get("to") is None and t.get("from") is not None) else 0.0
    if start is not None:
        start_s = round(start, 3)
    goals = set()
    for k, tt in G.t.items():
        e2 = tt.get("ends")
        if tt.get("kind", "main") != "main":
            continue
        c = tt["centreline_local_m"]
        if isinstance(e2, list):
            # T-3944: `ends` is [start end, finish end]; the goal is the end marked "edge"
            for i, (s, p) in enumerate(((0.0, c[0]), (round(G.len[k], 3), c[-1]))):
                if i < len(e2) and e2[i] == "edge":
                    goals.add((k, s))
            continue
        if e2 == "edge":
            for s, p in ((0.0, c[0]), (round(G.len[k], 3), c[-1])):
                ex = min(p[0] - extent["e"][0], extent["e"][1] - p[0], p[1] - extent["n"][0], extent["n"][1] - p[1])
                other = c[-1] if s == 0.0 else c[0]
                if math.dist(p, other) < 1:
                    continue
                # the outer end of an edge track is the one nearer the extent's edge
                ex_other = min(other[0] - extent["e"][0], extent["e"][1] - other[0], other[1] - extent["n"][0], extent["n"][1] - other[1])
                if ex <= ex_other:
                    goals.add((k, s))
    # keep the goals in the heading's quarter (the way this road leaves the city)
    origin = at_s(t["centreline_local_m"], cumul(t["centreline_local_m"]), start_s)[:2] if start is not None \
        else (t["centreline_local_m"][-1] if start_s > 0 else t["centreline_local_m"][0])
    def bearing(p):
        return math.degrees(math.atan2(p[0] - origin[0], p[1] - origin[1])) % 360
    def off(p):
        d = abs(bearing(p) - heading_deg) % 360
        return min(d, 360 - d)
    offs = {g: off(G.t[g[0]]["centreline_local_m"][0 if g[1] == 0.0 else -1]) for g in goals}
    best = min(offs.values(), default=999)
    # the goals nearest the road's heading (within 90 degrees of it), so a fork goes the road's way
    nodes = None
    picks = [{g for g, o in offs.items() if o < 90 and o < best + 15}]
    if not strict:
        picks.append({g for g, o in offs.items() if o < 90})
    for pick in picks:
        if pick:
            nodes, _ = G.path((shed_id, start_s), pick, dear)
            if nodes:
                break
    if not nodes:
        return None
    pts, ys, used = G.polyline(nodes)
    return pts, ys, used


def platform_line(W, stop_s, pf, all_tracks, centre, through=False):
    """T-4157: the platform beside way W's standing train: {side, offset_m, pts, door, s0, s1} or None.
    W's points from s0 (a little short of the stop) to s1 (the longest train's length on), carried
    off `offset_m` (or as little as `min_offset_m`) to the side where no other track comes within
    `clear_m`; of two clear sides, the one toward the depot's centre."""
    c = cumul(W)
    s0, s1 = max(0.0, stop_s - 4.0), min(c[-1], stop_s + float(pf["length_m"]))
    n = max(2, int((s1 - s0) / 5.0) + 1)
    ss = [s0 + (s1 - s0) * k / (n - 1) for k in range(n)]
    base, normals = [], []
    for s_ in ss:
        a = at_s(W, c, max(0.0, s_ - 1.0)); b = at_s(W, c, min(c[-1], s_ + 1.0))
        L = math.dist(a, b) or 1e-9
        base.append(at_s(W, c, s_)); normals.append(((b[1] - a[1]) / L, -(b[0] - a[0]) / L))   # to the right of the way
    def near_track(p, own):
        best = 1e18
        for pts in all_tracks:
            for i in range(1, len(pts)):
                a, b = pts[i - 1], pts[i]
                dx, dy = b[0] - a[0], b[1] - a[1]
                L2 = dx * dx + dy * dy or 1e-9
                u = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2))
                best = min(best, math.dist(p, (a[0] + dx * u, a[1] + dy * u)))
        return best
    choices = []
    for off in (float(pf["offset_m"]), float(pf["min_offset_m"])):
        for side in (1, -1):
            pts = [[p[0] + side * nn[0] * off, p[1] + side * nn[1] * off] for p, nn in zip(base, normals)]
            # clear of every track but the way's own (whose centre is `off` away by construction): the
            # longest clear run of it, if it is MIN_PLATFORM_M or more (a junction may cut the rest)
            ok = [near_track(q, None) >= min(float(pf["clear_m"]), off - 0.05) for q in pts]
            best, i = (0, 0), 0
            while i < len(ok):
                if ok[i]:
                    j = i
                    while j + 1 < len(ok) and ok[j + 1]:
                        j += 1
                    if j - i > best[1] - best[0]:
                        best = (i, j)
                    i = j + 1
                else:
                    i += 1
            i0, i1 = best
            if ok[i0] and ss[i1] - ss[i0] >= MIN_PLATFORM_M:
                run = pts[i0:i1 + 1]
                toward = sum(math.dist(q, centre) for q in run) / len(run)
                choices.append((off != float(pf["offset_m"]), -round((ss[i1] - ss[i0]) / 20), toward, side, off, run, ss[i0], ss[i1]))
        if choices:
            break
    if not choices:
        return None
    _, _, _, side, off, pts, s0, s1 = min(choices)
    door = min(range(len(pts)), key=lambda i: math.dist(pts[i], centre)) if through else 0
    return {"side": side, "offset_m": off, "s0": round(s0, 1), "s1": round(s1, 1),
            "pts": [[round(q[0], 2), round(q[1], 2)] for q in pts], "door": [round(pts[door][0], 2), round(pts[door][1], 2)]}


def carry_past_edge(pts, ys, extent):
    """Carry the way straight on from its last point to BEYOND_M past the extent's edge; returns
    (pts, ys, country) where country is the carried part (drawn as plain track) or None."""
    a, b = pts[-2], pts[-1]
    d = (b[0] - a[0], b[1] - a[1]); L = math.hypot(*d) or 1e-9; d = (d[0] / L, d[1] / L)
    # distance along d to leave the extent
    ts = []
    for lo, hi, i in ((extent["e"][0], extent["e"][1], 0), (extent["n"][0], extent["n"][1], 1)):
        if d[i] > 1e-6:
            ts.append((hi - b[i]) / d[i])
        elif d[i] < -1e-6:
            ts.append((lo - b[i]) / d[i])
    t = max(0.0, min(ts)) + BEYOND_M if ts else BEYOND_M
    end = [b[0] + d[0] * t, b[1] + d[1] * t]
    steps = max(1, int(t / 40))
    extra = [[b[0] + d[0] * t * k / steps, b[1] + d[1] * t * k / steps] for k in range(1, steps + 1)]
    country = [list(b)] + extra if t > BEYOND_M + 30 else None
    return pts + extra, ys + [ys[-1]] * len(extra), country


def city_s(pts, boundary):
    """Where along the way it leaves the city limits (the plan's boundary polygon)."""
    def inside(p):
        x, y = p; c = False
        for i in range(len(boundary)):
            a, b = boundary[i], boundary[i - 1]
            if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / ((b[1] - a[1]) or 1e-9) + a[0]:
                c = not c
        return c
    c = cumul(pts)
    last_in = 0.0
    for p, s in zip(pts, c):
        if inside(p):
            last_in = s
    return last_in


# ---- the timetable -------------------------------------------------------------------------

def trips_for(spec, routes):
    tt = spec["timetable"]
    roads = {r["id"]: r for r in spec["roads"]}
    trips = []
    for rid, road in roads.items():
        if rid not in routes:
            continue
        read = tt["read"].get(rid, {"out": [], "in": []})
        for d in ("out", "in"):
            for kind, t in read.get(d, []):
                trips.append({"road": rid, "dir": d, "t": int(t), "kind": kind, "grade": "inferred", "basis": "read"})
    # fill: per depot route, between first and last, wherever no trip of the route is within every_min/2
    fl = tt["fill"]
    for rid in routes:
        mine = [x for x in trips if x["road"] == rid]
        k = 0
        t = fl["first_min"] + (hash_int(rid) % fl["every_min"])
        while t <= fl["last_min"]:
            for d in ("out", "in"):
                tt_ = t + (0 if d == "out" else fl["every_min"] // 2)
                if not any(x["dir"] == d and abs(x["t"] - tt_) < fl["every_min"] * 0.6 for x in mine):
                    trips.append({"road": rid, "dir": d, "t": tt_, "kind": fl["kinds"][k % len(fl["kinds"])],
                                  "grade": "reconstructed", "basis": "fill"})
                    k += 1
            t += fl["every_min"] * (2 if len(mine) > 3 else 1)
    return trips


def hash_int(s):
    return int(hashlib.sha256(s.encode()).hexdigest()[:8], 16)


def separate(trips, routes, sep):
    """Trips that share a way's pieces keep `sep` minutes apart, the later moved on."""
    groups = {}
    for x in trips:
        key = (routes[x["road"]][x["dir"]]["key"], x["dir"])
        groups.setdefault(key, []).append(x)
    for g in groups.values():
        g.sort(key=lambda x: (x["t"], x["road"]))
        for a, b in zip(g, g[1:]):
            if b["t"] - a["t"] < sep:
                b["t"] = a["t"] + sep
                if b["basis"] == "read":
                    b["moved"] = True
    for x in trips:
        x["t"] %= 1440
    return trips


def freight_trips(fr, roads):
    """Freight trains: in turn on each stub end, one out and, half an interval later, one in; the
    services sharing a stub take turns, so one road's trains come every `every_min` times their number."""
    trips, groups = [], {}
    for r in roads:
        groups.setdefault(r["tracks"][0], []).append(r)
    for gi, (_, g) in enumerate(sorted(groups.items())):
        k, t = 0, fr["first_min"] + (gi * 17) % fr["every_min"]
        while t <= fr["last_min"]:
            r = g[k % len(g)]
            for d, dt in (("out", 0), ("in", fr["every_min"] // 2)):
                trips.append({"road": r["id"], "dir": d, "t": int(t + dt) % 1440, "kind": "freight",
                              "grade": "reconstructed", "basis": "freight"})
            k += 1
            t += fr["every_min"]
    return trips


def lay_locals(loc, G, stock, problems):
    """The switching engines' beats: a stretch of track each works back and forth along."""
    out, ways = [], []
    for v in loc.get("services", []):
        C = sum(stock[k]["length_m"] for k in v["consist"]) + 0.6 * (len(v["consist"]) - 1)
        piece = None
        if G is not None:
            near = [(dist_to_pl(v["via"], t["centreline_local_m"]), k) for k, t in G.t.items()]
            near = [x for x in near if x[0] < 4.0]
            piece = min(near)[1] if near else None
        country = []
        if piece:
            t = G.t[piece]; c0 = t["centreline_local_m"]; y0 = t.get("top_of_rail_m") or [RAIL_TOP_M] * len(c0)
            cc = cumul(c0)
            sv = min(range(len(c0)), key=lambda i: math.dist(c0[i], v["via"]))
            sv = cc[sv]
            lo, hi = max(v["stop_m"], sv - v["reach_m"]), min(cc[-1] - v["stop_m"], sv + v["reach_m"])
            pts, ys = slice_pl(c0, y0, lo, hi)
            src = f"data/railway/1871.json {piece}"
        else:
            fb = v["fallback"]
            vd = load(VIADUCTS)
            tr = next(x for x in vd["tracks"] if x["id"] == fb["viaduct_track"])
            raw = [list(p) for p in tr["line"]] + [list(p) for p in fb["extend"]]
            pts = fillet(raw, 30.0)
            ys = [fb["rail_top_m"]] * len(pts)
            # the viaduct draws its own stretch of track unless the railway layer lays the scene's track
            country = [{"pts": [list(p) for p in tr["line"]], "y": fb["rail_top_m"], "drawn_by": "viaduct"},
                       {"pts": [[round(p[0], 2), round(p[1], 2)] for p in pts if p[0] >= tr["line"][-1][0] - 0.01], "y": fb["rail_top_m"]}]
            src = "data/context/1871/viaducts_1871.json " + fb["viaduct_track"] + " (and its plain track on)"
            if G is not None:
                problems.append(f"{v['id']}: no drawn track within 4 m of {v['via']}; it works on the viaduct's track and plain track on from it")
        pts, ys = dedupe(pts, ys)
        L = cumul(pts)[-1]
        a, b = v["stop_m"] + C, L - v["stop_m"]
        if b - a < 20:
            problems.append(f"{v['id']}: its beat is too short ({L:.0f} m for {C:.0f} m of cars)")
            continue
        out.append({"id": v["id"], "road": v["road"], "name": v["name"], "pts": [[round(p[0], 2), round(p[1], 2)] for p in pts],
                    "y": [round(y, 3) for y in ys], "length_m": round(L, 1), "a_s": round(a, 1), "b_s": round(b, 1),
                    "consist": v["consist"], "speed_m_s": v["speed_m_s"], "dwell_s": v["dwell_s"],
                    "phase_s": hash_int(v["id"]) % 600, "track_from": src, "country": country})
        ways.append(pts)
    return out, ways


# ---- standing cars -------------------------------------------------------------------------

def standing_cars(spec, G, running, stock, line_roads=None, platforms=()):
    st = spec["standing"]
    rnd = random.Random(3945)
    cars = []
    roads = [r for r in spec["roads"] if "road" not in r]
    by_id = {r["id"]: r for r in spec["roads"]}
    line_roads = line_roads or {}

    def clear_of_running(p):
        return min(dist_to_pl(p, w) for w in running["ways"]) >= st["clear_of_running_m"]

    def put(k, pts, ys, c, mid_s, ln, kind, road):
        p = at_s(pts, c, mid_s)
        a = at_s(pts, c, mid_s - ln * 0.35); b = at_s(pts, c, mid_s + ln * 0.35)
        if not (clear_of_running(p) and clear_of_running(a) and clear_of_running(b)):
            return False
        # Keep the main beyond a diverging switch clear even if today's timetable omits it.
        # Reject the location without changing the draw for the next car or another yard.
        turnout = st.get("turnout_clearance", {}).get(k)
        if turnout:
            through = G.t[turnout["through"]]["centreline_local_m"]
            if any(dist_to_pl(at_s(pts, c, mid_s + offset), through) < turnout["spacing_m"]
                   for offset in (-ln / 2, 0, ln / 2)):
                return False
        yi = min(range(len(pts)), key=lambda i: math.dist(pts[i], p))
        cars.append({"kind": kind, "road": road, "e": round(p[0], 2), "n": round(p[1], 2),
                     "y": round(ys[yi], 3), "yaw_from": [round(a[0], 2), round(a[1], 2)], "yaw_to": [round(b[0], 2), round(b[1], 2)],
                     "track": k})
        return True

    # at the platforms: a train's coaches stand at each shed track no running way uses, from the stop
    # short of the buffer back (a baggage car and three to five coaches, of a road of that depot)
    for k, buffer_at_end, stop, rids in platforms:
        t = G.t[k]; pts = t["centreline_local_m"]; ys = t.get("top_of_rail_m") or [RAIL_TOP_M] * len(pts)
        c = cumul(pts); L = c[-1]
        road = rnd.choice(rids)
        kinds = ["baggage"] + ["coach"] * rnd.randint(3, 5)
        u = stop
        for kind in kinds:
            ln = stock[kind]["length_m"]
            if u + ln > L - 4:
                break
            mid = (L - u - ln / 2) if buffer_at_end else (u + ln / 2)
            put(k, pts, ys, c, mid, ln, kind, road)
            u += ln + st["gap_m"]

    for k, t in sorted(G.t.items()):
        if t.get("kind") not in ("yard", "siding"):
            continue
        pts = t["centreline_local_m"]; ys = t.get("top_of_rail_m") or [RAIL_TOP_M] * len(pts)
        L = G.len[k]
        if L < 12:
            continue
        c = cumul(pts)
        near_depot = any(dist_to_pl(pts[len(pts) // 2], r) < 260 for r in running["sheds"])
        # T-4005: a line may fill its yard tracks fuller than the rest (the Illinois Central's, which
        # Davis and Flint draw with nearly every track full of standing cars), on a draw of its own
        # so the other yards' cars stay where they stood
        by = st.get("by_line", {}).get(t.get("line"))
        rnd_was = rnd
        if by:
            rnd = random.Random(f"{by.get('seed', 4005)}:{k}")
        fill = by.get("fill", st["fill"]) if by else st["fill"]
        between = by.get("between_m", [15, 65]) if by else [15, 65]
        s = 3.0 + rnd.random() * 10
        while s < L - 10:
            if rnd.random() > fill:
                s += 12 + rnd.random() * 40
                continue
            # a string of cars
            own = line_roads.get(t.get("line"))
            road = by_id[rnd.choice(own)] if own and rnd.random() < 0.7 else rnd.choice(roads)
            n = rnd.randint(*(by.get("cars", [3, 9]) if by else [3, 9]))
            for _ in range(n):
                if near_depot and rnd.random() < st["coach_share"] * 2:
                    kind = rnd.choice(["coach", "coach", "baggage"])
                else:
                    kind = rnd.choice(["box", "box", "box", "flat_lumber", "flat_cordwood", "flat", "box"])
                ln = stock[kind]["length_m"]
                if s + ln > L - 2:
                    break
                put(k, pts, ys, c, s + ln / 2, ln, kind, road["id"])
                s += ln + st["gap_m"]
            s += between[0] + rnd.random() * (between[1] - between[0])
        rnd = rnd_was
    return cars


# ---- main ----------------------------------------------------------------------------------

def build():
    spec = load(SPEC)
    plan = load(PLAN)
    landmarks = load(LANDMARKS)
    ctx = load(CONTEXT)
    extent = ctx["extent"]
    from_t3944 = TRACK.exists()
    track = load(TRACK) if from_t3944 else fallback_track(spec, plan, landmarks, extent)
    # T-4157: a depot standing beside a main track (the Kinzie Street depot) stops its trains at the
    # point of the track nearest its `stop.near`, a node of the graph like a stub's end
    through = {}
    for st in spec["stations"]:
        sp = st.get("stop")
        tr = next((t for t in track.get("tracks", []) if t["id"] == (sp or {}).get("track")), None)
        if sp and tr:
            through[st["id"]] = (tr["id"], project_s(tr["centreline_local_m"], sp["near"]), float(sp.get("stop_m", STOP_SHORT_M)))
    G = Graph(track, [(k, s_) for k, s_, _ in through.values()])
    stations = {s["id"]: s for s in track.get("stations", [])}
    # T-3944's station ids may differ from ours: match them on the shed's landmark
    by_structure = {}
    for s in track.get("stations", []):
        for sid in s.get("structure_ids", []) or []:
            by_structure[sid] = s
    problems, routes, ways, country = [], {}, [], []
    corridor_ends = [q for rw in plan.get("railways", []) for q in (rw["points"][0], rw["points"][-1])]
    shed_lines = []
    base_roads = {r["id"]: r for r in spec["roads"]}
    # the freight services: roads of their own (lettered and painted as their company's) whose
    # "depot" is the stub end of a drawn main track no passenger depot's trains use
    fr_roads = []
    for f in (spec.get("freight", {}).get("services", []) if from_t3944 else []):
        if not all(k in G.t for k in f["tracks"]):
            problems.append(f"{f['id']}: its tracks {f['tracks']} are not all on the drawn railway")
            continue
        b = base_roads[f["road"]]
        fr_roads.append({"id": f["id"], "road": f["road"], "name": f["name"], "board": b["board"], "initials": b["initials"],
                         "livery": b["livery"], "station": None, "heading_deg": f["heading_deg"], "freight": True, "tracks": f["tracks"]})
    for road in spec["roads"] + fr_roads:
        if road.get("freight"):
            st = {"id": road["id"]}
            station = {"shed_track_ids": road["tracks"], "stop_short_of_buffer_m": FREIGHT_STOP_M}
        else:
            st = next(x for x in spec["stations"] if x["id"] == road["station"])
            station = stations.get(st["id"]) or by_structure.get(st["landmark"])
            if st["id"] in through:
                k_, s_, stop_ = through[st["id"]]
                station = {"shed_track_ids": [k_], "stop_short_of_buffer_m": stop_, "start_s": s_}
        if not station:
            problems.append(f"{road['id']}: no station {st['id']} on the track")
            continue
        sheds = [x for x in station.get("shed_track_ids", []) if x in G.t]
        if not sheds:
            problems.append(f"{road['id']}: station {st['id']} has no shed track")
            continue
        got = {}
        # the outgoing way from one shed track, the incoming from another, each to the edge
        for d, order in (("out", sheds), ("in", list(reversed(sheds)))):
            dear = frozenset(got["out"][2]) if d == "in" and "out" in got else frozenset()
            for sid in order:
                if d == "in" and "out" in got and sid == got["out"][3] and len(sheds) > 1:
                    continue
                w = way_out(G, sid, road["heading_deg"], extent, dear, strict=road.get("strict_heading", False),
                            start=station.get("start_s"))
                if w:
                    got[d] = (*w, sid)
                    break
        if "out" not in got:
            problems.append(f"{road['id']}: no way out of {st['id']} toward {road['heading_deg']} degrees")
            continue
        got.setdefault("in", got["out"])
        r = {}
        stop = float(station.get("stop_short_of_buffer_m", STOP_SHORT_M))
        for d in ("out", "in"):
            pts, ys, used, sid = got[d]
            pts, ys = dedupe(pts, ys)
            # an "edge" the drawn track gives deep inside the city limits is not the city's edge: the
            # way stops there (a portal, where trains come and go only out of the visitor's sight)
            # (the modelled city's edge is where the 1870 plan's railway corridors end, or the terrain's)
            depth = min([math.dist(pts[-1], q) for q in corridor_ends]
                        + [pts[-1][0] - extent["e"][0], extent["e"][1] - pts[-1][0], pts[-1][1] - extent["n"][0], extent["n"][1] - pts[-1][1]])
            portal = depth > PORTAL_DEPTH_M
            if portal:
                problems.append(f"{road['id']} {d}: the drawn track's way out of {st['id']} ends at an 'edge' "
                                f"({pts[-1][0]:.0f}, {pts[-1][1]:.0f}) {depth:.0f} m short of the modelled city's edge; its trains "
                                "come and go there out of sight until the track runs on out of the city")
            else:
                pts, ys, extra = carry_past_edge(pts, ys, extent)
                if extra:
                    country.append(extra)
            P, Y = simplify(pts, ys, tol=0.06, max_gap=120.0)
            c = cumul(P)
            shed_len = G.len[sid]
            r[d] = {"pts": P, "y": Y, "length_m": round(c[-1], 1), "shed_track": sid, "pieces": used,
                    "stop_s": stop, "shed_end_s": round(min(shed_len, c[-1]), 1),
                    "city_end_s": round(city_s(P, plan["boundary"]), 1) if not portal else round(c[-1], 1),
                    "key": "+".join(used)}
            if portal:
                r[d]["portal"] = True
            ways.append(P)
            shed_lines.append(P[:max(2, min(len(P), 6))])
        routes[road["id"]] = r
    if not routes:
        raise SystemExit("lay_trains_1871: no road has a way out of its depot: " + "; ".join(problems))
    fr_ids = {r["id"] for r in fr_roads}
    trips = trips_for(spec, {k: v for k, v in routes.items() if k not in fr_ids})
    trips = separate(trips, routes, spec["timetable"]["separation_min"])
    trips += freight_trips(spec.get("freight", {}), [r for r in fr_roads if r["id"] in routes])
    trips.sort(key=lambda x: (x["t"], x["road"], x["dir"]))
    for i, x in enumerate(trips):
        x["id"] = f"{x['road']}-{x['dir']}-{i:03d}"
        x["consist"] = spec["freight"]["consist"] if x["kind"] == "freight" else spec["consists"][x["kind"]]
    # the switching engines: always at work, never coming or going
    locals_, local_ways = lay_locals(spec.get("locals", {}), G if from_t3944 else None, spec["stock"], problems)
    ways += local_ways
    # which roads' cars stand on which line's yards, and the depots' shed tracks no way uses
    line_roads, platforms, used_sheds = {}, [], set()
    for rid, r in routes.items():
        for d in ("out", "in"):
            used_sheds.add(r[d]["shed_track"])
            ln = G.t[r[d]["shed_track"]].get("line")
            if ln and rid in base_roads:
                line_roads.setdefault(ln, [])
                if rid not in line_roads[ln]:
                    line_roads[ln].append(rid)
    for road in spec["roads"]:
        if road["id"] not in routes:
            continue
        st = next(x for x in spec["stations"] if x["id"] == road["station"])
        station = stations.get(st["id"]) or by_structure.get(st["landmark"]) or {}
        rids = [x["id"] for x in spec["roads"] if x["station"] == road["station"] and x["id"] in routes]
        for k in station.get("shed_track_ids", []):
            if k in G.t and k not in used_sheds and G.t[k].get("kind") == "shed":
                e2 = G.t[k].get("ends")
                at_end = e2[1] == "buffer" if isinstance(e2, list) else True
                platforms.append((k, at_end, float(station.get("stop_short_of_buffer_m", STOP_SHORT_M)), rids))
                used_sheds.add(k)
    standing = standing_cars(spec, G, {"ways": ways, "sheds": shed_lines}, spec["stock"], line_roads, platforms)
    # dedupe the drawn country track (out and in ways of one road may share it)
    seen, uniq = set(), []
    for c in country:
        key = (round(c[0][0]), round(c[0][1]), round(c[-1][0]), round(c[-1][1]))
        if key not in seen:
            seen.add(key); uniq.append([[round(p[0], 2), round(p[1], 2)] for p in c])
    lm_by = {x["id"]: x for x in landmarks["landmarks"]}
    out_stations = []
    for st in spec["stations"]:
        # T-3944: a depot built as its own structure (its research massing withdrawn) is placed by its sidecar
        lm = (structure_station(st["structure"]) if st.get("structure") else None) or lm_by.get(st["landmark"])
        if lm:
            out_stations.append({"id": st["id"], "name": st["name"], "landmark": st["landmark"], "e": lm["e"], "n": lm["n"],
                                 "pts": lm.get("pts")})
    # roads that share a way (the Great Central's three, the La Salle Street depot's two, ...) name it
    # once: `ways` holds each way's points and heights, a route's `way` names its entry
    shared_ways = {}
    for r in routes.values():
        for d in ("out", "in"):
            w = r[d]
            key = json.dumps([w["pts"][0], w["pts"][-1], len(w["pts"]), w["key"]])
            if key not in shared_ways:
                shared_ways[key] = (f"w{len(shared_ways)}", {"pts": w.pop("pts"), "y": w.pop("y")})
            else:
                w.pop("pts"); w.pop("y")
            w["way"] = shared_ways[key][0]
    shared_ways_by_id = {k: v for k, v in shared_ways.values()}
    # T-4157: each depot's platforms, one beside each way its passenger trains stand on: the way's first
    # metres (where a standing train is) carried off to the side clear of every other track, toward the
    # depot where both sides are clear; its `door` the end passengers come and go by (the buffer end, or
    # for a depot beside a through track the point nearest the depot)
    pf = spec.get("platforms") or {}
    if pf:
        all_tracks = [t["centreline_local_m"] for t in G.t.values()]
        st_of = {x["id"]: x for x in out_stations}
        for st in out_stations:
            st["platforms"] = []
        for rid, r in routes.items():
            road = base_roads.get(rid)
            if not road or not road.get("station") or road["station"] not in st_of:
                continue
            st = st_of[road["station"]]
            for d in ("out", "in"):
                wid = r[d]["way"]
                if any(x["way"] == wid for x in st["platforms"]):
                    continue
                W = shared_ways_by_id[wid]["pts"]
                stop_s = r[d]["stop_s"]
                plat = platform_line(W, stop_s, pf, all_tracks, (st["e"], st["n"]), through=road["station"] in through)
                if plat:
                    st["platforms"].append({"way": wid, **plat})
                else:
                    problems.append(f"{rid} {d}: no clear side for a platform at {st['id']}")
    doc = {
        "format": "trains_1871/2",
        "ticket": "T-3945",
        "generated_by": GENERATOR,
        "liberty": spec["liberty"],
        "doc": "GENERATED by tools/lay_trains_1871.py from data/transport/trains_1871_spec.json; do not edit. "
               "Each road's `out` and `in` way (named in `ways`, which holds its points `pts` and rail-head heights `y`) runs from "
               "the stop at its depot's buffer (s = 0) to beyond the terrain's edge; `trips` are its trains (t = minutes past midnight: an out trip's "
               "departure, an in trip's arrival); `standing` are cars standing on the yard tracks; `country` is the plain track "
               "laid where a way is carried past the end of the drawn railway.",
        "track_from": "data/railway/1871.json" if from_t3944 else "data/context/1871/plan.json railways (fallback)",
        "rail_top_m": RAIL_TOP_M,
        "speeds": spec["speeds"], "dwell": spec["dwell"], "fire": spec["fire"],
        "stock": spec["stock"], "roads": spec["roads"] + fr_roads, "roads_basis": spec["roads_basis"],
        "freight_basis": spec.get("freight", {}).get("basis"), "locals_basis": spec.get("locals", {}).get("basis"),
        "timetable_doc": spec["timetable"]["doc"], "sources": ["appletons_railway_guide_1869_02", "edwards_chicago_directory_1871"],
        "stations": out_stations,
        "ways": {k: v for k, v in shared_ways.values()},
        "routes": routes,
        "trips": trips,
        "standing": standing,
        "locals": locals_,
        "standing_basis": spec["standing"]["basis"],
        "country": uniq,
        "problems": problems,
    }
    return doc


def encode(doc):
    return json.dumps(doc, separators=(",", ":"), ensure_ascii=False) + "\n"


def main():
    doc = build()
    text = encode(doc)
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text() != text:
            print("lay_trains_1871: data/transport/trains_1871.json is not current; run python3 tools/lay_trains_1871.py")
            return 1
        print(f"lay_trains_1871: current ({len(doc['routes'])} roads, {len(doc['trips'])} trips, {len(doc['standing'])} standing cars)")
        return 0
    OUT.write_text(text)
    print(f"lay_trains_1871: wrote {OUT.relative_to(ROOT)}: {len(doc['routes'])} roads, {len(doc['trips'])} trips, "
          f"{len(doc['standing'])} standing cars, {len(doc['country'])} country runs, track from {doc['track_from']}")
    for p in doc["problems"]:
        print("  problem:", p)
    return 0


if __name__ == "__main__":
    sys.exit(main())
