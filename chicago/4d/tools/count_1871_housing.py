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
block a fraction of one (rooms over the stores, a janitor); stables, sheds, warehouses and works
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
# Which division each of the 1869 ordinance's twenty wards lay in: Rauch's 1873 report walks the wards
# in order, the Fourth to the Sixth on the South Side (the Sixth "north of Twenty-second ... along the
# river"), the Seventh to the Fifteenth across the river ("between the Seventh and Fifteenth Wards"),
# then "coming to the North Side, the Sixteenth Ward ..." to the Nineteenth; the First to the Third are
# the South Side's oldest. Inferred from that order (rauch_1873_sewerage_report), and it fits: each
# group's 1870 families at 5.03 come to 77,400 South, 145,200 West and 73,600 North, below Colbert's
# 1871 figures by the year's growth.
WARD_DIVISION = {w: ("South" if w <= 6 else "West" if w <= 15 else "North") for w in range(1, 21)}
WARD_DIVISION_BASIS = ("inferred from the order Rauch's 1873 report walks the wards (rauch_1873_sewerage_report): "
                       "First to Sixth South, Seventh to Fifteenth West, Sixteenth to Twentieth North")


def ward_totals_check():
    """The ward rows add exactly to Table XXI's printed city totals (June 1870 federal census)."""
    fam = sum(f for f, _ in CENSUS_1870["wards"].values())
    dw = sum(d for _, d in CENSUS_1870["wards"].values())
    if (fam, dw) != (CENSUS_1870["families"], CENSUS_1870["dwellings"]):
        raise SystemExit(f"1870 ward rows add to {fam:,} families and {dw:,} dwellings, not the printed "
                         f"{CENSUS_1870['families']:,} and {CENSUS_1870['dwellings']:,}: a row is mis-transcribed")


ward_totals_check()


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
DOWNTOWN = {"commercial_2": (.4, 1.0), "commercial_3": (.3, 1.0), "commercial_4": (.25, 1.0), "commercial_5": (.2, 1.0),
            "commercial_6": (.2, 1.0), "frame_shop": (.6, 1.2)}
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

    cells = collections.defaultdict(lambda: collections.Counter())   # (division, district) -> counts
    homes = {}            # filler id -> [division, district, dwellings, families, persons]
    for b in ctx["buildings"]:
        div = division_of(rivers, b["e"], b["n"])
        dist = b["district"]
        c = cells[(div, dist)]
        c["buildings"] += 1
        kit = b["kit"]
        lodge = LODGING.get((occ.get(b["id"]) or {}).get("trade"))
        if lodge:
            dw, fam, per = lodge[1], 1, lodge[2]
            c["lodging_houses"] += 1
        else:
            dw, fam = (DOWNTOWN.get(kit) if dist == "central_business" else None) or DWELLING.get(kit, (0, 0))
            fam = dw * fam
            per = fam * PERSONS_PER_FAMILY
        if kit in HOUSE_FORMS or kit in ("frame_shop", "commercial_2"):
            c["frontage_dwellings"] += max(1.0, b["width_m"] / PERIOD_LOT_M)
        else:
            c["frontage_dwellings"] += dw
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
    return cells, tenements, lot_homes, occ, trades


def build_doc():
    cells, tenements, lot_homes, occ, trades = count()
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
        "counts_against": {"census_1870": CENSUS_1870, "occupations_1870": OCCUPATIONS_1870, "city_1871": COLBERT_1871},
        "rules": {
            "dwelling": {k: list(v) for k, v in DWELLING.items()},
            "downtown": {k: list(v) for k, v in DOWNTOWN.items()},
            "lodging": {k: list(v) for k, v in LODGING.items()},
            "tenement_families": TENEMENT,
            "tenement_districts": sorted(TENEMENT_DISTRICTS),
            "tenement_cap": "each division's families per dwelling raised no higher than its densest ward's in Table XXI",
            "ward_division": WARD_DIVISION_BASIS,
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
