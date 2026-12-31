#!/usr/bin/env python3
"""The outside of every 1835 and 1812 building, read from the generators that draw it (T-4099).

    python3 tools/interiors_exteriors.py --year 1835            # writes interiors/exteriors/1835.json
    python3 tools/interiors_exteriors.py --year 1812 --check    # exit 1 if the file is stale

The 1871 town is drawn from a kit of templates, and lib/exterior.mjs ports the kit's
rules to answer its openings. The 1835 and 1812 towns are drawn building by building by
six archetype generators (frame_dwelling, frame_storefront, frame_tavern, log_dwelling,
outbuilding, fort_structure), each from its own record, with thousands of lines of
set-out between them. Porting that by hand would be a second copy to drift. Instead this
runs each archetype's own `build()` without Blender and writes down every opening it
draws, the storeys it stands on and the roof it builds, so a plan answers exactly the
openings a visitor sees from the street.

HOW. `bpy` is stood in by an inert object (nothing it returns is read), PIL is hidden so
the brick palette resolves to its stated figures as it does inside Blender, and
`MeshBuilder.to_object` stops the build once the geometry is laid. Every call of the
shared openings kit (`generators/common/openings.py`) made by the archetype itself, not by
the kit, is one opening; an outbuilding's holes come from `outbuilding_params.openings()`,
the reader its mesh and its validator already share. Every `add_gable_roof` call is
recorded and the one over the footprint's middle is the building's roof.

THE FRAME is the interior contract's (docs/INTERIORS.md): metres, `x` across the width,
`z` from the front wall at -depth/2 to the back at +depth/2 (the front faces -Z). The
archetypes build their front on the footprint's max-y edge, so x = x_a - cx and
z = cy - y_a about the footprint's bounding box.

WHAT IT WRITES for each building: its footprint (box and polygon, and `centre_uv`, the
plan's centre in the record's own metres, T-4579), wall height and
storeys, the levels an interior stands on (ground first, a level under a gable roof where
the drawn roof is high enough to stand in), the roof, and every opening with its side,
its edge along the wall, its sill and head, the level it opens from and the portal that
answers it. An opening that stands on no wall of the footprint (a wing the record's
footprint does not hold) or above the walls under a roof too low to stand in is kept,
with `floor: null` and a `note`, so the plan test can name the building rather than lose
the opening.
"""

from __future__ import annotations

import argparse
import importlib
import json
import math
import sys
from pathlib import Path
from types import ModuleType

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "generators"))

PLANNED = ("frame_dwelling", "frame_storefront", "frame_tavern", "log_dwelling",
           "outbuilding", "fort_structure")
NOT_BUILDINGS = {
    "camp": "an encampment of tents and fires, not a building",
    "lodge_camp": "a camp of bark and mat lodges, drawn as a camp rather than a building",
    "palisade": "a fence or stockade, not a building",
    "bridge_timber": "a bridge",
    "pier_crib": "harbour works",
    "haystack": "a haystack",
}
SNAP_M = 0.35       # a shop front or door is set back this far at most into its wall
ROOF_M = 0.15       # rafters and boards: the clear under a roof is its outer height less this
STAND_M = 2.25      # a level under the roof must clear this at the ridge (2.1 m + ROOF_M)


class _Inert:
    """Stands in for every bpy object: whatever is asked of it, it is."""
    def __init__(self, *a, **k): pass
    def __getattr__(self, n): return _Inert()
    def __call__(self, *a, **k): return _Inert()
    def __setattr__(self, n, v): pass
    def __getitem__(self, k): return _Inert()
    def __iter__(self): return iter(())
    def __len__(self): return 0


def _no_blender():
    bpy = ModuleType("bpy")
    bpy.data, bpy.context, bpy.ops, bpy.app = _Inert(), _Inert(), _Inert(), _Inert()
    sys.modules["bpy"] = bpy
    sys.modules["PIL"] = None   # the palette's stated figures, as inside Blender


class _Laid(Exception):
    pass


_no_blender()
from common import mesh as _mesh, openings as _kit  # noqa: E402

_REC: list = []
_ROOFS: list = []
_depth = [0]


def _laid(self, materials=None):
    raise _Laid()


_mesh.MeshBuilder.to_object = _laid
_add_gable_roof = _mesh.MeshBuilder.add_gable_roof


def _gable(self, x0, y0, x1, y1, eave_z, pitch_deg, confidence, mat=0, overhang=0.25,
           ridge_along_x=True):
    ridge = _add_gable_roof(self, x0, y0, x1, y1, eave_z, pitch_deg, confidence, mat,
                            overhang, ridge_along_x)
    _ROOFS.append((x0, y0, x1, y1, eave_z, pitch_deg, overhang, ridge_along_x, ridge))
    return ridge


_mesh.MeshBuilder.add_gable_roof = _gable

# A kit call made by the archetype is an opening; the kit's own calls inside it are parts.
_KIT = {"window": "window", "panelled_door": "door", "batten_door": "door",
        "surround": "surround", "sash": "show_window", "panelled_leaf": "door",
        "transom_light": "transom", "board_shutter": "shutter"}


