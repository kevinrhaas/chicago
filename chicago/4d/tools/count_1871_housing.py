#!/usr/bin/env python3
"""Count the 1871 city's homes and workplaces against the city's own counts (T-4007).

    python3 tools/count_1871_housing.py           # write data/context/1871/housing_count.json
    python3 tools/count_1871_housing.py --check   # the committed file is what this writes
    python3 tools/count_1871_housing.py --report  # print the table, write nothing

The owner, 2026-12-04: "Do we have a place to live for all 300k people in chicago?" and "And places
for them to work, we will start to build out the people population model in the future like we have
in 1835". This is the count only: no person is placed.

WHAT IT COUNTS AGAINST (each figure opened and read, not remembered):

  * The federal census of June 1870, vol. I, Table XXI (p. 598, "Families and dwellings of fifty
    principal cities"): Chicago 298,977 people, 59,497 families (5.03 to a family), 44,620 dwellings
    (6.70 to a dwelling); and by ward (p. 599), whose twenty rows add exactly to those two totals
    (ward_totals_check holds it; five cells first mis-transcribed were corrected from the scan).
  * The census of 1870, vol. I, Table XXXII (p. 782, "Selected occupations ... the city of Chicago"):
    112,960 persons in all occupations; 533 in agriculture, 42,063 in professional and personal
    services (12,279 domestic servants, 17,717 laborers, 3,741 hotel and restaurant keepers and
    employés, 550 boarding-house keepers), 29,806 in trade and transportation, and the 40,558 left
    in manufactures and mining.
  * Colbert and Chamberlin, Chicago and the Great Conflagration (1871), p. 167: the city in 1871 by
    division, from Edwards's local canvass of that year (not the federal census): North 77,758 people and 13,800 buildings, South
    91,417 and 16,300, West 165,095 and 29,400; 334,270 people, 59,500 buildings.

HOW A DRAWN BUILDING IS READ AS HOMES (reconstructed, L-1871-homes-4007). Every house form is one
dwelling in the census's sense (a building people live in) with a number of families in it
(DWELLING below: a cottage mostly one family, a two-storey frame house often two, a shop a family
over or behind it, a store block outside the business centre flats over the stores); a downtown
store block one, with its ward's 1870 families per dwelling (the census counted every building
anyone slept in; the owner's ruling, T-4016); stables, sheds, warehouses and works
none. The lots layer's rear cottages and shanties (data/lots/1871.json, at Edwards's own rate of
"rear" addresses) are a dwelling and a family each. Where data/context/1871/occupancy.json names a
hotel or a boarding house, it houses its keepers and boarders instead.

THEN THE SHORTFALL, AND WHAT FILLS IT. Each division's 1871 people over 5.03 is the families it must
house. Where the drawn homes hold fewer, frame houses, shops and store blocks on its working streets
are marked TENEMENTS (a family a floor and one behind; the card reads the list), drawn by a seeded
order, until the division's families per dwelling reach those of its own densest ward in Table XXI
(the 2nd on the South Side, 1.49; the 8th on the West, 1.50; the 18th on the North, 1.74); no
further, because that is the most the census shows any part of that division doing.
What still remains is said, and why (a modeled capacity, neither census's count). Since T-4014 the
context city's house lots are the period's 25 ft (7.6 m), and each division's buildings are filled
to Edwards's 1871 count, so a drawn house is one of the period's; the FRONTAGE READING still counts a
wider front as more than one lot, at each division's own 1870 persons per dwelling.

THE SOUTH SIDE BY WARD (T-4016, the owner's audit of 2026-12-05). The South Division's buildings and
lot homes are also counted in the act of 1869's six wards (illinois_private_laws_1869, sec. 4; the lines
read on the City's centrelines of Monroe, Harrison, Sixteenth, Twenty-sixth and Clark), each against its
own people in June 1870 and June 1871 (sheahan_upton_1871_great_conflagration p. 50) and its dwellings
in June 1870 (Table XXI): `by_south_ward`, with each ward's houses, mixed-use buildings (a shop or block
with a family in it) and non-residential ones, and the dwellings its 1871 people need at its own 1870
persons per dwelling. The emitter fills the South's house lots ward by ward to it (WARD_FILL).

WORKPLACES (report only). The workers the occupancy estimate puts in the shops, blocks and works
(occupancy.json `workers`), by trade group, against Table XXXII's 112,960 scaled to 1871, and against
the part of them that worked at such a place (less the servants, laundresses, peddlers, teamsters,
sailors and building trades, and the laborers, whom the table does not place).
"""
from __future__ import annotations

