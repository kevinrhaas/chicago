#!/usr/bin/env python3
"""T-3634: a K01 rear wing's front corner cut on a face of its own, held on 2021 Prairie.

The 1911 sheet cuts the south wing's south-west corner, and the Chicagology photograph's
light stands on that cut, not in the south face. So a wing may say `cut_corner`
({corner: north, front_m, side_m}), where its front runs past its host:

  * its front stops `front_m` short of the corner, its north wall `side_m` short of it, and
    the cut face between them is a wall of its own (`cut`), walled from grade to the wing's
    wall top and taking its own lights (windows.cut), held 0.30 m clear of its arrises;
  * nothing of the front or the north wall stands in the corner it took off;
  * the roof is carried on square over it, closed under on the wall top by a soffit
    exactly the size of the corner taken off;
  * every refusal says why.

    python3 tools/test_k01_wing_cut_corner.py
"""

from __future__ import annotations

import copy
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "generators"))

from archetypes import k01_frontage as K1  # noqa: E402
from archetypes import k01_frontage_params as KP  # noqa: E402

SID = "high_house_2021_prairie"
failures = []


def check(ok, what):
    print(("ok   " if ok else "FAIL ") + what)
    if not ok:
        failures.append(what)


def load():
    st = json.loads((ROOT / "data" / "structures" / f"{SID}.json").read_text())
    return st, st["phases"][-1]


def wing(form, wid="south_wing"):
    return next(w for w in form["rear_wings"]["value"] if w["id"] == wid)


def refused(change, why, says):
    st, _ = load()
    st = copy.deepcopy(st)
    phase = st["phases"][-1]
    change(phase["form"])
    try:
        KP.from_phase(phase, st)
    except KP.ParamError as e:
        check(says in str(e), f"{why}: refused ({str(e)[:110]}...)")
        return
    check(False, f"{why}: refused")


def area(pr, normal, test):
    """The area of a prim's triangles facing `normal` whose every vertex passes `test`."""
    total = 0.0
    for t in range(0, len(pr.idx), 3):
        tri = [pr.pos[i] for i in pr.idx[t:t + 3]]
        n = pr.nrm[pr.idx[t]]
        if sum(n[k] * normal[k] for k in range(3)) < 0.999 or not all(test(q) for q in tri):
            continue
        a, b, c = tri
        ab = [b[k] - a[k] for k in range(3)]
        ac = [c[k] - a[k] for k in range(3)]
        cr = (ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0])
        total += math.sqrt(sum(x * x for x in cr)) / 2
    return total


