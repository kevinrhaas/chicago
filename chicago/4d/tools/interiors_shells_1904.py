#!/usr/bin/env python3
"""The outsides the 1904 house plans answer (T-4100): every wall, opening and floor the K01
generator draws for each 1904 Prairie Avenue house a census household lives in.

    python3 tools/interiors_shells_1904.py           # write interiors/shells/1904.json
    python3 tools/interiors_shells_1904.py --check   # the committed file is what the generator draws now

WHY AN EXPORT, NOT A PORT. The 1871 town's outside is drawn by a few rules in
generators/city_context_emit.py, and interiors/lib/exterior.mjs ports them line for line. A
1904 house is drawn by the K01 kit (generators/archetypes/k01_frontage_params.py and
k01_frontage.py, some 18,000 lines that read each house's own record: its storeys, its
openings by wall, its rear wings, its canted or rounded corner). Porting that would copy the
generator. So this tool runs the generator's own parameters (`from_phase`, the same call
generators/k01_emit.py makes before it builds) and writes what an interior has to answer,
and `--check` holds the committed file to what the generator gives today.

THE FRAME. A K01 house is drawn in (u, v): u from its rear wall (0) to its street front
(depth D), v from its south wall (0) to its north wall (width W); the GLB carries x = u and
-z = v. A plan's frame (docs/INTERIORS.md) is x across the street front and z from the front
(-D/2) to the back (+D/2), so x = v - W/2 and z = D/2 - u. Heights are over the base of the
walls, as the generator's.

WHAT IS WRITTEN, per house:
  parts      the main body and each rear wing (and a rear section), each a polygon in the
             plan's frame with its own floors and wall head: the main body cut at a canted or
             rounded corner, a wing at its cut corner
  openings   every opening the generator cuts in a wall of a part: its edge on the wall,
             sill and head over the base, its K01 component, and the portal that answers it
             (`street_door` for a door walked through, `window` for everything seen through)
  joins      where a wing stands against its host the host wall is not drawn (k01_frontage
             `stops`): the span, up to the wing's deck, where the two are one space
  back_door  the kitchen door data/back_yards/1904.json lays on the rear wall, in this frame
  roof       the main roof's form, eave and the numbers a room under a mansard is laid by
  not_answered  what the outside draws that these plans do not yet answer: dormer and gable
             lights in the roof, and the K08 bays, which stand against a closed wall
"""

from __future__ import annotations

import argparse
import builtins
import datetime as dt
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "generators"))
sys.path.insert(0, str(ROOT / "tools"))

from archetypes import k01_frontage_params as P  # noqa: E402

OUT = ROOT / "interiors" / "shells" / "1904.json"
DOORS = ROOT / "data" / "humans" / "doors_1904.json"
BACK_YARDS = ROOT / "data" / "back_yards" / "1904.json"
DAY = dt.date(1904, 7, 1)
# The houses a census household lives in that are drawn by another hand: Glessner House is
# authored (generators/archetypes/masonry_house*.py) and out of the generated tier.
AUTHORED = {"glessner_house"}
WALKED = {"k01.opening.door_leaf": "street_door", "k01.opening.service_door": "street_door"}
BACK_DOOR_H_M = 2.2   # tools/lay_prairie_1904_back_yards.py DOOR_H_M


def r4(x: float) -> float:
    return round(float(x) + 0.0, 4)


def covers(phase: dict, day: dt.date) -> bool:
    rng = phase.get("documented_range") or {}
    lo, hi = rng.get("from"), rng.get("to")
    return bool(lo) and dt.date.fromisoformat(lo) <= day and (not hi or day <= dt.date.fromisoformat(hi))


def phase_1904(st: dict) -> dict:
    ps = [p for p in st["phases"] if covers(p, DAY)]
    return ps[-1] if ps else st["phases"][-1]


class Frame:
    """(u, v) of the K01 assembly to the plan's (x, z)."""

    def __init__(self, D: float, W: float):
        self.D, self.W = D, W

    def xz(self, u: float, v: float) -> list:
        return [r4(v - self.W / 2), r4(self.D / 2 - u)]

    def along(self, O, R, s: float) -> tuple:
        """A point s along a wall whose origin and direction are in the assembly's (X, Y, Z)."""
        return O[0] + R[0] * s, -(O[2] + R[2] * s)


def wall_frames(p) -> dict:
    """Every wall an opening can be cut in: id -> (origin, along, length, part)."""
    D, W = p.depth_m, p.width_m
    out = {
        "k01.wall.street_front": ((D, 0.0, 0.0), (0.0, 0.0, -1.0), W, "main"),
        "k01.wall.side.north": ((D, 0.0, -W), (-1.0, 0.0, 0.0), D, "main"),
        "k01.wall.rear_service": ((0.0, 0.0, -W), (0.0, 0.0, 1.0), W, "main"),
        "k01.wall.side.south": ((0.0, 0.0, 0.0), (1.0, 0.0, 0.0), D, "main"),
    }
    if p.cant_corner:
        cant = P.cant_corner_plan(p.cant_corner, D, W)
        (u0, v0), (u1, v1) = cant["ends"]
        L = math.hypot(u1 - u0, v1 - v0)
        out[P.CANT_WALL] = ((u0, 0.0, -v0), ((u1 - u0) / L, 0.0, (v0 - v1) / L), L, "main")
    for w in p.rear_wings:
        for face, (O, R, L) in P.wing_walls(w).items():
            out[f"k01.wall.wing.{w['id']}.{face}"] = (O, R, L, w["id"])
    if p.rear_section:
        from archetypes import k01_rear_section
        for face, (O, R, L) in k01_rear_section.wall_frames(p).items():
            out[f"k01.wall.rear_section.{face}"] = (O, R, L, "rear_section")
    return out


