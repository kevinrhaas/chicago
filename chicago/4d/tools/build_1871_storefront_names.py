#!/usr/bin/env python3
"""T-4120 (Kevin, 2026-12-09): "Business names still many are generic Saloon ... I would think many
would have a proprietor or clever name from history authentically, so can you do a sweep of generic
business names and improve them?"

    python3 tools/build_1871_storefront_names.py            # write data/context/1871/storefront_names.json
    python3 tools/build_1871_storefront_names.py --check    # the committed file is what the inputs give
    python3 tools/build_1871_storefront_names.py --self-test

The 1871 shop signs (renderers/web/js/city-signs-1871.js) letter a front with the firm Edwards' 1871
directory lists at its number (directory_fronts.json, T-3803); a front no listed number reaches got a
trade of its street drawn by weight, so a downtown walk read SALOON, SALOON, BAKING POWDER. Two more
of the book's own readings name the proprietors of many of those fronts, and this file hands them to
the signs. Nothing here is new research: both read the committed extraction of the classified list
(data/context/1871/occupancy_listings.json, T-4007), so the file reproduces without the OCR text.

  face_firms   A classified listing at a numbered address on one of directory_fronts.json's 74
               faces whose number carries no street-level firm there yet (the T-3803 builder kept
               one firm a number, and only names its own OCR vocabulary passed; T-4007's reading
               of the classified list carries many more). Placed exactly as T-3803 places a firm:
               its face by the calibrated numbering, its place along the face as its number's share
               of the face's span. Listing ATTESTED (page and line); face and place INFERRED.
  row_firms    A shop the T-4007 occupancy puts a classified listing in (kind L: its street's own
               numbering found the building, by that street's tier), off the 74 faces. Listing
               ATTESTED; the building is the occupancy's inference (or reconstruction, by its tier).

Only street businesses are kept (a front, a retail store or a business block: never an office, a
works, a yard or a hotel, which the signs do not letter as a shop), and only names every word of which
the book prints at least twice elsewhere (in the alphabetical directory's residents, T-4014, or the
classified list), so an OCR misreading ("Sauiuel T. Atwater") is left off the board rather than
lettered. The sign's form, colours and the trade's wording stay reconstructed (L-1871-directory-signs).
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CTX = ROOT / "data" / "context" / "1871"
OUT = CTX / "storefront_names.json"
LISTINGS = CTX / "occupancy_listings.json"
OCCUPANCY = CTX / "occupancy.json"
FRONTS = CTX / "directory_fronts.json"
RESIDENTS = CTX / "residents.json"
CITY = ROOT / "data" / "context" / "1871.json"
KIT = CTX / "kit.json"

# The occupancy's trade kinds a shop board names (occupancy.json `trades`: [label, kind]).
SHOP_KINDS = {"front", "retail", "block"}
# occupancy_listings `st` keys of the eight directory_fronts streets -> their faces' directory_street.
FACE_STREETS = {"|lake|": "Lake", "|randolph|": "Randolph", "|washington|": "Washington", "|madison|": "Madison",
                "|clark|": "Clark Street", "S|clark|": "Clark Street", "|lasalle|": "LaSalle Street",
                "|dearborn|": "Dearborn Street", "S|dearborn|": "Dearborn Street", "|state|": "State Street"}
# The board's trade line for a listing, by the occupancy's trade code (the period's own shop words;
# wording reconstructed, L-1871-directory-signs).
TRADE_WORDS = {
    "grocer": "groceries & provisions", "saloon": "saloon", "meat": "meat market", "bakery": "bakery",
    "druggist": "drugs & medicines", "hardware": "hardware & stoves", "books": "books & stationery",
    "jeweler": "watches & jewelry", "milliner": "millinery", "tobacco": "cigars & tobacco",
    "drygoods": "dry goods", "clothing": "clothing", "shoes": "boots & shoes", "tailor": "merchant tailor",
    "confectioner": "confectionery", "restaurant": "restaurant", "bank": "bankers", "barber": "barber",
    "laundry": "laundry", "pawn": "loan office", "auction": "auction & commission",
    "furniture": "furniture", "feed": "flour & feed", "commission": "commission merchants",
    "shop": None,  # "Shop (other trades)": its heading names it (below)
}
SCHEMA = "chicago-1871-storefront-names-v1"


def words(name):
    return [w for w in re.findall(r"[A-Za-z][A-Za-z'\-]*", name) if w.lower() not in ("and", "co", "the", "of", "jr", "sr")]


def vocabulary(residents, listings):
    """Every name word the book prints: residents' names (alphabetical directory) and the classified names."""
    vocab = Counter()
    for p in residents["people"]:
        for w in re.findall(r"[A-Za-z][A-Za-z'\-]{1,}", p[0]):
            vocab[w.lower()] += 1
    for n in listings["listings"]["name"]:
        for w in re.findall(r"[A-Za-z][A-Za-z'\-]{1,}", n or ""):
            vocab[w.lower()] += 1
    return vocab


