#!/usr/bin/env python3
"""Every worked 1904 house can be walked into: a walk from the public walk to its door, through
an opening in its front boundary, that nothing solid stands across (T-3206).

The owner, 2026-10-27, of the worked Prairie houses: "make sure for the future that ... you have
their walkways to their house correct and the front gate/fence/borders ... some you have and
they look good, others are missing, cant enter, or are just plain wrong". This is the "for the
future" half. It reads what was BUILT, not what a record says: the component instances
`k01_frontage.to_glb` writes into each GLB's node extras (the K14 front walk's sockets and legs,
the K11 boundary's runs, gates and coping), and the sidecars the walker turns into solid
footprints (renderers/web/js/walker.js footprintsFrom). For every worked house — a
`k01_frontage` or `k16_timber` record with a phase in the 1904 scene (a dwelling: an alley
outbuilding built from the same kit, T-1932, has no front walk to require, nor has a house `part_of`
another, T-3566, whose walk is that house's); a `prairie_draft` is not
worked, and Glessner (`masonry_house`, its own pipeline and bake notes) is not one of these —
it requires:

  1. a walk: a `k14.yard.front_walk` instance, whose legs (`legs_m`, or the one straight leg its
     `stoop_foot` and `public_walk` sockets and `width_m` describe) run on from one to the next
     from the stoop's foot out to the public walk's inner edge;
  2. an opening: no leg crosses a run of the front boundary — a fence between its gates, a
     coping wall's laid runs, a garden's wall or fence, a stone-post line's rails — so the walk
     passes the boundary only where it is open or gated;
  3. a way in on foot: no leg, carried into the scene by the house's sidecar placement, lies
     across any footprint the walker holds solid (the house's own included), so a visitor
     walking up it is not stopped short of the door;
  4. a walk square to its door (T-3773; the owner, 2026-11-26, at 2010 Prairie: "the walkway
     straight to the door from the sidewalk, it's not straight"): the first leg's middle is the
     stair's axis, which is the front door's (data/humans/doors_1904.json's hung plan) unless the
     entrance kit stands the stair off the door where a picture draws it so (`stoop_v_m`), or the
     door is a porch door behind an arch, off the arch's axis by its `offset_m` (T-3634), and a
     walk that does not turn runs out on that line. A side stoop's walk leaves from its flight's
     end, and a house with no hung front door has no line to be held to.
  5. a walk you can see (the owner, 2026-11-29, at 1905 Prairie: "bad walkway make sure the
     walkways you can see and they dont have an off angle here"): every flag's top stands at
     least WALK_CLEAR_M over the ground the app lays under it. The app beds a house on the
     LOWEST ground under its walls' feet (renderers/web/js/buildings.js groundUnder), so where
     the lot rises toward the street a walk laid at the base's grade sinks into the lawn: at
     1905 the ground came up through the flags and left a ragged diagonal sliver of stone,
     which read as a walk run off at an angle. Read on the GLB's own flags (its walk
     materials' top faces inside the walk's legs) and the scene's committed heightfield
     (tools/heightfield.py), the house bedded on its walls' feet as building-feet.js finds
     them. The fix is the record's `yard.grade_m` (T-3206), which lifts the yard onto the
     ground; `--grades` prints what it measures for each house that fails.

A house that fails and is in PENDING is reported and does not fail the gate: the 1600 and 1700
blocks' houses were worked before this rule, and their lanes (T-3204; T-3205 emptied the 1700
block's) empty the list as they fix each one. A PENDING house that now passes DOES fail the gate, so the list cannot rot:
take it out. So does a PENDING id that is not a worked 1904 house.

    python3 tools/check_house_walks.py --check       the gate (check.sh)
    python3 tools/check_house_walks.py --report      every worked house, pass or fail, and why
    python3 tools/check_house_walks.py --self-test   plants each fault and proves it is refused
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKED = ("k01_frontage", "k16_timber")
SCENE_DAY = dt.date(1904, 7, 1)
EPS = 0.02          # metres a leg may overlap a barrier's line or a footprint's edge by rounding
AXIS_EPS = 0.05     # metres a walk's middle may stand off its stair's axis (T-3773)
WALK_CLEAR_M = 0.03 # metres a flag's top must stand over the app's ground (rule 5): the flags are laid
                    # 0.06 proud; half of that still reads as stone laid on the lawn, less z-fights it
WALK_MATS = ("stoop_stone", "k16_walk_stone")   # K14's flags (k14_yard.SURFACES) and K16's
MARGIN = 0.05       # a leg must clear a laid run's end by this much to pass beside it

# The houses worked before this gate, which fail it today, each with the lane that fixes it.
# Those lanes take their entries out as they fix them; a passing entry fails the gate.
PENDING = {
    # empty since T-3322: 1900 Prairie, the last house in it, has its walk
}


# -- reading what was built ----------------------------------------------------------------

def glb_extras(path: Path) -> dict:
    b = path.read_bytes()
    n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20:20 + n])["nodes"][0].get("extras") or {}


def instances(extras: dict):
    """(component id, family, params, sockets) for every instance the GLB carries."""
    for c in (extras.get("k01") or extras.get("k16") or {}).get("components", []):
        for i in c.get("instances", []):
            yield c["id"], c.get("family"), i.get("params") or {}, i.get("sockets") or {}


def walk_legs(inst) -> list[tuple[float, float, float, float]] | None:
    """The front walk's legs as (u0, u1, s0, s1) in the house's frame (u = the assembly's X,
    out of the house; s = -Z, along the street front), or None where none was built."""
    for cid, _fam, prm, sk in inst:
        if cid != "k14.yard.front_walk":
            continue
        if prm.get("legs_m"):
            return [(l[0], l[1], l[2], l[3]) for l in prm["legs_m"]]
        foot, pub = sk["stoop_foot"], sk["public_walk"]
        s, w = -foot[2], prm["width_m"]
        return [(foot[0], pub[0], s - w / 2, s + w / 2)]
    return None


def barriers(inst, axis_s: float | None) -> list[tuple[float, float, float, float]]:
    """The front boundary's laid runs as segments (x0, s0, x1, s1) in the house's frame: what a
    walk may not cross. Openings — gates, a coping wall's open runs, the gaps a stone-post line
    leaves at the stair and the side passage — are what is left out."""
    inst = list(inst)
    gates = [(sk["opening"][0], -sk["opening"][2], prm["clear_m"]) for cid, _f, prm, sk in inst
             if cid == "k11.gate.walk_gate_on_piers"]
    out = []
    for cid, fam, prm, sk in inst:
        if fam == "fence" and "line_south" in sk:          # an iron (or boarded) street line
            x = sk["line_south"][0]
            a, b = sorted((-sk["line_south"][2], -sk["line_north"][2]))
            cuts = sorted((s - c / 2, s + c / 2) for gx, s, c in gates if abs(gx - x) < 0.05)
            lo = a
            for c0, c1 in cuts:
                if c0 > lo:
                    out.append((x, lo, x, min(c0, b)))
                lo = max(lo, c1)
            if lo < b:
                out.append((x, lo, x, b))
        elif "end_a" in sk and "end_b" in sk:              # a garden's wall or fence, a side run
            out.append((sk["end_a"][0], -sk["end_a"][2], sk["end_b"][0], -sk["end_b"][2]))
        elif "street_end" in sk and "rear_end" in sk:      # a wall or boards along a lot line
            out.append((sk["street_end"][0], -sk["street_end"][2], sk["rear_end"][0], -sk["rear_end"][2]))
        elif cid == "k11.wall.stone_coping_wall":
            x, t = sk["street"][0], prm["thickness_m"]
            lo = prm["lot_s_m"][0]
            for r in prm["runs"]:
                if not r.get("opening"):
                    out.append((x - t / 2, lo, x - t / 2, r["to_s_m"]))
                lo = r["to_s_m"]
        elif cid == "k11.fence.stone_posts_rails":
            if axis_s is None:
                continue
            x = sk["street"][0]                                    # the rails' centre line
            ea, eb = axis_s - prm["entrance_clear_m"] / 2, axis_s + prm["entrance_clear_m"] / 2
            out += [(x, 0.0, x, ea), (x, eb, x, prm["lot_s_m"][1])]
    return out


def _seg_hits_rect(seg, rect) -> bool:
    """Does segment (x0, s0, x1, s1) pass through the inside of rect (u0, u1, s0, s1), shrunk
    by EPS? Liang-Barsky clipping."""
    x0, y0, x1, y1 = seg
    u0, u1, r0, r1 = rect
    u0, u1, r0, r1 = u0 + EPS, u1 - EPS, r0 + EPS, r1 - EPS
    if u1 <= u0 or r1 <= r0:
        return False
    dx, dy = x1 - x0, y1 - y0
    t0, t1 = 0.0, 1.0
    for p, q in ((-dx, x0 - u0), (dx, u1 - x0), (-dy, y0 - r0), (dy, r1 - y0)):
        if abs(p) < 1e-12:
            if q < 0:
                return False
        else:
            t = q / p
            if p < 0:
                t0 = max(t0, t)
            else:
                t1 = min(t1, t)
    return t0 < t1


def _inside(pt, poly) -> bool:
    x, y = pt
    hit = False
    for i in range(len(poly)):
        (xi, yi), (xj, yj) = poly[i], poly[i - 1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            hit = not hit
    return hit


def _poly_hits_rect(poly, rect) -> bool:
    """Does a footprint polygon (in the house frame) overlap rect's inside, shrunk by EPS?"""
    u0, u1, r0, r1 = rect
    corners = [(u0 + EPS, r0 + EPS), (u1 - EPS, r0 + EPS), (u1 - EPS, r1 - EPS), (u0 + EPS, r1 - EPS)]
    if any(_inside(c, poly) for c in corners):
        return True
    if any(u0 + EPS < x < u1 - EPS and r0 + EPS < y < r1 - EPS for x, y in poly):
        return True
    return any(_seg_hits_rect((poly[i - 1][0], poly[i - 1][1], poly[i][0], poly[i][1]), rect) for i in range(len(poly)))