import argparse
import collections
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
from lay_1871_lots import division_of, load_rivers, h01  # noqa: E402  (one division rule, one hash)

CONTEXT = ROOT / "data" / "context" / "1871.json"
LOTS = ROOT / "data" / "lots" / "1871.json"
OCCUPANCY = ROOT / "data" / "context" / "1871" / "occupancy.json"
PLAN = ROOT / "data" / "context" / "1871" / "plan.json"
OUT = ROOT / "data" / "context" / "1871" / "housing_count.json"
TICKET = "T-4007"
LIBERTY = "L-1871-homes-4007"

CENSUS_1870 = {
    "source": "census_1870_us_vol1",
    "locator": "vol. I, Table XXI, p. 598 (summary) and p. 599 (the Chicago ward rows); census.gov 1870a-54.pdf, page 3, and the Internet Archive scan, identifier 1870census",
    "population": 298977, "families": 59497, "dwellings": 44620, "persons_per_family": 5.03, "persons_per_dwelling": 6.70,
    # Ward rows as printed (families, dwellings), Table XXI, printed p. 599. Five cells were mis-transcribed at
    # first (wards 6, 12 and 13 families, 10 and 17 dwellings; the owner, checking the scan, PR 2688); read
    # right, the twenty rows add exactly to the printed totals, which ward_totals_check() holds.
    "wards": {1: (1324, 970), 2: (2219, 1494), 3: (3337, 2523), 4: (2117, 1887), 5: (2279, 2006), 6: (4126, 3095),
              7: (2966, 2094), 8: (4807, 3208), 9: (5820, 4515), 10: (2470, 1960), 11: (2678, 1810), 12: (2659, 2404),
              13: (1626, 1681), 14: (1870, 1661), 15: (4575, 3168), 16: (3006, 2131), 17: (3888, 2672), 18: (3703, 2128),
              19: (1740, 1395), 20: (2287, 1818)},
}
OCCUPATIONS_1870 = {
    "source": "census_1870_us_vol1",
    "locator": "vol. I, Table XXXII, p. 782, 'The city of Chicago, state of Illinois' (page image n859 of the Internet Archive scan)",
    "all_occupations": 112960, "agriculture": 533, "professional_and_personal": 42063, "trade_and_transportation": 29806,
    "manufactures_and_mining": 40558,
    "of_which": {"domestic_servants": 12279, "laborers": 17717, "hotel_and_restaurant": 3741, "boarding_house_keepers": 550,
                 "traders_and_dealers": 7466, "clerks_in_stores": 7835, "hucksters_peddlers_travelers": 1969,
                 "carmen_draymen_teamsters": 2996, "sailors_steamboatmen_watermen": 1959, "railroad_employes": 2711,
                 "carpenters_and_joiners": 6210, "masons_and_stone_cutters": 2077, "painters_and_varnishers": 2295,
                 "plasterers": 788, "launderers": 709},
}
# Who of them worked away from a shop, block or works the city draws: in other people's houses, on the
# street, the water or the farm, or on a building going up (the laborers are kept apart: Table XXXII
# does not say where they worked).
NOT_AT_A_WORKPLACE = ("domestic_servants", "launderers", "hucksters_peddlers_travelers", "carmen_draymen_teamsters",
                      "sailors_steamboatmen_watermen", "carpenters_and_joiners", "masons_and_stone_cutters",
                      "painters_and_varnishers", "plasterers")
COLBERT_1871 = {
    "source": "colbert_chamberlin_1871_great_conflagration",
    "locator": "p. 167, ch. XXXII 'Chicago in 1871': population, area, buildings and property by division (Edwards's 1871 census)",
    "population": {"North": 77758, "South": 91417, "West": 165095},
    "buildings": {"North": 13800, "South": 16300, "West": 29400},
}
PERSONS_PER_FAMILY = CENSUS_1870["persons_per_family"]
# The twenty wards of the act of 1869 (Illinois, Private Laws 1869, vol. I, pp. 330-332, sec. 4,
# illinois_private_laws_1869): the First to the Sixth in the South Division, the Seventh to the
# Fifteenth in the West, the Sixteenth to the Twentieth in the North, each bounded by street centres.
WARD_DIVISION = {w: ("South" if w <= 6 else "West" if w <= 15 else "North") for w in range(1, 21)}
WARD_DIVISION_BASIS = ("the act of 1869, sec. 4 (illinois_private_laws_1869, vol. I pp. 330-332): First to Sixth "
                       "in the South Division, Seventh to Fifteenth in the West, Sixteenth to Twentieth in the North")
