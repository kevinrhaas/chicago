#!/usr/bin/env python3
"""T-4192 (the owner, 2026-12-14): the 1871 downtown buildings Andreas engraves, and the Lind Block.

    python3 docs/RESEARCH/downtown-1871-4192/build.py          # write data/structures/<id>.json
    python3 docs/RESEARCH/downtown-1871-4192/build.py --probe  # print where each lands, and what it meets

The audit of 2026-12-14 ("tell me if anything at all is missing") found the Lind Block, one of the
few buildings inside the burnt district the fire passed by (Andreas vol. 2, p. 753), Hooley's Opera
House (Edwards 1871's theatres; Andreas vol. 2, p. 609), and a run of business buildings Andreas
engraves that the town drew only as generated fronts. Seven are built here on the landmark_1871
archetype, each set on the 1871 plan's own street lines at the corner or number Edwards' 1871
directory gives (docs/RESEARCH/civic-houses-1871-3955/place.py):

- the Lind Block, Randolph Street at the north-west corner of Market (Andreas p. 753, engraved);
- the Exchange Bank Building, Lake Street at the south-west corner of Clark (p. 619);
- the Union National Bank Building, LaSalle Street at the south-west corner of Washington (p. 620);
- the State Savings Institution, the "Bee Hive" bank, 80 and 82 LaSalle Street (p. 628);
- the Republic Life Building, 159-163 LaSalle Street (p. 637);
- Culver, Page, Hoyne & Co.'s building, 118 and 120 Monroe Street (p. 487);
- Hooley's Opera House, the old Bryan Hall, 87 and 89 Clark Street (no picture found: reconstructed).

Each record is written once by this script and is then the data: the generator
(generators/landmark_1871_emit.py) builds its GLB. The engravings are drawn, not measured: every
size is read from the bays against a storey's height, or reconstructed (L-1871-downtown-4192).
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / "docs/RESEARCH/civic-houses-1871-3955"))
import place  # noqa: E402

ORIGIN_E, ORIGIN_N = 447072.7, 4637395.8   # data/datum.json
LIBERTY = "L-1871-downtown-4192"
SETBACK = 0.3

ANDREAS = "andreas_1885_v2"
EDWARDS = "edwards_chicago_directory_1871"
MITCHELL = "mitchell_1870_chicago_map"
LIND_PLATE = "andreas_1885_v2_lind_block_plate"
EXCHANGE_PLATE = "andreas_1885_v2_exchange_bank_building_plate"
UNION_PLATE = "andreas_1885_v2_union_national_bank_building_plate"
BEEHIVE_PLATE = "andreas_1885_v2_bee_hive_bank_plate"
REPUBLIC_PLATE = "andreas_1885_v2_republic_life_building_plate"
CULVER_PLATE = "andreas_1885_v2_culver_page_hoyne_building_plate"

PLAN_REASON = ("Set on the 1871 plan's street lines (traced from Mitchell's 1870 map) at the corner or number "
               "the directory gives; no platted corner or traced frontage for the 1871 city is in "
               "data/traces/street_control.json to recompute it from.")


def wrap(comp):
    """The composition's own grade: the value's grade, sources and note."""
    w = {"value": comp, "confidence": comp.get("confidence", "inferred")}
    if comp.get("sources"):
        w["sources"] = list(comp["sources"])
    w["note"] = comp.get("note") or "Read from the pictures and texts named on each part; the rest is reconstructed (each part's note)."
    return w


def part(conf, sources, note, **kw):
    kw.update({"confidence": conf, "sources": sources, "note": note})
    return kw


def face(bays, storeys, **kw):
    d = {"bays": bays, "storeys": storeys}
    d.update(kw)
    return d


def win(kind, w, h, sill, hood="none", **kw):
    d = {"kind": kind, "w": w, "h": h, "sill": sill, "hood": hood}
    d.update(kw)
    return d


def even(n, length, margin):
    """n bay centres evenly across a face `length` long, `margin` in from each end."""
    if n == 1:
        return [round(length / 2, 2)]
    step = (length - 2 * margin) / (n - 1)
    return [round(margin + step * i, 2) for i in range(n)]


def strips(*ss, w=0.7, proj=0.15):
    """Flat stone strips (pilasters) up a front at each s."""
    return [{"s": x, "w": w, "proj": proj} for x in ss]


def position(e, n, rot, where, conf, sources, note, reason=PLAN_REASON):
    return {
        "utm_e": round(ORIGIN_E + e, 3), "utm_n": round(ORIGIN_N + n, 3), "rotation_deg": round(rot % 360.0, 2),
        "symbolic_location": where, "confidence": conf, "sources": sources,
        "note": note + f" The footprint's origin is local E {e:.2f} N {n:.2f}.",
        "derivation": {"method": "not_derivable", "reason": reason},
    }



def plat_refusal(street, depth, side, effect):
    """The position.note paragraph that argues a lap of the 1835 plat corridor (measure_corridor_intrusion)."""
    return (f" IT LAPS THE 1835 PLAT'S {street.upper()} STREET BY ABOUT {depth} m, AND THAT IS REFUSED IN WRITING, NOT "
            f"REPAIRED (T-4192; tools/corridor_intrusion_baseline.json `refused`). The corridor is derived from the 1835 "
            f"street control, whose {street} Street in the original town lies {side} of the 1871 plan's, its edge reaching "
            f"past the plan's building line; the 1871 scene draws the plan's street, and moving the building {depth} m west to "
            f"clear the older line would {effect}.")


def record(sid, name, function, built, research_note, phase):
    return {"id": sid, "name": name, "archetype": "landmark_1871", "function": function, "built": built,
            "research_note": research_note, "phases": [phase]}


def burned(note, sources=(ANDREAS,)):
    return {"fate": "burned", "left": "walls", "sources": list(sources), "note": note}


def at_number(face_id, number):
    """(e, n) on a directory face's street line at a house number's share of its span."""
    faces = {f["id"]: f for f in json.loads((ROOT / "data/context/1871/directory_fronts.json").read_text())["faces"]}
    f = faces[face_id]
    lo, hi = f["numbers"]
    t = (number - lo) / (hi - lo)
    (ae, an), (be, bn) = f["a"], f["b"]
    return ae + (be - ae) * t, an + (bn - an) * t


def frame_from_corner(ce, cn, rot):
    """The frame's unit axes (u east-ish, v north-ish) for a rotation, as world_poly turns them."""
    th = math.radians(rot)
    return (math.cos(th), -math.sin(th)), (math.sin(th), math.cos(th))


def origin_for(corner_e, corner_n, u0, v0, rot):
    """The footprint origin that puts the frame's point (u0, v0) on the world point (corner_e, corner_n)."""
    (ue, un), (ve, vn) = frame_from_corner(0, 0, rot)
    return corner_e - (u0 * ue + v0 * ve), corner_n - (u0 * un + v0 * vn)


# --------------------------------------------------------------------------- the Lind Block

