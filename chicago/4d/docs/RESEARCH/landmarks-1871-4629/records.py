#!/usr/bin/env python3
"""T-4629 (the owner's walk-through audit of 2026-12-24): three 1871 landmarks rebuilt as structure
records from what their sources show, in place of the plain massings T-3859 drew from words alone.

    python3 docs/RESEARCH/landmarks-1871-4629/records.py           # write the three records
    python3 docs/RESEARCH/landmarks-1871-4629/records.py --check   # the records are as this writes them

- cathedral_ss_peter_paul_1871: the Cathedral of SS. Peter and Paul from The Land Owner's engraving
  of September 1873 (no tower: a stone bell-cote on the front gable).
- mccormick_reaper_works_1871: McCormick's Reaper Works from sheet 13 of Sanborn's 1868-9 atlas,
  building by building, at the place the sheet gives it east of Rush Street.
- north_chicago_rolling_mill_1871: the North Chicago Rolling Mill on the west bank of the North
  Branch at Wabansia Avenue, where Andreas and the 1871 directory put it. No picture or plan of it
  was found: its form is the period's type, reconstructed, sized on Andreas's account.

README.md has the readings. The records are written once by this script and then are the data:
generators/landmark_1871_emit.py builds their GLBs.
"""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
ORIGIN = (447072.7, 4637395.8)          # the 1871 scene's datum, UTM 16N (data/scenes/1871.json)
LIBERTY = "L-1871-landmarks-4629"
NOT_DERIVABLE = {"method": "not_derivable",
                 "reason": "Set on the 1871 plan's street lines (traced from Mitchell's 1870 map) at the place the "
                           "sources name; no platted lot or traced frontage for the 1871 city is in "
                           "data/traces/street_control.json to recompute it from."}


def utm(e, n):
    return round(ORIGIN[0] + e, 3), round(ORIGIN[1] + n, 3)


def r2(v):
    return round(v, 2)


# ------------------------------------------------------------------------------------------
# the Cathedral of SS. Peter and Paul
# ------------------------------------------------------------------------------------------
PLATE = "land_owner_1873_09_cathedral_ss_peter_paul_plate"
C_SRC = [PLATE, "andreas_1885_v2", "edwards_chicago_directory_1871"]


