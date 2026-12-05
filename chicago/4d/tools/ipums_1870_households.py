#!/usr/bin/env python3
"""T-4014: the shapes of Chicago's households in June 1870, as counts, from the IPUMS full count.

    python3 -I tools/ipums_1870_households.py --fetch      # in GitHub Actions only (IPUMS_API_KEY):
        # ask IPUMS USA for the 1870 full count's Chicago people, count them into household shapes,
        # write data/context/1871/households_1870.json, and delete the records
    python3 -I tools/ipums_1870_households.py --check      # the committed counts keep their own rules
    python3 -I tools/ipums_1870_households.py --self-test  # the check refuses a record and a small cell

WHY COUNTS ONLY. The owner, 2026-12-04, picked "Free IPUMS account only" for the 1870 census
households. The public full count is anonymous (no names, no street addresses), and IPUMS's terms
forbid redistributing its microdata. So the records never leave the Actions run that fetches them:
it keeps tables of counts, every cell of fewer than MIN_CELL households folded into "other", and the
committed file holds no person, no household and no serial number.

WHAT IT COUNTS. Every household (GQ 1-2) in the 1870 full count whose CITY is Chicago (code 1190):
its size; its shape (the head's sex, a spouse, children under 15, children 15 and over, other
relatives, boarders and lodgers, servants and employees, others); the head's age band and birthplace
group; and the head's occupation group by birthplace group. Group quarters are counted apart.
"""
from __future__ import annotations

import argparse
import collections
import copy
import csv
import gzip
import json
import os
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "data" / "context" / "1871" / "households_1870.json"
SOURCE = "ipums_usa_full_count_1870"
TICKET = "T-4014"
MIN_CELL = 10
CHICAGO = "1190"
VARIABLES = ["SERIAL", "PERNUM", "GQ", "RELATE", "AGE", "SEX", "BPL", "OCC1950", "CITY"]

# RELATE general codes (IPUMS USA): 1 head, 2 spouse, 3 child, 4 child-in-law, 5 parent, 6 parent-in-law,
# 7 sibling, 8 sibling-in-law, 9 grandchild, 10 other relatives, 11 partner/friend/visitor, 12 other non-relatives
# (boarders, lodgers, employees), 13 institutional inmates. Detailed: 1201 boarder, 1202 lodger... 1210 employee,
# 1211 servant (by IPUMS's detailed list); the general code is read here, and servants by their occupation.
BPL_GROUP = {  # IPUMS BPL general codes
    "us": range(1, 100), "canada": [150], "england_scotland_wales": [410, 411, 412, 413], "ireland": [414],
    "scandinavia": [400, 401, 404, 405], "germany": [453], "bohemia_austria": [450, 452, 459], "france": [421],
    "netherlands_belgium": [420, 425], "switzerland": [426], "poland": [455], "italy": [434],
}


def bpl_group(code):
    try:
        c = int(code)
    except ValueError:
        return "unknown"
    if c == 414:            # Ireland is 414 in IPUMS's general BPL; Scotland 411, Wales 412, England 410
        return "ireland"
    for k, v in BPL_GROUP.items():
        if c in v:
            return k
    return "other"


def occ_group(code):
    """OCC1950 -> the 1950 classification's major group."""
    try:
        c = int(code)
    except ValueError:
        return "none"
    for top, name in ((99, "professional"), (123, "farmers"), (290, "managers_proprietors"), (390, "clerical"),
                      (490, "sales"), (595, "craftsmen"), (690, "operatives"), (720, "private_household"),
                      (790, "service"), (840, "farm_laborers"), (970, "laborers")):
        if c <= top:
            return name
    return "none"


def age_band(a):
    a = int(a) if str(a).isdigit() else -1
    if a < 0:
        return "unknown"
    for top, name in ((24, "under_25"), (34, "25_34"), (44, "35_44"), (54, "45_54"), (64, "55_64")):
        if a <= top:
            return name
    return "65_plus"


