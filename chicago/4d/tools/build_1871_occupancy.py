#!/usr/bin/env python3
"""T-4007: a use for every shop, store, business block, works and workshop of the 1871 city,
and, where Edwards' 1871 directory puts a business there, its occupant.

    python3 -I tools/build_1871_occupancy.py --ocr <edwardsannualdir141871chic_djvu.txt>
        # read the classified directory and the book's corners from the OCR text, write the
        # compact extraction (data/context/1871/occupancy_listings.json) and the occupancy
    python3 -I tools/build_1871_occupancy.py --build
        # rebuild data/context/1871/occupancy.json from the committed extraction alone
    python3 -I tools/build_1871_occupancy.py --check
        # the committed occupancy reproduces byte for byte from the committed extraction and
        # data/context/1871.json, and every placement keeps to its own rules
    python3 -I tools/build_1871_occupancy.py --self-test
        # the check refuses a damaged output, a listing moved onto a building the city does
        # not have, a listing without its line, an invented source and an estimate passed
        # off as a listing

WHAT IT READS. The classified business directory of Edwards' Annual Directory of Chicago,
1871 (pp. 977 ff., "a classified list of all trades"), every business under its trade
heading with its printed address, and the corners the whole book prints with a number
("134 LaSalle, cor. Madison") or a quarter ("Clark, sw. cor. Harrison"). The OCR text is not
committed (7.7 MB); what this tool reads from it is, compactly, in occupancy_listings.json,
so --build and --check run without it.

THE NUMBERING (pre-1909; Chicago renumbered in 1909-11). The book states its own rule (p. 55,
"Numbering of the Houses"): in the South Division north-south streets count from the river
southward and east-west streets from the lake westward; in the North Division north-south
streets count from the river northward and east-west streets from west to east; in the West
Division east-west streets count from the river westward and north-south streets north and
south from Randolph. Its numbers were not a uniform hundred to a block, so each street's
numbers are fitted to its own anchors: the corners the book prints with a number, the
"fr. 344 W. Madison" of its Street and Avenue Guide (pp. 55 ff.), and directory_fronts.json's
anchors for the eight downtown streets (T-3803). A street with two or more anchors is drawn
through them (a robust line, Theil-Sen, its misread outliers dropped); one with one anchor
through it and the rule's origin; one with none from the origin at the median rate the
anchored streets share (reconstructed). The side each parity stands on is voted from corners
printed with a quarter ("se. cor.") and a number and from T-3803's faces; where no vote is
clear, the side is left open. A street whose origin the rule does not fix on the drawn line
(a West Side street printed without N. or S.) is not numbered, and its listings are placed
in their division only.

THE PLACEMENT. A listing whose number lands on the drawn street takes the nearest building
of a fitting form on that block face (a shop, a business block, a works; a dwelling only for
the trades kept in a dwelling's front room); offices printed with a room number go upstairs.
A corner printed with a quarter takes a building in that quarter of the crossing. Every
shop, business block and works no listing reaches gets an ESTIMATED trade, drawn from its own
street's listed trades blended with its district's, and is graded reconstructed and says
so. Houses stay dwellings; a dwelling Edwards lists as a boarding house (p. 986) or a shop in
the front room is marked. The fronts round the jaunt stops (directory_fronts.json's 74 faces)
belong to the signs and are left to them.

WORKERS. Each assigned place carries an estimated head count from its trade and its form
(docs/LIBERTIES.md L-1871-occupancy-4007): a reconstructed rule, not a census.
"""
from __future__ import annotations

import argparse
import copy
import hashlib
import json
import math
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTEXT = ROOT / "data" / "context" / "1871.json"
WALLS = ROOT / "data" / "context" / "1871" / "street_walls.json"
FRONTS = ROOT / "data" / "context" / "1871" / "directory_fronts.json"
EXTRACT = ROOT / "data" / "context" / "1871" / "occupancy_listings.json"
OUT = ROOT / "data" / "context" / "1871" / "occupancy.json"
LANDMARKS = ROOT / "data" / "landmarks" / "1871.json"   # T-4196: a reviewed line's `opposite`
SOURCE = "edwards_chicago_directory_1871"
LIBERTY = "L-1871-occupancy-4007"

# ---------------------------------------------------------------------------
# TRADES. key: (label, canonical classified headings, form class, workers rule).
# Form classes: retail (a shop front), front (a shop front, or a dwelling's front room),
# block (a business block), office (upstairs, or a dwelling's front room off the core),
# lodging (a hotel or boarding house), works (a works, shed or shop), yard (a yard's sheds).
# Workers: hands per place (proprietor included) or per 100 m2 of floor ("a").
TRADES = {
    "grocer": ("Grocer", ["Grocers", "Grocers, Fancy", "Grocers (retail)", "Grocers (wholesale)", "Butter, Eggs and Cheese", "Teas, Coffee and Spices", "Teas, Importers", "Provision Dealers", "Poultry, Fish and Game", "Fish, Wholesale"], "front", 2),
    "saloon": ("Saloon", ["Saloons", "Billiard Halls", "Wines and Liquors", "Liquors, Wholesale", "Beer Gardens", "Wines"], "front", 2),
    "meat": ("Meat market", ["Meat Markets", "Butchers", "Sausage Makers"], "front", 3),
    "bakery": ("Bakery", ["Bakeries", "Bakers", "Crackers and Bread"], "front", 4),
    "druggist": ("Druggist", ["Druggists", "Druggists, Wholesale", "Chemists, Analytical"], "retail", 3),
    "hardware": ("Hardware and stoves", ["Hardware", "Hardware and Cutlery", "Hardware, Heavy", "Hardware, Builders", "Stoves and Hollow Ware", "Stoves and Furnaces", "Tin, Copper and Sheet Iron Workers", "Tinners Stock", "Cutlery, Wholesale", "Guns and Pistols", "Locksmiths and Bellhangers"], "retail", 3),
    "books": ("Books and stationery", ["Booksellers and Stationers", "Booksellers, German", "Booksellers, Law", "Stationers", "News Depots", "Newspapers and Publications", "Paper Dealers", "Wall Paper and Window Shades", "Paper Hangings"], "retail", 3),
    "jeweler": ("Watchmaker and jeweler", ["Watchmakers and Jewelers", "Watches and Jewelry", "Jewelers and Jewelry", "Jewelers, Manufacturing", "Opticians", "Diamonds", "Clocks, Wholesale"], "retail", 3),
    "milliner": ("Milliner", ["Millinery and Millinery Goods", "Millinery and Straw Goods", "Straw Goods", "Hat and Bonnet Frames", "Dressmakers", "Embroidery and Stamping", "Hair Dressing and Work"], "front", 3),
    "tobacco": ("Cigars and tobacco", ["Cigars and Tobacco", "Cigars and Tobacco (retail)", "Cigar Manufacturers", "Tobacco Manufacturers", "Tobacco, Wholesale", "Tobacco, Leaf", "Cigars, Importers"], "front", 3),
    "drygoods": ("Dry goods", ["Dry Goods", "Dry Goods, Fancy", "Dry Goods Commission", "Fancy and Variety Stores", "Fancy Goods", "Notions, Wholesale", "Hosiery", "Linens", "Worsted Goods", "Cloths and Cassimeres", "Carpets"], "retail", 5),
    "clothing": ("Clothing and furnishing", ["Clothing, Retail", "Clothing, Wholesale", "Clothing, Wholesale and Retail", "Gents' Furnishing Goods", "Hats, Caps and Furs", "Hats and Caps", "Furriers", "Shirt Manufacturers", "Neck Ties", "Second Hand Stores"], "retail", 4),
    "shoes": ("Boots and shoes", ["Boots and Shoes", "Boot and Shoemakers", "Rubber Boots and Shoes", "Leather and Findings"], "front", 2),
    "tailor": ("Tailor", ["Tailors, Merchant", "Tailors", "Draper and Tailor", "Dyers and Scourers"], "front", 4),
    "confectioner": ("Confectionery and fruit", ["Confectionery and Fruit", "Confectionery Manufacturers", "Fruits, Foreign and Domestic", "Ice Cream Saloons", "Oysters"], "front", 3),
    "restaurant": ("Restaurant", ["Restaurants", "Dining Rooms", "Oyster Saloons", "Eating Houses"], "front", 5),
    "hotel": ("Hotel", ["Hotels"], "lodging", "a12"),
    "boarding": ("Boarding house", ["Boarding Houses"], "lodging", 2),
    "bank": ("Bank or banker", ["Banks", "Bankers", "Savings Institutions", "Money Brokers", "Loan Brokers", "Insurance Companies", "Insurance Agents", "Insurance Brokers", "Foreign Passage and Exchange Office"], "block", 6),
    "barber": ("Barber", ["Barbers", "Baths", "Hair Dressing and Working", "Chiropodists"], "front", 2),
    "laundry": ("Laundry", ["Laundries"], "front", 4),
    "pawn": ("Pawnbroker", ["Pawnbrokers", "Old Coins, Curiosities"], "retail", 2),
    "auction": ("Auction house", ["Auction and Commission", "Auctioneers"], "block", 4),
    "photographer": ("Photographer", ["Photographers", "Photographs and Lithographs", "Artists", "Engravers", "Lithographers"], "office", 3),
    "furniture": ("Furniture and household goods", ["Furniture, Wholesale and Retail", "Furniture, Wholesale", "Furniture, Repairers", "Upholsterers", "Bedding and Upholstery", "Crockery and Glassware", "Crockery, Lamps and Glassware", "China, Glass and Queensware", "Lamps, Crockery and Glassware", "Looking Glasses and Picture Frames", "Mouldings and Picture Frames", "Picture Frames", "Wooden and Willow Ware", "Willow Ware", "Musical Instruments", "Piano Fortes", "Organs and Melodeons", "Sewing Machine Companies and Agts", "Trunks", "Undertakers"], "retail", 3),
    "feed": ("Flour, feed and seed", ["Flour and Feed", "Seed Stores", "Flour, Wholesale", "Hay Dealers", "Agricultural Implements", "Salt Dealers"], "retail", 3),
    "commission": ("Commission merchant and wholesale", ["Commission Merchants", "Wholesale Dealers", "Grain Dealers", "Produce Dealers", "Provision Brokers", "Lumber Commission Merchants", "Hides, Pelts, Tallow, Etc", "Wool", "Hop Dealers", "Paints, Oils and Glass, Wholesale", "Iron Merchants", "Ship Chandlers", "Storage", "Glassware, Wholesale", "Toys, Wholesale", "Nails, Wholesale"], "block", 5),
    "office": ("Office", ["Lawyers", "Attorneys at Law", "Real Estate Agents", "Real Estate Brokers", "Real Estate", "Real Estate and Loan Brokers", "Real Estate and Loan Agents", "Notary Public", "Notaries Public", "Physicians", "Dentists", "Architects and Superintendents", "Civil Engineers", "Conveyancers", "Collectors", "Justices of the Peace", "Mercantile Agencies", "Employment Agencies", "Advertising Agents", "Loan Agents", "Insurance Adjuster", "Patent Solicitors", "Land Agents and Offices", "Veterinary Surgeons", "Publishers", "Detective Agencies", "Dancing Masters", "Music Teachers", "Midwives"], "office", 2),
    "smith": ("Blacksmith, horseshoer or wheelwright", ["Blacksmiths", "Horse Shoers", "Wheelwrights", "Wagon Manufacturers", "Wagon Makers", "Carriage Builders and Dealers", "Carriage Makers", "Painters, Carriage", "Saddle and Harness Makers", "Horse Collars", "Whip Manufacturers"], "works", 3),
    "builder": ("Builder's or tradesman's shop", ["Carpenters and Builders", "Builders", "Contractors", "Plumbers, Gas and Steam Pipe Fitters", "Steam and Gas Fitters", "Painters", "House and Sign Painters", "Masons", "Plasterers", "Roofing, Felt and Composition", "Roofing, Tin, Slate, Etc", "House Movers", "Stone Cutters", "Marble Workers and Dealers", "Galvanized Iron Cornices", "Sewer Builder"], "works", 4),
    "maker": ("Small manufacturer's shop", ["Cabinetmakers", "Coopers", "Box Makers", "Brush Manufacturers", "Broom Manufacturers", "Furniture Manufacturers", "Model and Pattern Makers", "Show Case Manufacturers", "Wood Carvers", "Wood Turners", "Ivory Turners", "Last Manufacturers", "Paper Box Manufacturers", "Soda Water Manufacturers", "Pickle Makers", "Vinegar Works", "Umbrella Makers and Repairers", "Glove Manufacturers", "Gold Pen Manufacturers", "Saw Makers and Dealers", "Scale Manufacturers", "Pump Makers and Dealers", "Bookbinders", "Book and Job Printers", "Printers", "Electrotypers", "Stencil Cutters", "Wire Works", "Match Manufacturers", "Paper Collar Manufacturers", "Perfumery Manufacturers", "Billiard Table Manufacturers", "Trunk Manufacturers", "Spring Beds", "Carpet Weavers", "Sash, Doors and Blinds", "Stove Manufacturers", "Brass Founders", "Cutlery Manufacturers"], "works", "a4"),
    "works": ("Works", ["Foundries", "Iron Works", "Machinists", "Steam Boilers", "Boiler Makers", "Planing Mills", "Brewers", "Maltsters", "Distillers and Rectifiers", "Tanners and Curriers", "Packers, Beef and Pork", "Soap and Candle Manufacturers", "Flour Mills", "Coffee and Spice Mills", "Oil Manufacturers", "Lumber Manufacturers", "Brickmakers and Dealers", "Glue Manufacturers", "Rolling Mills", "Car Builders", "Agricultural Implement Manufacturers", "Paper Manufacturers", "Furnaces and Ranges", "Starch Manufacturers", "White Lead", "Zinc Manufacturers"], "works", "a3"),
    "yard": ("Yard: lumber, coal, wood or stone", ["Lumber Dealers", "Wood and Coal", "Coal Dealers", "Stone Yards", "Lime, Plaster and Cement", "Cement, Water Lime, Stucco", "Ice Dealers", "Junk Dealers", "Hardwood Lumber", "Fire Bricks", "Vault Covers, Flagging"], "yard", 4),
    "shop": ("Shop (other trades)", [], "retail", 2),
    "livery": ("Livery and feed stable", ["Livery, Boarding and Sale Stables", "Livery Stables", "Horse Market"], "yard", 4),
}
CANON = {}
for _k, (_label, _heads, _cls, _w) in TRADES.items():
    for _h in _heads:
        CANON[re.sub(r"[^a-z]", "", _h.lower())] = _k
# Kit -> form. house: a dwelling; shop: a one- or two-storey shop front; block: a business
# block; works: a works, shed or warehouse. Stables are outbuildings and keep no trade here.
KIT_FORM = {
    "timber_cottage": "house", "timber_house": "house", "timber_hip": "house", "brick_cottage": "house",
    "brick_rowhouse": "house", "brick_mansard": "house", "villa_hip": "house",
    "frame_shop": "shop", "commercial_2": "shop", "commercial_3": "block", "commercial_4": "block",
    "commercial_5": "block", "commercial_6": "block",
    "warehouse": "works", "factory": "works", "industrial_shed": "works", "stable": "stable",
}
STOREYS = {"frame_shop": 2, "commercial_2": 2, "commercial_3": 3, "commercial_4": 4, "commercial_5": 5,
           "commercial_6": 6, "warehouse": 4, "factory": 3, "industrial_shed": 1}
# Which forms a trade's place may take, best first. A dwelling takes only the trades kept
# in a front room (and an office or boarding house); the rest want a shop or works.
FORMS = {
    "front": ["shop", "block", "house"], "retail": ["shop", "block", "house"], "block": ["block", "shop", "works"],
    "office": ["block", "shop", "house"], "lodging": ["block", "shop", "house"],
    "works": ["works", "shop", "block", "house"], "yard": ["works", "shop", "stable"],
    "smith": ["works", "stable", "shop", "house"],
}
# The trades a form takes as an ESTIMATE (a building no listing reaches).
ESTIMATE_CLASSES = {"shop": {"front", "retail", "block", "office", "lodging", "works"},
                    "block": {"front", "retail", "block", "lodging"},
                    "works": {"works", "yard", "block"}}
DISTRICT_OF_PREFIX = {"W": "west", "N": "north", "S": "south", "": "south"}
ORDINAL = {w: i for i, w in enumerate(
    "zero first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth "
    "fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth".split())}
for _i, _w in enumerate("first second third fourth fifth sixth seventh eighth ninth".split(), 1):
    ORDINAL["twenty" + _w] = 20 + _i
    ORDINAL["thirty" + _w] = 30 + _i
ORDINAL["thirtieth"] = 30
TYPE_OF = {"street": "", "st": "", "avenue": "av", "av": "av", "ave": "av", "place": "pl", "pl": "pl",
           "court": "ct", "ct": "ct", "road": "rd", "rd": "rd", "boulevard": "bv"}
SPELLING = {"center": "centre", "slate": "state", "lasalle": "lasalle", "desplaines": "desplaines"}


def base_key(words):
    s = re.sub(r"[^a-z0-9]", "", "".join(words).lower())
    if s in ORDINAL:
        return str(ORDINAL[s])
    m = re.fullmatch(r"(\d{1,2})(?:st|nd|rd|th|d)?", s)
    if m:
        return str(int(m.group(1)))
    return SPELLING.get(s, s)


def geometry_key(name):
    """'West Twelfth Street' -> ('W', '12', '')."""
    words = name.replace("-", " ").split()
    typ = ""
    if len(words) > 1 and words[-1].lower() in TYPE_OF:
        typ = TYPE_OF[words[-1].lower()]
        words = words[:-1]
    pre = ""
    if len(words) > 1 and words[0] in ("North", "South", "West", "East"):
        pre, words = words[0][0], words[1:]
    return (pre, base_key(words), typ)


# ---------------------------------------------------------------------------
# EXTRACTION (needs the OCR text).

def _fronts_module():
    sys.path.insert(0, str(ROOT / "tools"))
    import build_1871_directory_fronts as B  # noqa: E402  (page_index, pretty_name, plausible)
    return B


ADDR = re.compile(
    r"(?<![\w.])(?P<num>\d{1,4})(?:\s*(?:,|and|&|to)\s*(?P<num2>\d{1,4}))?(?:\s*[½%]|\s*1/2)?\s+"
    r"(?P<pre>[NSWE]\.\s*)?"
    r"(?P<base>\d{1,2}(?:st|nd|rd|th|d)\b|[A-Z][A-Za-z']+(?:\s+[A-Z][a-z']+)?)"
    r"(?:\.?\s*(?P<typ>av|ave|avenue|st|street|pl|place|ct|court|road|rd)\b\.?)?")
CORNER = re.compile(
    r"(?P<pre>[NSWE]\.\s*)?(?P<base>\d{1,2}(?:st|nd|rd|th|d)\b|[A-Z][A-Za-z']+(?:\s+[A-Z][a-z']+)?)"
    r"(?:\.?\s*(?P<typ>av|ave|pl|ct|road|rd)\b\.?)?\s*,?\s*(?P<q>[ns][ew])\.\s*cor\.\s*"
    r"(?P<xpre>[NSWE]\.\s*)?(?P<xbase>\d{1,2}(?:st|nd|rd|th|d)\b|[A-Z][A-Za-z']+(?:\s+[A-Z][a-z']+)?)"
    r"(?:\.?\s*(?P<xtyp>av|ave|pl|ct|road|rd)\b\.?)?")
NUMCOR = re.compile(
    r"(?<![\w.])(?P<num>\d{1,4})(?:\s*(?:,|and|&|to)\s*\d{1,4})?\s+(?P<pre>[NSWE]\.\s*)?"
    r"(?P<base>\d{1,2}(?:st|nd|rd|th|d)\b|[A-Z][A-Za-z']+(?:\s+[A-Z][a-z']+)?)"
    r"(?:\.?\s*(?P<typ>av|ave|pl|ct|road|rd)\b\.?)?\s*,?\s*(?:(?P<q>[ns][ew])\.\s*)?cor\.\s*"
    r"(?P<xpre>[NSWE]\.\s*)?(?P<xbase>\d{1,2}(?:st|nd|rd|th|d)\b|[A-Z][A-Za-z']+(?:\s+[A-Z][a-z']+)?)"
    r"(?:\.?\s*(?P<xtyp>av|ave|pl|ct|road|rd)\b\.?)?")


STREET_STOP = {"co", "mrs", "miss", "bro", "bros", "and", "the", "room", "rooms", "floor", "cor", "bet", "see",
               "box", "office", "chicago", "street", "jr", "sr", "capt", "dr", "rev", "sons", "son"}


def fix_ocr(s):
    """The OCR's commonest misreadings round an address."""
    s = re.sub(r"\\?VV\.|\\V\.", "W.", s)
    s = re.sub(r"(?<=\s)\.(?=\d)", "", s)
    s = re.sub(r"(?<=\d)\s+8\.\s+(?=[A-Z])", " S. ", s)
    s = re.sub(r"(?<=\d)\s+[X>]\.\s+(?=[A-Z])", " N. ", s)
    s = re.sub(r"(?<=\s)\.(?=[NSW]\.)", "", s)
    s = re.sub(r"\ba\s+v\.", "av.", s)
    s = re.sub(r"(?<=\d)\.(?=\d)", "", s)
    s = re.sub(r"(?<=\d)(?=[NSW]\.|[A-Z][a-z])", " ", s)
    s = re.sub(r"(?<=[A-Z]\.)(?=\d)", " ", s)
    s = re.sub(r"\b(\d)i[hb]\s*av\b", r"\1th av", s)
    return s


