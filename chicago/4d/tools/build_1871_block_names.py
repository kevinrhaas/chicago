#!/usr/bin/env python3
"""The named business blocks of 1871 Chicago on the shop faces round the jaunt stops, for their
names lettered high across their fronts, as SPEED'S BLOCK is across its front in Kevin's
photograph of Dearborn Street north from Madison before the fire (Chicago History Museum
ICHi-050225; Kevin, 2026-12-07: "this is how we want 1871 to look").

    python3 tools/build_1871_block_names.py --ocr <edwardsannualdir141871chic_djvu.txt>
    python3 tools/build_1871_block_names.py --check

Edwards' 1871 directory prints a block or building among its people, with where it stands:
"Portland Block. Washington, se. cor. Dearborn", "Honore Block. 182 Dearborn", "Pope's Block,
ns. Madison, bet. Clark and LaSalle". Each one that stands on a face of
data/context/1871/directory_fronts.json is put on it: at the corner its entry names (on the
street named first), at its number's share of the face's span (the numbering of directory_fronts),
or at the middle of a face it is "between" the ends of. A name the OCR has cut or misread (a word
the book does not print twice) is left out, never mended. Speed's Block, which the directory names
only in addresses, stands where the photograph shows it: the east side of Dearborn north of
Madison, the second front from the corner.

Grades: the block's name attested (the listing, or the photograph's lettering); its place on the
face inferred; the lettering's form (painted letters across the wall between the first and second
upper storeys, as the photograph's) reconstructed (docs/LIBERTIES.md L-1871-block-names).
"""
import argparse
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_1871_directory_fronts import OUT as FRONTS, ROOT, page_index, plausible  # noqa: E402

OUT = ROOT / "data" / "context" / "1871" / "block_names.json"
# How the directory spells the streets of the faces.
STREETS = {"Lake": "Lake Street", "Randolph": "Randolph Street", "Washington": "Washington Street",
           "Madison": "Madison Street", "Monroe": "Monroe Street", "Clark": "Clark Street",
           "LaSalle": "LaSalle Street", "La Salle": "LaSalle Street", "Lasalle": "LaSalle Street",
           "Dearborn": "Dearborn Street", "State": "State Street", "Wabash": "Wabash Avenue",
           "S. Water": "South Water Street", "5th av": "Fifth Avenue"}
ST = "|".join(sorted((re.escape(k) for k in STREETS), key=len, reverse=True))
HEAD = re.compile(r"^[^A-Za-z]{0,3}(?P<name>[A-Z][A-Za-z'.&]*(?:\s+[A-Z&][A-Za-z'.]*){0,3}\s+(?:Block|Building))[.,]\s+(?P<loc>.*)$")
CORNER = re.compile(rf"(?P<a>{ST})\.?,?\s+(?P<q>ne|nw|se|sw)\.?\s+cor\.?\s+(?P<b>{ST})\b")
NUMBER = re.compile(rf"(?<![\w.])(?P<num>\d{{1,3}})(?:\s*(?:,|and|&)\s*\d{{1,3}})*\s+(?P<a>{ST})\b(?!\s*(?:av|pl|ct)\b)")
BETWEEN = re.compile(rf"(?P<side>ns|ss|es|ws)\.?\s+(?P<a>{ST}),?\s+bet\.?\s+(?P<b>{ST})\s+and\s+(?P<c>{ST})\b")
# Kevin's photograph: the name over the arcaded front, the second front north of the corner.
EW = ("Lake Street", "Randolph Street", "Washington Street", "Madison Street", "Monroe Street", "South Water Street")
PHOTO = [{"name": "Speed's Block", "face": "dearborn_e_washington_madison", "along": 0.8,
          "source_id": "chm_ichi_050225_dearborn_north_from_madison_1871",
          "locator": "the photograph's SPEED'S BLOCK, lettered across the arcaded front on the east side of Dearborn, "
                     "the second building north of the Madison corner"},
         # T-4168: the corner block in the photograph's right foreground wears the journal's name on a raised
         # band between its upper storeys. Edwards 1871 lists the Real Estate & Building Journal (T. A. Hungerford
         # & Co.) at 160 Washington, its office; the band's place on this corner rests on the photograph alone
         {"name": "Chicago Real Estate Journal", "face": "dearborn_e_washington_madison", "along": 0.95,
          "source_id": "chm_ichi_050225_dearborn_north_from_madison_1871",
          "locator": "the photograph's CHICAGO REAL ESTATE JOURNAL, lettered on a raised band between the upper "
                     "storeys of the corner block in its right foreground, the east side of Dearborn at Madison"}]

