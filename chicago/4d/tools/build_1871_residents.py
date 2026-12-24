#!/usr/bin/env python3
"""T-4014: the 1871 city's people at home, by name, where Edwards' 1871 directory puts them.

    python3 -I tools/build_1871_residents.py --ocr <edwardsannualdir141871chic_djvu.txt>
        # read every residence the alphabetical directory prints ("r. 211 Ohio") from the OCR text,
        # write the compact extraction (docs/RESEARCH/residents-1871-4014/residents_listings.json)
        # and the placement
    python3 -I tools/build_1871_residents.py --build
        # rebuild data/context/1871/residents.json from the committed extraction alone
    python3 -I tools/build_1871_residents.py --check
        # the committed placement reproduces byte for byte, and keeps to its own rules
    python3 -I tools/build_1871_residents.py --self-test
        # the check refuses a damaged file, a person set in a building the city does not have or
        # in one that is no home, a person without the line the book prints them on, an invented
        # source, and a house holding more heads than its families

WHAT IT READS. The alphabetical directory of Edwards' Annual Directory of Chicago, 1871 (the
book's own body, before the classified list): one line per grown person in work or keeping a
house, "Cole George, painter, r. 1516 State" (r. = residence; the book prints it for owners,
lodgers and grown sons alike). Every line that prints a residence is kept with its name as the
OCR reads it (given names put right against the book's own commonest given names), its calling
and its address as printed. The OCR text is not committed (7.7 MB); the extraction is, and it is
not published with the site.

THE PLACEMENT. The street numbers are fitted exactly as tools/build_1871_occupancy.py fits them
(the book's own numbering rule, its printed corners, its Street Guide, T-3803's fronts), so a
residence and a shop at the same number land on the same block face. A residence whose number
lands among the drawn houses of its street takes the nearest home on that side (`a`: the street's
numbers fitted through anchors, inferred; `r`: numbered by the pooled rate, reconstructed). One
whose number falls in a gap between the drawn homes takes the nearest home within 150 m on that
street (`s`, reconstructed). One whose number runs past the stretch the city draws waits. A home holds up to two and a half named grown people to a family (lodgers and
grown children are listed too); the rest of a crowded number go next door on the same side (`o`,
reconstructed). A residence on a street the city does not draw yet is not placed: it is counted, and waits for
its street.

PRINTED WITHOUT A NUMBER (step 2 of the owner's plan, 2026-12-05). About a quarter of the lines
print no number the OCR reads; tools/residents_1871_where.py reads them: a number with look-alike
glyphs in it, read back (`g`, reconstructed); a block between two cross streets (`b`), a corner
(`c`, inferred) or a spot near a crossing (`n`), set by where the drawn streets cross; the street
alone, or a number that cannot be read, a home with room on it by a seeded draw (`t`). The card
prints these addresses as the book does (the file's sparse `printed` map). A line whose name does
not read as a person's, a hotel or named block, or a suburb waits.

WHERE THEY WORKED (step 3). A placed person's calling that prints an address of work, or names a
firm whose own line prints one (tools/residents_1871_work.py reads the firm lines at --ocr time
into the extraction's `firms`), is set on the building at that number: the file's `works`.

EVERYONE ELSE NAMED (step 4). The file's `name_pool` holds the directory's own surnames and given
names; the card names each drawn household from it by a stable draw (city-context.js
householdNames), reconstructed.

Names are attested (the book prints them); the house each stands in is at best inferred
(docs/LIBERTIES.md L-1871-residents-4014). Nothing here comes from a census record.

THE HOUSEHOLDS. Every home, named or not, is given its families (as many as its form holds by
tools/count_1871_housing.py's rule), each drawn by a stable hash from the shapes of Chicago's 57,927
households in the June 1870 census (data/context/1871/households_1870.json, counts only, from the
IPUMS full count by tools/ipums_1870_households.py): a head, a spouse or none, children, relatives,
boarders, servants. Reconstructed: who lived in which house is not recorded anywhere we can read.
"""
from __future__ import annotations

import argparse
import bisect
import copy
import difflib
import hashlib
import json
import math
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_1871_occupancy as O  # noqa: E402  (one numbering for shops and homes)
import residents_1871_where as W  # noqa: E402  (addresses printed without a usable number)
import residents_1871_work as K  # noqa: E402  (the firms the callings name, and where they were)

