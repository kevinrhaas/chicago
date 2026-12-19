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
from build_1871_directory_fronts import CONTEXT, OUT as FRONTS, ROOT, cross as crossing, fit_streets, page_index, plausible  # noqa: E402

OUT = ROOT / "data" / "context" / "1871" / "block_names.json"
# How the directory spells the streets of the faces.
STREETS = {"Lake": "Lake Street", "Randolph": "Randolph Street", "Washington": "Washington Street",
           "Madison": "Madison Street", "Monroe": "Monroe Street", "Clark": "Clark Street",
           "LaSalle": "LaSalle Street", "La Salle": "LaSalle Street", "Lasalle": "LaSalle Street",
           "Dearborn": "Dearborn Street", "State": "State Street", "Wabash": "Wabash Avenue",
           "S. Water": "South Water Street", "5th av": "Fifth Avenue", "Wells": "Fifth Avenue",
           "Michigan": "Michigan Avenue", "Adams": "Adams Street"}
ST = "|".join(sorted((re.escape(k) for k in STREETS), key=len, reverse=True))
HEAD = re.compile(r"^[^A-Za-z]{0,3}(?P<name>[A-Z][A-Za-z'.&]*(?:\s+[A-Z&][A-Za-z'.]*){0,3}\s+(?:Block|Building))[.,]\s+(?P<loc>.*)$")
CORNER = re.compile(rf"(?P<a>{ST})\.?,?\s+(?P<q>ne|nw|se|sw)\.?\s+cor\.?\s+(?P<b>{ST})\b")
NUMBER = re.compile(rf"(?<![\w.])(?P<num>\d{{1,3}})(?:\s*(?:,|and|&|to)\s*\d{{1,3}})*\s+(?P<a>{ST})\b(?!\s*(?:av|pl|ct)\b)")
BETWEEN = re.compile(rf"(?P<side>ns|ss|es|ws|North side|South side|East side|West side)\.?\s+(?:of\s+)?(?P<a>{ST})\.?,?\s+bet\.?\s+(?P<b>{ST})\.?\s+and\s+(?P<c>{ST})\b")
# Kevin's photograph: the name over the arcaded front, the second front north of the corner.
EW = ("Lake Street", "Randolph Street", "Washington Street", "Madison Street", "Monroe Street", "South Water Street")
# T-4192 (round 3): faces for the lettering alone, where the city record puts a block on a street
# directory_fronts.json does not number (east of Wabash, LaSalle north of Lake, Dearborn south of Monroe), drawn through the
# same fitted streets as its faces (build_1871_directory_fronts.build_faces). They carry no numbers:
# a block is set on one by its corner or as "between" its ends, never by a number. E-W faces run
# east to west and N-S faces north to south, as the directory's do.
LETTER_FACES = [("Randolph Street", "n", "Michigan Avenue", "Wabash Avenue"),
                ("Lake Street", "n", "Michigan Avenue", "Wabash Avenue"),
                ("LaSalle Street", "e", "South Water Street", "Lake Street"),
                ("Dearborn Street", "e", "Monroe Street", "Adams Street")]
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
CITY_RECORD = [{"name": "Larmon Block", "line": 7250, "loc": "Clark, ne. cor. Washington."},
               # T-4192: the rest of the city record's "Public halls, blocks and buildings" that stand on the
               # faces. `reads` is the entry's head as the OCR line prints it (the scan garbles some), `loc` its
               # place as the entry prints it over one to three lines, each read off the page images of pp. 54-55
               # (Internet Archive leaves n45 and n46), where the OCR loses a letter or a number. Left out: the ones drawn as structures
               # of their own (DRAWN), those off the faces (Monroe, South Water, Fifth Avenue, the West and
               # North Divisions; Fenian Hall, Randolph nw. cor. 5th av., stands just off them), and those the entry
               # does not put on a corner or number (Light Guard Hall "State, cor. Randolph"). Round 3 below.
               {"name": "Andrews' Building", "line": 7113, "reads": "ANDREWS'  BUILDING", "loc": "East side LaSalle, bet. Madison and Monroe."},
               {"name": "Arcade Buildings", "line": 7120, "reads": "ARCADE    BUILDINGS", "loc": "West side Clark, bet. Madison and Monroe."},
               {"name": "Berlin Block", "line": 7126, "reads": "RLIN  BLOCK", "loc": "Monroe, nw. cor. State."},
               {"name": "Boone Block", "line": 7133, "reads": "BOONE  BLOCK", "loc": "East side LaSalle, bet. Washington and Madison."},
               {"name": "Bryan Block", "line": 7139, "reads": "BRYAN  B", "loc": "LaSalle, nw. cor. Monroe."},
               {"name": "Burch's Block", "line": 7141, "reads": "BURCH'S  BLOCK", "loc": "South side of Lake, bet. Wabash av. and State."},
               {"name": "Calhoun Block", "line": 7143, "reads": "CALHOUN    BLOCK", "loc": "East side of Clark, bet. Washington and Madison."},
               {"name": "Cobb's Block", "id": "cobb_s_block_washington", "line": 7161, "reads": "COBBS  BLOCK", "loc": "North side of Washington, bet. Clark and Dearborn"},
               {"name": "Cobb's Block", "id": "cobb_s_block_lake", "line": 7164, "reads": "COBB'S  BLOCK", "loc": "Lake, sw. cor. Wabash av."},
               {"name": "Cobb's Building", "line": 7165, "reads": "BUILDING- 12it", "loc": "120 to 128 Dearborn."},
               {"name": "Commercial Building", "line": 7167, "reads": "MMERCIAL    BUILDING", "loc": "LaSalle, sw. cor. Lake."},
               {"name": "Commercial Insurance Company's Building", "line": 7170, "reads": "MMERCIAL    INSURANCE    COMPANY'S",
                "loc": "South side Washington, bet. LaSalle and 5th av."},
               {"name": "Crosby's Building", "line": 7176, "reads": "BUILDING— (East  of  and  attached  to",
                "loc": "West side State, bet. Randolph and Washington."},
               {"name": "Depository Building", "line": 7186, "reads": "DEPOSITORY  BUILDING", "loc": "North side Randolph, bet. Clark and LaSalle."},
               {"name": "Dickey's Building", "line": 7189, "reads": "1CKEY'S  BUILDING", "loc": "Dearborn, sw. cor. Lake."},
               {"name": "Firemen's Benevolent Association Hall", "line": 7206, "reads": "REMEN'S  BENEVOLENT  ASSOCIATION",
                "loc": "East side Dearborn, bet. Randolph and Washington."},
               {"name": "Fry's Building", "line": 7214, "reads": "FRY'S    B", "loc": "West side LaSalle, bet. Washington and Randolph."},
               # King's Block stands at the same corner on Washington; the Fullerton Block is set on the
               # corner's Dearborn Street front (`front`), which of the two fronts each kept is inferred.
               {"name": "Fullerton Block", "line": 7217, "reads": "FULLERTON    BLOCK", "loc": "Washington, nw. cor. Dearborn.", "front": "cross"},
               {"name": "Gallup Building", "line": 7220, "reads": "GALLUP  BUILDING", "loc": "LaSalle, nw. cor. Madison."},
               {"name": "Garrett Block", "line": 7221, "reads": "GARRETT  BLOCK", "loc": "Randolph, se. cor. State."},
               {"name": "Harmony Hall", "line": 7227, "reads": "HARMONY  HALL", "loc": "48 Clark."},
               {"name": "Hartford Fire Insurance Building", "line": 7228, "reads": "HARIFORD  FIRE   INSURANCE",
                "loc": "East side LaSalle, bet. Randolph and Lake."},
               {"name": "Holt's Building", "line": 7232, "reads": "HOLT'S    B", "loc": "North side Washington, bet. LaSalle and Wells."},
               {"name": "Jackson Hall", "line": 7241, "reads": "CJN  HALL", "loc": "45 LaSalle."},
               {"name": "Keep's Building", "line": 7242, "reads": "KEEP'S  BUILDING", "loc": "East side Clark, bet. Madison and Monroe."},
               {"name": "King's Block", "line": 7248, "reads": "KING'S  BLOCK", "loc": "Washington, nw. cor. Dearborn."},
               {"name": "Link's Block", "line": 7254, "reads": "LINK'S  BLO", "loc": "Lake, nw. cor. LaSalle."},
               {"name": "Loomis Building", "line": 7259, "reads": "LOOMIS  H", "loc": "Clark, sw. cor. S. Water."},
               {"name": "McCarthy's Building", "id": "mccarthy_s_building_clark", "line": 7266, "reads": "MCCARTHYS    BL'ILDING",
                "loc": "Clark, se. cor. Randolph."},
               {"name": "Magie's Building", "line": 7275, "reads": "MAGIE'S  BL'ILDING", "loc": "LaSalle, sw. cor. Randolph."},
               {"name": "Mechanics' Building", "line": 7289, "reads": "MECHANK  s'  BUILDING", "loc": "South side Washington, bet. 5th av. and LaSalle."},
               {"name": "Mercantile Building", "line": 7292, "reads": "MERCANTILE  B", "loc": "West side LaSalle, bet. Madison and Washington."},
               {"name": "Monroe Building", "line": 7303, "reads": "MONROE  BL'ILDING", "loc": "Clark, ne. cor. Monroe."},
               {"name": "Odd Fellows' Hall", "line": 7328, "reads": "ODD  FELLOWS'  HALL", "loc": "114 Randolph."},
               {"name": "Oriental Building", "line": 7340, "reads": "ORIENTAL  BUILDING", "loc": "West side LaSalle, bet. Washington and Madison."},
               {"name": "Otis Building", "line": 7344, "reads": "OTIS  BUILDING", "loc": "State, sw. cor. Madison."},
               {"name": "Phoenix Building", "line": 7351, "reads": "NIX   BUILDING", "loc": "West side LaSalle, bet. Randolph and Washington."},
               {"name": "Raymond Block", "line": 7365, "reads": "RAYMOND  BLOCK", "loc": "State, nw. cor. Madison."},
               {"name": "Reynolds' Block", "line": 7366, "reads": "REYNOLDS'  BLOCK", "loc": "Dearborn, sw. cor. Madison."},
               {"name": "Rice's Building", "line": 7371, "reads": "RICE'S  BUILDING", "loc": "74 to 81 Dearborn."},
               {"name": "Smith & Nixon's Block", "line": 7390, "reads": "NIXON'S   BLOCK", "loc": "Washington, sw. cor. Clark."},
               {"name": "Staats Zeitung Building", "line": 7395, "reads": "STAATS  ZEITUNG  BUILDING", "loc": "South side Madison, bet. Dearborn and Clark."},
               {"name": "Stone's Building", "line": 7400, "reads": "STONE'S  BUILDING", "loc": "South side Madison, bet. Clark and LaSalle."},
               {"name": "Warner's Block", "line": 7429, "reads": "WARNER'S  BLOCK", "loc": "123 and 125 Randolph."},
               # T-4192 (round 3): the entries the first pass left out that the sources do put on a drawn
               # front. Blake's Building's numbers (the scan garbles the first) and Wheeler's Building (after
               # p. 55's advertisement) were read off the page images (leaves n45, n46). Bowen's, McCormick's
               # (Lake), McKee's and Scammon's Buildings stand east of Wabash, the Tyler Block on LaSalle north
               # of Lake: on the lettering faces of LETTER_FACES. (The Shepard Building, the city record's
               # "East side Dearborn, bet. Monroe and Adams", is placed by the directory's body, "Dearborn, se.
               # cor. Monroe", on the Dearborn face south of Monroe.) The Masonic Temple, "East side Dearborn, nr. Washington" in the city record (line
               # 7286), is placed by the alphabetical list's "Masonic Temple, 85 and 87 Dearborn" (p. 612, leaf n605; the lodges' meetings on p. 50 say "85 Dearborn" twice);
               # Andreas vol. 2 has it on Dearborn Street, burnt in 1871. Still left out, with why, in
               # docs/RESEARCH/downtown-1871-4192/README.md's "Noted only".
               {"name": "Blake's Building", "line": 7131, "reads": "BLAKE'S", "loc": "180 and 182 Washington."},
               {"name": "Bowen's Building", "line": 7136, "reads": "BOVVEN'S", "loc": "North side of Randolph, bet. Michigan and Wabash avs."},
               {"name": "McCormick's Building", "id": "mccormick_s_building_lake", "line": 7268, "reads": "RMlcK'S  BUILDING",
                "loc": "Lake, nw. cor. Michigan av."},
               {"name": "McKee's Building", "line": 7273, "reads": "McKEES", "loc": "Randolph, ne. cor. Wabash av."},
               {"name": "Masonic Temple", "line": 160093, "reads": "Masonic  Temple", "loc": "85 and 87 Dearborn.", "read_as": True},
               {"name": "Scammon's Building", "line": 7372, "reads": "SCAMMON'S", "loc": "Randolph, nw. cor. Michigan av.", "read_as": True},
               {"name": "Tyler Block", "line": 7416, "reads": "TYLER  BLOCK", "loc": "East side LaSalle, bet. Lake and S. Water.", "read_as": True},
               {"name": "Wheeler's Building", "line": 7444, "reads": "WHEELER'S", "loc": "S. Water, se. cor. Clark."},
               # T-4192 (D8): the small hotels of the classified list's "Hotels" (p. 1030, Internet Archive leaf
               # n1027, read off the page image) that stand on the faces, their names on their fronts. The
               # large hotels are structures of their own or named fronts; Hutchinson's European Hotel ("State,
               # n?. cor. Monroe") is left out, its corner unread.
               {"name": "Anderson's European Hotel", "line": 272061, "reads": "ANDERSON'S  EUROPEAN  HO-", "loc": "147 to 151 Dearborn."},
               {"name": "Burke's European", "line": 272087, "reads": "European,  M.   Burke", "loc": "140 and 142 Madison."},
               {"name": "Central House", "line": 272092, "reads": "Central  House", "loc": "182 Randolph."},
               {"name": "City Hotel", "line": 272096, "reads": "City  Hotel", "loc": "Lake, se. cor. State."},
               {"name": "European Hotel", "line": 272126, "reads": "Hotel,  U.    Rohrbach", "loc": "State, sw. cor. Lake."}]