def cathedral():
    """Frame: x across the front from its east end to its west (Peoria Street) end, y back from the
    Washington Street front; the record is turned 180 degrees, so the front (the frame's S face) looks
    north to Washington Street and the frame's E face is the Peoria Street side."""
    W, L = 13.2, 30.5            # the body: 43 by 100 ft; the width from the engraving's proportions
    Y0 = 0.5                     # the front wall
    EAVE, RIDGE = 7.0, 17.1      # read off the engraving through its fitted camera
    RISE = RIDGE - EAVE
    cx = W / 2
    half = 1.9                   # the centre bay between its buttresses
    head = round(EAVE + RISE * (1 - half / cx), 2)      # where the main gable's rake crosses the bay's edge
    lancet = {"kind": "pointed", "w": 1.15, "h": 3.4, "sill": 1.7, "hood": "none", "mullion": 0.1, "depth": 0.2}
    side_bays = [round(L * (k + 0.5) / 6, 2) for k in range(6)]
    side_pil = [{"s": round(L * k / 6, 2), "w": 0.8, "proj": 0.75, "joints": False} for k in range(1, 6)]

    def side(bays):
        return {"bays": {"at": bays}, "storeys": [dict(lancet)], "pilasters": side_pil}

    nave = {"name": "the church's body, nave and aisles under one steep slate roof",
            "box": [0.0, Y0, W, Y0 + L], "storeys": [EAVE], "wall": "limestone_rubble", "water_table": 0.6,
            "trim": "stone_trim",
            "roof": {"kind": "gable", "h": RISE, "eave": 0.35, "covering": "slate", "ridge": "y"},
            "faces": {"S": {"bays": {"at": [2.55, round(W - 2.55, 2)]}, "storeys": [dict(lancet, w=0.9, h=1.7, sill=4.4)]},
                      "E": side(side_bays), "W": side(side_bays),
                      "N": "blank"},
            "confidence": "inferred", "sources": [PLATE],
            "note": "The body as the engraving draws it from the corner of Washington and Peoria streets: rough coursed "
                    "stone, one broad steep slate roof from the ridge down to low side walls, and a great gable to "
                    "Washington Street. Its length (100 ft), the side windows and the buttresses "
                    "between them are reconstructed: trees hide the Peoria Street side in the engraving."}
    bay = {"name": "the front's centre bay, standing forward between its buttresses under the gable",
           "box": [cx - half, 0.0, cx + half, Y0 + 0.1], "storeys": [head], "wall": "limestone_rubble",
           "trim": "stone_trim",
           "roof": {"kind": "gable", "h": round(RIDGE - head, 2), "eave": 0.18, "covering": "stone_trim", "ridge": "y"},
           "faces": {"S": {"bays": {"at": [half]}, "levels": [6.7, round(head - 6.7, 2)],
                           "storeys": [None,
                                       {"kind": "pointed", "w": 2.5, "h": 4.4, "sill": 0.2, "hood": "arch",
                                        "depth": 0.3,
                                        "tracery": {"lights": 2, "radius": 0.5, "above_spring": 0.55, "roundels": [0.0]}}]},
                     "W": "blank", "E": "blank", "N": "none"},
           "confidence": "attested", "sources": [PLATE],
           "note": "The centre bay of the front: a pointed window of two lights with a round light over them, high in "
                   "the wall above the porch's ridge, between two stepped buttresses, its coping rising with the gable "
                   "to the foot of the bell-cote, as the engraving draws it."}
    cote = {"name": "the bell-cote on the apex of the front gable",
            "box": [cx - 1.3, 0.0, cx + 1.3, 0.8], "z0": 17.7, "storeys": [3.7], "wall": "limestone_rubble",
            "trim": "stone_trim",
            "roof": {"kind": "gable", "h": 3.2, "eave": 0.15, "covering": "stone_trim", "ridge": "y"},
            "faces": {"S": {"bays": {"at": [1.3]}, "storeys": [{"kind": "pointed", "w": 0.95, "h": 2.6, "sill": 1.0,
                                                                "hood": "arch", "louvre": True, "depth": 0.3}]},
                      "N": {"bays": {"at": [1.3]}, "storeys": [{"kind": "pointed", "w": 0.95, "h": 2.6, "sill": 1.0,
                                                                "hood": "none", "louvre": True, "depth": 0.3}]},
                      "W": "blank", "E": "blank"},
            "confidence": "attested", "sources": [PLATE],
            "note": "The cathedral had no tower. The engraving draws a tall gabled stone bell-cote rising from the apex of "
                    "the front gable, one pointed opening through it for the bell, its top about 81 ft (24.6 m) from "
                    "the ground against the figures at the door."}
    shaft = {"name": "the shaft that carries the bell-cote, rising from the centre bay behind its gable",
             "box": [cx - 1.8, 0.15, cx + 1.8, 0.8], "z0": round(head - 0.2, 2), "storeys": [round(17.7 - head + 0.2, 2)],
             "wall": "limestone_rubble", "trim": "stone_trim",
             "roof": {"kind": "flat", "covering": "stone_trim"},
             "faces": {"S": "blank", "N": "blank", "W": "blank", "E": "blank"},
             "confidence": "attested", "sources": [PLATE],
             "note": "Above the buttresses' heads the engraving carries the centre bay up as a narrower shaft, set off "
                     "with weathered shoulders, to the foot of the bell-cote about 58 ft (17.7 m) up."}
    PX0, PX1 = 3.6, 7.2          # the porch, read through the engraving's camera
    porch = {"name": "the gabled porch before the front, east of its middle, its pointed doorway to Washington Street",
             "box": [PX0, -3.4, PX1, Y0], "storeys": [3.5], "wall": "clapboard",
             "roof": {"kind": "gable", "h": 2.9, "eave": 0.3, "covering": "slate", "ridge": "y"},
             "faces": {"S": {"bays": {"at": [1.8]}, "storeys": [{"kind": "door_pointed", "w": 2.9, "h": 3.4, "sill": 0.0,
                                                                "hood": "arch", "depth": 0.5}]},
                       "W": "blank", "E": "blank", "N": "none"},
             "confidence": "attested", "sources": [PLATE],
             "note": "The porch the engraving draws left of the front's middle: a pale gabled porch with one broad pointed "
                     "doorway, its ridge reaching the sill of the centre window. The engraving lines it as boarding, so "
                     "it is drawn as a painted wooden porch; its depth is reconstructed."}
    chancel = {"name": "the chancel at the south end",
               "box": [3.3, Y0 + L, W - 3.3, Y0 + L + 5.5], "storeys": [EAVE], "wall": "limestone_rubble",
               "water_table": 0.6, "trim": "stone_trim",
               "roof": {"kind": "gable", "h": 5.6, "eave": 0.3, "covering": "slate", "ridge": "y"},
               "faces": {"N": {"bays": {"at": [round(W / 2 - 3.3, 2)]}, "storeys": [{"kind": "pointed", "w": 2.4, "h": 4.3, "sill": 1.6,
                                                                   "hood": "none", "mullion": 0.12, "depth": 0.2}]},
                         "W": "blank", "E": "blank", "S": "none"},
               "confidence": "reconstructed", "sources": [PLATE],
               "note": "The end away from the street is not in the engraving; a chancel lower than the nave is "
                       "reconstructed there, as an Episcopal church of the 1850s and 60s had."}

    def buttress(name, x, y, stages, note):
        return {"name": name, "at": [x, y], "z0": 0.0, "plan": "square", "wall": "limestone_rubble",
                "stages": [{"w": w, "h": h, "cornice_proj": 0.08} for w, h in stages],
                "cap": {"kind": "pyramid", "h": 0.7, "covering": "stone_trim"},
                "confidence": "attested", "sources": [PLATE], "note": note}
    stepped = [(1.15, 5.6), (0.95, 4.2), (0.75, round(head - 9.8 - 0.3, 2))]
    towers = [
        buttress("the buttress on the east of the centre bay", cx - half - 0.35, 0.15, stepped,
                 "A stepped buttress beside the centre bay, set off three times as it rises to the gable's coping, "
                 "as the engraving draws it."),
        buttress("the buttress on the west of the centre bay", cx + half + 0.35, 0.15, stepped,
                 "A stepped buttress beside the centre bay, set off three times as it rises to the gable's coping, "
                 "as the engraving draws it."),
        buttress("the buttress at the front's east corner", 0.0, Y0, [(1.0, 3.6), (0.8, 2.4)],
                 "The low buttress with a gabled cap at the corner of the front, as the engraving draws it."),
        buttress("the buttress at the front's west corner", W, Y0, [(1.0, 3.6), (0.8, 2.4)],
                 "The low buttress with a gabled cap at the corner of the front, as the engraving draws it."),
    ]
    comp = {"confidence": "inferred",
            "fire": {"fate": "survived", "left": "whole", "sources": ["andreas_1885_v2", PLATE],
                     "note": "On the West Side at Peoria Street, a mile west of the burnt district, whose western edge "
                             "was the South Branch; The Land Owner engraved it standing in September 1873."},
            "finish": "plain_trim",   # the dressed stone as one flat colour (T-4629, the site's size)
            "blocks": [nave, bay, cote, porch, chancel, shaft], "towers": towers,
            "chimneys": [{"at": [cx, Y0 + 7.5], "z0": 16.8, "h": 2.1, "w": 0.75, "d": 0.75,
                          "material": "stone_trim", "cap": True, "cap_material": "stone_trim",
                          "confidence": "attested", "sources": [PLATE]}],
            "steps": [{"block": 3, "face": "S", "s0": 0.3, "s1": 3.3, "n": 2, "confidence": "reconstructed"}],
            "note": "Built to The Land Owner's engraving of September 1873, 'Cathedral of Sts. Peter and Paul, cor. W. "
                    "Washington and Peoria Sts.': a Gothic church of rough coursed stone with a very steep front gable, "
                    "no tower, and a gabled stone bell-cote on the gable's apex. Andreas (vol. 2): the Church of the "
                    "Atonement built 'a tasteful house of worship in 1854' on this corner; Bishop Whitehouse took it for "
                    "his cathedral and it 'was enlarged and improved in appearance, until it became one of the finest "
                    "specimens of church architecture in the West'. Heights and the front's width are read off the engraving through a camera fitted to it "
                    "(data/reference_views/cathedral_ss_peter_paul_1871/); the body's length, the Peoria Street side behind the trees and the south end "
                    "are reconstructed (" + LIBERTY + ").",
            "sources": C_SRC}
    fp = [[PX0, -3.4], [PX1, -3.4], [PX1, 0.0], [cx + half, 0.0], [cx + half, Y0], [W, Y0], [W, Y0 + L],
          [W - 3.3, Y0 + L], [W - 3.3, Y0 + L + 5.5], [3.3, Y0 + L + 5.5], [3.3, Y0 + L], [0.0, Y0 + L], [0.0, Y0],
          [PX0, Y0]]
    e0, n0 = -957.05, -407.2      # the frame's origin: the front's east end, turned 180 degrees
    ue, un = utm(e0, n0)
    return {
        "id": "cathedral_ss_peter_paul_1871",
        "name": "Cathedral of SS. Peter and Paul (Episcopal), Washington and Peoria streets",
        "archetype": "landmark_1871",
        "function": {"value": "church", "confidence": "attested", "sources": ["edwards_chicago_directory_1871", "andreas_1885_v2"],
                     "note": "'Cathedral (Bishop's Church), W. Washington, cor. Peoria' (Edwards 1871); the cathedral of the "
                             "Episcopal Diocese of Illinois under Bishop Henry J. Whitehouse (Andreas vol. 2)."},
        "built": {"value": 1854, "confidence": "attested", "sources": ["andreas_1885_v2"],
                  "note": "The Church of the Atonement built it in 1854; the vestry gave it over to Bishop Whitehouse on "
                          "4 March 1861, and it was enlarged as the cathedral in the 1860s (Andreas vol. 2)."},
        "research_note": "CATHEDRAL OF SS. PETER AND PAUL (Protestant Episcopal), built by T-4629 for the 1871 scene in "
                         "place of the generic towered church T-3859 drew from the directory's words. The owner's audit "
                         "of 2026-12-24 found 'a plain stone box with a stretched texture and leaning windows, with no "
                         "tower'. The Land Owner engraved the church in September 1873 (the plate of churches, with St. "
                         "James's as rebuilt): it had no tower at all, but a tall stone bell-cote on the front gable, "
                         "and that is what is built. See docs/RESEARCH/landmarks-1871-4629/README.md.",
        "phases": [{
            "id": "cathedral_1861_1871",
            "documented_range": {"from": "1861-03-04", "to": "1871-12-31", "confidence": "inferred",
                                 "sources": ["andreas_1885_v2", PLATE],
                                 "note": "The bishop's church from 4 March 1861 (Andreas vol. 2); the enlargement is not "
                                         "dated nearer than the 1860s, and the engraving of 1873 is taken to show the church "
                                         "as it stood in 1871. The range ends with the year the 1871 scene covers."},
            "build_note": "Built T-4629 (2026-12-25) on the landmark_1871 archetype from The Land Owner's engraving of "
                          "September 1873.",
            "history": "The Church of the Atonement built this stone church in 1854. Bishop Whitehouse made it his "
                       "cathedral in 1861 and had it enlarged. It had no tower: one bell hung in a stone bell-cote on "
                       "the front gable.",
            "position": {"utm_e": ue, "utm_n": un, "rotation_deg": 180.0,
                         "symbolic_location": "South-east corner of West Washington and Peoria streets, the front to "
                                              "Washington Street.",
                         "confidence": "inferred", "sources": ["edwards_chicago_directory_1871", PLATE, "mitchell_1870_chicago_map"],
                         "note": "'W. Washington, cor. Peoria' (Edwards 1871); the engraving looks at the front and the right-"
                                 "hand side from the street corner, so the church stands on the south-east corner with its "
                                 "front to Washington Street and its side along Peoria Street (the T-3859 research placement "
                                 "agrees). Set on the 1871 plan's building lines: the front wall 6 m back from Washington "
                                 "Street's south line behind its trees, the side 3 m in from Peoria Street's east line; "
                                 "both set-backs are reconstructed. The footprint's origin is local E -957.05 N -407.2 (stepped 1.05 m east and 1.7 m south of the first setting, off the plan's walks on Washington and Peoria streets).",
                         "derivation": NOT_DERIVABLE},
            "footprint": {"polygon": [[r2(x), r2(y)] for x, y in fp], "confidence": "reconstructed",
                          "sources": [PLATE],
                          "note": "The body 13.2 m across by 30.5 m long with the porch before its front and the chancel "
                                  "behind; the engraving gives the proportions of the front only, and the plan's size is "
                                  "reconstructed (" + LIBERTY + ")."},
            "form": {"composition": {"value": comp, "confidence": "inferred", "sources": C_SRC, "note": comp["note"]}},
        }],
    }