# People by ward, June 1870 (the federal census) and June 1871 (the private canvass): Sheahan and Upton,
# The Great Conflagration (1871), p. 50, "The Population", read off the page image. The 1871 column adds
# exactly to its printed 334,270 (Colbert and Chamberlin's); the 1870 rows as printed add to 298,971, six
# fewer than the printed total (298,977, the federal census's), a slip in the book kept as printed.
# sheahan_upton_check() holds both sums.
SHEAHAN_UPTON_WARDS = {
    "source": "sheahan_upton_1871_great_conflagration",
    "locator": "p. 50, 'Population': 'In June, 1870, the Federal census was taken, and in June, 1871, it was again taken by private enterprise'",
    "totals": (298977, 334270),
    "rows_add_to": (298971, 334270),
    "wards": {1: (6522, 8103), 2: (14320, 13449), 3: (17681, 17934), 4: (12174, 14022), 5: (11566, 14991), 6: (19445, 22918),
              7: (13854, 15590), 8: (22911, 25420), 9: (27817, 30778), 10: (13771, 17292), 11: (15065, 16212), 12: (13970, 15018),
              13: (8928, 9740), 14: (9035, 9339), 15: (20361, 25706), 16: (14045, 16380), 17: (18078, 18814), 18: (17084, 18805),
              19: (8716, 9237), 20: (13628, 14522)},
}
# The South Division's six wards as the act bounds them (sec. 4), read on the City's centrelines of
# the same streets (data/context/1871/modern_clip*.json): the First from the river to the centre of
# Monroe Street, the Second to Harrison, the Third to Sixteenth; south of Sixteenth, the Fourth east
# of the centre of Clark Street "and a line corresponding ... projected southerly" to the centre of
# Twenty-sixth Street (projected east to the lake), the Fifth east of that line south of Twenty-sixth
# to the limits, the Sixth west of it to the limits.
WARD_LAW = {
    "source": "illinois_private_laws_1869",
    "locator": "vol. I, pp. 330-331, 'An act to amend the charter of the city of Chicago' (1869), sec. 4, the First to the Sixth Wards",
    "lines": {"monroe": ("W Monroe St", "E Monroe St"), "harrison": ("W Harrison St", "E Harrison St"),
              "sixteenth": ("W 16th St", "E 16th St"), "twenty_sixth": ("W 26th St", "E 26th St"), "clark": ("S Clark St",)},
}
CLIPS = (ROOT / "data" / "context" / "1871" / "modern_clip.json", ROOT / "data" / "context" / "1871" / "modern_clip_south.json")


def ward_totals_check():
    """The ward rows add exactly to Table XXI's printed city totals (June 1870 federal census)."""
    fam = sum(f for f, _ in CENSUS_1870["wards"].values())
    dw = sum(d for _, d in CENSUS_1870["wards"].values())
    if (fam, dw) != (CENSUS_1870["families"], CENSUS_1870["dwellings"]):
        raise SystemExit(f"1870 ward rows add to {fam:,} families and {dw:,} dwellings, not the printed "
                         f"{CENSUS_1870['families']:,} and {CENSUS_1870['dwellings']:,}: a row is mis-transcribed")


ward_totals_check()


def sheahan_upton_check():
    """Sheahan and Upton's ward columns add exactly to their printed totals."""
    w = SHEAHAN_UPTON_WARDS["wards"]
    got = (sum(a for a, _ in w.values()), sum(b for _, b in w.values()))
    if got != SHEAHAN_UPTON_WARDS["rows_add_to"]:
        raise SystemExit(f"Sheahan and Upton's ward columns add to {got}, not the page's {SHEAHAN_UPTON_WARDS['rows_add_to']}: a row is mis-transcribed")
    south = sum(b for k, (_, b) in w.items() if WARD_DIVISION[k] == "South")
    if south != COLBERT_1871["population"]["South"]:
        raise SystemExit(f"the South wards' 1871 people ({south:,}) are not Colbert's South Division ({COLBERT_1871['population']['South']:,})")


sheahan_upton_check()