# T-4192: city-record entries drawn as structures of their own (data/structures), under the name the
# record prints; landmark() reads only the research landmarks.
DRAWN = {"Exchange Bank Building": "exchange_bank_building_1871", "Union Building": "union_national_bank_building_1871",
         "Chicago Times Building": "chicago_times_building_1871", "Marine Bank Building": "marine_bank_building_1871",
         "Methodist Church Block": "methodist_church_block_1871", "Tribune Building": "tribune_building_1871",
         "Sherman House Block": "sherman_house_1871", "Chamber of Commerce Building": "chamber_of_commerce_1871",
         "Drake's Block": "drake_block_1871", "Lind's Block": "lind_block_1871", "Post Office Building": "post_office_custom_house_1871",
         "Crosby's Opera House": "crosbys_opera_house_1871", "Farwell Hall": "farwell_hall_1871"}


def letter_faces():
    """The lettering-only faces of LETTER_FACES, in the shape of directory_fronts.json's faces."""
    fits = fit_streets(json.loads(CONTEXT.read_text()))
    out = []
    for street, side, x0, x1 in LETTER_FACES:
        out.append({"id": f"{street.split()[0].lower()}_{side}_{x0.split()[0].lower()}_{x1.split()[0].lower()}",
                    "street": street, "side": side, "between": [x0, x1], "lettering_only": True,
                    "a": crossing(fits[street], fits[x0]), "b": crossing(fits[street], fits[x1]),
                    "half_m": round(fits[street]["w"] / 2 + fits[street]["walk"], 2),
                    "cross_half_m": [round(fits[x0]["w"] / 2 + fits[x0]["walk"], 2), round(fits[x1]["w"] / 2 + fits[x1]["walk"], 2)]})
    return out