# ------------------------------------------------------------------------------------------
# works: shared pieces
# ------------------------------------------------------------------------------------------
def seg(w=1.1, h=2.2, sill=0.9):
    return {"kind": "segment", "w": w, "h": h, "sill": sill, "hood": "none"}


def flat(w=1.2, h=1.8, sill=1.0):
    return {"kind": "flat", "w": w, "h": h, "sill": sill, "hood": "none"}


def bays(length, every=3.2, margin=1.6):
    return {"n": max(1, int((length - 2 * margin) / every)), "margin": margin}


def shop(name, box, storeys, wall, roof, open_faces, src, note, conf="attested", door=None, sash=None):
    """A works building: the same window in every storey of each face in `open_faces` (the others
    stand against a neighbour and are blank), a wagon door in the ground storey of `door`."""
    x0, y0, x1, y1 = box
    faces = {}
    for k in "SNEW":
        if k not in open_faces:
            faces[k] = "blank"
            continue
        length = (x1 - x0) if k in "SN" else (y1 - y0)
        win = sash or (seg() if wall.startswith("brick") else flat())
        st = [dict(win, h=min(win["h"], round(h - win["sill"] - 0.5, 2))) for h in storeys]
        if door == k:
            st[0] = {"kind": "door_flat", "w": 2.8, "h": min(3.2, round(storeys[0] - 0.4, 2)), "sill": 0.0, "hood": "none"}
        faces[k] = {"bays": bays(length), "storeys": st}
    # the sills and lintels: stone on a brick shop, wood on a frame one
    b = {"name": name, "box": [r2(v) for v in box], "storeys": storeys, "wall": wall, "roof": roof, "faces": faces,
         "confidence": conf, "sources": src, "note": note}
    if wall.startswith("brick"):
        b["water_table"] = 0.4
        b["cornice"] = {"kind": "light", "proj": 0.25, "material": "brick_wall" if wall == "brick_red" else "stone_trim"}
    else:
        b["trim"] = "wood_trim"
    return b


