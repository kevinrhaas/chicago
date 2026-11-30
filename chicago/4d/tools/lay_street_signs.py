#!/usr/bin/env python3
"""Letter the street names on the corner gas lamps of 1871 and 1904 (T-3906).

    python3 tools/lay_street_signs.py              # write data/street_furniture/<scene>.signs.json
    python3 tools/lay_street_signs.py --check      # the committed files are what this writes
    python3 tools/lay_street_signs.py --self-test  # each fault the check refuses, planted

The owner, 2026-11-30 (thread "Add period street signs to 1871 and 1904"): "What about street signs
in 1871 and 1904? I have t necessarily seen any but if they existed we should include them".

WHAT CHICAGO HAD. The city put its street names on the corner lamps:
- the ordinance of 15 October 1865 (Laws and Ordinances, 1873, ch. 54 sec. 9): signs "at all street
  corners; such signs in the lamp districts to be painted on the corner street lamps";
- the Board of Public Works' report for the year to 31 March 1871 (p. 116): "The plan recently
  adopted by the Board, of placing the names of streets upon the lamps of the city, is worthy of
  commendation, and seems to give general satisfaction", the one objection being lamps put back
  after cleaning "so changed as to place the names on the wrong streets";
- the Municipal Code of 1881 (secs. 1552, 1556, 2005) and the Revised Code of 1905 (secs. 818, 2126):
  the names "painted on such street lamps, or on tin, glass or metallic strips or plates firmly
  attached to such lamps or lamp posts".
So 1871's corner lamps carry their names on the city's own word (attested by the 1871 report), and
1904's by the codes either side of it (inferred: a rule in force, read at no particular corner).

WHAT IS OURS (docs/LIBERTIES.md L-street-signs-3906). No photograph found reads the lettering: the
lanterns stand at the corners in Carbutt's 1860s stereographs and in Taylor's Glessner print at 18th
and Prairie, too small for letters. So the band, the letter and the colours are reconstructed: dark
Roman capitals on a white-painted band across the top of the lantern's glass, in the directories'
abbreviations ("PRAIRIE AV.", "CLARK ST."), numbered streets in figures ("18TH ST."). Each street's
name is on the two panes square to the OTHER street, so a person coming down a street reads the
cross street ahead of them: the panes facing along the lamp's own street carry the cross street's
name, and the two facing across it carry its own.

WHICH LAMPS. Every corner lamp of data/street_furniture/<scene>.json whose own street (the one its
heading runs along) is one of the two its record names. In 1904 that is streets[0] by the laying
tool's rule; in 1871 it is the street whose name the lamp's walk id starts with. A lamp whose own
street cannot be told, or whose two names come to the same sign (the North and South halves of
one street meeting), carries no names: lettering the wrong street is the 1871 report's one
objection, and this does not invent the answer.
"""
from __future__ import annotations

import argparse
import copy
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TICKET = "T-3906"
LIBERTY = "L-street-signs-3906"
SCENES = ("1871", "1904")
SRC = {s: ROOT / "data" / "street_furniture" / f"{s}.json" for s in SCENES}
OUT = {s: ROOT / "data" / "street_furniture" / f"{s}.signs.json" for s in SCENES}

ORDINALS = {
    "first": 1, "second": 2, "third": 3, "fourth": 4, "fifth": 5, "sixth": 6, "seventh": 7, "eighth": 8,
    "ninth": 9, "tenth": 10, "eleventh": 11, "twelfth": 12, "thirteenth": 13, "fourteenth": 14,
    "fifteenth": 15, "sixteenth": 16, "seventeenth": 17, "eighteenth": 18, "nineteenth": 19, "twentieth": 20,
    "twenty-first": 21, "twenty-second": 22, "twenty-third": 23, "twenty-fourth": 24, "twenty-fifth": 25,
    "twenty-sixth": 26, "twenty-seventh": 27, "twenty-eighth": 28, "twenty-ninth": 29, "thirtieth": 30,
}
SUFFIX = {"street": "ST.", "avenue": "AV.", "place": "PL.", "court": "CT.", "road": "RD.", "boulevard": "BOUL."}
# The quarter prefixes are the modern grid's (1909 on); 1871 and 1904 signed the street's own name.
# South Water, North Water and West Water were three streets, not one, and keep theirs.
QUARTER = re.compile(r"^(North|South|East|West) (?!Water\b)")
MAX_CHARS = 16  # the longest name the band holds before its letters crowd past the condensing a sign painter did


def figures(n: int) -> str:
    tail = "TH" if 10 <= n % 100 <= 20 else {1: "ST", 2: "ND", 3: "RD"}.get(n % 10, "TH")
    return f"{n}{tail}"