ROOT = Path(__file__).resolve().parent.parent
CONTEXT = ROOT / "data" / "context" / "1871.json"
HOUSING = ROOT / "data" / "context" / "1871" / "housing_count.json"
OCCUPANCY = ROOT / "data" / "context" / "1871" / "occupancy.json"
EXTRACT = ROOT / "docs" / "RESEARCH" / "residents-1871-4014" / "residents_listings.json"
OUT = ROOT / "data" / "context" / "1871" / "residents.json"
SOURCE = "edwards_chicago_directory_1871"
LIBERTY = "L-1871-residents-4014"
TICKET = "T-4014"
# The alphabetical directory in the Internet Archive's djvu.txt: from "A" to the classified list.
ALPHA = (9417, 272000)
CLASSIFIED_FROM = 259000   # the classified business list (read by tools/build_1871_occupancy.py) begins about here
HEAD = re.compile(r"^[A-Z][a-zA-Z'\-]{1,20}\s{1,3}[A-Z.(&]")
RES = re.compile(r"(?:^|[\s,.])r\.\s*(?P<rest>.*)$")
GRADES = {
    "a": ("inferred", "At the printed number: the street's numbers are fitted through the book's own anchors"),
    "r": ("reconstructed", "At the printed number: the street is numbered from its origin at the rate the anchored streets share"),
    "s": ("reconstructed", "On the printed street; the number falls in a gap between the homes the city draws there, so the nearest home"),
    "o": ("reconstructed", "Next door on the same side: the printed number already holds its families' share of names"),
    "g": ("reconstructed", "At the printed number as read through the OCR's look-alike glyphs (a 6 read as 'ti', an 8 as 'S'), on the street's numbers"),
    "c": ("inferred", "At the corner the book prints: the drawn home nearest the crossing, on the side it names"),
    "b": ("reconstructed", "On the block the book prints (between its two cross streets), on the side it names; which house on the block is not printed"),
    "n": ("reconstructed", "Near the cross street the book prints ('nr.'), on the side it names; how near is not printed"),
    "t": ("reconstructed", "On the printed street, which the book gives no number or one the OCR cannot read: a home there with room, by a seeded draw"),
}
CORNER_M, NEAR_X_M = 40.0, 120.0
# An unnumbered line is often a garbled one: its name must read as a person's (a surname, then given
# names or initials), not a firm's ('Lead Co') or OCR debris ('CS Fiber Gconie').
PERSON = re.compile(r"^[A-Z][A-Za-z'\-]*[a-z][A-Za-z'\-]*(?: (?!Co\b|Bros\b|Sons?\b)[A-Z][A-Za-z'.]*)+\.?$")
HEADS_PER_FAMILY = 2.5      # Edwards lists every grown person in work: lodgers, grown sons and daughters included
LODGING_HEADS = {"hotel": 60, "boarding": 20}
NEAR_M = {"a": 45.0, "r": 90.0}
NEXT_DOOR_M = 90.0
GAP_M = 150.0


# ---------------------------------------------------------------------------
# EXTRACTION (needs the OCR text).

def pages(lines):
    """Printed page per OCR line: the lone page numbers that climb at a page's pace, interpolated."""
    cand = [(i, int(lines[i])) for i in range(*ALPHA) if re.fullmatch(r"\s*\d{2,4}\s*", lines[i])]
    best = []     # longest chain whose lines advance 150-420 to a page
    for k, (i, p) in enumerate(cand):
        chain = [(i, p)]
        for j, q in cand[k + 1:]:
            li, lp = chain[-1]
            if q > lp and 150 * (q - lp) <= j - li <= 420 * (q - lp):
                chain.append((j, q))
        if len(chain) > len(best):
            best = chain
        if len(best) > len(cand) - k:
            break
    xs = [c[0] for c in best]
    ys = [c[1] for c in best]

    def at(i):
        k = bisect.bisect_right(xs, i)
        if k == 0:
            k = 1
        if k >= len(xs):
            k = len(xs) - 1
        x0, x1, y0, y1 = xs[k - 1], xs[k], ys[k - 1], ys[k]
        return round(y0 + (y1 - y0) * (i - x0) / (x1 - x0))
    return at, len(best)


def entries(lines):
    out, cur = [], None
    for i in range(*ALPHA):
        s = lines[i].rstrip()
        if not s.strip():
            continue
        if HEAD.match(s) and not re.match(r"^(W|N|S|E)\.\s", s):
            if cur:
                out.append(cur)
            cur = [i, s]
        elif cur:
            cur[1] += " " + s.strip()
    if cur:
        out.append(cur)
    return out


OCR_LETTERS = [(r"\bC[4J](?=[a-z])", "G"), (r"(?<=[a-z])1(?=[a-z])", "l"), (r"\bIl(?=[aeiou])", "H"),
               (r"(?<=[a-z])0(?=[a-z])", "o"), (r"(?<=[A-Za-z])[4](?=[a-z])", "a")]


LETTER_PAIRS = [("li", "h"), ("rn", "m"), ("ii", "u"), ("vv", "w"), ("cl", "d"), ("tl", "d"), ("in", "m"), ("ni", "m"),
                ("c", "e"), ("e", "c"), ("o", "a"), ("a", "o"), ("l", "i"), ("i", "l"), ("u", "n"), ("n", "u")]


def given_fixer(names):
    """Given names the OCR misread, put right against the book's own commonest given names."""
    import difflib
    words = Counter(w for n in names for w in n.split()[1:] if re.fullmatch(r"[A-Z][a-z]{2,}", w))
    common = sorted(w for w, c in words.items() if c >= 25)
    fixed = {}

    def fix(w):
        if w in fixed:
            return fixed[w]
        v = w
        for x, y in OCR_LETTERS:
            v = re.sub(x, y, v)
        if re.fullmatch(r"[A-Z][a-z]{3,}", v):
            seen = words.get(v, 0)
            # The OCR's commonest pair misreadings first (Tliomas, Wiliiam): only into a name the book
            # prints at least ten times as often.
            pair = next((t for t in (v[0] + v[1:].replace(x, y) for x, y in LETTER_PAIRS)
                         if t != v and words.get(t, 0) >= 25 and words.get(t, 0) > 10 * seen), None)
            if pair:
                v = pair
            elif seen < 5:
                m = difflib.get_close_matches(v, common, n=1, cutoff=0.86)
                if m:
                    v = m[0]
        fixed[w] = v
        return v
    return fix


def split_name(before):
    """'Butler William C. messenger, A. M. U. Ex. Co' -> ('Butler William C.', 'messenger, A. M. U. Ex. Co'):
    the surname, then the given names and initials (capitalised words), up to the first word that is not one."""
    words = re.sub(r"\s+", " ", before).split(" ")
    k = 1
    while k < len(words) and re.fullmatch(r"(?:[A-Z][a-zA-Z'\-]*\.?|[A-Z]\.[A-Z]?\.?|Mrs\.|Jr\.|Sr\.),?", words[k]):
        k += 1
        if words[k - 1].endswith(","):
            break
    name = " ".join(words[:k]).strip(" ,")
    what = " ".join(words[k:]).strip(" ,.")
    return name, what[:60]