def stack(name, at, h, w, src, note, conf="inferred", plan="square", z0=0.0, smoke=None, wall="brick_red"):
    t = {"name": name, "at": [r2(at[0]), r2(at[1])], "z0": z0, "plan": plan, "wall": wall,
         "stages": [{"w": round(w * 1.25, 2), "h": round(min(4.0, h * 0.2), 2), "cornice_proj": 0.1},
                    {"w": w, "h": round(h - min(4.0, h * 0.2), 2), "cornice_proj": 0.15}],
         "cap": {"kind": "flat"}, "confidence": conf, "sources": src, "note": note}
    if smoke:
        t["smoke"] = smoke      # listed by tools/build_landmarks.py (smoke_stacks); the archetype does not draw it
    return t


FLAT = {"kind": "flat", "covering": "tin_dark"}


def low_gable(h, ridge):
    return {"kind": "gable", "h": h, "eave": 0.3, "covering": "tin_dark", "ridge": ridge}


# ------------------------------------------------------------------------------------------
# McCormick's Reaper Works
# ------------------------------------------------------------------------------------------
SB = "sanborn_1868_9_chicago_insurance_map"
TRIB59 = "chicago_tribune_1859_04_06_mccormick_reaper_works"
M_SRC = [SB, TRIB59, "colbert_chamberlin_1871_great_conflagration", "andreas_1885_v2"]
K = 0.1373          # metres to a pixel of the 2 000 px IIIF view of the sheet's inset the plan was read on


