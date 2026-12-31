#!/usr/bin/env python3
"""T-4023: where the 1871 town's people work, as places on the ground (used by town_people_1871.py).

The owner, 2026-12-06: "make 1871 photo perfect across the board with all buildings people jobs,
people acting and doing tasks and actions as they existed in 1871". Three things are found here
from the drawn city itself, so the people stand where the city is drawn:

- YARDS. The working ground of the big workplaces the 1871 landmarks draw (data/landmarks/1871.json):
  the lumber yards (and the lumber district's), the railways' freight houses, the grain elevators and
  the mills and works. On each, the free ground (inside its footprint, off every pile, house and
  platform drawn on it) gives a few places to work at and a pile beside each, and its house (the yard
  office, the freight house, the elevator house, the mill) a door its hands come and go by.
- DRAY STANDS. A dray standing at the kerb before a commission house's, a store's or a warehouse's door
  on South Water, Lake and North Water streets (the river front's wagon bays, data/context/1871/
  river_work_spots.json, and the walks of those streets), its goods carried between the door and a pile
  on the walk at its tail. Each is the town's photographed farm-box wagon and a standing team
  (data/transport/parked/placements.json), as the other 1871 stand-ins are.
- THE WALK TO WORK. The walks and crossings of the drawn city (data/context/1871.json walk_surfaces)
  as a graph, and the way along it from the walk before a home's door to the walk before its
  workplace's, where that is a short walk (within about 800 m as the crow flies); a longer way is
  not drawn, and the worker goes in at home and comes out at work as before.

All of it is reconstructed (L-1871-people-at-work-4023): the sources place the yards and the trades,
not which hand stood where.
"""
import collections
import heapq
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTEXT = ROOT / "data/context/1871.json"
LANDMARKS = ROOT / "data/landmarks/1871.json"
RIVER_SPOTS = ROOT / "data/context/1871/river_work_spots.json"
DRIVEN = ROOT / "data/transport/driven/loops.json"
RAILWAY = ROOT / "data/railway/1871.json"
HORSE_CARS = ROOT / "data/transport/horse_railways_1871.json"

_CACHE = {}


def _load(path):
    if path not in _CACHE:
        _CACHE[path] = json.loads(path.read_text()) if path.exists() else {}
    return _CACHE[path]


def r1(x):
    return round(x, 1)


def bearing(de, dn):
    return (math.degrees(math.atan2(de, dn)) + 360) % 360


# ── the walks, as renderers/web/js/town-1871.js `walkIndex` reads them ─────────────────────────
CELL_M = 64
FIND_M = 260


class Walks:
    def __init__(self):
        self.rows, self.cells = [], collections.defaultdict(list)
        for s in _load(CONTEXT).get("walk_surfaces", []):
            if s.get("kind") != "walk" or not s.get("width_m", 0) > 0:
                continue
            de, dn = s["b"][0] - s["a"][0], s["b"][1] - s["a"][1]
            length = math.hypot(de, dn)
            if not length > 2:
                continue
            row = {"id": s["id"], "a": s["a"], "b": s["b"], "ue": de / length, "un": dn / length, "length": length, "half": s["width_m"] / 2}
            self.rows.append(row)
            seen = set()
            t = 0.0
            while t <= length + CELL_M / 2:
                q = min(t, length)
                key = (math.floor((s["a"][0] + row["ue"] * q) / CELL_M), math.floor((s["a"][1] + row["un"] * q) / CELL_M))
                if key not in seen:
                    seen.add(key)
                    self.cells[key].append(row)
                t += CELL_M / 2

    def nearest(self, e, n, within=FIND_M):
        best = None
        reach = math.ceil(within / CELL_M)
        ci, cj = math.floor(e / CELL_M), math.floor(n / CELL_M)
        for i in range(ci - reach, ci + reach + 1):
            for j in range(cj - reach, cj + reach + 1):
                for r in self.cells.get((i, j), ()):
                    along = min(r["length"], max(0.0, (e - r["a"][0]) * r["ue"] + (n - r["a"][1]) * r["un"]))
                    d = math.hypot(e - (r["a"][0] + r["ue"] * along), n - (r["a"][1] + r["un"] * along))
                    if d <= within and (best is None or d < best[2]):
                        best = (r, along, d)
        return best

    def door_foot(self, near):
        """The walk and the place along it a door near `near` is found at (town-1871.js `doorNear`)."""
        hit = self.nearest(near[0], near[1])
        if not hit:
            return None
        r, along, _ = hit
        return r, min(r["length"] - 6, max(6, along))