DIGIT_LIKE = str.maketrans({"l": "1", "I": "1", "i": "1", "|": "1", "O": "0", "o": "0"})


def fix_number(rest):
    """A house number the OCR read with a letter in it ('l61 W. Van Buren', '1O4 Clark'): the letters that
    stand for digits, put back, only where the rest of the number is digits."""
    m = re.match(r"([0-9lIi|Oo]{1,4})(?=\s)", rest)
    if m and re.search(r"\d", m.group(1)) and not re.fullmatch(r"[A-Za-z]+", m.group(1)):
        return m.group(1).translate(DIGIT_LIKE) + rest[m.end():]
    return rest


def extract(ocr):
    raw = Path(ocr).read_bytes()
    sha = hashlib.sha256(raw).hexdigest()
    lines = raw.decode("utf-8", errors="replace").split("\n")
    page_at, anchors = pages(lines)
    rows = []
    for line, text in entries(lines):
        t = O.fix_ocr(re.sub(r"\s+", " ", text))
        t = re.sub(r"(\w)- (\w)", r"\1\2", t)
        m = RES.search(t)
        if not m:
            continue
        name, what = split_name(t[: m.start()].strip(" ,."))
        rest = m.group("rest").strip()
        rear = bool(re.match(r"rear", rest))
        rest = re.sub(r"^rear\s*", "", rest)
        a = O.ADDR.match(fix_number(rest))
        street = num = ""
        if a:
            num = int(a.group("num"))
            street = f"{(a.group('pre') or '').strip(' .')}|{a.group('base')}|{(a.group('typ') or '').strip('.')}"
        rows.append({"line": line + 1, "page": page_at(line), "name": name, "what": what, "street": street,
                     "num": num, "rear": rear, "raw": "" if a else rest[:64]})
    fix = given_fixer([r["name"] for r in rows])
    for r in rows:
        w = r["name"].split()
        r["name"] = " ".join(w[:1] + [fix(x) for x in w[1:]])
    firms = K.firm_lines(((ln, t) for ln, t in entries(lines) if ln < CLASSIFIED_FROM), O.fix_ocr, O.ADDR, RES.search)
    return rows, sha, anchors, firms


def write_extraction(rows, sha, firms=()):
    EXTRACT.parent.mkdir(parents=True, exist_ok=True)
    cols = ("name", "what", "street", "num", "rear", "raw", "page", "line")
    ex = {
        "_doc": "T-4014. Every residence the alphabetical directory of Edwards' Annual Directory of Chicago, 1871 prints, "
                "as tools/build_1871_residents.py --ocr reads it from the Internet Archive's OCR text "
                "(edwardsannualdir141871chic_djvu.txt). Kept so --build and --check run without the 7.7 MB text; not "
                "published. Names as the OCR reads them, given names put right against the book's commonest; `street` "
                "is 'prefix|street as printed|type'; `raw` keeps an address printed without a number; `page` is the "
                "printed page (+-1), `line` the djvu.txt line.",
        "source_id": SOURCE,
        "ocr_sha256": sha,
        "columns": list(cols),
        "rows": [[r[c] if c != "rear" else int(r[c]) for c in cols] for r in rows],
        "firm_columns": ["name", "num", "prefix", "street", "type", "line"],
        "firms": [["|".join(f[0])] + list(f[1:]) for f in firms],
    }
    s = json.dumps(ex, ensure_ascii=False, separators=(",", ":"))
    EXTRACT.write_text(s.replace('"rows":[[', '"rows":[\n[').replace('"firms":[[', '"firms":[\n[').replace("],[", "],\n[") + "\n")


# ---------------------------------------------------------------------------
# PLACEMENT.

# The directory's own abbreviations (its "Explanation of Abbreviations"), spelled out on the card.
ABBREV = {"lab": "laborer", "elk": "clerk", "bkpr": "bookkeeper", "carp": "carpenter", "wid": "widow of", "mer": "merchant",
          "com": "commission", "agt": "agent", "agts": "agents", "dlr": "dealer", "dlrs": "dealers", "mnfr": "manufacturer",
          "mnfrs": "manufacturers", "mkr": "maker", "trav": "traveling", "propr": "proprietor", "tmstr": "teamster",
          "blksmith": "blacksmith", "blksmth": "blacksmith", "shoemkr": "shoemaker", "cabinetmkr": "cabinetmaker",
          "wagonmkr": "wagonmaker", "harnessmkr": "harnessmaker", "dressmkr": "dressmaker", "cigarmkr": "cigarmaker",
          "watchmkr": "watchmaker", "boilermkr": "boilermaker", "bricklyr": "bricklayer", "mach": "machinist",
          "eng": "engineer", "engr": "engineer", "supt": "superintendent", "treas": "treasurer", "sec": "secretary",
          "pres": "president", "asst": "assistant", "mngr": "manager", "physn": "physician", "drugst": "druggist",
          "tchr": "teacher", "upholst": "upholsterer", "pntr": "painter", "plstr": "plasterer", "tinsmth": "tinsmith",
          "dept": "department", "insp": "inspector", "furn": "furniture", "gro": "grocer", "groc": "grocer",
          "mess": "messenger", "salesm": "salesman", "sta": "station", "ins": "insurance", "bds": "boards"}


def calling(what):
    """'elk. C. B. Sawyer & Co' -> 'clerk, C. B. Sawyer & Co' (as the directory's key spells it)."""
    out = []
    for w in what.split(" "):
        k = w.lower().strip(".,")
        if k in ABBREV:
            out.append(ABBREV[k] + ("," if w.endswith(",") else ""))
        else:
            out.append(w)
    return " ".join(out)

def load_extraction():
    ex = json.loads(EXTRACT.read_text())
    cols = ex["columns"]
    return ex, [dict(zip(cols, r)) for r in ex["rows"]]