def _wrap(name, kind):
    f = getattr(_kit, name)

    def g(b, w, u0, u1, z0, z1, *a, **k):
        if _depth[0] == 0:
            _REC.append({"kind": kind, "axis": w.axis, "plane": float(w.plane),
                         "u0": float(u0), "u1": float(u1), "z0": float(z0), "z1": float(z1)})
        _depth[0] += 1
        try:
            return f(b, w, u0, u1, z0, z1, *a, **k)
        finally:
            _depth[0] -= 1
    setattr(_kit, name, g)


for _n, _k in _KIT.items():
    _wrap(_n, _k)

_ARCH = {}
for _a in PLANNED:
    _ARCH[_a] = (importlib.import_module(f"archetypes.{_a}_params"),
                 importlib.import_module(f"archetypes.{_a}"))

# outbuilding sides in its own elevation frame (outbuilding._to3)
_OB_WALL = {"front": ("y", "D"), "back": ("y", 0.0), "left": ("x", 0.0), "right": ("x", "W")}
_ob = _ARCH["outbuilding"][1]
_jail = _ob._jail_gable_light


def _jail_light(b, p, conf):
    """Gale's barred gable light (T-2380): its dark recess is the opening."""
    face = _ob._face

    def rec(b2, side, p2, off, pts, c, mat, inward=False):
        if mat == _ob.M_DARK:
            us, zs = [q[0] for q in pts], [q[1] for q in pts]
            axis, plane = _OB_WALL[side]
            plane = {"D": p.depth_m, "W": p.width_m}.get(plane, plane)
            _REC.append({"kind": "window", "axis": axis, "plane": float(plane),
                         "u0": min(us), "u1": max(us), "z0": min(zs), "z1": max(zs)})
        return face(b2, side, p2, off, pts, c, mat, inward)
    _ob._face = rec
    try:
        return _jail(b, p, conf)
    finally:
        _ob._face = face


_ob._jail_gable_light = _jail_light

# A log house's hipped-end and coursed-gable roofs are laid face by face, not by
# add_gable_roof (log_dwelling._roof); their slopes are the same gable's, 0.25 m over the
# walls, so the gable is recorded from the ridge it returns.
_log = _ARCH["log_dwelling"][1]
_log_roof = _log._roof


def _log_gable(b, p, x0, y0, x1, y1, eave_z, conf):
    n = len(_ROOFS)
    ridge = _log_roof(b, p, x0, y0, x1, y1, eave_z, conf)
    if len(_ROOFS) == n and p.roof_type == "gable":
        along_x = (p.hip_end is not None or p.end_gable_courses == "+x"
                   or p.front_gable_cladding != "log_courses")
        _ROOFS.append((x0, y0, x1, y1, eave_z, float(p.roof_pitch_deg), 0.25, along_x, ridge))
    return ridge


_log._roof = _log_gable

# A fort's gable is laid by its own `_gable_roof`, through the wall head at the wall line
# and on down past it (fort_structure._gable_roof): recorded from the ridge it returns,
# with no overhang above the wall line (T-4099, the 1835 magazine).
_fort = _ARCH["fort_structure"][1]
_fort_gable_roof = _fort._gable_roof


def _fort_gable(b, p, x0, y0, x1, y1, eave_z, t, conf, c_wall, grid0):
    ridge = _fort_gable_roof(b, p, x0, y0, x1, y1, eave_z, t, conf, c_wall, grid0)
    _ROOFS.append((x0, y0, x1, y1, eave_z, float(p.roof_pitch_deg), 0.0,
                   (x1 - x0) >= (y1 - y0), ridge))
    return ridge


_fort._gable_roof = _fort_gable

# A tavern whose gable ends are clad as walls lays its roof plane by plane
# (frame_tavern._wall_clad_gable_roof), not by add_gable_roof. Recorded apart, and read
# only for a building of several parts (T-4108), so no building read before moves.
_CLAD: list = []
_tav = _ARCH["frame_tavern"][1]
_tav_clad = _tav._wall_clad_gable_roof


def _tav_clad_gable(b, params, w, d, wall_z, conf, ridge_along_x):
    ridge = _tav_clad(b, params, w, d, wall_z, conf, ridge_along_x)
    _CLAD.append((0.0, 0.0, w, d, wall_z, float(params.roof_pitch_deg), 0.25,
                  ridge_along_x, ridge))
    return ridge


_tav._wall_clad_gable_roof = _tav_clad_gable

# The Sauganash's pictured entrance (frame_tavern._pictured_front_entrance) draws its leaf
# as a dark field between two side lights, not through the kit's door: its case, from the
# threshold to the transom's top, is recorded as the door it is (T-4108).
_tav_entrance = _tav._pictured_front_entrance


def _tav_front_entrance(b, params, cx, d):
    g = params.front_opening_details
    inner = g["jamb_outer_width_m"] / 2 - .14
    if _depth[0] == 0:
        _REC.append({"kind": "door", "axis": "y", "plane": float(d), "u0": float(cx - inner),
                     "u1": float(cx + inner), "z0": 0.04, "z1": float(g["transom_top_m"])})
    _depth[0] += 1
    try:
        return _tav_entrance(b, params, cx, d)
    finally:
        _depth[0] -= 1