class SouthWards:
    """Which of the act's six South Division wards a point stands in (WARD_LAW)."""

    def __init__(self):
        pts = collections.defaultdict(list)
        for path in CLIPS:
            doc = json.loads(path.read_text())
            names = doc["names"]
            for seg in doc["segments"]:
                g = seg[9]
                pts[names[seg[0]]] += [(g[i], g[i + 1]) for i in range(0, len(g), 2)]
        self.lines = {}
        for key, modern in WARD_LAW["lines"].items():
            got = sorted({p for m in modern for p in pts.get(m, [])})
            if len(got) < 2:
                raise SystemExit(f"ward line {key}: {modern} is not in the street clips")
            self.lines[key] = got
        # Clark Street's centre, and its line projected straight on south: a least-squares e on n
        # through the street's last two kilometres.
        tail = [p for p in self.lines["clark"] if p[1] < min(q[1] for q in self.lines["clark"]) + 2000]
        mn = sum(p[1] for p in tail) / len(tail)
        me = sum(p[0] for p in tail) / len(tail)
        var = sum((p[1] - mn) ** 2 for p in tail) or 1.0
        slope = sum((p[1] - mn) * (p[0] - me) for p in tail) / var
        self.clark = lambda n: me + slope * (n - mn)

    def n_of(self, key, e):
        """The centre's northing at an easting; past either end, held at the end's (projected on)."""
        line = self.lines[key]
        if e <= line[0][0]:
            return line[0][1]
        if e >= line[-1][0]:
            return line[-1][1]
        for a, b in zip(line, line[1:]):
            if a[0] <= e <= b[0]:
                return a[1] if b[0] == a[0] else a[1] + (b[1] - a[1]) * (e - a[0]) / (b[0] - a[0])
        return line[-1][1]

    def ward(self, e, n):
        if n > self.n_of("monroe", e):
            return 1
        if n > self.n_of("harrison", e):
            return 2
        if n > self.n_of("sixteenth", e):
            return 3
        if e >= self.clark(n):
            return 4 if n > self.n_of("twenty_sixth", e) else 5
        return 6


def division_rates():
    """Per division: the 1870 families per dwelling of its wards together, and of its densest ward."""
    out = {}
    for div in ("North", "South", "West"):
        ws = {w: fd for w, fd in CENSUS_1870["wards"].items() if WARD_DIVISION[w] == div}
        fam, dw = sum(f for f, _ in ws.values()), sum(d for _, d in ws.values())
        dense = max(ws.items(), key=lambda kv: kv[1][0] / kv[1][1])
        out[div] = {"wards": sorted(ws), "families": fam, "dwellings": dw, "families_per_dwelling": round(fam / dw, 3),
                    "persons_per_dwelling": round(fam / dw * PERSONS_PER_FAMILY, 2),
                    "densest_ward": dense[0], "cap_families_per_dwelling": round(dense[1][0] / dense[1][1], 3)}
    return out


DIVISION_RATES = division_rates()
PERIOD_LOT_M = 7.62         # 25 ft

# kit -> (dwellings, families in each). Reconstructed (L-1871-homes-4007).
DWELLING = {
    "timber_cottage": (1, 1.2), "timber_house": (1, 1.5), "timber_hip": (1, 1.3), "brick_cottage": (1, 1.1),
    "brick_rowhouse": (1, 1.15), "brick_mansard": (1, 1.05), "villa_hip": (1, 1.0), "frame_shop": (1, 1.3),
    "commercial_2": (1, 1.5), "commercial_3": (1, 2.0),
    "stable": (0, 0), "industrial_shed": (0, 0), "warehouse": (0, 0), "factory": (0, 0),
}
# The business centre's store blocks. The 1870 census counted as a dwelling every building
# anyone slept in, so (the owner, 2026-12-05, T-4016) each store block downtown is one dwelling
# holding its ward's own 1870 families per dwelling (Table XXI), or its division's outside the
# South Division's wards. It was a fraction of a dwelling before (L-1871-homes-4007).
DOWNTOWN = {"commercial_2", "commercial_3", "commercial_4", "commercial_5", "commercial_6", "frame_shop"}


def dwellings_of(kit, dist, div, ward=None):
    """(dwellings, families in each) a non-lodging building holds by its form and district."""
    if dist == "central_business" and kit in DOWNTOWN:
        return 1, census_families_per_dwelling(div, ward)
    return DWELLING.get(kit, (0, 0))


def census_families_per_dwelling(div, ward=None):
    """Table XXI's families per dwelling: the ward's own where it is known, else the division's."""
    if ward is not None:
        fam, dw = CENSUS_1870["wards"][ward]
        return fam / dw
    return DIVISION_RATES[div]["families_per_dwelling"]