def mccormick():
    """Frame: x east along North Water Street from the warehouse's west wall, y north from the dock
    line to the street's south line (70 m). Each building's box is read off sheet 13's inset, whose
    north is at the foot and east at the left: x = (697 - px) * K, y = (py - 30) * K."""
    def bx(px0, px1, py0, py1):
        return [(697 - px1) * K, (py0 - 30) * K, (697 - px0) * K, (py1 - 30) * K]
    ST = 3.6
    # every shop and stack is the town's common cream brick: the sheet says only "brick", and a works'
    # shops were laid in common brick, not pressed face brick
    blocks = [
        shop("the warehouse and paint shop, five storeys of brick, its west half",
             bx(632, 697, 180, 535), [4.0, ST, ST, ST, 3.4], "brick_cream", FLAT, "WNS", [SB, TRIB59],
             "'Ware Ho. and Paint Shop', five storeys, brick, in two halves (sheet 13). The Tribune of 6 April 1859 "
             "calls the 1858 warehouse five storeys of 'Milwaukee brick', so it is drawn in cream brick.", door="N"),
        shop("the warehouse and paint shop, its east half",
             bx(567, 632, 180, 535), [4.0, ST, ST, ST, 3.4], "brick_cream", FLAT, "ENS", [SB, TRIB59],
             "The warehouse's east half (sheet 13); cream 'Milwaukee brick' (Tribune, 6 April 1859).", door="N"),
        shop("a three-storey frame store beside the warehouse",
             bx(522, 567, 182, 385), [3.6, 3.2, 3.0], "boards", FLAT, "ENS", [SB],
             "A frame building of three storeys against the warehouse's east wall (sheet 13, yellow)."),
        shop("a one-storey frame shed on the street",
             bx(443, 567, 478, 535), [3.8], "boards", low_gable(1.4, "x"), "NS", [SB],
             "A one-storey frame shed along North Water Street between the warehouse and the offices (sheet 13).", door="N"),
        shop("the offices, three storeys of brick on North Water Street",
             bx(357, 443, 447, 535), [4.0, 3.6, 3.4], "brick_cream", FLAT, "NWS", [SB],
             "'Offices', three storeys, brick, on the street front (sheet 13).", door="N"),
        shop("the wood shop, three storeys",
             bx(357, 440, 283, 440), [4.0, 3.6, 3.4], "brick_cream", FLAT, "WE", [SB],
             "'Wood Shop', three storeys, brick (sheet 13)."),
        shop("the machine shop, two storeys",
             bx(357, 440, 205, 270), [4.2, 3.6], "brick_cream", FLAT, "WES", [SB],
             "'Mach. Shop', two storeys, brick (sheet 13)."),
        shop("the wood shop on the dock, three and a half storeys",
             bx(357, 440, 30, 195), [4.0, 3.6, 3.4, 2.2], "brick_cream", low_gable(2.4, "y"), "WES", [SB],
             "'Wood Shop', three and a half storeys, brick, its south end on the dock (sheet 13).", door="S"),
        shop("the castings cleaning room, one storey",
             bx(283, 357, 195, 447), [5.4], "brick_cream", low_gable(2.0, "y"), "N", [SB],
             "'Castings Cleaning Room', one storey, brick, between the wood shops and the foundry (sheet 13)."),
        shop("the machine shop and engine room",
             bx(283, 357, 120, 195), [5.4], "brick_cream", low_gable(2.0, "y"), "S", [SB],
             "'Mach. Shop' with the engine room ('Engine 80 H.P.'), one storey, brick (sheet 13).", door="S"),
        shop("the foundry, one storey",
             bx(175, 283, 205, 447), [6.4], "brick_cream", low_gable(2.6, "y"), "N", [SB],
             "'Foundry', one storey, brick (sheet 13)."),
        shop("the blacksmith shop",
             bx(175, 283, 120, 205), [5.4], "brick_cream", low_gable(2.2, "x"), "S", [SB],
             "'Blacksmith', one storey, brick, south of the foundry (sheet 13).", door="S"),
        shop("the frame blacksmith shop along the east side",
             bx(130, 175, 100, 300), [4.2], "boards", low_gable(1.4, "y"), "ES", [SB],
             "A frame blacksmith shop of one storey along the works' east side (sheet 13)."),
        shop("the foundry's small engine house",
             bx(130, 175, 300, 325), [4.2], "brick_cream", FLAT, "E", [SB],
             "'Eng. 10 H.P.' beside the cupolas (sheet 13)."),
        shop("the cupola house, two storeys of brick",
             bx(115, 175, 325, 370), [4.4, 4.0], "brick_cream", FLAT, "E", [SB],
             "The foundry's cupolas in a two-storey brick house on its east side (sheet 13)."),
        shop("the frame foundry at the north-east corner",
             bx(70, 175, 365, 535), [5.0], "boards", low_gable(2.0, "y"), "NE", [SB],
             "'Foundry', frame, one storey, at the corner of the works on North Water Street (sheet 13).", door="N"),
        shop("the one-storey frame sheds along North Water Street",
             bx(175, 357, 447, 535), [3.8], "boards", low_gable(1.6, "x"), "N", [SB],
             "One-storey frame sheds on the street front before the foundry (sheet 13).", door="N"),
    ]
    cx, cy = (697 - 318) * K, (284 - 30) * K
    towers = [
        stack("the works' chimney", (cx, cy), 5.4 + 21.3, 2.2, [SB],
              "'Ch. 70' ab. roof' (sheet 13): the engine's brick chimney, seventy feet above the roof of the castings "
              "cleaning room. On a Sunday the works are still and its fires banked: a thin smoke.",
              conf="attested", smoke={"kind": "coal", "rate": 0.35}, wall="brick_cream"),
        stack("a cupola's stack", ((697 - 150) * K, (338 - 30) * K), 13.5, 1.3, [SB],
              "The stack of one of the foundry's cupolas, rising through the cupola house's roof; its height is "
              "reconstructed.", plan="round", wall="iron_stone"),
        stack("a cupola's stack", ((697 - 150) * K, (358 - 30) * K), 13.5, 1.3, [SB],
              "The stack of the foundry's second cupola; its height is reconstructed.", plan="round", wall="iron_stone"),
        stack("the blacksmith shop's forge chimney", ((697 - 229) * K, (150 - 30) * K + 2.0), 10.5, 1.0, [SB],
              "A forge chimney on the blacksmith shop; reconstructed.", conf="reconstructed", wall="brick_cream"),
        stack("the frame blacksmith shop's forge chimney", ((697 - 152) * K, (200 - 30) * K), 8.5, 0.9, [SB],
              "A forge chimney on the frame blacksmith shop; reconstructed.", conf="reconstructed", wall="brick_cream"),
    ]
    comp = {"confidence": "inferred",
            "fire": {"fate": "burned", "left": "walls", "sources": ["colbert_chamberlin_1871_great_conflagration"],
                     "note": "Burned on Monday 9 October 1871 with everything on the north bank (Colbert & Chamberlin "
                             "list McCormick's Reaper Works among the buildings destroyed, p. 342); photographs of "
                             "the ruin show brick walls standing."},
            "finish": "plain_trim", "blocks": blocks, "towers": towers,
            "note": "McCormick's Reaper Works as sheet 13 of Sanborn's atlas of 1868-9 draws them, building by "
                    "building: the five-storey warehouse and paint shop, the offices on North Water Street, the wood "
                    "and machine shops, the castings cleaning room, the foundries, the blacksmith shops and the chimney "
                    "'70' ab. roof'. The Tribune of 6 April 1859: five buildings 'of from two to five stories each', "
                    "a warehouse of Milwaukee brick built in 1858, a dock of about 300 ft. Storey heights, windows, "
                    "roofs' pitch and the lesser chimneys are reconstructed (" + LIBERTY + ").",
            "sources": M_SRC}
    xs = [0.0, (697 - 70) * K]
    ys = [0.0, (535 - 30) * K]
    fp = [[xs[0], (180 - 30) * K], [(697 - 567) * K, (180 - 30) * K], [(697 - 567) * K, (182 - 30) * K],
          [(697 - 522) * K, (182 - 30) * K], [(697 - 522) * K, (385 - 30) * K], [(697 - 567) * K, (385 - 30) * K],
          [(697 - 567) * K, (478 - 30) * K], [(697 - 443) * K, (478 - 30) * K], [(697 - 443) * K, (447 - 30) * K],
          [(697 - 440) * K, (447 - 30) * K], [(697 - 440) * K, 0.0], [(697 - 357) * K, 0.0],
          [(697 - 357) * K, (120 - 30) * K], [(697 - 175) * K, (120 - 30) * K], [(697 - 175) * K, (100 - 30) * K],
          [(697 - 130) * K, (100 - 30) * K], [(697 - 130) * K, (325 - 30) * K], [(697 - 115) * K, (325 - 30) * K],
          [(697 - 115) * K, (365 - 30) * K], [(697 - 70) * K, (365 - 30) * K], [xs[1], ys[1]], [xs[0], ys[1]]]
    e0, n0 = 1200.24, 234.67
    ue, un = utm(e0, n0)
    return {
        "id": "mccormick_reaper_works_1871",
        "name": "McCormick's Reaper Works, North Water Street",
        "archetype": "landmark_1871",
        "function": {"value": "factory", "confidence": "attested", "sources": [SB, TRIB59],
                     "note": "C. H. McCormick & Bro.'s reaper and mower works: warehouse and paint shop, offices, wood "
                             "shops, machine shops, foundries and blacksmith shops (Sanborn 1868-9, sheet 13)."},
        "built": {"value": 1847, "confidence": "attested", "sources": [TRIB59, "andreas_1885_v2"],
                  "note": "The first building went up in 1846-47 'on the north side of the river, below Rush street "
                          "bridge'; the five-storey warehouse was added in 1858 (Tribune, 6 April 1859)."},
        "research_note": "McCORMICK'S REAPER WORKS, built by T-4629 for the 1871 scene in place of the two plain brick "
                         "sheds T-3859 drew from Colbert & Chamberlin's list of the buildings destroyed. The owner's audit "
                         "of 2026-12-24: 'plain two-storey brick sheds with one or two stacks'. Sheet 13 of Sanborn's "
                         "atlas of 1868-9 draws the works building by building with their storeys and uses, about 160 "
                         "to 250 m east of Rush Street between North Water Street and the river; the works are built "
                         "to it and moved about 100 m east to stand there. See docs/RESEARCH/landmarks-1871-4629/README.md.",
        "phases": [{
            "id": "works_1858_1871",
            "documented_range": {"from": "1858-12-31", "to": "1871-10-09", "confidence": "inferred", "sources": [TRIB59, SB, "colbert_chamberlin_1871_great_conflagration"],
                                 "note": "Five buildings by April 1859, the warehouse of 1858 the last (Tribune); surveyed "
                                         "as built here in 1868-9 (Sanborn); burned 9 October 1871 (Colbert & Chamberlin, "
                                         "p. 342)."},
            "build_note": "Built T-4629 (2026-12-25) on the landmark_1871 archetype from sheet 13 of the 1868-9 Sanborn atlas.",
            "history": "Cyrus McCormick built his reaper factory here below Rush Street bridge in 1847. By 1871 it "
                       "filled the ground between North Water Street and the river: a five-storey warehouse, wood "
                       "and machine shops, foundries and forges. It burned on Monday 9 October.",
            "position": {"utm_e": ue, "utm_n": un, "rotation_deg": 358.99,
                         "symbolic_location": "South side of North Water Street, east of Rush Street bridge, running back to its dock on the river.",
                         "confidence": "inferred", "sources": [SB, TRIB59, "mitchell_1870_chicago_map"],
                         "note": "Sheet 13's inset draws the warehouse's west wall about 161 m east of Rush Street's centre "
                                 "line and the works' east end about 247 m east of it, from North Water Street's south "
                                 "line back about 70 m to the dock. Set by those distances on the 1871 plan's North "
                                 "Water Street (data/context/1871.json), squared to the street; the plan's river bank "
                                 "lies 12 to 27 m south of the works' dock line here, which the sheet draws at the "
                                 "water. The footprint's origin is local E 1200.24 N 234.67 (stepped 1.9 m south of the first setting, off the plan's walk on North Water Street).",
                         "derivation": NOT_DERIVABLE},
            "footprint": {"polygon": [[r2(x), r2(y)] for x, y in fp], "confidence": "inferred", "sources": [SB],
                          "note": "The outline of the works' buildings read off sheet 13's inset at 0.137 m to a pixel of "
                                  "a 2 000 px view (the sheet's scale bar: 150 ft = 666 px at full size)."},
            "form": {"composition": {"value": comp, "confidence": "inferred", "sources": M_SRC, "note": comp["note"]}},
        }],
    }