# T-4175: blocks the city record prints in capitals with a dash ("LARMON BLOCK— Clark, ne. cor.
# Washington."), which HEAD does not read. Each is the printed entry as the OCR line gives it, placed
# by place() like any other. The Larmon Block held Shortall & Hoard's abstract office (rooms 1, 9, 10).
CITY_RECORD = [{"name": "Larmon Block", "line": 7250, "loc": "Clark, ne. cor. Washington."}]


def face_of(faces, street, side=None, cross=None, num=None):
    for f in faces:
        if f["street"] != street:
            continue
        if side and f["side"] != side:
            continue
        if cross and cross not in f["between"]:
            continue
        if num is not None:
            lo, hi = f["numbers"]
            if not (lo <= num < hi) or (num % 2 == 1) != (f["parity"] == "odd"):
                continue
        return f
    return None


def place(faces, loc):
    """(face, along, how) for an entry's location, or None."""
    m = CORNER.search(loc)
    if m:
        a, b, q = STREETS[m["a"]], STREETS[m["b"]], m["q"]
        ew = a in EW
        # an E-W street's side is the quadrant's n/s and the face runs east or west of the cross street
        # (its faces run east to west); a N-S street's side is e/w and the face runs north or south
        # (its faces run north to south)
        side, toward = (q[0], q[1]) if ew else (q[1], q[0])
        first = toward in ("w", "s")  # the cross street is the face's first end
        for f in faces:
            if f["street"] == a and f["side"] == side and f["between"][0 if first else 1] == b:
                return f, (0.04 if first else 0.96), "corner"
        return None
    m = BETWEEN.search(loc)
    if m:
        side = {"ns": "n", "ss": "s", "es": "e", "ws": "w"}[m["side"]]
        a, ends = STREETS[m["a"]], {STREETS[m["b"]], STREETS[m["c"]]}
        for f in faces:
            if f["street"] == a and f["side"] == side and set(f["between"]) == ends:
                return f, 0.5, "between"
        return None
    m = NUMBER.search(loc)
    if m:
        n = int(m["num"])
        f = face_of(faces, STREETS[m["a"]], num=n)
        if f:
            lo, hi = f["numbers"]
            return f, round((n - lo) / max(1, hi - lo), 3), "number"
    return None


def landmark(name):
    """A block drawn as a landmark of its own carries its own front (and name, where pictured)."""
    stem = re.sub(r"'?s?\s+(Block|Building)$", "", name).lower()
    doc = json.loads((ROOT / "data" / "landmarks" / "1871.json").read_text())
    rows = doc.get("landmarks", doc) if isinstance(doc, dict) else doc
    names = [str(x.get("name", "")).lower() for x in (rows.values() if isinstance(rows, dict) else rows) if isinstance(x, dict)]
    return any(name.lower() in n or (len(stem) > 4 and re.search(rf"\b{re.escape(stem)}('s)?\s+(block|building|hall)\b", n)) for n in names)