def sign_text(name: str) -> str:
    """'East Eighteenth Street' -> '18TH ST.'; 'Prairie Avenue' -> 'PRAIRIE AV.'"""
    s = QUARTER.sub("", name.strip())
    s = re.sub(r"\bLaSalle\b", "La Salle", s)   # the period wrote it as two words ("La Salle street")
    words = s.split(" ")
    if len(words) > 1 and words[-1].lower() in SUFFIX:
        words[-1] = SUFFIX[words[-1].lower()]
    if words and words[0].lower() in ORDINALS:
        words[0] = figures(ORDINALS[words[0].lower()])
    return " ".join(words).upper()


def slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")


def own_street(scene: str, it: dict, names: dict) -> str | None:
    """The street the lamp's heading runs along: its panes facing along it carry the cross street."""
    streets = it.get("streets") or []
    if len(streets) != 2:
        return None
    if scene == "1904":
        return streets[0]   # tools/lay_prairie_1904_street_furniture.py: heading = bearing of streets[0]
    face = it.get("face") or ""
    hits = [s for s in streets if face.startswith(slug(s) + "_") or face.startswith(slug(QUARTER.sub("", s)) + "_")]
    return hits[0] if len(hits) == 1 else None


def build(scene: str, doc: dict) -> dict:
    names = doc.get("street_names") or {}
    shown = lambda s: names.get(s, s)  # noqa: E731
    labels: list[str] = []
    index: dict[str, int] = {}
    rows = []
    skipped = {"own_street_unknown": 0, "one_name": 0}
    for it in doc.get("items", []):
        if it.get("kind") != "gas_lamp" or it.get("place") != "corner":
            continue
        own = own_street(scene, it, names)
        if own is None:
            skipped["own_street_unknown"] += 1
            continue
        cross = next(s for s in it["streets"] if s != own)
        a, b = sign_text(shown(own)), sign_text(shown(cross))
        if a == b:
            skipped["one_name"] += 1
            continue
        for t in (a, b):
            if t not in index:
                index[t] = len(labels)
                labels.append(t)
        # [lamp id, its own street's sign, the cross street's sign]
        rows.append([it["id"], index[a], index[b]])
    attested = scene == "1871"
    return {
        "_doc": f"The street names lettered on the {scene} corner gas lamps' glass (T-3906). GENERATED by "
                "tools/lay_street_signs.py from data/street_furniture/" + scene + ".json -- do not hand-edit; "
                "re-run the tool. Each row is [lamp id, its own street's sign, the cross street's sign], indices "
                "into `labels`; the lamp's own street is the one its heading runs along. Drawn by "
                "renderers/web/js/street-furniture.js.",
        "scene": scene, "ticket": TICKET, "generated_by": "tools/lay_street_signs.py",
        "sign": {
            "name": "street names on the lamp",
            "what": "The names of the two streets lettered on the lantern's glass",
            "grade": "attested" if attested else "inferred",
            "sources": (["chicago_public_works_1871", "chicago_laws_ordinances_1873"] if attested
                        else ["chicago_municipal_code_1881", "chicago_revised_municipal_code_1905"]),
            "note": ("The city's Board of Public Works reported in its year to 31 March 1871 that its plan 'of "
                     "placing the names of streets upon the lamps of the city' gave 'general satisfaction'; the "
                     "ordinance of 15 October 1865 had the signs 'painted on the corner street lamps'."
                     if attested else
                     "The city's codes of 1881 (sec. 2005) and 1905 (sec. 2126) both have the street names 'painted "
                     "on such street lamps, or on tin, glass or metallic strips or plates firmly attached to such "
                     "lamps' at every corner that has one; carried to July 1904 as inferred, a rule in force "
                     "rather than a reading of this corner."),
            "form": "Dark Roman capitals on a white-painted band across the top of each pane of the lantern; each "
                    "street's name on the two panes square to the other street, so a person coming down a street "
                    "reads the cross street ahead.",
            "form_grade": "reconstructed",
            "form_note": "No photograph found is large enough to read the lettering (Carbutt's 1860s stereographs, "
                         "Taylor's Glessner print at 18th and Prairie): the band, letter, colours and which panes "
                         "carry which name are ours, the abbreviations the directories' own (av., st., ct., pl.).",
            "liberty": LIBERTY,
            "model_m": {"band_top_below_rim_m": 0.006, "band_h_m": 0.08, "band_inset_frac": 0.94},
        },
        "sources": {sid: json.loads((ROOT / "data" / "sources" / f"{sid}.json").read_text())
                    for sid in (["chicago_public_works_1871", "chicago_laws_ordinances_1873"] if attested
                                else ["chicago_municipal_code_1881", "chicago_revised_municipal_code_1905"])},
        "labels": labels,
        "summary": {"lamps_lettered": len(rows), "labels": len(labels), "skipped": skipped},
        "rows": rows,
    }


