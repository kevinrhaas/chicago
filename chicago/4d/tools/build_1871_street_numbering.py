#!/usr/bin/env python3
"""T-4167 (Kevin 2026-12-12, the leftovers list: "1871 street numbers only on 71 block faces round
the jaunt stops"): every numbered street of the drawn 1871 city, with the numbering the occupancy
and residents builds already place the directory's people and firms by, for the THEN line
(renderers/web/js/where.js) to read an old (pre-1909) house number anywhere along it.

The numbering is tools/build_1871_occupancy.py's (`fit_numbering`): each street's origin and
direction from Edwards' 1871 rule ('Numbering of the Houses', p. 55), its anchors where the
directory prints a number at a corner or in its Street Guide, otherwise the pooled rate of its
division and axis. This tool only writes that model out with each street's straight chain frame
(centre `c`, unit `u`, extent `t0`-`t1`), so the client can carry a point to a number:

    t = (p - c) . u;   x = dir * (t - origin_t);   number = piecewise-linear over `anchors` (x, number),
    extended at `rate`, or rate * x with no anchors.

Grades (written into the file): a number on an `anchors` or `anchor_origin` street is INFERRED
(the directory's own anchors); on a `rate` street it is RECONSTRUCTED and the THEN line says
"about". The directory_fronts faces (T-3803) still win where they reach.

    python3 tools/build_1871_street_numbering.py           # write data/context/1871/street_numbering.json
    python3 tools/build_1871_street_numbering.py --check   # the file is what the inputs give
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import build_1871_occupancy as O  # noqa: E402

OUT = ROOT / "data" / "context" / "1871" / "street_numbering.json"
GRADE = {"anchors": "inferred", "anchor_origin": "inferred", "rate": "reconstructed"}


def models_and_groups():
    ex, ctx, _walls, fronts = O.load_inputs()
    O.VOCAB.clear()
    O.VOCAB.update(O.geometry_key(s["name"])[1] for s in ctx["streets"] if s.get("name"))
    used = Counter()
    for st in ex["listings"]["st"]:
        p, b, _ = st.split("|")
        used[(p, b)] += 1
    groups = O.street_groups(ctx, used)
    index = defaultdict(list)
    for k in groups:
        index[k.split("|")[1]].append(k)
    models, pooled = O.fit_numbering(groups, ex, fronts, index, {})
    return models, groups, pooled


def build():
    models, groups, pooled = models_and_groups()
    streets = []
    for key in sorted(models):
        m = models[key]
        if not m.get("tier"):
            continue
        g = groups[key]
        streets.append({
            "key": key, "names": m["names"], "grade": GRADE[m["tier"]], "tier": m["tier"],
            "c": [round(g["c"][0], 2), round(g["c"][1], 2)], "u": [round(g["u"][0], 6), round(g["u"][1], 6)],
            "t": [round(g["t0"], 1), round(g["t1"], 1)], "ew": g["ew"],
            "origin_t": m["origin_t"], "dir": m["dir"], "rate": m["rate"],
            "anchors": [[a[0], a[1]] for a in m.get("anchors", [])],
            **({"odd": m["odd"]} if m.get("odd") else {}),
        })
    tiers = Counter(s["tier"] for s in streets)
    return {
        "_doc": ("T-4167. The old (pre-1909) house numbering of every numbered street of the 1871 city, for the THEN "
                 "line's address (renderers/web/js/where.js). Written by tools/build_1871_street_numbering.py from "
                 "tools/build_1871_occupancy.py's model (Edwards' 1871 rule, p. 55, and the anchors the directory prints); "
                 "the same numbering places the directory's firms and residents. A point's number: t = (p - c).u, "
                 "x = dir * (t - origin_t), then piecewise-linear over `anchors` [x, number] (extended at `rate`) or "
                 "rate * x. `odd` is the side the odd numbers take where the directory shows it. Grades: inferred on "
                 "anchored streets, reconstructed on streets numbered by their division's pooled rate (the THEN line "
                 "says 'about'). The directory_fronts.json faces (T-3803) win where they reach."),
        "schema": "chicago-1871-street-numbering-v1",
        "ticket": "T-4167",
        "scene": "1871",
        "source_id": "edwards_chicago_directory_1871",
        "liberty": "L-1871-occupancy-4007",
        "pooled_rates": pooled,
        "tiers": dict(sorted(tiers.items())),
        "streets": streets,
    }


def dumps(doc):
    text = json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
    return text.replace(',{"key"', ',\n{"key"') + "\n"


def same(a, b):
    """The committed file and a fresh build agree: equal, except that a number may differ by one in the
    last place it is written to. Python 3.12 sums floats with compensation and 3.11 does not, so a
    street's centre rounded to the centimetre can land a hundredth apart on the gate's 3.11 and a 3.13
    desk; that is the same numbering."""
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(same(a[k], b[k]) for k in a)
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(same(x, y) for x, y in zip(a, b))
    if isinstance(a, float) or isinstance(b, float):
        if isinstance(a, bool) or isinstance(b, bool) or not isinstance(a, (int, float)) or not isinstance(b, (int, float)):
            return False
        r = repr(float(a))
        places = len(r.split(".")[1]) if "." in r and "e" not in r else 6
        return abs(a - b) <= 1.01 * 10 ** -places
    return a == b


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    text = dumps(build())
    if a.check:
        if not OUT.exists() or not same(json.loads(OUT.read_text()), json.loads(text)):
            print(f"FAIL {OUT.relative_to(ROOT)} is stale: run python3 tools/build_1871_street_numbering.py")
            return 1
        doc = json.loads(text)
        print(f"1871 street numbering: {len(doc['streets'])} streets {json.dumps(doc['tiers'])} OK")
        return 0
    OUT.write_text(text)
    doc = json.loads(text)
    print(f"wrote {OUT.relative_to(ROOT)}: {len(doc['streets'])} streets {json.dumps(doc['tiers'])}, {len(text)} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