def main_outline(p) -> list:
    """The main body's corners in (u, v), anticlockwise from the rear south corner, a canted
    corner cut on its face and a rounded one on the chord across its round."""
    D, W = p.depth_m, p.width_m
    corners = {"rs": [(0.0, 0.0)], "fs": [(D, 0.0)], "fn": [(D, W)], "rn": [(0.0, W)]}
    if p.cant_corner:
        cant = P.cant_corner_plan(p.cant_corner, D, W)
        ends = [tuple(q) for q in cant["ends"]]
        if p.cant_corner["corner"] == "north":   # from the street front's end to the side wall's
            corners["fn"] = sorted(ends, key=lambda q: abs(q[0] - D))
        else:                                     # from the side wall's end to the street front's
            corners["fs"] = sorted(ends, key=lambda q: abs(q[1]))
    if p.round_corner:
        sp = P.round_corner_spans(p.round_corner, D, W)["walls"]
        f0, f1 = sp["k01.wall.street_front"]
        if p.round_corner["corner"] == "south":
            s0, s1 = sp["k01.wall.side.south"]
            corners["fs"] = [(s0, 0.0), (D, f1)]
        else:
            s0, s1 = sp["k01.wall.side.north"]
            corners["fn"] = [(D, f0), (D - s1, W)]
    ring = corners["rs"] + corners["fs"] + corners["fn"] + corners["rn"]
    return ring


def wing_outline(w) -> list:
    u0, u1, v0, v1 = w["rect"]
    cc = w.get("cut_corner")
    if cc and cc.get("corner") == "north":
        return [(u0, v0), (u1, v0), (u1, v1 - cc["front_m"]), (u1 - cc["side_m"], v1), (u0, v1)]
    if cc:
        return [(u0, v0), (u1 - cc["side_m"], v0), (u1, v0 + cc["front_m"]), (u1, v1), (u0, v1)]
    return [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]


def placement_inverse(pl: dict, e: float, n: float) -> tuple:
    """data/humans/doors_1904.json's placement, undone (tools/derive_doors_1812.py to_world)."""
    th = math.radians(float(pl.get("rotation_deg") or 0.0))
    c, s = math.cos(th), math.sin(th)
    de, dn = e - float(pl["local_e"]), n - float(pl["local_n"])
    return de * c - dn * s, de * s + dn * c


