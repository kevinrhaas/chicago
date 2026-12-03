#!/usr/bin/env python3
"""T-3791: dormers on a hipped crown's own faces (`mansard.crown.dormers` on a `form: hip` crown).

The 1883 Inland Architect plate of 2008 Calumet (Jaffrey & Scott's house for P. C. Hanford)
draws its pointed corner roof with two gabled dormers of its own: one on the street end over
the window bay, one on the south side beside the stack. K01's hipped crown (T-2465) refused
any dormer, so the street face showed one dormer where the plate has two. This holds the kit
and the record to the new rule:

  * a hipped crown's `dormers` are the lower-face dormer's construction (gable or round head)
    on the crown's street end or a side, `along_m` along that face (v on the street end, u on
    a side), rising from the crown's fascia, their bodies run back until the head is buried;
  * refused: a face the crown has none of, a dormer whose outline crosses a hip (0.3 m clear of
    its cheeks), a head within 0.3 m of the point, a hipped or hooded head, two that meet, a
    crown slated from a ledge;
  * 2008's record: both dormers resolve where the plate's camera put them, and the house builds.

    python3 tools/test_k01_hip_crown_dormers.py
"""

from __future__ import annotations

import copy
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "generators"))

from archetypes import k01_frontage as K1  # noqa: E402
from archetypes import k01_frontage_params as KP  # noqa: E402

SID = "hanford_house_2008_calumet"
failures = []


def check(ok, what):
    print(("ok   " if ok else "FAIL ") + what)
    if not ok:
        failures.append(what)


st = json.loads((ROOT / "data" / "structures" / f"{SID}.json").read_text())
phase = st["phases"][0]


def with_crown(**kw):
    ph = copy.deepcopy(phase)
    cr = ph["form"]["mansard"]["value"]["crown"]
    for k, v in kw.items():
        cr[k] = v
    return lambda: KP.from_phase(ph, st)


def refused(fn, what):
    try:
        fn()
    except (KP.ParamError, ValueError):
        check(True, f"refused: {what}")
        return
    check(False, f"refused: {what}")


p = KP.from_phase(phase, st)
cr = p.mansard["crown"]
ds = cr.get("dormers") or []
check(cr.get("form") == "hip" and cr.get("point") is True, "2008's crown is a hip closed to a point")
pavilion = next(b for b in p.bays if b["id"] == "pavilion")
check(pavilion["span_m"] == (0.0, 4.05) and (cr["z0"], cr["z1"]) == (-6.9, 0.0),
      "the crown covers the recessed bay beside the 4.05 m pavilion")
check([(d["face"], d["along_m"], d["head"]) for d in ds] == [("street", 3.65, "gable"), ("south", 23.4, "gable")],
      "with the plate's two gabled dormers, on its street end and its south side")
check(all(d["back_m"] > d["face_setback_m"] and d["foot_m"] < 0.2 for d in ds),
      "each rising from the crown's cornice and run back into it")
check(not any(d["face"] == "street" and abs(d["along_m"] - 3.65) < 1.0 for d in p.mansard["dormers"]),
      "and neither left on the house's mansard")
check(K1.build(p, SID) is not None, "2008 builds")

dorms = phase["form"]["mansard"]["value"]["crown"]["dormers"]
refused(with_crown(front_span_m=[0.0, 4.0]), "a roof span that stops on the pavilion")
refused(with_crown(front_span_m=[0.0, 10.6]), "a roof span past the street front")
refused(with_crown(dormers=[dict(dorms[0], face="rear")]), "a dormer on a face the crown has none of")
refused(with_crown(dormers=[dict(dorms[0], along_m=5.3)]), "a street dormer across the crown's north hip")
refused(with_crown(dormers=[dict(dorms[1], along_m=24.0)]), "a south dormer across the crown's street hip")
refused(with_crown(dormers=[dict(dorms[0], sash=dict(dorms[0]["sash"], height_m=2.4, sill_m=0.6),
                                 face_setback_m=1.2)]), "a head within 0.3 m of the point")
refused(with_crown(dormers=[dict(dorms[0], head="hood")]), "a hooded head")
refused(with_crown(dormers=[dorms[1], dict(dorms[1], along_m=22.6)]), "two dormers that meet")
refused(with_crown(side_inset_m=0.4), "dormers on a crown slated from a ledge")

if failures:
    print(f"\n{len(failures)} failure(s)")
    sys.exit(1)
print("\nall ok")