ABBR = {"chas.", "wm.", "geo.", "jas.", "thos.", "jno.", "bros.", "co.", "jos.", "chs.", "saml.", "benj.", "robt.", "edw.", "fred.", "jr.", "sr.", "st."}


def given_names(residents):
    """First names as the alphabetical directory prints them (surname first, then the given names)."""
    c = Counter()
    for p in residents["people"]:
        parts = p[0].split()
        for w in parts[1:2]:
            if re.fullmatch(r"[A-Z][a-z]{2,}", w) and w not in ("Bros", "Brothers", "Sons", "Son", "Mrs", "Miss"):
                c[w] += 1
    return {w for w, k in c.items() if k >= 4}


def sign_name(raw, vocab, given=frozenset()):
    """The name as a board letters it, or None where the OCR reading is not to be trusted.
    The classified list prints most names given-name first ("H. Abraham") but some as the
    alphabetical directory does, surname first ("Kohn A. H. & Co.", "Andrews Leon"); a board
    reads given-name first, so those are turned round."""
    if not raw:
        return None
    n = re.sub(r"\s+", " ", raw).strip(" ,.;:*")
    n = re.sub(r"\bCo$", "Co.", n)
    n = re.sub(r"&(?=\S)", "& ", re.sub(r"(?<=\S)&", " &", n))
    if re.search(r"(?:\band|&)$", n) or re.search(r"\bI[il][a-z]", n):
        return None  # a name run into the next line, or "Il"/"Ii" read for an H
    for tok in n.split():
        if tok.endswith(".") and len(tok) > 2 and tok.lower() not in ABBR:
            return None  # "Johnti." is a misreading, not an abbreviation
    if re.search(r"\.'|\b(?!Co\b|Mc\b|De\b|Du\b|Le\b|La\b|St\b)[A-Za-z]{2}\b", n):
        return None  # "P. O.'Neill", "Go Old N. & Son": misreadings
    m = re.fullmatch(r"([A-Z](?:'[A-Z])?[a-z'\-]+),? ((?:[A-Z]\. ?)+)(& .*)?", n)
    if m:  # "Kohn A. H. & Co." -> "A. H. Kohn & Co."
        n = f"{m.group(2).strip()} {m.group(1)}" + (f" {m.group(3)}" if m.group(3) else "")
    m = re.fullmatch(r"([A-Z](?:'[A-Z])?[a-z'\-]+) ([A-Z][a-z]+)( [A-Z]\.)?( & .*)?", n)
    if m and m.group(2) in given and m.group(1) not in given:  # "Andrews Leon" -> "Leon Andrews"
        n = f"{m.group(2)}{m.group(3) or ''} {m.group(1)}" + (m.group(4) or "")
    m = re.fullmatch(r"([A-Z][a-z'\-]+) ([A-Z][a-z]+(?: [A-Z]\.)?|) ?(Mrs|Miss|Madame)\.?", n)
    if m:  # "Gilmore Mary Mrs" -> "Mrs. Mary Gilmore"
        n = " ".join(x for x in (m.group(3) + ("." if m.group(3) == "Mrs" else ""), m.group(2), m.group(1)) if x)
    n = re.sub(r"\bBros\b(?!\.)", "Bros.", n)
    if "," in n or re.search(r"\.[A-Z]|\b[A-Z]{2,}\b(?<!\bCo\b)", n):
        return None
    if len(n) < 4 or len(n) > 28 or re.search(r"[^A-Za-z .,&'\-]", n):
        return None
    if re.search(r"\b(agt|agts|office|propr|proprs|room|rooms|cor|r|h|bds)\.?$", n, re.I):
        return None
    if any(w not in ("and", "of", "the") for w in re.findall(r"\b[a-z][a-z']*\b", n)):
        return None  # a lower-case word is a trade run into the name, or OCR
    ws = words(n)
    if not ws or not any(len(w) >= 3 for w in ws):
        return None
    for w in ws:
        if len(w) >= 3 and vocab.get(w.lower(), 0) < 2:
            return None
        if re.search(r"(.)\1\1|[bcdfghjklmnpqrstvwxz]{5}", w.lower()):
            return None
    return n