def homes_of(ctx):
    """Building id -> named grown people it can hold, from tools/count_1871_housing.py's families."""
    import count_1871_housing as H
    occ, by_sources = {}, set()
    if OCCUPANCY.exists():
        d = json.loads(OCCUPANCY.read_text())
        trades = list((d.get("trades") or {}).keys())
        alpha = set(d.get("alphabetical") or {})
        for row in d.get("fillers", []):
            occ[row[0]] = trades[row[1]] if isinstance(row[1], int) and 0 <= row[1] < len(trades) else None
            # T-4196: a building set on its block face by its sources, against the street's numbering,
            # takes no residence by number: its card would print two addresses that disagree.
            if any(str(i) in alpha for i in row[3]):
                by_sources.add(row[0])
    ten = {}
    if HOUSING.exists():
        hc = json.loads(HOUSING.read_text())
        ten = {r[0]: r[1] for r in hc.get("tenements", [])}
    cap = {}
    rivers, south = H.load_rivers(), H.SouthWards()
    for b in ctx["buildings"]:
        kit = b["kit"]
        if b["id"] in by_sources:
            continue
        lodge = occ.get(b["id"])
        if lodge in LODGING_HEADS:
            cap[b["id"]] = LODGING_HEADS[lodge]
            continue
        dw, fam = 0, 0
        if kit in H.DWELLING or kit in H.DOWNTOWN:
            div = H.division_of(rivers, b["e"], b["n"])
            dw, fam = H.dwellings_of(kit, b["district"], div, south.ward(b["e"], b["n"]) if div == "South" else None)
        if not dw:
            continue
        fam = ten.get(b["id"], dw * fam)
        cap[b["id"]] = max(2, round(fam * HEADS_PER_FAMILY))
        FAMILIES[b["id"]] = fam
    return cap


ID_PREFIX = "context1871_"


def short(fid):
    """Building ids are written without the prefix every one of them carries (the file's `id_prefix`)."""
    assert fid.startswith(ID_PREFIX), fid
    return fid[len(ID_PREFIX):]


FAMILIES = {}   # home id -> families its form holds (count_1871_housing's rule), filled by homes_of
HOUSEHOLDS_1870 = ROOT / "data" / "context" / "1871" / "households_1870.json"
SHAPE_FIELDS = ["head_sex", "spouse", "children_under_15", "children_15_up", "other_relatives", "boarders", "servants", "others"]


def h01(*parts):
    return int(hashlib.sha256("|".join(map(str, parts)).encode()).hexdigest()[:12], 16) / float(1 << 48)


def households(cap):
    """Every home's families, each drawn from the shapes of Chicago's 1870 households (counts only;
    data/context/1871/households_1870.json): by a stable hash of the house, so a rebuild draws the same.
    Hotels and boarding houses are left to their keepers and boarders."""
    if not HOUSEHOLDS_1870.exists():
        return None
    doc = json.loads(HOUSEHOLDS_1870.read_text())
    shapes = [(json.loads(k), v) for k, v in doc["shapes"].items() if k != "other"]
    table = [[(1 if d["head_sex"] == "male" else 0) if f == "head_sex" else int(d[f]) for f in SHAPE_FIELDS] for d, _ in shapes]
    cum, tot = [], 0
    for _, v in shapes:
        tot += v
        cum.append(tot)
    homes = []
    for fid in sorted(FAMILIES):
        fam = FAMILIES[fid]
        n = int(fam) + (1 if h01(fid, "families") < fam - int(fam) else 0)
        drawn = [bisect.bisect_right(cum, h01(fid, "shape", k) * tot) for k in range(max(1, n))]
        homes.append([short(fid)] + [min(x, len(table) - 1) for x in drawn])
    people = sum(1 + t[1] + sum(t[2:]) for row in homes for t in (table[i] for i in row[1:]))
    return {"source_id": doc["source_id"], "sample": doc.get("sample"), "households_1870": doc["households"],
            "shape_fields": SHAPE_FIELDS, "shapes": table, "homes": homes,
            "stats": {"homes": len(homes), "families": sum(len(r) - 1 for r in homes), "people": people}}


TITLES = {"Mrs", "Jr", "Sr", "Rev", "Dr", "Capt", "Col", "Gen", "Hon", "Prof", "Esq", "Lieut", "Maj"}


def clean_name(name):
    """The line's comma before the calling, read by the OCR as a full stop ("Allen William."): dropped,
    unless the word is a title the book abbreviates ("Mrs.", "Jr.")."""
    m = re.search(r"([A-Za-z]{3,})\.$", name)
    return name[:-1] if m and m.group(1) not in TITLES else name


WOMAN = re.compile(r"\bwid\b|\bMiss\b")