def street_token(pre, base, typ, vocab):
    """A street as the book prints it -> 'P|base|type'. A base the drawn city does not know is
    matched to the closest one it does (OCR: 'Kandolph', 'Milwankee'), else kept as printed."""
    import difflib
    pre = (pre or "").strip(" .")
    typ = TYPE_OF.get((typ or "").lower().strip("."), "")
    words = base.split()
    for n in (len(words), 1):
        b = base_key(words[:n])
        t = typ if n == len(words) else ""
        if b in vocab:
            return f"{pre}|{b}|{t}"
        if len(b) >= 5 and not b.isdigit():
            m = difflib.get_close_matches(b, sorted(vocab), n=1, cutoff=0.8)
            if m:
                return f"{pre}|{m[0]}|{t}"
    b = base_key(words[:1])
    if len(b) < 3 or b in STREET_STOP or not words[0][0].isupper() and not b.isdigit():
        return None
    return f"{pre}|{b}|{typ if len(words) == 1 else ''}"


def page_codes(lines, start):
    """The classified pages' running heads ('BAK 980 BAN'): first and last heading prefix."""
    out = []
    for i in range(start, len(lines)):
        if re.fullmatch(r"\s*[A-Z]{3}\s*", lines[i]):
            out.append((i, lines[i].strip()))
    spans = []
    for k in range(len(out) - 1):
        i, a = out[k]
        j, b = out[k + 1]
        if 0 < j - i <= 12 and any(re.fullmatch(r"\s*\d{3,4}\s*", lines[x]) for x in range(i, j)):
            spans.append((i, a, b))
    return spans


def heading_of(s):
    """A trade heading: a short Title Case phrase ending in a period, no digits, no capitals run."""
    s = re.sub(r"^[\s*•^.■]+", "", s).strip()
    s = re.sub(r"(?<=[a-z])\.(?=[a-z])", "", s)
    if not s or re.search(r"\d", s) or not re.search(r"[.,:]\s*$", s):
        return None
    h = s.rstrip(" .,:")
    words = re.findall(r"[A-Za-z']+", h)
    if not words or len(words) > 8 or not h[0].isupper():
        return None
    if any(len(w) > 2 and w.isupper() for w in words):
        return None
    small = ("and", "of", "the", "for", "in", "or", "etc", "to")
    if any(not w[0].isupper() and w.lower() not in small for w in words):
        return None
    if re.search(r"\b(blk|bldg|block|room|rooms|propr|agt|agts|Co|Bros|cor)\b|&|\b[A-Z]\.", h):
        return None
    return h


def canonical(h):
    """An OCR heading -> its trade key, by the closest canonical heading."""
    import difflib
    k = re.sub(r"[^a-z]", "", h.lower())
    if k in CANON:
        return CANON[k]
    m = difflib.get_close_matches(k, list(CANON), n=1, cutoff=0.8)
    if m:
        return CANON[m[0]]
    # A heading not in the table is sorted by its own last word.
    w = h.lower()
    if re.search(r"manufactur|makers?\b|works\b|mills?\b|founders|turners|weavers|refiners|builders", w):
        return "maker"
    if re.search(r"agen|brokers|offices?\b|inspectors|companies|solicitors|surveyors|teachers|engineers", w):
        return "office"
    if re.search(r"dealers|goods|stores?\b|ware\b|supplies|depots?\b|importers|merchants|materials", w):
        return "shop"
    return None


def extract(ocr, vocab):
    B = _fronts_module()
    raw = Path(ocr).read_text(encoding="utf-8", errors="replace")
    lines = [re.sub(r"[ \t]+", " ", l) for l in raw.split("\n")]
    pages = B.page_index(lines)
    words = Counter(w.lower() for w in re.findall(r"[A-Za-z][A-Za-z'\-]{2,}", raw))
    cls_start = next(i for i, l in enumerate(lines) if "Classified List of all Trades" in l)
    # Running heads bound the headings a page can carry.
    spans = page_codes(lines, cls_start)
    bound = [None] * len(lines)
    k = 0
    cur = None
    for i in range(cls_start, len(lines)):
        while k < len(spans) and spans[k][0] <= i:
            cur = (spans[k][1], spans[k][2]); k += 1
        bound[i] = cur
    # Lines that repeat on many pages are advertisements, not listings.
    rep = Counter(norm(l) for l in lines[cls_start:])
    heads = []
    listings = []
    heading = None
    last3 = "AAA"
    pending = None
    for i in range(cls_start, len(lines)):
        s = lines[i].strip()
        if not s or re.fullmatch(r"\d{1,4}", s) or re.fullmatch(r"[A-Z]{3}", s):
            continue
        h = heading_of(s)
        if h:
            h3 = re.sub(r"[^A-Z]", "", h.upper())[:3]
            b = bound[i]
            # Headings run in alphabetical order, a letter at a time: a heading out of that
            # order is a sub-heading or an advertisement's line.
            ok = last3 <= h3 and ord(h3[0]) - ord(last3[0]) <= 1
            if b and b[0] <= h3 <= b[1]:
                ok = True
            if ok:
                heading = h
                last3 = h3
                heads.append(h)
                pending = None
                continue
        if rep[norm(s)] > 4 or re.search(r"\bStreet\b\.?$|\bSts?\.,? Chicago|EDWARDS|DIRECTORY", s):
            pending = None
            continue
        has_addr = bool(re.search(r"\d", s)) or bool(re.search(r"\bcor\.", s))
        if has_addr:
            text = s if not pending else pending[1] + " " + s
            ln = i if not pending else pending[0]
            pending = None
            if heading:
                listings.append((heading, norm(text), ln))
        elif re.fullmatch(r"[A-Z0-9 .,&'\-]+", s) and len(s) > 3:
            pending = (i, s)
        elif pending and re.match(r"[a-z]", s):
            pending = (pending[0], pending[1] + " " + s)
    # Each listing: its trade, name, street, number(s), page and line.
    rows = []
    seen = set()
    unknown_heads = Counter()
    for heading, text, ln in listings:
        text = fix_ocr(text)
        trade = canonical(heading)
        if not trade:
            unknown_heads[heading] += 1
        name, street, nums, corner = None, None, None, None
        m = ADDR.search(text)
        c = CORNER.search(text)
        if m and (not c or m.start() <= c.start()):
            st = street_token(m.group("pre"), m.group("base"), m.group("typ"), vocab)
            if st:
                n1 = int(m.group("num"))
                n2 = int(m.group("num2")) if m.group("num2") else n1
                if n2 < n1 or n2 - n1 > 12:
                    n2 = n1
                name, street, nums = text[:m.start()], st, [n1, n2]
        if street is None and c:
            st = street_token(c.group("pre"), c.group("base"), c.group("typ"), vocab)
            xs = street_token(c.group("xpre"), c.group("xbase"), c.group("xtyp"), vocab)
            if st and xs:
                name, street, corner = text[:c.start()], st, [c.group("q"), xs]
        if street is None:
            continue
        upstairs = bool(re.search(r"\b(room|rooms|up stairs|floor)\b", name or "", re.I))
        name = re.sub(r",?\s*(?:room|rooms)\s*[\d\s,and]*$", "", name or "", flags=re.I).strip(" ,.;:")
        name = re.sub(r"\s*\((?:See|see)[^)]*\)?", "", name).strip(" ,.;:")
        if len(name) < 3 or len(name) > 70:
            continue
        sign = clean_name(B, name, words)
        if not sign:
            continue
        key = (trade or heading, sign.lower(), street, tuple(nums or []), tuple(corner or []))
        if key in seen:
            continue
        seen.add(key)
        rows.append({"h": heading, "t": trade, "name": sign, "st": street, "nums": nums, "cor": corner,
                     "up": upstairs, "page": pages[ln], "line": ln + 1})
    # Corners the whole book prints with a number: the numbering's anchors.
    anchors = []
    seen_a = set()

    def anchor(st, num, xs, q, line, how):
        if not st or not xs or st == xs:
            return
        key = (st, num, xs)
        if key in seen_a:
            return
        seen_a.add(key)
        anchors.append([st, num, xs, q or "", pages[line], line + 1, how])
    for i, text in _entries(lines, 0, len(lines)):
        text = fix_ocr(text)
        for m in NUMCOR.finditer(text):
            anchor(street_token(m.group("pre"), m.group("base"), m.group("typ"), vocab), int(m.group("num")),
                   street_token(m.group("xpre"), m.group("xbase"), m.group("xtyp"), vocab), m.group("q"), i, "corner")
    # The Street and Avenue Guide (pp. 55 ff.): "ABERDEEN, fr. 344 W. Madison s. to Polk" puts
    # 344 W. Madison at Aberdeen.
    gl = [i for i, l in enumerate(lines[:40000]) if re.search(r"STREET\s+AND\s+AVENUE\s+GU", l)]
    if gl:
        offs, parts, pos = [], [], 0
        for i in range(gl[0], gl[-1] + 400):
            t = norm(lines[i])
            if not t:
                continue
            offs.append((pos, i)); parts.append(t); pos += len(t) + 1
        txt = fix_ocr(" ".join(parts))
        import bisect
        starts = [o for o, _ in offs]
        line_at = lambda p: offs[max(0, bisect.bisect_right(starts, p) - 1)][1]
        heads_re = re.compile(r"(?<![A-Za-z.])([A-Z][A-Z'.]{2,}(?: [A-Z][A-Z'.]{1,}){0,2})(?: \(([NSWE])\.\))?(?: (AV|PL|RD|CT|COURT|ROAD)\.)?,? (?:fr\.|from|Ir\.)")
        found = list(heads_re.finditer(txt))
        for k, m in enumerate(found):
            body = txt[m.end() - 4:found[k + 1].start() if k + 1 < len(found) else len(txt)]
            head = street_token(m.group(2), m.group(1).title(), m.group(3) or "", vocab)
            for r in re.finditer(r"(?:fr\.|from|Ir\.|to) (\d{1,4}) (?P<pre>[NSWE]\.\s*)?(?P<base>\d{1,2}(?:st|nd|rd|th|d)\b|[A-Z][A-Za-z']+(?:\s+[A-Z][a-z']+)?)(?:\.?\s*(?P<typ>av|ave|pl|ct|road|rd)\b\.?)?", body):
                anchor(street_token(r.group("pre"), r.group("base"), r.group("typ"), vocab), int(r.group(1)), head, "",
                       line_at(m.end() - 4 + r.start()), "guide")
    return rows, anchors, heads, unknown_heads, hashlib.sha256(Path(ocr).read_bytes()).hexdigest()


def _entries(lines, a, b):
    """Join wrapped lines (a continuation starts lower case, with a digit, or after a hyphen)."""
    cur = None
    for i in range(a, b):
        s = lines[i].strip()
        if not s or re.fullmatch(r"\d{1,4}", s):
            continue
        cont = bool(re.match(r"[a-z0-9(.,\-&;:']", s)) or (cur and cur[1].endswith("-"))
        if cur and cont:
            cur[1] = cur[1].rstrip("-") + ("" if cur[1].endswith("-") else " ") + s
        else:
            if cur:
                yield cur
            cur = [i, s]
    if cur:
        yield cur


def norm(s):
    return re.sub(r"\s+", " ", s).strip()


def clean_name(B, raw, words):
    """The listing's name, as a sign would letter it, kept as the OCR reads it."""
    s = norm(raw).strip(" ,.;:*")
    if re.fullmatch(r"[A-Z0-9 .,&'\-]+", s) and re.search(r"[A-Z]{3}", s):
        s = re.sub(r"[A-Z][A-Z']+", lambda m: m.group(0).capitalize(), s)
        s = re.sub(r"\bMc([a-z])", lambda m: "Mc" + m.group(1).upper(), s)
    s = re.sub(r"[^A-Za-z0-9 .,'&\-]", "", s)
    s = re.sub(r"\s+", " ", s).strip(" ,.;:-")
    if re.search(r"\d", s):
        return None
    try:
        s = B.pretty_name(s)
    except Exception:
        return None
    s = s.strip(" ,.;:")
    if not (3 <= len(s) <= 48) or not re.search(r"[A-Z][a-z]{2,}", s):
        return None
    return s



# ---------------------------------------------------------------------------
# GEOMETRY.

DOWNTOWN = (480.0, -300.0)  # State and Madison, roughly: the end a diagonal street is numbered from


def street_groups(ctx, used):
    """Each numbered street of the drawn city: its segments, axis and numbering origin."""
    raw = defaultdict(list)
    for s in ctx["streets"]:
        if s.get("name"):
            raw[geometry_key(s["name"])].append(s)
    # An unprefixed stretch of a street the book prints with N. or S. (the drawn arterials
    # outside the platted core: 'Halsted Street' beyond South and North Halsted) joins the
    # prefixed street nearest it.
    for key in sorted(raw):
        p, b, t = key
        if p or key not in raw:
            continue
        pref = [k for k in raw if k[1] == b and k[0] and k[2] == t]
        if not pref or used[("", b)] * 4 > sum(used[(k[0], b)] for k in pref):
            continue
        segs = raw.pop(key)
        for s in segs:
            mid = ((s["a"][0] + s["b"][0]) / 2, (s["a"][1] + s["b"][1]) / 2)
            best = min(pref, key=lambda k: min(_dist_seg(mid, q["a"], q["b"]) for q in raw[k]))
            raw[best].append(s)
    groups = {}
    for key in sorted(raw):
        segs = raw[key]
        pts = [p for s in segs for p in (s["a"], s["b"])]
        ce = sum(p[0] for p in pts) / len(pts)
        cn = sum(p[1] for p in pts) / len(pts)
        sxx = sum((p[0] - ce) ** 2 for p in pts)
        syy = sum((p[1] - cn) ** 2 for p in pts)
        sxy = sum((p[0] - ce) * (p[1] - cn) for p in pts)
        ang = 0.5 * math.atan2(2 * sxy, sxx - syy)
        u = (math.cos(ang), math.sin(ang))
        ew = abs(u[0]) >= abs(u[1])
        if (ew and u[0] < 0) or (not ew and u[1] < 0):
            u = (-u[0], -u[1])
        ts = [(p[0] - ce) * u[0] + (p[1] - cn) * u[1] for p in pts]
        groups["|".join(key)] = {"key": "|".join(key), "names": sorted({s["name"] for s in segs}), "segs": segs,
                                 "c": (ce, cn), "u": u, "ew": ew, "t0": min(ts), "t1": max(ts),
                                 "diag": min(abs(u[0]), abs(u[1])) > 0.42}
    return groups


def _dist_seg(p, a, b):
    ax, ay = a; bx, by = b
    dx, dy = bx - ax, by - ay
    L2 = dx * dx + dy * dy or 1e-9
    t = max(0.0, min(1.0, ((p[0] - ax) * dx + (p[1] - ay) * dy) / L2))
    return math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy)


def _closest_seg_seg(a, b, c, d):
    r = (b[0] - a[0], b[1] - a[1]); s = (d[0] - c[0], d[1] - c[1])
    den = r[0] * s[1] - r[1] * s[0]
    if abs(den) > 1e-9:
        t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den
        u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den
        if -0.02 <= t <= 1.02 and -0.02 <= u <= 1.02:
            return 0.0, (a[0] + t * r[0], a[1] + t * r[1])
    best = None
    for p, q1, q2 in ((a, c, d), (b, c, d), (c, a, b), (d, a, b)):
        dd = _dist_seg(p, q1, q2)
        if best is None or dd < best[0]:
            best = (dd, p)
    return best


def crossing(g1, g2, cache):
    """Where two drawn streets cross (or meet within 15 m); None where they do not, or twice."""
    k = (g1["key"], g2["key"])
    if k in cache:
        return cache[k]
    hits = []
    for s in g1["segs"]:
        for q in g2["segs"]:
            if max(s["a"][0], s["b"][0]) + 20 < min(q["a"][0], q["b"][0]) or max(q["a"][0], q["b"][0]) + 20 < min(s["a"][0], s["b"][0]):
                continue
            if max(s["a"][1], s["b"][1]) + 20 < min(q["a"][1], q["b"][1]) or max(q["a"][1], q["b"][1]) + 20 < min(s["a"][1], s["b"][1]):
                continue
            d, p = _closest_seg_seg(s["a"], s["b"], q["a"], q["b"])
            if d <= 15:
                hits.append(p)
    out = None
    if hits:
        e = sum(p[0] for p in hits) / len(hits); n = sum(p[1] for p in hits) / len(hits)
        if all(math.hypot(p[0] - e, p[1] - n) < 60 for p in hits):
            out = (e, n)
    cache[k] = out
    return out


def chain(g, p):
    return (p[0] - g["c"][0]) * g["u"][0] + (p[1] - g["c"][1]) * g["u"][1]


def at_chain(g, t):
    return (g["c"][0] + g["u"][0] * t, g["c"][1] + g["u"][1] * t)


def chain_at_n(g, n):
    """The chainage where a north-south street's line reaches northing n."""
    return (n - g["c"][1]) / g["u"][1] if abs(g["u"][1]) > 0.2 else None


def resolve(token, groups, index):
    """A street as printed ('W|lake|') -> a drawn street's key, or None."""
    if token in groups:
        return token
    p, b, t = token.split("|")
    cands = index.get(b, [])
    same = [k for k in cands if k.split("|")[0] == p]
    if len(same) == 1:
        return same[0]
    if len(same) > 1:
        typed = [k for k in same if k.split("|")[2] == t]
        return typed[0] if len(typed) == 1 else None
    if not p:
        return cands[0] if len(cands) == 1 else None
    bare = [k for k in cands if not k.split("|")[0]]
    if len(bare) == 1:
        e, n = groups[bare[0]]["c"]
        if (p == "W" and e < -150) or (p == "N" and n > 100) or (p == "S" and n < 100):
            return bare[0]
    return None


# ---------------------------------------------------------------------------
# NUMBERING.

FRONT_STREETS = {"Lake": "|lake|", "Randolph": "|randolph|", "Washington": "|washington|", "Madison": "|madison|",
                 "Clark Street": "|clark|", "LaSalle Street": "|lasalle|", "Dearborn Street": "|dearborn|",
                 "State Street": "|state|"}
RIVER_N = {"south": 15.0, "north": 110.0}  # the main stem's banks, as the drawn city has them


def division(g):
    """Which of the city's three divisions a street is numbered in (Edwards 1871, p. 55)."""
    p = g["key"].split("|")[0]
    e, n = g["c"]
    if g["ew"] or g["diag"]:
        if p == "W" or e < -150:
            return "west"
        return "north" if n > 100 else "south"
    if p == "S" or (p == "N" and e < -60) or (not p and e < -150):
        return "west"
    return "north" if p == "N" or n > 100 else "south"


def origin(g, groups, cache):
    """Where a street's numbers start (Edwards 1871, 'Numbering of the Houses', p. 55) and which
    way they rise along its chainage: (t_origin, direction, rule) or None."""
    p = g["key"].split("|")[0]
    div = division(g)
    if g["diag"]:
        a, b = at_chain(g, g["t0"]), at_chain(g, g["t1"])
        near0 = math.dist(a, DOWNTOWN) < math.dist(b, DOWNTOWN)
        return (g["t0"], 1, "a diagonal: from its end toward the city's centre") if near0 else (g["t1"], -1, "a diagonal: from its end toward the city's centre")
    if g["ew"]:
        if div == "west":
            return (g["t1"], -1, "West Division: east to west, from the river")
        if div == "north":
            return (g["t0"], 1, "North Division: west to east, from the river")
        mich = groups.get("|michigan|av")
        x = crossing(g, mich, cache) if mich and mich is not g else None
        return (chain(g, x) if x else g["t1"], -1, "South Division: east to west, from the lake")
    if div == "west":
        if p not in ("N", "S"):
            return None
        wr = groups.get("W|randolph|")
        if not wr:
            return None
        # W. Randolph's northing where this street's line meets it
        e = g["c"][0]
        nr = wr["c"][1] + (e - wr["c"][0]) * (wr["u"][1] / wr["u"][0])
        t = chain_at_n(g, nr)
        if t is None:
            return None
        return (t, 1 if p == "N" else -1, "West Division: north and south from Randolph")
    if div == "north":
        t = chain_at_n(g, RIVER_N["north"])
        return (t, 1, "North Division: south to north, from the river") if t is not None else None
    t = chain_at_n(g, RIVER_N["south"])
    return (t, -1, "South Division: north to south, from the river") if t is not None else None