_tav._pictured_front_entrance = _tav_front_entrance

r3 = lambda v: round(float(v), 3)  # noqa: E731


def _levels(arch, p):
    """[floor_m, ...] of the full storeys, the top of the walls, and the floor a half
    storey stands on (None when there is no half storey)."""
    H = float(p.wall_height_m)
    stories = float(getattr(p, "stories", 1) or 1)
    full = max(1, int(stories))
    half = abs(stories - 1.5) < 1e-9 and arch in ("frame_dwelling", "frame_storefront")
    if half:
        return [0.0], H, H - float(p.knee_wall_m)
    if arch == "frame_dwelling":
        sh = H / 2.0 if stories >= 2 else H
        return [i * sh for i in range(full)], H, None
    if arch == "frame_storefront":
        return [i * p.story_height_m for i in range(full)], H, None
    if arch == "frame_tavern":
        first = p.first_story_height_m or H / full
        rest = (H - first) / (full - 1) if full > 1 else 0.0
        # a raised entrance (the Tremont's 0.6 m platforms) opens onto a ground floor
        # at its threshold: the first storey is counted from there (T-4099)
        raise_m = float(getattr(p, "entry_raise_m", 0.0) or 0.0)
        return [raise_m] + [first + i * rest for i in range(full - 1)], H, None
    if arch == "fort_structure":
        return [i * p.storey_height_m for i in range(full)], H, None
    return [i * H / full for i in range(full)], H, None


def _rects(arch, p):
    out = list(_REC)
    if arch == "outbuilding":
        OP = _ARCH["outbuilding"][0]
        for side, items in OP.openings(p).items():
            axis, plane = _OB_WALL[side]
            plane = {"D": p.depth_m, "W": p.width_m}.get(plane, plane)
            for kind, u0, u1, z0, z1 in items:
                out.append({"kind": kind, "axis": axis, "plane": float(plane),
                            "u0": float(u0), "u1": float(u1), "z0": float(z0), "z1": float(z1)})
    return out


def _merge(rects):
    """One rectangle an opening: a transom over its door, a shutter over its light and a
    door's own leaf are one opening."""
    rects = sorted(rects, key=lambda r: (r["axis"], round(r["plane"], 2), r["u0"], r["z0"]))
    out = []
    for r in rects:
        for m in out:
            if m["axis"] != r["axis"] or abs(m["plane"] - r["plane"]) > SNAP_M:
                continue
            ou = min(m["u1"], r["u1"]) - max(m["u0"], r["u0"])
            oz = min(m["z1"], r["z1"]) - max(m["z0"], r["z0"])
            if ou > 0.5 * min(m["u1"] - m["u0"], r["u1"] - r["u0"]) and oz > -0.05:
                m["kinds"].add(r["kind"])
                for k, f in (("u0", min), ("z0", min), ("u1", max), ("z1", max)):
                    m[k] = f(m[k], r[k])
                break
        else:
            out.append({**r, "kinds": {r["kind"]}})
    return out


def _kind(m, ground=0.0):
    """The opening's kind, and the portal the contract answers it with. A door is a
    street door where its sill stands at the ground floor (`ground` over the base)."""
    k = m["kinds"]
    if "open_bay" in k:
        return "open_bay", "street_door"
    doorish = k & {"door", "loft_door"} or ("surround" in k and "shutter" not in k
                                             and m["z0"] < 0.3 and m["z1"] - m["z0"] > 1.5)
    if doorish:
        return ("door", "street_door") if m["z0"] - ground <= 0.25 else ("loft_door", "hoist_door")
    if "vent" in k:
        return "vent", "window"
    if "show_window" in k:
        return "show_window", "window"
    return "window", "window"