def shell(st: dict, placement: dict | None, back: dict | None) -> dict:
    phase = phase_1904(st)
    p = P.from_phase(phase, st)
    D, W = p.depth_m, p.width_m
    F = Frame(D, W)
    frames = wall_frames(p)
    parts = [{"id": "main", "outline": [F.xz(u, v) for u, v in main_outline(p)],
              "floors_m": [r4(x) for x in p.floors_m], "top_m": r4(p.eave_m)}]
    for w in p.rear_wings:
        parts.append({"id": w["id"], "outline": [F.xz(u, v) for u, v in wing_outline(w)],
                      "floors_m": [r4(x) for x in w["floors_m"]], "top_m": r4(w["top_m"]),
                      "host": frames[w["host_wall"]][3], "roof": w["roof"].get("kind", "flat")})
    if p.rear_section:
        u0, u1, v0, v1 = p.rear_section["rect"]
        parts.append({"id": "rear_section", "outline": [F.xz(u, v) for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))],
                      "floors_m": [r4(x) for x in p.floors_m], "top_m": r4(p.rear_section["eave_m"]), "host": "main",
                      "roof": "mansard"})

    def edge(wall: str, s0: float, s1: float) -> list:
        O, R, _, _ = frames[wall]
        return [F.xz(*F.along(O, R, s0)), F.xz(*F.along(O, R, s1))]

    # T-4100: a set-out entrance block that is a room (k01_frontage_params, `set_out_back_m`:
    # 1815's 1902 block, whose arched door stands at grade beside the front) is a part of its
    # own: the strip before the front and the stretch carried back beside the main body, its
    # floor the door's and its top the block's. Its door is cut in the block's face.
    entrance = None
    eb = p.entrance_block()
    bo = ((eb or {}).get("variant") or {}).get("back_over") or {}
    if eb and bo.get("back_m"):
        s0, s1 = eb["span_m"]
        c = (s0 + s1) / 2
        b0, b1 = c + bo["x"][0], c + bo["x"][1]
        proud = max(z for _, z in eb["variant"]["plan"]["points"])
        bk = float(bo["back_m"])
        if eb["wall"] != "k01.wall.street_front" or abs(b0 - s0) > 1e-6 or not (b1 <= 1e-6 or b0 >= W - 1e-6):
            raise SystemExit(f"{st['id']}: an entrance block this tool cannot outline ({eb['id']})")
        ring = ([(D + proud, s0), (D + proud, s1), (D, s1), (D, b1), (D - bk, b1), (D - bk, b0)] if b1 <= 1e-6
                else [(D + proud, s0), (D + proud, s1), (D - bk, s1), (D - bk, b0), (D, b0), (D, s0)])
        entrance = {"id": "entrance", "outline": [F.xz(u, v) for u, v in ring], "floors_m": [r4(p.door_floor_m)],
                    "top_m": r4(bo["y"][1]), "host": "main", "roof": "flat", "entrance": True,
                    "face_u": D + proud, "span": (s0, s1)}
        parts.append({k: v for k, v in entrance.items() if k not in ("face_u", "span")})

    # where a wing (or the rear section) stands on its host, the host wall is not drawn (k01_frontage stops())
    joins = [{"part": w["id"], "host": frames[w["host_wall"]][3], "wall": w["host_wall"],
              "edge": edge(w["host_wall"], *w["host_span_m"]), "to_m": r4(w["deck_m"])} for w in p.rear_wings]
    if p.rear_section:
        joins.append({"part": "rear_section", "host": "main", "wall": p.rear_section["host_wall"],
                      "edge": edge(p.rear_section["host_wall"], *p.rear_section["host_span_m"]),
                      "to_m": r4(p.rear_section["eave_m"])})

    if entrance:   # the block stands against the main body's flank where it is carried back
        (_, s1), (u0, v0) = entrance["span"], (D - float(bo["back_m"]), 0.0 if b1 <= 1e-6 else W)
        joins.append({"part": "entrance", "host": "main",
                      "wall": "k01.wall.side.south" if v0 == 0.0 else "k01.wall.side.north",
                      "edge": [F.xz(u0, v0), F.xz(D, v0)], "to_m": entrance["top_m"]})

    openings = []
    ops = list(p.openings) + [o for w in p.rear_wings for o in w["openings"]] \
        + list((p.rear_section or {}).get("openings", ()))
    for o in ops:
        if o.wall not in frames:
            raise SystemExit(f"{st['id']}: opening on {o.wall}, a wall this tool has no frame for")
        if entrance and o.component == "k01.opening.door_leaf" and o.wall == "k01.wall.street_front" \
                and not 0.0 < o.s_m < W and entrance["span"][0] <= o.s_m <= entrance["span"][1]:
            openings.append({"part": "entrance", "wall": f"k01.bay.{eb['id']}.face",
                             "edge": [F.xz(entrance["face_u"], o.s_m - o.width_m / 2),
                                      F.xz(entrance["face_u"], o.s_m + o.width_m / 2)],
                             "sill_m": r4(o.sill_m), "head_m": r4(o.head_m), "component": o.component,
                             "portal": WALKED.get(o.component, "window")})
            continue
        openings.append({"part": frames[o.wall][3], "wall": o.wall,
                         "edge": edge(o.wall, o.s_m - o.width_m / 2, o.s_m + o.width_m / 2),
                         "sill_m": r4(o.sill_m), "head_m": r4(o.head_m), "component": o.component,
                         "portal": WALKED.get(o.component, "window")})
    # T-3047: a shallow bay's recesses run back through its host wall: seen through, as a window
    if any(b["variant"].get("shallow") for b in p.bays):
        from archetypes import k01_frontage
        previous = builtins.sum
        try:
            a = k01_frontage.build(p, st["id"])
        finally:
            builtins.sum = previous
        for wall, hs in sorted(a.bay_holes.items()):
            for s0, s1, y0, y1 in hs:
                openings.append({"part": frames[wall][3], "wall": wall, "edge": edge(wall, s0, s1),
                                 "sill_m": r4(y0), "head_m": r4(y1), "component": "k08.bay.recess",
                                 "portal": "window"})

    back_door = None
    if back and placement:
        u, v = placement_inverse(placement, back["e"], back["n"])
        best = None
        for wall, (O, R, L, part) in frames.items():
            # the nearest point of each wall to the door's centre
            ou, ov = O[0], -O[2]
            ru, rv = R[0], -R[2]
            s = max(0.0, min(L, (u - ou) * ru + (v - ov) * rv))
            d = math.hypot(ou + ru * s - u, ov + rv * s - v)
            if best is None or d < best[0]:
                best = (d, wall, s)
        d, wall, s = best
        half = float(back["width_m"]) / 2
        back_door = {"id": back["id"], "part": frames[wall][3], "wall": wall, "off_wall_m": r4(d),
                     "edge": edge(wall, s - half, s + half), "sill_m": r4(back["sill_m"]),
                     "head_m": r4(float(back["sill_m"]) + float(back.get("height_m", BACK_DOOR_H_M))),
                     "grade": back.get("grade", "reconstructed")}

    roof = {"form": p.roof_form, "eave_m": r4(p.eave_m), "ridge_m": r4(p.ridge_m),
            "overhang_m": r4(p.eave_overhang_m), "pitch_deg": r4(p.roof_pitch_deg)}
    if p.roof_form == "mansard":
        m = p.mansard
        roof["mansard"] = {k: (r4(m[k]) if isinstance(m[k], (int, float)) else m[k])
                           for k in ("profile", "lower_pitch_deg", "bulge", "lower_rise_m", "curb_m", "fascia_m")}
        if m.get("street_run_m"):
            roof["mansard"]["street_leaned"] = True
    m = p.mansard or {}
    not_answered = {
        "roof_lights": len(m.get("dormers") or ()) + len(p.slope_dormers) + (1 if p.dormer else 0)
        + (1 if p.shaped_gable else 0) + (1 if p.gable else 0),
        "bays": len(p.bays),
    }
    return {"id": st["id"], "name": st.get("name", st["id"]), "archetype": st["archetype"], "phase": phase["id"],
            "material": "stone" if p.stone else "brick", "stories": p.stories,
            "width_m": r4(W), "depth_m": r4(D), "door_floor_m": r4(p.door_floor_m),
            "parts": parts, "joins": joins, "openings": openings, "back_door": back_door, "roof": roof,
            "not_answered": not_answered}


