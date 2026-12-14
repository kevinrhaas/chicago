#!/usr/bin/env python3
"""No 1871 named structure stands on a plank walk or out in a street (T-4167, W7).

    python3 tools/seat_1871_structures_off_streets.py            # report, change nothing
    python3 tools/seat_1871_structures_off_streets.py --write    # re-seat the records, then run
                                                                 #   tools/compile_scene.py --all
    python3 tools/seat_1871_structures_off_streets.py --check    # exit 1 on any structure on a walk
    python3 tools/seat_1871_structures_off_streets.py --self-test

T-4117 (Kevin, 2026-12-09, State Street by Harmon Court: "the building is in the sidewalk") stepped
the generated landmarks of data/landmarks/1871.json off the walks. The scene's own structures
(data/structures/*_1871.json, compiled to data/sidecars/1871) were left: 82 of them reached onto a
walk or a carriageway by their recorded footprint, most because they were set on the 1871 plan's
street lines before T-4015..T-4017 drew the West, South and North-west streets from the 1870 map,
or before the core's lines were re-read. Holy Family stood twelve metres out in Twelfth Street.

Each record was set "on the 1871 plan's own street lines" (its position note says so), so the
repair is to set it on the plan's lines as the plan now draws them: the footprint is moved, whole
and unturned, the least distance that takes it off every walk (it may touch a walk's outer edge,
the building line, within GRACE_M). A move that would set it on another structure, on another
street, or more than SHIFT_MAX_M from where it stood is refused, and the record stays where its
source puts it, listed in REFUSED with the reason. The move is written into the record's position
and appended to its position note, so the card's "placed by" says it.

Grounds that ARE a public square or yard (their railing on the walk's line) and anything anchored
on water are not judged.
"""
from __future__ import annotations

import argparse
import glob
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTEXT = ROOT / "data" / "context" / "1871.json"
SCENE = ROOT / "data" / "scenes" / "1871.json"
SIDECARS = ROOT / "data" / "sidecars" / "1871"
STRUCTURES = ROOT / "data" / "structures"
LANDMARKS = ROOT / "data" / "landmarks" / "1871.json"

GRACE_M = 0.15        # a footprint may touch the walk's outer edge, as tools/build_landmarks.py WALK_GRACE_M
CLEAR_M = 0.05        # how far past the walk's edge a moved footprint is set
SHIFT_MAX_M = 24.0    # as far as tools/build_landmarks.py WALK_SHIFT_M steps a landmark; further is refused
LATERAL_MAX_M = 12     # how far along its street a footprint may step to clear a neighbour
ALLEY_W_M = 7.0       # a "place" (Couch, Calhoun, Marble) this wide or less is an alley, not a street
TICKET = "T-4167"

# Grounds whose edge is the square's own railing, on the walk's building line by design.
FIXED_LANDMARK_KINDS = ("pier", "yard", "pens", "gasworks", "works", "elevator")
GROUND_KINDS = ("_square_", "_grounds_", "_cemetery_", "_park_")
# Refused in writing: a record the move cannot take off the walk without breaking what its source
# says. Filled from the --write run's report; each must still be on a walk (--check says so).
MILL = "union_rolling_mill_1871"
MILL_GRID = {"grid_ns_025_01719", "grid_ew_013_03628", "grid_ew_014_03682"}
REFUSED: dict[str, str] = {
    MILL:
        "the Sanborn 1868–9 sheet 24 inset gives the works a 184 m footprint across two reconstructed "
        "east-west grid lines 134 m apart and one north-south line. No move within 24 m clears them. "
        "Keep the riverside works until the street ends here can be traced (L-1871-story-places-4175)",
    "michigan_southern_rock_island_depot_1871":
        "its train house runs the whole block from Van Buren Street to Jackson Street (T-3996, at the head of "
        "LaSalle Street), and the plan's two walks are closer together than its recorded length; it laps "
        "Van Buren Street's walk by 0.7 m",
    "moseley_school_1871":
        "the plan draws Michigan Avenue twice here, the 1870 map's reading and the eased arterial 10 to 35 m "
        "east of it, and the school's lot lies between them; it moves when the doubled avenue is taken out",
    "protestant_orphan_asylum_1871":
        "the plan draws Michigan Avenue twice here, the 1870 map's reading and the eased arterial 10 to 35 m "
        "east of it, and the asylum's lot lies between them; it moves when the doubled avenue is taken out",
}