def theil_sen(xs, ys):
    sl = sorted((ys[j] - ys[i]) / (xs[j] - xs[i]) for i in range(len(xs)) for j in range(i + 1, len(xs)) if abs(xs[j] - xs[i]) > 20)
    if not sl:
        return None, None
    b = sl[len(sl) // 2]
    c = sorted(y - b * x for x, y in zip(xs, ys))[len(xs) // 2]
    return b, c


def fit_numbering(groups, ex, fronts, index, cache):
    """Each street's numbers along its drawn line: (anchors, rate, tier)."""
    pts = defaultdict(list)
    votes = defaultdict(Counter)
    A = ex["anchors"]
    for st, num, xs, q, page, line, how in zip(A["st"], A["num"], A["cross"], A["q"], A["page"], A["line"], A["how"]):
        g = resolve(st, groups, index)
        if not g:
            continue
        # The cross street as printed may be either half of a street the West Side numbers
        # north and south of Randolph ('Halsted'): the half that crosses this street.
        x = resolve(xs, groups, index)
        xs_all = [x] if x else [k for k in index.get(xs.split("|")[1], []) if not xs.split("|")[0] or k.split("|")[0] == xs.split("|")[0]]
        p = None
        for x in xs_all:
            if x != g:
                p = crossing(groups[g], groups[x], cache)
                if p:
                    break
        if not p:
            continue
        pts[g].append((chain(groups[g], p), num, f"{how}, p. {page}, line {line}", groups[x]["names"][0]))
        if q:
            side = q[0] if groups[g]["ew"] else q[1]
            votes[g][(side, num % 2)] += 1
    for key, model in fronts["numbering"]["streets"].items():
        g = FRONT_STREETS.get(key)
        if g not in groups:
            continue
        for cross, num in model["at"].items():
            ct = street_token("", cross.replace(" Street", "").replace(" Avenue", ""), "av" if "Avenue" in cross else "", VOCAB)
            x = resolve(ct, groups, index) if ct else None
            p = crossing(groups[g], groups[x], cache) if x else None
            if p:
                pts[g].append((chain(groups[g], p), num, "directory_fronts.json numbering (T-3803)", cross))
        odd = model["odd"]
        other = {"n": "s", "s": "n", "e": "w", "w": "e"}[odd]
        votes[g][(odd, 1)] += 5
        votes[g][(other, 0)] += 5
    models = {}
    rates = defaultdict(list)
    for key in sorted(groups):
        g = groups[key]
        o = origin(g, groups, cache)
        m = {"names": g["names"], "tier": None}
        if o is None:
            models[key] = m
            continue
        t_o, d, rule = o
        m.update({"origin_t": round(t_o, 1), "dir": d, "rule": rule})
        an = [(d * (t - t_o), n, ev, x) for t, n, ev, x in pts.get(key, [])]
        an = [a for a in an if a[0] > -40 and a[1] > 0]
        keep = []
        if len(an) >= 2:
            b, c = theil_sen([a[0] for a in an], [a[1] for a in an])
            if b and 0.05 <= b <= 1.5:
                keep = [a for a in an if abs(a[1] - (b * a[0] + c)) <= max(16, 0.1 * a[1])]
                keep.sort()
                mono = []
                for a in keep:
                    if not mono or a[1] >= mono[-1][1] and a[0] > mono[-1][0] + 10:
                        mono.append(a)
                keep = mono
        if len(keep) >= 2:
            b, c = theil_sen([a[0] for a in keep], [a[1] for a in keep])
            if b and 0.05 <= b <= 1.5:
                m.update({"tier": "anchors", "rate": round(b, 4)})
            else:
                keep = []
        if not m["tier"]:
            ones = [a for a in an if a[0] > 50 and 0.05 <= a[1] / a[0] <= 1.5]
            if ones:
                one = sorted(ones, key=lambda a: a[1])[len(ones) // 2]
                keep = [one]
                m.update({"tier": "anchor_origin", "rate": round(one[1] / one[0], 4)})
        if m["tier"]:
            m["anchors"] = [[round(a[0], 1), a[1], a[2], a[3]] for a in keep]
            m["dropped"] = len(an) - len(keep)
            rates[(division(g), g["ew"])].append(m["rate"])
        v = votes.get(key, Counter())
        sides = ("n", "s") if g["ew"] else ("e", "w")
        a_ = v[(sides[0], 1)] + v[(sides[1], 0)]
        b_ = v[(sides[1], 1)] + v[(sides[0], 0)]
        if a_ >= 2 and a_ >= 3 * b_:
            m["odd"] = sides[0]
        elif b_ >= 2 and b_ >= 3 * a_:
            m["odd"] = sides[1]
        models[key] = m
    pooled = {}
    allr = sorted(r for rs in rates.values() for r in rs)
    for div in ("south", "north", "west"):
        for ew in (True, False):
            rs = sorted(rates.get((div, ew), []))
            src = rs if len(rs) >= 3 else allr
            if src:
                pooled[f"{div}_{'ew' if ew else 'ns'}"] = {"rate": round(src[len(src) // 2], 4), "streets": len(rs),
                                                           "from": "this division and axis" if len(rs) >= 3 else "every anchored street"}
    for key, m in models.items():
        if m.get("origin_t") is not None and not m["tier"]:
            g = groups[key]
            pr = pooled.get(f"{division(g)}_{'ew' if g['ew'] else 'ns'}")
            if pr:
                m.update({"tier": "rate", "rate": pr["rate"], "anchors": []})
    return models, pooled


def number_at(m, num):
    """A street number -> metres from the street's origin, along its numbering."""
    an = sorted((a[0], a[1]) for a in m.get("anchors", []))
    r = m["rate"]
    if m["tier"] == "anchors":
        if num <= an[0][1]:
            return an[0][0] + (num - an[0][1]) / r
        if num >= an[-1][1]:
            return an[-1][0] + (num - an[-1][1]) / r
        for (x0, n0), (x1, n1) in zip(an, an[1:]):
            if n0 <= num <= n1:
                return x0 if n1 == n0 else x0 + (num - n0) / (n1 - n0) * (x1 - x0)
    return num / r


VOCAB = set()


# ---------------------------------------------------------------------------
# THE BUILD.

TIER_GRADE = {"anchors": "inferred", "anchor_origin": "inferred", "rate": "reconstructed"}
NO_ESTIMATE = {"office", "hotel", "bank", "boarding", "photographer", "pawn", "auction"}


def h32(s):
    return int(hashlib.sha256(s.encode()).hexdigest()[:8], 16)


def workers(trade, kit, w, d, house=False):
    """A place's estimated hands (proprietor included): L-1871-occupancy-4007."""
    rule = TRADES[trade][3]
    storeys = STOREYS.get(kit, 2)
    foot = w * d
    if trade == "hotel":
        n = foot * storeys / 60
    elif isinstance(rule, str):
        per = float(rule[1:])
        floor = foot * (storeys if kit in ("factory", "warehouse") else 1)
        n = floor / 100 * per * (0.5 if kit == "industrial_shed" else 1)
    else:
        n = rule * (1 + 0.5 * max(0, storeys - 2)) if KIT_FORM.get(kit) == "block" and TRADES[trade][2] in ("retail", "block") else rule
    if house:
        n = min(n, 3)
    return max(1, min(400, int(round(n))))


def fronting(ctx_b, walls, groups):
    """Each filler's street (the named street its front looks at), chainage and side."""
    seg_group = {}
    for key, g in groups.items():
        for s in g["segs"]:
            seg_group[id(s)] = key
    grid = defaultdict(list)
    C = 80.0
    for key, g in groups.items():
        for s in g["segs"]:
            x0, x1 = sorted((s["a"][0], s["b"][0])); y0, y1 = sorted((s["a"][1], s["b"][1]))
            for i in range(int(math.floor(x0 / C)) - 1, int(math.floor(x1 / C)) + 2):
                for j in range(int(math.floor(y0 / C)) - 1, int(math.floor(y1 / C)) + 2):
                    grid[(i, j)].append(s)
    out = {}
    for b in ctx_b:
        kit = (walls.get(b["id"]) or [b["kit"]])[0]
        e, n = b["e"], b["n"]
        br = math.radians(b["bearing_deg"])
        f = (math.sin(br), math.cos(br))
        best = None
        for s in grid.get((int(math.floor(e / C)), int(math.floor(n / C))), []):
            ax, ay = s["a"]; bx, by = s["b"]
            dx, dy = bx - ax, by - ay
            L2 = dx * dx + dy * dy or 1e-9
            t = max(0.0, min(1.0, ((e - ax) * dx + (n - ay) * dy) / L2))
            px, py = ax + t * dx, ay + t * dy
            vx, vy = px - e, py - n
            dist = math.hypot(vx, vy)
            if dist > b["depth_m"] / 2 + s["width_m"] / 2 + s.get("walk_m", 3) + b.get("yard_m", 0) + 12 or dist < 1:
                continue
            if (vx * f[0] + vy * f[1]) / dist < (0.3 if groups[seg_group[id(s)]]["diag"] else 0.6):
                continue
            if not best or dist < best[0]:
                best = (dist, s)
        if best:
            g = groups[seg_group[id(best[1])]]
            t = chain(g, (e, n))
            p = at_chain(g, t)
            if g["ew"]:
                side = "n" if n > p[1] else "s"
            else:
                side = "e" if e > p[0] else "w"
            out[b["id"]] = (g["key"], t, side, kit)
        else:
            out[b["id"]] = (None, None, None, kit)
    return out


def on_fronts_faces(b, faces):
    """A filler whose front stands on one of directory_fronts.json's faces (the signs' own)."""
    br = math.radians(b["bearing_deg"])
    fe, fn = b["e"] + math.sin(br) * b["depth_m"] / 2, b["n"] + math.cos(br) * b["depth_m"] / 2
    for f in faces:
        (ax, ay), (bx, by) = f["a"], f["b"]
        dx, dy = bx - ax, by - ay
        L = math.hypot(dx, dy)
        ux, uy = dx / L, dy / L
        along = (fe - ax) * ux + (fn - ay) * uy
        off = -(fe - ax) * uy + (fn - ay) * ux
        if abs(off) > f["half_m"] + 9 or abs(off) < f["half_m"] - 4:
            continue
        side = ("n" if fn > ay + uy * along else "s") if abs(dx) > abs(dy) else ("e" if fe > ax + ux * along else "w")
        if side != f["side"]:
            continue
        t = (along - f["cross_half_m"][0]) / (L - f["cross_half_m"][0] - f["cross_half_m"][1])
        if -0.03 <= t <= 1.03:
            return f["id"]
    return None


# Printed classified pages, keyed by the djvu.txt line in the committed OCR extraction.
# Both firms have an attested address but no identified building (T-3990).
REVIEWED_ADDRESSES = {
    260040: (46, 48),    # Bradley & Banks, p. 977, Internet Archive image 972.
    272137: (192, 192),  # Farmers Hotel, John Kessel, p. 1030, image 1027.
}

# T-4196: businesses the ALPHABETICAL directory prints with an address of business and the
# classified list does not carry (its 'Boarding Houses', p. 986, has no Clark Street house at 441).
# Each line was read on the printed page image, not the OCR alone. They are placed after the
# classified listings have their buildings, so no classified placement moves. A line's number may
# lie where its street's numbering is only extrapolated, so each one names the block face the
# sources put it on (`between` its cross streets, on `side`) and, where a source says so, the
# landmark it stood across the way from (`opposite`, data/landmarks/1871.json); it takes the
# nearest free building of its trade's form on that face to that point. `place_note` says what the
# place rests on, and `later` what a later source says of the same house (cited, never shown as 1871).
ALPHABETICAL = [
    {"name": "C. V. Watson", "trade": "boarding", "street": "|clark|", "number": 441, "page": 927, "line": 246165,
     "image": "n922", "printed": "Watson C. V. boardinghouse, 441 Clark",
     "side": "e", "between": ["W|polk|", "W|taylor|"], "opposite": "st_peters_clark_polk_1871",
     "place": "441 South Clark Street, east side, between Polk and Taylor Streets, across Clark Street from St. Peter's church",
     "place_note": "Clark Street's numbers are anchored only as far as No. 159, at Monroe Street; read on at the "
                   "anchors' rate they would put No. 441 just south of Taylor Street, a block further on. The house "
                   "is set where two later accounts put it instead: W. T. Stead (1894, p. 239) has a Catholic church "
                   "'just across the way' from Carrie Watson's house in Clark Street, and the one Catholic church on "
                   "that stretch of the street is St. Peter's, at the south-west corner of Polk (Andreas, vol. 2, "
                   "p. 400); Herbert Asbury (1940, p. 136) puts No. 441 South Clark 'between Polk and Taylor'. Which "
                   "building on the block face it was is not known; this is the one across from the church "
                   "(reconstructed).",
     "place_sources": ["stead_1894_if_christ_came_to_chicago", "andreas_1885_v2", "asbury_1940_gem_of_the_prairie"],
     "later": {"value": "Carrie V. Watson, 441 S. Clark St., in W. T. Stead's If Christ Came to Chicago (1894)",
               "confidence": "inferred", "sources": ["stead_1894_if_christ_came_to_chicago"],
               "note": "Stead prints 'Carrie V. Watson, 441 S. Clark St.' among the city's personal-property "
                       "assessments of 1893 (p. 444), and writes that Carrie Watson's brown stone house in Clark "
                       "Street, a brothel, 'has long been one of the scandals of Chicago. She was there before the "
                       "fire and is there still' (p. 239). That the directory's C. V. Watson at the same number in "
                       "1871 is she is inferred from the name and the number."}},
]
IA_PAGE = "https://archive.org/details/edwardsannualdir141871chic/page/{}"

# T-4193 / T-4192: named ROOMS. Institutions, libraries, baths, banks and telegraph offices the
# 1871 directory prints with an address that falls inside a building the town draws: a college
# kept in rooms upstairs, a dispensary, a bank's office. Each line was read on the printed page
# image (`image`, the Internet Archive leaf), not the OCR alone; `line` is its djvu.txt line. They
# are a card row on the building, apart from the occupancy's fillers and listings (no business
# moves for them, and no estimate or worker count is made). `at` says how the building is found:
#   {"street", "numbers"}    the printed number on its street. On the 74 downtown faces
#                            (directory_fronts.json) the face whose numbers and parity hold it, at
#                            its share of the face's span, as the directory signs place a firm;
#                            elsewhere the street's own numbering, only where it is anchored and
#                            has a side.
#   {"block"}                the named block it is printed in (block_names.json): the front its
#                            name is lettered on.
#   {"street", "corner", "cross"}  the corner the book prints, in the quarter it names.
# A line with `not_placed` is a reviewed line no drawn building carries; the reason is printed.
# The listing is attested; the building is inferred (a face's numbering, an anchored street's,
# a printed corner or a named block), never better (docs/LIBERTIES.md L-1871-rooms-4193).
RECORD = "City and County Record"
ROOMS = [
    # Edwards p. 48, the City and County Record (leaf n39).
    {"id": "bryant_stratton_1871", "name": "Bryant and Stratton Business Institute", "what": "a business college",
     "heading": f"{RECORD}, 'Academies and Seminaries, etc.'", "page": 48, "image": "n39", "line": 5612,
     "printed": "THE BRYANT AND STRATTON BUSINESS INSTITUTE—Larmon Block. Clark, cor. Washington.",
     "at": {"block": "larmon_block"}},
    {"id": "dyhrenfurth_high_school_1871", "name": "Dyhrenfurth's Educational and High School", "what": "a school",
     "heading": f"{RECORD}, 'Academies and Seminaries, etc.'", "page": 48, "image": "n39", "line": 5621,
     "printed": "DYHRENFURTH'S EDUCATIONAL AND HIGH SCHOOL—122 and 124 Randolph.",
     "at": {"street": "|randolph|", "numbers": [122, 124]}},
    {"id": "dyhrenfurth_ladies_seminary_1871", "name": "Dyhrenfurth's Ladies' Seminary", "what": "a seminary for young women",
     "heading": f"{RECORD}, 'Academies and Seminaries, etc.'", "page": 48, "image": "n39", "line": 5624,
     "printed": "DYHRENFURTH'S LADIES SEMI ARY—124 Randolph.",
     "at": {"street": "|randolph|", "numbers": [124]}},
    {"id": "dyhrenfurth_commercial_college_1871", "name": "Dyhrenfurth's Commercial College", "what": "a commercial college",
     "heading": f"{RECORD}, 'Academies and Seminaries, etc.'", "page": 48, "image": "n39", "line": 5627,
     "printed": "DYHRENFURTH'S COMMERCIAL COLLEGE—116 and 118 Randolph.",
     "at": {"street": "|randolph|", "numbers": [116, 118]}},
    {"id": "conservatory_of_music_1871", "name": "Chicago Conservatory of Music", "what": "a music school",
     "heading": f"{RECORD}, 'Colleges and Seminaries'", "page": 48, "image": "n39", "line": 5644,
     "printed": "CHICAGO CONSERVATORY OF MUSIC—211 Wabash av.",
     "not_placed": "Wabash Avenue's numbers have no side in the town's street numbering (no corner the book prints "
                   "with a quarter and a number votes one), so which side of the avenue No. 211 stood on is not known."},
    {"id": "law_department_1871", "name": "Law Department of the University of Chicago", "what": "a law school, in rooms 32 and 34",
     "heading": f"{RECORD}, 'Colleges and Seminaries'", "page": 48, "image": "n39", "line": 5650,
     "printed": "LAW DEPARTMENT OF THE UNIVERSITY OF CHICAGO—Rooms 32 and 34 Oriental building, 122 LaSalle.",
     "at": {"street": "|lasalle|", "numbers": [122]}},
    {"id": "college_of_pharmacy_1871", "name": "Chicago College of Pharmacy", "what": "a college of pharmacy",
     "heading": f"{RECORD}, 'Medical Institutions, Colleges and Societies'", "page": 48, "image": "n39", "line": 5667,
     "printed": "CHICAGO COLLEGE OF PHARMACY—77 Dearborn.",
     "at": {"street": "|dearborn|", "numbers": [77]}},
    {"id": "charity_dispensary_1871", "name": "Charity Dispensary of Chicago", "what": "a dispensary's office",
     "heading": f"{RECORD}, 'Medical Institutions, Colleges and Societies'", "page": 48, "image": "n39", "line": 5675,
     "printed": "CHARITY DISPENSARY OF CHICAGO—Office, Indiana, cor. N. Dearborn. Rush Medical College building.",
     "not_placed": "Its office is in the Rush Medical College building, which the town draws as a structure of its own "
                   "(rush_medical_college_1871) with its own card; this list writes only the generated buildings' cards."},
    {"id": "hahnemann_dispensary_1871", "name": "Hahnemann College Dispensary", "what": "a free dispensary",
     "heading": f"{RECORD}, 'Medical Institutions, Colleges and Societies'", "page": 48, "image": "n39", "line": 5678,
     "printed": "HAHNEMANN COLLEGE DISPENSARY.—East side Cottage Grove av. nr. 29th. Open for the medical and surgical "
                "treatment of the sick poor of the city, each day, except Sundays, throughout the year.",
     "not_placed": "No number: it is printed at the Hahnemann Medical College's own address (east side of Cottage Grove "
                   "Avenue near 29th Street), and the college is drawn as a structure of its own "
                   "(hahnemann_medical_college_1871) with its own card."},
    {"id": "brainard_dispensary_1871", "name": "Brainard Free Dispensary", "what": "a free dispensary",
     "heading": f"{RECORD}, 'Medical Institutions, Colleges and Societies'", "page": 48, "image": "n39", "line": 5684,
     "printed": "THE BRAINARD FREE DISPENSARY.—Jefferson, ne. cor. Randolph.",
     "at": {"street": "N|jefferson|", "corner": "ne", "cross": "W|randolph|"}},
    {"id": "bennett_college_1871", "name": "Bennett College of Eclectic Medicine and Surgery", "what": "a medical college",
     "heading": f"{RECORD}, 'Medical Institutions, Colleges and Societies'", "page": 48, "image": "n39", "line": 5687,
     "printed": "BENNETT COLLEGE OF ECLECTIC MEDICINE AND SURGERY—180 and 182 Washington.",
     "at": {"street": "|washington|", "numbers": [180, 182]}},
    {"id": "old_ladies_home_1871", "name": "Old Ladies' Home", "what": "a home for aged women",
     "heading": f"{RECORD}, 'Hospitals and Asylums: Asylums'", "page": 48, "image": "n39", "line": 5750,
     "printed": "OLD LADIES' HOME—Kimball block, Indiana av. bet. 26th and 27th.",
     "not_placed": "The line gives a block, not a number or a side; the alphabetical list's 'Old Ladies Home ... 1245 "
                   "Indiana av.' (OCR line 180984) is a number on a street numbered only at the pooled rate and with "
                   "no side, so neither the block face nor the building is known."},
    {"id": "chicago_law_institute_1871", "name": "Chicago Law Institute", "what": "a law library, in room 48",
     "heading": f"{RECORD}, 'Libraries—Reading Rooms'", "page": 48, "image": "n39", "line": 5781,
     "printed": "CHICAGO LAW INSTITUTE—Room 48 Court House. Julius Rosenthal, librarian.",
     "not_placed": "Its room is in the Court House, which the town draws as a structure of its own "
                   "(cook_county_court_house_1871) with its own card."},
    {"id": "chicago_library_association_1871", "name": "Chicago Library Association", "what": "a library and reading room",
     "heading": f"{RECORD}, 'Libraries—Reading Rooms'", "page": 48, "image": "n39", "line": 5784,
     "printed": "CHICAGO LIBRARY ASSOCIATION—Library and reading room 50 LaSalle.",
     "at": {"street": "|lasalle|", "numbers": [50]}},
    {"id": "union_catholic_library_1871", "name": "Union Catholic Library Association", "what": "a library",
     "heading": f"{RECORD}, 'Libraries—Reading Rooms'", "page": 48, "image": "n39", "line": 5798,
     "printed": "UNION CATHOLIC LIBRARY ASSOCIATION—151 and 153 Monroe.",
     "not_placed": "Monroe Street's numbers are read only at the pooled rate (no anchor) and have no side, so the "
                   "block face is not known."},
    {"id": "ymca_library_1871", "name": "Young Men's Christian Association library", "what": "a library and reading rooms",
     "heading": f"{RECORD}, 'Libraries—Reading Rooms'", "page": 48, "image": "n39", "line": 5801,
     "printed": "YOUNG MEN'S CHRISTIAN ASSOCIATION—Library and reading rooms, Insurance building, Arcade court.",
     "not_placed": "No number: the Insurance building on Arcade Court, which is not one of the town's numbered faces "
                   "and is not drawn as a named building (Andreas engraves it only in ruins)."},
    # Edwards p. 982, classified 'Baths' (leaf n977).
    {"id": "hettich_baths_1871", "name": "W. A. Hettich", "what": "baths",
     "heading": "classified directory, 'Baths'", "page": 982, "image": "n977", "line": 261157,
     "printed": "Hettich W. A. 135 Randolph", "at": {"street": "|randolph|", "numbers": [135]}},
    {"id": "prescott_baths_1871", "name": "Medicated Sulphur and Vapor Baths", "what": "baths, kept by Joel Prescott, M. D.",
     "heading": "classified directory, 'Baths'", "page": 982, "image": "n977", "line": 261159,
     "printed": "MEDICATED SULPHUR AND VAPOR BATHS, Joel Prescott, M. D. 175 Madison",
     "at": {"street": "|madison|", "numbers": [175]}},
    {"id": "oliver_turkish_baths_1871", "name": "R. W. Oliver's Turkish Baths", "what": "Turkish baths",
     "heading": "classified directory, 'Baths'", "page": 982, "image": "n977", "line": 261164,
     "printed": "Oliver R. W. (Turkish Baths.) 32 Washington", "at": {"street": "|washington|", "numbers": [32]}},
    {"id": "soldan_ward_baths_1871", "name": "Soldan & Ward", "what": "baths",
     "heading": "classified directory, 'Baths'", "page": 982, "image": "n977", "line": 261167,
     "printed": "Soldan & Ward, 92 State",
     "at": {"street": "|state|", "numbers": [92], "within": "st_james_hotel_1871", "sources": ["andreas_1885_v2"],
            "why": "Andreas (vol. 2, p. 508) says the hotel at State and Washington took in 'Nos. 92, 94, 96 and 98' "
                   "State."}},
    {"id": "becker_baths_1871", "name": "John Becker", "what": "baths",
     "heading": "classified directory, 'Baths'", "page": 982, "image": "n977", "line": 261155,
     "printed": "Becker John, Clark, ne. cor. Randolph",
     # round 4: re-read at the corner it prints, as the round-3 rules read a corner (UNDER_STRUCTURES).
     "at": {"street": "|clark|", "corner": "ne", "cross": "|randolph|"}},
    {"id": "petillon_baths_1871", "name": "Petillon Bros.", "what": "baths",
     "heading": "classified directory, 'Baths'", "page": 982, "image": "n977", "line": 261165,
     "printed": "Petillon Bros. Dearborn, se. cor. Madison",
     "not_placed": "Its corner is the Tribune building's: the same directory prints the Chicago Tribune at 'Dearborn, se. "
                   "cor. Madison' (p. 1054), and the Tribune building is drawn as a structure of its own "
                   "(tribune_building_1871) with its own card.", "liberty": "L-1871-offices-4192-r4"},
    {"id": "bennett_baths_1871", "name": "C. E. Bennett", "what": "baths",
     "heading": "classified directory, 'Baths'", "page": 982, "image": "n977", "line": 261156,
     "printed": "Bennett C. E. 100 State",
     "not_placed": "Already lettered on its front by the directory signs (directory_fronts.json), whose card names it."},
    {"id": "ribolla_baths_1871", "name": "Alexander Ribolla", "what": "baths",
     "heading": "classified directory, 'Baths'", "page": 982, "image": "n977", "line": 261166,
     "printed": "Ribolla Alexander, 111 Monroe",
     "not_placed": "Monroe Street's numbers are read only at the pooled rate and have no side (the occupancy already "
                   "carries this line as a business, reconstructed)."},
    # Edwards pp. 980-981, classified 'Banks' and 'Banks, For Savings' (leaves n975, n976).
    {"id": "chicago_clearing_house_1871", "name": "Chicago Clearing House", "what": "the banks' clearing house",
     "heading": "classified directory, 'Banks'", "page": 980, "image": "n975", "line": 260654,
     "printed": "Chicago Clearing House, Geo. A. Ives, manager, 82 Dearborn", "at": {"street": "|dearborn|", "numbers": [82]}},
    {"id": "city_national_bank_1871", "name": "City National Bank", "what": "a national bank",
     "heading": "classified directory, 'Banks'", "page": 980, "image": "n975", "line": 260657,
     "printed": "City National Bank, A. D. Reed, pres. A. B. Miner, asst. cash. 156 Washington",
     "at": {"street": "|washington|", "numbers": [156]}},
    {"id": "commercial_national_bank_1871", "name": "Commercial National Bank", "what": "a national bank",
     "heading": "classified directory, 'Banks'", "page": 980, "image": "n975", "line": 260661,
     "printed": "COMMERCIAL NATIONAL BANK, H. F. Eames, pres. M. D. Buchanan, cash. 55 Dearborn",
     "at": {"street": "|dearborn|", "numbers": [55]}},
    {"id": "germania_bank_1871", "name": "Germania Bank", "what": "a bank",
     "heading": "classified directory, 'Banks'", "page": 980, "image": "n975", "line": 260692,
     "printed": "GERMANIA BANK, C. Knobelsdorff, pres. W. J. Haller, cash. 40 Clark", "at": {"street": "|clark|", "numbers": [40]}},
    {"id": "international_mutual_trust_1871", "name": "International Mutual Trust Co.", "what": "a trust company",
     "heading": "classified directory, 'Banks'", "page": 980, "image": "n975", "line": 260701,
     "printed": "INTERNATIONAL MUTUAL TRUST CO., B. Loewenthal, pres. Julius Busch, vice pres. F. A. Hoffmann, cash. "
                "R. Schloesser, asst. cash. 147 and 149 Randolph",
     "at": {"street": "|randolph|", "numbers": [147, 149]}},
    {"id": "marine_company_1871", "name": "Marine Company of Chicago", "what": "a bank",
     "heading": "classified directory, 'Banks'", "page": 980, "image": "n975", "line": 260711,
     "printed": "MARINE COMPANY of Chicago, J. Young Scammon, pres. ... Eugene C. Long, treas. 156 Lake",
     "not_placed": "The sources disagree: an even number puts it on the north side of Lake Street, but its office was "
                   "probably the Marine Bank building at Lake and LaSalle's south-east corner, drawn as its own structure "
                   "(directory_fronts.json records the same conflict)."},
    {"id": "mechanics_national_bank_1871", "name": "Mechanics National Bank", "what": "a national bank",
     "heading": "classified directory, 'Banks'", "page": 980, "image": "n975", "line": 260717,
     "printed": "MECHANICS NATIONAL BANK J. Young Scammon, pres. ... 154 Lake",
     "not_placed": "J. Young Scammon's second bank, with the Marine Company's conflict: its even number and the Marine "
                   "Bank building disagree about the side of Lake Street."},
    {"id": "merchants_national_bank_1871", "name": "Merchants National Bank", "what": "a national bank",
     "heading": "classified directory, 'Banks'", "page": 980, "image": "n975", "line": 260721,
     "printed": "Merchants National Bank, C. B. Blair, pres. H. C. Wilson, sec. 108 and 110 LaSalle",
     "at": {"street": "|lasalle|", "numbers": [108, 110]}},
    {"id": "national_bank_of_commerce_1871", "name": "National Bank of Commerce", "what": "a national bank",
     "heading": "classified directory, 'Banks'", "page": 980, "image": "n975", "line": 260724,
     "printed": "NATIONAL BANK OF COMMERCE, B. F. Hadduck, pres. E. Maynard, cash 83 Dearborn",
     "at": {"street": "|dearborn|", "numbers": [83]}},
    {"id": "national_loan_trust_1871", "name": "National Loan & Trust Co.", "what": "a loan and trust company",
     "heading": "classified directory, 'Banks'", "page": 980, "image": "n975", "line": 260728,
     "printed": "NATIONAL LOAN & TRUST CO., George C. Smith, pres. Lester Bradner, jr. vice pres. W. H. Park, cash. 92 LaSalle",
     "at": {"street": "|lasalle|", "numbers": [92]}},
    {"id": "prairie_state_loan_1871", "name": "Prairie State Loan and Trust Co.", "what": "a loan and trust company",
     "heading": "classified directory, 'Banks'", "page": 981, "image": "n976", "line": 260752,
     "printed": "Prairie State Loan and Trust Co. Bacon Wheeler, pres. C. B. Meyer, cash. 95 W. Randolph",
     "not_placed": "West Randolph Street's numbers are anchored but have no side, so the block face is not known."},
    {"id": "real_estate_loan_trust_1871", "name": "Real Estate Loan & Trust Co.", "what": "a loan and trust company",
     "heading": "classified directory, 'Banks'", "page": 981, "image": "n976", "line": 260756,
     "printed": "REAL ESTATE LOAN & TRUST CO., Benj. Lombard, pres. ... 105 and 107 Monroe",
     "not_placed": "Monroe Street's numbers are read only at the pooled rate and have no side."},
    {"id": "traders_national_bank_1871", "name": "Traders National Bank", "what": "a national bank",
     "heading": "classified directory, 'Banks'", "page": 981, "image": "n976", "line": 260769,
     "printed": "TRADERS NATIONAL BANK, J. O. Rutter, pres. Thomas P. Tallman, cash. 44 Clark",
     "at": {"street": "|clark|", "numbers": [44]}},
    {"id": "union_insurance_trust_1871", "name": "Union Insurance & Trust Co.", "what": "an insurance and trust company",
     "heading": "classified directory, 'Banks'", "page": 981, "image": "n976", "line": 260774,
     "printed": "UNION INSURANCE & TRUST CO., Stephan W. Rawson, pres. Wm. B. Hoswell, cash. 133 Dearborn",
     "at": {"street": "|dearborn|", "numbers": [133]}},
    {"id": "german_savings_bank_1871", "name": "German Savings Bank", "what": "a savings bank",
     "heading": "classified directory, 'Banks, For Savings'", "page": 981, "image": "n976", "line": 260790,
     "printed": "German Savings Bank, H. Greenebaum, pres. A. Wise, cash. 34 and 36 LaSalle",
     "at": {"street": "|lasalle|", "numbers": [34, 36]}},
    {"id": "merchants_farmers_mechanics_savings_1871", "name": "Merchants, Farmers and Mechanics Savings Bank",
     "what": "a savings bank", "heading": "classified directory, 'Banks, For Savings'", "page": 981, "image": "n976",
     "line": 260798,
     "printed": "MERCHANTS, FARMERS AND MECHANICS SAVINGS BANK, exclusively a Savings Bank. Sydney Myers, cash. 13 Clark",
     "at": {"street": "|clark|", "numbers": [13]}},
    # Edwards p. 1102, classified 'Telegraph Colleges' and 'Telegraph Companies' (leaf n1103).
    {"id": "porter_telegraph_college_1871", "name": "Porter's National Telegraph College", "what": "a telegraph school, in room 9",
     "heading": "classified directory, 'Telegraph Colleges'", "page": 1102, "image": "n1103", "line": 287438,
     "printed": "Porter's National Telegraph College, E. Payson Porter, propr. office, room 9, 124 Washington",
     "at": {"street": "|washington|", "numbers": [124]}},
    {"id": "atlantic_pacific_telegraph_1871", "name": "Atlantic & Pacific Telegraph Co.", "what": "a telegraph office",
     "heading": "classified directory, 'Telegraph Companies'", "page": 1102, "image": "n1103", "line": 287443,
     "printed": "Atlantic & Pacific Telegraph Co. 128 Washington", "at": {"street": "|washington|", "numbers": [128]}},
    {"id": "great_western_telegraph_1871", "name": "Great Western Telegraph Co.", "what": "a telegraph office",
     "heading": "classified directory, 'Telegraph Companies'", "page": 1102, "image": "n1103", "line": 287445,
     "printed": "Great Western Telegraph Co. D. A. Gage, pres. J. R. Doolittle, jr sec. A. H. Bliss, gen. supt. 84 LaSalle",
     "at": {"street": "|lasalle|", "numbers": [84]}},
    {"id": "pacific_atlantic_telegraph_1871", "name": "Pacific & Atlantic Telegraph Co.", "what": "a telegraph office",
     "heading": "classified directory, 'Telegraph Companies'", "page": 1102, "image": "n1103", "line": 287449,
     "printed": "Pacific & Atlantic Telegraph Co. office, 91 Clark", "at": {"street": "|clark|", "numbers": [91]}},
    {"id": "western_union_telegraph_1871", "name": "Western Union Telegraph Co.", "what": "a telegraph office",
     "heading": "classified directory, 'Telegraph Companies'", "page": 1102, "image": "n1103", "line": 287451,
     "printed": "Western Union Telegraph Co. R. C. Rankin, manager, 94 and 96 LaSalle",
     "at": {"street": "|lasalle|", "numbers": [94, 96]}},
]
ROOM_LIBERTY = "L-1871-rooms-4193"
BLOCK_NAMES = ROOT / "data" / "context" / "1871" / "block_names.json"
# A front takes a room when the number's place along its face falls within this share of the
# face of the front's own span (the directory signs' slack for a street firm, city-signs-1871.js).
ROOM_SLACK = 0.06
# T-4192 round 4: on an anchored street, a printed number past the book's last anchor is read on at
# the anchors' rate no further than this (about a block and a half at the book's 34 numbers a
# block). Round 3 found Clark Street's No. 441, 282 numbers past its last anchor, a block out.
ROOM_REACH = 50
OFFICE_LIBERTY = "L-1871-offices-4192-r4"

# T-4192 round 4 (and T-4193): the newspaper and publication offices and the small hotels of Edwards'
# classified directory, each line read on the printed page image (leaves n1050-n1051 for 'Newspapers
# and Publications', pp. 1053-1054; leaves n1027-n1028 for 'Hotels', pp. 1030-1031). The Tribune and
# the Times are drawn as structures of their own and are not repeated here. A hotel (`whole`) takes the
# whole building, its name heading the card, where that building is a lodging form nothing else names;
# otherwise it is one of the building's rooms (place_rooms; docs/LIBERTIES.md L-1871-offices-4192-r4).
PAPERS = "classified directory, 'Newspapers and Publications'"
HOTELS = "classified directory, 'Hotels'"
NO_SIDE = ("{st}'s numbers are read only at the pooled rate and have no side, so the block face is not known.")
NO_SIDE_ANCHORED = ("{st}'s numbers are anchored but have no side, so the block face is not known.")


def _r4(rid, name, what, heading, line, printed, at=None, why=None, whole=False):
    if heading == PAPERS:
        page, image = (1053, "n1050") if line < 277400 else (1054, "n1051")
    else:
        page, image = (1030, "n1027") if line < 272160 else (1031, "n1028")
    r = {"id": rid, "name": name, "what": what, "heading": heading, "page": page, "image": image, "line": line,
         "printed": printed, "liberty": OFFICE_LIBERTY}
    if why:
        r["not_placed"] = why
    else:
        r["at"] = at
    if whole:
        r["whole"] = True
    return r


def _m(*n, **kw):
    return {"street": "|madison|", "numbers": list(n), **kw}


def _w(*n, **kw):
    return {"street": "|washington|", "numbers": list(n), **kw}


def _c(*n, **kw):
    return {"street": "|clark|", "numbers": list(n), **kw}


def _d(*n, **kw):
    return {"street": "|dearborn|", "numbers": list(n), **kw}


def _l(*n, **kw):
    return {"street": "|lasalle|", "numbers": list(n), **kw}


def _rd(*n, **kw):
    return {"street": "|randolph|", "numbers": list(n), **kw}


N_CLARK = NO_SIDE.format(st="North Clark Street")
MONROE = NO_SIDE.format(st="Monroe Street")
FIFTH = NO_SIDE.format(st="Fifth Avenue")
SHERMAN = NO_SIDE.format(st="Sherman Street")
N_WELLS = NO_SIDE.format(st="North Wells Street")
W_LAKE = NO_SIDE.format(st="West Lake Street")
W_RANDOLPH = NO_SIDE_ANCHORED.format(st="West Randolph Street")
KINZIE = ("Kinzie Street's numbers rest on one anchor and the numbering's origin, with no side, so the block "
          "face is not known.")
ARCADE = ("No number: the Young Men's Christian Association's rooms on Arcade Court, which is not one of the town's "
          "numbered faces (the round-3 library line has the same reason).")
LOMBARD = ("No number: rooms in the Lombard Block, which the directory's list of blocks as read for the town "
           "(block_names.json) does not place on a drawn front.")
NO_QUARTER = "Printed at a corner without its quarter, so which of the four corners is not known."
ALREADY = "Already named on its building's card: the occupancy carries this line as that building's business ({how})."

ROOMS_R4 = [
    # Daily papers (the Tribune and the Times are structures of their own).
    _r4("evening_journal_1871", "Chicago Evening Journal", "a newspaper office", PAPERS, 277372,
        "CHICAGO EVENING JOURNAL, C. L. Wilson, editor and propr, 46 Dearborn", _d(46)),
    _r4("evening_mail_1871", "Chicago Evening Mail", "a newspaper office", PAPERS, 277376,
        "CHICAGO EVENING MAIL, Chicago Evening Mail Co. publishers, 106 Madison", _m(106)),
    _r4("evening_post_1871", "Chicago Evening Post", "a newspaper office", PAPERS, 277381,
        "CHICAGO EVENING POST, Post Printing Co. publishers, 104 Madison", _m(104)),
    _r4("chicago_republican_1871", "Chicago Republican", "a daily and weekly newspaper's office", PAPERS, 277422,
        "CHICAGO REPUBLICAN, (dailey and weekly), 93 Washington", _w(93)),
    _r4("chicago_union_1871", "Chicago Union", "a newspaper office", PAPERS, 277425,
        "Chicago Union, R. Michaelis, editor, 231 Randolph, and 106 Madison",
        _m(106, note="The line prints a second address, 231 Randolph; the card is on the building at 106 Madison, the "
                     "one of the two on the directory's numbered faces.")),
    _r4("chicago_commercial_bulletin_1871", "Chicago Commercial Bulletin", "a daily and weekly paper's office", PAPERS,
        277355, "Chicago Commercial Bulletin (daily and weekly), Howard, White & Crowell, publishers, 156 Washington", _w(156)),
    _r4("journal_of_commerce_1871", "Chicago Journal of Commerce", "a newspaper office", PAPERS, 277387,
        "CHICAGO JOURNAL OF COMMERCE, Tappan, McKillop & Co. proprs. entrance, 67 State",
        {"street": "|state|", "numbers": [67]}),
    _r4("freie_presse_1871", "Die Freie Presse", "a German newspaper's office", PAPERS, 277437,
        "Die Frie Presse, Richard Michaelis, editor, office 172 Washington", _w(172)),
    _r4("evening_lamp_1871", "Evening Lamp", "a publication's office", PAPERS, 277440,
        "Evening Lamp, A. N. Kellogg, propr. 110 and 112 Madison",
        why="No shop or business block of two storeys or more stands where the directory's numbering of the face puts "
            "No. 110 (the fronts there are drawn as dwellings, to their 1868-9 Sanborn outlines), so the building is not known."),
    _r4("illinois_staats_zeitung_1871", "Illinois Staats Zeitung", "a German newspaper's office", PAPERS, 277461,
        "ILLINOIS STAATS ZEITUNG, Illinois Staats Zeitung Co. publishers, A. C. Hesing, pres. C. P. Pietsch, sec. 104 Madison",
        why="Already lettered on its front: the directory signs letter the Illinois Staats Zeitung Co. at 104 Madison "
            "(directory_fronts.json), and the Staats Zeitung Building's name is lettered on that block face (block_names.json)."),
    _r4("illinois_volks_zeitung_1871", "Illinois Volks Zeitung", "a German newspaper's office", PAPERS, 277466,
        "ILLINOIS VOLKS ZEITUNG, German Printing and Publishing Co. publishers, 124 5th av.", why=FIFTH),
    # Weekly, monthly and other papers and publications.
    _r4("art_review_1871", "Art Review", "a publication's office", PAPERS, 277335,
        "Art Review. J. J. Ormand, publisher. 115 Madison", _m(115)),
    _r4("augustana_1871", "Augustana", "a Swedish paper's office", PAPERS, 277336,
        "Augustana, T. N. Hasselquist and A. R. Cervin, editors, 139 N. Clark", why=N_CLARK),
    _r4("boquet_programme_1871", "Boquet Programme", "a publication's office", PAPERS, 277339,
        "Boquet Programme, J. J. Ormand, publisher, 115 Madison", _m(115)),
    _r4("chicago_advertiser_1871", "Chicago Advertiser", "a paper's office", PAPERS, 277342,
        "Chicago Advertiser, Cass & Co. proprs. 172 LaSalle", _l(172)),
    _r4("board_of_trade_report_1871", "Chicago Board of Trade Report", "a market paper's office", PAPERS, 277344,
        "CHICAGO BOARD OF TRADE REPORT, Joel Henry Wells, publisher, 114 Madison", _m(114)),
    _r4("chicago_city_directory_1871", "Chicago City Directory", "the directory's office", PAPERS, 277349,
        "CHICAGO CITY DIRECTORY, Richard Edwards, publisher, office, 164 Clark",
        why=ALREADY.format(how="placed by Clark Street's anchored numbering")),
    _r4("chicago_collector_1871", "Chicago Collector", "a publication's office, in room 9", PAPERS, 277352,
        "Chicago Collector, Morse, Hanna & Co. publishers, room 9, 145 Madison", _m(145)),
    _r4("commercial_express_1871", "Chicago Commercial Express", "a market paper's office", PAPERS, 277361,
        "CHICAGO COMMERCIAL EXPRESS, Joel Henry Wells, editor and publisher, 114 Madison", _m(114)),
    _r4("chicago_democrat_1871", "Chicago Democrat", "a weekly paper's office", PAPERS, 277366,
        "Chicago Democrat, H. S. Knapp, editor, published weekly, 154 Washington", _w(154)),
    _r4("dry_goods_price_list_1871", "Chicago Dry Goods Price List", "a trade paper's office", PAPERS, 277369,
        "Chicago Dry Goods Price List, Aug. C. Schooley, publisher, 45 Madison",
        why="No front looks onto Madison Street where the directory's numbering of the face puts No. 45, and no corner "
            "building's side fills that stretch, so the building is not known."),
    _r4("chicago_home_journal_1871", "Chicago Home Journal", "a paper's office", PAPERS, 277384,
        "Chicago Home Journal, J. H. Bascom, propr. 166 Randolph", _rd(166)),
    _r4("chicago_legal_news_1871", "Chicago Legal News", "a law paper's office, edited by Myra Bradwell", PAPERS, 277391,
        "Chicago Legal News, Mrs. Myra Bradwell, editress, 80 Washington", _w(80)),
    _r4("chicago_magazine_1871", "Chicago Magazine", "a magazine's office", PAPERS, 277394,
        "CHICAGO MAGAZINE, Mrs. M. L. Rayne, editor and propr. 110 Dearborn", _d(110)),
    _r4("chicago_medical_times_1871", "Chicago Medical Times", "a monthly's office", PAPERS, 277415,
        "Chicago Medical Times (monthly), John E. Hurlbut, editor, 129 Clark", _c(129)),
    _r4("chicago_railway_review_1871", "Chicago Railway Review", "a railway paper's office", PAPERS, 277418,
        "Chicago Railway Review, D. C. Brooks, publisher, rooms 49, 52 and 53, Lombard blk.", why=LOMBARD),
    _r4("chicago_cynosure_1871", "Chicago Cynosure", "a paper's office", PAPERS, 277428,
        "Chicago Cynosure, Rev. J. Blanchard, editor, 88 LaSalle", _l(88)),
    _r4("commercial_report_1871", "Commercial Report and Market Review", "a market paper's office", PAPERS, 277431,
        "Commercial Report and Market Review, Daley, Cowles & Dunkley, publishers, 84 and 86 LaSalle", _l(84, 86)),
    _r4("congregational_review_1871", "Congregational Review", "a bi-monthly's office", PAPERS, 277434,
        "Congregational Review, bi-monthly, G. S. F. Savage, publisher, 84 Washington", _w(84)),
    _r4("everybodys_paper_1871", "Everybody's Paper", "a paper's office", PAPERS, 277443,
        "Everybodys Paper, published by F. H. Revell, Y. M. C. A. 6 Arcade ct.", why=ARCADE),
    _r4("fremad_1871", "Fremad", "a Scandinavian paper's office, in room 5", PAPERS, 277446,
        "Fremad (Scandinavian), S. Beder, propr. room 5, 1 N. Clark", why=N_CLARK),
    _r4("hemlandet_1871", "Gamla och Nya Hemlandet", "a Swedish paper's office", PAPERS, 277449,
        "Gamla Och Nya Hemlandet, J. A. Enander, editor, 139 N. Clark", why=N_CLARK),
    _r4("gem_of_the_west_1871", "Gem of the West and Soldiers Friend", "a paper's office, in room 21", PAPERS, 277452,
        "Gem of the West and Soldiers Friend, C. A. Haviland, editor, room 21, Shepard blk",
        {"block": "shepard_building"}),
    _r4("heavenly_tidings_1871", "Heavenly Tidings", "a paper's office", PAPERS, 277455,
        "Heavenly Tidings, published by Y. M. C. A. 6 Arcade ct.", why=ARCADE),
    _r4("home_circle_1871", "Home Circle and Temperance Oracle", "a monthly's office, in room 12", PAPERS, 277457,
        "Home Circle and Temperance Oracle (monthly), room 12, 194 Clark", _c(194)),
    _r4("lakeside_monthly_1871", "Lakeside Monthly", "a monthly's office, in room 18", PAPERS, 277471,
        "Lakeside Monthly, Reed, Browne & Co. publishers, room 18, Tribune bldg.",
        why="Its room is in the Tribune building, which the town draws as a structure of its own "
            "(tribune_building_1871) with its own card."),
    _r4("life_boat_1871", "Life Boat", "a paper's office", PAPERS, 277474,
        "Life Boat, 115 and 117 Dearborn, E. C. Eggleston & John W. Dean, editors and proprs.", _d(115, 117)),
    _r4("lyceum_banner_1871", "Lyceum Banner", "a paper's office, in room 85", PAPERS, 277477,
        "Lyceum Banner, room 85, 137½ Madison", _m(137, display="137½ Madison")),
    _r4("manfords_magazine_1871", "Manford's Magazine", "a magazine's office, in room 32", PAPERS, 277478,
        "Manford's Magazine, E. Manford, publisher, 32 Reynolds blk.", {"block": "reynolds_block", "block_at": "Dearborn, sw. cor. Madison"}),
    _r4("missionaren_1871", "Missionaren", "a Swedish paper's office", PAPERS, 277481,
        "Missionaren, E. Norelius, editor, 139 N. Clark", why=N_CLARK),
    _r4("national_prohibitionist_1871", "National Prohibitionist", "a temperance paper's office, in room 1", PAPERS,
        277483, "NATIONAL PROHIBITIONIST, Prohibitionist Co. publishers, room 1, 169 Clark", _c(169)),
    _r4("sunday_school_teacher_1871", "National Sunday School Teacher", "a publication's office", PAPERS, 277488,
        "National Sunday School Teacher, Adams, Blackmer & Lyon Publishing Co. proprs. office 162 Clark", _c(162)),
    _r4("nw_christian_advocate_1871", "Northwestern Christian Advocate", "a church paper's office", PAPERS, 277492,
        "Northwestern Christian Advocate, Hitchcock & Walden, publishers, 66 Washington", _w(66)),
    _r4("nw_review_1871", "Northwestern Review", "a monthly's office", PAPERS, 277495,
        "Northwestern Review (monthly), R. R. Dearden, publisher, 33 Union bldg.",
        why="No street number: a room in the Union building, which the directory's list of blocks as read for the "
            "town (block_names.json) does not place on a drawn front."),
    _r4("nya_verlden_1871", "Nya Verlden", "a Swedish paper's office, in room 4", PAPERS, 277498,
        "Nya Verlden, A. Chaiser, propr. room 4, 1 N. Clark", why=N_CLARK),
    _r4("our_boys_1871", "Our Boys", "a paper's office", PAPERS, 277500,
        "Our Boys, F. K. Morrill, ed. and propr. 854 W. Madison", why=NO_SIDE_ANCHORED.format(st="West Madison Street")),
    _r4("present_age_madison_1871", "Present Age", "a publication's office", PAPERS, 277503,
        "Present Age, J. J. Ormond, publisher, 115 Madison", _m(115)),
    _r4("railroad_gazette_1871", "Railroad Gazette", "a railway paper's office", PAPERS, 277506,
        "RAILROAD GAZETTE, A. N. Kellogg, publisher and propr. 110 and 112 Madison",
        why="No shop or business block of two storeys or more stands where the directory's numbering of the face puts "
            "No. 110 (the fronts there are drawn as dwellings, to their 1868-9 Sanborn outlines), so the building is not known."),
    _r4("real_estate_journal_1871", "Real Estate and Building Journal", "a trade paper's office", PAPERS, 277511,
        "Real Estate and Building Journal, T. A. Hungerford & Co. publishers, 160 Washington", _w(160)),
    _r4("religio_philosophical_1871", "Religio-Philosophical Journal", "a paper's office", PAPERS, 277514,
        "Religio-Philosophical Journal, S. S. Jones, editor and propr. John Francis, associate editor, 187 Clark",
        why="No shop or business block of two storeys or more stands on the east side of Clark Street within 20 m of "
            "where the street's numbering, read on past its last anchor (No. 159), puts No. 187."),
    _r4("school_festival_1871", "School Festival", "a quarterly's office", PAPERS, 277518,
        "School Festival (quarterly), Alfred L. Sewell & Co. publishers, 80 Washington", _w(80)),
    _r4("showmans_guide_1871", "Showman's Rail Road Guide", "a guide's office, in room 18", PAPERS, 277521,
        "Showman's Rail Road Guide, A. W. Hall & Co. proprs. room 18, Crosby Opera House",
        why="Its room is in Crosby's Opera House, which the town draws as a structure of its own "
            "(crosbys_opera_house_1871) with its own card."),
    _r4("svenska_amerikanaren_1871", "Svenska Amerikanaren", "a Swedish weekly's office", PAPERS, 277524,
        "Svenska Amerikanaren (Swedish), published weekly, 158 Clark", _c(158)),
    _r4("the_advance_1871", "The Advance", "a church paper's office", PAPERS, 277527,
        "THE ADVANCE, W. H. Schuyler, publisher, 25 Lombard blk.", why=LOMBARD),
    _r4("american_builder_1871", "The American Builder", "a monthly's office", PAPERS, 277531,
        "The American Builder (monthly), Charles D. Lakey, publisher, 151 Monroe", why=MONROE),
    _r4("the_arts_1871", "The Arts", "a publication's office", PAPERS, 277534,
        "THE ARTS, J. M. Hirsch, publisher, 183 Lake", {"street": "|lake|", "numbers": [183]}),
    _r4("the_bright_side_1871", "The Bright Side", "a paper's office", PAPERS, 277538,
        "THE BRIGHT SIDE, The Bright Side Co. pub. 114 Madison", _m(114)),
    _r4("catholic_weekly_1871", "The Catholic Weekly", "a weekly's office", PAPERS, 277543,
        "The Catholic Weekly, Francis X. Brandecker, editor, 47 LaSalle", _l(47)),
    _r4("chicago_ledger_1871", "The Chicago Ledger", "a paper's office", PAPERS, 277546,
        "The Chicago Ledger, Bassett Bros. publishers, 95 and 97 W. Randolph", why=W_RANDOLPH),
    _r4("mercantile_journal_1871", "The Chicago Mercantile Journal", "a trade paper's office", PAPERS, 277550,
        "THE CHICAGO MERCANTILE JOURNAL, Jefferson & Wroe, publishers and proprs. 47 LaSalle", _l(47)),
    _r4("chicago_sun_1871", "The Chicago Sun", "a paper's office", PAPERS, 277554,
        "The Chicago Sun, H. L. & H. P. Goodall, publishers, Union Stock Yards",
        why="No street or number: printed only at the Union Stock Yards."),
    _r4("the_chronicle_1871", "The Chronicle", "a paper's office, in rooms 54 to 56", PAPERS, 277566,
        "The Chronicle, John J. W. O'Donoghue, propr. rooms 54, 55 and 56, 145 Madison", _m(145)),
    _r4("the_detector_1871", "The Detector", "a publication's office", PAPERS, 277569,
        "The Detector, Lunt, Tisher & Co. publishers, 166 Washington", _w(166)),
    _r4("family_circle_1871", "The Family Circle", "a paper's office", PAPERS, 277572,
        "The Family Circle, C. G. G. Paine, editor, 85 Washington", _w(85)),
    _r4("the_herald_1871", "The Herald", "a monthly's office", PAPERS, 277575,
        "The Herald (monthly), George I. Yeager, editor and publisher, 76 and 78 LaSalle", _l(76, 78)),
    _r4("trade_register_1871", "The Independent Trade Register", "a trade paper's office", PAPERS, 277578,
        "The Independent Trade Register, Lunt, Tisher & Co. publishers, 166 Washington", _w(166)),
    _r4("the_interior_1871", "The Interior", "a church paper's office, in room 6", PAPERS, 277582,
        "THE INTERIOR, W. S. Mills, publisher, room 6, 177 S. Clark", _c(177, display="177 S. Clark")),
    _r4("land_owner_1871", "The Land Owner", "a monthly's office, in room 15", PAPERS, 277585,
        "The Land Owner (monthly), J. M. Wing & Co. publishers and proprs. room 15, Shepard bldg.",
        {"block": "shepard_building"}),
    _r4("landwirth_1871", "Der Landwirth und Hausfreund", "a German paper's office", PAPERS, 277588,
        "The Landwirth & Hausfreund, published, 124 5th av",
        why=FIFTH + " (The occupancy already carries this line as a business, reconstructed.)"),
    _r4("little_corporal_1871", "The Little Corporal", "a children's magazine's office", PAPERS, 277590,
        "THE LITTLE CORPORAL, John C. Miller, pub. 6 Custom House pl.",
        why="Custom House Place is not drawn as a named street in the town, so the building is not known."),
    _r4("mechanic_inventor_1871", "The Mechanic and Inventor", "a monthly's office, in room 19", PAPERS, 277593,
        "The Mechanic and Inventor (monthly), Thomas S. Sprague, editor, room 19, 154 Madison",
        why="No front stands within reach of where the directory's numbering of the face puts No. 154 (the south side of "
            "Madison between Clark and LaSalle), so the building is not known."),
    _r4("the_national_1871", "The National", "a monthly's office", PAPERS, 277596,
        "The National (monthly), National Life Ins. Co. publishers, 109 Monroe", why=MONROE),
    _r4("new_covenant_1871", "The New Covenant", "a church paper's office", PAPERS, 277599,
        "The New Covenant, The N. W. Universalist Pub House, pubs. 144 Madison", _m(144)),
    _r4("prairie_farmer_1871", "The Prairie Farmer", "a weekly paper's office", PAPERS, 277602,
        "The Prairie Farmer, published weekly, Prairie Farmer Co. pubs. and props. 112 Monroe",
        why=MONROE + " (The occupancy already carries this line as a business, reconstructed.)"),
    _r4("peoples_weekly_1871", "The People's Weekly", "a weekly's office", PAPERS, 277605,
        "The People's Weekly, E. Searle, editor, 165 Washington", _w(165)),
    _r4("present_age_randolph_1871", "The Present Age", "a publication's office", PAPERS, 277608,
        "The Present Age, 106 Randolph", _rd(106)),
    _r4("the_reporter_1871", "The Reporter", "a paper's office", PAPERS, 277609,
        "The Reporter, Nichols & Co. pubs. 20 N. Clark", why=N_CLARK),
    _r4("the_restitution_1871", "The Restitution", "a church paper's office", PAPERS, 277610,
        "The Restitution, Thomas Wilson, editor, 191 Dearborn", _d(191)),
    _r4("the_spectator_1871", "The Spectator", "a paper's office", PAPERS, 277612,
        "The Spectator, J. H. & C. M. Goodsell, pubs. 156 and 158 Washington", _w(156, 158)),
    _r4("the_standard_1871", "The Standard", "a church paper's office", PAPERS, 277615,
        "The Standard, Church & Goodman, editors and proprs. 110 Dearborn", _d(110)),
    _r4("sunday_school_helper_1871", "The Sunday School Helper", "a publication's office", PAPERS, 277618,
        "The Sunday School Helper, S. A. Briggs, editor, 144 Madison", _m(144)),
    _r4("workingmans_advocate_1871", "The Workingman's Advocate", "a labour paper's office", PAPERS, 277622,
        "THE WORKINGMAN'S ADVOCATE, A. C. Cameron, pub. 155 Clark", _c(155)),
    _r4("young_messenger_1871", "The Young Messenger", "a paper's office, in room 21", PAPERS, 277625,
        "The Young Messenger, W. T. Dwight, editor, 21 Larmon blk.", {"block": "larmon_block"}),
    _r4("western_catholic_1871", "Western Catholic", "a church paper's office", PAPERS, 277628,
        "Western Catholic, Dee & Co. publishers, 141 Madison", _m(141)),
    _r4("western_railway_guide_1871", "Western Railway Guide", "a monthly railway guide's office", PAPERS, 277631,
        "WESTERN RAILWAY GUIDE, monthly, Rand, McNally & Co. pubs. 49, 51 and 53 Clark",
        _c(49, 51, 53, display="49, 51 and 53 Clark")),
    _r4("western_rural_1871", "Western Rural", "a farm paper's office", PAPERS, 277636,
        "WESTERN RURAL, H. N. F. Lewis, editor and propr. 113 Madison", _m(113)),
    _r4("young_folks_rural_1871", "Young Folks' Rural", "a children's paper's office", PAPERS, 277640,
        "YOUNG FOLKS' RURAL, H. N. F. Lewis, editor and propr. 113 Madison", _m(113)),
    _r4("young_pilot_1871", "Young Pilot", "a monthly's office, in room 7", PAPERS, 277643,
        "Young Pilot (monthly), Franklin H. Tinker, pub. room 7, 148 Madison", _m(148)),
    # The small hotels of the classified 'Hotels' heading that no drawn structure, named block or listing
    # names (the Tremont, Sherman, Briggs, Palmer and the rest stand as structures of their own).
    _r4("brevoort_house_1871", "Brevoort House", "a hotel", HOTELS, 272077,
        "Brevoort House, G. A. Farnham, propr. 5th av. sw. cor. Monroe",
        {"street": "|5|av", "corner": "sw", "cross": "|monroe|", "display": "5th av., sw. cor. Monroe"}, whole=True),
    _r4("hutchinsons_european_hotel_1871", "Hutchinson's European Hotel", "a hotel", HOTELS, 272183,
        "Hutchinson's European Hotel, E. H. Hutchinson & Co. propr. State, ne. cor. Monroe",
        {"street": "|state|", "corner": "ne", "cross": "|monroe|"}, whole=True),
    _r4("massasoit_house_1871", "Massasoit House", "a hotel", HOTELS, 272196,
        "Massasoit House, C. S. Munson, Clark & Co. proprs. S. Water, sw. cor. Central av.",
        why="Central Avenue is not drawn in the town, so the corner is not."),
    _r4("eagle_hotel_1871", "Eagle Hotel", "a hotel", HOTELS, 272122,
        "Eagle Hotel, W. P. Ellison, propr. Kinzie, nw. cor. W. Water",
        why="West Water Street is not drawn in the town, so the corner is not."),
    _r4("rock_island_rr_house_1871", "Rock Island R. R. House", "a hotel", HOTELS, 272235,
        "Rock Island R. R. House, J. Kundinger, propr. Pacific av. se. cor. Van Buren",
        why="Pacific Avenue is not drawn in the town, so the corner is not."),
    _r4("schalls_house_1871", "Schall's House", "a hotel", HOTELS, 272241,
        "Schall's House, George Koch, propr. 207 and 209 Randolph", _rd(207, 209), whole=True),
    _r4("new_york_house_1871", "New York House", "a hotel", HOTELS, 272213,
        "New York House, Peter Drendel, propr. 227, 229 and 231 Randolph",
        _rd(227, 229, 231, display="227, 229 and 231 Randolph"), whole=True),
    _r4("washington_house_1871", "Washington House", "a hotel", HOTELS, 272272,
        "Washington House, Jacob Becker, propr. 244 Randolph", _rd(244), whole=True),
    _r4("allen_house_1871", "Allen House", "a hotel", HOTELS, 272056,
        "Allen House, C. E. Shaw, propr. 54 and 56 Sherman", why=SHERMAN),
    _r4("american_hotel_1871", "American Hotel", "a hotel", HOTELS, 272057,
        "American Hotel, Thomas McDonald, propr. 105 and 107 N. Water", why=NO_SIDE.format(st="North Water Street")),
    _r4("arctic_house_1871", "Arctic House", "a hotel", HOTELS, 272066,
        "ARCTIC HOUSE, Schreiber & Rommel, proprs. 95 and 97 Canal",
        why="The line prints no division (North or South Canal), and both are numbered only at the pooled rate with "
            "no side, so neither the block face nor the building is known."),
    _r4("baltimore_house_1871", "Baltimore House", "a hotel", HOTELS, 272069,
        "Baltimore House, F. C. Freyholz, propr. 64 N. Canal", why=NO_SIDE.format(st="North Canal Street")),
    _r4("barnes_house_1871", "Barnes House", "a hotel", HOTELS, 272070,
        "Barnes House, W. K. Swallow, propr. Randolph, cor. Canal", why=NO_QUARTER),
    _r4("blenis_house_1871", "Blenis House", "a hotel", HOTELS, 272073,
        "Blenis House, Louis Blenis, propr. 27 and 29 W. Randolph", why=W_RANDOLPH),
    _r4("blue_island_house_1871", "Blue Island House", "a hotel", HOTELS, 272076,
        "Blue Island House, N. Till, propr. 76 Sherman", why=SHERMAN),
    _r4("burlington_house_1871", "Burlington House", "a hotel", HOTELS, 272090,
        "Burlington House, Levi Pritchard, propr. 680 S. Canal", why=NO_SIDE.format(st="South Canal Street")),
    _r4("chicago_bethel_home_1871", "Chicago Bethel Home", "a sailors' home", HOTELS, 272093,
        "Chicago Bethel Home, B. Frankland, gen. supt. 112 and 114 Franklin", why=NO_SIDE.format(st="Franklin Street")),
    _r4("clarendon_house_1871", "Clarendon House", "a hotel", HOTELS, 272100,
        "CLARENDON HOUSE, J. R. Long & Co. proprs. 152 N. Clark", why=N_CLARK),
    _r4("cleveland_house_1871", "Cleveland House", "a hotel", HOTELS, 272103,
        "Cleveland House, A. Hendrich, propr. 34 Kinzie",
        why=ALREADY.format(how="placed by Kinzie Street's numbering from one anchor")),
    _r4("denmark_and_sweden_1871", "Denmark and Sweden", "a hotel", HOTELS, 272110,
        "Denmark and Sweden, R. Lansing, propr. 126 Van Buren", why=NO_SIDE.format(st="Van Buren Street")),
    _r4("desplaines_house_1871", "Desplaines House", "a hotel", HOTELS, 272113,
        "Desplaines House, H. F. Mahler, 129, 131 and 133 W. Lake", why=W_LAKE),
    _r4("donegana_hotel_1871", "Donegana Hotel", "a hotel", HOTELS, 272116,
        "Donegana Hotel, Newman & Downs, proprs. 412 Clark",
        why="No. 412 is 253 numbers past the last number the book anchors on Clark Street (No. 159), too far to read "
            "on at the anchors' rate (round 3 found No. 441 a block out that way)."),
    _r4("eagle_house_1871", "Eagle House", "a hotel", HOTELS, 272125,
        "Eagle House, Christian Pfeiffer, propr. 93 S. Canal",
        why=ALREADY.format(how="placed by South Canal Street's pooled rate, reconstructed")),
    _r4("french_hotel_1871", "French Hotel", "a hotel", HOTELS, 272141,
        "French Hotel, B. Janssens, propr. 37 and 39 Kinzie", why=KINZIE),
    _r4("german_hotel_1871", "German Hotel", "a hotel", HOTELS, 272145,
        "German Hotel, Charles Praegef 103 Kinzie",
        why=ALREADY.format(how="placed by Kinzie Street's numbering from one anchor")),
    _r4("girard_house_1871", "Girard House", "a hotel", HOTELS, 272146,
        "Girard House, I. Halloran, propr. 2 and 4 S. Water", why=NO_SIDE_ANCHORED.format(st="South Water Street")),
    _r4("hampshire_house_1871", "Hampshire House", "a hotel", HOTELS, 272148,
        "HAMPSHIRE HOUSE, George Baxter, propr. 270 and 272 N. Union", why=NO_SIDE.format(st="North Union Street")),
    _r4("hatch_house_1871", "Hatch House", "a hotel", HOTELS, 272151,
        "Hatch House, John T. Corcoran, propr. 29 and 31 N. Wells", why=N_WELLS),
    _r4("hotel_denmark_1871", "Hotel Denmark", "a hotel", HOTELS, 272172,
        "Hotel Denmark, A. Westergaard, propr. 7, 9 and 11 Milwaukee av.",
        why=NO_SIDE.format(st="Milwaukee Avenue")),
    _r4("hotel_garni_1871", "Hotel Garni", "a hotel", HOTELS, 272175,
        "Hotel Garni, Ibach & Schick, propr. 73 and 75, 5th av.", why=FIFTH),
    _r4("howard_house_1871", "Howard House", "a hotel", HOTELS, 272178,
        "Howard House, M. E. Collins, propr. 280 State",
        why="No. 280 is 104 numbers past the last number the book anchors on State Street (No. 176), too far to read "
            "on at the anchors' rate."),
    _r4("huber_house_1871", "Huber House", "a hotel", HOTELS, 272180,
        "HUBER HOUSE, J. P. Niederhofer, propr. 106 and 108 N. Clark", why=N_CLARK),
    _r4("jaques_hotel_1871", "Jaques Hotel", "a hotel", HOTELS, 272186,
        "Jaques Hotel, James Jaques, propr. 183 W. Lake", why=W_LAKE),
    _r4("madison_house_1871", "Madison House", "a hotel", HOTELS, 272193,
        "Madison House, J. Latham, propr. 124 and 126 W. Madison", why=NO_SIDE_ANCHORED.format(st="West Madison Street")),
    _r4("maulton_house_1871", "Maulton House", "a hotel", HOTELS, 272202,
        "Maulton House, J. H. Maulton, propr. 22 and 24 N. Wells", why=N_WELLS),
    _r4("michigan_southern_house_1871", "Michigan Southern House", "a hotel", HOTELS, 272210,
        "Michigan Southern House, 46 Sherman", why=SHERMAN),
    _r4("north_western_hotel_1871", "North Western Hotel", "a hotel", HOTELS, 272216,
        "North Western Hotel, R. Hannigan propr. 82, 84 and 86 W. Water",
        why="West Water Street is not drawn in the town, so the building is not known."),
    _r4("orient_house_1871", "Orient House", "a hotel", HOTELS, 272219,
        "Orient House, Danolds & Grant, proprs. 285 State",
        why="No. 285 is 109 numbers past the last number the book anchors on State Street (No. 176), too far to read "
            "on at the anchors' rate. The OCR reads the number as 985, and the occupancy places its listing by that "
            "misreading; the page image prints 285."),
    _r4("rock_island_house_1871", "Rock Island House", "a hotel", HOTELS, 272232,
        "Rock Island House, F. Schneider, propr. 52 Sherman", why=SHERMAN),
    _r4("san_francisco_house_1871", "San Francisco House", "a hotel", HOTELS, 272238,
        "SanFrancisco House, E. Raushert, propr. 42 Sherman", why=SHERMAN),
    _r4("schaumberg_hotel_1871", "Schaumberg Hotel", "a hotel", HOTELS, 272244,
        "Schaumberg Hotel, Henry Hannening, propr. 110 and 112 W. Lake", why=W_LAKE),
    _r4("st_carolines_court_1871", "St. Caroline's Court", "a hotel", HOTELS, 272250,
        "St. Carolines Court, Almon C. Messenger, prop. Elizabeth, bet. Randolph and Washington",
        why="No number and no side: printed only as on Elizabeth Street between Randolph and Washington."),
    _r4("transit_house_1871", "Transit House", "a hotel", HOTELS, 272256,
        "Transit House, Union Stock Yards", why="No street or number: printed only at the Union Stock Yards."),
    _r4("union_hotel_1871", "Union Hotel", "a hotel", HOTELS, 272264,
        "Union Hotel, J. P. Morast, propr. 100 W. Water",
        why="West Water Street is not drawn in the town, so the building is not known."),
    _r4("union_house_1871", "Union House", "a hotel", HOTELS, 272266,
        "Union House, Osgood & Colquhoun, proprs. Canal, cor. Madison", why=NO_QUARTER),
    _r4("union_pacific_hotel_1871", "Union Pacific Hotel", "a hotel", HOTELS, 272269,
        "Union Pacific Hotel, J. S. Gaytes, 38 and 46 Pacific av.",
        why="Pacific Avenue is not drawn in the town, so the building is not known."),
    _r4("western_eagle_1871", "Western Eagle", "a hotel", HOTELS, 272275,
        "Western Eagle, J. Burbash, propr. 38 Kinzie", why=KINZIE),
    _r4("william_tell_house_1871", "William Tell House", "a hotel", HOTELS, 272277,
        "William Tell House, Hennes & Voll, proprs. 84 Sherman", why=SHERMAN),
    _r4("wrights_hotel_1871", "Wright's Hotel", "a hotel", HOTELS, 272280,
        "Wrights Hotel, Edward Harity, propr. 16 and 18 N. Wells", why=N_WELLS),
    _r4("broadway_house_1871", "Broadway House", "a hotel", HOTELS, 272086,
        "Broadway House, M. C. Stender, propr. 830 State",
        why=ALREADY.format(how="placed by State Street's anchored numbering")),
    _r4("brighton_house_1871", "Brighton House", "a hotel", HOTELS, 272083,
        "Brighton House, J. L. Baker, propr. Archer av. cor. Western av.", why=NO_QUARTER),
    _r4("cottage_grove_hotel_1871", "Cottage Grove Hotel", "a hotel", HOTELS, 272107,
        "Cottage Grove Hotel, M. Crean, propr. Cottage Grove av. cor. 32d", why=NO_QUARTER),
    _r4("douglas_house_1871", "Douglas House", "a hotel", HOTELS, 272119,
        "Douglas House, M. Carr, propr. Vincennes av. cor. Douglas pl.", why=NO_QUARTER),
    _r4("farmers_hotel_kessel_1871", "Farmers Hotel", "a hotel, kept by John Kessel", HOTELS, 272137,
        "FARMERS HOTEL, John Kessel, propr. 192 W. Randolph", why=W_RANDOLPH),
]
ROOMS += ROOMS_R4

# T-4192 round 4: a line whose address reaches only ground the town draws a structure of its own on (a
# landmark with its own card, city-context.js droppedByStructure): the generated building the address would
# take is not stood there, so nobody could open a card for the room. Set down as not placed, naming the
# structure; the build confirms the structure still takes that ground and that nothing else now fits.
UNDER = ("Its address ({where}) reaches only ground where the town draws {name} ({sid}), a structure with its own "
         "card, so no generated building stands there to carry the line.")
UNDER_STRUCTURES = {
    # round 3's rooms, re-read
    "hettich_baths_1871": ("sherman_house_1871", "the Sherman House"),
    "becker_baths_1871": ("randolph_front_west_of_woods_museum_1871", "Baker's Wood Engraving Rooms block"),
    "city_national_bank_1871": ("union_national_bank_building_1871", "the Union National Bank Building"),
    "commercial_national_bank_1871": ("dearborn_51_55_block_1871", "the bank and railroad-office block, 51 to 55 Dearborn"),
    "germania_bank_1871": ("exchange_bank_building_1871", "the Exchange Bank Building"),
    "national_loan_trust_1871": ("merchants_insurance_building_1871", "the Merchants' Insurance Company's Building"),
    "union_insurance_trust_1871": ("tribune_building_1871", "the Tribune building"),
    "great_western_telegraph_1871": ("bee_hive_bank_1871", "the State Savings Institution (the Bee Hive)"),
    "pacific_atlantic_telegraph_1871": ("hooleys_opera_house_1871", "Hooley's Opera House"),
    "western_union_telegraph_1871": ("merchants_insurance_building_1871", "the Merchants' Insurance Company's Building"),
    "chicago_library_association_1871": ("metropolitan_hall_1871", "Metropolitan Hall"),
    "prescott_baths_1871": ("works4007_cummings_hagane_1871", "the Cummings & Hagane works"),
    # round 4's papers and hotels
    "life_boat_1871": ("dearborn_theatre_1871", "the Dearborn Theatre"),
    "svenska_amerikanaren_1871": ("olympic_theatre_1871", "the Olympic Theatre"),
    "brevoort_house_1871": ("works4007_giles_acton_1871", "the Giles & Acton works"),
    "chicago_commercial_bulletin_1871": ("union_national_bank_building_1871", "the Union National Bank Building"),
    "chicago_democrat_1871": ("union_national_bank_building_1871", "the Union National Bank Building"),
    "chicago_legal_news_1871": ("titsworth_engine_house_1871", "the A. D. Titsworth engine house"),
    "chicago_magazine_1871": ("chicago_times_building_1871", "the Chicago Times building"),
    "chicago_cynosure_1871": ("bee_hive_bank_1871", "the State Savings Institution (the Bee Hive)"),
    "commercial_report_1871": ("bee_hive_bank_1871", "the State Savings Institution (the Bee Hive)"),
    "manfords_magazine_1871": ("madison_dearborn_sw_corner_block_1871",
                               "the four-storey block at the south-west corner of Madison and Dearborn"),
    "real_estate_journal_1871": ("union_national_bank_building_1871", "the Union National Bank Building"),
    "school_festival_1871": ("titsworth_engine_house_1871", "the A. D. Titsworth engine house"),
    "new_covenant_1871": ("farwell_hall_1871", "Farwell Hall"),
    "the_spectator_1871": ("union_national_bank_building_1871", "the Union National Bank Building"),
    "the_standard_1871": ("chicago_times_building_1871", "the Chicago Times building"),
    "sunday_school_helper_1871": ("farwell_hall_1871", "Farwell Hall"),
    "young_pilot_1871": ("farwell_hall_1871", "Farwell Hall"),
}
for _r in ROOMS:
    if _r["id"] in UNDER_STRUCTURES:
        _sid, _name = UNDER_STRUCTURES[_r["id"]]
        _a = _r["at"]
        _st = {v: k.replace(" Street", "") for k, v in FRONT_STREETS.items()}
        _where = (_a.get("display") or _a.get("block_at") or (f"{_st[_a['street']]}, {_a['corner']}. cor. {_st[_a['cross']]}"
                  if "corner" in _a else f"{' and '.join(map(str, _a['numbers']))} {_st[_a['street']]}"))
        _r["at"] = {**_a, "under": _sid}
        _r["not_placed"] = UNDER.format(where=_where, name=_name, sid=_sid)
        _r["liberty"] = OFFICE_LIBERTY


def _wall_kit(walls, fid, kit):
    w = walls.get(fid)
    return w[0] if w and w[0] in KIT_FORM else kit


def face_fronts(B, faces, walls):
    """Each downtown face's fronts, as city-signs-1871.js faceOf finds them: the building's front
    centre (half its depth out along its bearing), on the face's side, looking at the street, with
    its span along the face as fractions. face id -> [(t0, t, t1, building id)]."""
    out = defaultdict(list)
    for b in B:
        br = math.radians(b["bearing_deg"])
        oe, on = math.sin(br), math.cos(br)
        fe, fn = b["e"] + oe * b["depth_m"] / 2, b["n"] + on * b["depth_m"] / 2
        best = None
        for f in faces:
            (ax, ay), (bx, by) = f["a"], f["b"]
            dx, dy = bx - ax, by - ay
            L = math.hypot(dx, dy)
            ux, uy = dx / L, dy / L
            along = (fe - ax) * ux + (fn - ay) * uy
            off = -(fe - ax) * uy + (fn - ay) * ux
            if abs(off) > f["half_m"] + 9 or abs(off) < f["half_m"] - 4:
                continue
            side = ("n" if fn > ay + uy * along else "s") if abs(dx) > abs(dy) else ("e" if fe > ax + ux * along else "w")
            if side != f["side"]:
                continue
            sgn = 1 if off > 0 else -1
            if oe * (-uy * sgn) + on * (ux * sgn) > -0.7:
                continue
            span = L - f["cross_half_m"][0] - f["cross_half_m"][1]
            t = (along - f["cross_half_m"][0]) / span
            if t < -0.03 or t > 1.03:
                continue
            if best is None or abs(off) < abs(best[0]):
                half = b["width_m"] / 2 / span
                best = (off, f["id"], max(0.0, min(1.0, t)), half)
        if best:
            _, fid, t, half = best
            out[fid].append((t - half, t, t + half, b["id"]))
    for v in out.values():
        v.sort()
    return out


def face_flanks(B, faces):
    """The buildings whose SIDE stands on a downtown face: a corner building fronting the cross
    street, whose flank fills the face's end. face id -> [(t0, t, t1, building id)], the span its
    footprint's corners cover along the face."""
    out = defaultdict(list)
    for b in B:
        br = math.radians(b["bearing_deg"])
        oe, on = math.sin(br), math.cos(br)      # front direction
        re_, rn = on, -oe                        # the building's right hand
        w2, d2 = b["width_m"] / 2, b["depth_m"] / 2
        corners = [(b["e"] + oe * d * d2 + re_ * w * w2, b["n"] + on * d * d2 + rn * w * w2) for d in (-1, 1) for w in (-1, 1)]
        for f in faces:
            (ax, ay), (bx, by) = f["a"], f["b"]
            dx, dy = bx - ax, by - ay
            L = math.hypot(dx, dy)
            ux, uy = dx / L, dy / L
            # the building's centre must stand on the face's side
            along_c = (b["e"] - ax) * ux + (b["n"] - ay) * uy
            side = ("n" if b["n"] > ay + uy * along_c else "s") if abs(dx) > abs(dy) else ("e" if b["e"] > ax + ux * along_c else "w")
            if side != f["side"]:
                continue
            offs = [abs(-(x - ax) * uy + (y - ay) * ux) for x, y in corners]
            if not (f["half_m"] - 4 <= min(offs) <= f["half_m"] + 9):
                continue
            span = L - f["cross_half_m"][0] - f["cross_half_m"][1]
            ts = [((x - ax) * ux + (y - ay) * uy - f["cross_half_m"][0]) / span for x, y in corners]
            t0, t1 = min(ts), max(ts)
            if t1 < -0.03 or t0 > 1.03:
                continue
            out[f["id"]].append((t0, (t0 + t1) / 2, t1, b["id"]))
    for v in out.values():
        v.sort()
    return out


def _on_face(rows, along, ok, slack=ROOM_SLACK):
    """The front whose span holds `along` (or comes nearest, within slack), of those `ok` takes."""
    best = None
    for t0, t, t1, fid in rows:
        if not ok(fid):
            continue
        d = t0 - along if along < t0 else along - t1 if along > t1 else 0.0
        key = (d, abs(along - t))
        if d <= slack and (best is None or key < best[0]):
            best = (key, fid)
    return best[1] if best else None


def dropped_by_structures(B, walls_doc_buildings):
    """T-4192 round 4: the generated rows the renderer does not stand because a drawn structure takes
    their ground (city-context.js droppedByStructure, with the skyline landmarks and clearing grounds of
    landmarks.js; tools/check_1871_filler_overlaps.py reads the same rule for the structures): a row whose
    middle is in a structure's footprint, a structure's corner within 0.25 m of the
    row, or, for a row no named building of street_walls.json is built on, a corner of the row taken
    REACH_M in from its walls inside the footprint. A room is never put on one: nobody could open it."""
    if str(ROOT / "tools") not in sys.path:
        sys.path.insert(0, str(ROOT / "tools"))
    from build_1871_street_walls import REACH_M, inside, landmark_polys  # noqa: E402
    owned = {rid for nb in walls_doc_buildings for rid in nb.get("rows", [])}
    cell = 50.0
    cells = defaultdict(list)
    polys = landmark_polys()
    # and the skyline landmarks no structure touches (landmarks.js keeps those), and the grounds marked
    # `clears` (a depot's yard), which take the stand-ins off them as a footprint does
    lm = json.loads(LANDMARKS.read_text())
    placed = [P for _, P in polys]
    touches = lambda a, b: any(inside(e, n, b) for e, n in a) or any(inside(e, n, a) for e, n in b)
    for L in lm.get("landmarks", []):
        P = [tuple(q) for q in L.get("pts") or []]
        if len(P) >= 3 and not any(touches(P, Q) for Q in placed):
            polys.append((f"{L['id']}", P))
    for g in lm.get("grounds", []):
        if g.get("clears"):
            for P in ([g["clears_pts"]] if g.get("clears_pts") else [q["pts"] for q in g["polys"]]):
                polys.append((f"ground:{g['id']}", [tuple(q) for q in P]))
    for k, (_, P) in enumerate(polys):
        for i in range(int(min(p[0] for p in P) // cell), int(max(p[0] for p in P) // cell) + 1):
            for j in range(int(min(p[1] for p in P) // cell), int(max(p[1] for p in P) // cell) + 1):
                cells[(i, j)].append(k)
    out = {}
    for b in B:
        r = -math.radians(b["bearing_deg"])
        c, s = math.cos(r), math.sin(r)
        w2, d2 = b["width_m"] / 2, b["depth_m"] / 2

        def inbox(e, n, pad):
            dx, dz = e - b["e"], -(n - b["n"])
            return abs(c * dx - s * dz) < w2 + pad and abs(s * dx + c * dz) < d2 + pad
        rad = math.hypot(w2, d2)
        near = {k for i in range(int((b["e"] - rad) // cell), int((b["e"] + rad) // cell) + 1)
                for j in range(int((b["n"] - rad) // cell), int((b["n"] + rad) // cell) + 1) for k in cells.get((i, j), [])}
        w, d = max(w2 - REACH_M, 0), max(d2 - REACH_M, 0)
        inner = [(b["e"] + c * sx * w + s * sz * d, b["n"] + s * sx * w - c * sz * d)
                 for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for k in sorted(near):
            P = polys[k][1]
            if (inside(b["e"], b["n"], P) or any(inbox(e, n, .25) for e, n in P)
                    or b["id"] not in owned and any(inside(e, n, P) for e, n in inner)):
                out[b["id"]] = polys[k][0]
                break
    return out


def place_rooms(B, walls, walls_doc_buildings, fronts, groups, index, models, front, by_group, cache,
                taken=frozenset(), signs_own=frozenset()):
    """T-4193: each reviewed room's building, or why none. Returns the doc's `rooms`.
    T-4192 round 4: a `whole` line (a hotel the directory names) takes, as the whole building, one of a
    lodging form (FORMS["lodging"]: a block, a shop or a dwelling) that no listing (`taken`) or directory
    sign (`signs_own`) already names, one hotel to a building; where every building its address reaches
    already carries another listed business, it is kept among that building's rooms instead, as any other
    room. A number read on an anchored street past its last anchor is read on only ROOM_REACH numbers, a
    number at the end of two faces is looked for on both, and a named block's lettering-only face
    (block_names.json `faces`) is a face too."""
    bn = json.loads(BLOCK_NAMES.read_text())
    blocks = {b["id"]: b for b in bn["blocks"]}
    faces = fronts["faces"]
    rows_of = face_fronts(B, faces, walls)
    have = {f["id"] for f in faces}
    extra = [f for f in bn.get("faces", []) if f["id"] not in have]
    if extra:
        for k, v in face_fronts(B, extra, walls).items():
            rows_of.setdefault(k, v)
    flanks_of = face_flanks(B, faces)
    bmap = {b["id"]: b for b in B}
    gone = dropped_by_structures(B, walls_doc_buildings)

    def upstairs_ok(fid):   # a room is kept in a shop or business block of two storeys or more
        kit = _wall_kit(walls, fid, bmap[fid]["kit"])
        return KIT_FORM.get(kit) in ("shop", "block") and STOREYS.get(kit, 1) >= 2 and fid not in gone

    hotels = set()

    def whole_ok(fid):      # a hotel is a whole building of a lodging form nothing else names
        kit = _wall_kit(walls, fid, bmap[fid]["kit"])
        return (KIT_FORM.get(kit) in FORMS["lodging"] and fid not in taken and fid not in signs_own
                and fid not in hotels and fid not in gone)

    def find(r, ok, kind):
        at = r["at"]
        if "block" in at:
            bk = blocks.get(at["block"])
            if not bk:
                raise SystemExit(f"ROOMS {r['id']}: no named block {at['block']}")
            fid = _on_face(rows_of.get(bk["face"], []), bk["along"], ok, 0.04 if bk["placed_by"] != "between" else 0.25)
            said = at.get("block_at") or re.split(r"—|\. (?=[A-Z])", bk["listing"]["text"], maxsplit=1)[-1].strip().rstrip(".")
            pg = bk["listing"]["page"]
            return fid, f"the {bk['name']}", (
                f"In the {bk['name']}, which the directory prints at {said} "
                f"({'its list of blocks, ' if pg < 100 else ''}p. {pg}); this is the building that stands at that corner "
                f"(inferred).")
        if "corner" in at:
            key = resolve(at["street"], groups, index)
            x = resolve(at["cross"], groups, index)
            P = crossing(groups[key], groups[x], cache) if key and x else None
            if not P:
                raise SystemExit(f"ROOMS {r['id']}: its corner is not drawn")
            q = at["corner"]
            best = []
            for k in (key, x):
                g = groups[k]
                t = chain(g, P)
                for ft, fside, b_id in by_group.get(k, []):
                    if abs(ft - t) > 30 or not ok(b_id):
                        continue
                    b = bmap[b_id]
                    if (q[0] == "n") != (b["n"] > P[1]) or (q[1] == "e") != (b["e"] > P[0]):
                        continue
                    best.append((math.hypot(b["e"] - P[0], b["n"] - P[1]), b_id))
            return (min(best)[1] if best else None, f"{street_display(at['street'])}, {q}. cor. {street_display(at['cross'])}",
                    f"At the corner the book prints, in its {q}. quarter: {kind} nearest the crossing of the drawn "
                    f"streets (inferred).")
        nums = at["numbers"]
        mid = (nums[0] + nums[-1]) / 2
        address = at.get("display") or f"{' and '.join(map(str, nums))} {street_display(at['street'])}"
        ds = {v: k for k, v in FRONT_STREETS.items()}.get(at["street"])
        on = [f for f in faces if ds and f["directory_street"] == ds and f["numbers"][0] <= nums[0] <= f["numbers"][1]
              and (nums[0] % 2 == 0) == (f["parity"] == "even")]
        if on and at.get("within"):
            # a named building of street_walls.json whose own source puts this number in it
            face = on[0]
            nb = next(x for x in walls_doc_buildings if x["id"] == at["within"])
            lo, hi = face["numbers"]
            along = (mid - lo) / max(1, hi - lo)
            fid = _on_face(rows_of.get(face["id"], []), along, lambda f: f in nb["rows"] and upstairs_ok(f), 0.25)
            return fid, address, (f"In the {nb['name']}: {at['why']} This is the hotel's front nearest No. {nums[0]} by the "
                                  f"directory's numbering of the face (inferred).")
        for face in on:     # a number at the end of one face is the start of the next
            lo, hi = face["numbers"]
            along = (mid - lo) / max(1, hi - lo)
            fid = _on_face(rows_of.get(face["id"], []), along, ok)
            where = "this is the front that stands there"
            if not fid:
                # no front looks at the street there: the corner building whose side fills that stretch
                fid = _on_face(flanks_of.get(face["id"], []), along, ok)
                where = "no front looks onto the street there, and this is the corner building whose side fills that stretch"
            if fid:
                break
        if on:
            return fid, address, (
                f"By the directory's numbering of the downtown faces (directory_fronts.json): No. {nums[0]} is on the "
                f"{face['side']}. side of {face['street']} between {face['between'][0]} and {face['between'][1]} "
                f"(Nos. {lo}-{hi}), about {round(along * 100)} per cent of the way along; {where} (inferred).")
        key = resolve(at["street"], groups, index)
        m = models.get(key) if key else None
        if not m or m.get("tier") not in ("anchors", "anchor_origin") or not m.get("odd"):
            raise SystemExit(f"ROOMS {r['id']}: its street is not numbered from anchors with a side")
        last = max(a[1] for a in m["anchors"])
        if nums[-1] > last + ROOM_REACH:
            raise SystemExit(f"ROOMS {r['id']}: No. {nums[-1]} is more than {ROOM_REACH} past the last anchor ({last})")
        g = groups[key]
        t = m["origin_t"] + m["dir"] * number_at(m, mid)
        sides = ("n", "s") if g["ew"] else ("e", "w")
        side = m["odd"] if nums[0] % 2 else (sides[1] if m["odd"] == sides[0] else sides[0])
        best = [(abs(ft - t), b_id) for ft, fside, b_id in by_group.get(key, [])
                if fside == side and abs(ft - t) <= 20 and ok(b_id)]
        past = (f" No. {last} is the last number the book anchors on the street, so No. {nums[-1]} is read on "
                f"from it at the anchors' rate, which may put it a front or two off." if nums[-1] > last else "")
        return (min(best)[1] if best else None, address,
                f"By the street's own numbering, fitted through the book's anchors: No. {nums[0]} on the {side}. "
                f"side; {kind} nearest it (inferred).{past}")

    placed, not_placed = [], []
    for r in ROOMS:
        base = {k: r[k] for k in ("id", "name", "what", "heading", "printed", "page", "line")}
        base["image"] = IA_PAGE.format(r["image"])
        base["liberty"] = r.get("liberty", ROOM_LIBERTY)
        if "not_placed" in r:
            if r.get("at", {}).get("under"):
                fid, address, _ = find(r, upstairs_ok, "")
                if fid:
                    raise SystemExit(f"ROOMS {r['id']}: {fid} now stands at {address}; take it off UNDER_STRUCTURES")
                fid = find(r, lambda f: f in gone and KIT_FORM.get(_wall_kit(walls, f, bmap[f]["kit"])) in ("shop", "block"),
                           "")[0]
                if gone.get(fid) != r["at"]["under"]:
                    raise SystemExit(f"ROOMS {r['id']}: {r['at']['under']} no longer takes the ground at {address} "
                                     f"({fid}: {gone.get(fid)})")
            not_placed.append({**base, "why": r["not_placed"]})
            continue
        at = r["at"]
        whole = bool(r.get("whole"))
        if whole:
            fid, address, how = find(r, whole_ok, "a building of a lodging form that no listing or sign already names")
            if not fid:
                whole = False
                fid, address, how = find(r, upstairs_ok, "the building of two storeys or more")
                how += (" Every building the address reaches already carries another business the directory lists or a "
                        "directory sign, so the hotel is kept among this building's rooms, not as the whole building.")
        else:
            fid, address, how = find(r, upstairs_ok, "the building of two storeys or more")
        if not fid:
            under = find(r, lambda f: f in gone and _wall_kit(walls, f, bmap[f]["kit"]) and KIT_FORM.get(
                _wall_kit(walls, f, bmap[f]["kit"])) in ("shop", "block"), "")[0]
            if under:
                raise SystemExit(f"ROOMS {r['id']}: the building at {address} ({under}) is not stood: "
                                 f"{gone[under]} is drawn on its ground")
            raise SystemExit(f"ROOMS {r['id']}: no fitting building stands at {address}")
        if at.get("note"):
            how += " " + at["note"]
        if whole:
            hotels.add(fid)
        placed.append({**base, "building": fid, "address": address, "grade": "inferred", "place_note": how,
                       "place_sources": [SOURCE] + at.get("sources", []),
                       "citations": source_citations(at.get("sources", [])), **({"whole": True} if whole else {})})
    return {"liberty": ROOM_LIBERTY, "source_id": SOURCE,
            "grades": {"listing": "attested", "building": "inferred"},
            "placed": placed, "not_placed": not_placed}


def build(ex, ctx, walls_doc, fronts, landmarks=()):
    VOCAB.clear()
    VOCAB.update(geometry_key(s["name"])[1] for s in ctx["streets"] if s.get("name"))
    L = ex["listings"]
    used = Counter()
    for st in L["st"]:
        p, b, _ = st.split("|")
        used[(p, b)] += 1
    groups = street_groups(ctx, used)
    index = defaultdict(list)
    for k in groups:
        index[k.split("|")[1]].append(k)
    cache = {}
    models, pooled = fit_numbering(groups, ex, fronts, index, cache)
    walls = walls_doc.get("rows", {})
    B = ctx["buildings"]
    front = fronting(B, walls, groups)
    faces = fronts["faces"]
    signs_own = {}
    for b in B:
        if b["district"] == "central_business":
            fid = on_fronts_faces(b, faces)
            if fid:
                signs_own[b["id"]] = fid
    by_group = defaultdict(list)
    bmap = {b["id"]: b for b in B}
    for b in B:
        key, t, side, kit = front[b["id"]]
        if key:
            by_group[key].append((t, side, b["id"]))
    for v in by_group.values():
        v.sort()
    occ = {}        # filler id -> {"main": [listing idx], "up": [listing idx]}
    placement = [None] * len(L["name"])
    where = [None] * len(L["name"])
    sides_used = Counter()

    def form_rank(trade_cls, kit):
        order = FORMS[trade_cls]
        f = KIT_FORM[kit]
        return order.index(f) if f in order else None

    # 1. Each listing's place along its street.
    wants = []
    for i in range(len(L["name"])):
        tr = L["t"][i]
        if not tr:
            placement[i] = "no_trade"
            continue
        key = resolve(L["st"][i], groups, index)
        if not key:
            placement[i] = "district"
            continue
        g = groups[key]
        m = models[key]
        if L["x"][i]:
            x = resolve(L["x"][i], groups, index)
            p = crossing(g, groups[x], cache) if x else None
            if not p:
                placement[i] = "district"
                continue
            wants.append((i, key, chain(g, p), L["q"][i], "corner", 30.0))
            continue
        if not m.get("tier"):
            placement[i] = "district"
            continue
        num = (L["n1"][i] + L["n2"][i]) / 2
        x = number_at(m, num)
        t = m["origin_t"] + m["dir"] * x
        if t < g["t0"] - 30 or t > g["t1"] + 30:
            placement[i] = "beyond"
            continue
        side = None
        if m.get("odd"):
            odd = L["n1"][i] % 2 == 1
            sides = ("n", "s") if g["ew"] else ("e", "w")
            other = sides[1] if m["odd"] == sides[0] else sides[0]
            side = m["odd"] if odd else other
        tol = 45.0 if m["tier"] != "rate" else 90.0
        wants.append((i, key, t, side, m["tier"], tol))
    # 2. The nearest free building of a fitting form; closest claims first.
    cands = []
    for i, key, t, side, tier, tol in wants:
        tr = L["t"][i]
        cls = TRADES[tr][2]
        up = L["up"][i] or (cls == "office" and tier != "corner")
        best = []
        rows = by_group.get(key, [])
        import bisect
        lo = bisect.bisect_left(rows, (t - tol, "", ""))
        hi = bisect.bisect_right(rows, (t + tol, "~", "~"))
        for ft, fside, fid in rows[lo:hi]:
            kit = front[fid][3]
            if tier == "corner":
                q = side or ""
                fe, fn = bmap[fid]["e"], bmap[fid]["n"]
                P = at_chain(groups[key], t)
                if q and ((q[0] == "n") != (fn > P[1]) or (q[1] == "e") != (fe > P[0])):
                    continue
            elif side and fside != side:
                continue
            r = form_rank("smith" if tr in ("smith", "livery") else "block" if up and cls == "office" else cls, kit)
            if r is None:
                continue
            best.append((abs(ft - t) + 15 * r, fid))
        best.sort()
        cands.append((best[0][0] if best else 1e9, i, key, tier, up, best))
    cands.sort(key=lambda c: (c[0], c[1]))
    for score, i, key, tier, up, best in cands:
        if not best:
            placement[i] = "no_building"
            continue
        if best[0][1] in signs_own:
            placement[i] = "directory_fronts"
            continue
        best = [x for x in best if x[1] not in signs_own]
        chosen = None
        if up:
            for s, fid in best:
                if KIT_FORM[front[fid][3]] == "block" and len(occ.get(fid, {}).get("up", [])) < 12:
                    chosen = (fid, "up"); break
        if not chosen:
            for s, fid in best:
                if not occ.get(fid, {}).get("main"):
                    chosen = (fid, "main"); break
        if not chosen:
            # A second business at the same printed number shares its building; a different
            # number never does (that building is another's).
            for s, fid in best:
                main = occ.get(fid, {}).get("main", [])
                if main and len(main) < 3 and all(L["n1"][j] == L["n1"][i] and L["st"][j] == L["st"][i] for j in main):
                    chosen = (fid, "main"); break
        if not chosen:
            placement[i] = "no_building"
            continue
        fid, slot = chosen
        occ.setdefault(fid, {"main": [], "up": []})[slot].append(i)
        placement[i] = tier
        where[i] = fid
    # 3. Estimated trades for every other shop, block and works.
    street_w = defaultdict(Counter)
    dist_w = defaultdict(Counter)
    for i in range(len(L["name"])):
        tr = L["t"][i]
        if not tr or tr in NO_ESTIMATE:
            continue
        key = resolve(L["st"][i], groups, index)
        if key:
            street_w[key][tr] += 1
        if where[i]:
            dist_w[bmap[where[i]]["district"]][tr] += 1
    city_w = Counter()
    for c in dist_w.values():
        city_w.update(c)
    # Apply scan reviews to the completed allocation. Re-running the greedy allocator
    # with two vacancies would relocate unrelated firms and change the district estimates.
    for i, line in enumerate(L["line"]):
        if line not in REVIEWED_ADDRESSES:
            continue
        placement[i] = "address_only"
        fid = where[i]
        if fid:
            slots = occ[fid]
            for occupants in slots.values():
                if i in occupants:
                    occupants.remove(i)
            if not any(slots.values()):
                del occ[fid]
            where[i] = None
    # T-4196: the reviewed lines of the alphabetical list, after every classified listing has its
    # building (so none of those moves), on the block face their sources name.
    alpha = []
    marks = {lm["id"]: lm for lm in landmarks}
    for r in ALPHABETICAL:
        i = len(L["name"]) + len(alpha)
        key = resolve(r["street"], groups, index)
        ends = [resolve(x, groups, index) for x in r["between"]]
        if not key or not all(ends):
            raise SystemExit(f"ALPHABETICAL {r['printed']!r}: its street or a cross street is not drawn")
        g = groups[key]
        ts = [crossing(g, groups[x], cache) for x in ends]
        if not all(ts):
            raise SystemExit(f"ALPHABETICAL {r['printed']!r}: its cross streets do not cross it")
        t0, t1 = sorted(chain(g, p) for p in ts)
        lm = marks.get(r.get("opposite"))
        if r.get("opposite") and not lm:
            raise SystemExit(f"ALPHABETICAL {r['printed']!r}: no landmark {r['opposite']}")
        target = chain(g, (lm["e"], lm["n"])) if lm else (t0 + t1) / 2
        best = []
        for ft, fside, fid in by_group.get(key, []):
            rank = form_rank(TRADES[r["trade"]][2], front[fid][3])
            if fside != r["side"] or not t0 < ft < t1 or rank is None or fid in signs_own or occ.get(fid, {}).get("main"):
                continue
            best.append((abs(ft - target) + 15 * rank, fid))
        if not best:
            raise SystemExit(f"ALPHABETICAL {r['printed']!r}: no free building of its form on its block face")
        fid = min(best)[1]
        occ.setdefault(fid, {"main": [], "up": []})["main"].append(i)
        alpha.append({"i": i, "fid": fid, "trade": r["trade"],
                      "row": [r["name"], r["trade"], r["street"], r["number"], r["number"], "", "", r["page"], r["line"], "alphabetical"],
                      "note": {"printed": r["printed"], "image": IA_PAGE.format(r["image"]), "place": r["place"],
                               "place_note": r["place_note"], "place_sources": r["place_sources"], "later": r.get("later"),
                               "citations": alpha_citations(r)}})
    # T-4193: the reviewed rooms, on the buildings their printed addresses reach (no listing moves).
    rooms = place_rooms(B, walls, walls_doc.get("buildings", []), fronts, groups, index, models, front, by_group, cache,
                        taken={f for f, v in occ.items() if v.get("main")}, signs_own=set(signs_own)) if ROOMS else None
    estimates = {}
    for b in B:
        fid = b["id"]
        key, t, side, kit = front[fid]
        form = KIT_FORM[kit]
        if fid in occ or fid in signs_own or form not in ESTIMATE_CLASSES:
            continue
        allowed = {k for k, v in TRADES.items() if v[2] in ESTIMATE_CLASSES[form] and k not in NO_ESTIMATE}
        if form == "works":
            allowed = {k for k in allowed if TRADES[k][2] in ("works", "yard")} | ({"commission"} if kit == "warehouse" else set())
        if b["width_m"] * b["depth_m"] > 250:
            allowed -= {"smith", "livery"}  # a smithy or a livery is a small shop, not a long shed
        sw = street_w.get(key, Counter()) if key else Counter()
        dw = dist_w.get(b["district"]) or city_w
        dtot = sum(v for k, v in dw.items() if k in allowed) or 1
        weights = []
        for k in sorted(allowed):
            w = sw.get(k, 0) + 8 * dw.get(k, 0) / dtot
            if w > 0:
                weights.append((k, w))
        if not weights:
            continue
        tot = sum(w for _, w in weights)
        draw = h32(fid + ":occupancy") / 2 ** 32 * tot
        pick = weights[-1][0]
        for k, w in weights:
            draw -= w
            if draw < 0:
                pick = k; break
        estimates[fid] = (pick, "street" if sum(sw[k] for k in allowed) >= 3 else "district")
    # 4. The output.
    alpha_trade = {a["i"]: a["trade"] for a in alpha}

    def trade_of(i):
        return L["t"][i] if i < len(L["t"]) else alpha_trade[i]
    trade_keys = list(TRADES)
    heads = ex["heads"]
    rows = []
    stats_fill = Counter()
    workers_by = Counter()
    for b in B:
        fid = b["id"]
        key, t, side, kit = front[fid]
        form = KIT_FORM[kit]
        if fid in occ:
            o = occ[fid]
            main = o["main"]
            tr = trade_of(main[0]) if main else trade_of(o["up"][0])
            house = form == "house"
            wk = sum(workers(trade_of(i), kit, b["width_m"], b["depth_m"], house) for i in main) + 2 * len(o["up"])
            rows.append([fid, trade_keys.index(tr), "L", main, o["up"], wk])
            stats_fill["listed_" + form] += 1
            workers_by[TRADES[tr][2]] += wk
        elif fid in estimates:
            tr, basis = estimates[fid]
            wk = workers(tr, kit, b["width_m"], b["depth_m"])
            rows.append([fid, trade_keys.index(tr), "E" if basis == "street" else "D", [], [], wk])
            stats_fill["estimated_" + form] += 1
            workers_by[TRADES[tr][2]] += wk
        elif fid in signs_own:
            stats_fill["directory_fronts_" + form] += 1
        else:
            stats_fill["none_" + form] += 1
    lrows = []
    hidx = {h: k for k, h in enumerate(heads)}
    for i in range(len(L["name"])):
        n1, n2 = REVIEWED_ADDRESSES.get(L["line"][i], (L["n1"][i], L["n2"][i]))
        lrows.append([L["name"][i], trade_keys.index(L["t"][i]) if L["t"][i] else -1, hidx[L["h"][i]], L["st"][i],
                      n1, n2, L["q"][i], L["x"][i], L["page"][i], L["line"][i], placement[i]])
    headings = list(heads)
    if alpha:
        headings.append(ALPHA_HEADING)
    for a in alpha:
        r = a["row"]
        lrows.append([r[0], trade_keys.index(r[1]), len(headings) - 1, *r[2:]])
    per_trade = defaultdict(Counter)
    for i in range(len(L["name"])):
        per_trade[L["t"][i] or "(other heading)"][placement[i]] += 1
    for a in alpha:
        per_trade[a["row"][1]]["alphabetical"] += 1
    placement = placement + ["alphabetical"] * len(alpha)
    numbering = {}
    for key in sorted(models):
        m = models[key]
        if not m.get("tier"):
            continue
        numbering[key] = {k: m[k] for k in ("names", "tier", "rule", "origin_t", "dir", "rate", "anchors", "dropped", "odd") if k in m}
    tiers = Counter(m["tier"] for m in numbering.values())
    stats = {
        "listings": len(lrows),
        "listings_by_placement": dict(sorted(Counter(placement).items())),
        "listings_by_trade": {k: dict(sorted(v.items())) for k, v in sorted(per_trade.items())},
        "fillers": dict(sorted(stats_fill.items())),
        "fillers_listed": sum(1 for r in rows if r[2] == "L"),
        "fillers_estimated": sum(1 for r in rows if r[2] != "L"),
        "fillers_on_directory_fronts": len(signs_own),
        "workers_total": sum(r[5] for r in rows),
        "workers_by_class": dict(sorted(workers_by.items())),
        "streets_numbered": dict(sorted(tiers.items())),
        "anchors_read": len(ex["anchors"]["st"]),
    }
    doc = {
        "_doc": DOC,
        "schema": "chicago-1871-occupancy-v1",
        "ticket": "T-4007",
        "scene": "1871",
        "source_id": SOURCE,
        "liberty": LIBERTY,
        "extraction": "data/context/1871/occupancy_listings.json",
        "grades": {"listing": "attested", "street_number_rule": "attested",
                   "position_anchors": "inferred", "position_anchor_origin": "inferred",
                   "position_rate": "reconstructed", "corner": "inferred",
                   "estimated_trade": "reconstructed", "workers": "reconstructed"},
        "trades": {k: [v[0], v[2]] for k, v in TRADES.items()},
        "kinds": {"L": "a business Edwards lists at this address (attested listing; its building is inferred or reconstructed by its street's numbering tier)",
                  "E": "an estimated trade drawn from this street's own listed trades (reconstructed)",
                  "D": "an estimated trade drawn from its district's listed trades (reconstructed)"},
        "placements": {"address_only": "address checked against the printed page; building unidentified",
                       "anchors": "on its street by the street's own anchors (inferred)",
                       "anchor_origin": "on its street by one anchor and the numbering's origin (inferred)",
                       "rate": "on its street by the numbering's origin and the pooled rate (reconstructed)",
                       "corner": "at the corner the book prints (inferred building)",
                       "alphabetical": "a line of the book's alphabetical list, read on the printed page; its building on the block face its sources name (reconstructed: see `alphabetical`)",
                       "directory_fronts": "on one of the 74 downtown faces whose fronts the directory signs letter (directory_fronts.json, T-3803)",
                       "no_building": "on its street, but no free building of a fitting form stands there in the drawn city",
                       "beyond": "its number falls past the drawn street's end",
                       "district": "its street is not drawn or not numbered here: placed in its division only",
                       "no_trade": "a heading this tool does not sort into a trade"},
        "pooled_rates": pooled,
        "numbering": numbering,
        "headings": headings,
        "street_names": {t: street_display(t) for t in sorted(set(L["st"]) | {x for x in L["x"] if x})},
        "listing_columns": ["name", "trade", "heading", "street", "n1", "n2", "quarter", "cross", "page", "line", "placement"],
        "listings": lrows,
        "filler_columns": ["id", "trade", "kind", "listings", "upstairs", "workers"],
        "fillers": rows,
        "stats": stats,
    }
    if alpha:
        doc["alphabetical"] = {str(a["i"]): a["note"] for a in alpha}
    if rooms:
        doc["rooms"] = rooms
    return doc


ALPHA_HEADING = "(the alphabetical list)"


def alpha_citations(r):
    """The card names a reviewed line's other sources by their titles: each one's citation, read
    from its data/sources record (city-context.js adds them to the building's citations)."""
    return source_citations(r["place_sources"] + ((r.get("later") or {}).get("sources") or []))


def source_citations(sids):
    out = []
    for sid in dict.fromkeys(sids):
        src = json.loads((ROOT / "data" / "sources" / f"{sid}.json").read_text())
        tier = src.get("tier")
        out.append({"source_id": sid, "tier": int(tier) if str(tier).isdigit() else tier,
                    "citation": src["citation"], "url": src.get("url")})
    return out
PLACED = ("anchors", "anchor_origin", "rate", "corner", "alphabetical")


DOC = ("T-4007. A use for every shop, store, business block and works of the 1871 city, and, where Edwards' 1871 "
       "directory (classified business list, pp. 977 ff.) puts a business there, its occupant. Written by "
       "tools/build_1871_occupancy.py from data/context/1871/occupancy_listings.json (its compact reading of the OCR) "
       "and data/context/1871.json; renderers/web/js/city-context.js loads it on the first pick and puts the "
       "occupancy on the building's card. Each street's numbers rest on the book's own rule (p. 55, 'Numbering of the "
       "Houses') and anchors read from its Street and Avenue Guide and its corners (`numbering`); a building takes a "
       "listing when its number lands on the building's block face. Listings are attested; their buildings are "
       "inferred (anchored streets) or reconstructed (streets numbered by the pooled rate); estimated trades and "
       "worker counts are reconstructed (docs/LIBERTIES.md L-1871-occupancy-4007). Listing `trade` indexes `trades`; "
       "a filler's `listings` and `upstairs` index `listings`. T-4196: a few reviewed lines of the alphabetical list "
       "(ALPHABETICAL: a business address the classified list does not carry) are placed after the classified "
       "listings, each with its printed text, page image and place note in `alphabetical` (keyed by listing).")


def street_display(token):
    """'S|halsted|' -> 'S. Halsted', '|5|av' -> '5th av.' (as the book prints it)."""
    p, b, t = token.split("|")
    if b.isdigit():
        n = int(b)
        word = f"{n}{'d' if n % 10 in (2, 3) and n % 100 not in (12, 13) else 'st' if n % 10 == 1 and n % 100 != 11 else 'th'}"
    else:
        word = SPELL_OUT.get(b, b.capitalize())
    return (f"{p}. " if p else "") + word + ({"av": " av.", "pl": " pl.", "ct": " ct.", "rd": " rd."}.get(t, ""))


SPELL_OUT = {"lasalle": "LaSalle", "blueisland": "Blue Island", "cottagegrove": "Cottage Grove", "vanburen": "Van Buren",
             "dekoven": "DeKoven", "desplaines": "Desplaines", "stclair": "St. Clair", "obrien": "O'Brien"}


def dumps(doc):
    s = json.dumps(doc, ensure_ascii=False, separators=(",", ":"))
    return s.replace(',"listings":[[', ',"listings":[\n[').replace('],[', '],\n[') + "\n"


def write_extraction(rows, anchors, heads, sha):
    heads = sorted({r["h"] for r in rows})
    hidx = {h: k for k, h in enumerate(heads)}
    ex = {
        "_doc": "T-4007. The classified business listings and numbered corners of Edwards' Annual Directory of Chicago, "
                "1871, as tools/build_1871_occupancy.py --ocr reads them from the Internet Archive's OCR text "
                "(edwardsannualdir141871chic_djvu.txt). Kept so --build and --check run without the 7.7 MB text. "
                "Names as the OCR reads them; `page` is the printed page (+-1), `line` the djvu.txt line.",
        "source_id": SOURCE,
        "ocr_sha256": sha,
        "heads": heads,
        "listings": {
            "h": [hidx[r["h"]] for r in rows], "t": [r["t"] for r in rows], "name": [r["name"] for r in rows],
            "st": [r["st"] for r in rows], "n1": [r["nums"][0] if r["nums"] else 0 for r in rows],
            "n2": [r["nums"][1] if r["nums"] else 0 for r in rows], "q": [r["cor"][0] if r["cor"] else "" for r in rows],
            "x": [r["cor"][1] if r["cor"] else "" for r in rows], "up": [1 if r["up"] else 0 for r in rows],
            "page": [r["page"] for r in rows], "line": [r["line"] for r in rows],
        },
        "anchors": {k: [a[j] for a in anchors] for j, k in enumerate(("st", "num", "cross", "q", "page", "line", "how"))},
    }
    EXTRACT.write_text(json.dumps(ex, ensure_ascii=False, separators=(",", ":")).replace('],"', '],\n"') + "\n")


def load_inputs():
    ex = json.loads(EXTRACT.read_text())
    ex["heads"] = ex["heads"]
    L = ex["listings"]
    L["h"] = [ex["heads"][k] for k in L["h"]]
    return ex, json.loads(CONTEXT.read_text()), json.loads(WALLS.read_text()), json.loads(FRONTS.read_text())


def make():
    ex, ctx, walls, fronts = load_inputs()
    return dumps(build(ex, ctx, walls, fronts, json.loads(LANDMARKS.read_text())["landmarks"]))


def verify(text, ctx_ids):
    """The output's own rules, independent of how it was built."""
    errs = []
    doc = json.loads(text)
    if doc.get("source_id") != SOURCE or not (ROOT / "data" / "sources" / f"{SOURCE}.json").exists():
        errs.append("source_id does not resolve")
    if doc.get("liberty") != LIBERTY:
        errs.append("liberty")
    trades = list(doc["trades"])
    L = doc["listings"]
    seen = set()
    for r in doc["fillers"]:
        fid, tr, kind, main, up, wk = r
        if fid not in ctx_ids:
            errs.append(f"{fid}: not a building of the 1871 city")
        if fid in seen:
            errs.append(f"{fid}: twice")
        seen.add(fid)
        if not (0 <= tr < len(trades)):
            errs.append(f"{fid}: no trade")
        if kind == "L":
            if not main and not up:
                errs.append(f"{fid}: listed without a listing")
            for i in main + up:
                if not (0 <= i < len(L)) or L[i][10] not in PLACED:
                    errs.append(f"{fid}: listing {i} is not a placed listing")
                elif not L[i][8] or not L[i][9]:
                    errs.append(f"{fid}: listing {i} has no page and line")
            if main and trades[tr] != trades[L[main[0]][1]]:
                errs.append(f"{fid}: trade is not its listing's")
        elif kind in ("E", "D"):
            if main or up:
                errs.append(f"{fid}: an estimate carrying a listing")
        else:
            errs.append(f"{fid}: kind {kind}")
        if not (isinstance(wk, int) and 1 <= wk <= 2000):
            errs.append(f"{fid}: workers {wk}")
    placed = Counter(i for r in doc["fillers"] for i in r[3] + r[4])
    for i, l in enumerate(L):
        if l[10] in PLACED and placed[i] != 1:
            errs.append(f"listing {i} placed {placed[i]} times")
    # T-4196: a listing from the alphabetical list is one of the reviewed lines, with its printed
    # text and the page image it was read on, and its building is graded no better than reconstructed.
    reviewed = {(a["name"], a["page"], a["line"]) for a in ALPHABETICAL}
    notes = doc.get("alphabetical", {})
    for i, l in enumerate(L):
        if l[10] != "alphabetical":
            continue
        n = notes.get(str(i), {})
        if (l[0], l[8], l[9]) not in reviewed:
            errs.append(f"listing {i}: an alphabetical line nobody reviewed ({l[0]})")
        if not n.get("printed") or not str(n.get("image", "")).startswith(IA_PAGE.format("")) or not n.get("place_note"):
            errs.append(f"listing {i}: an alphabetical line without its printed text, page image or place note")
        elif "(reconstructed)" not in n["place_note"]:
            errs.append(f"listing {i}: an alphabetical line's building graded above reconstructed")
        for sid in n.get("place_sources", []) + ((n.get("later") or {}).get("sources") or []):
            if not (ROOT / "data" / "sources" / f"{sid}.json").exists():
                errs.append(f"listing {i}: source {sid} does not resolve")
            elif sid not in {c.get("source_id") for c in n.get("citations") or []}:
                errs.append(f"listing {i}: source {sid} has no citation for the card")
    errs += verify_rooms(doc.get("rooms"), ctx_ids)
    for key, m in doc["numbering"].items():
        if m["tier"] in ("anchors", "anchor_origin") and not m["anchors"]:
            errs.append(f"{key}: an anchored street without anchors")
        for a in m.get("anchors", []):
            if not a[2]:
                errs.append(f"{key}: an anchor without evidence")
    return errs


def verify_rooms(rooms, ctx_ids):
    """T-4193: every room is a reviewed line with its printed text, page and page image; a placed one
    stands in a building of the city, graded no better than inferred, its sources resolving; and every
    reviewed line is either placed or set down as not placed with its reason, never dropped."""
    errs = []
    if not ROOMS:
        return errs
    if not rooms:
        return ["rooms: the reviewed list is not in the file"]
    if rooms.get("liberty") != ROOM_LIBERTY or rooms.get("source_id") != SOURCE:
        errs.append("rooms: liberty or source")
    reviewed = {r["id"]: r for r in ROOMS}
    seen = Counter()
    for kind in ("placed", "not_placed"):
        for x in rooms.get(kind, []):
            rid = x.get("id")
            seen[rid] += 1
            r = reviewed.get(rid)
            if not r or (x.get("printed"), x.get("page"), x.get("line")) != (r["printed"], r["page"], r["line"]):
                errs.append(f"room {rid}: a line nobody reviewed, or its printed text, page or line changed")
                continue
            if x.get("image") != IA_PAGE.format(r["image"]):
                errs.append(f"room {rid}: without the page image it was read on")
            if x.get("liberty") != r.get("liberty", ROOM_LIBERTY) or x["liberty"] not in (ROOM_LIBERTY, OFFICE_LIBERTY):
                errs.append(f"room {rid}: not under the liberty its round recorded")
            if x.get("whole") and not r.get("whole"):
                errs.append(f"room {rid}: named as a whole building though it is not a hotel line")
            if kind == "not_placed":
                if "not_placed" not in r or not x.get("why"):
                    errs.append(f"room {rid}: set down as not placed without its reason")
                continue
            if "not_placed" in r:
                errs.append(f"room {rid}: placed though reviewed as not placed")
            if x.get("building") not in ctx_ids:
                errs.append(f"room {rid}: not a building of the 1871 city")
            if x.get("grade") not in ("inferred", "reconstructed"):
                errs.append(f"room {rid}: its building graded above inferred")
            if not x.get("place_note") or not x.get("address"):
                errs.append(f"room {rid}: no place note")
            for sid in x.get("place_sources", []):
                if not (ROOT / "data" / "sources" / f"{sid}.json").exists():
                    errs.append(f"room {rid}: source {sid} does not resolve")
    for rid in reviewed:
        if seen[rid] != 1:
            errs.append(f"room {rid}: set down {seen[rid]} times (a reviewed line is placed or not placed, once)")
    return errs


def check():
    ctx = json.loads(CONTEXT.read_text())
    ids = {b["id"] for b in ctx["buildings"]}
    committed = OUT.read_text()
    errs = verify(committed, ids)
    fresh = make()
    if fresh != committed:
        errs.append("occupancy.json is not what --build writes from the committed extraction (stale or edited)")
    if errs:
        print("OCCUPANCY FAIL —", "; ".join(errs[:12]))
        return 1
    s = json.loads(committed)["stats"]
    print(f"OCCUPANCY PASS — {s['fillers_listed']} buildings carry {sum(1 for r in json.loads(committed)['listings'] if r[10] in PLACED)} "
          f"directory listings, {s['fillers_estimated']} an estimated trade; reproduces from the committed extraction")
    return 0


def self_test():
    ctx = json.loads(CONTEXT.read_text())
    ids = {b["id"] for b in ctx["buildings"]}
    good = OUT.read_text()
    fails = 0

    def expect(label, text, want):
        nonlocal fails
        errs = verify(text, ids)
        ok = bool(errs) == want
        print(f"   self-test | {'ok  ' if ok else 'FAIL'} {label}: {'refused — ' + errs[0] if errs else 'passes'}")
        fails += 0 if ok else 1
    expect("the committed output", good, False)
    d = json.loads(good)
    d2 = copy.deepcopy(d); d2["source_id"] = "edwards_1871_invented"
    expect("an invented source", json.dumps(d2), True)
    d2 = copy.deepcopy(d)
    est = next(r for r in d2["fillers"] if r[2] == "E")
    lst = next(r for r in d2["fillers"] if r[2] == "L" and r[3])
    est[3] = list(lst[3])
    expect("an estimate passed off as a listing", json.dumps(d2), True)
    d2 = copy.deepcopy(d)
    lst = next(r for r in d2["fillers"] if r[2] == "L" and r[3])
    lst[0] = "context1871_nowhere"
    expect("a listing moved onto a building that is not in the city", json.dumps(d2), True)
    d2 = copy.deepcopy(d)
    lst = next(r for r in d2["fillers"] if r[2] == "L" and r[3])
    d2["listings"][lst[3][0]][9] = 0
    expect("a listing without its line", json.dumps(d2), True)
    d2 = copy.deepcopy(d)
    al = next((i for i, l in enumerate(d2["listings"]) if l[10] == "alphabetical"), None)
    if al is not None:
        d2["listings"][al][0] = "Someone Unread"
        expect("an alphabetical line nobody reviewed", json.dumps(d2), True)
        d2 = copy.deepcopy(d)
        d2["alphabetical"][str(al)]["place_note"] = d2["alphabetical"][str(al)]["place_note"].replace("(reconstructed)", "(inferred)")
        expect("an alphabetical line's building graded above reconstructed", json.dumps(d2), True)
        d2 = copy.deepcopy(d)
        d2["alphabetical"][str(al)]["place_sources"] = ["stead_1894_invented"]
        expect("an alphabetical line resting on an invented source", json.dumps(d2), True)
    if d.get("rooms"):
        d2 = copy.deepcopy(d); d2["rooms"]["placed"][0]["printed"] = "SOMEBODY UNREAD—1 Nowhere."
        expect("a room nobody read on the page", json.dumps(d2), True)
        d2 = copy.deepcopy(d); d2["rooms"]["placed"][0]["building"] = "context1871_nowhere"
        expect("a room moved onto a building that is not in the city", json.dumps(d2), True)
        d2 = copy.deepcopy(d); d2["rooms"]["placed"][0]["grade"] = "attested"
        expect("a room's building graded attested", json.dumps(d2), True)
        d2 = copy.deepcopy(d); d2["rooms"]["placed"][0]["image"] = ""
        expect("a room without its page image", json.dumps(d2), True)
        d2 = copy.deepcopy(d); d2["rooms"]["not_placed"].pop(0)
        expect("a reviewed room silently dropped", json.dumps(d2), True)
        d2 = copy.deepcopy(d); d2["rooms"]["not_placed"][0]["why"] = ""
        expect("a room not placed without its reason", json.dumps(d2), True)
        d2 = copy.deepcopy(d); d2["rooms"]["placed"][0]["place_sources"] = ["edwards_1871_invented"]
        expect("a room resting on an invented source", json.dumps(d2), True)
        d2 = copy.deepcopy(d); d2["rooms"]["placed"][-1]["liberty"] = "L-1871-nowhere"
        expect("a room under a liberty nobody recorded", json.dumps(d2), True)
        d2 = copy.deepcopy(d); d2["rooms"]["placed"][0]["whole"] = True
        expect("an office passed off as a whole hotel building", json.dumps(d2), True)
    damaged = good[: len(good) // 2]
    try:
        json.loads(damaged)
        expect("a truncated file", damaged, True)
    except ValueError:
        print("   self-test | ok   a truncated file: refused — does not parse")
    print("OCCUPANCY SELF-TEST", "PASS" if not fails else "FAIL")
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
        ctx = json.loads(CONTEXT.read_text())
        vocab = {geometry_key(s["name"])[1] for s in ctx["streets"] if s.get("name")}
        VOCAB.update(vocab)
        rows, anchors, heads, unknown, sha = extract(a.ocr, vocab)
        write_extraction(rows, anchors, heads, sha)
        print(f"wrote {EXTRACT.relative_to(ROOT)}: {len(rows)} listings, {len(anchors)} anchors")
    elif not a.build:
        ap.error("--ocr <djvu.txt>, --build, --check or --self-test")
    OUT.write_text(make())
    s = json.loads(OUT.read_text())["stats"]
    print(f"wrote {OUT.relative_to(ROOT)}: {json.dumps(s['listings_by_placement'])}; fillers {json.dumps(s['fillers'])}; workers {s['workers_total']}")
    return check()


if __name__ == "__main__":
    sys.exit(main())