def _roof(p, poly_box):
    """The gable over the footprint's middle, in the plan frame, or the roof's type."""
    x0, y0, x1, y1 = poly_box
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    best = None
    for (a0, b0, a1, b1, eave, pitch, oh, along_x, ridge) in _ROOFS:
        if a0 - 1e-6 <= cx <= a1 + 1e-6 and b0 - 1e-6 <= cy <= b1 + 1e-6:
            if best is None or (a1 - a0) * (b1 - b0) > (best[2] - best[0]) * (best[3] - best[1]):
                best = (a0, b0, a1, b1, eave, pitch, oh, along_x, ridge)
    rt = getattr(p, "roof_type", None)
    if best is None and rt == "gable" and hasattr(p, "apex_z_m"):
        # an outbuilding draws its own gable (outbuilding._roof), from the run and rise
        # its params module states: the plane meets the wall head at the plate
        run, H = p.roof_run_m, float(p.wall_height_m)
        best = ((x0, y0, x1, y1, H) if p.ridge_along_x else (x0, y0, x1, y1, H)) + (
            float(p.roof_pitch_deg), 0.0, bool(p.ridge_along_x), float(p.apex_z_m))
        del run
    if best is None and rt in ("shed", "pyramid") and hasattr(p, "apex_z_m"):
        # an outbuilding's single slope or four-sided cap rises from every wall's head
        # (outbuilding._roof): the least clear inside is under the eave, the most under
        # the high side or the apex
        return {"form": rt, "eave_m": r3(p.wall_height_m), "top_m": r3(p.apex_z_m)}
    if best is None and rt == "gable":
        return {"form": "gable", "under": "no gable over the footprint's middle was read"}
    if best is None or rt not in ("gable", None):
        return {"form": rt or "none"}
    a0, b0, a1, b1, eave, pitch, oh, along_x, ridge = best
    if along_x:   # the ridge runs along x; the roof falls toward the front and back (plan z)
        return {"form": "gable", "ridge": "x", "centre": r3(cy - (b0 + b1) / 2),
                "half_span_m": r3((b1 - b0) / 2 + oh), "eave_m": r3(eave),
                "pitch_deg": r3(pitch), "ridge_m": r3(ridge)}
    return {"form": "gable", "ridge": "z", "centre": r3((a0 + a1) / 2 - cx),
            "half_span_m": r3((a1 - a0) / 2 + oh), "eave_m": r3(eave),
            "pitch_deg": r3(pitch), "ridge_m": r3(ridge)}


def roof_at(roof, x, z):
    """The roof's outer height above the base of the walls over a plan point."""
    t = math.tan(math.radians(roof["pitch_deg"]))
    off = abs((z if roof["ridge"] == "x" else x) - roof["centre"])
    return roof["eave_m"] + (roof["half_span_m"] - off) * t


# ------------------------------------------------------------------ several parts (T-4108)
#
# Most buildings are one rectangle, and are read as above. A building drawn as a main body
# with wings (a rear ell, a cross wing, a frame addition, a lean-to, an annex) or as an L of
# rooms is read part by part: each part is the rectangle its own walls are drawn on, with
# its own storeys and its own roof, from the same params the archetype draws it from. Its
# openings are the ones drawn on its walls. Only a building that cannot be read as one
# rectangle (an L-shaped footprint, or an opening on no wall of the record's footprint) is
# read this way, so no building read as one rectangle moves.


def _bbox(poly):
    xs, ys = [q[0] for q in poly], [q[1] for q in poly]
    return (min(xs), min(ys), max(xs), max(ys))


def _is_box(poly):
    if len(poly) != 4:
        return False
    x0, y0, x1, y1 = _bbox(poly)
    return all((abs(x - x0) < 1e-6 or abs(x - x1) < 1e-6) and (abs(y - y0) < 1e-6 or abs(y - y1) < 1e-6)
               for x, y in poly)


def _part(pid, kind, box, floors, top, half=None, roof=None, turn=None):
    return {"id": pid, "kind": kind, "box": tuple(float(v) for v in box),
            "floors": [float(f) for f in floors], "top": float(top), "half": half,
            "roof": roof, "turn": turn}


def _parts(arch, p, M):
    """The rectangles a building is drawn as, in the archetype's own frame, main first.
    `roof` is None where the part's gable is read from the roofs the build lays."""
    floors, top, half = _levels(arch, p)
    if arch == "frame_tavern":
        w, d, wz = p.width_m, p.depth_m, float(p.wall_height_m)
        out = [_part("main", "main", (0, 0, w, d), floors, top, half)]
        if p.log_wing:
            ww, wd, wh = p.log_wing_width_m, p.log_wing_depth_m, p.log_wing_height_m
            out.append(_part("log_wing", "log_wing", (0, d, ww, d + wd), [0], wh,
                             roof={"form": "shed", "eave_m": r3(wh), "top_m": r3(wh + 0.5)}))
        if p.rear_ell:
            ew, ed, eh = p.rear_ell_width_m, p.rear_ell_depth_m, p.rear_ell_wall_m
            out.append(_part("rear_ell", f"rear_ell_{p.rear_ell_door}", ((w - ew) / 2, -ed, (w + ew) / 2, 0), [0], eh))
        if p.cross_wing:
            x0 = w - d if p.cross_wing_end == "x_max" else 0.0
            out.append(_part("cross_wing", "cross_wing", (x0, -p.cross_wing_depth_m, x0 + d, 0), floors, wz))
        if p.enclosed_left_annex is not None:
            g = p.enclosed_left_annex
            for q in p.left_annex_parts:
                if not q["occupied"]:
                    continue
                v = g[q["id"]]
                roof = None
                if q["id"] != "boarding_range":
                    lo, hi = sorted((v["roof_low_m"], v["roof_high_m"]))
                    roof = {"form": "shed", "eave_m": r3(lo), "top_m": r3(hi)}
                turn = (q["x0"], q["back"], q["cos"], q["sin"]) if q["rotated"] else None
                out.append(_part(q["id"], f"annex_{q['id']}", (q["x0"], q["back"], q["x1"], q["front"]),
                                 [0], v["wall_m"], roof=roof, turn=turn))
            _clip_under_turned(out)
        return out
    if arch == "log_dwelling":
        LP = _ARCH["log_dwelling"][0]
        if p.compound_parts:
            t = math.tan(math.radians(p.roof_pitch_deg))
            out = []
            for i, (r, roof_r, axis, _o) in enumerate(p.compound_parts):
                h = LP.compound_wall_height(p, i)
                roof = None
                if p.compound_joint == "elbow":
                    # the elbow's roof is laid face by face (log_dwelling._elbow_roof): the
                    # core's ridge runs along y over its middle, the arm's along x over its own
                    cw, o = LP.core_extent(p)[2], p.compound_roof_overhang_m
                    roof = ((0.0, 0.0, cw, p.depth_m, h, float(p.roof_pitch_deg), o, False, h + cw / 2 * t) if i == 0
                            else (cw / 2, 0.0, p.width_m, cw, h, float(p.roof_pitch_deg), o, True, h + cw / 2 * t))
                out.append(_part("main" if i == 0 else f"room{i}", "elbow_arm" if p.compound_joint == "elbow" and i else "compound_room" if i else "main",
                                 r, [0], h, roof=roof))
            return out
        out = [_part("main", "main", LP.core_extent(p), floors, top, half)]
        if p.frame_addition:
            n, az = p.frame_addition_stories, p.addition_height_m
            out.append(_part("addition", "frame_addition", LP.addition_extent(p), [i * az / n for i in range(n)], az))
        if p.lean_to:
            out.append(_part("lean_to", "lean_to", LP.lean_to_extent(p), [0], p.lean_to_wall_m))
        return out
    if arch == "frame_dwelling" and p.ell:
        w, d = p.width_m, p.depth_m
        y0 = d - p.main_depth_m
        ex0, ex1 = M._ell_extent(p, w)
        return [_part("main", "main", (0, y0, w, d), floors, top, half),
                _part("ell", "ell", (ex0, 0, ex1, y0), [0], p.ell_height_m)]
    return [_part("main", "main", (0, 0, 0, 0), floors, top, half)]