def load(p):
    return json.loads(Path(p).read_text())


def seg_dist(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = dx * dx + dy * dy
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) if L else 0.0
    return math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy), (a[0] + t * dx, a[1] + t * dy)


def edge_points(P, step=0.5):
    out = []
    for i in range(len(P)):
        a, b = P[i], P[(i + 1) % len(P)]
        n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / step))
        out += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n)]
    return out


def inside(x, y, P):
    r = False
    j = len(P) - 1
    for i in range(len(P)):
        a, b = P[i], P[j]
        if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]:
            r = not r
        j = i
    return r


def polys_cross(P, Q):
    """Two footprints overlap by more than a touch (a vertex or edge sample well inside the other)."""
    def deep(A, B):
        for x, y in edge_points(A, 0.5):
            if inside(x, y, B) and min(seg_dist((x, y), B[i], B[(i + 1) % len(B)])[0] for i in range(len(B))) > 0.3:
                return True
        return False
    return deep(P, Q) or deep(Q, P)


class Streets:
    def __init__(self, ctx):
        self.segs = []
        for s in ctx["streets"]:
            hw = s["width_m"] / 2 + s.get("walk_m", 0)
            self.segs.append((s["a"], s["b"], hw, s["width_m"] <= ALLEY_W_M, s.get("name") or s["street_id"]))
        self.cells = {}
        for k, (a, b, hw, _alley, _n) in enumerate(self.segs):
            e0, e1 = min(a[0], b[0]) - hw, max(a[0], b[0]) + hw
            n0, n1 = min(a[1], b[1]) - hw, max(a[1], b[1]) + hw
            for i in range(int(e0 // 50), int(e1 // 50) + 1):
                for j in range(int(n0 // 50), int(n1 // 50) + 1):
                    self.cells.setdefault((i, j), []).append(k)

    def near(self, P):
        e0, e1 = min(p[0] for p in P), max(p[0] for p in P)
        n0, n1 = min(p[1] for p in P), max(p[1] for p in P)
        ks = set()
        for i in range(int(e0 // 50) - 1, int(e1 // 50) + 2):
            for j in range(int(n0 // 50) - 1, int(n1 // 50) + 2):
                ks.update(self.cells.get((i, j), ()))
        return [self.segs[k] for k in sorted(ks)]

    def reach(self, P, alleys=True):
        """The deepest reach of footprint P onto a walk or street: (depth, push vector, name, alley)."""
        best = None
        cx, cy = sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)
        pts = edge_points(P, 0.5)
        for a, b, hw, alley, name in self.near(P):
            if alley and not alleys:
                continue
            for q in pts:
                d, foot = seg_dist(q, a, b)
                depth = hw - GRACE_M - d
                if depth <= 0:
                    continue
                # The push is along the street's normal, signed toward the side of the street's
                # line the body's centre lies on.
                sx, sy = b[0] - a[0], b[1] - a[1]
                sl = math.hypot(sx, sy) or 1.0
                nx, ny = -sy / sl, sx / sl
                side = (cx - a[0]) * nx + (cy - a[1]) * ny
                if abs(side) < 1e-6:
                    side = (q[0] - foot[0]) * nx + (q[1] - foot[1]) * ny
                if side < 0:
                    nx, ny = -nx, -ny
                need = hw - GRACE_M + CLEAR_M - (q[0] - foot[0]) * nx - (q[1] - foot[1]) * ny
                if best is None or need > best[0]:
                    best = (need, (nx * need, ny * need), name, alley)
        return best


def world_poly(sc):
    p = sc["placement"]
    th = math.radians(p.get("rotation_deg", 0))
    c, s = math.cos(th), math.sin(th)
    fp = sc["footprint"]
    polys = fp.get("polygons") or [fp.get("polygon")]
    return [[(p["local_e"] + u * c + v * s, p["local_n"] - u * s + v * c) for u, v in poly] for poly in polys if poly]


def judged(sid, sc):
    if not sc.get("footprint") or "placement" not in sc or sc.get("drawn_by"):
        return False
    if sc["placement"].get("vertical_anchor") == "water":
        return False
    return not any(k in f"_{sid}_" for k in GROUND_KINDS)


def seat(P_list, streets, others, alleys=True):
    """The least move that takes every part off the walks: (de, dn, names) or None with a reason."""
    de = dn = 0.0
    names = []
    for _ in range(60):
        moved = [[(x + de, y + dn) for x, y in P] for P in P_list]
        hit = None
        for P in moved:
            r = streets.reach(P, alleys)
            if r and (hit is None or r[0] > hit[0]):
                hit = r
        if hit is None:
            break
        de += hit[1][0]
        dn += hit[1][1]
        if hit[2] not in names:
            names.append(hit[2])
        if math.hypot(de, dn) > SHIFT_MAX_M:
            return None, f"no ground off the walks within {SHIFT_MAX_M:g} m (pushed by {', '.join(map(str, names))})"
    else:
        return None, f"walks on both sides closer than the footprint is deep ({', '.join(map(str, names))})"
    moved = [[(x + de, y + dn) for x, y in P] for P in P_list]
    hit = [oid for oid, Q in others if any(polys_cross(P, Q) for P in moved)]
    if hit:
        return None, "the move would set it on " + ", ".join(sorted(set(hit)))
    return (de, dn, names), None


def seat_with(sid, P_list, streets, scs, placed, alleys=True):
    """seat(), and where the move would set it on a neighbouring scene structure (a row of fronts
    built against one another), the neighbours go with it, by the same move, if that leaves every
    one of them off the walks and off everything else."""
    others = others_for(sid, scs, placed)
    got, why = seat(P_list, streets, others, alleys)
    if got is None and not why.startswith("the move would set it on "):
        # A footprint astride a street's wandering line is pushed both ways by its pieces: look
        # for the nearest clear ground round it instead (rings of RING_M, 72 bearings).
        got2 = ring_search(P_list, streets, others, alleys)
        if got2:
            return got2, None, []
    if got or not why.startswith("the move would set it on "):
        return got, why, []
    # Along its street first: a school set beside its church steps along the walk, not into it.
    base = seat(P_list, streets, [], alleys)[0]
    if base and math.hypot(base[0], base[1]) > 1e-6:
        L = math.hypot(base[0], base[1])
        ax, ay = -base[1] / L, base[0] / L
        for k in range(1, 2 * LATERAL_MAX_M + 1):
            t = ((k + 1) // 2) * (1 if k % 2 else -1)
            Q_list = [[(x + ax * t, y + ay * t) for x, y in P] for P in P_list]
            g2, _w2 = seat(Q_list, streets, others, alleys)
            if g2:
                return (g2[0] + ax * t, g2[1] + ay * t, g2[2]), None, []
    de, dn = seat(P_list, streets, [], alleys)[0][:2]
    group = {sid}
    frontier = [sid]
    polys = {sid: [[(x + de, y + dn) for x, y in P] for P in P_list]}
    scd = dict(scs)
    for _ in range(4):
        new = []
        for oid, Q in others_for(None, scs, placed):
            if oid in group:
                continue
            if any(polys_cross(P, Q) for g in group for P in polys[g]):
                if oid not in scd or not judged(oid, scd[oid]):
                    return None, why, []
                group.add(oid)
                polys[oid] = [[(x + de, y + dn) for x, y in P] for P in (placed.get(oid) or world_poly(scd[oid]))]
                new.append(oid)
        if not new:
            break
    for g in group:
        for P in polys[g]:
            r = streets.reach(P, alleys)
            if r and r[0] > CLEAR_M + 1e-6:
                return None, why + f" (moving them together would set {g} on {r[2]})", []
    outside = [(oid, Q) for oid, Q in others_for(None, scs, placed) if oid not in group]
    for g in group:
        if any(polys_cross(P, Q) for P in polys[g] for _oid, Q in outside):
            return None, why, []
    return (de, dn, [n for n in seat(P_list, streets, [], alleys)[0][2]]), None, sorted(group - {sid})


RING_M = 0.5


def ring_search(P_list, streets, others, alleys=True):
    r = RING_M
    while r <= SHIFT_MAX_M + 1e-9:
        for k in range(72):
            t = math.radians(k * 5.0)
            de, dn = r * math.sin(t), r * math.cos(t)
            moved = [[(x + de, y + dn) for x, y in P] for P in P_list]
            if any(streets.reach(P, alleys) for P in moved):
                continue
            if any(polys_cross(P, Q) for P in moved for _oid, Q in others):
                continue
            names = sorted({str(streets.reach(P, alleys)[2]) for P in P_list if streets.reach(P, alleys)})
            # Then slide it back toward where it stood, one axis at a time, while it stays clear,
            # so it keeps to the building lines it was set on.
            def ok(e, n):
                m = [[(x + e, y + n) for x, y in P] for P in P_list]
                return not any(streets.reach(P, alleys) for P in m) and not any(
                    polys_cross(P, Q) for P in m for _oid, Q in others)
            for _ in range(200):
                stepped = False
                for ax in (0, 1):
                    v = (de, dn)[ax]
                    if abs(v) < 0.1:
                        continue
                    e2, n2 = (de - math.copysign(0.1, de), dn) if ax == 0 else (de, dn - math.copysign(0.1, dn))
                    if ok(e2, n2):
                        de, dn, stepped = e2, n2, True
                if not stepped:
                    break
            return de, dn, names
        r += RING_M
    return None


def structures():
    out = []
    for sid in load(SCENE)["structure_ids"]:
        f = SIDECARS / f"{sid}.json"
        if f.exists():
            out.append((sid, load(f)))
    return out


def others_for(sid, scs, placed):
    oth = [(oid, P) for oid, sc in scs if oid != sid and sc.get("footprint") and "placement" in sc
           and sc["placement"].get("vertical_anchor") != "water" and not sc.get("drawn_by")
           and not any(k in f"_{oid}_" for k in GROUND_KINDS)
           for P in (placed.get(oid) or world_poly(sc))]
    # The generated landmarks that stay where they are put (yards, piers, pens, gas and other works);
    # the rest step clear of the scene's structures when tools/build_landmarks.py runs after this.
    for L in load(LANDMARKS)["landmarks"]:
        if L["kind"] in FIXED_LANDMARK_KINDS:
            oth.append((L["id"], [tuple(p) for p in L["pts"]]))
    return oth


def audit():
    streets = Streets(load(CONTEXT))
    scs = structures()
    rows = []
    for sid, sc in scs:
        if not judged(sid, sc):
            continue
        P_list = world_poly(sc)
        hit = None
        for P in P_list:
            r = streets.reach(P)
            if r and (hit is None or r[0] > hit[0]):
                hit = r
        if hit:
            rows.append((sid, sc, P_list, hit))
    return streets, scs, rows


def write(args):
    streets, scs, rows = audit()
    placed = {}
    moved, refused = [], []
    for sid, sc, P_list, hit in rows:
        if sid in REFUSED:
            refused.append((sid, REFUSED[sid]))
            continue
        if sid in placed:
            continue        # already moved with a neighbour
        got, why, mates = seat_with(sid, P_list, streets, scs, placed, alleys=True)
        lapped = None
        if got is None:
            # An attested footprint longer than its block is deep: clear the street it fronts
            # and let it lap the alley behind, which the eye does not walk.
            got2, why2, mates2 = seat_with(sid, P_list, streets, scs, placed, alleys=False)
            if got2:
                got, mates = got2, mates2
                lapped = streets_alley_lap([[(x + got2[0], y + got2[1]) for x, y in P] for P in P_list], streets)
            else:
                refused.append((sid, why))
                continue
        de, dn, names = got
        if math.hypot(de, dn) < 0.01:
            continue        # it laps only an alley behind it, which is not judged
        scd = dict(scs)
        for g in [sid] + mates:
            src = placed.get(g) or (P_list if g == sid else world_poly(scd[g]))
            placed[g] = [[(x + de, y + dn) for x, y in P] for P in src]
            moved.append((g, de, dn, names if g == sid else [f"with {sid}"], lapped if g == sid else None))
    for sid, de, dn, names, lapped in moved:
        d = math.hypot(de, dn)
        print(f"MOVE {sid}: {d:.2f} m ({de:+.2f} E, {dn:+.2f} N) off {', '.join(map(str, names))}"
              + (f"; laps the alley {lapped}" if lapped else ""))
    for sid, why in refused:
        print(f"REFUSED {sid}: {why}")
    print(f"{len(rows)} on a walk or street; {len(moved)} moved, {len(refused)} refused")
    if not args.write:
        return 0
    for sid, de, dn, names, lapped in moved:
        f = STRUCTURES / f"{sid}.json"
        raw = f.read_text()
        rec = json.loads(raw)
        what = " and ".join(str(n) for n in names)
        for ph in rec["phases"]:
            pos = ph["position"]
            pos["utm_e"] = round(pos["utm_e"] + de, 3)
            pos["utm_n"] = round(pos["utm_n"] + dn, 3)
            pos["note"] = (pos.get("note", "").rstrip() + f" {TICKET} (Kevin, 2026-12-12): moved {math.hypot(de, dn):.1f} m "
                           f"({de:+.1f} E, {dn:+.1f} N), unturned, to stand on the building line of {what} as the 1871 "
                           "plan now draws it, off the plank walk" + (f"; it laps the alley {lapped} behind, its "
                                                                     "recorded depth being more than the block's" if lapped else "")
                           + ". Origins quoted above are from before the move.")
        indent = 2 if raw.startswith("{\n  \"") else 1
        f.write_text(json.dumps(rec, indent=indent, ensure_ascii=False) + "\n")
    print(f"wrote {len(moved)} records; now run python3 tools/compile_scene.py --all")
    return 0


def streets_alley_lap(P_list, streets):
    for P in P_list:
        r = streets.reach(P, alleys=True)
        if r:
            return r[2]
    return None


def check():
    _streets, _scs, rows = audit()
    bad = [(sid, hit) for sid, sc, P, hit in rows if sid not in REFUSED and not (hit[3])]
    # T-4175 only accounts for these reconstructed lines. A surveyed street or a
    # new collision must still fail, even while the mill spans the original grid.
    for sid, sc, polys, _ in rows:
        if sid != MILL:
            continue
        other = Streets({"streets": [s for s in load(CONTEXT)["streets"]
                                     if s["street_id"] not in MILL_GRID or s["alignment"] != "reconstructed_grid"]})
        for poly in polys:
            hit = other.reach(poly, alleys=False)
            if hit:
                bad.append((sid, hit))
    for sid, hit in bad:
        print(f"FAIL {sid}: reaches {hit[0] - CLEAR_M:.2f} m onto the walk or roadway of {hit[2]}")
    stale = [sid for sid in REFUSED if sid not in {r[0] for r in rows}]
    for sid in stale:
        print(f"FAIL {sid}: refused in REFUSED but no longer on a walk; drop the refusal")
    print(f"structures on a street's walk or roadway: {len(bad)} (alley laps and refusals in writing excepted)")
    return 1 if bad or stale else 0


def self_test():
    ctx = {"streets": [{"street_id": "s1", "name": "Test Street", "a": [0, 0], "b": [100, 0], "width_m": 16, "walk_m": 4.2},
                       {"street_id": "a1", "name": "Test Place", "a": [0, 60], "b": [100, 60], "width_m": 7, "walk_m": 2}]}
    st = Streets(ctx)
    P = [(40, 10), (60, 10), (60, 30), (40, 30)]     # 2.2 m onto the walk (walk edge at 12.2)
    got, why = seat([P], st, [])
    ok = got is not None and abs(got[1] - (12.2 - GRACE_M + CLEAR_M - 10)) < 0.01 and abs(got[0]) < 1e-6
    clear = [(40, 12.2), (60, 12.2), (60, 30), (40, 30)]
    ok &= st.reach(clear) is None                     # on the building line: not judged on the walk
    deep = [(40, 10), (60, 10), (60, 58), (40, 58)]   # longer than the block: clears the street, laps the alley
    got_a, _ = seat([deep], st, [], alleys=True)
    got_b, _ = seat([deep], st, [], alleys=False)
    ok &= got_a is None and got_b is not None and st.reach([(x + got_b[0], y + got_b[1]) for x, y in deep], alleys=True)[3]
    blocker = ("other", [(40, 31), (60, 31), (60, 40), (40, 40)])
    got_c, why_c = seat([P], st, [blocker])
    ok &= got_c is None and "other" in why_c
    print("self-test:", "PASS" if ok else "FAIL")
    return 0 if ok else 1


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.self_test:
        sys.exit(self_test())
    if a.check:
        sys.exit(check())
    sys.exit(write(a))