# ---- T-4100: the carriage houses ------------------------------------------------------------
# Every 1904 carriage house (a structure whose id names a coach house or stable, standing on
# 1 July 1904) is read from the generator that draws it, into one shell each: its parts with
# their floors, tops and roofs, and every opening with its edge, sill and head. The frame is
# the plan's: x across the building, z from its front (the alley face, where the carriage
# door is) at -depth/2 to its back. Each kit's own frame and the turn into this one are in
# `frame` on the shell.

WALK_MIN_H = 1.9     # a door a visitor walks through (docs/INTERIORS.md)


def _ob_portal(kind: str, sill: float, head: float, floor: float) -> str:
    """A door on the floor it stands on is walked; one drawn up a wall (a loft or hay door
    with no stair outside) is seen through, as a hoist door; glass is a window."""
    if kind in ("door", "carriage", "dutch"):
        return "street_door" if sill - floor <= 0.25 and head - floor >= WALK_MIN_H else "hoist_door"
    if kind == "hatch":
        return "hoist_door"
    return "window"


def k12_shell(st: dict, phase: dict) -> dict:
    from archetypes import k12_coach_house as K12
    data = K12.load()
    var = K12.structure_variant(st, phase, data)
    d = var.dims
    W, D, E = d["W"], d["D"], d["E"]
    G = float(data["parts"]["storeys"]["ground_m"])
    xz = lambda x, z: [r4(x), r4(-z - D / 2)]   # the alley face (kit z = 0) is the front
    rf = var.meta["roof"]
    form = rf.get("form", "gable")
    roof = {"form": form, "eave_m": r4(E)}
    if form == "gable":
        roof.update(ridge_m=r4(E + D / 2 * rf["tan"]), along="x", pitch_deg=r4(rf["pitch_deg"]))
    else:
        roof.update(ridge_m=r4(rf["deck_m"]))
    parts = [{"id": "main", "outline": [xz(-W / 2, 0.0), xz(W / 2, 0.0), xz(W / 2, -D), xz(-W / 2, -D)],
              "floors_m": [0.0, r4(G)] if E - G > 0.5 else [0.0], "top_m": r4(E), "roof": roof}]
    v = var.v
    if v.get("range"):
        x0, x1 = var.meta["range"]["x"]
        Dr, yr = var.meta["range"]["depth_m"], var.meta["range"]["height_m"]
        parts.append({"id": "range", "outline": [xz(x0, 0.0), xz(x1, 0.0), xz(x1, -Dr), xz(x0, -Dr)],
                      "floors_m": [0.0], "top_m": r4(yr), "roof": {"form": "flat", "eave_m": r4(yr), "ridge_m": r4(yr)}})
    if v.get("lean_to"):
        lv, LP = v["lean_to"], data["parts"]["lean_to"]
        x0, x1, dl, yh = lv["x0"], lv["x1"], lv["depth_m"], lv["high_m"]
        yl = yh - dl * math.tan(math.radians(LP["pitch_deg"]))
        parts.append({"id": "lean_to", "outline": [xz(x0, -D), xz(x1, -D), xz(x1, -D - dl), xz(x0, -D - dl)],
                      "floors_m": [0.0], "top_m": r4(yl), "roof": {"form": "lean", "eave_m": r4(yl), "ridge_m": r4(yh)}})
    openings = []
    for o in var.meta["openings"]:
        fr = var.walls[o["wall"]]["frame"]
        a, b = fr.P((o["s0"], 0.0, 0.0)), fr.P((o["s1"], 0.0, 0.0))
        part = "range" if o["wall"].startswith("range") else "lean_to" if o["wall"].startswith("lean_to") else "main"
        pf = next(q for q in parts if q["id"] == part)["floors_m"]
        floor = max([f for f in pf if f <= o["sill"] + 0.3] or [0.0])
        openings.append({"part": part, "wall": f"k12.wall.{o['wall']}", "edge": [xz(a[0], a[2]), xz(b[0], b[2])],
                         "sill_m": r4(o["sill"]), "head_m": r4(o["head"]), "component": f"k12.{o['kind']}",
                         "portal": _ob_portal(o["kind"], o["sill"], o["head"], floor)})
    return {"width_m": r4(W), "depth_m": r4(D), "parts": parts, "openings": openings,
            "basement": {"depth_m": r4(d["B"]), "why": "the kit's stable basement, under the carriage floor"},
            "frame": "K12 kit frame (x along the alley, z = 0 on the alley face, -D on the yard face): x = x, z = -z - D/2"}


