#!/usr/bin/env python3
"""Every patch of background Prairie Avenue's walks see has one 1904 ruling (T-3840).

    python3 tools/check_background_rulings.py --check      refuse a seen target with no ruling
    python3 tools/check_background_rulings.py --self-test  prove each refusal fires

The visibility census (data/components/prairie_1904/background_census.json, T-2983) names
every lot and unlotted strip behind Prairie Avenue that a visitor on its walks can see. The
sheet censuses (edges_census_s*.json) rule on those lots frontage by frontage, and
background_rulings.json (T-3840) rules on the seen ground they left out: the 2133 Indiana
corner, Pullman's estate on 1800 Calumet, the unnumbered Indiana strips and the Illinois
Central's strip. Between them every SEEN target has exactly one ruling, so a seen lot can
no longer stand empty in the 1904 scene without anyone having said why.

It refuses:
  * a seen target that no sheet census and no ruling covers
  * a target ruled in both a sheet census and background_rulings.json, or twice in the file
  * a ruling for a target the census does not see (a stale row)
  * a ruling of `built` or `railway` whose structures are missing from data/structures/,
    and an `open_ground` ruling that names structures
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
COMP = ROOT / "data" / "components" / "prairie_1904"
CENSUS = COMP / "background_census.json"
RULINGS = COMP / "background_rulings.json"
STRUCTURES = ROOT / "data" / "structures"
KINDS = ("built", "open_ground", "railway")


def sheet_ruled(comp: Path = COMP) -> dict:
    """target id -> the sheet census files that rule on it (frontages and vacant ground)."""
    out: dict = {}
    for f in sorted(comp.glob("edges_census_s*.json")):
        doc = json.loads(f.read_text(encoding="utf-8"))
        for row in doc.get("frontages", []) + doc.get("vacant_ground", []):
            for pid in row.get("parcel_ids", []) if isinstance(row, dict) else []:
                out.setdefault(pid, []).append(f.name)
    return out


def problems(census: dict, rulings: dict, ruled: dict, have) -> list:
    bad = []
    seen = {t["id"] for t in census["targets"] if t.get("seen")}
    mine: dict = {}
    for r in rulings["rulings"]:
        mine.setdefault(r["target"], []).append(r)
    for tid in sorted(seen):
        n = len(ruled.get(tid, [])) and 1
        n += len(mine.get(tid, []))
        if n == 0:
            bad.append(f"{tid}: seen from Prairie Avenue's walks and ruled by no sheet census and no row of "
                       f"{RULINGS.name}")
        elif tid in mine and (len(mine[tid]) > 1 or ruled.get(tid)):
            bad.append(f"{tid}: ruled more than once ({', '.join(ruled.get(tid, []))}"
                       f"{' and ' if ruled.get(tid) else ''}{len(mine[tid])} row(s) of {RULINGS.name})")
    for tid, rows in sorted(mine.items()):
        if tid not in seen:
            bad.append(f"{tid}: {RULINGS.name} rules on a target the census does not see")
        for r in rows:
            if r["ruling"] not in KINDS:
                bad.append(f"{tid}: ruling {r['ruling']!r} is not one of {KINDS}")
            if not r.get("why") or not r.get("sources"):
                bad.append(f"{tid}: a ruling states its reason and its sources")
            if r["ruling"] == "open_ground" and r["structures"]:
                bad.append(f"{tid}: open ground names structures {r['structures']}")
            if r["ruling"] in ("built", "railway"):
                if not r["structures"]:
                    bad.append(f"{tid}: ruled {r['ruling']} with no structure standing on it")
                for sid in r["structures"]:
                    if not have(sid):
                        bad.append(f"{tid}: {sid} is not in data/structures/")
    return bad


def self_test() -> int:
    census = {"targets": [{"id": "a", "seen": True}, {"id": "b", "seen": True},
                          {"id": "c", "seen": False}, {"id": "d", "seen": True}]}
    ruled = {"a": ["edges_census_sX.json"]}
    good = {"rulings": [{"target": "b", "ruling": "built", "structures": ["x"], "sources": ["s"], "why": "w"},
                        {"target": "d", "ruling": "open_ground", "structures": [], "sources": ["s"], "why": "w"}]}
    have = {"x"}.__contains__
    fails = []

    def expect(name, rulings, want, ruled_=ruled):
        got = problems(census, rulings, ruled_, have)
        if bool(got) != want:
            fails.append(f"{name}: {'expected a refusal' if want else 'refused a good set'} {got}")
    expect("good set", good, False)
    expect("a seen target with no ruling", {"rulings": good["rulings"][:1]}, True)
    expect("a target ruled twice", {"rulings": good["rulings"] + [dict(good["rulings"][0])]}, True)
    expect("a target ruled by a sheet census and the file",
           {"rulings": good["rulings"] + [{**good["rulings"][1], "target": "a"}]}, True)
    expect("a ruling on unseen ground", {"rulings": good["rulings"] + [{**good["rulings"][1], "target": "c"}]}, True)
    expect("a built ruling on a missing structure",
           {"rulings": [{**good["rulings"][0], "structures": ["y"]}, good["rulings"][1]]}, True)
    expect("open ground naming a structure",
           {"rulings": [good["rulings"][0], {**good["rulings"][1], "structures": ["x"]}]}, True)
    expect("a ruling with no reason", {"rulings": [{**good["rulings"][0], "why": ""}, good["rulings"][1]]}, True)
    for f in fails:
        print(f"  self-test | FAIL {f}")
    print(f"check_background_rulings --self-test: {'ok' if not fails else 'FAIL'} — 8 case(s)")
    return 1 if fails else 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    census = json.loads(CENSUS.read_text(encoding="utf-8"))
    rulings = json.loads(RULINGS.read_text(encoding="utf-8"))
    bad = problems(census, rulings, sheet_ruled(), lambda sid: (STRUCTURES / f"{sid}.json").exists())
    for b in bad:
        print(f"  ✗ {b}", file=sys.stderr)
    seen = sum(1 for t in census["targets"] if t.get("seen"))
    print(f"check_background_rulings: {'ok' if not bad else 'FAIL'} — {seen} seen target(s), "
          f"{len(rulings['rulings'])} ruled in {RULINGS.name}, the rest by the sheet censuses")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