HOUSE_FORMS = {"timber_cottage", "timber_house", "timber_hip", "brick_cottage", "brick_rowhouse", "brick_mansard", "villa_hip"}
LODGING = {"hotel": ("dwelling", 1, 45), "boarding": ("dwelling", 1, 16)}   # trade -> (kind, dwellings, persons)
# Tenements: families a marked building holds, by form; and where it may be marked.
TENEMENT = {"timber_house": 4, "frame_shop": 3, "commercial_2": 4, "commercial_3": 6, "brick_rowhouse": 3, "timber_hip": 3}
TENEMENT_DISTRICTS = {"river_industry", "mixed_neighborhood", "west_residential", "north_residential", "outer_settlement"}


def read_occupancy():
    """filler id -> {trade, workers} from W1's occupancy.json, or {} before it lands."""
    if not OCCUPANCY.exists():
        return {}, []
    doc = json.loads(OCCUPANCY.read_text())
    cols = doc.get("filler_columns") or []
    trades = list((doc.get("trades") or {}).keys())
    out = {}
    for row in doc.get("fillers", []):
        rec = dict(zip(cols, row)) if cols else {}
        t = rec.get("trade")
        out[rec.get("id")] = {"trade": trades[t] if isinstance(t, int) and 0 <= t < len(trades) else t,
                              "workers": rec.get("workers") or 0}
    return out, trades


def count():
    ctx = json.loads(CONTEXT.read_text())
    lots = json.loads(LOTS.read_text())
    occ, trades = read_occupancy()
    rivers = load_rivers()
    kinds = {v: k for k, v in lots["item_kinds"].items()}
    by_id = {b["id"]: b for b in ctx["buildings"]}
    south = SouthWards()

    cells = collections.defaultdict(lambda: collections.Counter())   # (division, district) -> counts
    wards = collections.defaultdict(lambda: collections.Counter())   # South ward -> counts
    ward_of = {}
    homes = {}            # filler id -> [division, district, dwellings, families, persons]
    for b in ctx["buildings"]:
        div = division_of(rivers, b["e"], b["n"])
        dist = b["district"]
        c = cells[(div, dist)]
        c["buildings"] += 1
        kit = b["kit"]
        w = south.ward(b["e"], b["n"]) if div == "South" else None
        if w is not None:
            ward_of[b["id"]] = w
        lodge = LODGING.get((occ.get(b["id"]) or {}).get("trade"))
        if lodge:
            dw, fam, per = lodge[1], 1, lodge[2]
            c["lodging_houses"] += 1
        else:
            dw, fam = dwellings_of(kit, dist, div, w)
            fam = dw * fam
            per = fam * PERSONS_PER_FAMILY
        if kit in HOUSE_FORMS or kit in ("frame_shop", "commercial_2"):
            c["frontage_dwellings"] += max(1.0, b["width_m"] / PERIOD_LOT_M)
        else:
            c["frontage_dwellings"] += dw
        if div == "South":
            wc = wards[w]
            wc["buildings"] += 1
            wc["dwellings"] += dw
            wc["families"] += fam
            wc["persons"] += per
            wc["frontage_dwellings"] += max(1.0, b["width_m"] / PERIOD_LOT_M) if (kit in HOUSE_FORMS or kit in ("frame_shop", "commercial_2")) else dw
            wc["houses" if kit in HOUSE_FORMS else "mixed_use" if dw else "non_residential"] += 1
            if lodge:
                wc["lodging_houses"] += 1
        if dw:
            homes[b["id"]] = [div, dist, dw, fam, per]
            c["dwellings"] += dw
            c["families"] += fam
            c["persons"] += per
            c["dwelling_buildings"] += 1
        c["workers"] += (occ.get(b["id"]) or {}).get("workers") or 0
    # The lots' rear cottages and shanties.
    lot_homes = collections.Counter()
    for row in lots["lots"]:
        it = row[9]
        b = by_id.get(row[0])
        div = division_of(rivers, row[1], row[2])
        dist = b["district"] if b else ("mixed_neighborhood" if row[0].startswith("sands_") else "outer_settlement")
        for i in range(0, len(it), 5):
            k = kinds.get(it[i])
            if k in ("rear_cottage", "shanty"):
                c = cells[(div, dist)]
                c[k + "s"] += 1
                c["dwellings"] += 1
                c["families"] += 1
                c["persons"] += PERSONS_PER_FAMILY
                c["frontage_dwellings"] += 1
                lot_homes[k] += 1
                if div == "South":
                    wc = wards[south.ward(row[1], row[2])]
                    wc[k + "s"] += 1
                    wc["dwellings"] += 1
                    wc["families"] += 1
                    wc["persons"] += PERSONS_PER_FAMILY
                    wc["frontage_dwellings"] += 1

    # Each division's families to house in 1871, shared among its districts by their frontage.
    divs = sorted(COLBERT_1871["population"])
    front_div = collections.Counter()
    for (div, dist), c in cells.items():
        front_div[div] += c["frontage_dwellings"]
    for (div, dist), c in cells.items():
        share = c["frontage_dwellings"] / front_div[div] if front_div[div] else 0
        c["people_1871"] = COLBERT_1871["population"][div] * share

    # Tenements: fill each division's shortfall up to the densest ward's families per dwelling.
    tenements = []
    for div in divs:
        need = COLBERT_1871["population"][div] / PERSONS_PER_FAMILY
        have = sum(c["families"] for (d, _), c in cells.items() if d == div)
        dwell = sum(c["dwellings"] for (d, _), c in cells.items() if d == div)
        cap = DIVISION_RATES[div]["cap_families_per_dwelling"] * dwell
        cands = sorted((h01(fid, "tenement"), fid) for fid, h in homes.items()
                       if h[0] == div and h[1] in TENEMENT_DISTRICTS and by_id[fid]["kit"] in TENEMENT
                       and not LODGING.get((occ.get(fid) or {}).get("trade")))
        for _, fid in cands:
            if have >= need or have >= cap:
                break
            h = homes[fid]
            add = min(TENEMENT[by_id[fid]["kit"]] - h[3], need - have, cap - have)
            if add <= 0:
                continue
            c = cells[(div, h[1])]
            c["tenements"] += 1
            c["families"] += add
            c["persons"] += add * PERSONS_PER_FAMILY
            have += add
            tenements.append([fid, round(h[3] + add, 1)])
            if fid in ward_of:
                wc = wards[ward_of[fid]]
                wc["tenements"] += 1
                wc["families"] += add
                wc["persons"] += add * PERSONS_PER_FAMILY
    return cells, tenements, lot_homes, occ, trades, wards