def extract(ocr):
    raw = Path(ocr).read_text(encoding="utf-8", errors="replace")
    lines = [re.sub(r"[ \t]+", " ", l).rstrip() for l in raw.split("\n")]
    pages = page_index(lines)
    vocab = Counter(w.lower() for w in re.findall(r"[A-Za-z][A-Za-z'\-]{2,}", raw))
    faces = json.loads(FRONTS.read_text())["faces"]
    out, seen = [], set()
    for i, l in enumerate(lines):
        m = HEAD.match(l.strip())
        if not m:
            continue
        name = re.sub(r"\s+", " ", m["name"]).strip()
        # the location runs on to the next line or two when the first is cut
        loc = m["loc"]
        for x in lines[i + 1:i + 3]:
            x = x.strip()
            if not x or not (re.match(r"[a-z0-9(.,\-&;:']", x) or loc.endswith("-")):
                break
            loc = loc.rstrip("-") + ("" if loc.endswith("-") else " ") + x
        hit = place(faces, loc)
        # the OCR check on the words' stems: the book prints the owner's name more often than his block's
        if not hit or not plausible(re.sub(r"'s?\b", "", name), vocab) or name in seen or landmark(name):
            continue
        f, along, how = hit
        seen.add(name)
        out.append({"id": re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_"), "name": name,
                    "lettering": name.upper(), "face": f["id"], "along": along, "placed_by": how,
                    "source_id": "edwards_chicago_directory_1871",
                    "listing": {"page": pages[i], "line": i + 1, "text": re.sub(r"\s+", " ", l.strip())}})
    for c in CITY_RECORD:
        l = lines[c["line"] - 1].strip()
        hit = place(faces, c["loc"])
        if c["name"] in seen or not hit or c["name"].lower() not in l.lower().replace("  ", " "):
            raise SystemExit(f"city record {c['name']}: line {c['line']} does not read {c['name']}, {c['loc']}")
        f, along, how = hit
        seen.add(c["name"])
        out.append({"id": re.sub(r"[^a-z0-9]+", "_", c["name"].lower()).strip("_"), "name": c["name"],
                    "lettering": c["name"].upper(), "face": f["id"], "along": along, "placed_by": how,
                    "source_id": "edwards_chicago_directory_1871",
                    "listing": {"page": pages[c["line"] - 1], "line": c["line"], "text": re.sub(r"\s+", " ", l)}})
    for p in PHOTO:
        if p["name"] in seen:
            continue
        out.append({"id": re.sub(r"[^a-z0-9]+", "_", p["name"].lower()).strip("_"), "name": p["name"],
                    "lettering": p["name"].upper(), "face": p["face"], "along": p["along"], "placed_by": "photograph",
                    "source_id": p["source_id"], "locator": p["locator"]})
    return sorted(out, key=lambda b: (b["face"], b["along"]))


DOC = ("Kevin 2026-12-07. The named business blocks of 1871 on the shop faces round the jaunt stops "
       "(directory_fronts.json), for their names lettered across their fronts between the first and second "
       "upper storeys, as SPEED'S BLOCK is in the photograph of Dearborn Street north from Madison before the "
       "fire (Chicago History Museum ICHi-050225). Written by tools/build_1871_block_names.py from Edwards' 1871 "
       "directory, which prints each block among its people with where it stands. Name attested; place on the "
       "face inferred (the corner its entry names, its number's share of the face, or the middle of a face it is "
       "between the ends of); the lettering's form reconstructed (docs/LIBERTIES.md L-1871-block-names). "
       "city-signs-1871.js letters each on the front of its face nearest its place.")


def write(ocr):
    blocks = extract(ocr)
    doc = {"_doc": DOC, "schema": "chicago-1871-block-names-v1", "scene": "1871",
           "liberty": "L-1871-block-names", "text": "archive.org edwardsannualdir141871chic, edwardsannualdir141871chic_djvu.txt",
           "ocr_sha256": hashlib.sha256(Path(ocr).read_bytes()).hexdigest(),
           "grades": {"name": "attested", "place": "inferred", "lettering": "reconstructed"}, "blocks": blocks}
    OUT.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(blocks)} named blocks on {len({b['face'] for b in blocks})} faces")


def check():
    doc = json.loads(OUT.read_text())
    faces = {f["id"] for f in json.loads(FRONTS.read_text())["faces"]}
    errs = []
    for b in doc["blocks"]:
        if b["face"] not in faces:
            errs.append(f"{b['id']}: no face {b['face']}")
        if not 0 <= b["along"] <= 1:
            errs.append(f"{b['id']}: along {b['along']}")
        if not (ROOT / "data" / "sources" / f"{b['source_id']}.json").exists():
            errs.append(f"{b['id']}: source {b['source_id']} does not resolve")
        if b["source_id"] == "edwards_chicago_directory_1871":
            said = b.get("listing", {}).get("text", "")
            if b["name"].lower() not in said.lower() or not b["listing"].get("line"):
                errs.append(f"{b['id']}: its name is not its listing's")
        elif not b.get("locator"):
            errs.append(f"{b['id']}: no locator")
        if b["lettering"] != b["name"].upper():
            errs.append(f"{b['id']}: lettering is not its name")
    if len({b["id"] for b in doc["blocks"]}) != len(doc["blocks"]):
        errs.append("a block twice")
    if errs:
        print("BLOCK NAMES FAIL —", "; ".join(errs[:12]))
        return 1
    print(f"BLOCK NAMES PASS — {len(doc['blocks'])} named blocks, each on a listed face, named as its listing or "
          f"photograph names it")
    return 0


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--ocr")
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    if a.check:
        sys.exit(check())
    if not a.ocr:
        ap.error("--ocr <djvu.txt> or --check")
    write(a.ocr)
    sys.exit(check())