def name_pool(rows):
    """{'surnames': [[surname, weight, [male given idx...]]...], 'male': [...], 'female': [...]}.

    Surnames printed three times or more; given names printed with them; a woman's given names
    from the lines the book marks as a widow's or a Miss's."""
    sur, male, female = Counter(), Counter(), Counter()
    by_sur = defaultdict(Counter)
    for r in rows:
        w = r["name"].split()
        if len(w) < 2 or not re.fullmatch(r"[A-Z][a-z']{2,}", w[0]):
            continue
        sur[w[0]] += 1
        g = w[1].rstrip(".")
        if not re.fullmatch(r"[A-Z][a-z]{2,}", g):
            continue
        if WOMAN.search(r["name"] + " " + r["what"]):
            female[g] += 1
        else:
            male[g] += 1
            by_sur[w[0]][g] += 1
    fem = [g for g, n in female.most_common() if n >= 7 and g not in ("Miss", "Mrs") and male[g] < n * 3 and not g.endswith("v")]
    fset = set(fem)
    mal = [g for g, n in male.most_common() if n >= 20 and g not in fset and g not in ("Mrs", "College", "Coal", "Jolm", "Jolin")]
    # An OCR misreading of a commoner name ('Henrv', 'Georire', 'Jolin') goes: a near spelling printed
    # five times as often stands for it.
    mal = [g for g in mal if not any(male[h] >= 5 * male[g] and difflib.SequenceMatcher(None, g, h).ratio() >= 0.66
                                     for h in mal + fem if h != g)]
    mi = {g: i for i, g in enumerate(mal)}
    common = [s for s, n in sur.items() if n >= 3]
    near = defaultdict(list)
    for s in common:
        near[s[:2]].append(s)

    def misread(s):
        return any(sur[h] >= 5 * sur[s] and abs(len(h) - len(s)) <= 1 and difflib.SequenceMatcher(None, s, h).ratio() >= 0.8
                   for h in near[s[:2]] if h != s)
    surnames = []
    for s, n in sorted(sur.items(), key=lambda kv: (-kv[1], kv[0])):
        if n < 3 or misread(s):
            continue
        gs = [mi[g] for g, _ in by_sur[s].most_common() if g in mi][:12]
        surnames.append([s, n, gs])
    return {"surnames": surnames, "male": mal, "female": fem,
            "male_weights": [male[g] for g in mal], "female_weights": [female[g] for g in fem]}


def work_address(what, a):
    """An address in a calling that is a place of work: not a residence that ran into it ('r 311 W.
    Indiana', 'rear 202 Madison'), not a number the OCR glued to debris ('li»2'), not a room in a
    named building ('9 Court House')."""
    before = what[: a.start()]
    if before and not re.search(r"[\s,]$", before):
        return False
    if re.search(r"(?:^|[\s,.])(?:r|rear|res|bds)[.,]?\s*$", before):
        return False
    after = what[a.end():]
    return not re.match(r"\s*(?:House|Hall|Block|Building|blk|Bldg)\b", after) and \
        not re.match(r"(?:House|Hall)\b", a.group("base").split()[-1])


def firm_street(f):
    """A firm line's printed street -> the drawn city's token (empty when it is no street it knows)."""
    tok = O.street_token(f[2], f[3], f[4], O.VOCAB) if f[3] else None
    return tok or ""


def printed_address(w):
    """The address as the book prints it, where it prints no number: 'ws. Halsted, bet. 12th and 14th'."""
    d = O.street_display
    side = f"{w['side']}s. " if w.get("side") else ""
    if w["kind"] == "between":
        return f"{side}{d(w['st'])}, bet. {d(w['a'])} and {d(w['b'])}"
    if w["kind"] == "corner":
        return f"{d(w['st'])}, {w['q'] + '. ' if w.get('q') else ''}cor. {d(w['x'])}"
    if w["kind"] == "near":
        return f"{side}{d(w['st'])}, nr. {d(w['x'])}"
    return f"{side}{d(w['st'])}"