def build_doc():
    cells, tenements, lot_homes, occ, trades, wards = count()
    r = lambda v: int(round(v))
    rows = []
    for (div, dist), c in sorted(cells.items()):
        rows.append({"division": div, "district": dist, "buildings": c["buildings"], "dwelling_buildings": c["dwelling_buildings"],
                     "rear_cottages": c["rear_cottages"], "shanties": c["shantys"], "lodging_houses": c["lodging_houses"],
                     "tenements": c["tenements"], "dwellings": r(c["dwellings"]), "families": r(c["families"]),
                     "persons_housed": r(c["persons"]), "people_1871": r(c["people_1871"]),
                     "surplus": r(c["persons"] - c["people_1871"]), "frontage_dwellings": r(c["frontage_dwellings"]),
                     "workers_placed": r(c["workers"])})
    def total(key, pred=lambda x: True):
        return sum(x[key] for x in rows if pred(x))
    by_div = []
    for div in sorted(COLBERT_1871["population"]):
        p = lambda x, d=div: x["division"] == d
        need = COLBERT_1871["population"][div]
        housed = total("persons_housed", p)
        dw = total("dwellings", p)
        fr = total("frontage_dwellings", p)
        by_div.append({"division": div, "people_1871": need, "buildings_1871": COLBERT_1871["buildings"][div],
                       "buildings_drawn": total("buildings", p), "dwellings": dw, "families": total("families", p),
                       "persons_housed": housed, "surplus": housed - need,
                       "frontage_dwellings": fr,
                       "persons_housed_by_frontage": r(fr * DIVISION_RATES[div]["persons_per_dwelling"]),
                       "census_1870_wards": DIVISION_RATES[div]})
    by_ward = []
    for w in sorted(wards):
        c = wards[w]
        p70, p71 = SHEAHAN_UPTON_WARDS["wards"][w]
        fam70, dw70 = CENSUS_1870["wards"][w]
        need = p71 / (p70 / dw70)
        by_ward.append({"ward": w, "people_1870": p70, "people_1871": p71, "families_1870": fam70, "dwellings_1870": dw70,
                        "persons_per_dwelling_1870": round(p70 / dw70, 2), "dwellings_1871_at_1870_rate": r(need),
                        "buildings": c["buildings"], "houses": c["houses"], "mixed_use": c["mixed_use"],
                        "non_residential": c["non_residential"], "lodging_houses": c["lodging_houses"],
                        "rear_cottages": c["rear_cottages"], "shanties": c["shantys"], "tenements": c["tenements"],
                        "dwellings": r(c["dwellings"]), "families": r(c["families"]), "persons_housed": r(c["persons"]),
                        "frontage_dwellings": r(c["frontage_dwellings"]),
                        "dwellings_short_of_1870": r(dw70 - c["dwellings"]), "dwellings_short_of_1871_need": r(need - c["dwellings"]),
                        "persons_surplus": r(c["persons"] - p71)})
    people = sum(COLBERT_1871["population"].values())
    housed = total("persons_housed")
    workers = total("workers_placed")
    work_by_trade = collections.Counter()
    for fid, o in occ.items():
        work_by_trade[o.get("trade") or "unknown"] += o.get("workers") or 0
    scale = people / CENSUS_1870["population"]
    o = OCCUPATIONS_1870
    at_work = (o["all_occupations"] - o["agriculture"] - o["of_which"]["laborers"]
               - sum(o["of_which"][k] for k in NOT_AT_A_WORKPLACE))
    doc = {
        "_doc": (__doc__ or "").strip().split("\n\n")[0],
        "kind": "chicago4d_housing_count_1871_v1",
        "scene": "1871",
        "ticket": TICKET,
        "liberty": LIBERTY,
        "generated_by": "tools/count_1871_housing.py",
        "grade": "reconstructed",
        "inputs_sha256": hashlib.sha256(b"".join(p.read_bytes() for p in (CONTEXT, LOTS, PLAN) + ((OCCUPANCY,) if OCCUPANCY.exists() else ()))).hexdigest(),
        "counts_against": {"census_1870": CENSUS_1870, "occupations_1870": OCCUPATIONS_1870, "city_1871": COLBERT_1871,
                           "wards_1870_1871": SHEAHAN_UPTON_WARDS, "ward_law_1869": WARD_LAW},
        "rules": {
            "dwelling": {k: list(v) for k, v in DWELLING.items()},
            "downtown": {"forms": sorted(DOWNTOWN), "dwellings": 1, "families_per_dwelling": "Table XXI's, of the South ward the block stands in (else its division's)", "basis": "the owner, 2026-12-05 (T-4016): a store block anyone slept in is one dwelling, as the 1870 census counted"},
            "lodging": {k: list(v) for k, v in LODGING.items()},
            "tenement_families": TENEMENT,
            "tenement_districts": sorted(TENEMENT_DISTRICTS),
            "tenement_cap": "each division's families per dwelling raised no higher than its densest ward's in Table XXI",
            "ward_division": WARD_DIVISION_BASIS,
            "south_wards": ("each South Division building and lot home is put in the act of 1869's ward by the centres of Monroe, "
                            "Harrison, Sixteenth and Twenty-sixth Streets and of Clark Street projected straight on south, read on "
                            "the City's centrelines of those streets; a ward's 1871 dwellings are its 1871 people at its own 1870 "
                            "persons per dwelling (Sheahan and Upton p. 50 over Table XXI)"),
            "frontage_reading": "each house and shop counted as its frontage over a 25 ft lot (at least one), at its division's 1870 persons per dwelling",
            "persons_per_family": PERSONS_PER_FAMILY,
            "period_lot_m": PERIOD_LOT_M,
            "people_1871_by_district": "each division's 1871 people shared among its districts by their frontage dwellings",
        },
        "answer": {
            "people_1871": people,
            "people_1870": CENSUS_1870["population"],
            "persons_housed": housed,
            "surplus": housed - people,
            "dwellings_drawn": total("dwellings"),
            "dwellings_1870": CENSUS_1870["dwellings"],
            "families_housed": total("families"),
            "families_1870": CENSUS_1870["families"],
            "rear_cottages": lot_homes["rear_cottage"],
            "shanties": lot_homes["shanty"],
            "tenements": len(tenements),
            "frontage_dwellings": total("frontage_dwellings"),
            "persons_housed_by_frontage": sum(x["persons_housed_by_frontage"] for x in by_div),
            "frontage_dwellings_needed_1871": r(sum(COLBERT_1871["population"][d] / DIVISION_RATES[d]["persons_per_dwelling"] for d in DIVISION_RATES)),
            "workers_placed": workers,
            "workers_1870": OCCUPATIONS_1870["all_occupations"],
            "workers_1871_scaled": r(OCCUPATIONS_1870["all_occupations"] * scale),
            "workers_placed_share": round(workers / (OCCUPATIONS_1870["all_occupations"] * scale), 3) if workers else 0,
            "workers_at_a_workplace_1871": r(at_work * scale),
            "laborers_1871": r(OCCUPATIONS_1870["of_which"]["laborers"] * scale),
            "workers_at_a_workplace_basis": ("Table XXXII's 112,960 less agriculture and those it names who worked in others' "
                                             "houses, on the street or the water, or on a building site (" + ", ".join(NOT_AT_A_WORKPLACE)
                                             + ") and less the laborers, scaled by 334,270 / 298,977"),
            "occupancy_read": OCCUPANCY.exists(),
        },
        "by_division": by_div,
        "by_district": rows,
        "by_south_ward": by_ward,
        "workers_by_trade": dict(sorted(work_by_trade.items(), key=lambda kv: -kv[1])),
        "tenement_columns": ["filler", "families"],
        "tenements": sorted(tenements),
    }
    return doc