# Trades a board names by the listing's own heading where the heading is cleanly read: the
# occupancy's coarse codes put a piano dealer under furniture and an implement dealer under feed.
BY_HEADING = {"furniture", "books", "hardware", "commission", "feed", "auction", "bank", "pawn", "shop", "drygoods", "jeweler"}


def heading_words(heads):
    c = Counter()
    for h in heads:
        for w in set(re.findall(r"[A-Za-z]{4,}", h.lower())):
            c[w] += 1
    return c


def trade_line(code, heading, trades, hw):
    trades = {k: v for k, v in trades}
    h = re.sub(r"\s+", " ", heading or "").strip()
    clean = bool(h) and re.fullmatch(r"[A-Za-z ,&'\-]{3,34}", h) and all(hw[w] >= 2 for w in re.findall(r"[A-Za-z]{4,}", h.lower()))
    if TRADE_WORDS.get(code) and not (code in BY_HEADING and clean):
        return TRADE_WORDS[code]
    if clean:
        h = re.sub(r",? wholesale and retail$", "", h, flags=re.I)
        m = re.fullmatch(r"([A-Za-z ]+), ([A-Za-z]+)", h)
        if m and m.group(2).lower() not in ("wholesale", "retail"):
            h = f"{m.group(2)} {m.group(1)}"  # "Dry Goods, Fancy" -> "Fancy Dry Goods"
        m = re.fullmatch(r"(.+), (wholesale|retail)", h, re.I)
        h = (f"wholesale {m.group(1)}" if m.group(2).lower() == "wholesale" else m.group(1)) if m else h
        return h.lower().replace(" and ", " & ")
    return TRADE_WORDS.get(code)  # an unclean heading under "other trades": the board names the firm alone


def street_text(key, names):
    return names.get(key) or re.sub(r"\|", " ", key).strip().title()


