"""T-3791: a square-headed doorway in a swept cheek's outer face beside the landing.

2008 Calumet's stoop in the December 1883 Inland Architect plate: the south cheek, beside the
porch's landing, has a dark square-headed opening from grade (about x 1547-1583, y 1225-1305 px
on the upright copy). The record names `cheek_form.door`; this holds the kit to it:

  * 2008 built so: the left (south) cheek's outer face is open from grade to the head between
    the jambs, a dark backing stands `depth_m` behind the face, the face over the head is
    closed, and the cheek is solid on either side of the doorway;
  * as-was: without `door`, the outer face is solid from grade to its top across the doorway;
  * refused: a doorway past the landing's level stretch, a head within 0.2 m of the cheek's top,
    a void deeper than the cheek, a door beside an arched cheek on its side, and a malformed
    record.

    python3 tools/test_k07_cheek_door.py
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "generators"))

from archetypes import k01_frontage as K1  # noqa: E402
from archetypes import k01_frontage_params as KP  # noqa: E402
from archetypes import k07_entrances as K7  # noqa: E402

SID = "hanford_house_2008_calumet"
failures = []


def check(ok, what):
    print(f"  {'ok  ' if ok else 'FAIL'} {what}")
    if not ok:
        failures.append(what)


def record():
    return json.loads((ROOT / "data" / "structures" / f"{SID}.json").read_text())


def cheek_form(st):
    return st["phases"][0]["form"]["entrance_kit"]["value"]["k01.opening.door_leaf"]["cheek_form"]


def entrance(st):
    ph = next(p for p in st["phases"] if "form" in p)
    a = K1.Assembly(SID, KP.from_phase(ph, st))
    v = a.door_variant()
    o = K7.Entrance(v, a._entrances)
    o.build()
    return o, v


def hit(o, role, s, y, out, axis=0):
    """Whether a face of `role` covers the point (s, y, out) along the s axis: a ray at height y
    and `out` from the face, crossing the plane s = `s`."""
    pr = o.prims.get(role)
    if not pr:
        return False
    P = o.Q(s, y, out)
    for i in range(0, len(pr.idx), 3):
        a, b, c = (pr.pos[pr.idx[i + k]] for k in range(3))
        if max(abs(q[0] - P[0]) for q in (a, b, c)) > 1e-6:
            continue   # not in the plane x = s
        # barycentric test in (y, z)
        (y1, z1), (y2, z2), (y3, z3) = ((q[1], q[2]) for q in (a, b, c))
        d = (z2 - z3) * (y1 - y3) + (y3 - y2) * (z1 - z3)
        if abs(d) < 1e-12:
            continue
        l1 = ((z2 - z3) * (P[1] - y3) + (y3 - y2) * (P[2] - z3)) / d
        l2 = ((z3 - z1) * (P[1] - y3) + (y1 - y3) * (P[2] - z3)) / d
        if min(l1, l2, 1 - l1 - l2) >= -1e-9:
            return True
    return False


print("== 2008's stoop, built to the 1883 plate")
st = record()
dw = cheek_form(st).get("door")
check(dw == {"side": "left", "out_m": 1.88, "width_m": 0.7, "head_m": 1.25, "depth_m": 0.25},
      f"the record names the south cheek's doorway ({dw})")
o, v = entrance(st)
R, half, c = v["stair"]["floor_m"], v["stair"]["width_m"] / 2, v["stair"].get("axis_s_m", 0.0)
t = o.data["parts"]["cheek"]["thickness_m"]
so, si = c - half - t, c - half
check(o.meta.get("cheek_door") == dw, f"K07 reports the doorway it built ({o.meta.get('cheek_door')})")
y_in, y_over = -R + 0.6, -R + dw["head_m"] + 0.15
check(not hit(o, "cheek", so, y_in, dw["out_m"]), "the cheek's outer face is open in the doorway")
check(hit(o, "cheek", so, y_over, dw["out_m"]), "the cheek's outer face is closed over the doorway's head")
for out in (dw["out_m"] - dw["width_m"] / 2 - 0.08, dw["out_m"] + dw["width_m"] / 2 + 0.08):
    check(hit(o, "cheek", so, y_in, out), f"the cheek is solid beside the doorway ({out:.2f} m out)")
check(hit(o, "arch_back", so + dw["depth_m"], y_in, dw["out_m"]), "the dark stands depth_m behind the face")
check(hit(o, "cheek", si, y_in, dw["out_m"]), "the cheek's inner face is untouched")

print("== as-was: no doorway without `door`")
st = record()
del cheek_form(st)["door"]
o, v = entrance(st)
check(hit(o, "cheek", so, y_in, dw["out_m"]), "the outer face is solid from grade across the doorway")
check("arch_back" not in o.prims or not hit(o, "arch_back", so + dw["depth_m"], y_in, dw["out_m"]),
      "no dark behind it")


def refused(change, what, err=(ValueError, KP.ParamError)):
    st = record()
    change(cheek_form(st)["door"])
    try:
        entrance(st)
    except err:
        check(True, f"refused: {what}")
        return
    check(False, f"refused: {what} (it built)")


print("== refused")
refused(lambda d: d.update(out_m=2.3), "a doorway running past the landing's level stretch")
refused(lambda d: d.update(head_m=1.6), "a head within 0.2 m of the cheek's top")
refused(lambda d: d.update(depth_m=0.3), "a void as deep as the cheek")
refused(lambda d: d.update(side="middle"), "a side that is neither left nor right")
refused(lambda d: d.pop("depth_m"), "a doorway with no depth")

if failures:
    print(f"FAIL {len(failures)}: " + "; ".join(failures))
    sys.exit(1)
print("PASS the south cheek carries the plate's doorway")