class _Recorder:
    """Every glass and door surface a draft or frame builder lays, as (mat, bbox (u, v, y))."""

    def __init__(self):
        self.items = []

    def add(self, mat, pts):
        us, vs, ys = [q[0] for q in pts], [q[1] for q in pts], [q[2] for q in pts]
        self.items.append((mat, (min(us), max(us)), (min(vs), max(vs)), (min(ys), max(ys))))


def _face_openings(items, rects: dict, floors_of, covered) -> tuple[list, int]:
    """Glass and door pieces on the walls of a building of rectangles (u0, v0, u1, v1),
    merged into openings: [(part, side, s0, s1, y0, y1, is_door)], and the pieces on no wall."""
    found, off = {}, 0
    for mat, (u0, u1), (v0, v1), (y0, y1) in items:
        hit = None
        for pid, (a0, b0, a1, b1) in rects.items():
            for side, at, thin, (s0, s1), (lo, hi) in (("u0", a0, u1 - u0, (v0, v1), (b0, b1)), ("u1", a1, u1 - u0, (v0, v1), (b0, b1)),
                                                       ("v0", b0, v1 - v0, (u0, u1), (a0, a1)), ("v1", b1, v1 - v0, (u0, u1), (a0, a1))):
                c = (u0 + u1) / 2 if side[0] == "u" else (v0 + v1) / 2
                if thin <= 0.16 and abs(c - at) <= 0.12 and s0 >= lo - 0.05 and s1 <= hi + 0.05 \
                        and not covered(pid, side, at, (s0 + s1) / 2):
                    hit = (pid, side, s0, s1)
                    break
            if hit:
                break
        if not hit:
            off += 1
            continue
        found.setdefault(hit[:2], []).append([hit[2], hit[3], y0, y1, mat == "door"])
    out = []
    for (pid, side), xs in sorted(found.items()):
        xs.sort(key=lambda q: (q[0], q[2]))
        merged = []
        for q in xs:
            for m in merged:
                if q[0] < m[1] + 0.05 and q[1] > m[0] - 0.05 and q[2] < m[3] + 0.35 and q[3] > m[2] - 0.35:
                    m[0], m[1], m[2], m[3], m[4] = min(m[0], q[0]), max(m[1], q[1]), min(m[2], q[2]), max(m[3], q[3]), m[4] or q[4]
                    break
            else:
                merged.append(list(q))
        out.extend((pid, side, *m) for m in merged)
    return out, off


