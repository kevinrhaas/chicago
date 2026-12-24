#!/usr/bin/env python3
"""T-4194: the 1871 town's markets, cemeteries, skating hall and ship yards.

    python3 docs/RESEARCH/markets-parks-1871-4194/build.py           # print what it would write
    python3 docs/RESEARCH/markets-parks-1871-4194/build.py --write   # write it
    python3 docs/RESEARCH/markets-parks-1871-4194/build.py --probe   # print where each lands

Filed on the owner's word, 2026-12-14 ("File all five groups", the missing 1871 places): the
West Market Hall in the middle of Randolph Street and the Haymarket the street was widened into
(M1, M2), the Couch tomb and the Catholic Cemetery (M3), Washington Skating Park's hall (M5),
and the ship yards and dry dock Edwards lists (M6). It writes:

* data/structures/<id>.json, built by generators/landmark_1871_emit.py: the West Market Hall,
  the Couch tomb, Washington Skating Park Hall and a patch of the Catholic Cemetery's graves;
* the Couch tomb's iron railing and the two ship yards (Doolittle's dry dock on the South
  Branch, Miller Brothers' yard on the North Branch) as research landmarks and their grounds,
  merged in place into data/landmarks/research.json (a record already there is rewritten where
  it stands, a new one added at the end);
* the farmers' wagons standing in the Haymarket, rows `haymarket_stand_1871_*` of
  data/transport/parked/placements.json (the other rows untouched);
* the Catholic Cemetery's graveled walks, a ground in data/landmarks/research.json
  (`catholic_cemetery_walks_1871`), and the arborvitae in its family lots,
  data/context/1871/catholic_cemetery_evergreens_1871.json (drawn by
  tools/lay_1871_street_furniture.py with the parks' trees).

The widened street itself is the emitter's (generators/city_1871_emit.py WIDENED_STREETS); the
Catholic Cemetery's ground, fence and trees are laid with the parks
(docs/RESEARCH/parks-1871-3985/build.py, its T-4194 section); the horse cars part round the
hall in tools/lay_horse_railways_1871.py (ISLANDS). Every reconstructed part is
L-1871-markets-parks-4194.
"""
from __future__ import annotations

import argparse
import copy
import json
import math
import random
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]

ORIGIN_E, ORIGIN_N = 447072.7, 4637395.8   # data/datum.json
TICKET = "T-4194"
LIBERTY = "L-1871-markets-parks-4194"
CATH_LIBERTY = "L-1871-catholic-cemetery-finish-4194"
RESEARCH = ROOT / "data/landmarks/research.json"
PARKED = ROOT / "data/transport/parked/placements.json"
PARKED_PREFIX = "haymarket_stand_1871_"

ANDREAS = "andreas_1885_v2"
EDWARDS = "edwards_chicago_directory_1871"
MITCHELL = "mitchell_1870_chicago_map"
TRIB_SKATE_1862 = "chicago_tribune_1862_11_11_washington_skating_park"
TRIB_SKATE_HOUSE_1863 = "chicago_tribune_1863_10_23_washington_skating_park_house"
TRIB_SKATE_NOTICES = "chicago_tribune_1863_1867_washington_skating_park_notices"
PALMATARY = "palmatary_1857_chicago_view"
FULTON = "chicago_landmarks_fulton_randolph_2015"
OSM_RANDOLPH = "osm_randolph_haymarket_2026"
CPD_COUCH = "chicago_park_district_couch_tomb"
HMDB_COUCH = "hmdb_10664_couch_tomb"
NU_COUCH = "northwestern_hidden_truths_couch_tomb"
BURLEY_COUCH = "commons_burley_couch_tomb_2020"
NPS48 = "nps_preservation_brief_48_grave_markers"
COLBERT = "colbert_chamberlin_1871_great_conflagration"


# --------------------------------------------------------------------------- helpers (T-4166's)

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
    if n == 1:
        return [round(length / 2, 2)]
    step = (length - 2 * margin) / (n - 1)
    return [round(margin + step * i, 2) for i in range(n)]


def position(e, n, rot, where, conf, sources, note, reason):
    return {
        "utm_e": round(ORIGIN_E + e, 3), "utm_n": round(ORIGIN_N + n, 3), "rotation_deg": round(rot % 360.0, 2),
        "symbolic_location": where, "confidence": conf, "sources": sources,
        "note": note + f" The footprint's origin is local E {e:.2f} N {n:.2f}.",
        "derivation": {"method": "not_derivable", "reason": reason},
    }


def record(sid, name, function, built, research_note, phase):
    return {"id": sid, "name": name, "archetype": "landmark_1871", "function": function, "built": built,
            "research_note": research_note, "phases": [phase]}


def blank4():
    return {"N": "blank", "S": "blank", "E": "blank", "W": "blank"}


# --------------------------------------------------------------------------- M1 the West Market Hall

# Randolph Street's crown through the Haymarket (data/context/1871.json, West Randolph Street from
# Desplaines Street west), and the hall's length: the State Street market hall, built in the same
# programme of 1848-50, was eighty feet long and two storeys (the designation report, p. 7); the
# West Market Hall is given that length and a width a third of the widened street's.
RANDOLPH_N = -250.8
HALL_W, HALL_D = 24.4, 12.2
HALL_E0 = -568.0             # its east end 30 m short of Desplaines Street's crown, past the corner
HALL_N0 = RANDOLPH_N - HALL_D / 2