def lind_block():
    # North-west corner of Randolph and Market: the front on Market's west building line, the side on
    # Randolph's north line. The frame's east side (u = W) is Market's line, its south side Randolph's.
    me, mhw, _ = place.ns_info(71.2, -230.0)
    rn, rhw = place.ew_info(60.0, -251.4)
    rot = place.tilt_ns(71.2, -230.0)
    W, D = 20.6, 46.0
    corner_e, corner_n = me - mhw - SETBACK, rn + rhw + SETBACK
    # Market Street's walk widens a little north of Randolph on the plan; the front is set 0.5 m further
    # west so it stands on the building line there too (tools/seat_1871_structures_off_streets.py).
    corner_e -= 0.5
    corner_n += 0.1
    e0, n0 = origin_for(corner_e, corner_n, W, 0.0, rot)
    src = [LIND_PLATE]
    storeys = [4.6, 3.9, 3.7, 3.6, 3.0]
    pairs = [win("store", 2.6, 3.7, 0.25),
             win("pair_round", 1.9, 2.6, 0.8, "arch"), win("pair_round", 1.9, 2.5, 0.8, "arch"),
             win("pair_round", 1.9, 2.4, 0.75, "arch"),
             win("round", 0.42, 1.5, 0.7, "none")]
    def attic(centres):
        """The top storey's small round-headed lights, three over each pair below, as the engraving draws them."""
        return [round(c + d, 2) for c in centres for d in (-0.6, 0.0, 0.6)]
    s_left, s_right = [2.3, 5.3], [15.3, 18.3]
    e_bays = even(13, D, 1.9)
    cornice = {"kind": "bracketed", "proj": 0.75, "brackets": 0.6}
    roof = {"kind": "flat", "covering": "tin"}
    blocks = [
        part("attested", src,
             "Five storeys of brick with pale stone strips at the corners and between the sections, shop fronts in "
             "the ground storey, three storeys of paired round-headed windows under moulded arches and a top storey of "
             "small arched lights in threes, under a bracketed cornice, as Andreas's engraving 'LIND BLOCK, CORNER "
             "RANDOLPH AND MARKET STREETS' draws it (vol. 2, p. 753). Its two fronts' lengths are read from their "
             "bays (five on Randolph Street with the middle pavilion, thirteen pairs on Market Street) against the "
             "storeys' height; the depth and colours are reconstructed.",
             name="the block", box=[0.0, 0.0, W, D], storeys=storeys, wall="brick_red", belts=[1, 4],
             water_table=0.3, cornice=cornice, roof=roof,
             faces={
                 "S": face({"at": s_left + s_right}, pairs[:4] + [dict(pairs[4], bays={"at": attic(s_left + s_right)})],
                           pilasters=strips(0.35, W - 0.35, w=0.7), awnings=[0, 3]),
                 "E": face({"at": e_bays}, pairs[:4] + [dict(pairs[4], bays={"at": attic(e_bays)})],
                           pilasters=strips(0.35, 14.2, 28.4, D - 0.35, w=0.8),
                           override=[{"bays": [6], "storeys": [0], "kind": "door_flat", "w": 1.6, "h": 3.2, "sill": 0.0}],
                           awnings=[0, 1, 2, 4, 5, 8, 9]),
                 "N": "blank", "W": "blank"}),
        part("attested", src,
             "The narrow pavilion in the middle of the Randolph Street front, in pale stone, standing a little forward "
             "and rising above the cornice to a parapet cut in battlements, its door in the ground storey and one pair "
             "of arched windows over another to the top, a single tall arched light under the parapet, as the "
             "engraving draws it; its stone and height are read from the engraving's light tone and drawing.",
             name="the Randolph Street pavilion", box=[7.75, -0.45, 12.85, 1.0], storeys=storeys[:4] + [4.4],
             wall="limestone_pale", water_table=0.3, quoins=True,
             cornice={"kind": "light", "proj": 0.35, "material": "stone_trim"}, roof={"kind": "flat", "covering": "stone_trim"},
             faces={"S": face({"at": [2.55]}, [win("door_round", 1.8, 3.6, 0.0, "arch")] + pairs[1:4] + [win("round", 1.1, 2.9, 0.6, "arch")]),
                    "E": "blank", "W": "blank", "N": "none"}),
    ]
    comp = {
        "confidence": "inferred",
        "fire": {"fate": "survived", "left": "whole", "sources": [ANDREAS, LIND_PLATE],
                 "note": "'The fire was burning along Market Street, and many were the conjectures whether Lind's Block, on "
                         "the fractional block between Lake, Randolph, Market and the river, would go. The buildings "
                         "opposite burned with a furnace heat, but Lind's Block remained, a monument to its own isolation' "
                         "(Andreas vol. 2, p. 754, quoting an eyewitness); the Corn Exchange National Bank had 'office No. 1, "
                         "Lind's Block' by 12 December 1871 (Andreas vol. 2)."},
        "blocks": blocks,
        "sheet": "lind_block_1871",
        "lettered": [
            part("attested", src, "'Z. M. HALL' on the pavilion's parapet, as the engraving letters it on a board standing "
                 f"there; painted here on the pavilion's top storey under its cornice, face and colours reconstructed ({LIBERTY}).",
                 board="hall_pavilion", block=1, face="S", s0=0.35, s1=4.75, z=[17.6, 18.35], d=0.05),
            part("attested", src, "'WHOLESALE' over the west section of the Randolph Street front, as the engraving letters "
                 f"it on the roof's edge; painted under the cornice, face and colours reconstructed ({LIBERTY}).",
                 board="wholesale_s", block=0, face="S", s0=0.9, s1=6.9, z=[17.85, 18.55], d=0.04),
            part("attested", src, "'GROCERY.' over the corner section of the Randolph Street front, as the engraving "
                 f"letters it; face and colours reconstructed ({LIBERTY}).",
                 board="grocery_s", block=0, face="S", s0=13.7, s1=19.7, z=[17.85, 18.55], d=0.04),
            part("attested", src, "'WHOLESALE GROCERY' along the Market Street front from the corner, as the engraving "
                 f"letters it on the roof's edge; painted under the cornice, face and colours reconstructed ({LIBERTY}).",
                 board="wholesale_grocery_e", block=0, face="E", s0=0.8, s1=14.0, z=[17.85, 18.55], d=0.04),
            part("attested", src, "'Z. M. HALL. 259' and 'COFFEES, TEAS & GROCERIES' over the corner shop, as the engraving "
                 f"letters its sign boards; face and colours reconstructed ({LIBERTY}).",
                 board="coffees_e", block=0, face="E", s0=0.6, s1=13.6, z=[4.0, 4.55], d=0.06),
            part("attested", src, "'PIANO FORTE MANUFACTORY' across the Market Street front between the second and third "
                 f"storeys, as the engraving letters it; face and colours reconstructed ({LIBERTY}).",
                 board="pianos_e", block=0, face="E", s0=0.8, s1=12.0, z=[11.55, 12.1], d=0.04),
        ],
        "note": "Built to Andreas's engraving of the Lind Block (vol. 2, p. 753), the five-storey brick block Sylvester Lind "
                "built on his old lumber yard at the corner of Randolph and Market Streets (Andreas vol. 1; vol. 2), "
                "which the fire passed by. The engraving letters a wholesale grocer's (Z. M. Hall, 259 and 261 "
                "Randolph; Edwards 1871 lists Z. M. Hall at 261 Randolph) and a piano factory.",
        "sources": [LIND_PLATE, ANDREAS, EDWARDS],
    }
    pos = position(e0, n0, rot, "North-west corner of Randolph and Market Streets, on the fractional block between Lake, "
                   "Randolph, Market and the South Branch.", "attested", [EDWARDS, ANDREAS, MITCHELL],
                   "'LIND'S BLOCK— Randolph, nw. cor. Market' (Edwards 1871, City and County Record, public halls, blocks "
                   "and buildings); 'the Lind Block, on the corner of Randolph and Market streets' (Andreas). Set on the "
                   "corner's building lines: its long front on Market Street's west line, its short front on Randolph's north line.")
    phase = {
        "id": "block_by_1871",
        "documented_range": {"from": "1860-01-01", "to": "1871-12-31", "confidence": "inferred", "sources": [ANDREAS, EDWARDS],
                             "note": "Standing in Edwards' 1871 directory; the Highland Guards drilled in their armory in Lind's "
                                     "Block in 1861 (Andreas vol. 2), so it was built by then (the year it went up is not read). "
                                     "It came through the fire and stood after it; the range ends with the year the 1871 scene covers."},
        "build_note": "Built T-4192 (2026-12-18) on the landmark_1871 archetype from Andreas's engraving.",
        "history": "Sylvester Lind built this block on the ground of his old lumber yard, by the Randolph Street bridge. "
                   "Wholesale grocers, a piano factory and a job printer kept its floors. On the night of the fire the "
                   "buildings round it burned, but the Lind Block, alone on its strip by the river, came through.",
        "position": pos,
        "footprint": {"polygon": [[0, -0.45], [W, -0.45], [W, D], [0, D]], "confidence": "reconstructed", "sources": [LIND_PLATE],
                      "note": f"{W} m on Randolph Street by {D} m on Market Street, read from the engraving's bays against its "
                              f"storeys' height; no text read gives the lot ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "lind_block_1871", "The Lind Block, Randolph and Market Streets",
        {"value": "store", "confidence": "attested", "sources": [LIND_PLATE, EDWARDS],
         "note": "A business block: the engraving letters a wholesale grocery, a piano factory and a job printing office in it."},
        {"value": 1860, "confidence": "inferred", "sources": [ANDREAS],
         "note": "Standing by 1861, when the Highland Guards had their armory in it (Andreas vol. 2); the year it was built is not read."},
        "THE LIND BLOCK, built by T-4192 for the 1871 scene: the business block at the north-west corner of Randolph and "
        "Market Streets (Edwards 1871), which Sylvester Lind built on the ground of his old lumber yard (Andreas). An "
        "eyewitness Andreas quotes watched the fire burn along Market Street: 'The buildings opposite burned with a furnace "
        "heat, but Lind's Block remained, a monument to its own isolation' (vol. 2, p. 754). Andreas engraves it standing "
        "(p. 753): five storeys of brick, a stone pavilion in the middle of its Randolph Street front, Z. M. Hall's "
        "wholesale grocery at the corner and a piano factory upstairs. It is one of the few buildings inside the burnt "
        "district the fire passed by, and the scene keeps it standing after the fire.",
        phase)


# --------------------------------------------------------------------------- the Exchange Bank Building

def exchange_bank():
    ce, chw, _ = place.ns_info(577.9, -140.0)
    ln, lhw = place.ew_info(560.0, -113.0)
    rot = place.tilt_ns(577.9, -140.0)
    W, D = 17.5, 30.0          # Lake Street front (5 bays) by Clark Street front (9 bays)
    corner_e, corner_n = ce - chw - SETBACK, ln - lhw - SETBACK
    e0, n0 = origin_for(corner_e, corner_n, W, D, rot)
    src = [EXCHANGE_PLATE]
    storeys = [1.5, 4.3, 3.9, 3.6, 3.5, 3.4]
    rows = [win("flat", 1.3, 0.9, 0.35), win("flat", 1.35, 2.9, 0.4, "cornice"), win("segment", 1.2, 2.6, 0.7, "segment"),
            win("flat", 1.2, 2.4, 0.7, "cornice"), win("flat", 1.15, 2.3, 0.7, "cornice"), win("flat", 1.1, 2.1, 0.65, "cornice")]
    comp = {
        "confidence": "inferred",
        "fire": burned("In the burnt district at Lake and Clark Streets; that its stone walls stood is reconstructed."),
        "blocks": [part("attested", src,
                        "Six storeys of coursed stone, a half-sunk basement of shops under a raised ground storey, "
                        "flat-headed windows under cornice hoods and arched ones on the first upper storey, a deep "
                        "bracketed cornice with a panelled frieze, nine bays on the long front and five on the short, the "
                        "arched entrance up steps in the middle of the long front, as Andreas's engraving 'EXCHANGE BANK "
                        "BUILDING' draws it (vol. 2, p. 619). Sizes read from the bays; the stone's colour reconstructed.",
                        name="the bank building", box=[0.0, 0.0, W, D], storeys=storeys, wall="limestone_pale", belts=[1, 2],
                        water_table=0.4, quoins=True, cornice={"kind": "bracketed", "proj": 1.0, "brackets": 0.6},
                        roof={"kind": "flat", "covering": "tin"},
                        faces={"E": face({"n": 9, "margin": 1.8}, rows,
                                         override=[{"bays": [4], "storeys": [1], "kind": "door_round", "w": 2.4, "h": 3.9, "sill": 0.0},
                                                   {"bays": [4], "storeys": [0], "kind": "blank"}]),
                               "N": face({"n": 5, "margin": 1.7}, rows),
                               "S": "blank", "W": "blank"})],
        "steps": [part("inferred", src, "The steps up to the raised entrance (their rise reconstructed).",
                       block=0, face="E", s0=13.6, s1=16.4, n=5)],
        "sheet": "exchange_bank_building_1871",
        "lettered": [
            part("attested", src, "'EXCHANGE BANK' over the ground storey south of the entrance, as the engraving letters it; "
                 f"face and colours reconstructed ({LIBERTY}).",
                 board="exchange_bank", block=0, face="E", s0=17.4, s1=27.4, z=[5.25, 5.75], d=0.05),
            part("attested", src, "'E. I. TINKHAM & CO.' over the ground storey north of the entrance, as the engraving "
                 f"letters it; face and colours reconstructed ({LIBERTY}).",
                 board="tinkham", block=0, face="E", s0=2.4, s1=12.4, z=[5.25, 5.75], d=0.05),
        ],
        "note": "Built to Andreas's engraving of the Exchange Bank Building (vol. 2, p. 619). Which front is which is read "
                "from the view: the corner nearest the eye taken as Lake and Clark, the long front with the bank's "
                "entrance on Clark Street (inferred).",
        "sources": [EXCHANGE_PLATE, ANDREAS, EDWARDS],
    }
    pos = position(e0, n0, rot, "South-west corner of Lake and Clark Streets.", "attested", [EDWARDS, MITCHELL],
                   "'EXCHANGE BANK BUILDING— Lake, sw. cor. Clark' (Edwards 1871, public halls, blocks and buildings). Set "
                   "on the corner's building lines." + plat_refusal("Clark", 3.6, "west", "take it off the corner and leave it standing back from the walk its Lake Street neighbours front"))
    phase = {
        "id": "bank_building_by_1871",
        "documented_range": {"from": "1862-01-01", "to": "1871-10-09", "confidence": "inferred", "sources": [ANDREAS, EDWARDS],
                             "note": "Bankers had offices in the Exchange Bank Building in 1862-63 (Andreas vol. 2's list of "
                                     "private bankers); standing in Edwards' 1871 directory; burned in the fire."},
        "build_note": "Built T-4192 (2026-12-18) on the landmark_1871 archetype from Andreas's engraving.",
        "history": "The Exchange Bank Building stood at the corner of Lake and Clark, among the banks and wholesale houses "
                   "of the old business street. Bankers and brokers kept its offices. It burned in the Great Fire.",
        "position": pos,
        "footprint": {"polygon": [[0, 0], [W, 0], [W, D], [0, D]], "confidence": "reconstructed", "sources": [EXCHANGE_PLATE],
                      "note": f"{W} m on Lake Street by {D} m on Clark Street, read from the engraving's five and nine bays ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "exchange_bank_building_1871", "The Exchange Bank Building, Lake and Clark Streets",
        {"value": "bank", "confidence": "attested", "sources": [EDWARDS, EXCHANGE_PLATE],
         "note": "'Exchange Bank Building' (Edwards 1871); the engraving letters 'EXCHANGE BANK' and the bankers E. I. Tinkham & Co."},
        {"value": 1861, "confidence": "inferred", "sources": [ANDREAS],
         "note": "Bankers' offices are listed in it in 1862-63 (Andreas vol. 2); the year it was built is not read."},
        "THE EXCHANGE BANK BUILDING, built by T-4192 for the 1871 scene: 'Lake, sw. cor. Clark' (Edwards 1871). Andreas "
        "engraves it (vol. 2, p. 619): six storeys of coursed stone over a basement of shops, nine bays on its long front "
        "and five on its short, a deep bracketed cornice, the bank's arched entrance up steps, 'EXCHANGE BANK' and the "
        "bankers 'E. I. TINKHAM & CO.' lettered over the ground storey. It burned in the fire.",
        phase)


# --------------------------------------------------------------------------- the Union National Bank Building

def union_national():
    le, lhw, _ = place.ns_info(457.0, -420.0)
    wn, whw = place.ew_info(430.0, -393.3)
    rot = place.tilt_ns(457.0, -420.0)
    W, D = 42.0, 21.0          # Washington Street front (14 bays) by LaSalle Street front
    corner_e, corner_n = le - lhw - SETBACK, wn - whw - SETBACK
    e0, n0 = origin_for(corner_e, corner_n, W, D, rot)
    src = [UNION_PLATE]
    storeys = [5.0, 4.1, 3.9, 3.7, 3.5]
    rows = [win("round", 1.4, 3.6, 0.5, "arch"), win("round", 1.15, 2.8, 0.8, "arch"), win("round", 1.15, 2.7, 0.8, "arch"),
            win("round", 1.1, 2.6, 0.8, "arch"), win("round", 1.05, 2.3, 0.75, "arch")]
    cornice = {"kind": "bracketed", "proj": 0.9, "brackets": 0.5}
    comp = {
        "confidence": "inferred",
        "fire": burned("In the burnt district at LaSalle and Washington Streets; that its walls stood is reconstructed."),
        "blocks": [
            part("attested", src,
                 "Five storeys of brick with stone trim, round-headed windows in moulded arches on every storey, a belt "
                 "at each floor and a bracketed cornice with a panelled parapet, fourteen bays along the long front, "
                 "as Andreas's engraving 'UNION NATIONAL BANK BUILDING, CORNER OF LA SALLE AND WASHINGTON STREETS' draws "
                 "it (vol. 2, p. 620). Sizes read from the bays; the brick's colour reconstructed.",
                 name="the bank building", box=[0.0, 0.0, W - 5.0, D], storeys=storeys, wall="brick_red", belts=[1, 2, 3, 4],
                 water_table=0.3, cornice=cornice, roof={"kind": "flat", "covering": "tin"},
                 faces={"N": face({"n": 12, "margin": 1.7}, rows,
                                  override=[{"bays": [5], "storeys": [0], "kind": "door_round", "w": 1.8, "h": 3.8, "sill": 0.0}]),
                        "E": "none", "S": "blank", "W": "blank"}),
            part("attested", src,
                 "The corner pavilion, a little taller, its corner cut back and the bank's arched door in it up a flight "
                 "of steps, paired arched windows over it on each upper storey and a raised parapet over the cornice, as "
                 "the engraving draws it; the LaSalle Street front beyond it four bays long.",
                 name="the corner pavilion and LaSalle Street front", box=[W - 5.0, 0.0, W, D], storeys=storeys[:4] + [4.3],
                 wall="brick_red", belts=[1, 2, 3, 4], water_table=0.3, quoins=True, cornice=cornice,
                 roof={"kind": "flat", "covering": "tin"},
                 faces={"N": face({"at": [2.5]}, [win("door_round", 2.0, 4.2, 0.0, "arch")] + [win("pair_round", 1.9, 2.7, 0.8, "arch")] * 4),
                        "E": face({"n": 5, "margin": 2.2}, rows), "S": "blank", "W": "none"}),
        ],
        "steps": [part("attested", src, "The curved steps up to the corner door, as the engraving draws them (rise reconstructed).",
                       block=1, face="N", s0=1.2, s1=3.8, n=4)],
        "note": "Built to Andreas's engraving of the Union National Bank Building (vol. 2, p. 620). The engraving's corner "
                "is cut back to the door; here the door stands in the corner pavilion's Washington Street front "
                "(the archetype's blocks are square), a simplification recorded in the liberty.",
        "sources": [UNION_PLATE, ANDREAS, EDWARDS],
    }
    pos = position(e0, n0, rot, "South-west corner of LaSalle and Washington Streets.", "attested", [EDWARDS, UNION_PLATE, MITCHELL],
                   "'Union National Bank ... LaSalle, cor. Washington' (Edwards 1871, banks); 'UNION BUILDING— LaSalle, sw. "
                   "cor. Washington' (public halls, blocks and buildings); the engraving's caption names the corner. Set on "
                   "the corner's building lines, its long front on Washington Street." + plat_refusal("LaSalle", 10.2, "west", "take it off the corner and leave its Washington Street front ten metres short of the walk"))
    phase = {
        "id": "bank_building_by_1871",
        "documented_range": {"from": "1867-01-01", "to": "1871-10-09", "confidence": "inferred", "sources": [ANDREAS, EDWARDS],
                             "note": "The bank was at Lake and LaSalle in 1865-66 (Andreas vol. 2, p. 630) and at LaSalle and "
                                     "Washington in Edwards' 1871 directory; when it moved is not read. Burned in the fire."},
        "build_note": "Built T-4192 (2026-12-18) on the landmark_1871 archetype from Andreas's engraving.",
        "history": "The Union National Bank, W. F. Coolbaugh's bank, kept the corner across LaSalle Street from the Court "
                   "House square, with printers and insurance offices on the floors above. It burned in the Great Fire.",
        "position": pos,
        "footprint": {"polygon": [[0, 0], [W, 0], [W, D], [0, D]], "confidence": "reconstructed", "sources": [UNION_PLATE],
                      "note": f"{W} m on Washington Street by {D} m on LaSalle Street, read from the engraving's bays ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "union_national_bank_building_1871", "The Union National Bank Building, LaSalle and Washington Streets",
        {"value": "bank", "confidence": "attested", "sources": [EDWARDS, UNION_PLATE],
         "note": "'Union National Bank, W. F. Coolbaugh, pres. ... LaSalle, cor. Washington' (Edwards 1871)."},
        {"value": 1867, "confidence": "reconstructed", "sources": [ANDREAS],
         "note": "After 1866, when the bank was still at Lake and LaSalle (Andreas vol. 2, p. 630); the year is not read."},
        "THE UNION NATIONAL BANK BUILDING, built by T-4192 for the 1871 scene: the Union National Bank at 'LaSalle, cor. "
        "Washington' and the Union Building at 'LaSalle, sw. cor. Washington' (Edwards 1871). Andreas engraves it (vol. 2, "
        "p. 620): five storeys of brick, round-arched windows on every floor, a corner pavilion with the bank's door up a "
        "flight of steps, a long front of fourteen bays. It burned in the fire.",
        phase)


# --------------------------------------------------------------------------- the "Bee Hive" bank

def bee_hive():
    fe, fn = at_number("lasalle_w_randolph_washington", 81)
    le, lhw, _ = place.ns_info(fe, fn)
    rot = place.tilt_ns(fe, fn)
    W, D = 12.4, 24.0          # LaSalle Street front by depth
    front_e = le - lhw - SETBACK
    # the frame's east side (u = W) is the front; its middle at the number's place
    e0, n0 = origin_for(front_e, fn, W, D / 2, rot)
    src = [BEEHIVE_PLATE]
    comp = {
        "confidence": "inferred",
        "fire": burned("On LaSalle Street in the burnt district; that its stone front stood is reconstructed."),
        "blocks": [part("attested", src,
                        "A two-storey stone front of three bays between pilasters: an arched door up steps at each end of "
                        "the ground storey and three arched windows between them under a lettered band, one arched window "
                        "over each door and a pair over the middle above, a cornice and a panelled parapet with chimneys "
                        "behind, the side walls of brick, as Andreas's engraving '\"BEE HIVE\" BANK' draws it (vol. 2, p. 628). "
                        "Sizes read from the doors' height; the stone's colour reconstructed.",
                        name="the bank", box=[0.0, 0.0, W, D], storeys=[5.6, 5.0], wall="limestone_pale", water_table=0.5,
                        cornice={"kind": "bracketed", "proj": 0.6, "brackets": 0.45}, roof={"kind": "flat", "covering": "tin"},
                        faces={"E": face({"at": [2.0, 4.9, 6.2, 7.5, 10.4]},
                                         [win("round", 0.9, 3.2, 1.2, "arch"), win("round", 0.95, 2.9, 1.0, "arch")],
                                         override=[{"bays": [0, 4], "storeys": [0], "kind": "door_round", "w": 1.7, "h": 4.1, "sill": 0.0},
                                                   {"bays": [0, 4], "storeys": [1], "kind": "round", "w": 1.1, "h": 3.0, "sill": 1.0},
                                                   {"bays": [2], "storeys": [1], "kind": "blank"},
                                                   {"bays": [1, 3], "storeys": [1], "kind": "round", "w": 0.95, "h": 3.0, "sill": 1.0}],
                                         pilasters=strips(0.3, 3.4, 9.0, W - 0.3, w=0.6, proj=0.2)),
                               "N": face({"n": 6, "margin": 3.0}, [win("flat", 1.0, 2.6, 1.0, "cornice"), win("flat", 1.0, 2.4, 1.0, "cornice")]),
                               "S": "blank", "W": "blank"})],
        "chimneys": [part("attested", src, "The chimneys over the front and side walls the engraving draws.", at=[W - 1.2, 2.0], w=0.8, d=0.9, z0=10.6, h=2.0),
                     part("attested", src, "As above.", at=[W - 1.2, D - 2.0], w=0.8, d=0.9, z0=10.6, h=2.0),
                     part("attested", src, "As above.", at=[2.0, 1.0], w=0.8, d=0.9, z0=10.6, h=2.2)],
        "steps": [part("attested", src, "Steps up to each door, as the engraving draws them (rise reconstructed).",
                       block=0, face="E", s0=1.1, s1=2.9, n=4),
                  part("attested", src, "As above.", block=0, face="E", s0=9.5, s1=11.3, n=4)],
        "sheet": "bee_hive_bank_1871",
        "lettered": [part("attested", src, "'SAVINGS INSTITUTION' on the band over the middle windows, as the engraving letters "
                          f"it there; face and colours reconstructed ({LIBERTY}).",
                          board="savings_institution", block=0, face="E", s0=3.9, s1=8.5, z=[4.85, 5.35], d=0.05)],
        "note": "Built to Andreas's engraving of the State Savings Institution's banking house, the \"Bee Hive\" (vol. 2, p. 628), "
                "at 80 and 82 LaSalle Street, its address from 1868 (Andreas) and in Edwards' 1871 directory.",
        "sources": [BEEHIVE_PLATE, ANDREAS, EDWARDS],
    }
    pos = position(e0, n0, rot, "80 and 82 LaSalle Street, its west side between Randolph and Washington, facing the Court "
                   "House square.", "inferred", [EDWARDS, ANDREAS, MITCHELL],
                   "'THE STATE SAVINGS INSTITUTION, John C. Haines, pres. N. B. Kidder, cash. 80 and 82 LaSalle' (Edwards "
                   "1871, banks for savings); '1868-69: No. 80-82 LaSalle Street' (Andreas vol. 2, p. 628). Set at the "
                   "numbers' share of the block face (the directory signs' numbering, data/context/1871/directory_fronts.json), "
                   "its front on LaSalle Street's west line; the place along the face is inferred." + plat_refusal("LaSalle", 7.9, "west", "leave it standing back from the walk its neighbours on the Court House face front"))
    phase = {
        "id": "bank_1868_1871",
        "documented_range": {"from": "1868-01-01", "to": "1871-10-09", "confidence": "attested", "sources": [ANDREAS, EDWARDS],
                             "note": "At 80-82 LaSalle from 1868 (Andreas vol. 2, p. 628) to the fire; after it the bank opened "
                                     "on Madison Street near Market (Special Directory of 12 December 1871, in Andreas)."},
        "build_note": "Built T-4192 (2026-12-18) on the landmark_1871 archetype from Andreas's engraving.",
        "history": "The State Savings Institution took deposits from working people, and the town called its busy banking "
                   "house on LaSalle Street the Bee Hive. It burned in the Great Fire.",
        "position": pos,
        "footprint": {"polygon": [[0, 0], [W, 0], [W, D], [0, D]], "confidence": "reconstructed", "sources": [BEEHIVE_PLATE],
                      "note": f"{W} m on LaSalle Street (two of the directory's numbers) by {D} m deep, reconstructed ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "bee_hive_bank_1871", "The State Savings Institution (the \"Bee Hive\"), 80-82 LaSalle Street",
        {"value": "bank", "confidence": "attested", "sources": [EDWARDS, ANDREAS],
         "note": "The State Savings Institution (Edwards 1871), engraved by Andreas as the '\"Bee Hive\" Bank'."},
        {"value": 1868, "confidence": "inferred", "sources": [ANDREAS],
         "note": "The bank moved to 80-82 LaSalle in 1868 (Andreas vol. 2, p. 628); whether it built the house then is not read."},
        "THE STATE SAVINGS INSTITUTION, the \"BEE HIVE\", built by T-4192 for the 1871 scene: the savings bank at 80 and 82 "
        "LaSalle Street (Edwards 1871; Andreas vol. 2, p. 628, from 1868), across LaSalle from the Court House square. "
        "Andreas engraves its banking house (p. 628): a two-storey stone front of three bays, a door up steps at each end, "
        "'SAVINGS INSTITUTION' lettered over the middle windows. It burned in the fire.",
        phase)


# --------------------------------------------------------------------------- the Republic Life Building

def republic_life():
    fe, fn = at_number("lasalle_e_madison_monroe", 161)
    le, lhw, _ = place.ns_info(fe, fn)
    rot = place.tilt_ns(fe, fn)
    W, D = 28.0, 30.0          # LaSalle Street front (ten bays and the middle pavilion) by depth
    front_e = le + lhw + SETBACK
    e0, n0 = origin_for(front_e, fn, 0.0, W / 2, rot)
    src = [REPUBLIC_PLATE]
    storeys = [5.2, 4.2, 4.0, 3.8]
    rows = [win("round", 1.4, 3.6, 0.6, "arch"), win("flat", 1.15, 2.7, 0.8, "cornice"), win("round", 1.1, 2.6, 0.8, "arch"),
            win("flat", 1.05, 2.5, 0.8, "pediment")]
    mansard = {"kind": "mansard", "h": 4.6, "inset": 0.3, "run": 1.3, "curve": 0.15, "covering": "slate", "cresting": True,
               "dormers": {"W": {"kind": "arched", "w": 1.4, "h": 2.4}}}
    comp = {
        "confidence": "inferred",
        "fire": burned("Andreas engraves its ruins twice (vol. 2, pp. 638 and 642): the front's walls and the entrance stood.",
                       sources=(ANDREAS,)),
        "blocks": [
            part("attested", src,
                 "The front's two wings, four storeys of pale stone between pilasters under a deep bracketed cornice and a "
                 "slated mansard with arched dormers and iron cresting, round-arched windows on the ground and second upper "
                 "storeys and flat-headed ones with hoods and pediments between, the insurance companies' names on bands "
                 "over the ground storey, as Andreas's engraving 'REPUBLIC LIFE INSURANCE BUILDING' draws it (vol. 2, p. 637). "
                 "Sizes read from the bays; the stone's colour reconstructed.",
                 name="the front", box=[0.0, 0.0, D, W], storeys=storeys, wall="limestone_pale", belts=[1, 2, 3],
                 water_table=0.4, cornice={"kind": "bracketed", "proj": 1.0, "brackets": 0.6}, roof=mansard,
                 faces={"W": face({"at": [2.0, 4.8, 7.6, 10.4, 17.4, 19.9, 22.4, 24.9, 27.0]}, rows,
                                  pilasters=strips(0.4, 12.1, 15.9, W - 0.4, w=0.8, proj=0.2)),
                        "N": "blank", "S": "blank", "E": "blank"}),
            part("attested", src,
                 "The middle pavilion, standing forward, its arched entrance in the ground storey (the entrance Andreas "
                 "engraves again in ruins, p. 638), a pair of arched windows over it on each floor and a tall pavilion "
                 "roof over the cornice with a round-headed dormer and finial, as the engraving draws it.",
                 name="the middle pavilion", box=[-0.5, 12.1, 1.0, 15.9], storeys=storeys, wall="limestone_pale",
                 belts=[1, 2, 3], water_table=0.4, quoins=True, cornice={"kind": "bracketed", "proj": 1.0, "brackets": 0.6},
                 roof={"kind": "mansard", "h": 6.2, "inset": 0.3, "run": 1.0, "curve": 0.2, "covering": "slate", "cresting": True,
                       "dormers": {"W": {"kind": "arched", "w": 1.6, "h": 2.8}}},
                 faces={"W": face({"at": [1.9]}, [win("door_round", 2.2, 4.4, 0.0, "arch")] + [win("pair_round", 2.0, 2.7, 0.8, "arch")] * 3),
                        "N": "blank", "S": "blank", "E": "none"}),
        ],
        "sheet": "republic_life_building_1871",
        "lettered": [
            part("attested", src, "'REPUBLIC INSURANCE CO.' on the band over the ground storey of the north wing, as the "
                 f"engraving letters it; face and colours reconstructed ({LIBERTY}).",
                 board="republic_insurance", block=0, face="W", s0=1.0, s1=11.4, z=[5.35, 5.95], d=0.05),
            part("attested", src, "'REPUBLIC LIFE INS. CO.' on the band over the ground storey of the south wing, as the "
                 f"engraving letters it; face and colours reconstructed ({LIBERTY}).",
                 board="republic_life", block=0, face="W", s0=16.6, s1=27.2, z=[5.35, 5.95], d=0.05),
        ],
        "note": "Built to Andreas's engraving of the Republic Life Insurance Building (vol. 2, p. 637) at 159-163 LaSalle "
                "Street, where Edwards' 1871 directory lists the Republic Insurance Co. (159 and 161), the Republic Life "
                "(161 and 163) and the Security Insurance Co.'s western branch (163), the companies the engraving letters.",
        "sources": [REPUBLIC_PLATE, ANDREAS, EDWARDS],
    }
    pos = position(e0, n0, rot, "159-163 LaSalle Street, its east side between Madison and Monroe.", "inferred",
                   [EDWARDS, MITCHELL],
                   "'REPUBLIC LIFE INS. CO. of Chicago, J. V. Farwell, pres. ... 161 and 163 LaSalle'; 'REPUBLIC INSURANCE "
                   "CO. ... 159 and 161 LaSalle' (Edwards 1871, classified). Set at the numbers' share of the block face "
                   "(directory_fronts.json), its front on LaSalle Street's east line; the place along the face is inferred.")
    phase = {
        "id": "office_building_1871",
        "documented_range": {"from": "1871-01-01", "to": "1871-10-09", "confidence": "inferred", "sources": [EDWARDS, ANDREAS],
                             "note": "The Republic Life was organized in 1870 (Andreas vol. 2, p. 638) and its companies are at "
                                     "these numbers in Edwards' 1871 directory; the building burned in the fire."},
        "build_note": "Built T-4192 (2026-12-18) on the landmark_1871 archetype from Andreas's engraving.",
        "history": "The Republic Life Insurance Company, organized in 1870 with John V. Farwell as its president, built this "
                   "stone front on LaSalle Street, where the insurance companies gathered. The fire left its walls and "
                   "entrance standing, and it was rebuilt.",
        "position": pos,
        "footprint": {"polygon": [[-0.5, 0], [D, 0], [D, W], [-0.5, W]], "confidence": "reconstructed", "sources": [REPUBLIC_PLATE],
                      "note": f"{W} m on LaSalle Street, read from the engraving's bays, by {D} m deep, reconstructed ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "republic_life_building_1871", "The Republic Life Building, 159-163 LaSalle Street",
        {"value": "office_building", "confidence": "attested", "sources": [EDWARDS, REPUBLIC_PLATE],
         "note": "The insurance companies' offices (Edwards 1871; the engraving letters four companies)."},
        {"value": 1871, "confidence": "inferred", "sources": [ANDREAS],
         "note": "The company was organized in 1870 (Andreas vol. 2); the building's year is not read."},
        "THE REPUBLIC LIFE BUILDING, built by T-4192 for the 1871 scene: the insurance building at 159-163 LaSalle Street "
        "(Edwards 1871). Andreas engraves it whole (vol. 2, p. 637): four storeys of stone between pilasters, a middle "
        "pavilion with its arched entrance, a slated mansard with dormers, the Republic Insurance Co., the Republic Life, "
        "the Security and the Lamar lettered over the ground storey; and twice in ruins (pp. 638 and 642). It burned in "
        "the fire and was rebuilt within its walls.",
        phase)


# --------------------------------------------------------------------------- Culver, Page, Hoyne & Co.

def culver_page_hoyne():
    # 118 and 120 Monroe: Monroe's numbers are not anchored in the directory signs' numbering (its faces are
    # off the jaunt stops), so the place is spaced as Madison's are, Dearborn at 90 and Clark at 125; even
    # numbers on the south side as on Randolph, Washington and Madison.
    de, dn = place.corner("Dearborn", "Monroe", "s")
    ke, kn = place.corner("Clark", "Monroe", "s")
    t = (119 - 90) / (125 - 90)
    fe, fn = de + (ke - de) * t, dn + (kn - dn) * t
    # The spacing puts 118-120 within 26 m of Clark, where the town's Clark Street corner lots run
    # back ~34 m along Monroe; the building stands just east of their rear lines instead, so no corner
    # row is cut through (tools/check_1871_filler_overlaps.py). Its number on the street stays as read.
    fe += 31.0
    mn, mhw = place.ew_info(fe, fn)
    rot = 0.0
    W, D = 10.0, 26.0
    front_n = mn - mhw - SETBACK
    e0, n0 = origin_for(fe, front_n, W / 2, D, rot)
    src = [CULVER_PLATE]
    pair = win("pair_round", 1.8, 2.5, 0.8, "arch")
    comp = {
        "confidence": "inferred",
        "fire": burned("Monroe Street between Dearborn and Clark burned; that its walls stood is reconstructed."),
        "blocks": [part("attested", src,
                        "A narrow front of five storeys in pale stone, three bays of paired round-arched windows between "
                        "pilasters over a shop storey of iron columns, a bracketed cornice and a cresting with a carved "
                        "crown over the middle, as Andreas's engraving 'CULVER, PAGE AND HOYNE'S BUILDING, from a "
                        "lithograph' draws it (vol. 2, p. 487). Sizes read from the bays; the stone's colour reconstructed.",
                        name="the building", box=[0.0, 0.0, W, D], storeys=[4.6, 3.8, 3.6, 3.5, 3.3], wall="limestone_pale",
                        belts=[1, 2, 3, 4], water_table=0.3, cornice={"kind": "bracketed", "proj": 0.8, "brackets": 0.5},
                        roof={"kind": "flat", "covering": "tin"},
                        faces={"N": face({"at": [1.75, 5.0, 8.25]}, [win("store", 2.6, 3.6, 0.3)] + [pair] * 4,
                                         pilasters=strips(0.3, 3.4, 6.6, W - 0.3, w=0.55, proj=0.15)),
                               "E": "blank", "W": "blank", "S": "blank"})],
        "sheet": "culver_page_hoyne_building_1871",
        "lettered": [
            part("attested", src, "'CULVER, PAGE, HOYNE & CO.' over the shop storey, as the engraving letters it; face "
                 f"and colours reconstructed ({LIBERTY}).",
                 board="culver", block=0, face="N", s0=0.4, s1=9.6, z=[4.1, 4.55], d=0.05),
            part("attested", src, "'AMERICAN INSURANCE COMPANY' across the front between the first and second upper "
                 f"storeys, as the engraving letters it; face and colours reconstructed ({LIBERTY}).",
                 board="american", block=0, face="N", s0=0.4, s1=9.6, z=[8.05, 8.45], d=0.05),
        ],
        "note": "Built to Andreas's engraving of Culver, Page, Hoyne & Co.'s building (vol. 2, p. 487), the stationers, "
                "printers and blank-book makers at 118 and 120 Monroe Street (Edwards 1871).",
        "sources": [CULVER_PLATE, ANDREAS, EDWARDS],
    }
    pos = position(e0, n0, rot, "118 and 120 Monroe Street, between Dearborn and Clark.", "inferred", [EDWARDS, MITCHELL],
                   "'CULVER, PAGE, HOYNE & CO. 118 and 120 Monroe' (Edwards 1871, classified). Monroe Street's old numbers "
                   "have no anchor in the directory signs' numbering; they are spaced as Madison Street's (Dearborn at 90, "
                   "Clark at 125), the even numbers on the south side as on Madison, Washington and Randolph, so the side "
                   "and the place along the face are inferred.")
    phase = {
        "id": "building_by_1871",
        "documented_range": {"from": "1868-01-01", "to": "1871-10-09", "confidence": "inferred", "sources": [EDWARDS, ANDREAS],
                             "note": "Standing in Edwards' 1871 directory; burned in the fire. When the firm moved in is not read."},
        "build_note": "Built T-4192 (2026-12-18) on the landmark_1871 archetype from Andreas's engraving.",
        "history": "Culver, Page, Hoyne & Co. were stationers, printers and blank-book makers, and the American Insurance "
                   "Company kept rooms upstairs. Their narrow stone front burned in the Great Fire.",
        "position": pos,
        "footprint": {"polygon": [[0, 0], [W, 0], [W, D], [0, D]], "confidence": "reconstructed", "sources": [CULVER_PLATE],
                      "note": f"{W} m on Monroe Street (two of the directory's numbers) by {D} m deep, reconstructed ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "culver_page_hoyne_building_1871", "Culver, Page, Hoyne & Co.'s building, 118-120 Monroe Street",
        {"value": "store", "confidence": "attested", "sources": [EDWARDS, CULVER_PLATE],
         "note": "Stationers, printers and blank-book makers (Edwards 1871, classified)."},
        {"value": 1868, "confidence": "reconstructed", "sources": [ANDREAS],
         "note": "Its year is not read; standing by 1871."},
        "CULVER, PAGE, HOYNE & CO.'S BUILDING, built by T-4192 for the 1871 scene: the stationers' and printers' house at 118 "
        "and 120 Monroe Street (Edwards 1871). Andreas engraves it 'from a lithograph' (vol. 2, p. 487): a narrow five-storey "
        "stone front of paired arched windows, the firm's name over the shop storey and the American Insurance Company's "
        "across the first upper floor. It burned in the fire.",
        phase)


# --------------------------------------------------------------------------- Hooley's Opera House

def hooleys():
    fe, fn = at_number("clark_e_randolph_washington", 88)
    ce, chw, _ = place.ns_info(fe, fn)
    rot = place.tilt_ns(fe, fn)
    W, D = 20.0, 38.0          # Clark Street front (the hall's 65 ft) by depth
    front_e = ce + chw + SETBACK
    e0, n0 = origin_for(front_e, fn, 0.0, W / 2, rot)
    src = [ANDREAS, EDWARDS]
    comp = {
        "confidence": "reconstructed",
        "fire": burned("On Clark Street facing the Court House, in the burnt district; that its walls stood is reconstructed."),
        "blocks": [part("reconstructed", src,
                        "The old Bryan Hall of 1860: stores in the ground storey and the hall over them, its auditorium "
                        "sixty-five feet by eighty (Andreas vol. 2, p. 609), lit by tall round-headed windows across the "
                        "front, under a bracketed cornice. No picture of it was found in Andreas, the Library of Congress or "
                        "the stereographs of Clark Street read for the town, so its front is reconstructed in the brick and "
                        f"stone of the business blocks round the square ({LIBERTY}).",
                        name="the opera house", box=[0.0, 0.0, D, W], storeys=[5.0, 8.6, 3.6], wall="brick_cream",
                        belts=[1, 2], water_table=0.3, quoins=True, cornice={"kind": "bracketed", "proj": 0.9, "brackets": 0.6},
                        roof={"kind": "flat", "covering": "tin"},
                        faces={"W": face({"n": 6, "margin": 2.0},
                                         [win("store", 2.4, 3.7, 0.3), win("round", 1.5, 6.0, 1.4, "arch"), win("round", 1.1, 2.2, 0.7, "arch")],
                                         override=[{"bays": [2, 3], "storeys": [0], "kind": "door_round", "w": 2.2, "h": 3.9, "sill": 0.0}]),
                               "N": "blank", "S": "blank", "E": "blank"})],
        "sheet": "hooleys_opera_house_1871",
        "lettered": [part("attested", [ANDREAS, EDWARDS], "'HOOLEY'S OPERA HOUSE', the house's name from January 1871 "
                          "(Edwards 1871's theatres; the Tribune of 3 January 1871 in Andreas vol. 2, p. 609), lettered across "
                          f"the front over the doors; its place, face and colours are reconstructed ({LIBERTY}).",
                          board="hooleys", block=0, face="W", s0=2.5, s1=17.5, z=[13.75, 14.45], d=0.05)],
        "note": "Hooley's Opera House, R. M. Hooley's minstrel and stock theatre made out of the old Bryan Hall and opened on "
                "2 January 1871 (Andreas vol. 2, p. 609). Every part of its form is reconstructed.",
        "sources": [ANDREAS, EDWARDS],
    }
    pos = position(e0, n0, rot, "87 and 89 Clark Street, its east side between Randolph and Washington, facing the Court "
                   "House.", "inferred", [EDWARDS, ANDREAS, MITCHELL],
                   "'HOOLEY'S OPERA HOUSE— 89 S. Clark' (Edwards 1871, theatres); Bryan Hall 'on Clark Street, between "
                   "Washington and Randolph' (Andreas vol. 2, p. 609). Set at the number's share of the block face "
                   "(directory_fronts.json), its front on Clark Street's east line; the place along the face is inferred.")
    phase = {
        "id": "opera_house_1871",
        "documented_range": {"from": "1871-01-02", "to": "1871-10-09", "confidence": "attested", "sources": [ANDREAS],
                             "note": "'The house was opened January 2, 1871, by Hooley's Minstrels' (Andreas vol. 2, p. 609); it "
                                     "burned in the fire. Bryan Hall itself went up in the summer of 1860."},
        "build_note": "Built T-4192 (2026-12-18) on the landmark_1871 archetype; no picture found, form reconstructed.",
        "history": "Thomas Bryan's hall of 1860 heard the Philharmonic's first concert. After a spell as a carpet store, "
                   "R. M. Hooley made it a little opera house, 'a perfect bijou', and opened it with his minstrels in "
                   "January 1871; it burned that October.",
        "position": pos,
        "footprint": {"polygon": [[0, 0], [D, 0], [D, W], [0, W]], "confidence": "reconstructed", "sources": [ANDREAS],
                      "note": f"{W} m on Clark Street, the auditorium's 65 ft width (Andreas), by {D} m deep for the hall's 80 ft "
                              f"and its stage, reconstructed ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "hooleys_opera_house_1871", "Hooley's Opera House (the old Bryan Hall), Clark Street",
        {"value": "opera_house", "confidence": "attested", "sources": [EDWARDS, ANDREAS],
         "note": "'HOOLEY'S OPERA HOUSE' (Edwards 1871, theatres)."},
        {"value": 1860, "confidence": "attested", "sources": [ANDREAS],
         "note": "Bryan Hall, 'erected' by Thomas Barbour Bryan in the summer of 1860 (Andreas vol. 2, p. 609)."},
        "HOOLEY'S OPERA HOUSE, built by T-4192 for the 1871 scene: the old Bryan Hall on Clark Street facing the Court "
        "House (Andreas vol. 2, p. 609; '89 S. Clark', Edwards 1871), its auditorium 65 by 80 feet with 1,100 seats, "
        "opened by R. M. Hooley as Hooley's Opera House on 2 January 1871, with a dramatic stock company from August. No "
        "picture of it was found, so its form is reconstructed. It burned in the fire.",
        phase)


# --------------------------------------------------------------------------- the lettered sheets

#: each board's words, as the engraving letters them (or the house's name, for Hooley's)
WORDS = {
    "hall_pavilion": ["Z. M. HALL"], "wholesale_s": ["WHOLESALE"], "grocery_s": ["GROCERY."],
    "wholesale_grocery_e": ["WHOLESALE  GROCERY"], "coffees_e": ["Z. M. HALL.  259   COFFEES, TEAS & GROCERIES"],
    "pianos_e": ["PIANO  FORTE  MANUFACTORY"],
    "exchange_bank": ["EXCHANGE  BANK"], "tinkham": ["E. I. TINKHAM & CO."],
    "savings_institution": ["SAVINGS  INSTITUTION"],
    "republic_insurance": ["REPUBLIC  INSURANCE  CO."], "republic_life": ["REPUBLIC  LIFE  INS.  CO."],
    "culver": ["CULVER, PAGE, HOYNE & CO."], "american": ["AMERICAN  INSURANCE  COMPANY"],
    "hooleys": ["HOOLEY'S  OPERA  HOUSE"],
}
#: ground and letter colours by the wall the board is painted on (reconstructed)
GROUNDS = {"brick_red": ("#5a2f24", "#efe4cc"), "brick_cream": ("#2b2620", "#efe4cc"),
           "limestone_pale": ("#d9d2c0", "#2b221a")}


def sheet_spec(rec):
    comp = rec["phases"][0]["form"]["composition"]["value"]
    if not comp.get("sheet"):
        return None
    boards = {}
    for b in comp["lettered"]:
        wall = comp["blocks"][b["block"]]["wall"]
        ground, letter = GROUNDS[wall]
        boards[b["board"]] = {"w_m": round(b["s1"] - b["s0"], 2), "h_m": round(b["z"][1] - b["z"][0], 2),
                              "ground": ground, "letter": letter, "seams_m": 0, "margin_m": 0.02,
                              "lines": [{"text": t, "face": "roman", "size": 1.0} for t in WORDS[b["board"]]],
                              "border": False}
    area = sum(v["w_m"] * v["h_m"] for v in boards.values())
    return {"_doc": f"T-4192. The lettering on {rec['name']}: what tools/paint_landmark_sheets.py letters into "
                    f"assets/textures/landmark_1871_sheets/{comp['sheet']}.jpg (and its layout .json), which the "
                    "landmark generator maps onto the quads the record places by each board's id.",
            "structure_id": rec["id"], "px_per_m": 40, "sheet_px": [1024, 256 if area * 1600 < 1024 * 200 else 512],
            "grade": "attested" if rec["id"] != "hooleys_opera_house_1871" else "reconstructed", "liberty": LIBERTY,
            "note": "The words and their places are read from Andreas's engraving (for Hooley's, the house's name from "
                    "the directory and Andreas's text); the letters' face and colours are reconstructed, the grounds "
                    "matched to the walls.",
            "boards": boards}


BUILDERS = [lind_block, exchange_bank, union_national, bee_hive, republic_life, culver_page_hoyne, hooleys]


def all_records():
    return [b() for b in BUILDERS]


def world_poly(rec):
    p = rec["phases"][0]["position"]
    e, n = p["utm_e"] - ORIGIN_E, p["utm_n"] - ORIGIN_N
    th = math.radians(p["rotation_deg"]); c, s = math.cos(th), math.sin(th)
    return [(round(e + u * c + v * s, 1), round(n - u * s + v * c, 1)) for u, v in rec["phases"][0]["footprint"]["polygon"]]


def _inside(p, poly):
    x, y = p
    hit = False
    for i in range(len(poly)):
        (x1, y1), (x2, y2) = poly[i], poly[i - 1]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def probe(rec):
    """What the footprint meets: other 1871 structures and the research massings (a research landmark whose
    points a structure touches is dropped whole by tools/build_landmarks.py)."""
    me = world_poly(rec)
    hits = []
    for p in sorted((ROOT / "data/structures").glob("*1871*.json")):
        st = json.loads(p.read_text())
        if st.get("id") == rec["id"] or not st.get("phases"):
            continue
        ph = st["phases"][0]
        if not ph.get("footprint") or not ph.get("position") or "utm_e" not in ph["position"]:
            continue
        other = world_poly(st)
        if any(_inside(q, other) for q in me) or any(_inside(q, me) for q in other):
            hits.append("structure " + st["id"])
    rows = json.loads((ROOT / "data/landmarks/1871.json").read_text())["landmarks"]
    for x in rows:
        pts = x.get("pts") or []
        if pts and (any(_inside(q, pts) for q in me) or any(_inside(tuple(q), me) for q in pts)):
            hits.append("research " + x["id"])
    return hits


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--probe", action="store_true")
    ap.add_argument("--only")
    a = ap.parse_args()
    for rec in all_records():
        if a.only and rec["id"] not in a.only.split(","):
            continue
        if a.probe:
            print(rec["id"], world_poly(rec), probe(rec))
            continue
        out = ROOT / "data/structures" / f"{rec['id']}.json"
        out.write_text(json.dumps(rec, indent=1, ensure_ascii=False) + "\n")
        print("wrote", out.relative_to(ROOT))
        spec = sheet_spec(rec)
        if spec:
            sp = ROOT / "data/landmarks/sheets" / f"{rec['id']}.json"
            sp.write_text(json.dumps(spec, indent=1, ensure_ascii=False) + "\n")
            print("wrote", sp.relative_to(ROOT))


if __name__ == "__main__":
    main()