def draft_shell(st: dict, phase: dict) -> dict:
    from archetypes import prairie_draft as PD
    from archetypes import prairie_draft_params as PDP
    params = PDP.from_phase(phase, st)
    rec = _Recorder()
    box0, face0 = PD.Mesh.box, PD.Mesh.face

    def box(m, mat, u0, u1, v0, v1, y0, y1, side_mats=None):
        if mat in ("glass", "door"):
            rec.add(mat, [(u0, v0, y0), (u1, v1, y1)])
        return box0(m, mat, u0, u1, v0, v1, y0, y1, side_mats=side_mats)

    def face(m, mat, pts, centre=None):
        if mat in ("glass", "door"):
            rec.add(mat, pts)
        return face0(m, mat, pts, centre)

    PD.Mesh.box, PD.Mesh.face = box, face
    previous = builtins.sum
    try:
        _, facts = PD.build(params, st["id"])
    finally:
        PD.Mesh.box, PD.Mesh.face = box0, face0
        builtins.sum = previous
    e, plan = params.elevation, params.plan
    pf = float(e.get("principal_floor_m", 0.0)) if params.kind == "house" else 0.0
    hs = [float(x) for x in e["storey_heights_m"]]
    parts_in = [q for q in plan["parts"] if q["role"] != "porch"]
    rects = {q["id"]: tuple(q["rect"]) for q in parts_in}
    U0, V0 = min(r[0] for r in rects.values()), min(r[1] for r in rects.values())
    U1, V1 = max(r[2] for r in rects.values()), max(r[3] for r in rects.values())
    uc, vc = (U0 + U1) / 2, (V0 + V1) / 2
    xz = lambda u, v: [r4(v - vc), r4(uc - u)]   # K01's turn: the street (high u) at the front

    def floors(q):
        n = int(q.get("storeys", params.stories))
        fl, y = [], pf
        for k in range(n):
            fl.append(r4(y))
            y += hs[min(k, len(hs) - 1)]
        top = float(q["eave_m"]) if q.get("eave_m") is not None else y
        return fl, top

    def covered(pid, side, at, mid):
        for qid, (a0, b0, a1, b1) in rects.items():
            if qid == pid:
                continue
            if side[0] == "u" and a0 - 0.05 <= at <= a1 + 0.05 and b0 + 0.05 < mid < b1 - 0.05:
                return True
            if side[0] == "v" and b0 - 0.05 <= at <= b1 + 0.05 and a0 + 0.05 < mid < a1 - 0.05:
                return True
        return False

    parts, fl_of = [], {}
    for q in parts_in:
        a0, b0, a1, b1 = q["rect"]
        fl, top = floors(q)
        fl_of[q["id"]] = fl
        roof = {"form": q.get("roof", "flat"), "eave_m": r4(top)}
        if roof["form"] in ("gable", "hip", "hip_steep"):
            pitch = float(q.get("pitch_deg", e.get("roof_pitch_deg", 40)))
            roof.update(pitch_deg=r4(pitch), ridge_m=r4(top + min(a1 - a0, b1 - b0) / 2 * math.tan(math.radians(pitch))),
                        along="x" if (b1 - b0) >= (a1 - a0) else "z")
        parts.append({"id": q["id"], "role": q["role"], "outline": [xz(a0, b0), xz(a1, b0), xz(a1, b1), xz(a0, b1)],
                      "floors_m": fl, "top_m": r4(top), "roof": roof})
    found, off = _face_openings(rec.items, rects, fl_of, covered)
    openings = []
    for pid, side, s0, s1, y0, y1, door in found:
        a0, b0, a1, b1 = rects[pid]
        at = {"u0": a0, "u1": a1, "v0": b0, "v1": b1}[side]
        ends = [(at, s0), (at, s1)] if side[0] == "u" else [(s0, at), (s1, at)]
        floor = max([f for f in fl_of[pid] if f <= y0 + 0.3] or [0.0])
        openings.append({"part": pid, "wall": f"draft.{pid}.{side}", "edge": [xz(*ends[0]), xz(*ends[1])],
                         "sill_m": r4(y0), "head_m": r4(y1), "component": "draft.door" if door else "draft.glass",
                         "portal": _ob_portal("door" if door else "sash", y0, y1, floor)})
    out = {"width_m": r4(V1 - V0), "depth_m": r4(U1 - U0), "parts": parts, "openings": openings,
           "frame": "the draft's lot plan (u toward the street, v along it): x = v - v_mid, z = u_mid - u",
           "not_answered": {"roof_lights": off}}
    if plan.get("skew_per_m"):
        out["skew_per_m"] = float(plan["skew_per_m"])
        out["frame"] += "; drawn before the builder's skew (u' = u - k v), which the plan does not take"
    return out


def k16_frame_shell(st: dict, phase: dict) -> dict:
    """A whole K16 frame house or outbuilding (`frame_house`): its blocks, and each wall's
    sash and doors as the record lays them (the kit reads them straight), the doors on the
    water table's drip cap as `_cased_door` stands them."""
    from archetypes import k16_timber as K16
    from archetypes import k06_windows as K06
    data = K16.load()
    k6 = {x["id"]: x for x in K06.load()["variants"]}
    wt = data["trim"]["water_table"]
    fh = phase["form"]["frame_house"]["value"]
    y_door = float(fh["foundation_m"]) + wt["height_m"] + wt["cap"]["height_m"]
    rects = {b["id"]: tuple(b["rect_uv"]) for b in fh["blocks"]}
    U0, V0 = min(r[0] for r in rects.values()), min(r[1] for r in rects.values())
    U1, V1 = max(r[2] for r in rects.values()), max(r[3] for r in rects.values())
    uc, vc = (U0 + U1) / 2, (V0 + V1) / 2
    xz = lambda u, v: [r4(v - vc), r4(uc - u)]
    parts, openings = [], []
    for b in fh["blocks"]:
        a0, b0, a1, b1 = b["rect_uv"]
        top = float(b["wall_top_m"])
        roof = {"form": b["roof"]["kind"], "eave_m": r4(top)}
        if roof["form"] in ("gable", "hip"):
            pitch = float(b["roof"]["pitch_deg"])
            span = (a1 - a0) if b["roof"].get("ridge", "u") == "v" or roof["form"] == "hip" and (a1 - a0) < (b1 - b0) else (b1 - b0)
            roof.update(pitch_deg=r4(pitch), ridge_m=r4(top + span / 2 * math.tan(math.radians(pitch))))
        parts.append({"id": b["id"], "outline": [xz(a0, b0), xz(a1, b0), xz(a1, b1), xz(a0, b1)],
                      "floors_m": [r4(y_door)], "top_m": r4(top), "roof": roof, "open_sides": list(b.get("open") or ())})
        for w in b["walls"]:
            O, Uv, L = K16.side_frame(b["rect_uv"], w["side"])
            at = lambda c: (O[0] + Uv[0] * c, -(O[2] + Uv[2] * c))   # (u, v): glTF (u, y, -v)
            for win in w.get("windows", []):
                cw = float(win.get("clear_width_m", k6[win["k06_variant"]]["clear_width_m"]))
                c = float(win["centre_m"])
                openings.append({"part": b["id"], "wall": f"k16.{b['id']}.{w['side']}", "edge": [xz(*at(c - cw / 2)), xz(*at(c + cw / 2))],
                                 "sill_m": r4(win["sill_m"]), "head_m": r4(float(win["sill_m"]) + float(win["clear_height_m"])),
                                 "component": win["k06_variant"], "portal": "window"})
            for dr in w.get("doors", []):
                cw, c = float(dr["clear_width_m"]), float(dr["centre_m"])
                h = float(dr["clear_height_m"])
                openings.append({"part": b["id"], "wall": f"k16.{b['id']}.{w['side']}", "edge": [xz(*at(c - cw / 2)), xz(*at(c + cw / 2))],
                                 "sill_m": r4(y_door), "head_m": r4(y_door + h), "component": "k16.door",
                                 "portal": _ob_portal("door", y_door, y_door + h, y_door)})
    return {"width_m": r4(V1 - V0), "depth_m": r4(U1 - U0), "parts": parts, "openings": openings,
            "centre_uv": [r4(uc), r4(vc)],
            "frame": "the record's lot plan (u toward the street, v along it): x = v - v_mid, z = u_mid - u; "
                     "a block's floor is its doors' threshold, the water table's drip cap"}