def main() -> int:
    st, phase = load()
    p = KP.from_phase(phase, st)
    w = next(x for x in p.rear_wings if x["id"] == "south_wing")
    u0, u1, v0, v1 = w["rect"]
    cc = w.get("cut_corner")
    check(cc == {"corner": "north", "front_m": 1.0, "side_m": 1.8},
          f"2021's south wing cuts its front's north corner 1.0 m by 1.8 m ({cc})")
    walls = KP.wing_walls(w)
    L = math.hypot(1.0, 1.8)
    check(abs(walls["front"][2] - (v1 - v0 - 1.0)) < 1e-9 and abs(walls["north"][2] - (u1 - u0 - 1.8)) < 1e-9,
          f"its front and north wall stop short of the cut ({walls['front'][2]:.2f}, {walls['north'][2]:.2f} m)")
    O, R, n = walls[KP.WING_CUT]
    end = (O[0] + R[0] * n, -(O[2] + R[2] * n))
    check(abs(n - L) < 1e-9 and abs(O[0] - u1) < 1e-9 and abs(-O[2] - (v1 - 1.0)) < 1e-9
          and abs(end[0] - (u1 - 1.8)) < 1e-9 and abs(end[1] - v1) < 1e-9,
          f"the cut face runs from the front's end to the north wall's start ({n:.3f} m)")
    N = K1._cross(R, K1.Y)
    check(N[0] > 0 and N[2] < 0, f"and faces out, toward the street and the north ({N[0]:.3f}, {N[2]:.3f})")
    lights = [o for o in w["openings"] if o.wall == f"k01.wall.wing.south_wing.{KP.WING_CUT}"]
    check(len(lights) == 2 and all(abs(o.s_m - 1.15) < 1e-9 for o in lights),
          f"the photograph's light stands on it on the two lower storeys ({len(lights)})")
    check(not [o for o in w["openings"] if o.wall == "k01.wall.wing.south_wing.north"],
          "and no longer in the north wall behind a square corner")

    a = K1.build(p, SID)
    brick = a.prims["brick"]
    cut_face = area(brick, N, lambda q: abs((q[0] - O[0]) * N[0] + (q[2] - O[2]) * N[2]) < 2e-3)
    want = L * w["top_m"] - sum(o.width_m * o.height_m for o in lights)
    check(abs(cut_face - want) < 0.05 * want,
          f"the cut face is walled from grade to the wall top, less its lights ({cut_face:.1f} of {want:.1f} m2)")
    in_corner = lambda q: u1 - 1.8 - 1e-3 <= q[0] <= u1 + 1e-3 and v1 - 1.0 - 1e-3 <= -q[2] <= v1 + 1e-3
    on_front = area(brick, (1.0, 0.0, 0.0), lambda q: abs(q[0] - u1) < 2e-3 and -q[2] > v1 - 1.0 + 1e-3
                    and q[1] < w["top_m"] - 1e-3)
    on_north = area(brick, (0.0, 0.0, -1.0), lambda q: abs(-q[2] - v1) < 2e-3 and q[0] > u1 - 1.8 + 1e-3
                    and q[1] < w["top_m"] - 1e-3)
    check(on_front == 0.0 and on_north == 0.0,
          f"nothing of the front or the north wall stands in the corner taken off ({on_front:.2f}, {on_north:.2f} m2)")
    soffit = area(a.prims["fascia"], (0.0, -1.0, 0.0),
                  lambda q: abs(q[1] - w["top_m"]) < 1e-6 and in_corner(q))
    check(abs(soffit - 0.9) < 1e-6, f"the roof is closed under over the cut on the wall top ({soffit:.3f} of 0.900 m2)")
    check(f"k01.wall.wing.south_wing.{KP.WING_CUT}" in a.components
          and "k01.wall.wing.south_wing.cut_soffit" in a.components, "both are registered as components")

    courses = w["dressings"]["belts_by_side"]
    check(len(courses["front"]) == 2 and courses["cut"] == courses["north"]
          and courses["front"][-1] == courses["cut"][0] and courses["cut"][-1][1] == 9.0,
          "the lower two bands run across the wing front; the upper band starts on the cut")
    _, proud_top, proud = courses["cut"][-1]
    corner = (end[0], -end[1])
    # The exposed corner needs a vertex at the intersection of both offset planes.
    # Separate straight boxes would leave a gap between their outer edges here.
    stone = a.prims["limestone_trim"]
    check(any(abs(y - proud_top) < 1e-6 and abs(z - corner[1] + proud) < 1e-6
              and abs((x - corner[0]) * N[0] + (z - corner[1]) * N[2] - proud) < 1e-6
              for x, y, z in stone.pos),
          "the upper course mitres into the wing wall at full projection on both faces")

    # every other wing keeps its square corners
    plain = next(x for x in p.rear_wings if x["id"] == "main_rear")
    check(KP.WING_CUT not in KP.wing_walls(plain) and KP.wing_cut_plan(plain) is None,
          "a wing that says nothing keeps its square corners")

    # refusals
    refused(lambda f: wing(f)["cut_corner"].__setitem__("corner", "south"), "the front's south corner",
            "takes the front's north corner")
    refused(lambda f: wing(f)["cut_corner"].pop("side_m"), "a cut naming one wall", "takes corner, front_m and side_m")
    refused(lambda f: wing(f)["cut_corner"].__setitem__("front_m", 0.3), "a cut under half a metre",
            "takes 0.5-3.0 m of each wall")
    refused(lambda f: wing(f)["cut_corner"].__setitem__("side_m", 3.5), "a cut over three metres",
            "takes 0.5-3.0 m of each wall")
    refused(lambda f: wing(f, "main_rear").__setitem__("cut_corner", {"corner": "north", "front_m": 1.0,
                                                                       "side_m": 1.0}),
            "a cut on a wing with no front of its own", "has no front at its north corner")
    refused(lambda f: (wing(f)["windows"].__setitem__("cut", [0.4]),
                       wing(f)["windows_by_storey"].__setitem__("cut", [[0.4], [0.4], []])),
            "a light on the cut face within 0.30 m of its arris", "closer than 0.30 m to a corner")
    refused(lambda f: wing(f).__setitem__("dressings", {"quoins": {}}), "a cut under corner quoins",
            "no deck cornice or quoins")
    refused(lambda f: wing(f)["dressings"]["belts"][-1].update(sides=["unknown"]),
            "a course on a face the wing does not have", "name the walls")
    refused(lambda f: wing(f)["dressings"]["belts"][-1].update(from_m=6.4, to_m=6.6),
            "a course through the light in the cut face", "runs through the light")

    if failures:
        print(f"test_k01_wing_cut_corner: {len(failures)} failed")
        return 1
    print("test_k01_wing_cut_corner: all passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