def shape(members):
    head = next((m for m in members if m["RELATE"] == "1"), members[0])
    kids_young = sum(1 for m in members if m["RELATE"] == "3" and int(m["AGE"] or 0) < 15)
    kids_old = sum(1 for m in members if m["RELATE"] == "3" and int(m["AGE"] or 0) >= 15)
    spouse = any(m["RELATE"] == "2" for m in members)
    rel = sum(1 for m in members if m["RELATE"] in ("4", "5", "6", "7", "8", "9", "10"))
    # A servant is a non-relative in private household work (OCC1950 700-720: housekeepers, laundresses,
    # private household workers): the 1870 schedules print no relationship, so IPUMS's RELATE is
    # constructed, and its detailed codes do not single servants out there.
    servants = sum(1 for m in members if m["RELATE"] == "12" and (m["OCC1950"] or "0").isdigit()
                   and 700 <= int(m["OCC1950"]) <= 720)
    boarders = sum(1 for m in members if m["RELATE"] == "12") - servants
    other = sum(1 for m in members if m["RELATE"] in ("11", "13"))
    return {"head_sex": "male" if head["SEX"] == "1" else "female", "spouse": spouse,
            "children_under_15": min(kids_young, 6), "children_15_up": min(kids_old, 4), "other_relatives": min(rel, 3),
            "boarders": min(boarders, 6), "servants": min(servants, 3), "others": min(other, 2)}, head


def suppress(counter):
    """A table of counts, every cell under MIN_CELL folded into 'other'."""
    out, other = {}, 0
    for k, v in sorted(counter.items(), key=lambda kv: (-kv[1], str(kv[0]))):
        if v >= MIN_CELL:
            out[k if isinstance(k, str) else json.dumps(k, sort_keys=True, separators=(",", ":"))] = v
        else:
            other += v
    if other:
        out["other"] = other
    return out


def count(rows):
    hh = collections.defaultdict(list)
    for r in rows:
        if r.get("CITY") != CHICAGO:
            continue
        hh[r["SERIAL"]].append(r)
    sizes, shapes, heads, occs, gq = (collections.Counter() for _ in range(5))
    persons = 0
    for serial, members in hh.items():
        g = members[0]["GQ"]
        if g not in ("1", "2"):
            gq[g] += len(members)
            continue
        persons += len(members)
        sizes[min(len(members), 15)] += 1
        s, head = shape(members)
        shapes[tuple(sorted(s.items()))] += 1
        b = bpl_group(head["BPL"])
        heads[(age_band(head["AGE"]), b)] += 1
        occs[(occ_group(head["OCC1950"]), b)] += 1
    n = sum(sizes.values())
    return {
        "_doc": DOC,
        "kind": "households_1870",
        "ticket": TICKET,
        "source_id": SOURCE,
        "generated_by": "tools/ipums_1870_households.py --fetch (GitHub Actions, .github/workflows/chicago-4d-ipums-1870.yml)",
        "min_cell": MIN_CELL,
        "households": n,
        "persons_in_households": persons,
        "persons_in_group_quarters": sum(gq.values()),
        "size": {str(k): v for k, v in sorted(sizes.items()) if v >= MIN_CELL} | (
            {"other": sum(v for v in sizes.values() if v < MIN_CELL)} if any(v < MIN_CELL for v in sizes.values()) else {}),
        "shape_keys": ["children_15_up", "children_under_15", "head_sex", "boarders", "others", "other_relatives",
                       "servants", "spouse"],
        "shapes": suppress(collections.Counter({json.dumps(dict(k), sort_keys=True, separators=(",", ":")): v
                                                for k, v in shapes.items()})),
        "head_age_by_birthplace": suppress(collections.Counter({f"{a}|{b}": v for (a, b), v in heads.items()})),
        "head_occupation_by_birthplace": suppress(collections.Counter({f"{o}|{b}": v for (o, b), v in occs.items()})),
    }


DOC = ("T-4014. Chicago's households in June 1870 as counts only, from the IPUMS USA full count of the 1870 census "
       "(anonymous; IPUMS's terms forbid redistributing its records, so none is kept): sizes, shapes, heads' ages, "
       "birthplaces and occupation groups, each cell of fewer than `min_cell` households folded into 'other'. "
       "The 1871 houses' generated households are drawn from these shapes (reconstructed).")