def report(doc):
    a = doc["answer"]
    print(f"1871: {a['people_1871']:,} people (Colbert & Chamberlin p. 167); 1870: {a['people_1870']:,} in "
          f"{a['dwellings_1870']:,} dwellings, {a['families_1870']:,} families (census Table XXI)")
    print(f"drawn: {a['dwellings_drawn']:,} dwellings ({a['rear_cottages']} rear cottages, {a['shanties']} shanties, "
          f"{a['tenements']} tenements), {a['families_housed']:,} families, {a['persons_housed']:,} people housed "
          f"-> {'surplus' if a['surplus'] >= 0 else 'short'} {abs(a['surplus']):,}")
    print(f"frontage reading: {a['frontage_dwellings']:,} dwellings (1871 needs {a['frontage_dwellings_needed_1871']:,}), "
          f"{a['persons_housed_by_frontage']:,} people at each division's 1870 persons per dwelling")
    print(f"workers placed {a['workers_placed']:,} of {a['workers_1871_scaled']:,} (1870's {a['workers_1870']:,} scaled to 1871); "
          f"{a['workers_at_a_workplace_1871']:,} of them worked at a shop, block or works, besides {a['laborers_1871']:,} laborers")
    print(f"{'division':8} {'district':20} {'bldgs':>6} {'dwell':>6} {'rear':>5} {'shan':>5} {'ten':>5} {'fam':>7} {'housed':>8} {'1871':>8} {'+/-':>8} {'front':>7} {'work':>7}")
    for x in doc["by_district"]:
        print(f"{x['division']:8} {x['district']:20} {x['buildings']:6} {x['dwellings']:6} {x['rear_cottages']:5} {x['shanties']:5} "
              f"{x['tenements']:5} {x['families']:7} {x['persons_housed']:8} {x['people_1871']:8} {x['surplus']:8} {x['frontage_dwellings']:7} {x['workers_placed']:7}")
    print(f"{'ward':>4} {'1870':>7} {'1871':>7} {'dw1870':>6} {'need71':>6} {'bldgs':>6} {'house':>6} {'mixed':>6} {'nonres':>6} "
          f"{'rear':>5} {'ten':>5} {'dwell':>6} {'short70':>7} {'short71':>7} {'housed':>7} {'+/-':>7}")
    for x in doc["by_south_ward"]:
        print(f"{x['ward']:4} {x['people_1870']:7} {x['people_1871']:7} {x['dwellings_1870']:6} {x['dwellings_1871_at_1870_rate']:6} "
              f"{x['buildings']:6} {x['houses']:6} {x['mixed_use']:6} {x['non_residential']:6} {x['rear_cottages'] + x['shanties']:5} "
              f"{x['tenements']:5} {x['dwellings']:6} {x['dwellings_short_of_1870']:7} {x['dwellings_short_of_1871_need']:7} "
              f"{x['persons_housed']:7} {x['persons_surplus']:7}")
    for x in doc["by_division"]:
        print(f"{x['division']:8} people {x['people_1871']:7,} housed {x['persons_housed']:7,} ({x['surplus']:+,}); "
              f"buildings 1871 {x['buildings_1871']:,} drawn {x['buildings_drawn']:,}; frontage reading {x['persons_housed_by_frontage']:,}")


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--report", action="store_true")
    a = ap.parse_args()
    doc = build_doc()
    text = json.dumps(doc, separators=(",", ":"), ensure_ascii=False) + "\n"
    if a.report:
        report(doc)
        return 0
    if a.check:
        if not OUT.exists() or OUT.read_text() != text:
            print(f"{OUT.relative_to(ROOT)} is stale: run python3 tools/count_1871_housing.py", file=sys.stderr)
            return 1
        print(f"1871 housing count: {doc['answer']['persons_housed']:,} housed of {doc['answer']['people_1871']:,}; "
              f"{OUT.relative_to(ROOT)} current")
        return 0
    OUT.write_text(text)
    print(f"1871 housing count written to {OUT.relative_to(ROOT)} ({len(text) / 1e3:.0f} kB)")
    report(doc)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