def face_of(faces, street, side=None, cross=None, num=None):
    for f in faces:
        if f["street"] != street or "numbers" not in f:  # a lettering-only face has no numbers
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


def place(faces, loc, cross=False):
    """(face, along, how) for an entry's location, or None; `cross` puts a corner on its cross street's front."""
    loc = re.sub(r"\b(Wabash|Michigan)\s+avs?\b\.?", r"\1", loc)
    m = CORNER.search(loc)
    if m:
        a, b, q = STREETS[m["a"]], STREETS[m["b"]], m["q"]
        ew = a in EW
        # an E-W street's side is the quadrant's n/s and the face runs east or west of the cross street
        # (its faces run east to west); a N-S street's side is e/w and the face runs north or south
        # (its faces run north to south)
        side, toward = (q[0], q[1]) if ew else (q[1], q[0])
        first = toward in ("w", "s")  # the cross street is the face's first end
        if not cross:
            for f in faces:
                if f["street"] == a and f["side"] == side and f["between"][0 if first else 1] == b:
                    return f, (0.04 if first else 0.96), "corner"
        # T-4192: a corner block whose named street has no face here (Monroe) wears its name on the
        # cross street's front of the same corner
        side, toward = (q[1], q[0]) if ew else (q[0], q[1])
        first = toward in ("w", "s")
        for f in faces:
            if f["street"] == b and f["side"] == side and f["between"][0 if first else 1] == a:
                return f, (0.04 if first else 0.96), "corner"
        return None
    m = BETWEEN.search(loc)
    if m:
        side = m["side"][0].lower()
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
    faces = json.loads(FRONTS.read_text())["faces"] + letter_faces()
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
    ids = {b["id"] for b in out}
    for c in CITY_RECORD:
        l = lines[c["line"] - 1].strip()
        hit = place(faces, c["loc"], cross=c.get("front") == "cross")
        reads = c.get("reads", c["name"])
        bid = c.get("id") or re.sub(r"[^a-z0-9]+", "_", c["name"].lower()).strip("_")
        if bid in ids and c["name"] in seen:
            continue  # the directory's body already places it
        if bid in ids or not hit or re.sub(r"\s+", " ", reads).lower() not in l.lower():
            raise SystemExit(f"city record {c['name']}: line {c['line']} does not read {reads}, {c['loc']}")
        if c["name"] in DRAWN:
            raise SystemExit(f"city record {c['name']}: drawn as {DRAWN[c['name']]}")
        f, along, how = hit
        seen.add(c["name"])
        ids.add(bid)
        listing = {"page": pages[c["line"] - 1], "line": c["line"], "text": re.sub(r"\s+", " ", l)}
        if c["name"].lower() not in listing["text"].lower() or c.get("read_as"):
            # the scan garbles the head: the entry as it is read, head and place
            listing["read_as"] = f"{c['name'].upper()}— {c['loc']}"
        out.append({"id": bid, "name": c["name"], "lettering": c["name"].upper(), "face": f["id"], "along": along,
                    "placed_by": how, "source_id": "edwards_chicago_directory_1871", "listing": listing})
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
       "between the ends of); T-4192 adds the blocks, buildings and halls of the city record's list of public halls, "
       "blocks and buildings that stand on the faces. The lettering's form reconstructed (docs/LIBERTIES.md L-1871-block-names). "
       "city-signs-1871.js letters each on the front of its face nearest its place. `faces` are faces for the "
       "lettering alone, on streets the directory faces do not number (east of Wabash, LaSalle north of Lake), drawn "
       "the same way; a block stands on one by its corner or between its ends, never by a number.")