def fetch():
    from ipumspy import IpumsApiClient, MicrodataExtract   # pip install ipumspy (Actions only)
    key = os.environ.get("IPUMS_API_KEY")
    if not key:
        sys.exit("IPUMS_API_KEY is not set (it is an Actions secret; run this in .github/workflows/chicago-4d-ipums-1870.yml)")
    ipums = IpumsApiClient(key)
    samples = ipums.get_all_sample_info("usa")
    full = sorted(k for k, v in samples.items() if "1870" in v and ("100%" in v or "full count" in v.lower()))
    print("1870 full count samples:", {k: samples[k] for k in full})
    if not full:
        sys.exit("no 1870 full count sample offered to this account: " + json.dumps({k: v for k, v in samples.items() if "1870" in v}))
    extract = MicrodataExtract(collection="usa", samples=[full[0]], variables=VARIABLES + ["RELATED"],
                               description="T-4014 Chicago 1870 households (counts only)", data_format="csv")
    extract.select_cases("CITY", [CHICAGO])
    ipums.submit_extract(extract)
    print("submitted extract", extract.extract_id)
    ipums.wait_for_extract(extract, timeout=5 * 3600)
    work = Path(os.environ.get("RUNNER_TEMP", "/tmp")) / "ipums1870"
    work.mkdir(parents=True, exist_ok=True)
    ipums.download_extract(extract, download_dir=work)
    data = next(p for p in work.iterdir() if p.name.endswith(".csv.gz") or p.name.endswith(".csv"))
    opener = gzip.open if data.name.endswith(".gz") else open
    with opener(data, "rt", newline="") as f:
        doc = count(csv.DictReader(f))
    doc["sample"] = full[0]
    for p in work.iterdir():      # the records go no further than this run
        p.unlink()
    OUT.write_text(json.dumps(doc, indent=1, sort_keys=False) + "\n")
    errs = verify(doc)
    print(f"wrote {OUT.relative_to(ROOT)}: {doc['households']} households, {doc['persons_in_households']} people; "
          f"{'PASS' if not errs else 'FAIL ' + '; '.join(errs)}")
    return 1 if errs else 0


def verify(doc):
    errs = []
    if doc.get("source_id") != SOURCE:
        errs.append(f"source {doc.get('source_id')!r}")
    banned = {"SERIAL", "PERNUM", "serial", "records", "persons", "rows", "people"}
    if banned & set(doc):
        errs.append("holds records: " + ", ".join(sorted(banned & set(doc))))
    for t in ("size", "shapes", "head_age_by_birthplace", "head_occupation_by_birthplace"):
        cells = doc.get(t)
        if not isinstance(cells, dict) or not cells:
            errs.append(f"{t}: missing")
            continue
        small = [k for k, v in cells.items() if k != "other" and v < doc.get("min_cell", MIN_CELL)]
        if small:
            errs.append(f"{t}: {len(small)} cell(s) under {MIN_CELL} households")
        if t != "size" and sum(cells.values()) != doc.get("households"):
            errs.append(f"{t}: adds to {sum(cells.values())}, not the {doc.get('households')} households")
    if sum(doc.get("size", {}).values()) != doc.get("households"):
        errs.append("size does not add to the households")
    return errs


def check():
    if not OUT.exists():
        print("HOUSEHOLDS 1870 — not fetched yet (run the IPUMS workflow); nothing to check")
        return 0
    errs = verify(json.loads(OUT.read_text()))
    print("HOUSEHOLDS 1870", "PASS — counts only, every cell of at least", MIN_CELL if not errs else "FAIL — " + "; ".join(errs))
    return 1 if errs else 0


def self_test():
    fails = 0
    rows = []
    for h in range(40):
        rows.append({"SERIAL": str(h), "PERNUM": "1", "GQ": "1", "RELATE": "1", "AGE": "40", "SEX": "1", "BPL": "453", "OCC1950": "500", "CITY": CHICAGO})
        rows.append({"SERIAL": str(h), "PERNUM": "2", "GQ": "1", "RELATE": "2", "AGE": "35", "SEX": "2", "BPL": "453", "OCC1950": "999", "CITY": CHICAGO})
    rows.append({"SERIAL": "x", "PERNUM": "1", "GQ": "1", "RELATE": "1", "AGE": "30", "SEX": "2", "BPL": "414", "OCC1950": "720", "CITY": CHICAGO})
    good = count(rows)

    def expect(label, doc, want):
        nonlocal fails
        e = verify(doc)
        ok = bool(e) == want
        print(f"   self-test | {'ok  ' if ok else 'FAIL'} {label}: {'refused — ' + e[0] if e else 'passes'}")
        fails += 0 if ok else 1
    expect("counts of a made-up city", good, False)
    d = copy.deepcopy(good); d["people"] = rows
    expect("a file that keeps the records", d, True)
    d = copy.deepcopy(good); d["shapes"]["{\"lone\":1}"] = 1; d["households"] += 1; d["size"]["1"] = d["size"].get("1", 0) + 1
    expect("a cell of one household", d, True)
    d = copy.deepcopy(good); d["source_id"] = "census_1870_named"
    expect("an invented source", d, True)
    print("HOUSEHOLDS 1870 SELF-TEST", "PASS" if not fails else "FAIL")
    return 1 if fails else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fetch", action="store_true")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.fetch:
        return fetch()
    if a.self_test:
        return self_test()
    return check()


if __name__ == "__main__":
    sys.exit(main())