def build(ex, rows, ctx, walls_doc, fronts, occ_ex):
    O.VOCAB.clear()
    O.VOCAB.update(O.geometry_key(s["name"])[1] for s in ctx["streets"] if s.get("name"))
    # One street fitting for shops and homes: the streets the occupancy's listings and these residences
    # print are grouped and numbered exactly as tools/build_1871_occupancy.py does it.
    used = Counter()
    for st in occ_ex["listings"]["st"]:
        p, b, _ = st.split("|")
        used[(p, b)] += 1
    tokens = []
    for r in rows:
        tok = None
        if r["street"]:
            pre, base, typ = r["street"].split("|")
            tok = O.street_token(pre, base, typ, O.VOCAB)
        tokens.append(tok)
        if tok:
            p, b, _ = tok.split("|")
            used[(p, b)] += 1
    groups = O.street_groups(ctx, used)
    index = defaultdict(list)
    for k in groups:
        index[k.split("|")[1]].append(k)
    models, _ = O.fit_numbering(groups, occ_ex, fronts, index, {})
    B = ctx["buildings"]
    cap = homes_of(ctx)
    front = O.fronting(B, walls_doc.get("rows", {}), groups)
    by_group = defaultdict(list)
    for b in B:
        key, t, side, kit = front[b["id"]]
        if key and b["id"] in cap:
            by_group[key].append((t, side, b["id"]))
    for v in by_group.values():
        v.sort()

    held = Counter()
    placed = []          # (row index, building id, grade)
    why = Counter()

    def nearest(rows_, t, side, tol, room):
        lo = bisect.bisect_left(rows_, (t - tol, "", ""))
        hi = bisect.bisect_right(rows_, (t + tol, "~", "~"))
        cands = sorted((abs(ft - t), fid) for ft, fs, fid in rows_[lo:hi] if not side or fs == side)
        for d, fid in cands:
            if not room or held[fid] < cap[fid]:
                return fid
        return None

    for i, r in enumerate(rows):
        tok = tokens[i]
        if not r["num"]:
            continue
        key = O.resolve(tok, groups, index) if tok else None
        if not key:
            why["street_not_drawn"] += 1
            continue
        m, g = models[key], groups[key]
        homes = by_group.get(key, [])
        if not m.get("tier") or not homes:
            why["street_not_numbered" if not m.get("tier") else "street_without_homes"] += 1
            continue
        t = m["origin_t"] + m["dir"] * O.number_at(m, r["num"])
        side = None
        if m.get("odd"):
            sides = ("n", "s") if g["ew"] else ("e", "w")
            other = sides[1] if m["odd"] == sides[0] else sides[0]
            side = m["odd"] if r["num"] % 2 == 1 else other
        grade = "r" if m["tier"] == "rate" else "a"
        if not g["t0"] - 30 <= t <= g["t1"] + 30:
            why["number_beyond_drawn_street"] += 1
            continue
        fid = nearest(homes, t, side, NEAR_M[grade], False)
        if fid and held[fid] >= cap[fid]:
            fid, grade = nearest(homes, t, side, NEXT_DOOR_M, True), "o"
            if not fid:
                why["block_full"] += 1
                continue
        if not fid:
            fid, grade = nearest(homes, t, side, GAP_M, True), "s"
            if not fid:
                why["no_home_near_number"] += 1
                continue
        held[fid] += 1
        placed.append((i, fid, grade))
        why["placed_" + grade] += 1

    # Step 2: the residences printed without a usable number (W.where reads them).
    cache = {}
    printed = {}

    def make(pre, base, typ):
        return O.street_token(pre, base, typ, O.VOCAB)

    def candidates(tok):
        """The drawn streets a printed name could be, its prefix and type kept where they choose."""
        k = O.resolve(tok, groups, index)
        if k:
            return [k]
        p, b, t = tok.split("|")
        ks = sorted(index.get(b, []))
        return [k for k in ks if k.split("|")[0] == p] or ks if p else ks

    def side_of(g, letter):
        return letter if letter in (("n", "s") if g["ew"] else ("e", "w")) else None

    def spread(homes, side, seed):
        cands = [h for h in homes if (not side or h[1] == side) and held[h[2]] < cap[h[2]]]
        if not cands and side:
            cands = [h for h in homes if held[h[2]] < cap[h[2]]]
        return cands[int(h01("street", seed) * len(cands))][2] if cands else None

    for i, r in enumerate(rows):
        if r["num"]:
            continue
        if not PERSON.match(r["name"]):
            why["unnumbered_name_unread"] += 1
            continue
        w = W.where(r["raw"], make)
        if not w or w["kind"] == "named":
            why["unnumbered_" + ("named_building" if w else "unread")] += 1
            continue
        kind = w["kind"]
        key = O.resolve(w["st"], groups, index)
        crosses = []
        if kind in ("between", "corner", "near"):
            # A cross street names its street for us: of the drawn streets the two printed names could be
            # (Wood is S. Wood and N. Wood), the pair that meets.
            for k1 in ([key] if key else candidates(w["st"])):
                ts = []
                for o in ([w["a"], w["b"]] if kind == "between" else [w["x"]]):
                    for k2 in candidates(o):
                        p = O.crossing(groups[k1], groups[k2], cache) if k2 != k1 else None
                        if p:
                            ts.append(O.chain(groups[k1], p))
                            break
                if len(ts) > len(crosses):
                    key, crosses = k1, ts
        if not key or not by_group.get(key):
            why["unnumbered_street_not_drawn" if not key else "unnumbered_street_without_homes"] += 1
            continue
        g, homes = groups[key], by_group[key]
        side = side_of(g, w.get("side", ""))
        t = tol = grade = fid = None
        num = 0
        if kind == "glyph":
            m = models[key]
            if m.get("tier"):
                tt = m["origin_t"] + m["dir"] * O.number_at(m, w["num"])
                if not g["t0"] - 30 <= tt <= g["t1"] + 30:
                    why["unnumbered_number_beyond_drawn_street"] += 1
                    continue
                if True:
                    t, tol, grade, num = tt, NEXT_DOOR_M, "g", w["num"]
                    if m.get("odd"):
                        sides = ("n", "s") if g["ew"] else ("e", "w")
                        side = m["odd"] if num % 2 == 1 else (sides[1] if m["odd"] == sides[0] else sides[0])
        elif kind in ("between", "corner", "near"):
            ts = crosses
            if kind == "between" and len(ts) == 2:
                t, tol, grade = (ts[0] + ts[1]) / 2, abs(ts[0] - ts[1]) / 2 + 10, "b"
            elif ts:
                t = ts[0]
                tol, grade = (CORNER_M, "c") if kind == "corner" else (NEAR_X_M, "n")
                if kind == "corner" and w.get("q"):
                    side = side_of(g, w["q"][0] if g["ew"] else w["q"][1]) or side
            else:
                w = {"kind": "street", "st": w["st"], "side": w.get("side", "")}
        if t is not None:
            fid = nearest(homes, t, side, tol, True) or nearest(homes, t, None, tol, True)
            if not fid and grade == "c":
                fid, grade = nearest(homes, t, side, NEAR_X_M, True) or nearest(homes, t, None, NEAR_X_M, True), "n"
        if not fid:
            fid, grade, num = spread(homes, side, r["line"]), "t", 0
            w = {"kind": "street", "st": w["st"], "side": w.get("side", "")}
        if not fid:
            why["unnumbered_street_full"] += 1
            continue
        tokens[i] = w["st"]
        r["num"] = num
        if not num:
            printed[i] = printed_address(w)
        held[fid] += 1
        placed.append((i, fid, grade))
        why["placed_" + grade] += 1

    # Step 3: where the placed people worked. A calling that prints its own address ('druggist, 280
    # Clark') or names a firm whose own line prints one ('teamster, Hibbard & Spencer' -> 'Hibbard &
    # Spencer, hardware, 92 Lake') is set at that number, on the nearest building of any kind.
    firms = [(tuple(f[0].split("|")),) + tuple(f[1:5]) for f in ex.get("firms", [])]
    L = occ_ex["listings"]
    for j in range(len(L["name"])):
        nm = K.NAME_HEAD.match(L["name"][j] or "")
        k = K.key(nm.group(1)) if nm else ()
        if len(k) >= 2 and L["n1"][j]:
            p_, b_, t_ = L["st"][j].split("|")
            firms.append((k, L["n1"][j], p_, b_, t_))
    ix = K.Index([(f[0], f[1], firm_street(f)) for f in firms])
    anyb = defaultdict(list)
    for b in B:
        key, t, side, kit = front[b["id"]]
        if key:
            anyb[key].append((t, side, b["id"]))
    for v in anyb.values():
        v.sort()
    works = {}
    for i, fid, grade in placed:
        r = rows[i]
        what = r["what"]
        # The calling is printed in lower case, then the firm: 'painter. Garland, Holmes & Co'.
        m = re.match(r"^[a-z][^,.]{1,40}?[,.]\s*(?:with\s+)?([A-Z(].+)$", what)
        emp = m.group(1).strip(" .") if m else ""
        a = next((x for x in O.ADDR.finditer(what) if work_address(what, x)), None)
        firm = None
        if a:
            num, tok, how = int(a.group("num")), O.street_token(a.group("pre"), a.group("base"), a.group("typ"), O.VOCAB), "own"
        elif emp:
            hit = ix.find(emp)
            if not hit:
                why["work_firm_not_found"] += 1
                continue
            (num, tok), how = hit[0], hit[1]
            firm = re.sub(K.AMP, "&", emp).replace(" & ", " & ")
        else:
            continue
        key = O.resolve(tok, groups, index) if tok else None
        mdl = models.get(key) if key else None
        if not mdl or not mdl.get("tier") or not anyb.get(key):
            why["work_street_not_numbered"] += 1
            continue
        g = groups[key]
        t = mdl["origin_t"] + mdl["dir"] * O.number_at(mdl, num)
        if not g["t0"] - 30 <= t <= g["t1"] + 30:
            why["work_beyond_drawn_street"] += 1
            continue
        side = None
        if mdl.get("odd"):
            sides = ("n", "s") if g["ew"] else ("e", "w")
            side = mdl["odd"] if num % 2 == 1 else (sides[1] if mdl["odd"] == sides[0] else sides[0])
        lo = bisect.bisect_left(anyb[key], (t - NEAR_M["r"], "", ""))
        hi = bisect.bisect_right(anyb[key], (t + NEAR_M["r"], "~", "~"))
        cands = sorted((abs(bt - t), bid) for bt, bs, bid in anyb[key][lo:hi] if not side or bs == side)
        if not cands:
            why["work_no_building_near_number"] += 1
            continue
        works[i] = (cands[0][1], firm or "", f"{num} {O.street_display(tok)}", "a" if mdl["tier"] != "rate" else "r", how)
        why["work_" + how] += 1

    # The document: people (placed only), each house's people.
    names = {}
    streets = sorted({tokens[i] for i, _, _ in placed})
    sidx = {s: k for k, s in enumerate(streets)}
    people, houses = [], defaultdict(list)
    for i, fid, grade in placed:
        r = rows[i]
        houses[fid].append(len(people))
        people.append([clean_name(r["name"]), calling(r["what"]), sidx[tokens[i]], r["num"], r["rear"], r["page"], r["line"], grade])
    hrows = [[short(fid), houses[fid]] for fid in sorted(houses)]
    where_printed = {str(k): printed[i] for k, (i, _, _) in enumerate(placed) if i in printed}
    work_rows = {str(k): [short(works[i][0])] + list(works[i][1:4]) for k, (i, _, _) in enumerate(placed) if i in works}
    total_cap = sum(cap.values())
    doc = {
        "_doc": DOC,
        "kind": "residents_1871",
        "ticket": TICKET,
        "liberty": LIBERTY,
        "source_id": SOURCE,
        "generated_by": "tools/build_1871_residents.py",
        "extraction": str(EXTRACT.relative_to(ROOT)),
        "ocr_sha256": ex["ocr_sha256"],
        "grades": {k: {"confidence": v[0], "placement": v[1]} for k, v in GRADES.items()},
        "id_prefix": ID_PREFIX,
        "street_names": [O.street_display(s) for s in streets],
        "person_columns": ["name", "calling", "street", "number", "rear", "page", "line", "grade"],
        "people": people,
        "printed": where_printed,
        "work_columns": ["building", "firm", "address", "grade"],
        "works": work_rows,
        "houses": hrows,
        "households": households(cap),
        "name_pool": name_pool(rows),
        "stats": {
            "residences_printed": len(rows),
            "placed": len(people),
            "by_outcome": dict(sorted(why.items())),
            "homes_with_names": len(hrows),
            "homes": len(cap),
            "named_places_in_homes": total_cap,
        },
    }
    return doc