def walks():
    if "walks" not in _CACHE:
        _CACHE["walks"] = Walks()
    return _CACHE["walks"]


# ── the walk graph ──────────────────────────────────────────────────────────────────────────
BRIDGE_JOIN_M = 30.0   # T-4172: a bridge's deck end joins the walk this near it
JOIN_M = 24.0     # walk ends this near each other are joined: a corner, or across a street
SNAP_M = 2.0


class WalkGraph:
    def __init__(self):
        segs = [(s["id"], s["a"], s["b"], s.get("width_m", 2)) for s in _load(CONTEXT).get("walk_surfaces", [])
                if s.get("kind") in ("walk", "crossing") and math.dist(s["a"], s["b"]) > 0.5]
        C = 40.0
        cells = collections.defaultdict(list)
        for k, (_, a, b, _) in enumerate(segs):
            L = math.dist(a, b)
            m = max(1, int(L // (C / 2)))
            seen = set()
            for i in range(m + 1):
                t = i / m
                key = (int((a[0] + (b[0] - a[0]) * t) // C), int((a[1] + (b[1] - a[1]) * t) // C))
                if key not in seen:
                    seen.add(key)
                    cells[key].append(k)
        self.pos, self._nodes = [], {}
        self.adj = collections.defaultdict(dict)
        cuts, links = collections.defaultdict(set), []
        for k, (_, a, b, _) in enumerate(segs):
            for p in (a, b):
                key = (int(p[0] // C), int(p[1] // C))
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        for j in cells.get((key[0] + dx, key[1] + dy), ()):
                            if j == k:
                                continue
                            _, A, B, W = segs[j]
                            ve, vn = B[0] - A[0], B[1] - A[1]
                            t = max(0.0, min(1.0, ((p[0] - A[0]) * ve + (p[1] - A[1]) * vn) / (ve * ve + vn * vn)))
                            if math.dist(p, (A[0] + ve * t, A[1] + vn * t)) <= max(5.0, W / 2 + 2):
                                cuts[j].add(round(t, 4))
                                links.append((p, j, round(t, 4)))
        # T-4172 (L10, left by T-4023: "a walk to work does not cross a bridge"): each street bridge's
        # deck (walk_decks 'bridge', its axis end to end) joins the walks at its two ends, so a way to
        # work may cross the river by it as the town did.
        self.bridges = 0
        bridge_links = []
        for d in _load(CONTEXT).get("walk_decks", []):
            ax = d.get("axis_endpoints")
            if d.get("kind") != "bridge" or not (isinstance(ax, list) and len(ax) == 2):
                continue
            ends_at = []
            for p in ax:
                key = (int(p[0] // C), int(p[1] // C))
                best = None
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        for j in cells.get((key[0] + dx, key[1] + dy), ()):
                            _, A, B, _ = segs[j]
                            ve, vn = B[0] - A[0], B[1] - A[1]
                            l2 = ve * ve + vn * vn
                            t = max(0.0, min(1.0, ((p[0] - A[0]) * ve + (p[1] - A[1]) * vn) / l2)) if l2 else 0.0
                            q = (A[0] + ve * t, A[1] + vn * t)
                            dd = math.dist(p, q)
                            if dd <= BRIDGE_JOIN_M and (best is None or dd < best[0]):
                                best = (dd, j, round(t, 4), q)
                if best:
                    ends_at.append(best)
            if len(ends_at) == 2 and math.dist(ends_at[0][3], ends_at[1][3]) > 0.6 * math.dist(*ax):
                (_, ja, ta, qa), (_, jb, tb, qb) = ends_at
                cuts[ja].add(ta)
                cuts[jb].add(tb)
                bridge_links.append((ja, ta, jb, tb))
                self.bridges += 1
        at = lambda k, t: (segs[k][1][0] + (segs[k][2][0] - segs[k][1][0]) * t, segs[k][1][1] + (segs[k][2][1] - segs[k][1][1]) * t)
        self.ends = {}
        for k, (sid, a, b, _) in enumerate(segs):
            ts = sorted({0.0, 1.0} | cuts.get(k, set()))
            ids = [self.node(at(k, t)) for t in ts]
            for i in range(len(ids) - 1):
                self.link(ids[i], ids[i + 1])
            self.ends[sid] = (ids[0], ids[-1])
        for p, j, t in links:
            self.link(self.node(p), self.node(at(j, t)))
        for ja, ta, jb, tb in bridge_links:
            self.link(self.node(at(ja, ta)), self.node(at(jb, tb)))
        ends = {i for pair in self.ends.values() for i in pair}
        grid = collections.defaultdict(list)
        for i in ends:
            grid[(int(self.pos[i][0] // JOIN_M), int(self.pos[i][1] // JOIN_M))].append(i)
        for i in ends:
            gx, gy = int(self.pos[i][0] // JOIN_M), int(self.pos[i][1] // JOIN_M)
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for j in grid.get((gx + dx, gy + dy), ()):
                        if j > i and math.dist(self.pos[i], self.pos[j]) < JOIN_M:
                            self.link(i, j)

    def node(self, p):
        k = (round(p[0] / SNAP_M), round(p[1] / SNAP_M))
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                q = self._nodes.get((k[0] + dx, k[1] + dy))
                if q is not None and math.dist(self.pos[q], p) < SNAP_M:
                    return q
        self._nodes[k] = len(self.pos)
        self.pos.append((p[0], p[1]))
        return self._nodes[k]

    def link(self, i, j):
        if i != j:
            L = math.dist(self.pos[i], self.pos[j])
            self.adj[i][j] = L
            self.adj[j][i] = L

    def way(self, starts, goals, limit):
        """A* from {node: cost} to {node: cost to the end}: (nodes, length) or None past `limit` m."""
        gx = sum(self.pos[g][0] for g in goals) / len(goals)
        gy = sum(self.pos[g][1] for g in goals) / len(goals)
        h = lambda i: math.hypot(self.pos[i][0] - gx, self.pos[i][1] - gy) * 0.98 - 20
        best, prev, heap = {}, {}, []
        for s, c in starts.items():
            best[s] = c
            heapq.heappush(heap, (c + max(0, h(s)), c, s))
        done = None
        while heap:
            f, c, i = heapq.heappop(heap)
            if c > best.get(i, 1e18) or f > limit:
                if f > limit:
                    break
                continue
            if i in goals:
                total = c + goals[i]
                if done is None or total < done[1]:
                    done = (i, total)
                if f >= done[1]:
                    break
            for j, L in self.adj[i].items():
                cj = c + L
                if cj < best.get(j, 1e18):
                    best[j], prev[j] = cj, i
                    heapq.heappush(heap, (cj + max(0, h(j)), cj, j))
        if not done or done[1] > limit:
            return None
        path, i = [done[0]], done[0]
        while i in prev:
            i = prev[i]
            path.append(i)
        return path[::-1], done[1]


def graph():
    if "graph" not in _CACHE:
        _CACHE["graph"] = WalkGraph()
    return _CACHE["graph"]


COMMUTE_STRAIGHT_M = 800    # the coordinator, T-4023: a walk to work drawn within about 800 m
COMMUTE_ROUTE_M = 1150      # and no further than this along the walks


def simplify(pts, tol=0.8):
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, b, c = out[-1], pts[i], pts[i + 1]
        ve, vn = c[0] - a[0], c[1] - a[1]
        L = math.hypot(ve, vn)
        off = abs((b[0] - a[0]) * vn - (b[1] - a[1]) * ve) / L if L > 1e-6 else math.dist(a, b)
        if off > tol:
            out.append(b)
    if len(pts) > 1:
        out.append(pts[-1])
    return out


def commute(home_near, work_near):
    """The way along the walks from the walk before a home's door to the walk before its workplace's:
    ([[e, n], ...] the corners between, length m), or None where it is not a short walk."""
    if math.dist(home_near, work_near) > COMMUTE_STRAIGHT_M:
        return None
    W = walks()
    a, b = W.door_foot(home_near), W.door_foot(work_near)
    if not a or not b:
        return None
    (ra, ta), (rb, tb) = a, b
    if ra["id"] == rb["id"]:
        return [], abs(ta - tb)
    G = graph()
    ea, eb = G.ends.get(ra["id"]), G.ends.get(rb["id"])
    if not ea or not eb:
        return None
    starts = {ea[0]: ta, ea[1]: ra["length"] - ta}
    goals = {eb[0]: tb, eb[1]: rb["length"] - tb}
    got = G.way(starts, goals, COMMUTE_ROUTE_M)
    if not got:
        return None
    path, length = got
    pts = simplify([G.pos[i] for i in path])
    return [[r1(p[0]), r1(p[1])] for p in pts], round(length)


# ── the yards ───────────────────────────────────────────────────────────────────────────────
YARD_CAP = {"lumber": 6, "freight": 10, "elevator": 6, "mill": 8, "track": 4}
MILLS = {"oriental_mills_1871", "south_side_gas_works_1871", "mccormick_reaper_works_1871", "north_chicago_rolling_mill_1871",
         # T-4172 (L10, left by T-4023: "the packing houses ... have no hands of their own yet"): the
         # slaughter and packing houses the landmarks draw, their yard hands as a works' are.
         "morris_slaughter_house_1871", "works4007_turner_s_city_slaughter_house_j_s_smith__1871"}
FREE_STEP_M = 1.0


def yard_kind(L):
    i, k = L["id"], L.get("kind")
    if L.get("beyond_context"):
        return None
    if k == "yard" and "lumber" in i:
        return "lumber"
    if k == "shed" and "freight" in i:
        return "freight"
    if k == "elevator":
        return "elevator"
    if i in MILLS:
        return "mill"
    return None


def _frame(L):
    t = math.radians(L["bearing"])
    u, v = (math.sin(t), math.cos(t)), (math.cos(t), -math.sin(t))
    return lambda x, z: (L["e"] + x * v[0] + z * u[0], L["n"] + x * v[1] + z * u[1])


def _free(L, x, z, pad=0.75):
    for p in L["parts"]:
        if p[3] > 1.6:
            continue
        _, dx, dz, _, w, _, d = p[:7]
        if abs(x - dx) < w / 2 + pad and abs(z - dz) < d / 2 + pad:
            return False
    return True


def _house(L, kind):
    """The part its hands come and go by: the yard office, or the house itself (the largest on the ground)."""
    ground = [p for p in L["parts"] if p[0] == "box" and p[3] < 0.5]
    if kind == "lumber":
        office = [p for p in ground if p[7] == "frame_white"]
        if office:
            return office[0]
    return max(ground, key=lambda p: p[4] * p[6]) if ground else None


RAILWAY = ROOT / "data/railway/1871.json"


def _rails():
    """The 1871 railway's track centre lines, indexed by 32 m cell."""
    if "rails" not in _CACHE:
        cells = collections.defaultdict(list)
        for t in _load(RAILWAY).get("tracks", []):
            line = t.get("centreline_local_m") or []
            for i in range(len(line) - 1):
                a, b = line[i], line[i + 1]
                for q in (a, b, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)):
                    cells[(int(q[0] // 32), int(q[1] // 32))].append((a, b))
        _CACHE["rails"] = cells
    return _CACHE["rails"]


def _off_rails(p, clear=3.0):
    cells, gx, gy = _rails(), int(p[0] // 32), int(p[1] // 32)
    return all(_seg_dist(p, a, b) >= clear for dx in (-1, 0, 1) for dy in (-1, 0, 1) for a, b in cells.get((gx + dx, gy + dy), ()))


def _freight_ground(L):
    """A freight house's hands work on the ground beside its team platform (the wagons' side, the wider
    one), where the goods come down off the platform to the teams; they come and go by its gable door."""
    at = _frame(L)
    plat = max((p for p in L["parts"] if p[7] == "timber_pier"), key=lambda p: p[4], default=None)
    house = _house(L, "freight")
    if not plat or not house:
        return None, None, None
    side = 1 if plat[1] > house[1] else -1
    x0 = plat[1] + side * (plat[4] / 2 + 0.8)
    pts = []
    for i in range(5):
        x = x0 + side * i * FREE_STEP_M
        z = -L["d"] / 2 + 3
        while z <= L["d"] / 2 - 3:
            if _off_rails(at(x, z)):
                pts.append((x, z))
            z += FREE_STEP_M
    end = min((-1, 1), key=lambda sz: sum(1 for p in pts if p[1] * sz > 0) * -1)
    fz = house[2] + end * house[6] / 2
    return pts, ((house[1] + side * (house[4] / 2 - 2), fz), (0, end)), house


def yard_places(L, kind):
    at = _frame(L)
    W, D = L["w"], L["d"]
    pts = []
    if kind == "freight":
        pts, face, house = _freight_ground(L)
        if not pts or len(pts) < 6:
            return None
    else:
        face = None
        x = -W / 2 + 0.6
        while x <= W / 2 - 0.6:
            z = -D / 2 + 0.6
            while z <= D / 2 - 0.6:
                if _free(L, x, z):
                    pts.append((x, z))
                z += FREE_STEP_M
            x += FREE_STEP_M
        house = _house(L, kind)
        if len(pts) < 6 or not house:
            return None
    # The door: on the house's face nearest the middle of the free ground, kept off its corners.
    cx, cz = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
    _, hx, hz, _, hw, _, hd = house[:7]
    faces = []
    for sx in (-1, 1):
        fz = min(hz + hd / 2 - 1.5, max(hz - hd / 2 + 1.5, cz))
        faces.append(((hx + sx * hw / 2, fz), (sx, 0)))
    for sz in (-1, 1):
        fx = min(hx + hw / 2 - 1.5, max(hx - hw / 2 + 1.5, cx))
        faces.append(((fx, hz + sz * hd / 2), (0, sz)))
    faces = [f for f in faces if _free(L, f[0][0] + f[1][0] * 1.2, f[0][1] + f[1][1] * 1.2, pad=0.3)] or faces
    (fx, fz), (ox, oz) = face or min(faces, key=lambda f: math.hypot(f[0][0] - cx, f[0][1] - cz))
    leaf, step = at(fx + ox * 0.05, fz + oz * 0.05), at(fx + ox * 0.8, fz + oz * 0.8)
    out_deg = bearing(step[0] - leaf[0], step[1] - leaf[1])
    # The places to work at, spread over the free ground near the door, and a pile beside each.
    near = sorted(pts, key=lambda p: math.hypot(p[0] - fx, p[1] - fz))[:400]
    n = min(YARD_CAP[kind], max(2, len(near) // 25))
    chosen = [min(near, key=lambda p: math.hypot(p[0] - fx - ox * 3, p[1] - fz - oz * 3))]
    while len(chosen) < n:
        far = max(near, key=lambda p: min(math.hypot(p[0] - q[0], p[1] - q[1]) for q in chosen))
        if min(math.hypot(far[0] - q[0], far[1] - q[1]) for q in chosen) < 3.5:
            break
        chosen.append(far)
    spots, piles, used = [], [], set(chosen)
    for s in chosen:
        cands = [p for p in pts if p not in used and 3.5 <= math.hypot(p[0] - s[0], p[1] - s[1]) <= 8]
        if not cands:
            continue
        p = min(cands, key=lambda q: abs(math.hypot(q[0] - s[0], q[1] - s[1]) - 5.5))
        used.add(p)
        se, sn = at(*s)
        pe, pn = at(*p)
        spots.append([r1(se), r1(sn), round(bearing(pe - se, pn - sn))])
        piles.append([r1(pe), r1(pn), round(bearing(se - pe, sn - pn))])
    if len(spots) < 2:
        return None
    return {"door": {"leaf": [r1(leaf[0]), r1(leaf[1])], "step": [r1(step[0]), r1(step[1])], "outward_deg": round(out_deg, 1)},
            "spots": spots, "piles": piles}


SIDECARS = ROOT / "data/sidecars/1871"
# T-4172 (L10, left by T-4023: "the 11 elevators drawn as structures ... have no hands of their own"):
# the grain elevators the 1871 scene draws as structures (data/sidecars/1871), each with its railway
# track and box cars along its land face (composition `timbers` line, `a box car at the doors`).
ELEVATOR_STRUCTURES = ("armour_dole_elevator_1871", "central_elevator_a_1871", "central_elevator_b_1871", "galena_elevator_1871",
                       "illinois_river_elevator_1871", "munger_armour_elevator_1871", "national_elevator_1871",
                       "rock_island_elevator_a_1871", "rock_island_elevator_b_1871", "wheeler_elevator_franklin_1871")


def elevator_places(sid):
    """An elevator structure's hands work at the box cars' doors, in the strip between its land face and the
    track (the scoopers' and the sack men's ground), and come and go by its land face's door."""
    path = SIDECARS / f"{sid}.json"
    if not path.exists():
        return None, None
    side = json.loads(path.read_text())
    pl = side["placement"]
    th = math.radians(pl.get("rotation_deg") or 0)
    c, s_ = math.cos(th), math.sin(th)
    e0, n0 = pl.get("local_e") or 0, pl.get("local_n") or 0
    to_world = lambda u, v: (e0 + u * c + v * s_, n0 - u * s_ + v * c)
    comp = (side.get("attributes", {}).get("composition") or {}).get("value") or {}
    cars = [b["box"] for b in comp.get("blocks", []) if "box car" in b.get("name", "")]
    if not cars:
        return None, side
    face_u = max(p[0] for p in side["footprint"]["polygon"])
    u = (face_u + min(b[0] for b in cars)) / 2          # the middle of the strip at the cars' doors
    spots, piles = [], []
    for b in cars:
        vc = (b[1] + b[3]) / 2
        for dv in (-2.2, 2.2):
            se, sn = to_world(u, vc + dv)
            pe, pn = to_world(u, vc + dv + (5.5 if dv > 0 else -5.5))
            spots.append([r1(se), r1(sn), round(bearing(pe - se, pn - sn))])
            piles.append([r1(pe), r1(pn), round(bearing(se - pe, sn - pn))])
    vd = (cars[0][1] + cars[0][3]) / 2
    leaf, step = to_world(face_u + 0.05, vd), to_world(face_u + 0.8, vd)
    return {"door": {"leaf": [r1(leaf[0]), r1(leaf[1])], "step": [r1(step[0]), r1(step[1])],
                     "outward_deg": round(bearing(step[0] - leaf[0], step[1] - leaf[1]), 1)},
            "spots": spots, "piles": piles}, side


# T-4172 (L10, left by T-4023: "rail track gangs have no hands"): a section gang works the track near each
# railway freight house, its tool house: on the ballast shoulder a pace off the nearest track (never
# between the rails, where the trains run), the ties and rails piled beside. Reconstructed.
TRACK_SHOULDER_M = 2.6
TRACK_FROM_M, TRACK_TO_M = 20.0, 140.0


def _along(line, cum, q):
    """The point `q` metres along a polyline, and its unit direction there."""
    q = max(0.0, min(cum[-1], q))
    for i in range(len(line) - 1):
        if cum[i + 1] >= q and cum[i + 1] > cum[i]:
            a, b = line[i], line[i + 1]
            L = cum[i + 1] - cum[i]
            t = (q - cum[i]) / L
            return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t), ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
    a, b = line[-2], line[-1]
    L = math.dist(a, b) or 1.0
    return tuple(b), ((b[0] - a[0]) / L, (b[1] - a[1]) / L)


def track_places(freight):
    """The nearest stretch of track, TRACK_FROM_M to TRACK_TO_M from the freight house's door, with a free
    ballast shoulder (clear of every other track) on one side: four places on it, a pile beside each."""
    door = freight["places"]["door"]
    de, dn = door["step"]
    cands = []
    for t in _load(RAILWAY).get("tracks", []):
        line = t.get("centreline_local_m") or []
        if len(line) < 2:
            continue
        cum = [0.0]
        for i in range(len(line) - 1):
            cum.append(cum[-1] + math.dist(line[i], line[i + 1]))
        if cum[-1] < 40:
            continue
        best = None
        for i in range(len(line) - 1):
            a, b = line[i], line[i + 1]
            L = cum[i + 1] - cum[i]
            if L <= 0:
                continue
            t = max(0.0, min(1.0, ((de - a[0]) * (b[0] - a[0]) + (dn - a[1]) * (b[1] - a[1])) / (L * L)))
            d = math.hypot(a[0] + (b[0] - a[0]) * t - de, a[1] + (b[1] - a[1]) * t - dn)
            if best is None or d < best[0]:
                best = (d, cum[i] + t * L)
        if best and TRACK_FROM_M <= best[0] <= TRACK_TO_M:
            cands.append((best[0], line, cum, max(14.0, min(cum[-1] - 14.0, best[1]))))
    for _, line, cum, q0 in sorted(cands, key=lambda c: c[0]):
        for sgn in (1, -1):
            spots, piles = [], []
            for k in (-1.5, -0.5, 0.5, 1.5):
                (pe0, pn0), (ue, un) = _along(line, cum, q0 + k * 6.0)
                ne, nn = -un * sgn, ue * sgn
                se, sn = pe0 + ne * TRACK_SHOULDER_M, pn0 + nn * TRACK_SHOULDER_M
                pe, pn = se + ne * 2.0, sn + nn * 2.0
                if not (_off_rails((se, sn), clear=TRACK_SHOULDER_M - 0.2) and _off_rails((pe, pn), clear=TRACK_SHOULDER_M - 0.2)):
                    break
                spots.append([r1(se), r1(sn), round(bearing(ue, un))])
                piles.append([r1(pe), r1(pn), round(bearing(-ue, -un))])
            if len(spots) == 4:
                return {"door": dict(door), "spots": spots, "piles": piles}
    return None


def yards():
    """[{id, kind, name, e, n, cap, places}] for every working ground of the 1871 landmarks."""
    if "yards" in _CACHE:
        return _CACHE["yards"]
    out = []
    for L in _load(LANDMARKS).get("landmarks", []):
        kind = yard_kind(L)
        if not kind:
            continue
        places = yard_places(L, kind)
        if not places:
            continue
        out.append({"id": L["id"], "kind": kind, "name": L["name"], "e": L["e"], "n": L["n"],
                    "cap": min(YARD_CAP[kind], 2 * len(places["spots"])), "places": places, "burned": bool(L.get("burned_1871"))})
    for sid in ELEVATOR_STRUCTURES:
        places, side = elevator_places(sid)
        if not places:
            continue
        pl = side["placement"]
        fate = (((side.get("attributes", {}).get("composition") or {}).get("value") or {}).get("fire") or {}).get("fate")
        out.append({"id": sid, "kind": "elevator", "name": side.get("name", sid), "e": pl["local_e"], "n": pl["local_n"],
                    "cap": min(YARD_CAP["elevator"], 2 * len(places["spots"])), "places": places, "burned": fate == "burned"})
    for y in [y for y in out if y["kind"] == "freight"]:
        places = track_places(y)
        if places:
            out.append({"id": f"{y['id']}_track", "kind": "track", "name": f"the track by {y['name'][0].lower() + y['name'][1:] if y['name'].startswith('The ') else y['name']}",
                        "e": y["e"], "n": y["n"], "cap": min(YARD_CAP["track"], 2 * len(places["spots"])), "places": places, "burned": y["burned"]})
    _CACHE["yards"] = out
    return out


# ── the dray stands ─────────────────────────────────────────────────────────────────────────
STAND_APART_M = 36    # a phone draws a standing team within 30 m: at most one or two in sight
WAGON_HALF_W = 0.95
STREETS = (("south_water_street", "South Water Street", 7), ("lake_street", "Lake Street", 5), ("north_water_street", "North Water Street", 4))
STREET_SPAN = {"lake_street": (260, 1150), "north_water_street": (260, 1000), "south_water_street": (300, 1150)}


def _roads():
    return [s for s in _load(CONTEXT).get("walk_surfaces", []) if s.get("kind") == "road"]


TRACK_CLEAR_M = 3.8   # half a coach and the wagon's length behind its middle, whichever way it stands
HIRED_CLEAR_M = 2.4   # half an omnibus, half a wagon and a hand's breadth (check_1871_lines_clear.py)


def _driven_lines():
    """The 1871 teams' driven rounds and the horse cars' rails: a standing dray keeps clear of both."""
    out = [r["route"]["points_enu_m"] for r in _load(DRIVEN).get("rows", [])
           if str(r.get("scene")) == "1871" and isinstance(r.get("route", {}).get("points_enu_m"), list)]
    out += [r["pts"] for r in _load(HORSE_CARS).get("rails", []) if isinstance(r.get("pts"), list)]
    return out


def _hired_lines():
    """The omnibuses' and hacks' rounds, which pass a kerb closer than a team is driven."""
    return [r["loop"] for key in ("omnibus", "hacks") for r in _load(HORSE_CARS).get(key, {}).get("runs", [])]


def _track_lines():
    """The railways' tracks as they are laid."""
    return [r["centreline_local_m"] for r in _load(RAILWAY)["tracks"]]


def _seg_dist(p, a, b):
    ve, vn = b[0] - a[0], b[1] - a[1]
    l2 = ve * ve + vn * vn
    t = max(0.0, min(1.0, ((p[0] - a[0]) * ve + (p[1] - a[1]) * vn) / l2)) if l2 else 0.0
    return math.hypot(p[0] - a[0] - ve * t, p[1] - a[1] - vn * t)


def dray_stands():
    """[{id, street, words, wagon: [e, n], bearing_deg, near: [e, n], pile: [e, n, h]}]: a dray at the kerb."""
    if "stands" in _CACHE:
        return _CACHE["stands"]
    W = walks()
    roads = _roads()
    driven, hired, tracks = _driven_lines(), _hired_lines(), _track_lines()
    out = []
    for prefix, street, want in STREETS:
        lo, hi = STREET_SPAN[prefix]
        rows = sorted((r for r in W.rows if r["id"].startswith(prefix + "_") and r["length"] > 24
                       and lo <= (r["a"][0] + r["b"][0]) / 2 <= hi), key=lambda r: r["id"])
        picked = []
        for r in rows:
            along = r["length"] / 2
            foot = (r["a"][0] + r["ue"] * along, r["a"][1] + r["un"] * along)
            road = min((s for s in roads if s["id"].startswith(prefix + "_")), default=None,
                       key=lambda s: _seg_dist(foot, s["a"], s["b"]))
            if not road or _seg_dist(foot, road["a"], road["b"]) > 16:
                continue
            ne, nn = -r["un"], r["ue"]
            ra, rb = road["a"], road["b"]
            mid = ((ra[0] + rb[0]) / 2, (ra[1] + rb[1]) / 2)
            if (mid[0] - foot[0]) * ne + (mid[1] - foot[1]) * nn < 0:
                ne, nn = -ne, -nn          # toward the roadway
            off = r["half"] + 0.35 + WAGON_HALF_W
            wagon = (foot[0] + ne * off, foot[1] + nn * off)
            # Kept to the right: the kerb on the wagon's right, as the teams drive.
            de, dn = r["ue"], r["un"]
            if dn * (-ne) + (-de) * (-nn) < 0:
                de, dn = -de, -dn
            if any(math.dist(wagon, q) < STAND_APART_M for q in [s["wagon"] for s in picked] + [s["wagon"] for s in out]):
                continue
            if any(_seg_dist(wagon, line[i], line[i + 1]) < 3.2 for line in driven for i in range(len(line) - 1)):
                continue
            if any(_seg_dist(wagon, line[i], line[i + 1]) < HIRED_CLEAR_M for line in hired for i in range(len(line) - 1)):
                continue
            if any(_seg_dist(wagon, line[i], line[i + 1]) < TRACK_CLEAR_M for line in tracks for i in range(len(line) - 1)):
                continue
            tail = (wagon[0] - de * 1.9, wagon[1] - dn * 1.9)
            pile = (tail[0] - ne * (off - r["half"] * 0.55), tail[1] - nn * (off - r["half"] * 0.55))
            picked.append({"street": street, "row": r["id"], "wagon": [round(wagon[0], 2), round(wagon[1], 2)],
                           "bearing_deg": round(bearing(de, dn), 1), "near": [r1(foot[0]), r1(foot[1])],
                           "pile": [r1(pile[0]), r1(pile[1]), round(bearing(-ne, -nn))]})
        step = max(1, len(picked) // want)
        out.extend(picked[::step][:want])
    for i, s in enumerate(out):
        s["id"] = f"dray_stand_1871_{i + 1:02d}"
    _CACHE["stands"] = out
    return out


if __name__ == "__main__":
    import sys
    import time
    t0 = time.time()
    ys = yards()
    print(f"{len(ys)} yards:", collections.Counter(y["kind"] for y in ys), f"{time.time() - t0:.1f} s")
    for y in ys:
        print(" ", y["kind"], y["id"], len(y["places"]["spots"]), "places, cap", y["cap"])
    ds = dray_stands()
    print(f"{len(ds)} dray stands:", collections.Counter(s["street"] for s in ds))
    t0 = time.time()
    print(commute([846, -480], [700, -112]), f"{time.time() - t0:.1f} s")
    sys.exit(0)