# ------------------------------------------------------------------------------------------
# the North Chicago Rolling Mill
# ------------------------------------------------------------------------------------------
R_SRC = ["andreas_1885_v2", "edwards_chicago_directory_1871", "mitchell_1870_chicago_map"]


def rolling_mill():
    """Frame: x east, y north from the yard's south-west corner; the river's west bank is at about
    x 180. No plan or picture: every size here is reconstructed on Andreas's account of the works."""
    A = ["andreas_1885_v2"]
    mill_st = [5.2, 2.6]

    def mill(name, box, note, open_faces="SNEW", door="S"):
        b = shop(name, box, mill_st, "boards", low_gable(4.2, "y"), open_faces, A, note, conf="reconstructed",
                 door=door, sash=flat(1.4, 2.0, 1.2))
        return b
    blocks = [
        mill("the rail mill of 1857, rebuilt after the fire of 1866", [72.0, 20.0, 112.0, 128.0],
             "'Captain Eber B. Ward ... built the Chicago Rolling-Mill on the North Branch' in 1857 to re-roll rails; "
             "'during 1866, the mill was destroyed by fire, but was at once re-built' larger (Andreas vol. 2, p. 674). A "
             "long frame mill shed of a storey and a half, the type Sanborn's 1868-9 inset draws for the Union Rolling "
             "Mill; its size is reconstructed."),
        mill("the second mill of 1864", [22.0, 32.0, 58.0, 122.0],
             "'In 1864, an additional mill was built, practically doubling the capacity of the works' (Andreas vol. 2, "
             "p. 674); its size and place are reconstructed."),
        mill("the puddling department", [76.0, 128.0, 108.0, 168.0],
             "'A puddling department had also been added to the original mill' (Andreas vol. 2, p. 674); reconstructed "
             "at the mill's north end.", open_faces="NEW", door="N"),
        shop("a blast furnace's cast house", [114.0, 150.0, 128.0, 170.0], [6.0], "brick_red", low_gable(2.4, "x"), "SW",
             A, "The cast house before a blast furnace; reconstructed.", conf="reconstructed", door="W"),
        shop("the second blast furnace's cast house", [114.0, 176.0, 128.0, 196.0], [6.0], "brick_red", low_gable(2.4, "x"), "NW",
             A, "The cast house before the second blast furnace; reconstructed.", conf="reconstructed", door="W"),
        shop("the blowing-engine and boiler house", [134.0, 108.0, 150.0, 142.0], [7.0], "brick_red", low_gable(2.6, "y"), "SEW",
             A, "The house of the blast furnaces' blowing engines and boilers; reconstructed.", conf="reconstructed", door="S"),
        shop("the office", [8.0, 6.0, 20.0, 16.0], [3.8, 3.4], "brick_red", FLAT, "SNEW",
             A, "The company's office at the yard's gate; reconstructed.", conf="reconstructed", door="S"),
    ]
    towers = []
    for k, v in enumerate((34.0, 50.0, 66.0, 82.0, 98.0, 114.0)):
        towers.append(stack("a heating furnace's stack", (69.0, v), 17.0, 1.3, A,
                            "The stack of one of the rail mill's heating furnaces, along its west side; number, place "
                            "and height are reconstructed.", conf="reconstructed",
                            smoke={"kind": "coal", "rate": 0.25} if k % 2 == 0 else None))
    for k, v in enumerate((46.0, 66.0, 86.0, 106.0)):
        towers.append(stack("a heating furnace's stack", (60.5, v), 16.0, 1.3, A,
                            "The stack of one of the second mill's furnaces, along its east side; reconstructed.",
                            conf="reconstructed", smoke={"kind": "coal", "rate": 0.25} if k % 2 == 1 else None))
    for k, v in enumerate((138.0, 150.0, 162.0)):
        towers.append(stack("a puddling furnace's stack", (73.0, v), 15.0, 1.2, A,
                            "The stack of a puddling furnace; reconstructed.", conf="reconstructed",
                            smoke={"kind": "coal", "rate": 0.25} if k == 1 else None))
    for v in (160.0, 186.0):
        towers.append({"name": "a blast furnace", "at": [136.0, v], "z0": 0.0, "plan": "round", "wall": "limestone_rubble",
                       "stages": [{"w": 8.6, "h": 6.5, "cornice_proj": 0.2}, {"w": 7.0, "h": 8.5, "cornice_proj": 0.2},
                                  {"w": 4.4, "h": 3.4, "cornice_proj": 0.25}],
                       "cap": {"kind": "flat"}, "confidence": "reconstructed", "sources": A,
                       "smoke": {"kind": "coal", "rate": 1.0},
                       "note": "'In 1870, two blast furnaces were added, at a cost of $250,000, for the purpose of supplying "
                               "the works with pig metal' (Andreas vol. 2, p. 674). A blast furnace is never let go out, "
                               "Sunday or not, so both smoke. A masonry stack of the period's size, about 60 ft; "
                               "reconstructed."})
    towers.append(stack("the blast furnaces' chimney", (142.0, 146.0), 34.0, 2.4, A,
                        "The tall draught chimney of the blast furnaces' boilers and hot-blast stoves; reconstructed.",
                        conf="reconstructed", smoke={"kind": "coal", "rate": 0.8}))
    comp = {"confidence": "reconstructed",
            "fire": {"fate": "survived", "left": "whole", "sources": A,
                     "note": "Two miles north-west of the Court House on the North Branch's west bank; the fire of October "
                             "1871 did not cross the North Branch, and the company added a Bessemer plant here in 1872 "
                             "(Andreas vol. 2, p. 674)."},
            "finish": "plain_trim",
            # the blast furnaces' stone, blackened by their own smoke and heat
            "tint": {"rubble_stone": [0.42, 0.38, 0.33]},
            "blocks": blocks, "towers": towers,
            "note": "The North Chicago Rolling Mill as Andreas (vol. 2, pp. 674-675) describes its growth: Captain Ward's "
                    "rail mill of 1857, a second mill in 1864, a puddling department, the mill rebuilt larger after "
                    "the fire of 1866, and two blast furnaces added in 1870. No plan or view of the works before the "
                    "fire was found, so every building's form, size and place in the yard is the period's type, "
                    "reconstructed (" + LIBERTY + "): long frame mill sheds with their furnaces' brick stacks beside them, "
                    "as Sanborn's 1868-9 inset draws the Union Rolling Mill, and two masonry blast furnaces by the dock.",
            "sources": R_SRC}
    fp = [[8.0, 6.0], [20.0, 6.0], [20.0, 16.0], [22.0, 16.0], [22.0, 20.0], [112.0, 20.0], [112.0, 108.0], [150.0, 108.0],
          [150.0, 142.0], [141.0, 142.0], [141.0, 196.0], [114.0, 196.0], [114.0, 168.0], [76.0, 168.0], [76.0, 128.0],
          [58.0, 128.0], [58.0, 122.0], [22.0, 122.0], [22.0, 20.0], [8.0, 20.0]]
    e0, n0 = -1788.0, 2782.0
    ue, un = utm(e0, n0)
    return {
        "id": "north_chicago_rolling_mill_1871",
        "name": "North Chicago Rolling Mill, North Branch at Wabansia Avenue",
        "archetype": "landmark_1871",
        "function": {"value": "mill", "confidence": "attested", "sources": A + ["edwards_chicago_directory_1871"],
                     "note": "The North Chicago Rolling-Mill Company (chartered 1869; O. W. Potter president from 1871): "
                             "iron rails, and pig iron from its own blast furnaces of 1870 (Andreas vol. 2, pp. 674-675)."},
        "built": {"value": 1857, "confidence": "attested", "sources": A,
                  "note": "'Established in 1857, as a private enterprise of Captain Eber B. Ward, of Detroit' (Andreas "
                          "vol. 2, p. 674); rebuilt after the fire of 1866."},
        "research_note": "NORTH CHICAGO ROLLING MILL, built by T-4629 for the 1871 scene in place of the T-3859 massing, "
                         "which stood on the canal's island at Goose Island among house lots ('its spot by the canal's "
                         "island is this project's choice'). The owner's audit of 2026-12-24: 'The rolling mill stands "
                         "among leafy house lots.' The sources put the mills further up the North Branch: Andreas places "
                         "Clybourn's slaughter-house 'south of the Bloomingdale Road and opposite the North Chicago "
                         "Rolling Mills' (vol. 2), and the 1871 directory's Rolling Mill Primary School stood at Ashland "
                         "and Wabansia avenues. The works are moved to the west bank at Wabansia Avenue, on open ground "
                         "in the 1871 plan. No plan or picture of the works before the fire was found; the form is "
                         "reconstructed. See docs/RESEARCH/landmarks-1871-4629/README.md.",
        "phases": [{
            "id": "rolling_mill_1870_1871",
            "documented_range": {"from": "1870-12-31", "to": "1871-12-31", "confidence": "inferred", "sources": A,
                                 "note": "The works with the two blast furnaces of 1870 (Andreas vol. 2, p. 674), before "
                                         "the Bessemer plant of 1872; the range ends with the year the 1871 scene covers."},
            "build_note": "Built T-4629 (2026-12-25) on the landmark_1871 archetype; no plan or picture, the form reconstructed.",
            "history": "Captain Eber Ward of Detroit built a mill here in 1857 to re-roll worn iron rails. In 1865 it "
                       "rolled the first steel rail made in America. By 1871 the company had two mills and two new "
                       "blast furnaces, and the fire did not reach it.",
            "position": {"utm_e": ue, "utm_n": un, "rotation_deg": 0.0,
                         "symbolic_location": "West bank of the North Branch at Wabansia Avenue, east of Ashland Avenue, north of North Avenue.",
                         "confidence": "inferred", "sources": R_SRC,
                         "note": "Andreas: Clybourn's slaughter-house stood on the North Branch's other bank 'south of the "
                                 "Bloomingdale Road and opposite the North Chicago Rolling Mills'; Edwards 1871 lists the "
                                 "Rolling Mill Primary School at 'Ashland av. cor. Wabansia av.' (built in the scene at "
                                 "local E -2433 N 2935). The works are set on the open ground the 1871 plan leaves on the "
                                 "west bank between North Avenue and Clybourn Place, Wabansia Avenue's line through their "
                                 "middle, their dock on the river; the exact ground is reconstructed. The footprint's "
                                 "origin is local E -1788.0 N 2782.0.",
                         "derivation": NOT_DERIVABLE},
            "footprint": {"polygon": [[r2(x), r2(y)] for x, y in fp], "confidence": "reconstructed", "sources": A,
                          "note": "The yard's buildings, reconstructed: two mill sheds, the puddling department, the blast "
                                  "furnaces' houses and the office."},
            "form": {"composition": {"value": comp, "confidence": "reconstructed", "sources": R_SRC, "note": comp["note"]}},
        }],
    }


RECORDS = [cathedral, mccormick, rolling_mill]


def main(check=False):
    stale = []
    for fn in RECORDS:
        rec = fn()
        path = ROOT / "data" / "structures" / f"{rec['id']}.json"
        # tools/resolve_land_tracts.py --build seats `land_owner` on a record whose ground it reaches;
        # that block is its own, kept where it put it (the record's last key)
        have = json.loads(path.read_text()) if path.exists() else {}
        if "land_owner" in have:
            rec = rec | {"land_owner": have["land_owner"]}
        body = json.dumps(rec, indent=1, ensure_ascii=False) + "\n"
        if check:      # by content: resolve_land_tracts.py re-lays a record it reaches in its own indent
            if not path.exists() or have != rec:
                stale.append(rec["id"])
        else:
            path.write_text(body)
            print("wrote", path.relative_to(ROOT))
    if check:
        if stale:
            raise SystemExit("stale: " + ", ".join(stale) + "; run docs/RESEARCH/landmarks-1871-4629/records.py")
        print("landmarks-1871-4629: records as written")


if __name__ == "__main__":
    main(check="--check" in sys.argv[1:])