DOC = ("T-4014. The 1871 city's people at home: each residence Edwards' 1871 alphabetical directory prints, set in "
       "the drawn home its printed number lands on. `people` rows follow `person_columns`; `street` indexes "
       "`street_names`; `grade` keys `grades`. `houses` lists, per building, its people. Names are attested; which "
       "drawn house is at best inferred (docs/LIBERTIES.md L-1871-residents-4014). No census record is used.")


def dumps(doc):
    s = json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
    return s.replace('"people":[[', '"people":[\n[').replace("],[", "],\n[") + "\n"


def make():
    ex, rows = load_extraction()
    occ_ex, ctx, walls, fronts = O.load_inputs()
    return dumps(build(ex, rows, ctx, walls, fronts, occ_ex))


def verify(text, ctx, cap=None):
    errs = []
    try:
        doc = json.loads(text)
    except ValueError:
        return ["does not parse"]
    if doc.get("source_id") != SOURCE:
        errs.append(f"source {doc.get('source_id')!r} is not {SOURCE}")
    ids = {b["id"] for b in ctx["buildings"]}
    cap = cap if cap is not None else homes_of(ctx)
    people = doc.get("people", [])
    seen = set()
    pre = doc.get("id_prefix", "")
    for fid, idx in doc.get("houses", []):
        fid = pre + fid
        if fid not in ids:
            errs.append(f"{fid}: not a building of the 1871 city")
            continue
        if fid not in cap:
            errs.append(f"{fid}: not a home")
            continue
        if len(idx) > cap[fid]:
            errs.append(f"{fid}: {len(idx)} named people in a home for {cap[fid]}")
        for k in idx:
            if k in seen:
                errs.append(f"person {k} in two homes")
            seen.add(k)
    for k, p in enumerate(people):
        if not p[0] or not isinstance(p[6], int) or p[6] <= 0:
            errs.append(f"person {k}: no name or no line")
        if p[7] not in GRADES:
            errs.append(f"person {k}: grade {p[7]!r}")
    if len(seen) != len(people):
        errs.append(f"{len(people) - len(seen)} people in no home")
    for k, w in (doc.get("works") or {}).items():
        if not k.isdigit() or int(k) >= len(people):
            errs.append(f"a workplace for person {k!r}, who is not in the file")
        elif pre + w[0] not in ids:
            errs.append(f"person {k}: works in {pre + w[0]}, not a building of the 1871 city")
        elif w[3] not in ("a", "r"):
            errs.append(f"person {k}: workplace grade {w[3]!r}")
    for k, where in (doc.get("printed") or {}).items():
        if not k.isdigit() or int(k) >= len(people) or not where:
            errs.append(f"printed address for person {k!r}, who is not in the file")
        elif people[int(k)][3] or people[int(k)][7] not in ("b", "c", "n", "t"):
            errs.append(f"person {k}: a printed address beside a number")
    hh = doc.get("households")
    if hh:
        if hh.get("source_id") != "ipums_usa_full_count_1870":
            errs.append(f"households drawn from {hh.get('source_id')!r}")
        n = len(hh.get("shapes", []))
        for row in hh.get("homes", []):
            if pre + row[0] not in cap:
                errs.append(f"{pre + row[0]}: a household in a building that is no home")
                break
            if len(row) < 2 or any(not isinstance(i, int) or not 0 <= i < n for i in row[1:]):
                errs.append(f"{row[0]}: a family with no 1870 shape")
                break
    return errs


