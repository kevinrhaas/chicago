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

WHAT IT WRITES for each building: its footprint (box and polygon), wall height and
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


def read_building(sc, rec):
    arch = sc["archetype"]
    PM, M = _ARCH[arch]
    ph = next(q for q in rec["phases"] if q["id"] == sc["phase"])
    p = PM.from_phase(ph, rec)
    _REC.clear()
    _ROOFS.clear()
    try:
        M.build(p, sc["id"])
    except _Laid:
        pass
    poly = [(float(a), float(b)) for a, b in ph["footprint"]["polygon"]]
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
                      "polygon": [P(x, y) for x, y in poly]},
        "wall_height_m": r3(p.wall_height_m),
        "stories": float(getattr(p, "stories", 1) or 1),
        "levels": [{"index": i, **L} for i, L in enumerate(levels)],
        "roof": roof,
        "openings": sorted(opened, key=lambda o: (str(o.get("side")), o.get("floor") if o.get("floor") is not None else 99, o.get("bay", 0), o["sill_m"])),
    }
    if arch == "outbuilding" and p.open_sides:
        out["open_sides"] = list(p.open_sides)
    if arch == "fort_structure":
        out["fort_kind"] = p.kind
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