def west_market_hall():
    W, D = HALL_W, HALL_D
    src = [PALMATARY, FULTON, ANDREAS]
    side_up = win("segment", 1.1, 2.4, 0.9, "cornice")
    comp = {
        "confidence": "inferred",
        "fire": {"fate": "survived", "left": "whole", "sources": [FULTON],
                 "note": "West of the river and north of the fire's path: the hall survived the fire and was torn down about a "
                         "year later (the designation report, p. 9)."},
        "blocks": [part("inferred", src,
                        "The market hall standing in the middle of the street: two storeys of red brick under a gabled roof, "
                        "its gable end to the east, as Palmatary's 1857 view draws it (key 19). Its ground storey opens to the "
                        "street in round-arched bays, the market's stalls, as the period's market halls did; its upper storey "
                        "is the public hall (political meetings, the Wide Awakes in 1860, the evening schools of 1856). The "
                        f"length is the State Street hall's eighty feet; width, bays and colour are reconstructed ({LIBERTY}).",
                        name="the market hall", box=[0.0, 0.0, W, D], storeys=[4.6, 4.2], wall="brick_red",
                        water_table=0.4, belts=[1],
                        cornice={"kind": "light", "proj": 0.4, "material": "wood_trim"},
                        roof={"kind": "gable", "h": 3.6, "eave": 0.45, "covering": "shingle", "ridge": "x"},
                        faces={
                            "N": face({"at": even(8, W, 1.7)}, [win("round", 1.9, 3.3, 0.3, "arch"), side_up]),
                            "S": face({"at": even(8, W, 1.7)}, [win("round", 1.9, 3.3, 0.3, "arch"), side_up]),
                            "E": face({"at": even(3, D, 2.4)}, [win("round", 1.6, 3.1, 0.5, "arch"), win("round", 1.2, 2.6, 0.9, "arch")],
                                      override=[{"bays": [1], "storeys": [0], "kind": "door_round", "w": 2.6, "h": 3.8, "sill": 0.0}]),
                            "W": face({"at": even(3, D, 2.4)}, [win("segment", 1.2, 2.4, 0.9, "cornice"), side_up],
                                      override=[{"bays": [1], "storeys": [0], "kind": "door_flat", "w": 1.4, "h": 2.8, "sill": 0.0}]),
                        })],
        "towers": [part("inferred", [PALMATARY, FULTON],
                        "The bell tower over the east end, a square belfry on the ridge under a small dome with a finial, as "
                        "Palmatary draws it; its size is read against the hall in that view and reconstructed.",
                        name="the bell tower", at=[W - 2.4, D / 2], z0=8.8, plan="square", wall="clapboard",
                        stages=[{"w": 3.0, "h": 4.0},
                                {"w": 2.6, "h": 2.6, "openings": {"kind": "round", "w": 0.9, "h": 1.7, "sill": 0.5, "louvre": True},
                                 "cornice_proj": 0.25}],
                        cap={"kind": "dome", "h": 2.0, "covering": "tin"}, finial=1.0)],
        "steps": [part("reconstructed", src, "A step up to the east doors (reconstructed).", block=0, face="E", s0=4.5, s1=7.7, n=1)],
        "note": "The West Market Hall in the middle of the widened Randolph Street, as Palmatary's view of 1857 draws it "
                "(two storeys, gable to the east, a bell tower) and the city's designation report describes it.",
        "sources": src,
    }
    pos = position(HALL_E0, HALL_N0, 0.0, "In the middle of West Randolph Street, west of Desplaines Street.", "attested",
                   [FULTON, ANDREAS, PALMATARY],
                   "Built 'in the middle of Randolph Street west of Desplaines Street', the street widened for it (the "
                   "designation report, pp. 4, 8); 'West Market-Hall, on West Randolph Street, between Desplaines and Union "
                   "streets' (Andreas vol. 2, the evening schools). Set on the widened street's crown, its east end a little "
                   "west of the Desplaines Street corner, as Palmatary draws it just past the corner.",
                   "Set on the 1871 plan's Randolph Street line; no survey of the hall's place is known.")
    phase = {
        "id": "market_hall_1850_1871",
        "documented_range": {"from": "1850-01-01", "to": "1871-10-09", "confidence": "attested", "sources": [FULTON],
                             "note": "Built in 1850; the scene's phase ends with the fire, which it survived."},
        "build_note": "Built T-4194 (2026-12-18) on the landmark_1871 archetype from Palmatary's 1857 view and the texts.",
        "history": "The West Side's market house stood in the middle of Randolph Street, the street widened round it into "
                   "the Haymarket, where farmers sold hay and produce from their wagons. Its upper hall held meetings and the "
                   "first evening schools; the Second Precinct's police kept the west end.",
        "position": pos,
        "footprint": {"polygon": [[0, 0], [W, 0], [W, D], [0, D]], "confidence": "reconstructed", "sources": [FULTON, PALMATARY],
                      "note": f"{W} m long (the State Street hall's eighty feet) by {D} m, reconstructed ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "west_market_hall_1871", "West Market Hall, Randolph Street",
        {"value": "market_hall", "confidence": "attested", "sources": [FULTON, ANDREAS],
         "note": "A city market hall, its upper storey a public hall; the Second Precinct Station at its west end (Andreas vol. 2, police)."},
        {"value": 1850, "confidence": "attested", "sources": [FULTON], "note": "Built in 1850 (the designation report, p. 8)."},
        "WEST MARKET HALL, built by T-4194 for the 1871 scene. The city built four market halls in 1848-50; the West "
        "Market Hall stood in the middle of Randolph Street west of Desplaines Street, where the street was widened for it "
        "from Desplaines to Halsted, and by an 1860 ordinance that widened street became the city's hay market, the "
        "Haymarket (City of Chicago, Fulton-Randolph Market District designation report, 2015, pp. 4, 8-9). Andreas puts "
        "the Second Precinct Station 'at the west end of West Market Hall, Randolph Street' and the city's first evening "
        "schools in it in 1856. Palmatary's 1857 view draws it (key 19): two storeys of brick, its gable to the east and a "
        "bell tower. It survived the fire and was torn down about a year after.",
        phase)


# --------------------------------------------------------------------------- M2 the city weigher's hay scales

# The Council moved the hay market to West Randolph Street between Desplaines and Halsted in August
# 1868, "the present city weigher's scales and building" with it, the scales "located on the site of
# the present scales near Union street" (Proceedings 1868-69, 24 August 1868, pp. 182-183); in May 1871
# the market was still there and the City Weigher had weighed 33,740 loads in the year (Proceedings
# 1870-71, 15 May 1871). The weigher furnished his own scales and office building, $660 the lot
# (Proceedings 1869-70, 4 April 1870). Drawn just west of Union Street, on the market ground between
# the north row of wagons and the horse cars' north track: a wagon platform eight feet by fourteen on
# the north row's line and a small frame scale house on its south side.
PROC68 = "chicago_common_council_proceedings_1868_69"
PROC69 = "chicago_common_council_proceedings_1869_70"
PROC70 = "chicago_common_council_proceedings_1870_71"
PROC71 = "chicago_common_council_proceedings_1871_72"
SCALE_L, SCALE_W = 4.27, 2.44          # the platform, fourteen feet by eight
SCALE_HOUSE = (2.44, 1.83)             # the scale house, eight feet by six
SCALES_E0 = -633.2                     # 6 m west of Union Street's west kerb line
SCALES_N0 = RANDOLPH_N + 3.3           # the house's south wall 1.1 m clear of the north track's car


def hay_scales():
    L, W = SCALE_L, SCALE_W
    hw, hd = SCALE_HOUSE
    hx0 = round((L - hw) / 2, 2)
    py0 = round(hd + 0.17, 2)
    py1 = round(py0 + W, 2)
    src = [PROC68, PROC69, PROC70]
    comp = {
        "confidence": "inferred",
        "fire": {"fate": "survived", "left": "whole", "sources": [FULTON],
                 "note": "West of the river, beside the West Market Hall, which the fire did not reach (the designation report, p. 9)."},
        "blocks": [part("reconstructed", [PROC69],
                        "The city weigher's office, the 'office building' he furnished at his own cost with his scales "
                        "($660 the lot, the City Weigher's letter of 15 March 1870): a one-room frame house with the scale's beam "
                        "inside, a window onto the platform and a door to the east. Its size, its boards and roof are "
                        f"reconstructed ({LIBERTY}).",
                        name="the scale house", box=[hx0, 0.0, round(hx0 + hw, 2), hd], storeys=[2.4], wall="clapboard_bare",
                        roof={"kind": "gable", "h": 0.7, "eave": 0.25, "covering": "shingle", "ridge": "x"},
                        faces={"N": face({"at": [round(hw / 2, 2)]}, [win("flat", 0.7, 0.8, 1.0)]),
                               "E": face({"at": [round(hd / 2, 2)]}, [win("door_flat", 0.8, 2.0, 0.0)]),
                               "S": "blank", "W": "blank"})],
        "timbers": [part("reconstructed", src + [PROC71],
                         "The wagon platform of the city weigher's hay scales, where a load was weighed on its wagon and the "
                         "wagon weighed again empty (the hay ordinance of 1872): fourteen feet by eight, planked, on the north "
                         f"row's line; its size and its planking are reconstructed ({LIBERTY}).",
                         box=[0.0, py0, L, py1], z=[0.0, 0.1], material="plank"),
                    part("reconstructed", src, "The platform's curb, a timber along each long side (reconstructed).",
                         box=[0.0, py0 - 0.15, L, py0], z=[0.0, 0.14]),
                    part("reconstructed", src, "The platform's curb, a timber along each long side (reconstructed).",
                         box=[0.0, py1, L, py1 + 0.15], z=[0.0, 0.14])],
        "note": "The city weigher's hay scales in the Haymarket: a wagon platform and a small frame scale house, set near "
                "Union Street by the Council's order of 24 August 1868 and still weighing the market's loads in May 1871.",
        "sources": src,
    }
    pos = position(SCALES_E0, SCALES_N0, 0.0, "In the Haymarket on West Randolph Street, just west of Union Street.", "inferred",
                   [PROC68, PROC70],
                   "The Council's order of 24 August 1868 put the city weigher's scales and building 'on the site of the present "
                   "scales near Union street' when the hay market moved to West Randolph Street (Proceedings 1868-69, pp. "
                   "182-183); the market and its weighing were still there in May 1871 (Proceedings 1870-71). Which side of Union "
                   "Street and of the crown they stood on is not known; set just west of the corner on the north row's line.",
                   "The order says only 'near Union street'; no plan of the scales is known.")
    phase = {
        "id": "hay_scales_1868_1871",
        "documented_range": {"from": "1868-08-24", "to": "1871-10-09", "confidence": "inferred", "sources": [PROC68, PROC70, PROC71],
                             "note": "Moved here by the order of 24 August 1868, and still weighing on West Randolph Street in May 1871. "
                                     "The hay market's lease at Desplaines and Sebor streets was ordered in July 1871 and it stood there "
                                     "by October 1872; no meeting before the fire says it had moved, so the scales stand in the 1871 scene "
                                     f"(inferred, {LIBERTY})."},
        "build_note": "Built T-4194 (2026-12-19) on the landmark_1871 archetype from the Council's proceedings.",
        "history": "When the hay market came to West Randolph Street in 1868 the city weigher's scales came with it, set near "
                   "Union Street. Every load sold was weighed on its wagon, the wagon weighed again empty and the weigher's "
                   "certificate given; 33,740 loads were weighed in the year to May 1871.",
        "position": pos,
        "footprint": {"polygon": [[0, 0], [L, 0], [L, py1 + 0.15], [0, py1 + 0.15]], "confidence": "reconstructed",
                      "sources": [PROC68], "note": f"The platform and the house beside it, reconstructed ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "haymarket_hay_scales_1871", "The city weigher's hay scales, Haymarket",
        {"value": "small_utility_building", "confidence": "attested", "sources": [PROC68, PROC69],
         "note": "The city weigher's scales and his office building (Proceedings 1868-69, 1869-70)."},
        {"value": 1868, "confidence": "inferred", "sources": [PROC68],
         "note": "Set here when the hay market moved to West Randolph Street (order of 24 August 1868)."},
        "HAYMARKET HAY SCALES, built by T-4194 for the 1871 scene. On 24 August 1868 the Common Council moved the hay "
        "market from Market Street to West Randolph Street between Desplaines and Halsted streets, 'and that the present "
        "city weigher's scales and building be removed to the last named place, and the city weigher's scales be located "
        "on the site of the present scales near Union street' (Proceedings 1868-69, pp. 182-183). The weigher furnished his "
        "own scales and office building, $660 in all (his letter of 15 March 1870, Proceedings 1869-70). In May 1871 the "
        "Committee on Markets found the market still on West Randolph Street and 33,740 loads weighed in the year "
        "(Proceedings 1870-71); a new ground at Desplaines and Sebor streets was being leased that July. The platform and "
        "house are drawn at the common size of a wagon scale; their size, form and exact place are reconstructed.",
        phase)


# --------------------------------------------------------------------------- M3 the Couch tomb

COUCH_C = (549.2, 2933.2)      # HMDB's marker and Atlas Obscura's point, on Stockton Drive's axis
COUCH_W, COUCH_D = 5.2, 6.0


def couch_tomb():
    W, D = COUCH_W, COUCH_D
    e0, n0 = COUCH_C[0] - W / 2, COUCH_C[1] - D / 2
    src = [NU_COUCH, HMDB_COUCH, CPD_COUCH]
    stone = "limestone"
    comp = {
        "confidence": "inferred",
        "fire": {"fate": "survived", "left": "whole", "sources": [CPD_COUCH, COLBERT],
                 "note": "The fire passed over the cemetery; the stone tomb stands today."},
        "blocks": [
            part("inferred", src, "The tomb's footing course of grey limestone, a little proud of its walls, as the photographs show it.",
                 name="the footing", box=[-0.25, -0.25, W + 0.25, D + 0.25], storeys=[0.45], wall=stone,
                 roof={"kind": "flat", "covering": "stone_trim"}, faces=blank4()),
            part("inferred", src,
                 "The vault: a block of coursed grey limestone some fifty tons in all, its front to the north (toward today's "
                 "LaSalle Drive) under a projecting entablature, as today's photographs show it, unchanged since 1858; its "
                 f"size is read from them and reconstructed ({LIBERTY}).",
                 name="the vault", box=[0.0, 0.0, W, D], z0=0.45, storeys=[2.85], wall=stone,
                 cornice={"kind": "stone", "proj": 0.32}, roof={"kind": "flat", "covering": "stone_trim"}, faces=blank4()),
            part("inferred", src + [BURLEY_COUCH],
                 "The attic block over the entablature, plain-faced with no cornice of its own, bearing the family's name "
                 "in a sunk panel on its front (the lettered board below), as today's photographs show it.",
                 name="the attic", box=[0.6, 0.8, W - 0.6, D - 0.8], z0=3.38, storeys=[0.8], wall=stone,
                 roof={"kind": "flat", "covering": "stone_trim"}, faces=blank4()),
        ],
        "face_boxes": [
            part("inferred", src, "The iron door in the middle of the front.", block=1, face="N", at=[W / 2], w=1.1,
                 z0=0.0, z1=2.15, d0=0.0, d1=0.05, material="iron"),
            part("inferred", src, "The pilasters either side of the door.", block=1, face="N", at=[W / 2 - 0.85, W / 2 + 0.85], w=0.36,
                 z0=0.0, z1=2.75, d0=0.0, d1=0.12, material="stone_trim"),
            part("inferred", src, "The lintel over the door between the pilasters.", block=1, face="N", s0=W / 2 - 1.03, s1=W / 2 + 1.03,
                 z0=2.15, z1=2.42, d0=0.0, d1=0.1, material="stone_trim"),
            part("inferred", src, "The two blank marble tablets flanking the door.", block=1, face="N", at=[0.85, W - 0.85], w=0.78,
                 z0=0.75, z1=2.05, d0=0.0, d1=0.06, material="marble_stone"),
            part("inferred", src, "The hoods over the tablets.", block=1, face="N", at=[0.85, W - 0.85], w=1.0,
                 z0=2.05, z1=2.2, d0=0.0, d1=0.16, material="stone_trim"),
        ],
        # the family's name on the attic block (tools/paint_landmark_sheets.py, data/landmarks/sheets/couch_tomb_1871.json)
        "sheet": "couch_tomb_1871",
        "lettered": [
            part("attested", [BURLEY_COUCH, NU_COUCH, HMDB_COUCH],
                 "'COUCH', raised capitals without serifs in a sunk panel with round ends, centred on the front of the attic "
                 "block, as today's photographs show it (Burley's of 2020, the close one 2020-9474). The panel's size is "
                 "read from them against the tomb and the face stands in for the carver's letters; that the name was cut in "
                 "1858 is reconstructed, no source read dating it (L-1871-couch-lettering-4194).",
                 board="couch", block=2, face="N", s0=(W - 1.2) / 2 - 0.9, s1=(W - 1.2) / 2 + 0.9,
                 z=[3.58, 3.98], d=0.03),
        ],
        "note": "The Couch family's tomb, read from today's photographs of it (Northwestern's Hidden Truths; HMDB): it has "
                "not changed since 1858 but for the iron fence, which is a replica.",
        "sources": src,
    }
    pos = position(e0, n0, 0.0, "In the old City Cemetery, today's Lincoln Park south of LaSalle Drive.", "attested",
                   [HMDB_COUCH, CPD_COUCH],
                   "Where it stands today: south of North LaSalle Drive on the axis of North Stockton Drive (Chicago Park "
                   "District), at the HMDB marker's point; the tomb was never moved.",
                   "A standing building's place today, carried to the scene's datum; the tomb has not moved since 1858.")
    phase = {
        "id": "tomb_1858_1871",
        "documented_range": {"from": "1858-01-01", "to": "1871-10-09", "confidence": "attested", "sources": [CPD_COUCH],
                             "note": "Built in 1858; it stands today. The scene's phase ends with the fire."},
        "build_note": "Built T-4194 (2026-12-18) on the landmark_1871 archetype from today's photographs of the tomb.",
        "history": "Ira Couch, keeper of the Tremont House, built this stone vault for his family in the City Cemetery in "
                   "1858. When the city emptied the cemetery for Lincoln Park the tomb stayed, and it stands there still.",
        "position": pos,
        "footprint": {"polygon": [[-0.25, -0.25], [W + 0.25, -0.25], [W + 0.25, D + 0.25], [-0.25, D + 0.25]],
                      "confidence": "reconstructed", "sources": src,
                      "note": f"{W} m across its front by {D} m, read from the photographs; reconstructed ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "couch_tomb_1871", "The Couch tomb, City Cemetery",
        {"value": "monument", "confidence": "attested", "sources": [CPD_COUCH], "note": "The family vault of Ira Couch, a tomb (the schema has no tomb function; monument is the nearest)."},
        {"value": 1858, "confidence": "attested", "sources": [CPD_COUCH], "note": "Built in 1858 (Chicago Park District)."},
        "THE COUCH TOMB, built by T-4194 for the 1871 scene. Ira Couch's family vault, built in 1858 to the design of John "
        "M. Van Osdel, of stone weighing some fifty tons (Chicago Park District), the only family tomb left where the City "
        "Cemetery was. It stands south of North LaSalle Drive on the axis of North Stockton Drive. Its form is read from "
        "today's photographs: a vault of coursed grey limestone, an iron door between pilasters, two blank marble tablets "
        "under hoods, a projecting entablature and an attic block with the family's name, COUCH, in raised letters in a sunk "
        "panel; the iron fence round it today is a replica.",
        phase)


def couch_railing():
    """The low iron railing round the tomb: four sides apart, so none touches the tomb's footprint."""
    cx, cy = COUCH_C
    hx, hz = COUCH_W / 2 + 1.55, COUCH_D / 2 + 1.55
    gate = 0.75
    iron = {"post_m": 1.25, "post": [0.06, 1.05], "boards": [[0.15, 0.05], [0.95, 0.05]], "board_t": 0.04, "mat": "iron_dark"}
    sides = [("north", [[(-gate, hz), (-hx, hz)], [(gate, hz), (hx, hz)]]),
             ("south", [[(-hx, -hz), (hx, -hz)]]),
             ("west", [[(-hx, -hz + 0.1), (-hx, hz - 0.1)]]),
             ("east", [[(hx, -hz + 0.1), (hx, hz - 0.1)]])]
    out = []
    for side, lines in sides:
        xs = [p[0] for L in lines for p in L]; zs = [p[1] for L in lines for p in L]
        mx, mz = (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2
        out.append({
            "id": f"couch_tomb_railing_{side}_1871", "name": f"The Couch tomb's iron railing, {side} side",
            "kind": "massing", "kind_words": "A tomb's iron railing",
            "years": ["1871"], "ticket": TICKET, "liberty": LIBERTY,
            "at": {"local": [round(cx + mx, 2), round(cy + mz, 2)], "bearing": 0.0,
                   "basis": "round the Couch tomb, a step and a half out from its footing, the gate in the middle of its front"},
            "where": "round the Couch tomb in the old City Cemetery",
            "form": {"rail_fences": [{"line": [[round(p[0] - mx, 2), round(p[1] - mz, 2)] for p in L], **iron} for L in lines]},
            "sources": [{"id": NU_COUCH, "locator": "the photograph of the tomb's front: the low iron fence round it, today a replica of the original lost in 1911-29"},
                        {"id": HMDB_COUCH, "locator": "the photographs of the tomb and its fence"}],
            "grade": "documented", "position_grade": "inferred", "form_grade": "reconstructed",
            "form_note": "A low iron railing round the tomb, as the replica of the original stands today; its posts, rails and "
                         f"height are this project's ({LIBERTY}).",
        })
    return out


# --------------------------------------------------------------------------- M3 the Catholic Cemetery's graves

# A patch of the old Catholic Cemetery's graves by its Dearborn Street front (the ground itself is
# laid as a park: docs/RESEARCH/parks-1871-3985/build.py). T-4194 (graves, 2026-12-19, "finish the
# grave markers"): laid out as the cemetery's own plat of 1845 lays its ground (Bannos, Hidden
# Truths, reading the Archdiocese's plat): square lots twenty feet on a side in columns, the alleys
# between the columns running north and south, six feet wide in the south half. Each lot holds a
# family's graves in two tiers, heads to the west with their markers; Pinkerton (1878, of 1857) saw
# "the cross, in every manner of design, somber with black paint or bright with fanciful colors, or
# still white in chiseled marble", on monuments and modest graves alike, among mounds, headstones
# and foot-stones. In October 1871 the ground was still a burial ground (the Tribune, 8 December 1872:
# its "thirty acres" to be platted "another year"). T-4477: on 3 August 1873 the Tribune describes
# proposed housing here and exhumations in the separate City Cemetery. On 15 August 1876 it reports
# removals here. Burials stopped in 1866 and some families moved their dead to Calvary from 1860.
CATH_E0, CATH_N0 = 686.0, 2462.0
CATH_W, CATH_D = 42.0, 64.0
LOT, ALLEY = 6.1, 1.83        # twenty-foot lots, six-foot alleys (the 1845 plat, Bannos)
# T-4194 (the cemetery's finish, 2026-12-19): the alleys between the columns are graveled walks
# (Pinkerton 1878, p. 84: a foot-stone "fell from the elevation of the graded mound with a sharp
# crash upon the graveled walk below"), and the middle one of the patch's four is a ten-foot
# thoroughfare, as the plat has ten-foot main thoroughfares (Bannos). Where the plat runs its
# thoroughfares south of Burton Place is not known, so this one's place is reconstructed.
THOROUGHFARE = 3.05
CATH_GAPS = (ALLEY, ALLEY, THOROUGHFARE, ALLEY)   # west to east, between the five columns of lots
CATH_WALK_KIND = "gravel_walk"
PINKERTON = "pinkerton_1878_criminal_reminiscences"
NU_CATH = "northwestern_hidden_truths_catholic_cemetery"
# T-4194: Pinkerton hid "within a heavy clump of arbor vita ornamenting a family lot" (p. 80) and ran
# past "clumps of evergreens" (p. 85). Some families' lots keep a clump of American arborvitae, grown
# in a grave's room the lot had left empty; which lots, how many plants and their size are
# reconstructed. Written for tools/lay_1871_street_furniture.py, which draws them with the parks' trees.
CATH_EVERGREENS = ROOT / "data/context/1871/catholic_cemetery_evergreens_1871.json"

#: a lot's means -> weights of each grave's marker: (none, wooden cross, pine head-board, headstone,
#: marble cross). Reconstructed (L-1871-markets-parks-4194): Pinkerton has crosses everywhere,
#: Colbert and Chamberlin a pine head-board "usually" at the head of a grave in the City Cemetery
#: beside it; a wooden marker of the 1840s and 50s was often gone by 1871, so many mounds are bare.
CATH_MARKS = {0: (0.34, 0.44, 0.14, 0.06, 0.02), 1: (0.26, 0.38, 0.06, 0.20, 0.10), 2: (0.16, 0.22, 0.0, 0.34, 0.28)}
CATH_PAINT = (("black", 0.5), ("white", 0.16), ("blue", 0.12), ("red", 0.08), ("bare", 0.14))


evergreens = []      # [e, n, scale] of each arborvitae, filled by catholic_graves()


def catholic_walks():
    """The patch's graveled walks: the alleys between its columns of lots and the ten-foot thoroughfare."""
    polys, x = [], 1.0
    for g in CATH_GAPS:
        x += LOT
        e0, e1 = CATH_E0 + x, CATH_E0 + x + g
        n0, n1 = CATH_N0 + 0.3, CATH_N0 + CATH_D - 0.3
        polys.append({"kind": CATH_WALK_KIND, "pts": [[round(e0, 2), round(n0, 2)], [round(e1, 2), round(n0, 2)],
                                                      [round(e1, 2), round(n1, 2)], [round(e0, 2), round(n1, 2)]]})
        x += g
    src = [{"id": PINKERTON, "locator": "p. 84: a small foot-stone 'fell from the elevation of the graded mound with a sharp "
                                        "crash upon the graveled walk below' (of 1857)"},
           {"id": NU_CATH, "locator": "cath_cem_main.html: the 1845 plat's twenty-foot square lots, the north-south alleys "
                                      "between them five and six feet wide, and its ten-foot main thoroughfares (text only)"}]
    return {"id": "catholic_cemetery_walks_1871", "name": "The Catholic Cemetery's graveled walks", "years": ["1871"],
            "kind": CATH_WALK_KIND, "polys": polys,
            "where": "between the columns of family lots in the patch of graves by the Dearborn Street front",
            "surface": "gravel, raked between the lots' grass",
            "says": "The graveled walks between the family lots of the old Catholic Cemetery: six-foot alleys between the "
                    "columns of twenty-foot lots, and a ten-foot thoroughfare.",
            "grade": "documented", "position_grade": "reconstructed", "surface_grade": "inferred",
            "placed_by": "between the patch's columns of lots (catholic_cemetery_1871): the alleys six feet wide as in the "
                         "plat's south half, the middle one ten feet as its main thoroughfares are",
            "sources": src,
            "note": "Pinkerton names the graveled walk (of 1857); Bannos's reading of the 1845 plat gives the alleys' and "
                    "thoroughfares' widths. Where the plat's walks ran south of Burton Place is not known: these follow the "
                    f"patch's own lots, and which one is the thoroughfare is this project's ({CATH_LIBERTY}).",
            "ticket": TICKET, "liberty": CATH_LIBERTY}


def _pick(rng, pairs):
    r = rng.random()
    for v, w in pairs:
        r -= w
        if r < 0:
            return v
    return pairs[-1][0]


def catholic_graves():
    rng = random.Random(4194)
    blocks = []
    mounds = markers = crosses = lots_empty = 0
    say_mound = ("A grave's graded mound in the old Catholic Cemetery (Pinkerton 1878, p. 84: 'the graded mound'), "
                 "grass-grown, burials stopped in 1866 (Bannos, Hidden Truths); the lot, the row and which graves are "
                 "already taken up to Calvary are reconstructed.")
    say = {
        "wood": ("A painted wooden cross at a grave's head: Pinkerton (1878, p. 75) saw 'the cross, in every manner of design, "
                 "somber with black paint or bright with fanciful colors' on the most modest graves of this cemetery; its "
                 "design, size, paint, lean and place are reconstructed."),
        "board": ("A painted pine head-board at a grave's head, the poor family's marker (Colbert and Chamberlin, p. 267, "
                  "of the City Cemetery beside it); its shape, size and place are reconstructed."),
        "tablet": ("A headstone, a tablet set in the ground (Pinkerton 1878, p. 85: 'Mounds, headstones'; NPS Preservation "
                   "Brief 48, pp. 2-3, the period's common marker); its shape, size, stone, lean and place are reconstructed."),
        "stone": ("A white marble cross on its stepped base (Pinkerton 1878, p. 75: the cross 'still white in chiseled "
                  "marble'); its design, size and place are reconstructed."),
        "foot": ("A small foot-stone at a grave's foot (Pinkerton 1878, p. 84: 'a small foot-stone, which fell from the "
                 "elevation of the graded mound'); its size and place are reconstructed."),
        "monument": ("A family's monument at the head of its lot, a cross on a lettered pedestal (Pinkerton 1878, p. 75: "
                     "the cross 'upon the great cenotaph or monument'); which lot has one, its design and size are reconstructed."),
        "obelisk": ("A family's obelisk on its stacked bases at the head of its lot (NPS Preservation Brief 48, p. 2); which "
                    "lot has one, its size and its stone are reconstructed."),
    }

    def add_marker(kind, x0, ym, wd, deep, h, wall, mk, note, srcs):
        nonlocal markers
        markers += 1
        mk = dict(mk, kind=kind, front="W", seed=markers % 13)
        blocks.append({"name": f"marker {markers}", "box": [round(x0, 2), round(ym - wd / 2, 2), round(x0 + deep, 2), round(ym + wd / 2, 2)],
                       "storeys": [round(h, 2)], "wall": wall, "roof": {"kind": "flat", "covering": "stone_trim"},
                       "faces": blank4(), "confidence": "reconstructed", "sources": srcs, "note": note, "marker": mk})

    cols = [1.0]
    for g in CATH_GAPS:
        cols.append(cols[-1] + LOT + g)
    assert cols[-1] + LOT <= CATH_W - 1.0, "the lots overrun the patch"
    nrow = int((CATH_D - 2.0) // LOT)
    ev_rng = random.Random(41941)            # the evergreens' own draw, so the graves' stay as they were
    evergreens.clear()
    for c, lx in enumerate(cols):
        for r in range(nrow):
            ly = 1.0 + r * LOT
            if rng.random() < 0.16:          # a family has taken its dead up to Calvary
                lots_empty += 1
                continue
            means = _pick(rng, ((0, 0.45), (1, 0.4), (2, 0.15)))
            fill = rng.uniform(0.6, 1.0)
            planted = means >= 1 and ev_rng.random() < 0.3   # a family that kept up its lot planted arborvitae
            monument = means == 2 and rng.random() < 0.8
            if monument:                     # at the head of the lot, its west tier's middle left for it
                mk_kind = "cross" if rng.random() < 0.7 else "obelisk"
                if mk_kind == "cross":
                    crosses += 1
                    add_marker("cross", lx + 0.7 - 0.36, ly + LOT / 2, 0.72, 0.72, rng.uniform(2.4, 3.2), "marble",
                               {"style": "monument"}, say["monument"], [PINKERTON, NU_CATH])
                else:
                    add_marker("obelisk", lx + 0.7 - 0.31, ly + LOT / 2, 0.62, 0.62, rng.uniform(2.3, 3.0), "limestone",
                               {}, say["obelisk"], [NPS48, NU_CATH])
            for tier in (0, 1):
                for j in range(4):
                    if monument and tier == 0 and j in (1, 2):
                        continue
                    if rng.random() > fill:
                        if planted:              # the grave's room left empty: a clump of arborvitae in it
                            planted = False
                            sx, sy = lx + 0.62 + tier * 3.05 + 0.925, ly + 0.36 + j * 1.45 + 0.425
                            for k in range(ev_rng.choice((1, 2, 2, 3))):
                                ox = (k - 0.5) * 0.7 if k < 2 else 0.0
                                oy = 0.0 if k < 2 else ev_rng.choice((-0.35, 0.35))
                                evergreens.append([round(CATH_E0 + sx + ox + ev_rng.uniform(-0.08, 0.08), 2),
                                                   round(CATH_N0 + sy + oy + ev_rng.uniform(-0.08, 0.08), 2),
                                                   round(ev_rng.uniform(0.85, 1.15), 2)])
                        continue
                    gx = lx + 0.62 + tier * 3.05 + rng.uniform(-0.08, 0.08)
                    y = ly + 0.36 + j * 1.45 + rng.uniform(-0.06, 0.06)
                    mounds += 1
                    blocks.append({"name": f"grave {mounds}", "box": [round(gx, 2), round(y, 2), round(gx + 1.85, 2), round(y + 0.85, 2)],
                                   "storeys": [0.15], "wall": "sod", "roof": {"kind": "hip", "h": 0.16, "eave": 0.05, "covering": "sod"},
                                   "faces": blank4(), "confidence": "reconstructed", "sources": [PINKERTON, NU_CATH, ANDREAS],
                                   "note": say_mound})
                    pick = _pick(rng, list(zip(("none", "wood", "board", "tablet", "stone"), CATH_MARKS[means])))
                    if pick == "none":
                        continue
                    ym = y + 0.425
                    mx = gx - 0.3
                    if pick == "wood":
                        crosses += 1
                        h = rng.uniform(0.85, 1.3)
                        lean = round(rng.choice([0.0, 0.0, rng.uniform(-6, 6), rng.uniform(-14, 14)]), 1)
                        add_marker("cross", mx - 0.03, ym, round(min(0.62, h * 0.56), 2), 0.2, h, "boards",
                                   {"style": "wood", "paint": _pick(rng, CATH_PAINT), "ends": rng.choice(["plain", "plain", "pointed"]),
                                    "thick": 0.055, "lean": lean}, say["wood"], [PINKERTON])
                    elif pick == "board":
                        h = rng.uniform(0.7, 0.95)
                        add_marker("tablet", mx, ym, 0.5, 0.22, h, "boards",
                                   {"top": "pointed", "thick": 0.04, "lettered": False,
                                    "lean": round(rng.choice([0.0, rng.uniform(-8, 8)]), 1), "grime": 0.1},
                                   say["board"], [COLBERT])
                    elif pick == "tablet":
                        wd, h = rng.uniform(0.42, 0.6), rng.uniform(0.6, 1.0)
                        add_marker("tablet", mx, ym, wd, 0.22, h, rng.choice(["limestone", "limestone_pale"]),
                                   {"top": rng.choice(["round", "segmental", "shouldered", "pointed"]), "thick": 0.08,
                                    "lean": round(rng.choice([0.0, 0.0, rng.uniform(-7, 7)]), 1), "grime": round(rng.uniform(0.08, 0.2), 2)},
                                   say["tablet"], [PINKERTON, NPS48])
                    else:
                        crosses += 1
                        add_marker("cross", mx - 0.14, ym, 0.5, 0.42, rng.uniform(1.0, 1.45), "marble",
                                   {"style": "stone", "ends": "plain"}, say["stone"], [PINKERTON])
                    if pick in ("tablet", "stone") and rng.random() < 0.6:   # the stone's foot-stone
                        add_marker("tablet", gx + 1.85 + 0.02, ym, 0.3, 0.2, rng.uniform(0.26, 0.36),
                                   rng.choice(["limestone", "limestone_pale"]),
                                   {"top": rng.choice(["segmental", "flat"]), "thick": 0.06, "lettered": False, "grime": 0.08},
                                   say["foot"], [PINKERTON])
    comp = {
        "confidence": "reconstructed",
        "fire": {"fate": "survived", "left": "whole", "sources": [ANDREAS, COLBERT],
                 "note": "The fire swept the North Side to its edge and over the burial grounds by the lake; the mounds and stones "
                         "stand, the wooden crosses and head-boards are not drawn burning."},
        "blocks": blocks,
        "note": "A patch of the old Catholic Cemetery's graves by its Dearborn Street front, in twenty-foot lots with six-foot "
                "alleys between their columns as the cemetery's 1845 plat lays them out (Bannos, Hidden Truths), the middle "
                "one a ten-foot thoroughfare, and marked as Pinkerton saw it: painted wooden crosses, white marble crosses, "
                "headstones and foot-stones, a cross on a family's monument. The alleys are graveled walks "
                "(catholic_cemetery_walks_1871) and some lots keep a clump of arborvitae (Pinkerton, pp. 80, 84-85). Which lot "
                f"holds what, and every marker's design, size and place, are reconstructed ({LIBERTY}, {CATH_LIBERTY}).",
        "sources": [EDWARDS, ANDREAS, MITCHELL, NU_CATH, PINKERTON, NPS48],
    }
    pos = position(CATH_E0, CATH_N0, 0.0, "The Catholic Cemetery, between Schiller Street and North Avenue, Dearborn Street to the lake.",
                   "inferred", [EDWARDS, MITCHELL, ANDREAS],
                   "Inside the cemetery's ground (Edwards: 'On North side, bet. Schiller and North av.'; Mitchell's 1870 map letters "
                   "CATHOLIC CEMETERY from Dearborn Street to the shore), by its Dearborn Street front, where Andreas has a house "
                   "on Dearborn Street 'fronting the Catholic Cemetery'.",
                   "Placed within the cemetery's ground by its street front; the 1845 plat (Bannos) gives the lots' size and "
                   "alleys, but no plan of its graves is read, and this patch is south of Burton Place, where the ground was "
                   "added after 1845.")
    phase = {
        "id": "graves_1871",
        "documented_range": {"from": "1843-01-01", "to": "1871-10-09", "confidence": "inferred", "sources": [EDWARDS, ANDREAS],
                             "note": "The Catholic burial ground on the lake shore, listed in 1871; burials had stopped and the "
                                     "removals begun. The scene's phase ends with the fire."},
        "build_note": "Built T-4194 (2026-12-18) on the landmark_1871 archetype (T-4147's grave markers); the lots and the "
                      "crosses T-4194 (2026-12-19); the ten-foot thoroughfare between the third and fourth columns, the "
                      "graveled walks and the arborvitae T-4194 (2026-12-19, the cemetery's finish).",
        "history": "The old Catholic burial ground on the lake shore: family lots along graveled walks, some planted with "
                   "arborvitae, their crosses painted black or bright colours or carved in white marble. Burials stopped in 1866 "
                   "and some families had moved their dead to Calvary. By August 1876 workers were removing bodies to make way for house lots.",
        "position": pos,
        "footprint": {"polygon": [[0, 0], [CATH_W, 0], [CATH_W, CATH_D], [0, CATH_D]], "confidence": "reconstructed",
                      "sources": [EDWARDS, MITCHELL],
                      "note": "The patch of ground the graves are drawn in, not a lot: the cemetery runs on round it (its ground is "
                              "laid with the parks, docs/RESEARCH/parks-1871-3985/build.py)."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "catholic_cemetery_1871", "The old Catholic Cemetery, North Side",
        {"value": "cemetery", "confidence": "attested", "sources": [EDWARDS], "note": "'CATHOLIC — On North side, bet. Schiller and "
         "North av. Office, 15 East Madison. T. D. Guinea, supt.' (Edwards 1871, cemeteries)."},
        {"value": 1843, "confidence": "reconstructed", "sources": [ANDREAS],
         "note": "The Catholic ground on the lake shore was in use by the 1840s; the year it opened is not read here."},
        "THE OLD CATHOLIC CEMETERY, built by T-4194 for the 1871 scene: Edwards lists it 'On North side, bet. Schiller and "
        "North av.' and Mitchell's 1870 map letters CATHOLIC CEMETERY from Dearborn Street to the lake. Andreas's fire "
        "narrative has William H. Clarke's house 'on Dearborn Street, fronting the Catholic Cemetery on the lake shore, and "
        f"about two blocks south of the old Chicago Cemetery'. {mounds} graves and {markers} markers ({crosses} of them crosses) "
        f"are drawn in one patch by the Dearborn Street front, in twenty-foot lots, {lots_empty} of them emptied for Calvary, "
        f"along graveled walks (Pinkerton, p. 84), with {len(evergreens)} arborvitae in clumps in family lots (Pinkerton, p. 80).",
        phase)


# --------------------------------------------------------------------------- M5 Washington Skating Park Hall

# W. Randolph at the south-east corner of Sheldon Street (Edwards). The plan draws Sheldon Street
# north of Randolph and again south of Washington, not between; its line here is carried between
# the two (e -2027 at the hall), and the hall stands east of it on Randolph's south building line.
# The park's ground was the whole block south of it, Randolph, Sheldon, Washington and Ada streets
# (Chicago Tribune, 11 November 1862), but no notice of the park after February 1867 was found, so
# its ice is not drawn in 1871 (data/exclusions.json washington_skating_park_ice_ground_1871).
SKATE_W, SKATE_D = 18.0, 30.0
SKATE_E0 = -2027.2 + 6.5 + 3.5 + 0.3
SKATE_N0 = -268.3 - 8.0 - 4.2 - 0.3 - SKATE_D


def skating_hall():
    W, D = SKATE_W, SKATE_D
    src = [EDWARDS, ANDREAS]
    tall = win("flat", 1.2, 2.8, 0.9, "cornice")
    comp = {
        "confidence": "reconstructed",
        "fire": {"fate": "survived", "left": "whole", "sources": [ANDREAS],
                 "note": "Far west of the fire's path on the West Side."},
        "blocks": [part("reconstructed", src,
                        "A frame hall of two storeys, its gable to Randolph Street: the skaters' hall of the Washington Skating "
                        "Park, a public hall in Edwards's list. No picture of it was found, so its form is the period's frame "
                        f"hall at a size for a hall and its dressing rooms ({LIBERTY}).",
                        name="the hall", box=[0.0, 0.0, W, D], storeys=[4.4, 4.0], wall="clapboard", water_table=0.5,
                        cornice={"kind": "light", "proj": 0.35, "material": "wood_trim"},
                        roof={"kind": "gable", "h": 4.6, "eave": 0.5, "covering": "shingle", "ridge": "y"},
                        faces={
                            "N": face({"at": even(3, W, 4.0)}, [tall, win("flat", 1.1, 2.4, 0.8, "cornice")],
                                      override=[{"bays": [1], "storeys": [0], "kind": "door_flat", "w": 2.4, "h": 3.2, "sill": 0.0}]),
                            "E": face({"at": even(7, D, 2.6)}, [tall, win("flat", 1.1, 2.4, 0.8)]),
                            "W": face({"at": even(7, D, 2.6)}, [tall, win("flat", 1.1, 2.4, 0.8)]),
                            "S": face({"at": even(3, W, 4.0)}, [tall, win("flat", 1.1, 2.4, 0.8)]),
                        })],
        "steps": [part("reconstructed", src, "Steps up to the doors (reconstructed).", block=0, face="N", s0=7.6, s1=10.4, n=2)],
        "note": "Washington Skating Park's hall on West Randolph Street at Sheldon Street (Edwards 1871). Every part of its form "
                "is reconstructed.",
        "sources": src,
    }
    pos = position(SKATE_E0, SKATE_N0, 0.0, "South-east corner of West Randolph and Sheldon Streets.", "attested", [EDWARDS],
                   "'WASHINGTON SKATING PARK HALL — W. Randolph se. cor. Sheldon' (Edwards 1871, public halls). Set on Randolph "
                   "Street's south building line, east of Sheldon Street's line carried between its drawn pieces north of "
                   "Randolph and south of Washington.", "Set on the 1871 plan's street lines at the corner the directory names.")
    phase = {
        "id": "hall_by_1871",
        "documented_range": {"from": "1863-01-01", "to": "1871-10-09", "confidence": "inferred",
                             "sources": [EDWARDS, TRIB_SKATE_1862, TRIB_SKATE_HOUSE_1863, TRIB_SKATE_NOTICES],
                             "note": "The park was got up in November 1862 (Chicago Tribune, 11 November 1862) and advertised "
                                     "from January 1863 (the Tribune's notices); West Side citizens met at the 'Washington Skating Park "
                                     "House' on 22 October 1863 (Chicago Tribune, 23 October 1863); the hall is listed in "
                                     "1871 (Edwards)."},
        "build_note": "Built T-4194 (2026-12-18) on the landmark_1871 archetype; no picture found, form reconstructed.",
        "history": "In 1862 West Side men raised a thousand dollars for a skating park on the block between Randolph, Sheldon, "
                   "Washington and Ada Streets. Its hall at Randolph and Sheldon held meetings and suppers, and the ice had skates "
                   "for hire, bands by moonlight and masquerades. No notice of the park's ice after the winter of 1867 has been found.",
        "position": pos,
        "footprint": {"polygon": [[0, 0], [W, 0], [W, D], [0, D]], "confidence": "reconstructed", "sources": [EDWARDS],
                      "note": f"{W} m on Randolph Street by {D} m, reconstructed ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "washington_skating_park_hall_1871", "Washington Skating Park Hall, West Randolph Street",
        {"value": "schoolhouse_or_meeting_hall", "confidence": "attested", "sources": [EDWARDS], "note": "A skating park's hall, listed among the public halls (Edwards 1871); the schema's nearest function is a meeting hall."},
        {"value": 1863, "confidence": "inferred", "sources": [TRIB_SKATE_1862, TRIB_SKATE_HOUSE_1863],
         "note": "The park was organised in November 1862 (Chicago Tribune, 11 November 1862) and its house held a public "
                 "meeting on 22 October 1863 (Chicago Tribune, 23 October 1863); the hall's own year is not given."},
        "WASHINGTON SKATING PARK HALL, built by T-4194 for the 1871 scene: 'W. Randolph se. cor. Sheldon' (Edwards 1871, public "
        "halls). The park's ground was the block 'bounded by Washington, Sheldon, Randolph, and Ada streets, some 488 feet "
        "square, covering nearly five acres', to be enclosed, piped and ditched (Chicago Tribune, 11 November 1862). Andreas's "
        "sporting chronology has a skating tournament at Washington Park in January 1866 and curling at the Washington "
        "Skating Park on 17 January 1867 (vol. 2, pp. 614-615). No picture of the hall was found, so it is built as a frame "
        "hall. The ice is not drawn: the Tribune's skating notices name the park from 1863 to February 1867 and never in "
        "the winters from 1867-68 to 1870-71, so it is not known that the ground was still a skating park in 1871 "
        "(data/exclusions.json).",
        phase)


# --------------------------------------------------------------------------- M4 Ogden's Grove's hall and saloon

# 'Rinderer Peter, Ogden's Grove Hall and saloon, 415 and 417 Clybourn av.' (Edwards 1871). The grove is laid
# with the parks (docs/RESEARCH/parks-1871-3985/build.py, ogdens_grove) on the north-east side of Clybourn
# Avenue south-east from Willow Street; the hall and the saloon beside it front Clybourn Avenue 14 m down from
# the grove's tip at Sheffield Avenue and Willow Street, 0.6 m inside the grove's fence line. The avenue runs north-west, so the record is
# turned 224.3 degrees: its N face is the Clybourn Avenue front, u runs north-west along the avenue.
OGDEN_LIBERTY = "L-1871-ogdens-grove-4194"
OGDEN_SPIES = "spies_trial_abstract_1887_ogdens_grove"
OGDEN_ABENDPOST = "abendpost_1891_1903_ogdens_grove_notices"
OGDEN_TRIB = "chicago_tribune_1875_1876_ogdens_grove"
OGDEN_HOLLISTER = "hollister_1888_picnic_grounds_guide"
OGDEN_FIRE = "great_fire_leading_newspaper_accounts_1871"
OGDEN_E0, OGDEN_N0, OGDEN_ROT = -1195.65, 2988.3, 224.3
OG_HALL_W, OG_HALL_D = 10.4, 21.3          # thirty-four feet by seventy
OG_SALOON_W, OG_SALOON_D = 6.1, 12.2       # twenty feet by forty


def ogdens_grove_hall():
    W, D = OG_HALL_W, OG_HALL_D
    u0, u1, v0 = W, W + OG_SALOON_W, D - OG_SALOON_D
    src = [EDWARDS]
    tall = win("flat", 1.2, 3.0, 1.0, "cornice")
    comp = {
        "confidence": "reconstructed",
        "fire": {"fate": "survived", "left": "whole", "sources": [OGDEN_FIRE, ANDREAS],
                 "note": "The fire reached the grove's edge at the north of the burnt district, where the wet timber slowed it; "
                         "the 1871 fire outline drawn here runs east of Halsted Street, several blocks east, so the hall stands."},
        "blocks": [
            part("reconstructed", src,
                 "Ogden's Grove Hall: a tall one-storey frame hall, its gable to Clybourn Avenue, the hall Edwards lists with "
                 "Rinderer's saloon. No picture or description of it was found, so its form is the period's frame hall at a "
                 f"size for a picnic grove's dances and suppers ({OGDEN_LIBERTY}).",
                 name="the hall", box=[0.0, 0.0, W, D], storeys=[5.6], wall="clapboard", water_table=0.5,
                 cornice={"kind": "light", "proj": 0.35, "material": "wood_trim"},
                 roof={"kind": "gable", "h": 3.8, "eave": 0.5, "covering": "shingle", "ridge": "y"},
                 faces={
                     "N": face({"at": even(3, W, 2.2)}, [tall],
                               override=[{"bays": [1], "storeys": [0], "kind": "door_flat", "w": 2.2, "h": 3.2, "sill": 0.0}]),
                     "S": face({"at": even(3, W, 2.2)}, [tall],
                               override=[{"bays": [1], "storeys": [0], "kind": "door_flat", "w": 2.4, "h": 3.2, "sill": 0.0}]),
                     "E": face({"at": even(5, D, 2.8)}, [tall]),
                     "W": face({"at": even(5, D, 2.8)}, [tall]),
                 }),
            part("reconstructed", src,
                 "The saloon beside the hall: a one-storey frame front on Clybourn Avenue with a door and a window, as the "
                 f"directory's 'hall and saloon, 415 and 417' allows; its size and form are reconstructed ({OGDEN_LIBERTY}).",
                 name="the saloon", box=[u0, v0, u1, D], storeys=[3.6], wall="clapboard", water_table=0.4,
                 cornice={"kind": "light", "proj": 0.3, "material": "wood_trim"},
                 roof={"kind": "gable", "h": 1.9, "eave": 0.4, "covering": "shingle", "ridge": "y"},
                 faces={
                     "N": face({"at": [1.6, 4.4]}, [win("flat", 1.6, 2.2, 0.7, "cornice")],
                               override=[{"bays": [0], "storeys": [0], "kind": "door_flat", "w": 1.1, "h": 2.5, "sill": 0.0}]),
                     "E": face({"at": even(3, OG_SALOON_D, 2.4)}, [win("flat", 0.9, 1.8, 0.9)]),
                     "S": face({"at": [OG_SALOON_W / 2]}, [win("flat", 0.9, 1.8, 0.9)],
                               override=[{"bays": [0], "storeys": [0], "kind": "door_flat", "w": 1.0, "h": 2.3, "sill": 0.0}]),
                 }),
        ],
        "steps": [part("reconstructed", src, "A step up to the hall's doors on the avenue (reconstructed).",
                       block=0, face="N", s0=3.7, s1=6.7, n=1)],
        "note": "Ogden's Grove Hall and Peter Rinderer's saloon on Clybourn Avenue at the grove (Edwards 1871). Every part of "
                "their form is reconstructed.",
        "sources": src,
    }
    pos = position(OGDEN_E0, OGDEN_N0, OGDEN_ROT, "North-east side of Clybourn Avenue, south-east of Willow Street, at Ogden's Grove.",
                   "inferred", [EDWARDS, OGDEN_ABENDPOST, OGDEN_SPIES],
                   "'Ogden's Grove Hall and saloon, 415 and 417 Clybourn av.' (Edwards 1871); the grove at 'Clybourn u. Willow', "
                   "'Ecke Willow und Clybourn Aves.' (Abendpost, 1891-92) and 'on Willow street' (1885). Clybourn Avenue's "
                   "numbers are not anchored in this project, so the hall is set on the grove's Clybourn front near the "
                   "Willow Street corner the later notices name, 14 m from the grove's tip; the side of the avenue and that distance are "
                   f"reconstructed ({OGDEN_LIBERTY}).",
                   "No survey or plat of the grove was found; set on the 1871 plan's Clybourn Avenue line.")
    phase = {
        "id": "hall_by_1871",
        "documented_range": {"from": "1870-01-01", "to": "1871-10-09", "confidence": "inferred",
                             "sources": [EDWARDS, OGDEN_FIRE],
                             "note": "Listed in Edwards's 1871 directory; the grove stood in October 1871 (the fire accounts). "
                                     "The hall's own year is not known."},
        "build_note": "Built T-4194 (2026-12-19) on the landmark_1871 archetype; no picture found, form reconstructed.",
        "history": "Ogden's Grove was a German picnic and beer grove on Clybourn Avenue, kept by Peter Rinderer, with a hall and "
                   "saloon on the avenue. Singing societies, lodges and unions marched out to it for summer festivals. In the fire "
                   "its wet timber slowed the flames at the north edge.",
        "position": pos,
        "footprint": {"polygon": [[0, 0], [W, 0], [W, v0], [u1, v0], [u1, D], [0, D]], "confidence": "reconstructed",
                      "sources": [EDWARDS],
                      "note": f"The hall {W} m on Clybourn Avenue by {D} m and the saloon {OG_SALOON_W} m by {OG_SALOON_D} m "
                              f"beside it, reconstructed ({OGDEN_LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "ogdens_grove_hall_1871", "Ogden's Grove Hall and saloon, Clybourn Avenue",
        {"value": "schoolhouse_or_meeting_hall", "confidence": "attested", "sources": [EDWARDS],
         "note": "A picnic grove's hall with a saloon (Edwards 1871); the schema's nearest function is a meeting hall."},
        {"value": 1870, "confidence": "reconstructed", "sources": [EDWARDS],
         "note": "Standing by 1871 (Edwards); the year it was built is not known."},
        "OGDEN'S GROVE HALL, built by T-4194 for the 1871 scene: 'Rinderer Peter, Ogden's Grove Hall and saloon, 415 and 417 "
        "Clybourn av.' (Edwards 1871). The grove was at Clybourn Avenue and Willow Street (Abendpost 1891-1903; 'on Willow "
        "street', 1885), 415 Clybourn Avenue under the same keeper in 1888 (Hollister's guide to picnic grounds), and the fire "
        "of 1871 'reached Wright's Grove and Ogden's Grove, where its progress was impeded by the dampness of the timber' "
        "(Andreas, after the 1871 newspaper accounts). No picture or description of the hall was found, so it is built as a "
        "frame hall with a one-storey saloon beside it.",
        phase)


# --------------------------------------------------------------------------- M6 the ship yards

def local(c, bearing, x, z):
    """A point x across (bearing + 90) and z along the bearing from c."""
    t = math.radians(bearing)
    return (c[0] + z * math.sin(t) + x * math.cos(t), c[1] + z * math.cos(t) - x * math.sin(t))


def rect_pts(c, bearing, x0, z0, x1, z1):
    return [[round(v, 2) for v in local(c, bearing, x, z)] for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))]


# Doolittle's dry dock: the South Branch's west bank between Van Buren and Harrison. The plan's quays
# there (quay_south_branch_02_right_08/09) run at 167.3 deg; the dock opens to the river at the
# inland edge of their joint (38.6, -1228.4), the quay's deck across its mouth read as its gate.
DOOLITTLE_MOUTH = (38.6, -1228.4)
DOOLITTLE_BEARING = 77.3          # along the dock, toward the river
DOCK_L, DOCK_W = 64.0, 14.0


def doolittle():
    b = DOOLITTLE_BEARING
    c = local(DOOLITTLE_MOUTH, b, 0.0, -(DOCK_L / 2 + 0.6))
    half = DOCK_W / 2
    parts = [
        ["box", -half - 0.35, 0.0, 0.0, 0.7, 0.45, DOCK_L, "timber_pier"],   # the dock's timber copings
        ["box", half + 0.35, 0.0, 0.0, 0.7, 0.45, DOCK_L, "timber_pier"],
        ["box", 0.0, -DOCK_L / 2 - 0.35, 0.0, DOCK_W + 1.4, 0.45, 0.7, "timber_pier"],
        # the yard's shop, south of the dock (downstream), its gable along the dock
        ["box", 17.0, -16.0, 0.0, 10.0, 4.4, 22.0, "timber_grey"],
        ["gable", 17.0, -16.0, 4.4, 10.8, 2.6, 22.8, "roof_weathered"],
        # oak timber stacked for repairs, north of the dock
        ["box", -13.5, -20.0, 0.0, 5.0, 1.5, 14.0, "lumber_pile"],
        ["box", -13.5, -1.0, 0.0, 5.0, 1.1, 12.0, "lumber_pile"],
        ["box", 15.5, 6.0, 0.0, 6.0, 1.3, 10.0, "lumber_pile"],
    ]
    pts_basin = rect_pts(c, b, -half, -DOCK_L / 2, half, DOCK_L / 2)
    yard = rect_pts(c, b, -17.0, -DOCK_L / 2 - 1.5, 23.0, DOCK_L / 2)
    src = [{"id": EDWARDS, "locator": "Ship Yards: 'Doolittle E. M., Charles, bet. Van Buren and Harrison'; alphabetical list: "
                                      "'Doolittle Edgar M. dry dock, 64 W. Charles'; streets: 'CHARLES, fr. W. Van Buren se. to Harrison, W. D.'"},
           {"id": ANDREAS, "locator": "vol. 2, ship-building (p. 74): the yards at work 1858-71, Doolittle & Miller among them"},
           {"id": MITCHELL, "locator": "the South Branch's west bank between Van Buren and Harrison streets"}]
    lm = {"id": "doolittle_dry_dock_1871", "name": "E. M. Doolittle's dry dock, Charles Street",
          "kind": "massing", "kind_words": "A ship yard's dry dock and shops",
          "years": ["1871"], "ticket": TICKET, "liberty": LIBERTY,
          "at": {"local": [round(c[0], 2), round(c[1], 2)], "bearing": b,
                 "basis": "on the South Branch's west bank behind the plan's quays between Van Buren and Harrison streets, where "
                          "Charles Street ran along the river; the dock opens to the river at the quays' inland edge"},
          "where": "on Charles Street, the South Branch's west bank between Van Buren and Harrison streets",
          "form": {"parts": parts},
          "sources": src, "grade": "documented", "position_grade": "inferred", "form_grade": "reconstructed",
          "form_note": "A dry dock cut into the bank, 64 m long and 14 m wide inside its timber copings, flooded and shut at the "
                       "quay; a shop and stacks of timber beside it. No picture of the yard was found: its plan, size and buildings "
                       f"are this project's ({LIBERTY})."}
    ground = {"id": "doolittle_dry_dock_ground_1871", "name": "E. M. Doolittle's dry dock", "years": ["1871"], "kind": "dock",
              "polys": [{"kind": "dock", "pts": yard}, {"kind": "dock_basin", "pts": pts_basin}],
              "clears": True, "where": lm["where"], "surface": "trodden earth, chips and planking round a flooded dock",
              "says": "Edgar M. Doolittle's dry dock at 64 West Charles Street, the South Branch's west bank: a ship yard where "
                      "vessels were taken out of the water for repair.",
              "grade": "documented", "position_grade": "inferred", "surface_grade": "reconstructed",
              "placed_by": lm["at"]["basis"], "sources": src,
              "note": f"The dock's plan and size are this project's ({LIBERTY}).", "ticket": TICKET, "liberty": LIBERTY}
    return lm, ground


# Miller Brothers' ship yard: 'N. Branch, cor. N. Halsted'. Set at the north-west corner, on the
# north bank west of Halsted Street behind the plan's quays (quay_north_branch_12_right_01): the
# corner is not named; the north bank there is open ground in the plan.
MILLER_EDGE = ((-848.2, 1315.95), (-878.8, 1323.5))
MILLER_BEARING = 193.9            # inland -> river
MILLER_W, MILLER_D = 46.0, 40.0


def hull_parts(x0, z0, L, beam, depth, keel_y):
    """A vessel in frame on the stocks: keel, stem and stern posts, and its ribs, along z."""
    out = [["box", x0, z0, keel_y - 0.35, 0.35, 0.35, L, "timber_slide"]]
    out.append(["box", x0, z0 + L / 2 - 0.2, keel_y, 0.35, depth + 0.8, 0.4, "timber_slide"])
    out.append(["box", x0, z0 - L / 2 + 0.2, keel_y, 0.35, depth + 0.6, 0.4, "timber_slide"])
    n = int(L / 1.3)
    for k in range(1, n):
        z = z0 - L / 2 + k * L / n
        u = (z - z0) / (L / 2)
        half = beam / 2 * max(0.12, 1.0 - abs(u) ** 2.2)
        floor_y = keel_y + 0.2 * abs(u) * depth
        out.append(["box", x0, z, floor_y, 2 * half, 0.22, 0.2, "timber_slide"])
        for s in (-1, 1):
            out.append(["box", x0 + s * half, z, floor_y, 0.2, keel_y + depth - floor_y, 0.2, "timber_slide"])
    # the keel blocks and the shores along its sides
    for k in range(-5, 6):
        out.append(["box", x0, z0 + k * L / 12, 0.0, 1.4, keel_y - 0.35, 0.5, "timber_grey"])
    for k in (-3, -1, 1, 3):
        for s in (-1, 1):
            out.append(["box", x0 + s * (beam / 2 + 1.1), z0 + k * L / 9, 0.0, 0.25, keel_y + depth * 0.45, 0.25, "timber_grey"])
    return out


def miller():
    (ax, ay), (bx, by) = MILLER_EDGE
    mid = ((ax + bx) / 2, (ay + by) / 2)
    b = MILLER_BEARING
    c = local(mid, b, 0.0, -(MILLER_D / 2 + 1.2))
    hw, hd = MILLER_W / 2, MILLER_D / 2
    parts = []
    # the building ways: two timber launching ways down to the quay, the vessel in frame on its stocks
    for wx in (-8.0, 10.0):
        for s in (-1, 1):
            parts.append(["box", wx + s * 1.6, 0.5, 0.0, 0.4, 0.3, MILLER_D - 1.0, "timber_slide"])
    parts += hull_parts(-8.0, -1.0, 30.0, 7.0, 3.2, 1.2)
    # the shop, the steam box shed, timber
    parts += [["box", -hw + 6.0, -hd + 9.0, 0.0, 10.0, 4.6, 16.0, "timber_grey"],
              ["gable", -hw + 6.0, -hd + 9.0, 4.6, 10.8, 2.8, 16.8, "roof_weathered"],
              ["box", hw - 5.0, -hd + 6.0, 0.0, 8.0, 3.2, 10.0, "timber_grey"],
              ["gable", hw - 5.0, -hd + 6.0, 3.2, 8.6, 1.8, 10.6, "roof_weathered"],
              ["box", hw - 4.5, 6.0, 0.0, 6.0, 1.6, 14.0, "lumber_pile"],
              ["box", 1.0, -hd + 3.5, 0.0, 12.0, 1.3, 4.0, "lumber_pile"]]
    yard = rect_pts(c, b, -hw, -hd, hw, hd)
    src = [{"id": EDWARDS, "locator": "Ship Yards: 'Miller Bros. N. Branch, cor. N. Halsted'"},
           {"id": ANDREAS, "locator": "vol. 2, ship-building (p. 74): Miller Brothers among the yards at work 1858-71; the tugs "
                                      "launched from the yard of Miller & Hood"},
           {"id": MITCHELL, "locator": "the North Branch at the North Halsted Street bridge"}]
    lm = {"id": "miller_bros_ship_yard_1871", "name": "Miller Brothers' ship yard, North Branch",
          "kind": "massing", "kind_words": "A ship yard's ways and shops",
          "years": ["1871"], "ticket": TICKET, "liberty": LIBERTY,
          "at": {"local": [round(c[0], 2), round(c[1], 2)], "bearing": b,
                 "basis": "on the North Branch's north bank at North Halsted Street, west of the bridge, behind the plan's quays; "
                          "which corner of the crossing is this project's"},
          "where": "on the North Branch at North Halsted Street",
          "form": {"parts": parts},
          "sources": src, "grade": "documented", "position_grade": "reconstructed", "form_grade": "reconstructed",
          "form_note": "Two launching ways running down to the quay, a vessel in frame on the stocks of one, the shop, a steam-box "
                       "shed and stacked timber. No picture of the yard was found; its plan and every part are this project's "
                       f"({LIBERTY}); the vessel is drawn in frame, unplanked, its size a lake tug's or schooner's."}
    ground = {"id": "miller_bros_ship_yard_ground_1871", "name": "Miller Brothers' ship yard", "years": ["1871"], "kind": "dock",
              "polys": [{"kind": "lumber", "pts": yard}], "clears": True, "where": lm["where"],
              "surface": "chips, bark and trodden earth round the ways",
              "says": "Miller Brothers' ship yard on the North Branch at North Halsted Street, where lake tugs and schooners were built.",
              "grade": "documented", "position_grade": "reconstructed", "surface_grade": "reconstructed",
              "placed_by": lm["at"]["basis"], "sources": src,
              "note": f"The yard's corner of the crossing, its plan and size are this project's ({LIBERTY}).", "ticket": TICKET, "liberty": LIBERTY}
    return lm, ground


GROUND_KINDS = {"dock_basin": {"hex": "#3b4848", "jitter": 0.04, "layer": 2,
                               "what": "a dry dock's basin, flooded: still water between timber walls"},
                CATH_WALK_KIND: {"hex": "#8a806e", "jitter": 0.1, "layer": 1,
                                 "what": "a cemetery's graveled walk between its lots"}}


# --------------------------------------------------------------------------- M2 the Haymarket's wagons

# The farmers sold from their wagons in the middle of the street (the designation report, p. 9).
# Two rows of wagons stand along the widened street's crown, either side of the horse cars' tracks,
# west of Union Street, a through lane left along each kerb.
HAY_ROWS = [(+6.6, 270.0, [-646.0, -661.0, -679.0, -697.0, -716.0, -741.0, -760.0]),
            (-6.6, 90.0, [-652.0, -670.0, -690.0, -712.0, -729.0, -752.0])]


# Each wagon's load: loose hay heaped in the farm box (renderers/web/js/stage-props.js `load_hay`, drawn
# by parked-transport.js on the bed). The designation report makes the street the city's hay market
# (p. 9); its produce market came with the 1881 ordinance, so the 1871 loads are hay, not produce.
HAY_LOAD = {"kind": "load_hay", "value": "A load of loose hay, heaped above the box's sides",
            "grade": "reconstructed", "sources": [FULTON], "liberty": LIBERTY,
            "note": "The Haymarket was the city's principal market for hay by an 1860 ordinance (the designation report, "
                    "p. 9). Loose hay pitched into the farm box and heaped over its sides; how full, the heap's shape and its "
                    f"colour are reconstructed ({LIBERTY}), its hay the 1812 stacks' combed-hay sheet."}


def haymarket_rows(template):
    out = []
    k = 0
    for dn, bearing, es in HAY_ROWS:
        for e in es:
            k += 1
            r = copy.deepcopy(template)
            for drop in ("belongs_to",):
                r[drop] = None
            r.update({"id": f"{PARKED_PREFIX}{k:02d}", "name": "A farmer's wagon in the Haymarket (stand-in)",
                      "location": "West Randolph Street, the Haymarket, between Union and Halsted streets",
                      "at_local_enu_m": [e, round(RANDOLPH_N + dn, 2)], "bearing_deg": bearing,
                      "source_ids": [FULTON], "liberty": LIBERTY,
                      "note": "The farmers 'sold from their wagons in the middle of the street' in the Haymarket, the widened "
                              "Randolph Street, the city's principal market for hay by an 1860 ordinance (the designation report, "
                              "p. 9). The project's photographed farm-box wagon and standing team, loaded with loose hay; the stand, "
                              f"the rows, the hour and how full and how shaped each load is are reconstructed ({LIBERTY}).",
                      "load": HAY_LOAD})
            st = r.get("stationary_team")
            if st:
                st["liberty"] = LIBERTY
                if isinstance(st.get("horse_appearance"), dict):
                    st["horse_appearance"]["liberty"] = LIBERTY
            out.append(r)
    return out


# --------------------------------------------------------------------------- writing

def structures():
    return [west_market_hall(), hay_scales(), couch_tomb(), catholic_graves(), skating_hall(), ogdens_grove_hall()]


def world_poly(rec):
    p = rec["phases"][0]["position"]
    e, n = p["utm_e"] - ORIGIN_E, p["utm_n"] - ORIGIN_N
    th = math.radians(p["rotation_deg"]); c, s = math.cos(th), math.sin(th)
    return [(round(e + u * c + v * s, 1), round(n - u * s + v * c, 1)) for u, v in rec["phases"][0]["footprint"]["polygon"]]


def merge(have, recs):
    byid = {r["id"]: r for r in recs}
    out = [byid.pop(r["id"], r) for r in have]
    return out + [r for r in recs if r["id"] in byid]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--probe", action="store_true")
    a = ap.parse_args()
    recs = structures()
    d_lm, d_g = doolittle()
    m_lm, m_g = miller()
    lms = couch_railing() + [d_lm, m_lm]
    grounds = [d_g, m_g, catholic_walks()]
    if a.probe:
        for r in recs:
            print(r["id"], world_poly(r))
        for g in grounds:
            print(g["id"], [p["pts"] for p in g["polys"]])
        for L in lms:
            print(L["id"], L["at"]["local"], len(L["form"].get("parts", [])))
        return
    for r in recs:
        out = ROOT / "data/structures" / f"{r['id']}.json"
        if a.write:
            out.write_text(json.dumps(r, indent=1, ensure_ascii=False) + "\n")
        print(("wrote " if a.write else "would write ") + str(out.relative_to(ROOT)),
              len(r["phases"][0]["form"]["composition"]["value"]["blocks"]), "blocks")
    R = json.loads(RESEARCH.read_text())
    R["ground_kinds"].update(GROUND_KINDS)
    R["landmarks"] = merge(R["landmarks"], lms)
    R["grounds"] = merge(R["grounds"], grounds)
    P = json.loads(PARKED.read_text())
    have = P["scenes"]["1871"]
    rows = [r for r in have if not r["id"].startswith(PARKED_PREFIX)]
    template = next(r for r in rows if r["id"].startswith("alley_stand_1871_"))
    hay = haymarket_rows(template)
    # rewritten where they stand (a wagon no longer written is dropped), new ones at the end
    keep = {r["id"] for r in hay}
    P["scenes"]["1871"] = merge([r for r in have if not r["id"].startswith(PARKED_PREFIX) or r["id"] in keep], hay)
    print(len(lms), "landmarks,", len(grounds), "grounds,", len(P["scenes"]["1871"]) - len(rows), "Haymarket wagons")
    ev = {"kind": "catholic_cemetery_evergreens_1871", "ticket": TICKET, "liberty": CATH_LIBERTY,
          "generated_by": "docs/RESEARCH/markets-parks-1871-4194/build.py",
          "note": "The arborvitae in the old Catholic Cemetery's family lots, [e, n, scale], drawn by "
                  "tools/lay_1871_street_furniture.py with the parks' trees as the front yards' American arborvitae.",
          "name": "An arborvitae in a family lot of the Catholic Cemetery",
          "structure": "catholic_cemetery_1871",
          "sources": [PINKERTON],
          "species": "American arborvitae (Thuja occidentalis)",
          "species_note": "Pinkerton (1878, p. 80) hid 'within a heavy clump of arbor vita ornamenting a family lot' here "
                          "in 1857, and ran past 'clumps of evergreens' (p. 85).",
          "tree_note": "Pinkerton (1878, of 1857) saw a 'heavy clump of arbor vita ornamenting a family lot' and 'clumps of "
                       "evergreens' among the graves. Which lots keep a clump, how many plants and their size are "
                       f"reconstructed ({CATH_LIBERTY}).",
          "trees": evergreens}
    print(len(evergreens), "arborvitae in the Catholic Cemetery's lots")
    if a.write:
        CATH_EVERGREENS.write_text(json.dumps(ev, indent=1, ensure_ascii=True) + "\n")
        RESEARCH.write_text(json.dumps(R, indent=1, ensure_ascii=False) + "\n")
        PARKED.write_text(json.dumps(P, indent=2, ensure_ascii=True) + "\n")
        print("wrote", RESEARCH.relative_to(ROOT), PARKED.relative_to(ROOT))


if __name__ == "__main__":
    main()