# -- rule 5: the flags over the app's ground ------------------------------------------------

def glb_mesh(path: Path):
    """(extras, [(material name, positions [(x, y, z)], triangle corner indices or None)]) of a
    one-node house GLB."""
    import array
    b = path.read_bytes()
    n = struct.unpack("<I", b[12:16])[0]
    g = json.loads(b[20:20 + n])
    o = 20 + n
    blob = b[o + 8:o + 8 + struct.unpack("<I", b[o:o + 4])[0]]
    names = [m.get("name", "") for m in g.get("materials", [])]

    def read(ai, code, width):
        acc = g["accessors"][ai]
        bv = g["bufferViews"][acc["bufferView"]]
        off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        a = array.array(code)
        a.frombytes(blob[off:off + width * a.itemsize * acc["count"]])
        return a

    prims = []
    for mesh in g.get("meshes", []):
        for pr in mesh["primitives"]:
            if g["accessors"][pr["attributes"]["POSITION"]].get("componentType") != 5126:
                continue
            a = read(pr["attributes"]["POSITION"], "f", 3)
            idx = None
            if "indices" in pr:
                ct = g["accessors"][pr["indices"]]["componentType"]
                idx = read(pr["indices"], {5121: "B", 5123: "H", 5125: "I"}[ct], 1)
            prims.append((names[pr["material"]] if "material" in pr else "",
                          [(a[3 * i], a[3 * i + 1], a[3 * i + 2]) for i in range(len(a) // 3)], idx))
    return g["nodes"][0].get("extras") or {}, prims


def walk_tops(prims, legs) -> list[tuple[float, float, float]]:
    """The flags' top-face corners (u, y, s): a walk material's vertices inside the legs, above
    grade, and in the top band (the flags' beds sink FLAG_SINK under them, lifted or not)."""
    pts = []
    for name, pos, _idx in prims:
        if name not in WALK_MATS:
            continue
        for x, y, z in pos:
            if y <= 0.02 or y > 0.5:
                continue
            for u0, u1, s0, s1 in legs:
                if min(u0, u1) - 1e-3 <= x <= max(u0, u1) + 1e-3 and s0 - 1e-3 <= -z <= s1 + 1e-3:
                    pts.append((x, y, -z))
                    break
    if not pts:
        return []
    top = max(p[1] for p in pts)
    return [p for p in pts if p[1] > top - 0.08]


FOOT_Y, FOOT_STEP_M, FOOT_CELL_M = 0.05, 1.0, 0.5    # renderers/web/js/building-feet.js


def feet(prims) -> list[tuple[float, float]]:
    """building-feet.js addFeet(): the (x, z) samples along every triangle edge whose two ends lie
    within FOOT_Y of y = 0, no further apart than FOOT_STEP_M, one to a FOOT_CELL_M cell."""
    out = {}
    for _name, pos, idx in prims:
        on = [abs(p[1]) <= FOOT_Y for p in pos]
        tri = idx if idx is not None else range(len(pos))
        for t in range(0, len(tri) - 2, 3):
            a, b, c = tri[t], tri[t + 1], tri[t + 2]
            for i, j in ((a, b), (b, c), (c, a)):
                if not (on[i] and on[j]):
                    continue
                (ax, _ay, az), (bx, _by, bz) = pos[i], pos[j]
                steps = max(1, math.ceil(math.hypot(bx - ax, bz - az) / FOOT_STEP_M))
                for k in range(steps + 1):
                    x, z = ax + (bx - ax) * k / steps, az + (bz - az) * k / steps
                    out.setdefault((round(x / FOOT_CELL_M), round(z / FOOT_CELL_M)), (x, z))
    return list(out.values())


def bed_height(prims, placement, height) -> float:
    """buildings.js groundUnder(): the lowest ground under the walls' feet and under the
    placement's own origin."""
    w = to_world(placement)
    lo = height(placement.get("local_e") or 0.0, placement.get("local_n") or 0.0)
    for x, z in feet(prims):
        lo = min(lo, height(*w(x, -z)))
    return lo


def clearance(tops, base, placement, height) -> float | None:
    """The least a flag's top stands over the ground the app lays under it, metres."""
    if not tops:
        return None
    w = to_world(placement)
    return min(base + y - height(*w(u, s)) for u, y, s in tops)


def load_height():
    """The 1904 scene's committed ground, as terrain.js samples it."""
    sys.path.insert(0, str(ROOT / "tools"))
    from heightfield import Heightfield
    epoch = json.loads((ROOT / "data" / "scenes" / "1904.json").read_text())["terrain_epoch"]
    hf = Heightfield.load(ROOT / "data" / "terrain" / "epochs" / epoch)
    return hf.height


def grade_reading(extras, legs, base, placement, height, front_u=None) -> dict:
    """What `yard.grade_m` should say (T-3206's reading): the ground over the base at the street
    front on the walk's axis, at the public walk's inner edge, and its fall along s there."""
    w = to_world(placement)
    inst = list(instances(extras))
    axis = (legs[0][2] + legs[0][3]) / 2
    pub = next(sk["public_walk"][0] for cid, _f, _p, sk in inst if cid == "k14.yard.front_walk")
    front = next((sk["base"][0] for cid, _f, _p, sk in inst if cid == "k01.wall.street_front"), None)
    if front is None:
        front = next((sk["street_front_south"][0] for cid, _f, _p, sk in inst if cid == "k14.yard.lawn"), front_u)
    r = lambda u, s: round(height(*w(u, s)) - base, 3)
    out = {"street": r(pub, axis), "per_m_s": round((r(pub, axis + 3) - r(pub, axis - 3)) / 6, 4)}
    if front is not None:
        out = {"front": r(front, axis), **out}
    return out


# -- the scene's solid footprints, as walker.js holds them ----------------------------------

def to_world(pl):
    th = math.radians(pl.get("rotation_deg") or 0.0)
    c, s, e0, n0 = math.cos(th), math.sin(th), pl.get("local_e") or 0.0, pl.get("local_n") or 0.0
    return lambda u, v: (e0 + u * c + v * s, n0 - u * s + v * c)


def to_frame(pl):
    th = math.radians(pl.get("rotation_deg") or 0.0)
    c, s, e0, n0 = math.cos(th), math.sin(th), pl.get("local_e") or 0.0, pl.get("local_n") or 0.0
    return lambda e, n: ((e - e0) * c - (n - n0) * s, (e - e0) * s + (n - n0) * c)


def solid_footprints(sidecars: dict) -> list[tuple[str, list]]:
    """walker.js footprintsFrom(): every sidecar footprint, in world e/n, less water-anchored
    decks, records another layer draws, and camps. Passages are not modelled here: a walk to a
    front door never runs through one."""
    out = []
    for sid, sc in sidecars.items():
        raw = sc.get("footprint")
        poly = raw if isinstance(raw, list) else (raw or {}).get("polygon")
        if not isinstance(poly, list) or len(poly) < 3:
            continue
        pl = sc.get("placement") or {}
        if pl.get("vertical_anchor") == "water" or sc.get("drawn_by") or sc.get("archetype") in ("camp", "lodge_camp"):
            continue
        w = to_world(pl)
        out.append((sid, [w(u, v) for u, v in poly]))
    return out


# -- the rule ------------------------------------------------------------------------------

def judge(sid, extras, sidecar, solids, yard_m=None, axis_s=None) -> list[str]:
    """Why house `sid` cannot be walked into, as reasons; [] when it can. `yard_m` is the
    record's front_yard_m: the public walk's inner edge stands that far before the street front;
    `axis_s` the line its stair stands on (rule 4), None where it is not held to one."""
    inst = list(instances(extras))
    legs = walk_legs(inst)
    if not legs:
        return ["no walk: the GLB carries no k14.yard.front_walk from the public walk to the door"]
    why = []
    foot = next(sk["stoop_foot"] for cid, _f, _p, sk in inst if cid == "k14.yard.front_walk")
    pub = next(sk["public_walk"] for cid, _f, _p, sk in inst if cid == "k14.yard.front_walk")
    if abs(legs[0][0] - foot[0]) > EPS:
        why.append(f"the walk does not start at the stoop's foot (u {legs[0][0]:.2f}, foot {foot[0]:.2f})")
    front = next((sk["base"][0] for cid, _f, _p, sk in inst if cid == "k01.wall.street_front"), None)
    edge = front + yard_m if front is not None and yard_m is not None else pub[0]
    if legs[-1][1] < edge - EPS:
        why.append(f"the walk stops at u {legs[-1][1]:.2f}, short of the public walk's inner edge at {edge:.2f}")
    for a, b in zip(legs, legs[1:]):
        touch_u = a[1] >= b[0] - EPS and b[1] >= a[0] - EPS
        touch_s = a[3] >= b[2] - EPS and b[3] >= a[2] - EPS
        if not (touch_u and touch_s):
            why.append(f"the walk's legs {a} and {b} do not meet")
    axis = (legs[0][2] + legs[0][3]) / 2
    if axis_s is not None and abs(axis - axis_s) > AXIS_EPS:
        why.append(f"the walk starts on s {axis:.2f}, {abs(axis - axis_s):.2f} m off its stair and door's line s {axis_s:.2f}")
    if axis_s is not None and len(legs) == 1 and abs((legs[-1][2] + legs[-1][3]) / 2 - axis) > AXIS_EPS:
        why.append("the walk does not run straight out on its stair's line")
    for seg in barriers(inst, axis):
        for leg in legs:
            if _seg_hits_rect(seg, leg):
                why.append(f"the walk (u {leg[0]:.2f}-{leg[1]:.2f}, s {leg[2]:.2f}-{leg[3]:.2f}) crosses the boundary's "
                           f"run x {seg[0]:.2f}, s {seg[1]:.2f}-{seg[3]:.2f}: no opening or gate there")
    if sidecar is None:
        why.append("no 1904 sidecar places the house, so the walker cannot be asked")
        return why
    frame = to_frame(sidecar.get("placement") or {})
    for other, poly in solids:
        local = [frame(e, n) for e, n in poly]
        for leg in legs:
            if _poly_hits_rect(local, leg):
                who = "its own footprint" if other == sid else f"{other}'s footprint"
                why.append(f"the walk (u {leg[0]:.2f}-{leg[1]:.2f}, s {leg[2]:.2f}-{leg[3]:.2f}) runs into {who}, "
                           "which the walker holds solid: a visitor cannot walk up it")
                break
    return why


def _covers(phase) -> bool:
    r = phase.get("documented_range") or {}
    try:
        a = dt.date.fromisoformat(r["from"][:10])
        b = dt.date.fromisoformat(r["to"][:10])
    except (KeyError, TypeError, ValueError):
        return False
    return a <= SCENE_DAY <= b


def _front_yard(phase):
    kit = ((phase.get("form") or {}).get("entrance_kit") or {}).get("value") or {}
    return (kit.get("k01.opening.door_leaf") or {}).get("front_yard_m")


def worked_houses():
    """(id, phase id, front_yard_m) of every worked house with a phase in the 1904 scene."""
    for p in sorted((ROOT / "data" / "structures").glob("*.json")):
        try:
            st = json.loads(p.read_text())
        except json.JSONDecodeError:
            continue
        if not isinstance(st, dict) or st.get("archetype") not in WORKED:
            continue
        if (st.get("function") or {}).get("value", "residence") != "residence":
            continue     # T-1932: an alley outbuilding built from a house kit has no front door to walk to
        if (st.get("part_of") or {}).get("value"):
            continue     # T-3566: one dwelling with the house it names (1721's frame house behind its brick front), whose walk is that house's
        for ph in st.get("phases", []):
            if _covers(ph):
                yield st["id"], ph["id"], _front_yard(ph)


def stair_axes() -> dict:
    """Rule 4's line for each worked house (T-3773): its hung front door's middle along the front
    (data/humans/doors_1904.json, the plan in the model's frame), or the entrance kit's `stoop_v_m`
    where a picture stands the stair off the door, less a porch door's offset off its arch's axis
    (T-3634); a side stoop's house is not held to one."""
    try:
        rows = json.loads((ROOT / "data" / "humans" / "doors_1904.json").read_text())["structures"]
    except (OSError, ValueError, KeyError):
        return {}
    door = {}
    for r in rows:
        for d in r.get("doors") or []:
            if d.get("id", "").endswith(":front") and (d.get("plan") or {}).get("origin"):
                door[r["structure"]] = float(d["plan"]["origin"][1])
    out = {}
    for p in sorted((ROOT / "data" / "structures").glob("*.json")):
        sid = p.stem
        if sid not in door:
            continue
        try:
            st = json.loads(p.read_text())
        except json.JSONDecodeError:
            continue
        kits = [((ph.get("form") or {}).get("entrance_kit") or {}).get("value") or {} for ph in st.get("phases", []) if _covers(ph)]
        kit = (kits[0] if kits else {}).get("k01.opening.door_leaf") or {}
        if kit.get("side_stoop"):
            continue
        # T-3634: a porch door behind an arch stands `offset_m` off the arch's axis, and the stair
        # comes down out of the arch (2021's, the Chicagology photograph), so its line is the arch's
        off = float((kit.get("porch_door") or {}).get("offset_m", 0.0))
        out[sid] = float(kit["stoop_v_m"]) if "stoop_v_m" in kit else door[sid] - off
    return out


def load_sidecars() -> dict:
    out = {}
    for p in sorted((ROOT / "data" / "sidecars" / "1904").glob("*.json")):
        try:
            out[p.stem] = json.loads(p.read_text())
        except json.JSONDecodeError:
            continue
    return out


def run(houses, read_extras, sidecars, pending, axes=None, read_clear=None) -> tuple[list[str], list[str]]:
    """(failures, report lines). `axes`: each house's stair line (stair_axes), rule 4;
    `read_clear(sid, phase, sidecar)`: the least its flags stand over the ground (rule 5)."""
    axes = axes or {}
    solids = solid_footprints(sidecars)
    fails, lines, seen = [], [], set()
    for sid, phase, yard_m in houses:
        seen.add(sid)
        try:
            ex = read_extras(sid, phase)
        except FileNotFoundError:
            why = [f"no GLB for its 1904 phase {phase}"]
        else:
            why = judge(sid, ex, sidecars.get(sid), solids, yard_m, axes.get(sid))
            clear = read_clear(sid, phase, sidecars.get(sid)) if read_clear and sidecars.get(sid) else None
            if clear is not None and clear < WALK_CLEAR_M:
                why.append(f"the walk's flags stand {clear * 1000:.0f} mm over the ground the app lays under them, "
                           f"under {WALK_CLEAR_M * 1000:.0f} mm: the lawn comes up through the walk "
                           "(lift the yard with yard.grade_m; --grades reads it)")
        if not why:
            if sid in pending:
                fails.append(f"{sid}: passes now; take it out of PENDING (it names {pending[sid]})")
            lines.append(f"  ok       {sid}")
            continue
        if sid in pending:
            lines.append(f"  pending  {sid} ({pending[sid]}): {why[0]}")
            continue
        fails += [f"{sid}: {w}" for w in why]
        lines.append(f"  FAIL     {sid}: {why[0]}")
    for sid in sorted(set(pending) - seen):
        fails.append(f"{sid}: in PENDING but not a worked house in the 1904 scene; take it out")
    return fails, lines


def _real_extras(sid, phase):
    return glb_extras(ROOT / "assets" / "gltf" / f"{sid}__{phase}.glb")


_HEIGHT = []


def _real_clear(sid, phase, sidecar, reading=False):
    """Rule 5 on the built GLB: the flags' least clearance over the app's ground (or, with
    `reading`, (clearance, the yard.grade_m reading))."""
    if not _HEIGHT:
        _HEIGHT.append(load_height())
    height = _HEIGHT[0]
    extras, prims = glb_mesh(ROOT / "assets" / "gltf" / f"{sid}__{phase}.glb")
    legs = walk_legs(list(instances(extras)))
    if not legs:
        return None
    pl = sidecar.get("placement") or {}
    base = bed_height(prims, pl, height)
    c = clearance(walk_tops(prims, legs), base, pl, height)
    if not reading:
        return c
    front_u = None
    st = json.loads((ROOT / "data" / "structures" / f"{sid}.json").read_text())
    for ph in st.get("phases", []):
        fh = ((ph.get("form") or {}).get("frame_house") or {}).get("value")
        if ph["id"] == phase and fh:
            front_u = fh["blocks"][0]["rect_uv"][2]
    return c, grade_reading(extras, legs, base, pl, height, front_u)


# -- the self-test: each fault planted on a synthetic house ---------------------------------

def _synthetic():
    """A house 10 m deep, its front at u 10, a stoop foot at u 12, the public walk at u 16, its
    fence on u 15.85 with a gate at s 4 (1.3 m), a walk through it; placed at the origin."""
    walk = {"id": "k14.yard.front_walk", "family": "yard", "instances": [
        {"params": {"width_m": 1.28, "flags": 4}, "sockets": {"stoop_foot": [12.0, 0.06, -4.0],
                                                               "public_walk": [16.0, 0.06, -4.0]}}]}
    fence = {"id": "k11.fence.spear_on_curb", "family": "fence", "instances": [
        {"params": {}, "sockets": {"line_south": [15.85, 0.0, 1.0], "line_north": [15.85, 0.0, -9.0]}}]}
    gate = {"id": "k11.gate.walk_gate_on_piers", "family": "gate", "instances": [
        {"params": {"clear_m": 1.3}, "sockets": {"opening": [15.85, 0.0, -4.0]}}]}
    front = {"id": "k01.wall.street_front", "family": "wall", "instances": [
        {"params": {}, "sockets": {"base": [10.0, 0.0, 0.0], "top": [10.0, 9.0, 0.0]}}]}
    ex = {"k01": {"components": [walk, fence, gate, front]}}
    sc = {"placement": {"local_e": 0.0, "local_n": 0.0, "rotation_deg": 0.0},
          "footprint": {"polygon": [[0, 0], [10, 0], [10, 8], [0, 8]]}}
    return ex, sc


def self_test() -> int:
    import copy
    bad = 0

    def case(name, ex, scs, pending, want_fail):
        nonlocal bad
        fails, _ = run([("h", "p", 6.0)], lambda s, p: ex, scs, pending)
        ok = bool(fails) == want_fail
        print(f"   self-test | {'ok  ' if ok else 'FAIL'} {name}: {fails[0] if fails else 'passes'}")
        bad += not ok

    ex, sc = _synthetic()
    case("a walk through its gate passes", ex, {"h": sc}, {}, False)
    e = copy.deepcopy(ex); e["k01"]["components"] = [c for c in e["k01"]["components"] if c["family"] != "yard"]
    case("no walk is refused", e, {"h": sc}, {}, True)
    e = copy.deepcopy(ex); e["k01"]["components"] = [c for c in e["k01"]["components"] if c["family"] != "gate"]
    case("a walk through a fence with no gate is refused", e, {"h": sc}, {}, True)
    e = copy.deepcopy(ex); e["k01"]["components"][2]["instances"][0]["sockets"]["opening"] = [15.85, 0.0, -7.0]
    case("a gate beside the walk, not on it, is refused", e, {"h": sc}, {}, True)
    e = copy.deepcopy(ex); e["k01"]["components"][0]["instances"][0]["sockets"]["public_walk"] = [14.0, 0.06, -4.0]
    case("a walk stopping short of the public walk is refused", e, {"h": sc}, {}, True)
    blocker = {"placement": {"local_e": 13.0, "local_n": 3.0, "rotation_deg": 0.0},
               "footprint": {"polygon": [[0, 0], [1, 0], [1, 2], [0, 2]]}}
    case("a footprint across the walk is refused", ex, {"h": sc, "shed": blocker}, {}, True)
    e = copy.deepcopy(ex); e["k01"]["components"][0]["instances"][0]["sockets"]["stoop_foot"] = [9.0, 0.06, -4.0]
    case("a walk run into the house's own footprint is refused", e, {"h": sc}, {}, True)
    coping = {"id": "k11.wall.stone_coping_wall", "family": "wall", "instances": [
        {"params": {"thickness_m": 0.3, "lot_s_m": [-1.0, 9.0],
                    "runs": [{"to_s_m": 7.0, "height_m": 0.4}, {"to_s_m": 9.0, "opening": True}]},
         "sockets": {"street": [16.0, 0, 0]}}]}
    e = copy.deepcopy(ex); e["k01"]["components"] = [e["k01"]["components"][0], coping, e["k01"]["components"][3]]
    case("a walk through a coping wall's laid run is refused", e, {"h": sc}, {}, True)
    e["k01"]["components"][0]["instances"][0]["params"]["legs_m"] = [
        [12.0, 13.6, 3.36, 4.64, "u"], [13.6, 14.88, 3.36, 8.64, "s"], [14.88, 16.0, 7.36, 8.64, "u"]]
    e["k01"]["components"][0]["instances"][0]["sockets"]["public_walk"] = [16.0, 0.06, -8.0]
    case("a turned walk out through the coping's opening passes", e, {"h": sc}, {}, False)
    e2 = copy.deepcopy(e); e2["k01"]["components"][0]["instances"][0]["params"]["legs_m"][1][0:2] = [13.6, 14.3]
    case("a turned walk whose legs do not meet is refused", e2, {"h": sc}, {}, True)
    case("a PENDING house that passes is refused (take it out)", ex, {"h": sc}, {"h": "T-0000"}, True)
    e = copy.deepcopy(ex); e["k01"]["components"] = []
    case("a PENDING house that fails is reported, not refused", e, {"h": sc}, {"h": "T-0000"}, False)
    # T-3222: a K16 front names its walk and its fence's runs under "k16", the runs by their ends
    k16 = {"k16": {"components": [copy.deepcopy(ex["k01"]["components"][0]), {
        "id": "k16.boundary.street_fence", "family": "fence", "instances": [
            {"params": {}, "sockets": {"end_a": [15.85, 0.0, 1.0], "end_b": [15.85, 0.0, -3.3]}},
            {"params": {}, "sockets": {"end_a": [15.85, 0.0, -4.7], "end_b": [15.85, 0.0, -9.0]}}]}]}}
    case("a K16 walk through its fence's gateway passes", k16, {"h": sc}, {}, False)
    e = copy.deepcopy(k16); e["k16"]["components"][1]["instances"][1]["sockets"]["end_a"] = [15.85, 0.0, -3.3]
    case("a K16 walk across its fence's run is refused", e, {"h": sc}, {}, True)
    # T-3773: the walk is held to its stair and door's line
    def case_axis(name, ex, axis_s, want_fail):
        nonlocal bad
        fails, _ = run([("h", "p", 6.0)], lambda s, p: ex, {"h": sc}, {}, {"h": axis_s})
        ok = bool(fails) == want_fail
        print(f"   self-test | {'ok  ' if ok else 'FAIL'} {name}: {fails[0] if fails else 'passes'}")
        bad += not ok
    case_axis("a walk on its door's line passes", ex, 4.0, False)
    case_axis("a walk 1.14 m off its door's line is refused (2010 Prairie, T-3773)", ex, 2.86, True)
    # T-3883: rule 5, the flags over the app's ground. The synthetic house's walls stand on y = 0
    # at u 0..10; its walk's flags (s 3.36-4.64, u 12-16) top out at 0.06.
    walls = ("brick", [(0.0, 0.0, 0.0), (10.0, 0.0, 0.0), (10.0, 0.0, -8.0)], None)
    flags = ("stoop_stone", [(u, 0.06, -s) for u in (12.0, 14.0, 16.0) for s in (3.36, 4.64)], None)
    legs = [(12.0, 16.0, 3.36, 4.64)]
    pl = sc["placement"]

    def case_clear(name, height, want_fail):
        nonlocal bad
        c = clearance(walk_tops([walls, flags], legs), bed_height([walls, flags], pl, height), pl, height)
        fails, _ = run([("h", "p", 6.0)], lambda s, p: ex, {"h": sc}, {}, None, lambda s, p, d: c)
        ok = bool(fails) == want_fail
        print(f"   self-test | {'ok  ' if ok else 'FAIL'} {name}: {fails[0] if fails else 'passes'}")
        bad += not ok
    case_clear("flags 0.06 m proud of level ground pass", lambda e, n: 4.5, False)
    case_clear("ground rising 7 mm a metre toward the street, through the flags, is refused (1905 Prairie)",
               lambda e, n: 4.5 + 0.007 * max(0.0, e), True)
    fails, _ = run([], lambda s, p: ex, {"h": sc}, {"ghost": "T-0000"})
    ok = bool(fails)
    print(f"   self-test | {'ok  ' if ok else 'FAIL'} a PENDING id that is not a worked house is refused: "
          f"{fails[0] if fails else 'passes'}")
    bad += not ok
    print(f"   self-test | {'ok' if not bad else 'FAIL'}: {19 - bad} of 19 cases")
    return 1 if bad else 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--check", action="store_true")
    g.add_argument("--report", action="store_true")
    g.add_argument("--self-test", action="store_true")
    g.add_argument("--grades", action="store_true",
                   help="every house's flags' clearance over the ground, and the yard.grade_m reading of those under the bar")
    a = ap.parse_args(argv)
    if a.self_test:
        return self_test()
    houses = list(worked_houses())
    sidecars = load_sidecars()
    if a.grades:
        for sid, phase, _y in houses:
            if sid not in sidecars:
                continue
            got = _real_clear(sid, phase, sidecars[sid], reading=True)
            if got is None or got[0] is None:
                continue
            flag = "  UNDER " if got[0] < WALK_CLEAR_M else "  ok    "
            print(f"{flag}{sid:44s} {got[0] * 1000:5.0f} mm  grade_m {json.dumps(got[1])}")
        return 0
    fails, lines = run(houses, _real_extras, sidecars, PENDING, stair_axes(), _real_clear)
    if a.report or fails:
        print("\n".join(lines))
    n_ok = sum(l.startswith("  ok") for l in lines)
    n_pend = sum(l.startswith("  pending") for l in lines)
    if fails:
        print("check_house_walks: FAIL")
        for f in fails:
            print(f"  {f}")
        return 1
    print(f"check_house_walks: ok — {n_ok} worked 1904 houses walked into from the public walk through an "
          f"opening; {n_pend} pending on their lanes ({', '.join(sorted(set(PENDING.values()))) or 'none'})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