def check():
    ctx = json.loads(CONTEXT.read_text())
    committed = OUT.read_text()
    errs = verify(committed, ctx)
    if make() != committed:
        errs.append("residents.json is not what --build writes from the committed extraction (stale or edited)")
    if errs:
        print("RESIDENTS FAIL —", "; ".join(errs[:12]))
        return 1
    s = json.loads(committed)["stats"]
    print(f"RESIDENTS PASS — {s['placed']} of {s['residences_printed']} printed residences at home in "
          f"{s['homes_with_names']} houses; {json.dumps(s['by_outcome'])}")
    return 0


def self_test():
    ctx = json.loads(CONTEXT.read_text())
    cap = homes_of(ctx)
    good = OUT.read_text()
    d = json.loads(good)
    fails = 0

    def expect(label, text, want):
        nonlocal fails
        errs = verify(text, ctx, cap)
        ok = bool(errs) == want
        print(f"   self-test | {'ok  ' if ok else 'FAIL'} {label}: {'refused — ' + errs[0] if errs else 'passes'}")
        fails += 0 if ok else 1
    expect("the committed output", good, False)
    d2 = copy.deepcopy(d); d2["source_id"] = "census_1870_named"
    expect("an invented source", json.dumps(d2), True)
    d2 = copy.deepcopy(d); d2["houses"][0][0] = "nowhere"
    expect("a person set in a building the city does not have", json.dumps(d2), True)
    shop = next(b["id"] for b in ctx["buildings"] if b["id"] not in cap)[len(ID_PREFIX):]
    d2 = copy.deepcopy(d); d2["houses"][0][0] = shop
    expect("a person set in a building that is no home", json.dumps(d2), True)
    d2 = copy.deepcopy(d); d2["people"][0][6] = 0
    expect("a person without their line", json.dumps(d2), True)
    d2 = copy.deepcopy(d)
    h = d2["houses"][0]
    h[1] = h[1] + [p for x in d2["houses"][1:] for p in x[1]][: cap[ID_PREFIX + h[0]] + 1]
    expect("a house holding more names than its families", json.dumps(d2), True)
    if d.get("works"):
        d2 = copy.deepcopy(d); k = next(iter(d2["works"])); d2["works"][k][0] = "nowhere"
        expect("a workplace the city does not have", json.dumps(d2), True)
    if d.get("printed"):
        k = next(i for i, p in enumerate(d["people"]) if p[3])
        d2 = copy.deepcopy(d); d2["printed"][str(k)] = "Halsted, bet. 12th and 14th"
        expect("a printed address beside a number", json.dumps(d2), True)
    if d.get("households"):
        d2 = copy.deepcopy(d); d2["households"]["homes"][0][0] = shop
        expect("a household in a building that is no home", json.dumps(d2), True)
        d2 = copy.deepcopy(d); d2["households"]["source_id"] = "census_1870_records"
        expect("households drawn from anything but the 1870 counts", json.dumps(d2), True)
    damaged = good[: len(good) // 2]
    expect("a truncated file", damaged, True)
    print("RESIDENTS SELF-TEST", "PASS" if not fails else "FAIL")
    return 1 if fails else 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ocr")
    ap.add_argument("--build", action="store_true")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.check:
        return check()
    if a.self_test:
        return self_test()
    if a.ocr:
        rows, sha, anchors, firms = extract(a.ocr)
        write_extraction(rows, sha, firms)
        print(f"wrote {EXTRACT.relative_to(ROOT)}: {len(rows)} residences ({anchors} page numbers read)")
    elif not a.build:
        ap.error("--ocr <djvu.txt>, --build, --check or --self-test")
    OUT.write_text(make())
    s = json.loads(OUT.read_text())["stats"]
    print(f"wrote {OUT.relative_to(ROOT)}: {s['placed']} placed in {s['homes_with_names']} homes; {json.dumps(s['by_outcome'])}")
    return check()


if __name__ == "__main__":
    sys.exit(main())