def check(scene: str, doc: dict, src: dict) -> list[str]:
    faults = []
    lamps = {it["id"]: it for it in src.get("items", []) if it.get("kind") == "gas_lamp"}
    seen = set()
    for row in doc["rows"]:
        lid, a, b = row
        it = lamps.get(lid)
        if it is None:
            faults.append(f"{scene}: {lid} is not a gas lamp of data/street_furniture/{scene}.json")
            continue
        if it.get("place") != "corner":
            faults.append(f"{scene}: {lid} is lettered but stands mid-block")
        if lid in seen:
            faults.append(f"{scene}: {lid} lettered twice")
        seen.add(lid)
        if not (0 <= a < len(doc["labels"]) and 0 <= b < len(doc["labels"])) or a == b:
            faults.append(f"{scene}: {lid} carries a bad pair of names {row[1:]}")
    for t in doc["labels"]:
        if not t or len(t) > MAX_CHARS or t != t.upper():
            faults.append(f"{scene}: the sign '{t}' is empty, lower-case or longer than {MAX_CHARS} letters")
    for sid in doc["sign"]["sources"]:
        if not (ROOT / "data" / "sources" / f"{sid}.json").exists():
            faults.append(f"{scene}: source {sid} is not in data/sources/")
    corners = sum(1 for it in lamps.values() if it.get("place") == "corner")
    if corners and len(doc["rows"]) < 0.9 * corners:
        faults.append(f"{scene}: only {len(doc['rows'])} of {corners} corner lamps lettered (under nine in ten)")
    return faults


def self_test() -> int:
    ok = True
    for name, want in [("East Eighteenth Street", "18TH ST."), ("Prairie Avenue", "PRAIRIE AV."),
                       ("South Water Street", "SOUTH WATER ST."), ("North State Street", "STATE ST."),
                       ("Twenty-first Street", "21ST ST."), ("St. Clair Street", "ST. CLAIR ST."),
                       ("Court House Place", "COURT HOUSE PL."), ("LaSalle Street", "LA SALLE ST."), ("Archer Road", "ARCHER RD.")]:
        got = sign_text(name)
        print(f"   self-test | sign_text({name!r}) = {got!r} {'ok' if got == want else 'FAIL, want ' + want}")
        ok &= got == want
    src = json.loads(SRC["1904"].read_text())
    good = build("1904", src)
    plants = {
        "a mid-block lamp lettered": lambda d: d["rows"].append(
            [next(i["id"] for i in src["items"] if i.get("kind") == "gas_lamp" and i.get("place") != "corner"), 0, 1]),
        "a lamp lettered twice": lambda d: d["rows"].append(list(d["rows"][0])),
        "the same name both ways": lambda d: d["rows"][0].__setitem__(2, d["rows"][0][1]),
        "a lower-case sign": lambda d: d["labels"].__setitem__(0, d["labels"][0].lower()),
        "an unknown source": lambda d: d["sign"]["sources"].append("no_such_source"),
        "most corners unlettered": lambda d: d.__setitem__("rows", d["rows"][:3]),
    }
    if check("1904", good, src):
        print("   self-test | the unplanted 1904 file is refused: FAIL")
        ok = False
    for what, plant in plants.items():
        d = copy.deepcopy(good)
        plant(d)
        refused = bool(check("1904", d, src))
        print(f"   self-test | {what}: {'refused' if refused else 'FAIL, passed'}")
        ok &= refused
    print("SELF-TEST PASS" if ok else "SELF-TEST FAIL")
    return 0 if ok else 1


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    rc = 0
    for scene in SCENES:
        src = json.loads(SRC[scene].read_text())
        doc = build(scene, src)
        faults = check(scene, doc, src)
        if faults:
            print("STREET SIGNS refused:\n  " + "\n  ".join(faults))
            rc = 1
            continue
        text = json.dumps(doc, indent=1, ensure_ascii=False) + "\n"
        rel = OUT[scene].relative_to(ROOT)
        if a.check:
            if not OUT[scene].exists() or OUT[scene].read_text() != text:
                print(f"STALE: {rel} is not what tools/lay_street_signs.py writes; re-run it")
                rc = 1
            else:
                print(f"OK: {rel} is current ({doc['summary']['lamps_lettered']} lamps lettered)")
            continue
        OUT[scene].write_text(text)
        print(f"wrote {rel} — {doc['summary']}")
    return rc


if __name__ == "__main__":
    sys.exit(main())
