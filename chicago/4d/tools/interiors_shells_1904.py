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
        if st["archetype"] != "k01_frontage":
            others.append({"id": sid, "archetype": st["archetype"],
                           "why": f"drawn by the {st['archetype']} generator, whose openings this tool does not read yet"})
            continue
        houses.append(shell(st, places[sid], backs.get(sid)))
    return {"schema": "interior-shells/1", "year": 1904, "ticket": "T-4100",
            "generated_by": "tools/interiors_shells_1904.py",
            "doc": "What the 1904 house plans answer: each census house's walls, openings, floors and joins as the "
                   "K01 generator draws them, in the plan frame (x = v - W/2, z = D/2 - u). GENERATED; do not hand-edit.",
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
          f"{len(d['not_exported'])} not exported)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