def _clip_under_turned(out):
    """A part drawn turned across a neighbour's end (the Green Tree's boarding range over
    its connector) leaves the neighbour planned to where the turned walls begin, so no two
    parts claim one floor; the wedge between them is wall and roof, not a room."""
    for t in [q for q in out if q["turn"] is not None]:
        x0, y0, x1, y1 = t["box"]
        poly = [_turned(t["turn"], x, y) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
        for i, q in enumerate(out):
            if q is t or q["turn"] is not None:
                continue
            a0, b0, a1, b1 = q["box"]
            xs = [x for x, y in poly if b0 - 1e-9 <= y <= b1 + 1e-9]
            for (ax, ay), (bx, by) in zip(poly, poly[1:] + poly[:1]):
                for yy in (b0, b1):
                    if (ay - yy) * (by - yy) < 0:
                        xs.append(ax + (bx - ax) * (yy - ay) / (by - ay))
            cut = min(xs, default=a1)
            if a0 + 0.9 < cut < a1 - 1e-6:
                out[i] = {**q, "box": (a0, b0, math.floor(cut * 1000) / 1000, b1)}


def _turned(turn, x, y):
    if turn is None:
        return x, y
    px, py, cs, sn = turn
    dx, dy = x - px, y - py
    return px + dx * cs - dy * sn, py + dx * sn + dy * cs


def _part_roof(q, roofs):
    """The part's roof in its own frame: centred on the part, `x` along its width and `z`
    from its front wall back, as a building's roof is in the plan frame."""
    x0, y0, x1, y1 = q["box"]
    pcx, pcy = (x0 + x1) / 2, (y0 + y1) / 2
    r = q["roof"]
    if isinstance(r, dict):
        return dict(r)
    if r is None:
        best, score = None, 0.0
        for g in roofs:
            a0, b0, a1, b1 = g[:4]
            if not (a0 - 1e-6 <= pcx <= a1 + 1e-6 and b0 - 1e-6 <= pcy <= b1 + 1e-6):
                continue
            ix = max(0.0, min(x1, a1) - max(x0, a0)) * max(0.0, min(y1, b1) - max(y0, b0))
            union = (x1 - x0) * (y1 - y0) + (a1 - a0) * (b1 - b0) - ix
            if ix / union > score:
                best, score = g, ix / union
        if best is None:
            return {"form": "gable", "under": "no gable over the part's middle was read"}
        r = best
    a0, b0, a1, b1, eave, pitch, oh, along_x, ridge = r
    if along_x:
        return {"form": "gable", "ridge": "x", "centre": r3(pcy - (b0 + b1) / 2),
                "half_span_m": r3((b1 - b0) / 2 + oh), "eave_m": r3(eave),
                "pitch_deg": r3(pitch), "ridge_m": r3(ridge)}
    return {"form": "gable", "ridge": "z", "centre": r3((a0 + a1) / 2 - pcx),
            "half_span_m": r3((a1 - a0) / 2 + oh), "eave_m": r3(eave),
            "pitch_deg": r3(pitch), "ridge_m": r3(ridge)}


def _read_parts(arch, p, parts, out, cx, cy):
    """The building read part by part: `parts[]` with each part's rectangle (in the plan
    frame), storeys and roof (in the part's own frame), and every opening on the part
    whose wall it is drawn on, its `side`, `floor` and `bay` the part's own."""
    roofs = list(_ROOFS) + list(_CLAD)
    G = lambda q, x, y: (lambda t: [r3(t[0] - cx), r3(cy - t[1])])(_turned(q["turn"], x, y))  # noqa: E731
    walls = []
    for k, q in enumerate(parts):
        x0, y0, x1, y1 = q["box"]
        walls += [(k, "y", y1, x0, x1, "front"), (k, "y", y0, x0, x1, "back"),
                  (k, "x", x0, y0, y1, "left"), (k, "x", x1, y0, y1, "right")]
    reads = []
    for q in parts:
        roof = _part_roof(q, roofs)
        floors, top, half = q["floors"], q["top"], q["half"]
        levels = []
        for i, f in enumerate(floors):
            nxt = floors[i + 1] if i + 1 < len(floors) else (half if half is not None else top)
            levels.append({"floor_m": r3(f), "height_m": r3(nxt - f)})
        under = None
        if "ridge_m" in roof:
            floor = half if half is not None else top
            clear = roof["ridge_m"] - floor
            if clear >= STAND_M:
                under = {"floor_m": r3(floor), "height_m": r3(clear), "roof": "gable"}
            roof["under"] = (f"{clear - ROOF_M:.2f} m clear under the ridge, room to stand"
                             if under else
                             f"{clear - ROOF_M:.2f} m clear under the ridge, too low to stand in")
        reads.append({"roof": roof, "levels": levels, "under": under, "opened": []})
    off = []
    for m in _merge(_rects(arch, p)):
        hit = min((w for w in walls if w[1] == m["axis"] and abs(w[2] - m["plane"]) <= SNAP_M
                   and w[3] - 0.05 <= m["u0"] and m["u1"] <= w[4] + 0.05),
                  key=lambda w: (round(abs(w[2] - m["plane"]), 3), w[0]), default=None)
        if hit is None:
            kind, portal = _kind(m, parts[0]["floors"][0])
            off.append({"kind": kind, "portal": portal, "sill_m": r3(m["z0"]), "head_m": r3(m["z1"]),
                        "part": None, "side": None, "floor": None,
                        "note": f"stands on no wall of any part ({m['axis']} = {m['plane']:.2f}, from {m['u0']:.2f} to {m['u1']:.2f})"})
            continue
        k, axis, plane, a, b, side = hit
        q, R = parts[k], reads[k]
        kind, portal = _kind(m, q["floors"][0])
        o = {"kind": kind, "portal": portal, "sill_m": r3(m["z0"]), "head_m": r3(m["z1"]),
             "part": q["id"], "side": side}
        u0, u1 = max(m["u0"], a), min(m["u1"], b)
        o["edge"] = [G(q, u0, plane), G(q, u1, plane)] if axis == "y" else [G(q, plane, u0), G(q, plane, u1)]
        o["edge"] = sorted(o["edge"])
        lv = None
        for i, L in enumerate(R["levels"]):
            if L["floor_m"] - 0.05 <= m["z0"] < L["floor_m"] + L["height_m"] - 0.05:
                lv = i
        if R["under"] is not None and m["z0"] >= R["under"]["floor_m"] - 0.05:
            lv = len(R["levels"])
        if lv is None:
            o.update(floor=None, note=f"in the gable above the walls ({m['z0']:.2f} m up) "
                     "under a roof too low to stand in")
        else:
            o["floor"] = lv
        R["opened"].append(o)
    out_parts = []
    for q, R in zip(parts, reads):
        levels, opened = R["levels"], R["opened"]
        if R["under"] is not None and (q["half"] is not None or any(o.get("floor") == len(levels) for o in opened)):
            levels.append(R["under"])
        else:
            for o in opened:
                if o.get("floor") == len(levels):
                    o.update(floor=None, note="above the walls, where no level is floored")
        groups = {}
        for o in opened:
            if o.get("floor") is not None:
                groups.setdefault((o["side"], o["floor"]), []).append(o)
        for os_ in groups.values():
            os_.sort(key=lambda o: (o["edge"][0][0] + o["edge"][1][0], o["edge"][0][1] + o["edge"][1][1]))
            for i, o in enumerate(os_):
                o["bay"] = i
        x0, y0, x1, y1 = q["box"]
        part = {"id": q["id"], "kind": q["kind"],
                "polygon": [G(q, x0, y1), G(q, x1, y1), G(q, x1, y0), G(q, x0, y0)],
                "width_m": r3(x1 - x0), "depth_m": r3(y1 - y0), "wall_height_m": r3(q["top"]),
                "levels": [{"index": i, **L} for i, L in enumerate(levels)], "roof": R["roof"]}
        if q["turn"] is not None:
            part["turned_deg"] = r3(math.degrees(math.atan2(q["turn"][3], q["turn"][2])))
        out_parts.append(part)
    opened = off + [o for R in reads for o in R["opened"]]
    order = {q["id"]: i for i, q in enumerate(parts)}
    out = dict(out)
    out["levels"] = out_parts[0]["levels"]
    out["roof"] = out_parts[0]["roof"]
    out["openings"] = sorted(opened, key=lambda o: (order.get(o["part"], -1), str(o.get("side")), o.get("floor") if o.get("floor") is not None else 99, o.get("bay", 0), o["sill_m"]))
    out["parts"] = out_parts
    return out


def read_building(sc, rec):
    arch = sc["archetype"]
    PM, M = _ARCH[arch]
    ph = next(q for q in rec["phases"] if q["id"] == sc["phase"])
    p = PM.from_phase(ph, rec)
    _REC.clear()
    _ROOFS.clear()
    _CLAD.clear()
    try:
        M.build(p, sc["id"])
    except _Laid:
        pass
    poly = [(float(a), float(b)) for a, b in ph["footprint"]["polygon"]]
    parts = _parts(arch, p, M)
    drawn = None
    if len(parts) == 1 and not _is_box(poly) and parts[0]["box"] == _bbox(poly):
        # the archetype draws the record's L as its bounding box (T-4108): the walls a
        # visitor sees are the box's, so the box is the footprint an interior answers
        x0, y0, x1, y1 = parts[0]["box"]
        poly = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
        drawn = "the archetype draws the record's footprint as its bounding box"
    walk = _ARCH["fort_structure"][0].walked_entrance(p) if arch == "fort_structure" else None
    if walk is not None:
        # T-4108: a root house's room is inside its bank's slopes, the lighthouse's inside
        # its wall, and each is entered by the door drawn in the room's front face
        (x0, y0, x1, y1), (u0, u1, z0, z1) = walk
        poly = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
        drawn = "the room inside the tower's wall" if p.kind == "tower" else "the room inside the bank's slopes"
        _REC.append({"kind": "door", "axis": "y", "plane": float(y1), "u0": float(u0), "u1": float(u1),
                     "z0": float(z0), "z1": float(z1)})
    xs, ys = [q[0] for q in poly], [q[1] for q in poly]
    box = (min(xs), min(ys), max(xs), max(ys))
    cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
    W, D = box[2] - box[0], box[3] - box[1]
    P = lambda x, y: [r3(x - cx), r3(cy - y)]  # noqa: E731
    floors, top, half = _levels(arch, p)
    roof = _roof(p, box)

    levels = []
    for i, f in enumerate(floors):
        nxt = floors[i + 1] if i + 1 < len(floors) else (half if half is not None else top)
        levels.append({"floor_m": r3(f), "height_m": r3(nxt - f)})
    under = None
    if "ridge_m" in roof:
        floor = half if half is not None else top
        clear = roof["ridge_m"] - floor
        if clear >= STAND_M:
            under = {"floor_m": r3(floor), "height_m": r3(clear), "roof": "gable"}
        roof["under"] = (f"{clear - ROOF_M:.2f} m clear under the ridge, room to stand"
                         if under else
                         f"{clear - ROOF_M:.2f} m clear under the ridge, too low to stand in")
    elif half is not None:
        roof["under"] = "a half storey under a roof that is not a gable"

    edges = []
    for i in range(len(poly)):
        a, b = poly[i - 1], poly[i]
        if abs(a[1] - b[1]) < 1e-6:
            side = "front" if abs(a[1] - box[3]) < 1e-6 else "back" if abs(a[1] - box[1]) < 1e-6 else f"e{i}"
            edges.append(("y", a[1], min(a[0], b[0]), max(a[0], b[0]), side))
        elif abs(a[0] - b[0]) < 1e-6:
            side = "left" if abs(a[0] - box[0]) < 1e-6 else "right" if abs(a[0] - box[2]) < 1e-6 else f"e{i}"
            edges.append(("x", a[0], min(a[1], b[1]), max(a[1], b[1]), side))

    opened, any_roof_opening = [], False
    for m in _merge(_rects(arch, p)):
        kind, portal = _kind(m, floors[0])
        o = {"kind": kind, "portal": portal, "sill_m": r3(m["z0"]), "head_m": r3(m["z1"])}
        e = min((e for e in edges if e[0] == m["axis"] and abs(e[1] - m["plane"]) <= SNAP_M
                 and e[2] - 0.05 <= m["u0"] and m["u1"] <= e[3] + 0.05),
                key=lambda e: abs(e[1] - m["plane"]), default=None)
        if e is None:
            o.update(side=None, floor=None, note="stands on no wall of the footprint "
                     f"({m['axis']} = {m['plane']:.2f}, from {m['u0']:.2f} to {m['u1']:.2f})")
            opened.append(o)
            continue
        u0, u1 = max(m["u0"], e[2]), min(m["u1"], e[3])
        o["side"] = e[4]
        o["edge"] = [P(u0, e[1]), P(u1, e[1])] if e[0] == "y" else [P(e[1], u0), P(e[1], u1)]
        # the level it opens from: the storey its sill stands in, or the level under the roof
        mid = (m["z0"] + min(m["z1"], top if under is None else m["z1"])) / 2
        lv = None
        for i, L in enumerate(levels):
            if L["floor_m"] - 0.05 <= m["z0"] < L["floor_m"] + L["height_m"] - 0.05:
                lv = i
        if under is not None and m["z0"] >= under["floor_m"] - 0.05:
            lv = len(levels)
        if lv is None:
            any_roof_opening = True
            o.update(floor=None, note=f"in the gable above the walls ({m['z0']:.2f} m up) "
                     "under a roof too low to stand in")
        else:
            o["floor"] = lv
        del mid
        opened.append(o)
    if under is not None and (half is not None or any(o.get("floor") == len(levels) for o in opened)):
        levels.append(under)
    else:
        for o in opened:
            if o.get("floor") == len(levels):
                o.update(floor=None, note="above the walls, where no level is floored")
    # bays: numbered along each side and level, left to right as seen from outside
    groups = {}
    for o in opened:
        if o.get("floor") is not None:
            groups.setdefault((o["side"], o["floor"]), []).append(o)
    for (side, _f), os_ in groups.items():
        os_.sort(key=lambda o: (o["edge"][0][0] + o["edge"][1][0], o["edge"][0][1] + o["edge"][1][1]))
        for i, o in enumerate(os_):
            o["bay"] = i
    for o in opened:
        if o.get("edge"):
            o["edge"] = [o["edge"][0], o["edge"][1]] if o["edge"][0] <= o["edge"][1] else [o["edge"][1], o["edge"][0]]
    fn = rec.get("function")
    fn = fn.get("value") if isinstance(fn, dict) else fn
    out = {
        "id": sc["id"], "archetype": arch, "function": fn,
        "construction": getattr(p, "construction", None),
        "footprint": {"width_m": r3(W), "depth_m": r3(D),
                      "polygon": [P(x, y) for x, y in poly],
                      # T-4579: where the plan's centre stands in the record's own (u, v), the
                      # frame the model is drawn and placed in (buildings.js), so the page can
                      # stand the rooms in the drawn building (interiors/lib/early-entry.mjs)
                      "centre_uv": [r3(cx), r3(cy)]},
        "wall_height_m": r3(p.wall_height_m),
        "stories": float(getattr(p, "stories", 1) or 1),
        "levels": [{"index": i, **L} for i, L in enumerate(levels)],
        "roof": roof,
        "openings": sorted(opened, key=lambda o: (str(o.get("side")), o.get("floor") if o.get("floor") is not None else 99, o.get("bay", 0), o["sill_m"])),
    }
    if drawn:
        out["footprint"]["drawn"] = drawn
    if arch == "outbuilding" and p.open_sides:
        out["open_sides"] = list(p.open_sides)
    if arch == "fort_structure":
        out["fort_kind"] = p.kind
    if len(parts) > 1 and (not _is_box(poly) or any(o.get("side") is None and o.get("note", "").startswith("stands on no wall") for o in opened)):
        # a building of several parts (T-4108): read part by part
        out = _read_parts(arch, p, parts, out, cx, cy)
    return out


def read_year(year: str) -> dict:
    side = ROOT / "data" / "sidecars" / year
    buildings, skipped = [], {}
    index = json.loads((side / "index.json").read_text())
    for entry in sorted(index["structures"], key=lambda e: e["id"]):
        sc = json.loads((ROOT / "data" / entry["sidecar"]).read_text())
        a = sc.get("archetype")
        if a in PLANNED:
            rec = json.loads((ROOT / "data" / "structures" / f"{sc['id']}.json").read_text())
            buildings.append(read_building(sc, rec))
        else:
            why = NOT_BUILDINGS.get(a, "drawn by no archetype generator")
            skipped.setdefault(a or "none", {"why": why, "ids": []})["ids"].append(sc["id"])
    return {
        "schema": "interior-exteriors/1",
        "year": int(year),
        "derived_by": "tools/interiors_exteriors.py",
        "note": ("DERIVED: regenerate with `python3 tools/interiors_exteriors.py --year "
                 f"{year}`. The outside of every building the {year} archetype generators draw, "
                 "read from the generators themselves (frame as docs/INTERIORS.md). Not hand-edited."),
        "buildings": buildings,
        "not_planned": skipped,
    }


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--year", required=True, choices=["1812", "1835"])
    ap.add_argument("--check", action="store_true", help="exit 1 if the committed file is stale")
    args = ap.parse_args(argv)
    path = ROOT / "interiors" / "exteriors" / f"{args.year}.json"
    text = json.dumps(read_year(args.year), separators=(",", ":"), ensure_ascii=False) + "\n"
    if args.check:
        if not path.exists() or path.read_text() != text:
            print(f"{path.relative_to(ROOT)} is stale: run python3 tools/interiors_exteriors.py --year {args.year}")
            return 1
        print(f"{path.relative_to(ROOT)} is current")
        return 0
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text)
    print(f"wrote {path.relative_to(ROOT)}: {len(json.loads(text)['buildings'])} buildings")
    return 0


if __name__ == "__main__":
    sys.exit(main())