def build():
    L = json.loads(LISTINGS.read_text())
    occ = json.loads(OCCUPANCY.read_text())
    fronts = json.loads(FRONTS.read_text())
    residents = json.loads(RESIDENTS.read_text())
    city = json.loads(CITY.read_text())
    kit = json.loads(KIT.read_text())
    vocab = vocabulary(residents, L)
    given = given_names(residents)
    heads = L["heads"]
    hw = heading_words(heads)
    cols = L["listings"]
    n = len(cols["h"])
    placement = [row[occ["listing_columns"].index("placement")] for row in occ["listings"]]
    # T-4196: the occupancy's listings are the classified extraction's, in order, then a few reviewed
    # lines of the alphabetical list (placement "alphabetical"), which are no classified listing.
    assert len(placement) >= n and all(p == "alphabetical" for p in placement[n:]), \
        "occupancy.json and occupancy_listings.json disagree"
    placement = placement[:n]
    trade_codes = list(occ["trades"].keys())
    trades = list(occ["trades"].values())
    street_names = occ["street_names"]

    def listing(i):
        code = cols["t"][i]
        c = trade_codes.index(code) if code in trade_codes else -1
        return {"i": i, "code": code, "kind": trades[c][1] if c >= 0 else None, "heading": heads[cols["h"][i]],
                "name": cols["name"][i], "st": cols["st"][i], "n1": cols["n1"][i], "n2": cols["n2"][i],
                "up": cols["up"][i], "page": cols["page"][i], "line": cols["line"][i]}

    def cite(x):
        num = f"{x['n1']}" if x["n2"] == x["n1"] else f"{x['n1']} and {x['n2']}"
        return {"section": "classified", "page": x["page"], "line": x["line"],
                "text": f"{x['heading']}: {x['name']}, {num} {street_text(x['st'], street_names)}"[:110]}

    # ---- face firms
    faces = fronts["faces"]
    have_num = {(f["face"], f["numbers"][0]) for f in fronts["firms"] if f["floor"] == "street"}
    have_name = {(f["face"], re.sub(r"[^a-z]", "", f["name"].lower())) for f in fronts["firms"]}
    face_firms, taken = [], set()
    cand = []
    for i in range(n):
        if placement[i] != "directory_fronts":
            continue
        x = listing(i)
        street = FACE_STREETS.get(x["st"])
        if not street or x["up"] or x["kind"] not in SHOP_KINDS:
            continue
        num = x["n1"]
        face = next((f for f in faces if f["directory_street"] == street and f["numbers"][0] <= num <= f["numbers"][1]
                     and (num % 2 == 0) == (f["parity"] == "even")), None)
        if not face or (face["id"], num) in have_num:
            continue
        name = sign_name(x["name"], vocab, given)
        if not name or (face["id"], re.sub(r"[^a-z]", "", name.lower())) in have_name:
            continue
        cand.append((face, num, name, x))
    # one board a number: a front or retail store before a business block, then the book's order
    rank = {"front": 0, "retail": 0, "block": 1}
    for face, num, name, x in sorted(cand, key=lambda c: (c[0]["id"], c[1], rank[c[3]["kind"]], c[3]["line"])):
        if (face["id"], num) in taken:
            continue
        taken.add((face["id"], num))
        lo, hi = face["numbers"]
        nums = sorted({x["n1"], x["n2"]}) if x["n2"] and abs(x["n2"] - x["n1"]) <= 8 else [x["n1"]]
        fid = re.sub(r"[^a-z0-9]+", "_", name.lower()).strip("_")[:32] + f"_{num}_{face['directory_street'].split()[0].lower()}_c"
        face_firms.append({"id": fid, "face": face["id"], "name": name, "trade": trade_line(x["code"], x["heading"], occ["trades"].items(), hw),
                           "heading": x["heading"], "address": f"{' and '.join(map(str, nums))} {face['directory_street'].split()[0]}",
                           "numbers": nums, "floor": "street",
                           "along": round((nums[0] + (nums[-1] - nums[0]) / 2 - lo) / max(1, hi - lo), 3),
                           "listings": [cite(x)]})
    seen = Counter()
    for f in face_firms:
        seen[f["id"]] += 1
        if seen[f["id"]] > 1:
            f["id"] += f"_{seen[f['id']]}"

    # ---- row firms: kind-L shops off the faces
    shop_kits = {t["id"] for t in kit["templates"] if t.get("shop")}
    district = {b["id"]: b["district"] for b in city["buildings"] if b.get("kit") in shop_kits}
    fc = occ["filler_columns"]
    rows = []
    for f in occ["fillers"]:
        rec = dict(zip(fc, f))
        if rec["kind"] != "L" or rec["id"] not in district:
            continue
        for i in rec["listings"]:
            if i >= n:  # T-4196: a reviewed line of the alphabetical list, not the classified list
                continue
            x = listing(i)
            if x["kind"] not in SHOP_KINDS or x["up"]:
                continue
            name = sign_name(x["name"], vocab, given)
            if not name:
                continue
            num = f"{x['n1']}" if x["n2"] == x["n1"] else f"{x['n1']} and {x['n2']}"
            rows.append([rec["id"], name, trade_line(x["code"], x["heading"], occ["trades"].items(), hw),
                         f"{num} {street_text(x['st'], street_names)}", x["page"], x["line"], x["heading"]])
            break
    rows.sort()
    stats = {"face_firms": len(face_firms), "row_firms": len(rows),
             "row_firms_by_district": dict(sorted(Counter(district[r[0]] for r in rows).items())),
             "face_firms_by_trade": dict(Counter(f["trade"] for f in face_firms).most_common()),
             "row_firms_by_trade": dict(Counter(r[2] for r in rows).most_common())}
    return {
        "_doc": __doc__.split("\n\n")[0].strip() + " Written by tools/build_1871_storefront_names.py from the T-4007 "
                "extraction of Edwards' 1871 classified list; renderers/web/js/city-signs-1871.js letters a front no "
                "directory_fronts firm reaches with a face firm at its number, or, off the faces, the occupancy's "
                "listed occupant of its building. GRADES: the listing is ATTESTED (page and line); a face firm's face "
                "and place along it are INFERRED from the T-3803 numbering; a row firm's building is the T-4007 "
                "occupancy's placement (inferred by anchors, reconstructed by rate); the sign's form, colours and "
                "trade wording are RECONSTRUCTED (L-1871-directory-signs). Names as the OCR reads them, kept only "
                "where every word recurs in the book.",
        "schema": SCHEMA, "ticket": "T-4120", "scene": "1871", "source_id": "edwards_chicago_directory_1871",
        "extraction": "data/context/1871/occupancy_listings.json", "liberty": "L-1871-directory-signs",
        "grades": {"listing": "attested", "face": "inferred", "position": "inferred", "building": "occupancy placement",
                   "sign": "reconstructed"},
        "face_firms": face_firms,
        "row_columns": ["row", "name", "trade", "address", "page", "line", "heading"],
        "row_firms": rows,
        "stats": stats,
    }


