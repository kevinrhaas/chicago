#!/usr/bin/env python3
"""T-4175 (Kevin 2026-12-14): the 1871 places the story campaigns need.

    python3 docs/RESEARCH/story-places-1871-4175/build.py          # write data/structures/<id>.json
    python3 docs/RESEARCH/story-places-1871-4175/build.py --probe  # print where each lands

Kevin, 2026-12-14, on the 1871 next picks: "go ahead work and merge them to dev when green". The
ticket names the places the five Great Fire story campaigns walk through that the town lacked.
Three of them are buildings, built here on the landmark_1871 archetype:

- the Standard Club's house at Michigan Avenue and Thirteenth Street, which the Chicago Relief and
  Aid Society took as its headquarters on 15 October 1871 (the after-fire roam's relief office),
  built to Andreas's engraving (vol. 3, p. 409);
- Lull & Holmes's planing mill at 209 South Canal Street, where the Saturday night fire of
  7 October began (Andreas vol. 2, p. 705), in ruins at every fire time;
- the Union Rolling Mill on the south fork of the South Branch, from the plan the 1868-9 Sanborn
  atlas prints in an inset of its sheet 24.

Each record is written once by this script and is then the data: the generator
(generators/landmark_1871_emit.py) builds its GLB. Places are read off the 1871 plan's own
street lines (docs/RESEARCH/civic-houses-1871-3955/place.py).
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
LIBERTY = "L-1871-story-places-4175"
SETBACK = 0.3

ANDREAS = "andreas_1885_v2"
ANDREAS3 = "andreas_1886_v3"
EDWARDS = "edwards_chicago_directory_1871"
MITCHELL = "mitchell_1870_chicago_map"
CLUB_PLATE = "andreas_1886_v3_standard_club_plate"
RELIEF = "chicago_relief_aid_1871_first_special_report"
SANBORN = "sanborn_1868_9_chicago_insurance_map"
GREATCHICAGOFIRE = "greatchicagofire_org_union_rolling_mill"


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


def position(e, n, rot, where, conf, sources, note, reason):
    return {
        "utm_e": round(ORIGIN_E + e, 3), "utm_n": round(ORIGIN_N + n, 3), "rotation_deg": round(rot % 360.0, 2),
        "symbolic_location": where, "confidence": conf, "sources": sources,
        "note": note + f" The footprint's origin is local E {e:.2f} N {n:.2f}.",
        "derivation": {"method": "not_derivable", "reason": reason},
    }


PLAN_REASON = ("Set on the 1871 plan's street lines (traced from Mitchell's 1870 map) at the place the texts "
               "name; no platted corner or traced frontage for the 1871 city is in data/traces/street_control.json "
               "to recompute it from.")


def record(sid, name, function, built, research_note, phase):
    return {"id": sid, "name": name, "archetype": "landmark_1871", "function": function, "built": built,
            "research_note": research_note, "phases": [phase]}


# --------------------------------------------------------------------------- the Standard Club's house

def standard_club():
    # The south-west corner of Michigan Avenue and Thirteenth Street (the corner is reconstructed:
    # no text names it). Michigan's west building line, Thirteenth's south one.
    me, mhw, _ = place.ns_info(1131.0, -2345.0)
    tn, thw = place.ew_info(1100.0, -2332.0)
    rot = place.tilt_ns(1131.0, -2345.0)
    D, W = 30.7, 15.3          # along Thirteenth (the brick side) by along Michigan (the stone front)
    e0 = me - mhw - SETBACK - D
    n0 = tn - thw - SETBACK - W
    storeys = [1.6, 4.7, 5.8]  # the raised basement, the ground storey to the belt, the upper storey
    cornice = {"kind": "bracketed", "proj": 0.9, "brackets": 0.75, "material": "stone_trim"}
    roof = {"kind": "flat", "covering": "tin"}
    src = [CLUB_PLATE]
    front_up = [win("flat", 1.0, 0.75, 0.5, "none"), win("round", 1.35, 3.2, 0.9, "arch"), win("round", 1.35, 3.5, 1.1, "arch")]
    side_up = [win("flat", 1.0, 0.7, 0.5, "none"), win("round", 1.2, 3.0, 1.0, "arch"), win("round", 1.2, 3.3, 1.2, "arch")]
    fx = W
    blocks = [
        part("attested", src,
             "The front to Michigan Avenue in pale dressed stone: five bays, a raised basement with small windows, "
             "the ground storey's four round-arched windows and its arched door in the middle bay, five round-arched "
             "windows above with carved hoods, pilasters at the corners and the bracketed cornice, as Andreas's "
             "engraving draws it. Its width came out of the camera solved on the engraving (15.3 m, about 50 ft); "
             "the stone is reconstructed (the engraving draws it pale against the brick side).",
             name="the stone front", box=[D - 0.8, 0.0, D, W], storeys=storeys, wall="limestone_pale",
             belts=[1, 2], water_table=0.3, quoins=True, cornice=cornice, roof=roof,
             faces={
                 "E": face({"at": even(5, fx, 1.75)}, front_up,
                           override=[{"bays": [2], "storeys": [1], "kind": "door_round", "w": 1.7, "h": 3.6, "sill": 0.0},
                                     {"bays": [2], "storeys": [0], "kind": "blank"}]),
                 "N": "blank", "S": "blank", "W": "none"}),
        part("attested", src,
             "The long side to Thirteenth Street in brick: ten bays of narrower round-arched windows on the "
             "raised basement and two storeys, under the same cornice, as the engraving draws it. Its length came "
             "out of the camera (30.7 m, about 100 ft); the brick's colour is reconstructed.",
             name="the brick house", box=[0.0, 0.0, D - 0.8, W], storeys=storeys, wall="brick_red",
             belts=[1], water_table=0.3, cornice=cornice, roof=roof,
             faces={
                 "N": face({"at": even(10, D - 0.8, 1.6)}, side_up),
                 "W": face({"at": even(4, W, 2.4)}, [win("flat", 0.9, 0.7, 0.5), win("segment", 1.0, 2.6, 1.0), win("segment", 1.0, 2.8, 1.2)]),
                 "S": "blank", "E": "none"}),
    ]
    steps = [part("attested", src, "The stoop up to the arched door, as the engraving draws it with its stone cheeks; "
                  "the number of risers is reconstructed from the basement's height.",
                  block=0, face="E", s0=6.75, s1=8.55, n=6, rise=0.27, tread=0.3, material="stone_trim")]
    railings = [part("attested", src, f"The iron railing round the basement's areaway along the front, {side}, as the "
                     "engraving draws it.", block=0, face="E", s0=s0, s1=s1, z=0.0, h=1.0, kind="iron", d=1.6)
                for side, s0, s1 in (("south of the stoop", 0.2, 6.5), ("north of the stoop", 8.8, 15.1))]
    chimneys = [part("attested", src, "One of the five chimneys standing along the top of the side wall, as the engraving "
                     "draws them; their size is reconstructed.", at=[x, W - 0.5], w=0.9, d=0.7, z0=sum(storeys) + 0.1, h=1.9)
                for x in (3.0, 9.0, 15.0, 21.0, 27.0)]
    comp = {
        "confidence": "inferred",
        "fire": {"fate": "survived", "left": "whole", "sources": [ANDREAS3, RELIEF],
                 "note": "South of the burnt district; the Relief and Aid Society made it its headquarters a week after the "
                         "fire (First Special Report, 1871; Andreas vol. 3, p. 409)."},
        "blocks": blocks, "steps": steps, "railings": railings, "chimneys": chimneys,
        "note": "The Standard Club's house of 1870, built to Andreas's engraving through the camera solved on it "
                "(data/reference_views/standard_club_house_1871/): its front and side lengths and heights came out of "
                "that solve. Colours and the rear are reconstructed.",
        "sources": [CLUB_PLATE, ANDREAS3, RELIEF],
    }
    pos = position(e0, n0, rot, "South-west corner of Michigan Avenue and Thirteenth Street, its stone front to the avenue.",
                   "inferred", [ANDREAS3, RELIEF, CLUB_PLATE, MITCHELL],
                   "'On the corner of Michigan Avenue and Thirteenth Street' (Andreas vol. 3, p. 409); 'Standard Hall, corner "
                   "13th street and Michigan avenue' (Relief and Aid Society, 1871). Neither names the corner: the south-west "
                   "one is reconstructed. The engraving's stone front faces the avenue and its long side the cross street; the "
                   "directory's 'supt. Standard Club House, r. 413 and 415 Michigan av.' (Edwards 1871, John B. Gerlach) puts "
                   "the house a few numbers south of Thirteenth on the avenue's numbering, which fits a south corner.",
                   PLAN_REASON)
    phase = {
        "id": "club_house_1870_1871",
        "documented_range": {"from": "1870-01-01", "to": "1871-12-31", "confidence": "attested", "sources": [ANDREAS3],
                             "note": "Built for the club, which moved in with a ball on New Year's Day 1870; given up to the relief "
                                     "work in October 1871 for about a year (Andreas vol. 3, p. 409)."},
        "build_note": "Built T-4175 (2026-12-14) on the landmark_1871 archetype from Andreas's engraving.",
        "history": "The Standard Club, a society of Chicago's Jewish businessmen founded in 1869, built this house and "
                   "opened it with a ball on New Year's Day 1870. The fire stopped well north of it. On 15 October 1871 the "
                   "Chicago Relief and Aid Society took charge of the relief of the burnt-out city and made its headquarters "
                   "here, at 'Standard Hall': its executive committee met here, gifts of money were receipted here, and the "
                   "club gave the house up to the work for about a year.",
        "position": pos,
        "footprint": {"polygon": [[0.0, 0.0], [D, 0.0], [D, W], [0.0, W]], "confidence": "inferred", "sources": [CLUB_PLATE],
                      "note": f"{D} m along Thirteenth Street by {W} m along Michigan Avenue, from the camera solved on the "
                              "engraving (inferred: a drawn view, read through its own perspective)."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "standard_club_house_1871", "The Standard Club (Standard Hall), Relief and Aid Society headquarters",
        {"value": "office_building", "confidence": "attested", "sources": [ANDREAS3, RELIEF],
         "note": "A club house with its rooms and hall (Andreas vol. 3, p. 409); from 15 October 1871 the headquarters of the Chicago "
                 "Relief and Aid Society ('Standard Hall', First Special Report, 1871)."},
        {"value": 1870, "confidence": "attested", "sources": [ANDREAS3],
         "note": "'The building erected for its accommodation in 1870, on the corner of Michigan Avenue and Thirteenth Street' "
                 "(Andreas vol. 3, p. 409)."},
        "THE STANDARD CLUB'S HOUSE, built by T-4175 for the 1871 scene and its after-fire roam: the club's house of 1870 "
        "at Michigan Avenue and Thirteenth Street, which the Chicago Relief and Aid Society made its headquarters on "
        "15 October 1871 ('It established its headquarters at once at Standard Hall', First Special Report, 1871; "
        "Andreas vol. 3, p. 409: 'In October, 1871, the organization gave up the club-house to the relief work of the "
        "city'). Built to Andreas's engraving 'STANDARD CLUB HOUSE.' (vol. 3, p. 409): a pale five-bay front, a long "
        "brick side, two storeys on a raised basement. Which corner of the crossing it stood on is reconstructed.",
        phase)


# --------------------------------------------------------------------------- Lull & Holmes's planing mill

def lull_holmes():
    # West side of Canal Street near the middle of the block between Jackson and Van Buren
    # (Andreas: 'near the center of the block, on the west side of the street').
    ce, chw, _ = place.ns_info(-143.0, -1033.0)
    rot = place.tilt_ns(-143.0, -1033.0)
    jn, _ = place.ew_info(-200.0, -962.0)
    vn, _ = place.ew_info(-200.0, -1104.0)
    mid = (jn + vn) / 2
    L, F = 30.5, 18.3          # 100 ft deep by 60 ft on Canal Street (Andreas: 'sixty by one hundred feet')
    B = 8.0                    # the boiler room behind it (reconstructed)
    e0 = ce - chw - SETBACK - L - B
    n0 = mid - F / 2
    src = [ANDREAS]
    seg = win("segment", 1.2, 2.3, 0.9)
    blocks = [
        part("attested", src,
             "The mill: 'sixty by one hundred feet in dimensions; two stories high, and built of brick' (Andreas vol. 2, "
             "p. 705), its sixty feet to Canal Street. Its openings, roof and the wagon door are reconstructed.",
             name="the planing mill", box=[B, 0.0, B + L, F], storeys=[4.4, 3.9], wall="brick_red",
             belts=[1], water_table=0.2,
             cornice={"kind": "light", "proj": 0.3, "material": "stone_trim"},
             roof={"kind": "gable", "h": 3.2, "eave": 0.4, "covering": "tin_dark", "ridge": "x"},
             faces={"E": face({"n": 4, "margin": 2.6}, [seg, win("segment", 1.2, 2.1, 0.9)],
                              override=[{"bays": [1], "storeys": [0], "kind": "door_flat", "w": 3.4, "h": 3.6, "sill": 0.0}]),
                    "N": face({"n": 7, "margin": 2.6}, [seg, win("segment", 1.2, 2.1, 0.9)]),
                    "S": face({"n": 7, "margin": 2.6}, [seg, win("segment", 1.2, 2.1, 0.9)]),
                    "W": "blank"}),
        part("reconstructed", src,
             "The boiler room where the fire was found ('a fire was raging in the boiler-room', Andreas vol. 2, p. 705); "
             "its place behind the mill and its size are reconstructed.",
             name="the boiler room", box=[0.0, 4.0, B, F - 4.0], storeys=[4.6], wall="brick_red",
             roof={"kind": "flat", "covering": "tin_dark"},
             faces={"S": face({"at": [4.0]}, [win("door_flat", 2.2, 2.9, 0.0)]),
                    "N": face({"at": [4.0]}, [win("segment", 1.1, 1.8, 1.4)]), "W": "blank", "E": "none"}),
    ]
    chimneys = [part("reconstructed", src, "The boiler's stack (reconstructed: a steam planing mill's boiler had one).",
                     at=[2.0, F / 2], w=1.6, d=1.6, z0=4.7, h=13.0)]
    comp = {
        "confidence": "inferred",
        "fire": {"fate": "burned", "left": "walls", "time": "1871-10-07T22:30", "sources": [ANDREAS],
                 "note": "The Saturday night fire: 'between ten and eleven o'clock, on Saturday night ... a fire was raging in "
                         "the boiler-room of Lull & Holmes's planing mill ... Almost before the firemen reached the spot, the "
                         "mill and contents were consumed' (Andreas vol. 2, p. 705). That its brick walls stood is inferred."},
        "blocks": blocks, "chimneys": chimneys,
        "note": "Lull & Holmes's planing mill at 209 South Canal Street, from Andreas's account of the Saturday fire: two "
                "storeys of brick, sixty by one hundred feet, near the middle of the block on the west side of Canal "
                "Street. No picture of it is known; its openings, roof and boiler room are reconstructed.",
        "sources": [ANDREAS, EDWARDS],
    }
    pos = position(e0, n0, rot, "209 South Canal Street, west side, near the middle of the block between Jackson and Van Buren Streets.",
                   "inferred", [ANDREAS, EDWARDS, MITCHELL],
                   "'No. 209 South Canal Street ... The mill stood near the center of the block, on the west side of the "
                   "street' (Andreas vol. 2, p. 705); Edwards 1871 lists 'Lull & Holmes, 209 S. Canal' under planing mills. "
                   "The block is the one the Saturday fire's south line crossed 'about one-fourth the width of the block "
                   "north of Van Buren', so the mill stands at the block's middle, north of that line.",
                   PLAN_REASON)
    phase = {
        "id": "planing_mill_by_1871",
        "documented_range": {"from": "1871-01-01", "to": "1871-10-09", "confidence": "attested", "sources": [EDWARDS, ANDREAS],
                             "note": "Listed in Edwards' 1871 directory; burned on the night of 7 October 1871, its ruins standing "
                                     "through the great fire (the scene's phase ends with it, as every 1871 building's does)."},
        "build_note": "Built T-4175 (2026-12-14) on the landmark_1871 archetype from Andreas's account; no picture.",
        "history": "Isaac Holmes and his partner ran this steam planing mill among the lumber yards and frame houses west "
                   "of the river. Between ten and eleven on Saturday night, 7 October 1871, fire broke out in its boiler "
                   "room. The mill burned almost before the engines arrived, and in twenty minutes the wind had carried the "
                   "fire north over the blocks to Adams Street, from Clinton Street to the river. Nobody could say how it "
                   "began. The next night the great fire started half a mile to the south.",
        "position": pos,
        "footprint": {"polygon": [[0.0, 0.0], [B + L, 0.0], [B + L, F], [0.0, F]], "confidence": "inferred", "sources": [ANDREAS],
                      "note": f"The mill's sixty by one hundred feet ({F} by {L} m, attested) and the boiler room behind it "
                              f"({B} m, reconstructed, {LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "lull_holmes_planing_mill_1871", "Lull & Holmes's planing mill",
        {"value": "mill", "confidence": "attested", "sources": [EDWARDS, ANDREAS],
         "note": "'Lull & Holmes, 209 S. Canal' among the planing mills (Edwards 1871); 'Lull & Holmes's planing mill' "
                 "(Andreas vol. 2, p. 705)."},
        {"value": "by 1871", "confidence": "attested", "sources": [EDWARDS],
         "note": "Listed in Edwards' 1871 directory; when it was built is not known."},
        "LULL & HOLMES'S PLANING MILL, built by T-4175 for the 1871 scene: the mill at 209 South Canal Street whose boiler "
        "room caught fire between ten and eleven on the night of Saturday 7 October 1871, the fire that burned the four "
        "blocks between Van Buren and Adams Streets from Clinton Street to the river the night before the great fire. "
        "Andreas (vol. 2, p. 705) gives its size, storeys and material; the rest is reconstructed. It stands in ruins "
        "at every fire time.",
        phase)


# --------------------------------------------------------------------------- the Union Rolling Mill

S_PX = 160 * 0.3048 / 255.0   # the inset's own scale: its 160 ft between the two mills is 255 px of the crop


def urm_px(x, y):
    """A point of the Sanborn inset crop (x west, y north: the inset's north arrow points down) in
    the record's frame (u east, v north), the inset's west shed end and south shed end at 0."""
    return round((935 - x) * S_PX, 2), round((y - 30) * S_PX, 2)


def urm_box(x0, y0, x1, y1):
    (ua, va), (ub, vb) = urm_px(x0, y0), urm_px(x1, y1)
    return [min(ua, ub), min(va, vb), max(ua, ub), max(va, vb)]


def union_rolling_mill():
    src = [SANBORN]
    walls = [4.2, 2.6]          # 'one and a half' storeys, as the inset marks the mill
    plank = win("flat", 1.4, 2.0, 1.2)
    half = win("flat", 1.2, 0.9, 0.9)

    def mill_part(name, box, faces, note):
        return part("inferred", src, note, name=name, box=box, storeys=walls, wall="boards",
                    roof={"kind": "flat", "covering": "sand"}, faces=faces)

    A = urm_box(155, 185, 722, 755)
    Bx = urm_box(230, 755, 722, 872)
    C = urm_box(230, 872, 545, 995)
    side = lambda n: face({"n": n, "margin": 4.0}, [plank, half])
    blocks = [
        mill_part("the mill's south half", A,
                  {"S": side(14), "E": side(12), "W": side(12), "N": "none"},
                  "The south part of the frame mill, one and a half storeys, as the 1868-9 Sanborn atlas's inset plans "
                  "it (green: a special hazard, frame), its 'roof partly gravel & partly boarded'. Its size is the inset's "
                  "own scale (its 160 ft between this mill and the Chicago Plate & Bar Mill); its windows and doors are "
                  "reconstructed."),
        mill_part("the mill's middle", Bx,
                  {"W": side(3), "E": "none", "N": side(6), "S": "none"},
                  "The mill's middle, where the inset narrows it on the east (frame, one and a half storeys)."),
        mill_part("the mill's north end", C,
                  {"N": face({"n": 5, "margin": 4.0}, [win("door_flat", 3.6, 3.8, 0.0), half]),
                   "E": side(2), "W": side(2), "S": "none"},
                  "The mill's north end, as the inset narrows it again (frame, one and a half storeys)."),
    ]
    # the trains of rolls run north and south down the mill's middle: a raised, louvred monitor over them
    mu = urm_px(490, 0)[0]
    for y0, y1, which in ((250, 560, "south"), (610, 930, "north")):
        blocks.append(part("reconstructed", src,
                           f"A louvred monitor along the roof over the {which} train of rolls the inset draws down the "
                           "mill's middle (reconstructed: a rolling mill let its heat out so).",
                           name=f"the roof monitor over the {which} rolls", box=[round(mu - 4.0, 2), urm_px(0, y0)[1], round(mu + 4.0, 2), urm_px(0, y1)[1]],
                           z0=sum(walls), storeys=[1.5], wall="boards", roof={"kind": "gable", "h": 1.2, "eave": 0.4, "covering": "tin_dark", "ridge": "y"},
                           faces={"E": face({"n": 14, "margin": 2.0}, [win("flat", 2.4, 0.9, 0.3)]),
                                  "W": face({"n": 14, "margin": 2.0}, [win("flat", 2.4, 0.9, 0.3)]), "N": "blank", "S": "blank"}))
    for nm, box, n in (("the south-west shed on the switches", urm_box(220, 35, 305, 185), 3),
                       ("the south-east shed on the switches", urm_box(610, 30, 715, 185), 3),
                       ("the small shed beside it", urm_box(715, 130, 760, 185), 1),
                       ("the west shed", urm_box(722, 605, 935, 695), 5)):
        blocks.append(part("inferred", src,
                           f"{nm[0].upper() + nm[1:]}: a one-storey shed as the inset draws it (its doors reconstructed).",
                           name=nm, box=box, storeys=[4.2], wall="boards",
                           roof={"kind": "gable", "h": 1.6, "eave": 0.3, "covering": "shingle",
                                 "ridge": "y" if box[3] - box[1] > box[2] - box[0] else "x"},
                           faces={k: face({"n": n, "margin": 2.0}, [win("door_flat", 2.8, 3.2, 0.0)]) if k in ("S", "W") else "blank"
                                  for k in ("S", "N", "E", "W")}))
    # the six furnaces along the east wall, each with its stack at its west end (the inset's circle)
    towers = []
    for y in (322, 440, 548, 683, 793, 900):
        u, v = urm_px(393, y)
        towers.append(part("inferred", src,
                           "The stack of one of the six furnaces the inset draws along the mill's east side in brick (pink), "
                           "at the end it marks with a circle; its height is reconstructed.",
                           name="a furnace stack", at=[u, v], z0=0.0, plan="square", wall="brick_red",
                           stages=[{"w": 1.5, "h": 4.0, "cornice_proj": 0.1}, {"w": 1.2, "h": 14.0, "cornice_proj": 0.15}],
                           cap={"kind": "flat"}))
    for x in (300, 450):
        u, v = urm_px(x, 945)
        towers.append(part("inferred", src,
                           "The stack of one of the two small brick works the inset draws at the mill's north end.",
                           name="a boiler stack", at=[u, v], z0=0.0, plan="square", wall="brick_red",
                           stages=[{"w": 1.3, "h": 15.0, "cornice_proj": 0.15}], cap={"kind": "flat"}))
    comp = {
        "confidence": "inferred",
        "fire": {"fate": "survived", "left": "whole", "sources": [ANDREAS],
                 "note": "Far south-west of the burnt district; the company ran on after the fire (Andreas vol. 2, p. 677)."},
        "blocks": blocks, "towers": towers,
        "note": "The Union Rolling Mill as the 1868-9 Sanborn atlas plans it in an inset of sheet 24: a frame mill of one "
                "and a half storeys, about 110 by 155 m (360 by 510 ft) at the inset's own scale, six furnaces in brick "
                "along its east side, two trains of rolls down its middle, engines of 30, 60, 12 and 80 horse-power, "
                "three water tanks, and sheds on the switches to the south and on the west. Heights, openings and the "
                "roof's form are reconstructed.",
        "sources": [SANBORN, ANDREAS, EDWARDS, GREATCHICAGOFIRE],
    }
    # Placed by the inset's own neighbours: the Chicago Plate & Bar Mill 160 ft north of it, which Edwards
    # puts at 'Ashland av. se. cor. Archer av.', and the south fork just east of it.
    archer = (-2275.4, -5368.4)       # the plan's Archer Road at the Ashland line
    plate_bar_depth = (1640 - 1170) * S_PX
    n_top = archer[1] - 10.0 - plate_bar_depth - 160 * 0.3048
    fork = [(-2188.23, -5388.02), (-1981.54, -6950.0)]   # plan.json rivers: south_fork_outer_extension, 44 m wide
    t = (n_top - 30 - fork[0][1]) / (fork[1][1] - fork[0][1])
    bank = fork[0][0] + t * (fork[1][0] - fork[0][0]) - 22.0
    e_east = bank - 8.0
    u_east = A[2]
    v_top = C[3]
    e0, n0 = e_east - u_east, n_top - v_top
    poly = [list(urm_px(x, y)) for x, y in ((155, 185), (610, 185), (610, 30), (715, 30), (715, 130), (760, 130),
                                            (760, 185), (722, 185), (722, 605), (935, 605), (935, 695), (722, 695),
                                            (722, 872), (545, 872), (545, 995), (230, 995), (230, 755), (155, 755))]
    pos = position(e0, n0, 0.0, "On the south fork of the South Branch, south of Archer Avenue, east of the line of Ashland Avenue.",
                   "inferred", [SANBORN, EDWARDS, ANDREAS, MITCHELL],
                   "Andreas (vol. 2, p. 677): land bought in 1862 'on the south fork of the South Branch ... near Thirty-fifth "
                   "Street and Ashland Avenue'. The Sanborn inset puts the Chicago Plate & Bar Mill 160 ft north of it and the "
                   "river just east; Edwards 1871 puts the Plate & Bar Mill at 'Ashland av. se. cor. Archer av.'. The mill is "
                   "set south of that corner by the inset's distances and 8 m west of the plan's south fork, whose course "
                   "south of Thirty-first Street is itself reconstructed (plan.json: south_fork_outer_extension). That places "
                   "it about half a mile north of Andreas's 'near Thirty-fifth Street' (recorded as a disagreement).",
                   "Read from the inset's distances against the plan's Archer Road and its reconstructed south fork; neither "
                   "end is a traced control.")
    phase = {
        "id": "rolling_mill_1862_1871",
        "documented_range": {"from": "1862-07-04", "to": "1871-12-31", "confidence": "attested", "sources": [ANDREAS],
                             "note": "'The mill ... was put into operation on July 4, of that year' (1862; Andreas vol. 2, p. 677); "
                                     "it ran on through the fire."},
        "build_note": "Built T-4175 (2026-12-14) on the landmark_1871 archetype from the 1868-9 Sanborn inset; no picture.",
        "history": "Andros B. Stone of Cleveland bought this ground on the south fork in 1862 and opened the mill on the "
                   "Fourth of July that year to re-roll worn iron rails for the railroads, about fifty tons a day. In July "
                   "1871 the company took forty businessmen out by special train to see its new Bessemer steel works. It "
                   "stood about four miles from the Court House, and the fire never came near it.",
        "position": pos,
        "footprint": {"polygon": poly, "confidence": "inferred", "sources": [SANBORN],
                      "note": "The mill and its sheds as the Sanborn inset draws them, at the inset's own scale."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "union_rolling_mill_1871", "The Union Rolling Mill",
        {"value": "mill", "confidence": "attested", "sources": [SANBORN, EDWARDS, ANDREAS],
         "note": "'Union Rolling Mill' (Sanborn 1868-9, sheet 24 inset); the Union Rolling Mill Co., A. B. Stone president, "
                 "William Chisholm secretary, Thomas Robinson superintendent (Edwards 1871)."},
        {"value": 1862, "confidence": "attested", "sources": [ANDREAS],
         "note": "Opened 4 July 1862 (Andreas vol. 2, p. 677)."},
        "THE UNION ROLLING MILL, built by T-4175 for the 1871 scene: the iron rail mill Andros B. Stone opened on the south "
        "fork of the South Branch in 1862 (Andreas vol. 2, p. 677). Its plan is the 1868-9 Sanborn atlas's inset on sheet 24 "
        "(a frame mill of one and a half storeys, six brick furnaces, two trains of rolls, sheds on the switches). Andreas says "
        "the company rolled its first steel rails in 1872; the Chicago History Museum's fire timeline has businessmen shown "
        "its new Bessemer steel works on 28 July 1871, which the 1868-9 survey predates. No plan or picture of that "
        "converter house has been found, so the mill is built as the survey draws it, without one. Heights and "
        "openings are reconstructed.",
        phase)


BUILDERS = [standard_club, lull_holmes, union_rolling_mill]


def all_records():
    return [b() for b in BUILDERS]


def world_poly(rec):
    p = rec["phases"][0]["position"]
    e, n = p["utm_e"] - ORIGIN_E, p["utm_n"] - ORIGIN_N
    th = math.radians(p["rotation_deg"]); c, s = math.cos(th), math.sin(th)
    return [(round(e + u * c + v * s, 1), round(n - u * s + v * c, 1)) for u, v in rec["phases"][0]["footprint"]["polygon"]]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--probe", action="store_true")
    ap.add_argument("--only")
    a = ap.parse_args()
    for rec in all_records():
        if a.only and rec["id"] not in a.only.split(","):
            continue
        if a.probe:
            print(rec["id"], world_poly(rec))
            continue
        out = ROOT / "data/structures" / f"{rec['id']}.json"
        out.write_text(json.dumps(rec, indent=1, ensure_ascii=False) + "\n")
        print("wrote", out.relative_to(ROOT))


if __name__ == "__main__":
    main()