def k16_house(st: dict, phase: dict) -> tuple[dict | None, str | None]:
    """A K16 frame house as the house plans read it: the block its street door (the east
    side, toward the street) stands in is the main body, which must be the largest block,
    since the plans lay a hall and rooms across one rectangular body; every other block it
    shares a wall with is a wing joined to it. Floors above the door's are read from the
    window sills, each storey's sill standing over its floor as the ground storey's does."""
    fh = phase["form"]["frame_house"]["value"]
    sh = k16_frame_shell(st, phase)
    y_door = sh["parts"][0]["floors_m"][0]
    blocks = {b["id"]: b for b in fh["blocks"]}
    street = [b for b in fh["blocks"] for w in b["walls"] if w["side"] == "east" and w.get("doors")]
    if not street:
        return None, "the record draws no street door on its frame blocks"
    host = street[0]
    ar = lambda b: (b["rect_uv"][2] - b["rect_uv"][0]) * (b["rect_uv"][3] - b["rect_uv"][1])
    big = max(fh["blocks"], key=ar)
    if big is not host:
        return None, (f"its street door is in a {r4(host['rect_uv'][3] - host['rect_uv'][1])} by "
                      f"{r4(host['rect_uv'][2] - host['rect_uv'][0])} m front block before a larger body "
                      f"({big['id']}): the house plans lay their hall and rooms across one rectangular main body")
    sills = sorted({round(float(x["sill_m"]), 2) for w in host["walls"] for x in w.get("windows", [])})
    stories = int(phase["form"].get("stories", {}).get("value") or 0)
    if len(sills) != stories:
        return None, f"its main body's windows stand at {len(sills)} sill heights for {stories} storeys"
    off = sills[0] - y_door
    floors = [r4(y_door)] + [r4(x - off) for x in sills[1:]]
    parts, joins = [], []
    for p in sh["parts"]:
        b = blocks[p["id"]]
        top = p["top_m"]
        q = {"id": "main" if b is host else p["id"], "outline": p["outline"], "top_m": top,
             "floors_m": [f for f in floors if top - f >= 2.2 + 0.3]}
        if b is not host:
            q.update(host="main", roof=p["roof"]["form"])
        parts.append(q)
    main = next(q for q in parts if q["id"] == "main")
    xs = [c[0] for c in main["outline"]]; zs = [c[1] for c in main["outline"]]
    for q in parts:
        if q is main:
            continue
        qx = [c[0] for c in q["outline"]]; qz = [c[1] for c in q["outline"]]
        for axis, val in (("x", min(xs)), ("x", max(xs)), ("z", min(zs)), ("z", max(zs))):
            lo_hi = (qx, qz) if axis == "x" else (qz, qx)
            if not any(abs(c - val) < 0.01 for c in lo_hi[0]):
                continue
            span = (zs if axis == "x" else xs)
            a, b2 = max(min(lo_hi[1]), min(span)), min(max(lo_hi[1]), max(span))
            if b2 - a < 0.5:
                continue
            edge = [[val, r4(a)], [val, r4(b2)]] if axis == "x" else [[r4(a), val], [r4(b2), val]]
            joins.append({"edge": edge, "host": "main", "part": q["id"], "to_m": r4(min(q["top_m"], main["top_m"])),
                          "wall": f"k16.{host['id']}.join.{q['id']}"})
    rename = {host["id"]: "main"}
    openings = [{**o, "part": rename.get(o["part"], o["part"])} for o in sh["openings"]]
    rf = host["roof"]
    roof = {"form": rf["kind"], "eave_m": r4(float(host["wall_top_m"]))}
    roof.update({k: v for k, v in sh["parts"][[b["id"] for b in fh["blocks"]].index(host["id"])]["roof"].items() if k in ("pitch_deg", "ridge_m")})
    return ({"id": st["id"], "name": st.get("name", st["id"]), "archetype": st["archetype"], "phase": phase["id"],
             "material": "frame", "stories": stories, "width_m": sh["width_m"], "depth_m": sh["depth_m"],
             "door_floor_m": r4(y_door), "parts": parts, "joins": joins, "openings": openings, "back_door": None,
             "roof": roof, "not_answered": {"bays": 0, "roof_lights": 0}, "frame": sh["frame"],
             # T-4440: where the plan's centre stands in the GLB's (u, v), to place the rooms in the town
             "centre_uv": sh["centre_uv"]}, None)