def dump(doc):
    return json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n"


def self_test():
    vocab = Counter({"smith": 5, "john": 9, "adler": 3, "spindler": 2, "bros": 4, "jane": 3, "miss": 3})
    assert sign_name("John Smith", vocab) == "John Smith"
    assert sign_name("Adler & Co", vocab) == "Adler & Co."
    assert sign_name("Sauiuel T. Smith", vocab) is None, "a word the book prints once is a misreading"
    assert sign_name("John Smith, agt", vocab) is None
    assert sign_name("John smith", vocab) is None
    assert sign_name("J. Sm1th", vocab) is None
    assert sign_name("Smith J. & Co", vocab) == "J. Smith & Co."
    assert sign_name("Smith John", vocab, {"John"}) == "John Smith"
    assert sign_name("Grant Johnti. Smith and", vocab) is None
    assert sign_name("Smith Jane Miss", vocab, {"Jane"}) == "Miss Jane Smith"
    assert sign_name("Smith Bros", vocab, {"John"}) == "Smith Bros."
    assert sign_name("Go Old N. & Son", Counter({"old": 4, "son": 4})) is None
    assert sign_name("Smith II", vocab) is None and sign_name("Smith.I", vocab) is None
    assert sign_name("Lyon & Ilealy", Counter({"lyon": 3, "ilealy": 3})) is None
    print("PASS storefront names self-test: misread, agent and lower-case names are refused")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--self-test", action="store_true")
    a = ap.parse_args()
    if a.self_test:
        self_test()
        return 0
    text = dump(build())
    if a.check:
        if not OUT.exists() or OUT.read_text() != text:
            print(f"FAIL {OUT.relative_to(ROOT)} is not what tools/build_1871_storefront_names.py gives; re-run it and commit")
            return 1
        doc = json.loads(text)
        print(f"PASS 1871 storefront names: {doc['stats']['face_firms']} face firms, {doc['stats']['row_firms']} row firms, every one a classified listing with page and line")
        return 0
    OUT.write_text(text)
    doc = json.loads(text)
    print(f"wrote {OUT.relative_to(ROOT)}: {doc['stats']['face_firms']} face firms, {doc['stats']['row_firms']} row firms ({len(text)//1024} KiB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
