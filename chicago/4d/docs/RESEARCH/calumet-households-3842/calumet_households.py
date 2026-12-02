#!/usr/bin/env python3
"""T-3842: who the 1904 Blue Book seats in each Calumet Avenue background draft.

Reads blue_book_calumet_readings.tsv (read_blue_books_calumet.py beside it) and keeps a
household at a number on T-3266's WITNESS RULE (tools/build_former_residents_1904.py):
its surname is in the 1904 edition's ALPHABETICAL list at that number, and either the
1904 street list prints the surname there too or the alphabetical list does in a second
edition (1903 or 1905). The OCR is not the page; one reading alone is not kept.

A household kept is `attested` (owner ruling 2026-10-30: a directory listing that puts
a named household at an address is attested). The 1904 edition is the one the 1904
cards seat (it was canvassed in the autumn of 1903 for the year ending 1904). A number
the rule seats nobody at is silence, not vacancy, and its draft card stays unnamed.

Writes the `household` row each Calumet frontage carries in
data/components/prairie_1904/draft_prairie_1904.json (tools/draft_prairie_1904.py puts
the name on the card and the sources on the function attribute):

    python3 calumet_households.py            # print the rulings and the rows
    python3 calumet_households.py --write    # write the rows into the draft rules
    python3 calumet_households.py --check    # refuse if the rules disagree with the rule
"""
import argparse
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
RULES = ROOT / "data/components/prairie_1904/draft_prairie_1904.json"
READINGS = HERE / "blue_book_calumet_readings.tsv"
EDITION, SECOND = 1904, (1903, 1905)
# the draft's Calumet houses: T-3008's 18th-20th (sheet 28) and T-3018's 20th-22nd (sheet 35)
FRONTAGES = ("frontage-28x-", "frontage-35e-")
TITLES = ("Mrs", "Miss", "Dr", "jr")


def surname(alpha: str) -> str:
    return alpha.split(" ")[0].strip(".,").lower()


def display(alpha: str) -> str:
    """'Donnelley Thomas E' -> 'Thomas E. Donnelley'; 'Harvey Robert H. Dr' ->
    'Dr. Robert H. Harvey'; 'Drake John B. jr' -> 'John B. Drake Jr.'."""
    words = [w.strip(".,") for w in alpha.split()]
    sur, rest = words[0], words[1:]
    title = [w for w in rest if w in ("Mrs", "Miss", "Dr")]
    jr = any(w == "jr" for w in rest)
    given = [w + "." if len(w) == 1 else w for w in rest if w not in TITLES]
    parts = [f"{title[0]}." if title and title[0] != "Miss" else (title[0] if title else "")]
    out = " ".join(p for p in parts + given + [sur] if p)
    return out + (" Jr." if jr else "")


def load():
    rows = defaultdict(lambda: defaultdict(list))   # number -> (edition, list) -> [printed]
    for line in READINGS.read_text(encoding="utf-8").splitlines():
        if line.startswith("#") or not line.strip():
            continue
        y, n, kind, t = line.split("\t")
        rows[int(n)][(int(y), kind)].append(t)
    return rows


def street_surnames(printed: list[str]) -> set[str]:
    out = set()
    for t in printed:
        # the OCR runs words together ("Mr.& Mrs.LawrenceHeyworth") and breaks them
        # ("David- son"): the surname is the last capitalised run before "jr." or "& dr."
        t = re.sub(r"\s*&\s*drs?\.?.*$", "", t).replace("- ", "")
        words = [w for w in re.findall(r"[A-Z][a-z']+|[a-z]+", t) if w not in ("jr", "dr", "drs")]
        caps = [w for w in words if w[0].isupper()]
        out.add(caps[-1].lower() if caps else "")
    return out


def rulings():
    out = {}
    for n, by in sorted(load().items()):
        street = street_surnames(by.get((EDITION, "street"), []))
        order = [s for t in by.get((EDITION, "street"), []) for s in street_surnames([t])]
        kept, refused = [], []
        for a in by.get((EDITION, "alpha"), []):
            s = surname(a)
            seconds = [y for y in SECOND if any(surname(x) == s for x in by.get((y, "alpha"), []))]
            if s in street:
                kept.append((a, f"{EDITION} street and alphabetical lists"))
            elif seconds:
                kept.append((a, f"{EDITION} and {seconds[0]} alphabetical lists"))
            else:
                refused.append(a)
        for t in by.get((EDITION, "street"), []):
            if not any(surname(a) in street_surnames([t]) for a, _ in kept):
                refused.append(f"{t} (street list only)")
        # the street list's order; inside one family the daughter ("Miss") after the head
        kept.sort(key=lambda k: (order.index(surname(k[0])) if surname(k[0]) in order else 99,
                                 k[0].endswith("Miss")))
        out[n] = {"kept": kept, "refused": refused}
    return out


def household_row(n: int, kept) -> dict:
    # one surname is one household (Mrs. John B. Drake and Miss Helen V. Drake at 2114)
    heads, members = [], defaultdict(list)
    for a, how in kept:
        s = surname(a)
        if s not in members:
            heads.append((a, how))
        members[s].append(display(a))
    names = [display(a) for a, _ in heads]
    name = (f"{names[0]}'s house" if len(names) == 1 else
            "the house of " + ", ".join(names[:-1]) + f" and {names[-1]}")
    seconds = sorted({int(h.split(" and ")[1][:4]) for _, h in kept if " and 1" in h})
    listed = "; ".join(
        f"{', '.join(members[surname(a)])} ({how})" for a, how in heads)
    # the card shows this note with ticket and path references taken out, so it says the
    # rule in words; the rule's code and readings are this folder's (README.md)
    note = (f"Whose house in 1904: the Chicago Blue Book for 1904 lists {listed} at {n} Calumet "
            f"Avenue. A name is kept only where two readings of the book agree. The Blue Book is a "
            f"society register, so a household it skips is silence, not vacancy. The building "
            f"standing here is still the district draft's.")
    return {"name": name, "note": note,
            "sources": ["chicago_blue_book_1904"] + [f"chicago_blue_book_{y}" for y in seconds]}


def expected(rules: dict) -> dict:
    rul = rulings()
    out = {}
    for fid, row in rules["frontages"].items():
        if not fid.startswith(FRONTAGES) or not isinstance(row, dict):
            continue
        n = int(row["register"]["address"])
        kept = rul.get(n, {}).get("kept", [])
        out[fid] = household_row(n, kept) if kept else None
    return out


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    rules = json.loads(RULES.read_text(encoding="utf-8"))
    want = expected(rules)
    if a.check:
        bad = [fid for fid, h in want.items() if rules["frontages"][fid].get("household") != h]
        for fid in bad:
            print(f"calumet_households --check: {fid}'s household differs from the Blue Book rule",
                  file=sys.stderr)
        print(f"calumet_households --check: {'FAIL' if bad else 'ok'} — {len(want)} Calumet "
              f"frontage(s), {sum(1 for h in want.values() if h)} seated")
        return 1 if bad else 0
    if a.write:
        for fid, h in want.items():
            if h:
                rules["frontages"][fid]["household"] = h
            else:
                rules["frontages"][fid].pop("household", None)
        RULES.write_text(json.dumps(rules, indent=2) + "\n", encoding="utf-8")
    for n, r in rulings().items():
        print(n, "KEPT:", [display(k) for k, _ in r["kept"]], "REFUSED:", r["refused"])
    for fid, h in want.items():
        print(fid, "->", h["name"] if h else "(unseated)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
