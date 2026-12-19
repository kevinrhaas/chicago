#!/usr/bin/env python3
"""The names the 1868-9 Sanborn sheets print on 1871 buildings, set against Edwards 1871 (T-4183).

generators/sanborn_draw_1871.py gives a building drawn to a traced outline the name the sheet
letters on it (`sanborn_name`: a firm's, a hotel's, a block's; never a bare use). This tool
looks each name up in Edwards' 1871 classified directory as the town places it
(data/context/1871/occupancy.json) and records what it finds:

  agrees here       a listing on this building carries the name's proper words
  agrees nearby     a listing within NEAR_M does (the town places listings by street numbers,
                    so a firm can land a lot or two along)
  listed elsewhere  Edwards lists the name only farther off: the sheet is two to three years
                    older than the scene, so the firm may have moved; the addresses are kept so
                    a reader can judge, and neither source overwrites the other
  not listed        no classified listing carries the name

and writes data/traces/sanborn_1868_9/names_1871.json.

  python3 tools/check_1871_sanborn_names.py --write
  python3 tools/check_1871_sanborn_names.py --check     exit 1 when the file is stale
"""
import argparse
import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTEXT = ROOT / "data/context/1871.json"
OCCUPANCY = ROOT / "data/context/1871/occupancy.json"
OUT = ROOT / "data/traces/sanborn_1868_9/names_1871.json"

NEAR_M = 120.0
# words of a printed name that say what the building is, not whose
SKIP = {"co", "son", "sons", "bro", "bros", "house", "block", "hall", "mill", "mills", "works", "elevator",
        "the", "and", "planing", "carriage", "factory", "distillery", "pork", "boiler", "shop", "millstone",
        "rope", "moulding", "manuf", "company"}


def words(name):
    """The proper words of a name, lower case, possessives and initials dropped."""
    out = []
    for w in re.findall(r"[A-Z][a-z]+", name or ""):
        w = w.lower()
        if len(w) > 2 and w not in SKIP:
            out.append(w)
    return set(out)


def build():
    town = json.loads(CONTEXT.read_text())
    occ = json.loads(OCCUPANCY.read_text())
    at = {b["id"]: (b["e"], b["n"]) for b in town["buildings"]}
    cols = occ["filler_columns"]
    lcols = occ["listing_columns"]
    li = {k: lcols.index(k) for k in ("name", "street", "n1", "n2", "heading", "page", "line") if k in lcols}
    on = {}       # listing index -> building id
    for f in occ["fillers"]:
        row = dict(zip(cols, f))
        for i in (row.get("listings") or []) + (row.get("upstairs") or []):
            on.setdefault(i, row["id"])
    street = occ.get("street_names", {})

    def address(l):
        st = street.get(l[li["street"]], l[li["street"]]) if "street" in li else ""
        n1, n2 = l[li["n1"]], l[li["n2"]]
        return f"{n1 if n1 == n2 else f'{n1} and {n2}'} {st}".strip()

    def said(i):
        l = occ["listings"][i]
        return {"name": l[li["name"]], "address": address(l), "page": l[li["page"]], "line": l[li["line"]],
                "building": on.get(i)}

    lw = [words(l[li["name"]]) for l in occ["listings"]]
    rows, tally = [], {}
    for b in town["buildings"]:
        name = b.get("sanborn_name")
        if not name:
            continue
        want = words(name)
        firm = bool(re.search(r"&\s*(?:Co|Son|Bro)", name))   # "Brown & Co" is a firm, not any Brown
        hits = [i for i, w in enumerate(lw) if want and want <= w]
        # farther off, a firm's name must be a firm's in the listing too
        far = [i for i in hits if not firm or re.search(r"&|\bCo\b|Bros?\b|Sons?\b", occ["listings"][i][li["name"]])]
        here = [i for i in hits if on.get(i) == b["id"]]
        near = sorted((math.dist(at[on[i]], (b["e"], b["n"])), i) for i in hits
                      if on.get(i) in at and on.get(i) != b["id"])
        if here:
            verdict, show = "agrees here", here[:3]
        elif near and near[0][0] <= NEAR_M:
            verdict, show = "agrees nearby", [i for d, i in near if d <= NEAR_M][:3]
        elif far:
            verdict, show = "listed elsewhere", far[:3]
        else:
            verdict, show = "not listed", []
        tally[verdict] = tally.get(verdict, 0) + 1
        rows.append({"building": b["id"], "sanborn": b.get("sanborn"), "printed": name, "verdict": verdict,
                     "edwards": [dict(said(i), **({"distance_m": round(d)} if (d := next((d for d, j in near if j == i), None)) is not None else {}))
                                 for i in show]})
    rows.sort(key=lambda r: r["building"])
    return {"kind": "sanborn_1868_9_names_1871", "ticket": "T-4183",
            "note": "Each name a 1868-9 Sanborn sheet prints on an 1871 building, looked up in Edwards' 1871 classified "
                    "directory as data/context/1871/occupancy.json places it. A name listed elsewhere is left as the sheet "
                    "prints it: the sheet is two to three years older than the scene.",
            "near_m": NEAR_M, "census": dict(sorted(tally.items())), "names": rows}


def dumps(doc):
    return json.dumps(doc, indent=1, ensure_ascii=False) + "\n"


def main():
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--write", action="store_true")
    g.add_argument("--check", action="store_true")
    a = ap.parse_args()
    text = dumps(build())
    if a.write:
        OUT.write_text(text)
        print(f"wrote {OUT.relative_to(ROOT)}: {json.loads(text)['census']}")
        return 0
    if not OUT.exists() or OUT.read_text() != text:
        print(f"{OUT.relative_to(ROOT)} is stale: run tools/check_1871_sanborn_names.py --write")
        return 1
    print(f"Sanborn names against Edwards 1871: {json.loads(text)['census']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
