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

# T-4474. These four plates show contrasting grounds, even where two signs
# share a wall. Keep the spelling and the inferred colours with the board.
def painted(src, board, text, face, a, b, z, *, block=0, dark=False, d=0.23, reading=None):
    detail = reading or "Lettering read from the engraving"
    spec = part("inferred" if reading else "attested", src,
                f"{detail}. Size, face and colours reconstructed ({LIBERTY}).",
                board=board, text=text, dark=dark, z=z, d=d, back="iron" if dark else "stone_trim")
    if face:
        spec.update(block=block, face=face, s0=a, s1=b)
    else:
        spec.update(line=[a, b])
    return spec


def trim(src, face, at, width, low, high, proj, *, block=0, mat="stone_trim", start=0):
    return part("inferred", src, "Relief scaled from the engraving against the openings. Depth and finish reconstructed.",
                block=block, face=face, at=at, w=width, z0=low, z1=high, d0=start, d1=proj, material=mat)


def plate_board(b):
    w = round(b["s1"] - b["s0"] if "face" in b else math.dist(*b["line"]), 2)
    h = round(b["z"][1] - b["z"][0], 2)
    ground, ink = ("#251e19", "#fff4da") if b["dark"] else ("#ebdfc6", "#180f09")
    return {"kind": "composed", "w_m": w, "h_m": h, "ground": ground, "letter": ink,
            "items": [{"type": "text", "face": "condensed", "text": b["text"],
                       "x_m": w / 2, "y_m": h / 2, "cap_m": round(h * 0.68, 3),
                       "cap_ratio": 0.86, "max_w_m": w * 0.95, "track_m": round(h * 0.17, 3)}]}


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
    # Cut each light through the wall. A single pair_round cuts one large arch.
    def groups(centres, offsets):
        return {"at": [round(c + x, 2) for c in centres for x in offsets]}

    def pairs(centres):
        bays = groups(centres, [-0.57, 0.57])
        return [win("round", 0.89, h, 0.47, "arch", bays=bays, depth=0.18, back=0.18) for h in [2.87, 2.63, 2.52]]

    def shops(centres):
        attic = groups(centres, [-0.82, 0, 0.82])
        return face({"at": centres},
                    [win("store", 2.6, 3.45, 0.18)] + pairs(centres)
                    + [win("round", 0.63, 1.56, 0.2, "arch", bays=attic, depth=0.12)])

    s_bays = [2.3, 5.6, 15.0, 18.3]
    e_bays = even(13, D, 1.9)
    south, east = shops(s_bays), shops(e_bays)
    south["pilasters"] = [dict(p, material="stone_trim") for p in strips(0.3, W - 0.3, w=0.6)]
    east["pilasters"] = [dict(p, material="stone_trim") for p in strips(0.3, 10.69, 21.24, 31.79, D - 0.3, w=0.6)]
    east["override"] = [{"bays": [6], "storeys": [0], "kind": "door_flat", "w": 1.6, "h": 3.2, "sill": 0.0}]
    cornice = {"kind": "light", "proj": 0.55, "brackets": 0.6}
    roof = {"kind": "flat", "covering": "tin"}
    mouldings = [trim(src, "S", [3.87, 16.73], 7.72, 3.73, 4.45, 0.17),
                 trim(src, "E", [D / 2], D, 3.73, 4.45, 0.17),
                 trim(src, "S", [0.48, 7.36, 13.24, 20.12], 0.38, 18.8, 19.75, 0.13, start=-0.3),
                 trim(src, "E", [0.44, 10.55], 0.38, 18.8, 19.75, 0.13, start=-0.3)]
    for side, centres, block in [("E", e_bays, 0), ("S", s_bays, 0), ("S", [2.55], 1)]:
        for z, h in [(5.07, 2.87), (8.97, 2.63), (12.67, 2.52)]:
            jambs = groups(centres, [-1.075, 0, 1.075])["at"]
            mouldings.extend([trim(src, side, jambs, 0.13, z, z + h - 0.44, 0.08, block=block),
                              trim(src, side, centres, 2.36, z - 0.14, z, 0.14, block=block)])
        if block == 0:
            mouldings.append(trim(src, side, groups(centres, [-0.41, 0.41])["at"], 0.15, 16, 17.25, 0.08))
    # A continuous cap and the tooth-like projections of the centre pavilion.
    mouldings.extend([trim(src, "S", [2.55], 5.1, 19.24, 19.58, 0.17, block=1),
                      trim(src, "S", even(8, 5.1, 0.26), 0.28, 18.82, 19.31, 0.19, block=1),
                      trim(src, "S", [0.28, 4.82], 0.44, 19.58, 20.55, 0.16, block=1, start=-0.35)])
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
             faces={"S": south, "E": east, "N": "blank", "W": "blank"}),
        part("attested", src,
             "Projecting pale Randolph pavilion with paired arches, one tall attic arch, tooth-like parapet detail "
             "and a raised sign between end piers. Projection, finish and dimensions reconstructed.",
             name="the Randolph Street pavilion", box=[7.75, -0.45, 12.85, 1.0], storeys=storeys[:4] + [3.86],
             wall="limestone_pale", water_table=0.22, belts=[1, 4], quoins=True,
             cornice={"kind": "light", "proj": 0.35, "material": "stone_trim"}, roof={"kind": "flat", "covering": "stone_trim"},
             faces={"S": face({"at": [2.55]}, [win("door_flat", 2.55, 3.58, 0)] + pairs([2.55])
                              + [win("round", 1.38, 2.44, 0.18, "arch", depth=0.15, back=0.15)]),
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
        "face_boxes": mouldings,
        "lettered": [
            painted(src, "hall_pavilion", "Z. M. HALL", "S", 0.52, 4.58, [19.75, 20.59], block=1, dark=True, d=0.09),
            painted(src, "wholesale_s", "WHOLESALE", "S", 0.6, 7.55, [18.9, 19.75], dark=True, d=0.08),
            painted(src, "grocery_s", "GROCERY.", "S", 13.05, 20.0, [18.9, 19.75], dark=True, d=0.08),
            painted(src, "wholesale_grocery_e", "WHOLESALE  GROCERY", "E", 0.6, 10.4, [18.9, 19.75], dark=True, d=0.08),
            painted(src, "hall_s", "Z. M. HALL.    259", "S", 12.95, 20.5, [3.78, 4.47]),
            painted(src, "number_s", "261", "S", 0.19, 1.65, [3.78, 4.47]),
            painted(src, "coffees_e", "COFFEES, TEAS & GROCERIES", "E", 0.09, 10.5, [3.78, 4.47]),
            painted(src, "piano_s", "PIANO FACTORY", "S", 0.13, 4.97, [3.78, 4.47], block=1,
                    reading="The legible part of the sign over the centre door"),
            painted(src, "job_printing", "JOB PRINTING OFFICE", "S", 14.2, 19.35, [4.47, 4.89]),
            painted(src, "pianos_e", "PIANO FORTE MANUFACTORY", "E", 0.65, 10.4, [11.88, 12.5], dark=True),
            painted(src, "pianos_left", "PIANOS", "S", 2.25, 5.65, [11.88, 12.5], dark=True),
            painted(src, "pianos_right", "PIANOS", "S", 15.0, 18.4, [11.88, 12.5], dark=True),
            painted(src, "flour_e", "FLOUR", "E", 16.1, 20.3, [8.13, 8.79], dark=True),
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
    storeys = [1.95, 4.35, 3.85, 3.5, 3.35, 3.2]
    rows = [win("store", 2.48, 1.26, 0.1, depth=0.18),
            win("flat", 1.5, 3.03, 0.22, depth=0.16),
            win("flat", 1.42, 2.65, 0.32, "pediment", depth=0.16),
            win("flat", 1.48, 2.17, 0.47, "cornice", depth=0.16),
            win("flat", 1.43, 2.17, 0.23, "cornice", depth=0.16),
            win("flat", 1.4, 1.73, 0.15, "cornice", depth=0.16)]
    clark = even(9, D, 2.1)
    lake = even(5, W, 1.95)
    details = []
    # Express the bed joints and staggered vertical joints of the cut stone
    # on solid stretches only. The entrance replaces the two central openings.
    for side, centres, length in [("E", clark, D), ("N", lake, W)]:
        z = 0
        for k, row in enumerate(rows):
            sill = z + row["sill"]
            head = sill + row["h"]
            outer = centres if k > 1 or side == "N" else centres[:4] + centres[5:]
            if k > 2:
                details.extend([trim(src, side, outer, row["w"] + 0.42, head, head + 0.1, 0.09, mat="joint"),
                                trim(src, side, outer, row["w"] + 0.5, head + 0.23, head + 0.35, 0.26)])
            n = round(storeys[k] / 0.55)
            dz = storeys[k] / n
            for j in range(n):
                lo = z + dz * j
                hi = lo + dz
                spans = [(0, length)]
                for c in centres:
                    door = side == "E" and c == 15 and k <= 1
                    if not door and (hi < sill or lo > head + 0.4):
                        continue
                    half = 1.85 if door else row["w"] / 2
                    start, end = spans.pop()
                    spans.extend([(start, c - half), (c + half, end)])
                courses = {}
                for a, b in spans:
                    if b - a > 0.05:
                        courses.setdefault(round(b - a, 4), []).append(round((a + b) / 2, 4))
                for width, centres_at_width in courses.items():
                    details.append(trim(src, side, centres_at_width, width, lo, lo + 0.06, 0.02, mat="joint"))
                vertical = [x for x in (i * 1.95 + (j % 2) * 0.975 for i in range(16))
                            if any(a + 0.1 < x < b - 0.1 for a, b in spans)]
                if vertical:
                    details.append(trim(src, side, vertical, 0.058, lo + 0.06, hi, 0.02, mat="joint"))
            z += storeys[k]
        for level in [1.95, 5.4, 6.26, 10.14, 13.65, 16.95]:
            details.append(trim(src, side, [length / 2], length, level - 0.12, level, 0.13))
        details.extend([trim(src, side, centres, 2.1, 19.34, 19.81, 0.1, mat="joint"),
                        trim(src, side, centres, 1.98, 19.4, 19.75, 0.12)])
    # Ten risers and a landing. The iron handrails descend beside the steps.
    rails = []
    for i in range(10):
        top = 1.95 - i * 0.195
        edge = (i + 1) * 0.28
        details.append(trim(src, "E", [15.0], 3.6, top - 0.04, top, edge + 0.03, start=edge, mat="stone_trim"))
    # A projecting raking cornice follows the two slopes of the pediment.
    for a, b, start, end in [(13, 15, 6.2, 6.74), (15, 17, 6.74, 6.2)]:
        rails.append(part("inferred", src, "Raking moulding over the two columns. Projection reconstructed.",
                          pts=[[W + 0.01, a, start], [W + 0.68, a, start], [W + 0.68, b, end], [W + 0.01, b, end]],
                          t=0.12, material="stone_trim"))
    details.append(trim(src, "E", [15.0], 3.84, 6.05, 6.16, 0.62, mat="stone_trim"))
    for x in [13.39, 16.61]:
        rails.append(part("inferred", src, "Sloping rail on the stair. Pitch and iron finish reconstructed.",
                          pts=[[W + run, x + dx, top] for run, top, dx in
                               [(0.25, 2.83, -0.05), (2.8, 1.04, -0.05), (2.8, 1.04, 0.05), (0.25, 2.83, 0.05)]],
                          t=0.09, material="iron"))
        for i in range(1, 10, 2):
            details.append(trim(src, "E", [x], 0.08, 1.95 - i * 0.195, 2.83 - i * 0.195,
                                0.29 + i * 0.28, start=0.21 + i * 0.28, mat="iron"))
    comp = {
        "confidence": "inferred",
        "fire": burned("In the burnt district at Lake and Clark Streets; that its stone walls stood is reconstructed."),
        "blocks": [part("attested", src,
                        "Six storeys of coursed stone, a half-sunk basement of shops under a raised ground storey, "
                        "flat-headed windows under cornice hoods and arched ones on the first upper storey, a deep "
                        "bracketed cornice with a panelled frieze, nine bays on the long front and five on the short, the "
                        "arched entrance up steps in the middle of the long front, as Andreas's engraving 'EXCHANGE BANK "
                        "BUILDING' draws it (vol. 2, p. 619). Sizes read from the bays; the stone's colour reconstructed.",
                        name="the bank building", box=[0.0, 0.0, W, D], storeys=storeys, wall="limestone_pale",
                        cornice={"kind": "light", "proj": 0.86, "brackets": 0.6},
                        roof={"kind": "flat", "covering": "tin"},
                        faces={"E": face({"at": clark}, rows,
                                         override=[{"bays": [4], "storeys": [1], "kind": "door_round", "w": 3.0,
                                                    "h": 3.68, "sill": 0.0, "hood": "arch", "depth": 0.42},
                                                   {"bays": [4], "storeys": [0], "kind": "blank"}]),
                               "N": face({"at": lake}, rows),
                               "S": "blank", "W": "blank"})],
        "steps": [part("inferred", src, "Stair to the raised entrance. Rise and count reconstructed.",
                       block=0, face="E", s0=13.2, s1=16.8, n=10, rise=0.195, tread=0.28)],
        "slabs": rails,
        "face_boxes": details,
        "porches": [part("inferred", src, "Two projecting columns on the stair carry a lintel. Depth reconstructed.",
                         block=0, face="E", s0=13.15, s1=16.85, columns=2, capitals=True, column_r=0.16,
                         h=3.97, z0=1.95, depth=0.55, slab=0.26)],
        "pediments": [part("inferred", src, "Low triangular pediment over the entrance. Pitch reconstructed.",
                           block=0, face="E", s=15.0, w=4.0, z=6.18, h=0.47, depth=0.24)],
        "sheet": "exchange_bank_building_1871",
        "lettered": [
            painted(src, "exchange_bank", "EXCHANGE   BANK", "E", 16.97, 29.93, [5.44, 6.18]),
            painted(src, "tinkham", "E. I. TINKHAM & CO.", "E", 0.07, 13.03, [5.44, 6.18]),
            painted(src, "agency", "COMMERCIAL  AGENCY", "E", 0.07, 8.0, [6.21, 6.61]),
            painted(src, "ogden", "OGDEN, FLEETWOOD & CO.", "E", 17.5, 27.98, [10.16, 10.6]),
            painted(src, "whitney", "WHITNEY & SON", "E", 0.07, 6.5, [1.4, 1.9],
                    reading="Initials before Whitney unresolved and omitted"),
            painted(src, "cutler", "CUTLER & FARLEY", "E", 6.55, 13.06, [1.4, 1.9],
                    reading="Tentative reading of the second basement board"),
            painted(src, "huntington", "HUNTINGTON & CO.", "E", 16.94, 23.45, [1.4, 1.9]),
            painted(src, "morford", "MORFORD BROTHERS", "E", 23.5, 29.93, [1.4, 1.9],
                    reading="Tentative reading at the corner"),
            painted(src, "exchange_lake", "EXCHANGE   BANK", "N", 0.07, 11.8, [5.44, 6.18],
                    reading="The bank name appears to continue on the shaded return"),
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
    W, D = 42.0, 21.0          # Washington Street front by LaSalle Street front
    corner_e, corner_n = le - lhw - SETBACK, wn - whw - SETBACK
    e0, n0 = origin_for(corner_e, corner_n, W, D, rot)
    src = [UNION_PLATE]
    # p. 620. Set the two wings against three faces of an octagon. The
    # angle and size of the diagonal are inferred from the widths of its
    # three attic lights. Face 0 of the tower looks NE, 7 east and 1 north.
    inset = 7.0
    cut = inset * (math.sqrt(2) - 1)
    diameter = math.sqrt(2) * inset
    half = cut / math.sqrt(2)
    storeys = [1.93, 4.52, 4.92, 4.55, 4.28]
    cornice = {"kind": "bracketed", "proj": 0.64, "brackets": 0.46}
    belts = [1, 2, 4]

    def wing(centres):
        return face({"at": centres},
                    [win("store", 1.48, 1.46, 0.11, depth=0.16),
                     win("round", 1.52, 3.53, 0.33, "arch", depth=0.2),
                     win("round", 1.22, 3.49, 0.47, "arch", depth=0.19),
                     win("round", 1.18, 3.04, 0.4, "arch", depth=0.18),
                     win("round", 1.22, 2.72, 0.32, "arch", depth=0.18)])

    washington = [1.65, 4.25, 6.85, 9.45, 12.05, 14.65, 17.5, 20.35, 22.95, 25.55, 28.15, 30.75, 33.35]
    lasalle = [1.13, 3.08, 5.18, 7.0, 8.82, 10.92, 12.87]
    frame = []
    for block, side, centres, length, piers in [
            (0, "N", washington, W - inset, [0.27, 8.15, 16.08, 18.92, 26.85, 34.73]),
            (1, "E", lasalle, D - inset, [0.18, 4.13, 9.87, 13.82])]:
        frame.extend([trim(src, side, piers, 0.34, 1.8, 19.38, 0.24, block=block),
                      trim(src, side, piers, 0.52, 6.14, 6.6, 0.32, block=block),
                      trim(src, side, piers, 0.49, 15.52, 15.96, 0.32, block=block),
                      trim(src, side, [length / 2], length, 20.26, 20.76, 0.02, start=-0.3, block=block),
                      trim(src, side, centres, 1.42, 20.36, 20.64, 0.05, block=block, mat="iron_stone"),
                      trim(src, side, [length / 2], length, 20.76, 20.88, 0.11, start=-0.39, block=block)])
        for z, h, width in [(2.26, 3.53, 1.52), (6.92, 3.49, 1.22), (11.77, 3.04, 1.18), (16.24, 2.72, 1.22)]:
            jambs = [round(c + sign * (width / 2 + 0.07), 3) for c in centres for sign in (-1, 1)]
            frame.append(trim(src, side, jambs, 0.12, z, z + h - width / 2, 0.09, block=block))

    def stage(h, count, width, height, sill, kind="round", cornice=True):
        return {"w": diameter, "h": h, "cornice": cornice, "cornice_proj": 0.23,
                "openings": [win(kind, width, height, sill, "arch", count=count, faces=[0], depth=0.33),
                             win("round" if kind == "door_round" else kind, 1.06 if count < 3 else width,
                                 height, sill, "arch", count=max(2, count), faces=[1, 7], depth=0.17)]}

    stages = [stage(1.93, 1, 2.18, 1.48, 0.12, "flat", False),
              stage(4.22, 1, 2.08, 3.58, 0.23, "door_round"),
              stage(4.92, 2, 1.16, 3.37, 0.4, cornice=False),
              stage(4.25, 2, 1.16, 2.97, 0.43),
              stage(4.68, 3, 0.83, 2.85, 0.42),
              {"w": diameter, "h": 1.21, "cornice": False}]
    centre = (W - cut / 2, D - cut / 2)

    def corner(s, d=0):
        return [round(centre[0] + (d - s) / math.sqrt(2), 5),
                round(centre[1] + (d + s) / math.sqrt(2), 5)]

    def beam(a, b, lo, hi, d, depth, material="stone_trim"):
        return part("inferred", src, "Corner moulding scaled to the drawing. Depth and profile reconstructed.",
                    line=[corner(a), corner(b)], z=[lo, hi], d=d, depth=depth, material=material)

    mouldings = [beam(-half, half, 19.96, 20.17, 0.18, 0.37),
                 beam(-half, half, 20.88, 21.02, 0.18, 0.37),
                 beam(-half, half, 22.11, 22.26, 0.01, 0.45)]
    for x in [-1.92, 1.92]:
        mouldings.extend([beam(x - 0.12, x + 0.12, 0.1, 22.55, 0.08, 0.27),
                          beam(x - 0.2, x + 0.2, 19.82, 20.14, 0.14, 0.4)])
    for i in range(-5, 6):
        mouldings.append(beam(0.35 * i - 0.08, 0.35 * i + 0.08, 20.17, 20.62, 0.15, 0.38))
    # Raised arched landing with two curving side stairs. The centre below
    # the landing stays open to the basement as in the engraving.
    deck = []

    def slab(points, z, thickness):
        deck.append(part("inferred", src, "Reconstructed curve, risers and span from the frontal silhouettes.",
                         pts=[corner(x, y) + [z] for x, y in points], t=thickness, material="stone_trim"))

    # The small LIFE board hangs beside the bank entrance on the right.
    for x in [1.42, 2.38]:
        mouldings.append(part("inferred", src, "Bracket behind the projecting sign, depth reconstructed.",
                              line=[corner(x, -0.03), corner(x, 0.52)], z=[13.26, 13.34], depth=0.08, material="iron"))
    # The curved crown stands above the large lettering.
    for i in range(14):
        a, b = (i - 7) * 0.125, (i - 6) * 0.125
        top = 22.22 + 0.63 * math.sqrt(1 - ((a + b) / 1.75) ** 2)
        mouldings.append(beam(a, b, 22.2, top, 0.01, 0.4))
        mouldings.append(beam(a, b, top, top + 0.07, 0.03, 0.54, "iron_stone"))

    def deck_edge(x):
        return 1.92 - 0.27 * (x / 1.32) ** 2

    def soffit(x):
        return 1.93 - 0.68 * (x / 1.32) ** 2

    for i in range(12):
        a, b = (i - 6) * 0.22, (i - 5) * 0.22
        slab([(a, 0), (b, 0), (b, deck_edge(b)), (a, deck_edge(a))], 2.16, 0.23)
        if abs(a + b) > 0.25:
            slab([(a, 0), (b, 0), (b, deck_edge(b)), (a, deck_edge(a))], 1.93,
                 1.93 - min(soffit(a), soffit(b)))
        deck.append(part("inferred", src, "Segmental arch beneath the landing. Curvature reconstructed.",
                         pts=[corner(x, y) + [soffit(x)] for x, y in
                              [(a, 0.09), (b, 0.09), (b, deck_edge(b)), (a, deck_edge(a))]],
                         t=0.18, material="stone_trim"))
    for sign in (-1, 1):
        def step_point(i, radius):
            angle = i * math.pi / 20
            return (sign * (1.32 + radius * math.sin(angle)), 1.65 - radius * math.cos(angle))
        for i in range(10):
            points = [step_point(i, 0.4), step_point(i, 1.65), step_point(i + 1, 1.65), step_point(i + 1, 0.4)]
            height = round(2.16 - (i + 1) * 0.196, 3)
            slab(points if sign == 1 else points[::-1], height, height)
            # Express the projecting tread edge on the curved side flight.
            deck.append(part("inferred", src, "Stone nosing, dimensions reconstructed.",
                             pts=[corner(x, y) + [height + 0.01] for x, y in points],
                             t=0.04, material="stone_weathered"))
    # A low guard along the curved landing.
    for i in range(6):
        a, b = (i - 3) * 0.44, (i - 2) * 0.44
        rail = [corner(a, deck_edge(a)), corner(b, deck_edge(b))]
        mouldings.append(part("inferred", src, "Landing guard. Iron and height reconstructed.",
                              line=rail, z=[2.49, 2.55], depth=0.06, material="iron"))
        mouldings.append(part("inferred", src, "Short uprights below the guard.",
                              line=rail, z=[2.16, 2.5], w=0.04, every=0.35, material="iron"))
    comp = {
        "confidence": "inferred",
        "fire": burned("In the burnt district at LaSalle and Washington Streets; that its walls stood is reconstructed."),
        "blocks": [
            part("inferred", src, "Washington wing, grouped arched lights over a low basement. Far bays and brick tone reconstructed.",
                 name="Washington Street wing", box=[0.0, 0.0, W - inset, D], storeys=storeys,
                 wall="brick_cream", belts=belts, cornice=cornice, roof={"kind": "flat", "covering": "tin"},
                 faces={"N": wing(washington), "E": "none", "S": "blank", "W": "blank"}),
            part("inferred", src, "LaSalle wing, paired ends flanking three lights between projecting piers. Bay widths inferred.",
                 name="LaSalle Street wing", box=[W - inset, 0.0, W, D - inset], storeys=storeys,
                 wall="brick_cream", belts=belts, cornice=cornice, roof={"kind": "flat", "covering": "tin"},
                 faces={"N": "none", "E": wing(lasalle), "S": "blank", "W": "none"}),
        ],
        "towers": [part("inferred", src, "Three visible facets, with a door, two pairs of arches and three attic lights "
                        "on the cut corner. Regular octagon behind the fronts and stone tone reconstructed.",
                        at=[W - diameter / 2, D - diameter / 2], plan="octagon", stages=stages,
                        wall="limestone", cap={"kind": "flat", "covering": "tin"})],
        "face_boxes": frame,
        "timbers": mouldings,
        "slabs": deck,
        "sheet": "union_national_bank_building_1871",
        "lettered": [
            painted(src, "life", "LIFE", None, corner(1.31), corner(2.54), [12.82, 13.72], d=0.56, dark=True,
                    reading="The large word LIFE. Smaller lettering indistinct and omitted"),
            painted(src, "crown", "YUNKERS", None, corner(-1.8), corner(1.8), [21.12, 22.08], d=0.12,
                    reading="Tentative reading of the large letters on the crown, without an attribution"),
            painted([UNION_PLATE, EDWARDS], "printers", "P. L. HANSCOM & CO.   FINE JOB PRINTERS", "N", 0.33, 13.0,
                    [15.06, 15.64], dark=True, d=0.43,
                    reading="Printer band on the right. Edwards lists P. L. Hanscom & Co., printers, at 108 LaSalle"),
            painted([UNION_PLATE, EDWARDS], "printers_low", "FINE JOB PRINTING", "N", 6.95, 15.86, [10.76, 11.28], dark=True,
                    d=0.4, reading="Lower shaded band reconstructed from the printer wording above"),
        ],
        "note": "Built to Andreas's engraving of the Union National Bank Building (vol. 2, p. 620). The print "
                "shows the door facing the intersection. Landing geometry, signs, tones and bay spacing are inferred.",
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
        "footprint": {"polygon": [[0, 0], [W, 0], [W, D - cut], [W - cut, D], [0, D]], "confidence": "reconstructed", "sources": [UNION_PLATE],
                      "note": f"{W} m on Washington Street by {D} m on LaSalle Street with a diagonal entry. Dimensions inferred from the engraving's bays ({LIBERTY})."},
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
        "p. 620): a low basement with four storeys of arched openings above, the bank's corner door up a "
        "flight of steps, a long Washington Street front. It burned in the fire.",
        phase)


# --------------------------------------------------------------------------- the "Bee Hive" bank

def bee_hive():
    fe, fn = at_number("lasalle_w_randolph_washington", 81)
    le, lhw, _ = place.ns_info(fe, fn)
    rot = place.tilt_ns(fe, fn)
    W, D = 12.4, 24.0          # LaSalle Street front by depth
    front_e = le - lhw - SETBACK
    # the frame's east side (u = W) is the front; its middle at the number's place
    e0, n0 = origin_for(front_e, fn, W, W / 2, rot)
    src = [BEEHIVE_PLATE]
    # The E face runs along y. Keep the front at local x = W (the
    # reference camera's datum), with depth D measured west from it.
    steps, detail = [], []
    for door in (1.9, 10.5):
        steps.append(part("inferred", src, "Entrance stair from the engraving. Rise and count reconstructed.",
                          block=0, face="E", s0=door - 0.98, s1=door + 0.98, n=7, rise=0.18, tread=0.29))
        for i in range(7):
            edge = (i + 1) * 0.29
            detail.append(trim(src, "E", [door], 1.96, 1.22 - i * 0.18, 1.26 - i * 0.18, edge + 0.03,
                               start=edge, mat="stone_trim"))
        cheeks = [door - 1.08, door + 1.08]
        for i in range(7):
            detail.append(trim(src, "E", cheeks, 0.25, 0, 1.56 - i * 0.18, (i + 1) * 0.29, start=i * 0.29))
    detail.extend([trim(src, "E", [6.2], W, 5.7, 5.92, 0.32),
                   trim(src, "E", [6.2], W, 5.95, 6.06, 0.43),
                   trim(src, "E", [6.2], W, 10.66, 11.2, 0.04, start=-0.41),
                   trim(src, "E", [6.2], W + 0.18, 11.2, 11.32, 0.14, start=-0.49),
                   trim(src, "E", even(9, W, 0.78), 1.04, 10.78, 11.08, 0.08, mat="iron_stone"),
                   trim(src, "E", [0.38, 3.3, 9.1, 12.02], 0.64, 10.56, 11.45, 0.19, start=-0.66),
                   trim(src, "E", [0.38, 3.3, 9.1, 12.02], 0.75, 9.53, 9.79, 0.32),
                   trim(src, "E", [0.87, 2.93, 9.47, 11.53], 0.14, 1.26, 4.29, 0.12),
                   trim(src, "E", [4.04, 5.47, 6.93, 8.36], 0.19, 1.61, 4.2, 0.1)])
    comp = {
        "confidence": "inferred",
        "fire": burned("On LaSalle Street in the burnt district; that its stone front stood is reconstructed."),
        "blocks": [part("attested", src,
                        "Raised door arches flank three windows below and a pair above. The engraving shows pilasters, "
                        "a string course, panelled parapet and four front stacks. Dimensions, colour and depth reconstructed.",
                        name="the stone front", box=[W - 0.86, 0.0, W, W], storeys=[1.26, 4.66, 4.68], wall="limestone_pale",
                        cornice={"kind": "bracketed", "proj": 0.49, "brackets": 0.45}, roof={"kind": "flat", "covering": "tin"},
                        faces={"E": face({"at": [1.9, 4.74, 6.2, 7.66, 10.5]},
                                         [win("round", 0.69, 0.87, 0.13, bays={"at": [4.74, 6.2, 7.66]}),
                                          win("round", 1.13, 3.14, 0.36, "arch", depth=0.2),
                                          win("round", 1.23, 3.2, 0.28, "arch", bays={"at": [1.9, 5.43, 6.97, 10.5]})],
                                         override=[{"bays": [0, 4], "storeys": [1], "kind": "door_round",
                                                    "w": 1.91, "h": 3.98, "sill": 0.0, "depth": 0.72}],
                                         pilasters=strips(0.38, 3.3, 9.1, 12.02, w=0.51, proj=0.24)),
                               "W": "none", "S": "blank", "N": "blank"}),
                   part("inferred", src, "Brick return in shadow, two storeys over basement. Depth and hidden bays reconstructed.",
                        name="the return", box=[W - D, 0, W - 0.86, W], storeys=[1.26, 4.66, 4.68], wall="brick_cream",
                        cornice={"kind": "bracketed", "proj": 0.49, "brackets": 0.45}, roof={"kind": "flat", "covering": "tin"},
                        faces={"E": "none", "W": "blank", "S": "blank",
                               "N": face({"n": 8, "margin": 1.4},
                                         [win("flat", 1.23, 0.86, 0.15, depth=0.1), win("flat", 1.3, 3.27, 0.47, "cornice", depth=0.1),
                                          win("flat", 1.3, 2.91, 0.38, "cornice", depth=0.1)], belts=[1, 2])})],
        "face_boxes": detail,
        "steps": steps,
        "chimneys": [part("inferred", src, "Four capped front shafts and one behind on the return. Height and depth inferred.",
                          at=[x, y], w=0.58, d=0.54, z0=10.6, h=h, cap=True,
                          material="stone_trim", cap_material="stone_trim")
                     for x, y, h in [(11.85, 0.38, 2.22), (11.85, 3.3, 2.22), (11.85, 9.1, 2.22),
                                     (11.85, 12.02, 2.22), (6.55, 12.02, 1.31)]],
        "sheet": "bee_hive_bank_1871",
        "lettered": [painted(src, "savings_institution", "SAVINGS  INSTITUTION", "E", 3.59, 8.81, [4.99, 5.63], dark=True)],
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
        "footprint": {"polygon": [[W - D, 0], [W, 0], [W, W], [W - D, W]], "confidence": "reconstructed", "sources": [BEEHIVE_PLATE],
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
    W, D = 28.0, 30.0          # LaSalle Street front (four bays each side of the middle pavilion) by depth
    front_e = le + lhw + SETBACK
    e0, n0 = origin_for(front_e, fn, 0.0, W / 2, rot)
    src = [REPUBLIC_PLATE]
    # The two sets of four windows have three dormers each. Scale the heads,
    # signs and cornice against the frontage in the plate, not as equal storeys.
    storeys = [5.1, 3.55, 3.75, 4.8]
    rows = [win("round", 1.56, 3.86, 0.58, "arch"), win("round", 1.52, 2.53, 0.51, "arch"),
            win("segment", 1.34, 2.5, 0.72, "segment"), win("segment", 1.31, 2.42, 0.43, "segment")]
    mansard = {"kind": "mansard", "h": 2.91, "inset": 0.18, "run": 0.73, "covering": "slate",
               "dormers": {"W": {"at": [2.15, 6.0, 9.85, 18.15, 22.0, 25.85], "kind": "round",
                                 "barrel_hood": True, "projection": 0.26, "w": 1.52, "h": 2.87}}}
    comp = {
        "confidence": "inferred",
        "fire": burned("Andreas engraves its ruins twice (vol. 2, pp. 638 and 642): the front's walls and the entrance stood.",
                       sources=(ANDREAS,)),
        "blocks": [
            part("attested", src,
                 "Andreas, vol. 2, p. 637 shows four bays on either side of the projecting centre. The upper two "
                 "rows have shallow arched heads. The lower arches are rounder. Three hooded dormers with finials "
                 "rise on each side of the mansard. The depth, stone colour and roof covering are reconstructed.",
                 name="the front", box=[0.0, 0.0, D, W], storeys=storeys, wall="limestone_pale", course_m=0.33,
                 cornice={"kind": "bracketed", "proj": 0.96, "brackets": 0.47, "sides": ["W"]}, roof=mansard,
                 faces={"W": face({"at": [1.72, 4.57, 7.42, 10.27, 17.73, 20.58, 23.43, 26.28]}, rows,
                                  belts=[1, 2], pilasters=strips(0.31, 3.15, 6.0, 8.85, 11.69,
                                                                 16.31, 19.15, 22.0, 24.85, 27.69, w=0.56, proj=0.21)),
                        "N": "blank", "S": "blank", "E": "blank"}),
            part("attested", src,
                 "The middle pavilion projects forward with an arched entrance, also shown in ruins on p. 638, "
                 "and divided lights above it. Depth and arch radii reconstructed from p. 637.",
                 name="the middle pavilion", box=[-0.5, 12.0, 1.0, 16.0], storeys=storeys, wall="limestone_pale",
                 belts=[1, 2, 3], course_m=0.33, cornice={"kind": "bracketed", "proj": 0.96, "brackets": 0.48},
                 roof={"kind": "flat", "covering": "tin"},
                 faces={"W": face({"at": [2.0]}, [win("door_round", 2.58, 4.56, 0.0, "arch"),
                                                   win("round", 2.05, 2.82, 0.38, "arch", mullion=0.13)] +
                                                  [win("segment", 1.91, 2.5, 0.54, "segment", mullion=0.13)] * 2,
                                  pilasters=strips(0.28, 3.72, w=0.52, proj=0.19)),
                        "N": "blank", "S": "blank", "E": "none"}),
            part("inferred", src,
                 "A large round-headed light in a square frame rises over the pavilion. The engraving shows "
                 "a projecting cornice. The sides and depth of this dormer are reconstructed.",
                 name="the central dormer", box=[-0.5, 12.0, 2.5, 16.0], z0=17.32, storeys=[3.52],
                 wall="limestone_pale", cornice={"kind": "light", "proj": 0.38},
                 roof={"kind": "flat", "covering": "tin"},
                 faces={"W": face({"at": [2]}, [win("round", 2.30, 2.78, 0.15, "arch", mullion=0.12)],
                                  pilasters=strips(0.28, 3.72, w=0.42, proj=0.12))}),
        ],
        "classical_trim": [
            part("inferred", src, "The engraved piers carry large consoles and raised vertical strips. The carving "
                 "is simplified as ribs, capitals and tapered supports.", kind="piers", block=i, face="W",
                 drop=1.16, base=9.08, frieze=(i == 0)) for i in (0, 1)
        ],
        "towers": [part("inferred", src, "The rounded crown over the central dormer in the plate is modelled "
                        "as a low metal dome. Its depth, finish and finial profile are reconstructed.",
                        name="the dormer crown", plan="round", at=[0.86, 14.0], z0=20.90, wall="iron_stone",
                        stages=[{"w": 2.58, "h": 0.12, "cornice": False}],
                        cap={"kind": "dome", "h": 0.84, "covering": "tin_dark"})],
        "pediments": [part("inferred", src, "The arch across the front of the dome, scaled from the plate.",
                           block=2, face="W", kind="segment", s=2.0, w=2.91, h=0.98, depth=0.48)],
        "medallions": [part("inferred", src, "The carved centre below the finial, simplified as a roundel.",
                            at=[-0.51, 14.0], normal=[-1, 0], z=21.35, r=0.39)],
        "finials": [part("inferred", src, "The terminal over the crown, profile reconstructed.",
                         at=[-0.24, 14.0, 21.84], h=0.87, w=0.32)],
        "sheet": "republic_life_building_1871",
        "lettered": [
            part("attested", src, f"'{WORDS[board][0]}' on the {wing} wing over the {level} storey in the engraving. "
                 f"Lettering style and colours reconstructed ({LIBERTY}).",
                 board=board, block=0, face="W", s0=start, s1=round(start + 11.12, 2), z=band, d=0.29, back="iron")
            for wing, start, lower, upper in (("north", 0.49, "republic_insurance", "security"),
                                              ("south", 16.39, "lamar", "republic_life"))
            for level, board, band in (("ground", lower, [4.77, 5.43]), ("second", upper, [8.33, 9.01]))
        ],
        "note": "Built to Andreas's engraving of the Republic Life Insurance Building (vol. 2, p. 637) at 159-163 LaSalle "
                "Street, where Edwards' 1871 directory lists the Republic Insurance Co. (159 and 161), the Republic Life "
                "(161 and 163) and the Security Insurance Co.'s western branch (163), also shown on the signs. The fourth board is read from the plate.",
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
        "the Security and the Lamar lettered in two rows. Andreas also shows the ruins (pp. 638 and 642). It burned in "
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
    shops = win("store", 1.78, 3.53, 0.30, bays={"at": [1.28, 3.22, 5.06, 6.84, 8.77]})
    middle = win("segment", 1.25, 2.31, 0.46, "segment")
    rows = [shops, win("round", 1.25, 2.68, 0.35, "arch"), middle, middle, win("round", 1.19, 2.05, 0.32, "arch")]
    comp = {
        "confidence": "inferred",
        "fire": burned("Monroe Street between Dearborn and Clark burned; that its walls stood is reconstructed."),
        "blocks": [part("attested", src,
                        "Andreas's engraving from a lithograph (vol. 2, p. 487) shows a narrow front of five storeys. "
                        "A single light between two pairs on each upper floor, round-headed on the second and fifth "
                        "floors and segmental between. The iron shop front has recessed entries. Depths and the "
                        "colour of the stone are reconstructed.",
                        name="the building", box=[0.0, 0.0, W, D], storeys=[4.6, 3.8, 3.6, 3.5, 3.3], wall="limestone_pale",
                        cornice={"kind": "bracketed", "proj": 0.69, "brackets": 0.47, "sides": ["N"]},
                        roof={"kind": "flat", "covering": "tin"},
                        faces={"N": face({"at": [1.17, 2.77, 5.0, 7.23, 8.83]}, rows, belts=[1, 2, 3, 4],
                                         override=[{"storeys": [0], "bays": [0, 2], "w": 1.60, "depth": 0.76,
                                                    "sill": 0.02, "h": 3.81, "kind": "flat", "pane_grid": [2, 1],
                                                    "transom": 2.84, "paint": "iron_stone"},
                                                   {"storeys": [0], "bays": [1, 3, 4], "depth": 0.15}],
                                         pilasters=strips(0.19, 3.88, 6.12, W - 0.19, w=0.36, proj=0.17)),
                               "E": "blank", "W": "blank", "S": "blank"})],
        "classical_trim": [part("inferred", src, "Narrow strips and brackets simplified from the lithograph.",
                                kind="piers", block=0, face="N", drop=0.76, base=4.65)],
        "timbers": [part("inferred", src, "The shop lights are divided by narrow iron columns. Their cast "
                         "profiles and paint are approximated.", box=[W - x - 0.095, D, W - x + 0.095, D + 0.21],
                         z=[0.02, 3.97], material="iron_stone") for x in (0.36, 2.20, 4.18, 5.94, 7.8, 9.71)],
        "pediments": [part("inferred", src, "The raised central crest in the engraving, reconstructed as a "
                           "scroll with a carved panel under the finial.", block=0, face="N", kind="scroll",
                           s=5, w=3.64, h=1.47, depth=0.44)],
        "medallions": [part("inferred", src, "The scrolls of the crest represented as raised roundels.",
                            at=[x, D], normal=[0, 1], z=19.46, r=0.39) for x in (4.46, 5.54)],
        "finials": [part("inferred", src, "The crest's central knob above a short stem, profile reconstructed.",
                         at=[5, D - 0.17, 20.31], h=0.59, w=0.34)],
        "chimneys": [part("inferred", src, "Three stacks above the west wall in the engraving. Their depths, "
                          "spacing and finish are reconstructed.", at=[0.45, y], w=0.55, d=0.72, z0=18.8,
                          h=1.89, material="brick_cream", cap=True) for y in (9.5, 16.6, 21.8)],
        "sheet": "culver_page_hoyne_building_1871",
        "lettered": [
            part("attested", src, "'CULVER, PAGE, HOYNE & CO.' over the shop storey, as the engraving letters it; face "
                 f"and colours reconstructed ({LIBERTY}).",
                 board="culver", block=0, face="N", s0=0.4, s1=9.6, z=[3.95, 4.62], d=0.27, back="iron"),
            part("attested", src, "'AMERICAN INSURANCE COMPANY' across the front between the first and second upper "
                 f"storeys, as the engraving letters it; face and colours reconstructed ({LIBERTY}).",
                 board="american", block=0, face="N", s0=0.4, s1=9.6, z=[8.05, 8.62], d=0.27, back="iron"),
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
        "stone front of arched windows in pairs flanking a single light, the firm's name above the shop and the insurer's "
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
    "republic_insurance": ["REPUBLIC  INSURANCE  CO."], "republic_life": ["REPUBLIC  LIFE  INS.  CO."],
    "culver": ["CULVER, PAGE, HOYNE & CO."], "american": ["AMERICAN  INSURANCE  COMPANY"],
    "hooleys": ["HOOLEY'S  OPERA  HOUSE"],
    "security": ["SECURITY  INSURANCE  CO."], "lamar": ["LAMAR INSURANCE CO. OF CHICAGO"],
}
#: ground and letter colours by the wall the board is painted on (reconstructed)
GROUNDS = {"brick_red": ("#5a2f24", "#efe4cc"), "brick_cream": ("#2b2620", "#efe4cc"),
           "limestone_pale": ("#d9d2c0", "#2b221a")}


def sheet_spec(rec):
    comp = rec["phases"][0]["form"]["composition"]["value"]
    if not comp.get("sheet"):
        return None
    if rec["id"] in {"bee_hive_bank_1871", "exchange_bank_building_1871", "lind_block_1871", "union_national_bank_building_1871"}:
        boards = {b["board"]: plate_board(b) for b in comp["lettered"]}
        return {"_doc": "T-4474. Sign lettering read from the linked Andreas engraving.",
                "structure_id": rec["id"], "px_per_m": 64, "sheet_px": [1024, 512],
                "grade": "inferred", "liberty": LIBERTY,
                "note": "Readings and uncertainties accompany each board. Fonts, dimensions and colours reconstructed.",
                "boards": boards}
    boards = {}
    for b in comp["lettered"]:
        wall = comp["blocks"][b["block"]]["wall"]
        ground, letter = GROUNDS[wall]
        boards[b["board"]] = {"w_m": round(b["s1"] - b["s0"], 2), "h_m": round(b["z"][1] - b["z"][0], 2),
                              "ground": ground, "letter": letter, "seams_m": 0, "margin_m": 0.02,
                              "lines": [{"text": t, "face": "roman", "size": 1.0} for t in WORDS[b["board"]]],
                              "border": False}
    area = sum(v["w_m"] * v["h_m"] for v in boards.values())
    # T-4474. Dark insurance bands and a pale shop fascia in the two plates.
    for name in ("security", "republic_life", "republic_insurance", "lamar", "american", "culver"):
        if name in boards:
            spec = boards[name]
            spec.update(px_per_m=72)
            spec["lines"][0]["size"] = 1.36
            if name != "culver":
                spec.update(ground="#302822", letter="#fff2cd")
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
