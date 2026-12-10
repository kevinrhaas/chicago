#!/usr/bin/env python3
"""T-3783: a K08 oriel's deep round apron, 217 East Twentieth's copper bowl on its 2009 photographs.

  * `bays[].apron` with `form` "round" turns the bay's face under on a quarter round of
    `radius_m`, 0.1-0.8 m (0.5 m until T-3783: the photographs' bowl is about 0.7 m from the
    lower tier's sill to its foot), from a foot under the floor by no more than its radius.
  * The underside is the plan drawn in by that radius. On a ring set across the house's corner
    a deep round's inset circle no longer takes the corner in, so it meets the wall's own face
    and not the side wall's plane: both its ends stand on the face (before the fix one end was
    left on the side plane, in the air in front of the wall, and the underside missed a sliver).
  * A round too deep for its plan (a ring whose inset circle no longer reaches past the wall's
    face) is refused, and so is a radius over 0.8 m or a foot further under the floor than it.

Held on the committed record; each refusal on a copy of it.

    python3 tools/test_k08_round_apron_deep.py
"""

from __future__ import annotations

import copy
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "generators"))

from archetypes import k01_frontage_params as KP  # noqa: E402
from archetypes import k08_bays as K8  # noqa: E402

SID = "house_217_e20th"
failures = []


def check(ok, what):
    print(("  ok    " if ok else "  FAIL  ") + what)
    if not ok:
        failures.append(what)


record = json.loads((ROOT / "data" / "structures" / f"{SID}.json").read_text())
p = KP.from_phase(record["phases"][0], record)
oriel = next(b for b in p.bays if b["id"] == "corner_oriel")
ap = oriel["variant"]["apron"]
check(ap == {"foot_m": 3.75, "form": "round", "radius_m": 0.6}, f"the oriel's round apron resolves 0.6 m deep ({ap})")

for tier in ("full", "light"):
    b = K8.Bay(oriel["variant"], K8.load(), tier).build(board=False)
    m = b.meta.get("apron") or {}
    check(m.get("foot_m") == 3.75 and m.get("foot_height_m") == 0.6 and m.get("form") == "round",
          f"{tier}: the bowl turns under from the floor at 4.35 m to its foot at 3.75 m ({m})")
    pr = b.prims["apron"]
    under = [pr.pos[i] for i in range(len(pr.pos)) if abs(pr.pos[i][1] - 3.75) < 1e-6 and pr.nrm[i][1] < -0.99]
    on_face = sorted({round(q[0], 3) for q in under if abs(q[2]) < 1e-6})
    check(len(under) > 2 and min(q[2] for q in under) > -1e-6,
          f"{tier}: the underside stands in front of the wall's face, nowhere behind it")
    # the inset circle (1.02 - 0.6 m about a centre 0.4 m out, 0.87 m in from the flank) meets the
    # face at 0.87 -/+ 0.128 m; before T-3783 its start was left on the flank's plane, in the air
    check(on_face == [0.742, 0.998], f"{tier}: both ends of the underside stand on the wall's face, "
                                     f"where its inset circle meets it ({on_face})")


def refused(mutate, what):
    r = copy.deepcopy(record)
    mutate(next(b for b in r["phases"][0]["form"]["bays"]["value"] if b["id"] == "corner_oriel")["apron"])
    try:
        q = KP.from_phase(r["phases"][0], r)
        v = next(b for b in q.bays if b["id"] == "corner_oriel")["variant"]
        K8.Bay(v, K8.load(), "full").build(board=False)
    except (KP.ParamError, ValueError) as e:
        check(True, f"refused: {what} ({str(e)[:90]}...)")
        return
    check(False, f"refused: {what} (it built)")


refused(lambda a: a.update(radius_m=0.85, foot_m=3.5), "a round apron over 0.8 m")
refused(lambda a: a.update(radius_m=0.65, foot_m=3.7), "a round too deep for this ring (its underside no longer meets the wall)")
refused(lambda a: a.update(foot_m=3.6), "a foot further under the floor than the radius")

if failures:
    print(f"FAIL  {len(failures)} check(s)")
    sys.exit(1)
print("PASS  K08 deep round apron")