OUTBUILDING = ("coach_house", "stable")
OB_READERS = {"k12_coach_house": k12_shell, "prairie_draft": draft_shell}


def outbuildings() -> tuple[list, list]:
    out, skipped = [], []
    for path in sorted((ROOT / "data" / "structures").glob("*.json")):
        if not any(w in path.stem for w in OUTBUILDING):
            continue
        st = json.loads(path.read_text())
        ps = [q for q in st.get("phases", ()) if covers(q, DAY)]
        if not ps:
            continue
        phase = ps[-1]
        reader = OB_READERS.get(st["archetype"])
        if st["archetype"] == "k16_timber" and "frame_house" in (phase.get("form") or {}):
            reader = k16_frame_shell
        if reader is None:
            skipped.append({"id": st["id"], "archetype": st["archetype"], "why": f"no reader for the {st['archetype']} generator"})
            continue
        sh = reader(st, phase)
        out.append({"id": st["id"], "name": st.get("name", st["id"]), "archetype": st["archetype"], "phase": phase["id"],
                    "kind": "carriage_house", **sh})
    return out, skipped


def build_all() -> dict:
    doors = json.loads(DOORS.read_text())
    places = {s["structure"]: s.get("placement") for s in doors["structures"]}
    backs = {}
    for lot in json.loads(BACK_YARDS.read_text())["lots"]:
        for d in lot.get("doors", ()):
            backs.setdefault(d["structure"], d)
    houses, others = [], []
    for sid in sorted(places):
        path = ROOT / "data" / "structures" / f"{sid}.json"
        st = json.loads(path.read_text())
        if sid in AUTHORED:
            others.append({"id": sid, "archetype": st["archetype"], "why": "an authored landmark, hand-built: its interior is the authored tier's"})
            continue
        if st["archetype"] == "k16_timber" and "frame_house" in (phase_1904(st).get("form") or {}):
            h, why = k16_house(st, phase_1904(st))
            if h:
                houses.append(h)
            else:
                others.append({"id": sid, "archetype": st["archetype"], "why": why})
            continue
        if st["archetype"] == "prairie_draft":
            n_door = sum(o["portal"] != "window" for o in draft_shell(st, phase_1904(st))["openings"])
            others.append({"id": sid, "archetype": st["archetype"],
                           "why": f"a district draft house whose draft draws {n_door} door pieces on its walls: its doors stand only "
                                  f"in the scene's door list, which this tool does not set on a draft's walls yet"})
            continue
        if st["archetype"] == "k16_timber":
            others.append({"id": sid, "archetype": st["archetype"],
                           "why": "drawn by the K16 cottage form (body, gable, wing wall, porch, tower), whose openings this tool does not read yet"})
            continue
        if st["archetype"] != "k01_frontage":
            others.append({"id": sid, "archetype": st["archetype"],
                           "why": f"drawn by the {st['archetype']} generator, whose openings this tool does not read yet"})
            continue
        houses.append(shell(st, places[sid], backs.get(sid)))
    obs, ob_skipped = outbuildings()
    return {"schema": "interior-shells/1", "year": 1904, "ticket": "T-4100",
            "generated_by": "tools/interiors_shells_1904.py",
            "outbuildings": obs, "outbuildings_not_exported": ob_skipped,
            "doc": "What the 1904 house plans answer: each census house's walls, openings, floors and joins as the "
                   "K01 generator draws them, in the plan frame (x = v - W/2, z = D/2 - u), or the K16 kit a frame house; and each 1904 "
                   "carriage house as the K12 kit, the district draft or the K16 kit draws it. GENERATED; do not hand-edit.",
            "houses": houses, "not_exported": others}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args(argv)
    text = json.dumps(build_all(), indent=1, sort_keys=True) + "\n"
    if args.check:
        have = OUT.read_text() if OUT.exists() else None
        if have != text:
            print("interiors_shells_1904 --check: FAIL — interiors/shells/1904.json is not what the generator draws now; "
                  "run python3 tools/interiors_shells_1904.py", file=sys.stderr)
            return 1
        print("interiors_shells_1904 --check: ok")
        return 0
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text)
    d = json.loads(text)
    print(f"interiors_shells_1904: wrote {OUT.relative_to(ROOT)} ({len(d['houses'])} houses, "
          f"{len(d['not_exported'])} not exported; {len(d['outbuildings'])} carriage houses, "
          f"{len(d['outbuildings_not_exported'])} not exported)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