def write(ocr):
    blocks = extract(ocr)
    doc = {"_doc": DOC, "schema": "chicago-1871-block-names-v1", "scene": "1871",
           "liberty": "L-1871-block-names", "text": "archive.org edwardsannualdir141871chic, edwardsannualdir141871chic_djvu.txt",
           "ocr_sha256": hashlib.sha256(Path(ocr).read_bytes()).hexdigest(),
           "grades": {"name": "attested", "place": "inferred", "lettering": "reconstructed"}, "faces": letter_faces(),
           "blocks": blocks}
    OUT.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(blocks)} named blocks on {len({b['face'] for b in blocks})} faces")


def check():
    doc = json.loads(OUT.read_text())
    listed = {f["id"] for f in json.loads(FRONTS.read_text())["faces"]}
    own = {f["id"]: f for f in doc.get("faces", [])}
    faces = listed | set(own)
    errs = [f"{fid}: a lettering face with a directory face's id" for fid in set(own) & listed]
    errs += [f"{fid}: a lettering face is not as the fitted streets draw it" for fid, f in own.items()
             if f != next((x for x in letter_faces() if x["id"] == fid), None)]
    for b in doc["blocks"]:
        if b["face"] not in faces:
            errs.append(f"{b['id']}: no face {b['face']}")
        if b["face"] in own and b["placed_by"] not in ("corner", "between"):
            errs.append(f"{b['id']}: placed by {b['placed_by']} on a lettering face, which has no numbers")
        if not 0 <= b["along"] <= 1:
            errs.append(f"{b['id']}: along {b['along']}")
        if not (ROOT / "data" / "sources" / f"{b['source_id']}.json").exists():
            errs.append(f"{b['id']}: source {b['source_id']} does not resolve")
        if b["source_id"] == "edwards_chicago_directory_1871":
            said = b.get("listing", {}).get("text", "") + " " + b.get("listing", {}).get("read_as", "")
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
