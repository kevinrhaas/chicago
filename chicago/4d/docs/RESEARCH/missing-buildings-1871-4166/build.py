#!/usr/bin/env python3
"""T-4166 (Kevin 2026-12-12): the 1871 buildings the bird's-eye and church rounds left out.

    python3 docs/RESEARCH/missing-buildings-1871-4166/build.py          # write data/structures/<id>.json
    python3 docs/RESEARCH/missing-buildings-1871-4166/build.py --probe  # print where each lands

Kevin, 2026-12-12: "Ok yes please file all these tickets you have In The doc put them in queue
and start working them in parallel". The ticket gathers the leftovers of T-4005, T-4157, T-4160
and T-3924..T-3927: the Great Central Depot's passenger house and towers, Davis's key 31 (the
North Side gas works), the Adams House, Kehilath Anshe Maarab's synagogue, Grace Methodist
Church, and Trinity Church's neighbours.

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
LIBERTY = "L-1871-missing-buildings-4166"
SETBACK = 0.3

DAVIS = "davis_harpers_1871_birds_eye_view"
ANDREAS = "andreas_1885_v2"
EDWARDS = "edwards_chicago_directory_1871"
MITCHELL = "mitchell_1870_chicago_map"
ADAMS_PLATE = "andreas_1885_v2_adams_house_plate"
GRACE_PLATE = "andreas_1885_v2_grace_methodist_church_ruins_plate"
TRINITY_PLATE = "andreas_1885_v2_trinity_church_plate"
GC_1868 = "andreas_1885_v2_great_central_depot_1868_plate"
COLBERT = "colbert_chamberlin_1871_great_conflagration"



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


PLAN_REASON = ("Set on the 1871 plan's street lines (traced from Mitchell's 1870 map) at the corner the texts "
               "name; no platted corner or traced frontage for the 1871 city is in data/traces/street_control.json "
               "to recompute it from.")


def record(sid, name, function, built, research_note, phase):
    return {"id": sid, "name": name, "archetype": "landmark_1871", "function": function, "built": built,
            "research_note": research_note, "phases": [phase]}


# --------------------------------------------------------------------------- the Adams House

def adams_house():
    # NE corner of Lake Street and Michigan Avenue: Michigan's east building line, Lake's north one
    me, mhw, mb = place.ns_info(1113.5, -100.0)
    ln, lhw = place.ew_info(1100.0, -116.0)
    e0 = me + mhw + SETBACK
    n0 = ln + lhw + SETBACK
    rot = 359.0   # between Michigan Avenue's tilt here (-2.0 deg) and Lake Street's (0)
    W, D = 42.0, 20.0          # Lake Street front (14 bays) by Michigan Avenue front (7 bays)
    split = 13.0               # the pale corner section's four bays, then the darker ten
    up = [win("flat", 1.45, 2.5, 0.5, "segment"), win("flat", 1.45, 2.4, 0.9, "segment"),
          win("flat", 1.4, 2.3, 0.7, "segment"), win("flat", 1.35, 2.2, 0.6, "segment")]
    up_dark = [dict(w, w=1.1, hood="cornice") for w in up]
    storeys = [4.8, 3.7, 3.6, 3.5, 3.4]
    cornice = {"kind": "bracketed", "proj": 1.1, "brackets": 0.8}
    roof = {"kind": "flat", "covering": "tin"}
    src = [ADAMS_PLATE]
    blocks = [
        part("attested", src,
             "The corner section in pale brick: four bays to Lake Street and seven to Michigan Avenue, five "
             "storeys under the bracketed cornice, shop fronts in the ground storey and segment-headed "
             "windows over them, as Andreas's engraving draws it: built in a pale painted or stone face, as the "
             "engraving draws it light and the rest of the front a shade darker; the material is reconstructed, its "
             "tone warmed toward the cream brick beside it (T-4626).",
             name="the corner section", box=[0.0, 0.0, split, D], storeys=storeys, wall="limestone_pale",
             belts=[1], water_table=0.3, cornice=cornice, roof=roof,
             faces={
                 "S": face({"at": even(4, split, 1.6)}, [win("store", 2.3, 3.5, 0.3)] + up),
                 "W": face({"at": even(7, D, 1.7)}, [win("store", 2.2, 3.5, 0.3)] + up,
                           override=[{"bays": [3], "storeys": [0], "kind": "door_flat", "w": 1.6, "h": 3.2, "sill": 0.0}],
                           awnings=[0, 1, 2, 4, 5, 6]),
                 "N": "blank", "E": "none"}),
        part("attested", src,
             "The longer section east along Lake Street, ten bays drawn a shade darker than the corner, round-arched "
             "windows and the hotel's doors in its ground storey behind the columned porch, as the engraving "
             "draws it; the colour is reconstructed: the city's cream common brick (T-4626), so that the house reads "
             "as the one building the engraving draws under one cornice, where a red front read as a second building.",
             name="the hotel's Lake Street front", box=[split, 0.0, W, D], storeys=storeys, wall="brick_cream",
             belts=[1], water_table=0.3, cornice=cornice, roof=roof,
             faces={
                 "S": face({"at": even(10, W - split, 1.45)},
                           [win("round", 1.3, 3.3, 0.7, "arch")] + up_dark,
                           override=[{"bays": [4, 5], "storeys": [0], "kind": "door_round", "w": 1.7, "h": 3.7, "sill": 0.0}]),
                 "E": face({"at": even(6, D, 2.0)}, [win("segment", 1.1, 2.6, 0.9)] + up_dark),
                 "N": "blank", "W": "none"}),
    ]
    comp = {
        "confidence": "inferred",
        "fire": {"fate": "burned", "left": "walls", "sources": [ANDREAS],
                 "note": "Kept by Pearce & Benjamin 'until destroyed in October, 1871' (Andreas vol. 2, p. 503); "
                         "that its brick walls stood is reconstructed."},
        "blocks": blocks,
        "tint": {"marble_wall": [1.0, 0.92, 0.78]},   # T-4626: the pale corner warmed toward the cream brick
        "porches": [part("attested", src,
                         "The columned porch along the hotel's doors on Lake Street, an iron railing round its "
                         "top, as the engraving draws it.",
                         block=1, face="S", s0=0.3, s1=21.0, z0=0.0, h=4.6, depth=2.4, columns=8, column_r=0.16,
                         slab=0.35, balcony={"kind": "iron"}, capitals=True)],
        "steps": [part("inferred", src, "Steps up to the hotel's doors behind the porch (their rise reconstructed).",
                       block=1, face="S", s0=11.6, s1=16.6, n=2)],
        "sheet": "adams_house_1871",
        "lettered": [
            part("attested", src, "'ADA', the first of 'ADAMS' (one letter over each bay), lettered on the wall between the second and third storeys of the "
                 "Lake Street front, as Andreas's engraving draws it; the letters' face and colour are "
                 f"reconstructed, dark on both sections as the engraving draws them ({LIBERTY}).",
                 board="adams_s", block=0, face="S", s0=3.3, s1=13.0, z=[8.15, 9.3], d=0.04),
            part("attested", src, "'MS' and 'HOUSE' on, one letter over each bay along the same front, as the engraving draws it; "
                 f"face and colour reconstructed, dark as the engraving draws them ({LIBERTY}).",
                 board="house_s", block=1, face="S", s0=0.0, s1=23.2, z=[8.15, 9.3], d=0.04),
            part("attested", src, "'ADAMS HOUSE' across the Michigan Avenue front between the same storeys, as "
                 f"the engraving draws it; face and colour reconstructed, dark as the engraving draws them ({LIBERTY}).",
                 board="adams_house_w", block=0, face="W", s0=1.0, s1=15.0, z=[8.15, 9.3], d=0.04),
            part("attested", src, "'GENERAL RAIL ROAD TICKET OFFICE' over the corner shop on Lake Street: the "
                 "engraving letters it on the shop's awning; it is painted here on a board over the shop "
                 f"windows ({LIBERTY}).",
                 board="ticket_office", block=0, face="S", s0=0.8, s1=12.6, z=[3.95, 4.65], d=0.05),
        ],
        "note": "Built to the engraving 'ADAMS HOUSE' in Andreas's History of Chicago (vol. 2, p. 504): five "
                "storeys of brick at the corner, fourteen bays along one front and seven along the other, the "
                "name lettered on both, shops and a railroad ticket office at the corner, the hotel's columned "
                "porch along its longer front. Which front is which is read from the view (the corner nearest "
                "the eye, with the ticket office, taken as Lake and Michigan), inferred.",
        "sources": [ADAMS_PLATE, ANDREAS, EDWARDS],
    }
    pos = position(e0, n0, rot, "North-east corner of Lake Street and Michigan Avenue.", "attested",
                   [EDWARDS, ANDREAS, MITCHELL],
                   "'Adams House, Pearce & Benjamin, proprs. Lake, ne. cor. Michigan av.' (Edwards's 1871 directory). "
                   "Set on the corner's building lines: its Michigan Avenue front on the avenue's east line, its "
                   "Lake Street front on the street's north line.", PLAN_REASON)
    phase = {
        "id": "hotel_1858_1871",
        "documented_range": {"from": "1858-09-01", "to": "1871-10-09", "confidence": "attested", "sources": [ANDREAS],
                             "note": "Built in 1857 by Hugh Maher and opened in the autumn of 1858; kept by Pearce & "
                                     "Benjamin until it was destroyed in October 1871 (Andreas vol. 2, pp. 503-504)."},
        "build_note": "Built T-4166 (2026-12-12) on the landmark_1871 archetype from Andreas's engraving.",
        "history": "The Adams House stood across Michigan Avenue from the lake front, a few steps from the Great "
                   "Central Depot. Travellers off the trains filled its rooms, and a railroad ticket office kept "
                   "the corner shop. It burned in the Great Fire.",
        "position": pos,
        "footprint": {"polygon": [[0, 0], [W, 0], [W, D], [0, D]], "confidence": "reconstructed", "sources": [ADAMS_PLATE],
                      "note": f"{W} m on Lake Street by {D} m on Michigan Avenue: the engraving's fourteen and seven bays "
                              f"through its solved camera. No text read gives the lot ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "adams_house_1871", "The Adams House, Lake Street and Michigan Avenue",
        {"value": "hotel", "confidence": "attested", "sources": [EDWARDS, ANDREAS],
         "note": "'Adams House, Pearce & Benjamin, proprs.' (Edwards 1871); the hotel 'erected by Hugh Maher' "
                 "(Andreas vol. 2, p. 503)."},
        {"value": 1857, "confidence": "attested", "sources": [ANDREAS],
         "note": "Built in 1857 by Hugh Maher; opened in the autumn of 1858 (Andreas vol. 2, p. 503)."},
        "THE ADAMS HOUSE, built by T-4166 for the 1871 scene: the hotel at the north-east corner of Lake "
        "Street and Michigan Avenue (Edwards 1871), built by Hugh Maher in 1857 and kept by Pearce & "
        "Benjamin from 1858 until the fire (Andreas vol. 2, pp. 503-504). Andreas engraves it (p. 504): five "
        "storeys, a pale corner section and a darker longer front, its name lettered across both fronts, a "
        "'General Rail Road Ticket Office' at the corner and a columned porch along the hotel's doors. A "
        "camera is solved on the engraving in data/reference_views/adams_house_1871/.",
        phase)


# --------------------------------------------------------------------------- Grace Methodist Church

def grace_methodist():
    le, lhw, lb = place.ns_info(443.0, 1115.0)
    cn, chw = place.ew_info(420.0, 1095.0)
    rot = lb % 360.0
    W, D = 40.0, 22.0          # along Chicago Avenue by along La Salle Street
    e_line = le - lhw - SETBACK
    e0 = e_line - W
    n0 = cn + chw + SETBACK
    src = [GRACE_PLATE]
    stone = "limestone_rubble"
    trim = {"kind": "light", "proj": 0.3, "material": "stone_trim"}
    def buttresses(*ss, w=1.5, proj=1.1):
        return [{"s": x, "w": w, "proj": proj, "joints": False} for x in ss]
    blocks = [
        part("attested", src,
             "The nave's long side on Chicago Avenue, of rock-faced stone between buttresses, two tall pointed "
             "windows and a low pair by the west end, as Andreas's engraving of the ruins draws it; its walls' "
             "height is read off the ruins, its roof reconstructed (the ruins have lost it).",
             name="the nave", box=[10.0, 0.0, W, D], storeys=[15.0], wall=stone, water_table=0.6, cornice=trim,
             roof={"kind": "gable", "h": 9.0, "eave": 0.4, "covering": "slate", "ridge": "x"},
             faces={"S": face({"at": [1.3, 2.8, 7.8, 12.8]}, [win("pointed", 1.7, 7.6, 5.7)],
                              override=[{"bays": [0, 1], "storeys": [0], "kind": "pointed", "w": 1.0, "h": 4.6, "sill": 5.2}],
                              pilasters=buttresses(5.3, 10.3, 15.4)),
                    "N": face({"at": [2.8, 7.8, 12.8]}, [win("pointed", 1.7, 7.6, 5.7)]),
                    "E": face({"at": [17.0]}, [win("pointed", 3.0, 8.0, 5.5)]), "W": "none"}),
        part("attested", src,
             "The tall west end, its wall to Chicago Avenue with a great pointed window and a buttress rising to "
             "a pinnacle, as the engraving draws it standing to about 22 m in the ruins; its gable and roof are "
             "reconstructed.",
             name="the west end", box=[0.0, -0.6, 10.0, D + 0.6], storeys=[7.0, 14.5], wall=stone, water_table=0.6,
             cornice=trim, roof={"kind": "gable", "h": 6.0, "eave": 0.4, "covering": "slate", "ridge": "y"},
             faces={"S": face({"at": [3.1]}, [win("pointed", 1.2, 3.0, 2.5), win("pointed", 2.4, 11.0, 0.6)], pilasters=buttresses(0.6, 9.4)),
                    "N": face({"at": [5.0]}, [win("pointed", 1.2, 3.0, 2.5), win("pointed", 2.4, 9.0, 1.5)]),
                    "W": face({"at": even(3, D + 1.2, 5.0)}, [win("pointed", 1.2, 3.0, 2.5), win("pointed", 1.4, 6.0, 1.5)]),
                    "E": "blank"}),
        part("attested", src,
             "The square tower at the corner of La Salle Street and Chicago Avenue, broad and buttressed, with "
             "pointed lights, standing a little above the walls as the ruins engraving draws it: the church was "
             "finished 'except the tower and spire' (Andreas vol. 2, p. 425), so it is built unfinished, its top "
             "flat, without its spire.",
             name="the unfinished tower", box=[26.5, -1.0, W + 0.4, 12.5], storeys=[10.0, 13.0], wall=stone,
             water_table=0.6, cornice={"kind": "light", "proj": 0.35, "material": "stone_trim"},
             roof={"kind": "flat", "covering": "stone_trim"},
             faces={"S": face({"at": [3.7, 9.9]}, [win("pointed", 1.2, 3.4, 5.0), win("pointed", 1.4, 8.0, 1.5)],
                              pilasters=buttresses(0.9, 6.8, 13.0, w=1.8, proj=1.4)),
                    "E": face({"at": [6.75]}, [win("door_pointed", 2.6, 5.0, 0.0), win("pointed", 1.4, 8.0, 1.5)],
                              pilasters=buttresses(0.9, 12.6, w=1.8, proj=1.4)),
                    "W": face({"at": [6.75]}, [win("pointed", 1.2, 3.4, 5.0), win("pointed", 1.4, 8.0, 1.5)]),
                    "N": "blank"}),
        part("reconstructed", [ANDREAS],
             "The chapel of 1863-64 at the north-east corner of the lots (Andreas vol. 2, p. 424), a lower stone "
             "block behind the church on La Salle Street; its form is reconstructed.",
             name="the chapel", box=[26.0, D, W, 40.0], storeys=[7.5], wall=stone,
             water_table=0.5, cornice={"kind": "light", "proj": 0.25, "material": "stone_trim"},
             roof={"kind": "gable", "h": 5.0, "eave": 0.35, "covering": "slate", "ridge": "x"},
             faces={"E": face({"at": [9.0]}, [win("door_pointed", 1.8, 3.4, 0.0)]),
                    "N": face({"at": even(3, 14.0, 3.0)}, [win("pointed", 1.2, 3.6, 1.8)]),
                    "S": "none", "W": face({"at": [9.0]}, [win("pointed", 1.6, 4.0, 1.8)])}),
    ]
    towers = [part("attested", src,
                   "The buttress at the west end rising to a pinnacle above the wall, as the engraving draws it.",
                   name="the west end's pinnacle", at=[6.6, -1.2], z0=0.0, plan="square", wall=stone,
                   stages=[{"w": 1.8, "h": 25.5, "cornice_proj": 0.2}], cap={"kind": "pyramid", "h": 4.0, "covering": "stone_trim"})]
    comp = {
        "confidence": "inferred",
        "fire": {"fate": "burned", "left": "walls", "sources": [GRACE_PLATE, ANDREAS],
                 "note": "Burned on 9 October 1871 (Andreas vol. 2, p. 425); Andreas engraves its standing stone walls."},
        "blocks": blocks, "towers": towers,
        "note": "Built to Andreas's engraving of the church's ruins (vol. 2, p. 425) and his account: 'of stone, "
                "rock-faced, of the English-Gothic style', seating a thousand, on the north-west corner of La "
                "Salle Street and Chicago Avenue, the chapel at the lots' north-east corner. Its plan, heights and "
                "roofs are reconstructed.",
        "sources": [GRACE_PLATE, ANDREAS, EDWARDS],
    }
    pos = position(e0, n0, rot, "North-west corner of La Salle Street and Chicago Avenue.", "attested",
                   [ANDREAS, EDWARDS, MITCHELL],
                   "'Lots on the northwest corner of La Salle Street and Chicago Avenue' (Andreas vol. 2, p. 424); "
                   "'Grace Methodist Church, Chicago av. cor. LaSalle' (Edwards 1871). Set on the corner's building "
                   "lines, its front on La Salle Street.", PLAN_REASON)
    phase = {
        "id": "church_1868_1871",
        "documented_range": {"from": "1868-04-01", "to": "1871-10-09", "confidence": "attested", "sources": [ANDREAS],
                             "note": "Foundations 1866, walls 1867, finished in the spring of 1868 but for the tower and "
                                     "spire; burned 9 October 1871 (Andreas vol. 2, pp. 424-425)."},
        "build_note": "Built T-4166 (2026-12-12) on the landmark_1871 archetype from Andreas's engraving of the ruins.",
        "history": "Grace Methodist Church was new in 1871, a rock-faced stone church for a thousand people. Its "
                   "tower still waited for its spire when the fire took the North Side.",
        "position": pos,
        "footprint": {"polygon": [[0, -1.6], [W + 0.4, -1.6], [W + 0.4, 40.0], [26.0, 40.0], [26.0, D + 0.6], [0, D + 0.6]],
                      "confidence": "reconstructed", "sources": [GRACE_PLATE, ANDREAS],
                      "note": f"The church {W} m along Chicago Avenue by {D} m on La Salle Street, the chapel north of it "
                              f"on La Salle Street; sized for a thousand seats, reconstructed ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "grace_methodist_church_1871", "Grace Methodist Episcopal Church, La Salle Street and Chicago Avenue",
        {"value": "church", "confidence": "attested", "sources": [ANDREAS, EDWARDS],
         "note": "Grace Methodist Episcopal Church (Andreas vol. 2, p. 424; Edwards 1871)."},
        {"value": 1867, "confidence": "attested", "sources": [ANDREAS],
         "note": "Foundations laid 1866, superstructure 1867, finished spring 1868 (Andreas vol. 2, p. 424)."},
        "GRACE METHODIST EPISCOPAL CHURCH, built by T-4166 for the 1871 scene: on the north-west corner of La "
        "Salle Street and Chicago Avenue (Andreas vol. 2, p. 424; Edwards 1871), a chapel of 1863-64 at the "
        "lots' north-east corner and the church of stone, rock-faced, English Gothic, finished in 1868 'except "
        "the tower and spire', burned on 9 October 1871. Andreas engraves the ruins (p. 425): the long side "
        "with its buttresses and pointed windows, the gabled west end and the square tower at the corner. A "
        "camera is solved on the engraving in data/reference_views/grace_methodist_church_1871/.",
        phase)


# --------------------------------------------------------------------------- KAM synagogue

def kam_synagogue():
    we, whw, wb = place.ns_info(984.5, -1650.0)
    pn, phw = place.ew_info(970.0, -1659.0)
    rot = wb % 360.0
    W, D = 30.0, 16.5
    e0 = we - whw - SETBACK - W
    n0 = pn + phw + SETBACK
    src = [ANDREAS]
    comp = {
        "confidence": "reconstructed",
        "fire": {"fate": "survived", "left": "whole", "sources": [ANDREAS],
                 "note": "South of the burnt district: the fire's southern edge stopped short of Peck Court."},
        "blocks": [part("reconstructed", src,
                        "Grace Church's old frame building, moved to this lot and enlarged in the late 1850s "
                        "(Andreas vol. 2, p. 410) and sold to the congregation after Grace's new church was "
                        "dedicated in 1869: a gable-fronted frame church with pointed windows. No picture of it "
                        f"was found, so its form is reconstructed ({LIBERTY}).",
                        name="the synagogue", box=[0.0, 0.0, W, D], storeys=[8.0], wall="clapboard",
                        water_table=0.5, cornice={"kind": "light", "proj": 0.3, "material": "wood_trim"},
                        roof={"kind": "gable", "h": 6.0, "eave": 0.5, "covering": "shingle", "ridge": "x"},
                        faces={"E": face({"at": [3.5, 8.25, 13.0]}, [win("pointed", 1.3, 4.2, 2.0)],
                                         override=[{"bays": [1], "storeys": [0], "kind": "door_pointed", "w": 2.2, "h": 3.8, "sill": 0.0}]),
                               "S": face({"at": even(6, W, 3.0)}, [win("pointed", 1.2, 4.4, 2.0)]),
                               "N": face({"at": even(6, W, 3.0)}, [win("pointed", 1.2, 4.4, 2.0)]),
                               "W": "blank"})],
        "towers": [part("reconstructed", src, "A small wooden belfry on the front gable, as the period's frame "
                        f"churches had; reconstructed ({LIBERTY}).",
                        name="the belfry", at=[W - 1.6, D / 2], z0=11.0, plan="square", wall="clapboard",
                        stages=[{"w": 2.6, "h": 3.2, "openings": {"kind": "pointed", "w": 0.8, "h": 1.8, "sill": 0.8, "louvre": True}, "cornice_proj": 0.2}],
                        cap={"kind": "pyramid", "h": 2.6, "covering": "shingle"}, finial=0.8)],
        "steps": [part("reconstructed", src, "Steps up to the door (reconstructed).", block=0, face="E", s0=7.0, s1=9.5, n=3)],
        "note": "Kehilath Anshe Maarab's synagogue at the corner of Wabash Avenue and Peck Court, the old Grace "
                "Church building the congregation bought (Andreas vol. 2). Every part of its form is reconstructed.",
        "sources": [ANDREAS, EDWARDS],
    }
    pos = position(e0, n0, rot, "North-west corner of Wabash Avenue and Peck Court.", "attested", [ANDREAS, EDWARDS, MITCHELL],
                   "Grace Church's lot 'at the northwest corner of Wabash Avenue and Peck Court', its old building "
                   "'sold to a Jewish congregation, Kehilath Anshe Maarab' (Andreas vol. 2, p. 410), who moved 'in "
                   "1868 to the corner of Wabash Avenue and Peck Court' (vol. 2, p. 446); Edwards 1871: 'Peck court "
                   "and Wabash av.'. Set on the corner's building lines, its front on Wabash Avenue.", PLAN_REASON)
    phase = {
        "id": "synagogue_1868_1871",
        "documented_range": {"from": "1868-01-01", "to": "1871-10-09", "confidence": "attested", "sources": [ANDREAS],
                             "note": "The congregation moved here in 1868 (Andreas vol. 2, p. 446). The scene's phase ends "
                                     "with the fire, which did not reach it."},
        "build_note": "Built T-4166 (2026-12-12) on the landmark_1871 archetype; no picture found, form reconstructed.",
        "history": "Chicago's oldest Jewish congregation, the Men of the West, worshipped here in Grace Church's old "
                   "frame building, which they bought when Grace built anew. The fire stopped short of it.",
        "position": pos,
        "footprint": {"polygon": [[0, 0], [W, 0], [W, D], [0, D]], "confidence": "reconstructed", "sources": [ANDREAS],
                      "note": f"{D} m on Wabash Avenue by {W} m along Peck Court, a moved and enlarged 1850s church; "
                              f"reconstructed ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "kam_synagogue_1871", "Kehilath Anshe Maarab synagogue, Wabash Avenue and Peck Court",
        {"value": "church", "confidence": "attested", "sources": [ANDREAS, EDWARDS],
         "note": "The synagogue of Kehilath Anshe Maarab ('Congregation of Men of the West', Edwards 1871; "
                 "Rev. Liebman Adler)."},
        {"value": 1857, "confidence": "inferred", "sources": [ANDREAS],
         "note": "Grace Church's old building, moved to the lot secured in 1857 and enlarged (Andreas vol. 2, p. 410); "
                 "the year of the move is not given."},
        "KEHILATH ANSHE MAARAB, built by T-4166 for the 1871 scene: the congregation moved in 1868 to the corner of "
        "Wabash Avenue and Peck Court (Andreas vol. 2, p. 446) into Grace Episcopal Church's old building, which "
        "Grace had moved to its lot at the north-west corner and enlarged, and sold to the congregation after its "
        "new church was dedicated in 1869 (vol. 2, p. 410). No picture of the building was found in Andreas, the "
        "Newberry's Clark album or the Library of Congress, so its form is reconstructed as a frame church.",
        phase)


# --------------------------------------------------------------------------- North Side gas works

def north_side_gas_works():
    # The block Andreas names: Hawthorne Avenue (the canal bank's street, not drawn), Haines Street
    # (drawn on Goose Island; its line carried east across the canal), Hobbie Street (its line carried
    # west of Crosby) and Crosby Street, with each street's 6.5 m half-width taken off.
    e0, n0 = -735.0, 1635.0
    poly = [[0.0, 0.0], [173.5, 0.0], [105.4, 112.3], [0.0, 54.4]]
    src = [DAVIS, ANDREAS]
    seg = win("segment", 1.6, 3.0, 1.9)
    blocks = [
        part("inferred", src, "The long retort house by the canal, two storeys of brick with a stack at its end, "
             "as Davis draws the works' tall building behind the gasholders; its size and openings are reconstructed.",
             name="the retort house", box=[4.0, 6.0, 22.0, 46.0], storeys=[5.5, 4.5], wall="brick_red",
             cornice={"kind": "light", "proj": 0.25, "material": "stone_trim"},
             roof={"kind": "gable", "h": 4.0, "eave": 0.4, "covering": "slate", "ridge": "y"},
             faces={"E": face({"n": 8, "margin": 2.5}, [seg, win("segment", 1.4, 2.6, 1.0)]),
                    "W": face({"n": 8, "margin": 2.5}, [seg, win("segment", 1.4, 2.6, 1.0)]),
                    "S": face({"at": [9.0]}, [win("door_round", 3.6, 4.6, 0.0), win("segment", 1.4, 2.6, 1.0)]),
                    "N": "blank"}),
        part("reconstructed", src, "The louvred ventilator along the retort house's ridge (reconstructed).",
             name="the retort house's ridge ventilator", box=[11.8, 8.0, 14.2, 44.0], z0=14.0, storeys=[1.2], wall="boards",
             roof={"kind": "gable", "h": 0.7, "eave": 0.3, "covering": "slate", "ridge": "y"},
             faces={"E": face({"n": 10, "margin": 1.5}, [win("flat", 1.6, 0.7, 0.25)]),
                    "W": face({"n": 10, "margin": 1.5}, [win("flat", 1.6, 0.7, 0.25)]), "N": "blank", "S": "blank"}),
        part("inferred", src, "The smaller works building beside it, as Davis draws a lower block left of the "
             "retort house; size reconstructed.",
             name="the purifying house", box=[28.0, 8.0, 48.0, 26.0], storeys=[6.0], wall="brick_red",
             cornice={"kind": "light", "proj": 0.2, "material": "stone_trim"},
             roof={"kind": "gable", "h": 3.0, "eave": 0.4, "covering": "slate", "ridge": "x"},
             faces={"S": face({"n": 5, "margin": 2.5}, [win("segment", 1.3, 2.4, 1.8)]),
                    "N": face({"n": 5, "margin": 2.5}, [win("segment", 1.3, 2.4, 1.8)]),
                    "E": face({"at": [9.0]}, [win("door_flat", 3.0, 3.6, 0.0)]), "W": "blank"}),
        part("reconstructed", [ANDREAS], "The works' office at the gate on Crosby Street (reconstructed).",
             name="the office", box=[136.0, 4.0, 146.0, 13.0], storeys=[3.5, 3.3], wall="brick_red",
             cornice={"kind": "bracketed", "proj": 0.4, "material": "stone_trim", "brackets": 0.9},
             roof={"kind": "hip", "h": 2.2, "eave": 0.4, "covering": "tin_dark"},
             faces={"S": face({"n": 3, "margin": 2.0}, [win("door_flat", 1.1, 2.6, 0.0, "cornice"), win("segment", 1.0, 2.0, 0.8)]),
                    "E": face({"n": 2, "margin": 2.5}, [win("segment", 1.0, 2.2, 0.9), win("segment", 1.0, 2.0, 0.8)]),
                    "N": "blank", "W": "blank"}),
    ]

    def holder(name, at, r, lift, note_extra):
        hs = [
            part("inferred", src, f"{name}'s round brick tank, as Davis draws two gasholders side by side at key 31; "
                 f"their width is read off his drawing against the canal, the tank's height reconstructed.{note_extra}",
                 name=f"{name}'s tank", at=at, z0=0.0, plan="round", wall="brick_red",
                 stages=[{"w": 2 * r, "h": 5.5, "cornice_proj": 0.3}], cap={"kind": "flat"}),
            part("reconstructed", src, f"{name}'s iron bell standing up out of the tank (reconstructed).",
                 name=f"{name}'s bell", at=at, z0=5.8, plan="round", wall="wrought_iron",
                 stages=[{"w": 2 * r - 1.0, "h": lift, "cornice": False}], cap={"kind": "dome", "h": 2.0, "covering": "tin_dark"}),
        ]
        for k in range(6):
            a = 2 * math.pi * k / 6
            hs.append(part("inferred", src, f"One of the upright guide columns round {name}, as Davis draws posts "
                           "standing up round each holder; their number and height are reconstructed.",
                           name=f"{name}'s guide column", at=[round(at[0] + (r + 0.6) * math.cos(a), 2), round(at[1] + (r + 0.6) * math.sin(a), 2)],
                           z0=0.0, plan="square", wall="wrought_iron", stages=[{"w": 0.6, "h": 15.0, "cornice": False}],
                           cap={"kind": "flat"}))
        return hs

    towers = (holder("the south gasholder", [75.0, 28.0], 15.0, 5.0, "")
              + holder("the north gasholder", [108.0, 56.0], 14.0, 6.5, "")
              + [part("inferred", src, "The works' tall chimney, as Davis draws a smoking stack by the gasholders.",
                      name="the chimney", at=[26.0, 40.0], z0=0.0, plan="square", wall="brick_red",
                      stages=[{"w": 2.6, "h": 3.0, "cornice_proj": 0.15}, {"w": 2.0, "h": 25.0, "cornice_proj": 0.25}],
                      cap={"kind": "flat"}),
                 part("inferred", src, "The stack at the retort house's end, as Davis draws it.",
                      name="the retort house's stack", at=[13.0, 49.0], z0=0.0, plan="square", wall="brick_red",
                      stages=[{"w": 1.8, "h": 18.0, "cornice_proj": 0.2}], cap={"kind": "flat"})])
    comp = {
        "confidence": "reconstructed",
        "fire": {"fate": "survived", "left": "whole", "sources": [ANDREAS],
                 "note": "'The North Side works were saved by great exertions' (Andreas vol. 2, p. 702), though the fire "
                         "burned the North Division round them."},
        "blocks": blocks, "towers": towers,
        "note": "The Chicago Gas Light and Coke Company's North Side works of 1867, built to what Davis draws at "
                "his key 31 (two framed gasholders, a two-storey retort house with its stack, a smaller works "
                "building and a tall chimney by the North Branch canal). Every size is reconstructed.",
        "sources": [DAVIS, ANDREAS, COLBERT],
    }
    pos = position(e0, n0, 0.0, "The block bounded by Hawthorne Avenue, Haines, Hobbie and Crosby Streets, on the North "
                   "Branch canal.", "inferred", [ANDREAS, DAVIS, MITCHELL],
                   "'New works on the North Side, on the block bounded by Hawthorne Avenue, Haines, Hobbie and Crosby "
                   "streets' (Andreas vol. 2, p. 702). Crosby and Hobbie Streets are drawn on the 1871 plan; Haines Street is "
                   "drawn only on Goose Island and Hawthorne Avenue not at all, so the block's north-west and west "
                   "sides are carried on from them and the canal bank (inferred); Davis's key 31 stands on the "
                   "canal's east bank here.",
                   "The block's sides are read from Andreas's street names against the 1870 plan's drawn streets; "
                   "two of its four streets are not traced, so it cannot be recomputed.")
    phase = {
        "id": "gas_works_1867_1871",
        "documented_range": {"from": "1867-01-01", "to": "1871-10-09", "confidence": "attested", "sources": [ANDREAS],
                             "note": "Built in 1867 (Andreas vol. 2, p. 702); the scene's phase ends with the fire, which the works survived."},
        "build_note": "Built T-4166 (2026-12-12) on the landmark_1871 archetype from Davis's key 31 and Andreas's text.",
        "history": "The gas company built these works in 1867 when the city's demand outgrew the old South Side "
                   "works. In the fire the South Side works burned, but men saved these.",
        "position": pos,
        "footprint": {"polygon": poly, "confidence": "inferred", "sources": [ANDREAS, MITCHELL],
                      "note": "The whole block, as Andreas says the works filled it; its north-west and west sides "
                              "follow the untraced Haines Street and Hawthorne Avenue (inferred)."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "north_side_gas_works_1871", "The Chicago Gas Light and Coke Company's North Side works",
        {"value": "factory", "confidence": "attested", "sources": [ANDREAS, COLBERT],
         "note": "The Chicago Gas Light and Coke Company's North Side gas works (Andreas vol. 2; 'North Side "
                 "Gas-works', Colbert and Chamberlin's list)."},
        {"value": 1867, "confidence": "attested", "sources": [ANDREAS],
         "note": "'The demand had become so great in 1867, that the Chicago Gas Light and Coke Company erected new "
                 "works on the North Side' (Andreas vol. 2, p. 702)."},
        "THE NORTH SIDE GAS WORKS, built by T-4166 for the 1871 scene: the Chicago Gas Light and Coke Company's "
        "works of 1867 'on the block bounded by Hawthorne Avenue, Haines, Hobbie and Crosby streets', which had "
        "cost $300,000 by 1871 and 'were saved by great exertions' when the South Side works burned (Andreas "
        "vol. 2, p. 702). Davis's bird's-eye view of October 1871 marks them as key 31 on "
        "the North Branch canal: two gasholders standing in frames of upright posts, a two-storey works building "
        "with a stack and a tall chimney. The works' plan and sizes are reconstructed.",
        phase)


# --------------------------------------------------------------------------- Great Central passenger house

def gc_frame():
    g = json.load(open(ROOT / "data/structures/great_central_depot_1871.json"))["phases"][0]["position"]
    return g["utm_e"] - ORIGIN_E, g["utm_n"] - ORIGIN_N, g["rotation_deg"]


def gc_passenger_house():
    ge, gn, rot = gc_frame()
    # its own frame: the depot's, moved west by 30 m and north by 22 m along the depot's axes
    u0, v0 = -30.0, 22.0
    r = math.radians(rot); c, s = math.cos(r), math.sin(r)
    e0, n0 = ge + u0 * c + v0 * s, gn - u0 * s + v0 * c
    W, D = 14.0, 88.0
    src = [DAVIS, GC_1868]
    rows = [win("round", 1.4, 3.4, 0.6, "arch"), win("segment", 1.2, 2.6, 0.9), win("segment", 1.2, 2.4, 0.8), win("segment", 1.1, 2.2, 0.7)]
    comp = {
        "confidence": "inferred",
        "fire": {"fate": "burned", "left": "walls", "sources": [COLBERT],
                 "note": "Burned with the depot (Colbert and Chamberlin); its walls left standing is reconstructed."},
        "blocks": [part("inferred", src,
                        "The depot's passenger house, a long four-storey building on the west side of the train shed "
                        "across its carriage way, as Davis draws a building lettered GREAT CENTRAL DEPOT standing behind "
                        "the shed's arched roof; its length, storeys and windows are read off his drawing, its depth "
                        "reconstructed.",
                        name="the passenger house", box=[0.0, 0.0, W, D], storeys=[5.0, 4.4, 4.0, 3.8], wall="brick_cream",
                        belts=[1], water_table=0.3, cornice={"kind": "bracketed", "proj": 0.8, "brackets": 0.7},
                        roof={"kind": "flat", "covering": "tin"},
                        faces={"W": face({"n": 22, "margin": 2.5}, rows,
                                         override=[{"bays": [5, 10, 16], "storeys": [0], "kind": "door_round", "w": 2.4, "h": 4.0, "sill": 0.0}]),
                               "E": face({"n": 22, "margin": 2.5}, [rows[0], rows[1], None, rows[3]],
                                         override=[{"bays": [4, 11, 17], "storeys": [0], "kind": "door_round", "w": 2.6, "h": 4.2, "sill": 0.0}]),
                               "S": face({"n": 3, "margin": 3.0}, rows),
                               "N": face({"n": 3, "margin": 3.0}, rows)})],
        "towers": [part("inferred", [GC_1868, DAVIS],
                        "The square tower with a spired roof at the passenger house's south end, behind the stone "
                        "front's west pavilion, as Andreas's 1868 view of the depot from the lake draws it (Davis draws "
                        "a tower at this end of the depot too); its height is read off that view against the stone "
                        "front, its openings reconstructed.",
                        name="the passenger house's tower", at=[W - 3.0, -2.6], z0=0.0, plan="square", wall="brick_cream",
                        stages=[{"w": 5.0, "h": 17.2, "openings": [{"kind": "round", "w": 1.2, "h": 2.6, "sill": 9.0, "faces": [0, 1, 2, 3]}], "cornice_proj": 0.3},
                                {"w": 4.4, "h": 3.6, "openings": {"kind": "pair_round", "w": 2.0, "h": 2.2, "sill": 0.8, "louvre": True}, "cornice_proj": 0.35}],
                        cap={"kind": "pyramid", "h": 5.0, "covering": "slate"}, finial=1.6)],
        "sheet": "great_central_depot_passenger_house_1871",
        "lettered": [part("attested", [DAVIS],
                          "'GREAT CENTRAL DEPOT' lettered along the passenger house's east front over the shed's roof, "
                          "as Davis draws it; the letters' face and colours are reconstructed "
                          f"({LIBERTY}).",
                          board="great_central_depot", block=0, face="E", s0=29.0, s1=59.0, z=[10.2, 12.6], d=0.05)],
        "note": "The Great Central Depot's passenger house beside the train shed: Davis's bird's-eye view of October "
                "1871 draws a long building lettered GREAT CENTRAL DEPOT behind the shed, and Andreas's view of the "
                "depot from the lake in 1868 draws a spired tower behind the stone front's west pavilion.",
        "sources": [DAVIS, GC_1868],
    }
    pos = position(e0, n0, rot, "West of the Great Central Depot's train shed across its carriage way, at the foot of "
                   "Lake Street.", "inferred", [DAVIS, GC_1868],
                   "On the depot's own frame (great_central_depot_1871, bearing 16.31 degrees), 30 m west of the "
                   "shed's west wall so that the carriage way and its cab stand stay open between them, from 22 m to "
                   "110 m north of the stone front: where Davis draws the lettered building behind the shed's south half.",
                   "Read off Davis's and Andreas's drawn views against the depot already built; neither is measured.")
    phase = {
        "id": "passenger_house_1856_1871",
        "documented_range": {"from": "1868-01-01", "to": "1871-10-09", "confidence": "inferred", "sources": [GC_1868, DAVIS],
                             "note": "Drawn standing in Andreas's 1868 view and Davis's view of October 1871; burned in the fire."},
        "build_note": "Built T-4166 (2026-12-12) on the landmark_1871 archetype from Davis's and Andreas's views.",
        "history": "Passengers for the Illinois Central, Michigan Central and Burlington trains waited here and bought "
                   "their tickets before walking across to the train shed. The name stood in big letters over the roof.",
        "position": pos,
        "footprint": {"polygon": [[0, -5.1], [W, -5.1], [W, D], [0, D]], "confidence": "reconstructed", "sources": [DAVIS],
                      "note": f"{W} m by {D} m with the tower at its south-east corner; Davis's drawing gives its length "
                              f"against the shed's, the depth is reconstructed ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "great_central_depot_passenger_house_1871", "The Great Central Depot's passenger house",
        {"value": "railway_station", "confidence": "attested", "sources": [DAVIS, COLBERT],
         "note": "The depot's passenger building, lettered GREAT CENTRAL DEPOT in Davis's view (key 2)."},
        {"value": 1856, "confidence": "inferred", "sources": [GC_1868],
         "note": "Taken as built with the depot; standing in Andreas's 1868 view."},
        "THE GREAT CENTRAL DEPOT'S PASSENGER HOUSE, built by T-4166 for the 1871 scene: Davis's bird's-eye view "
        "(Harper's Weekly, 21 October 1871, key 2) draws behind the train shed's arched roof a long building of "
        "three or four storeys lettered GREAT CENTRAL DEPOT, and Andreas's engraving of the depot from the lake in "
        "1868 (vol. 2, p. 128) draws a square tower with a spired roof behind the stone front's west pavilion. The "
        "secondary accounts put the passenger building on Water Street at the shed's north end (Wikipedia, read "
        "but not cited: its rights are unresolved); both pictures draw it on the west side, and it is built where "
        "they draw it.",
        phase)


# --------------------------------------------------------------------------- Trinity Church's neighbours

def trinity_neighbours():
    t = json.load(open(ROOT / "data/structures/trinity_episcopal_church_1871.json"))["phases"][0]["position"]
    te, tn, rot = t["utm_e"] - ORIGIN_E, t["utm_n"] - ORIGIN_N, t["rotation_deg"]
    r = math.radians(rot); c, s = math.cos(r), math.sin(r)
    front = 45.72      # the church's front on Jackson Street, its frame's v
    src = [TRINITY_PLATE]
    out = []
    # west of the church along Jackson Street: the tall brick block the engraving draws beside the front
    u0, v0 = -16.4, front - 24.0
    e0, n0 = te + u0 * c + v0 * s, tn - u0 * s + v0 * c
    W, D = 16.0, 24.0
    up = [win("flat", 1.0, 2.2, 0.9, "cornice")] * 3
    comp = {
        "confidence": "inferred",
        "fire": {"fate": "burned", "left": "walls", "sources": [ANDREAS],
                 "note": "In the burnt district with Trinity Church; its walls left standing is reconstructed."},
        "blocks": [part("attested", src,
                        "Four storeys of brick, five bays to Jackson Street, standing just west of the church's "
                        "front as Andreas's engraving of Trinity Church draws it; colour and depth reconstructed.",
                        name="the block west of the church", box=[0.0, 0.0, W, D], storeys=[4.2, 3.6, 3.4, 3.2],
                        wall="brick_red", belts=[1], water_table=0.3,
                        cornice={"kind": "bracketed", "proj": 0.6, "brackets": 0.5},
                        roof={"kind": "flat", "covering": "tin"},
                        faces={"N": face({"at": even(5, W, 1.8)}, [win("flat", 1.1, 2.6, 0.7, "cornice")] + up,
                                         override=[{"bays": [0], "storeys": [0], "kind": "door_flat", "w": 1.2, "h": 2.9, "sill": 0.0}]),
                               "W": "blank", "E": face({"n": 4, "margin": 3.0}, [win("flat", 1.0, 2.2, 1.0)] * 4), "S": "blank"})],
        "steps": [part("inferred", src, "Steps to the door (reconstructed).", block=0, face="N", s0=13.7, s1=15.4, n=3)],
        "note": "Built to Andreas's engraving of Trinity Church (vol. 2, p. 670), which draws this tall brick block "
                "beside the church's front on Jackson Street.",
        "sources": [TRINITY_PLATE],
    }
    out.append(record(
        "trinity_west_neighbour_1871", "The brick block west of Trinity Church, Jackson Street",
        {"value": "dwelling", "confidence": "reconstructed", "sources": [TRINITY_PLATE],
         "note": "Its use is not recorded; a dwelling block in this street of houses, reconstructed."},
        {"value": 1866, "confidence": "inferred", "sources": [TRINITY_PLATE],
         "note": "Standing in the engraving of the church, drawn from the 1860s."},
        "THE BLOCK WEST OF TRINITY CHURCH, built by T-4166 for the 1871 scene from Andreas's engraving 'Trinity "
        "Episcopal Church' (vol. 2, p. 670): a four-storey brick building beside the church's front on Jackson "
        "Street, with a row of three-storey houses beyond it. T-4160 could not read the church's neighbours in the "
        "Newberry photograph (NBY 1692); the engraving shows them.",
        {"id": "block_by_1871",
         "documented_range": {"from": "1866-01-01", "to": "1871-10-09", "confidence": "inferred", "sources": [TRINITY_PLATE],
                              "note": "Standing in the engraving; burned in the fire."},
         "build_note": "Built T-4166 (2026-12-12) on the landmark_1871 archetype from Andreas's engraving.",
         "history": "A tall brick block stood beside Trinity Church on Jackson Street, among the houses of a quiet "
                    "street near the lake. It burned with the church.",
         "position": position(e0, n0, rot, "South side of Jackson Street, next west of Trinity Church.", "inferred",
                              [TRINITY_PLATE], "Beside the church's west wall, its front on the church's front line, as the "
                              "engraving draws it.", "Read off a drawn view against the church already built."),
         "footprint": {"polygon": [[0, 0], [W, 0], [W, D], [0, D]], "confidence": "reconstructed", "sources": [TRINITY_PLATE],
                       "note": f"{W} m on Jackson Street, its width read through the engraving's camera, by {D} m deep, reconstructed ({LIBERTY})."},
         "form": {"composition": wrap(comp)}}))
    # east of the church, behind the board fence: the two-storey brick house
    u0, v0 = 16.5, -12.6
    e0, n0 = te + u0 * c + v0 * s, tn - u0 * s + v0 * c
    W, D = 10.0, 12.0
    comp = {
        "confidence": "inferred",
        "fire": {"fate": "burned", "left": "walls", "sources": [ANDREAS],
                 "note": "In the burnt district with Trinity Church; its walls left standing is reconstructed."},
        "blocks": [part("attested", src,
                        "A two-storey brick house with a gabled roof and chimneys, set back behind the board fence east "
                        "of the church, as the engraving draws it; size and colour reconstructed.",
                        name="the house", box=[0.0, 0.0, W, D], storeys=[3.6, 3.2], wall="brick_red", water_table=0.4,
                        cornice={"kind": "light", "proj": 0.3, "material": "wood_trim"},
                        roof={"kind": "gable", "h": 3.4, "eave": 0.4, "covering": "shingle", "ridge": "x"},
                        faces={"N": face({"at": even(3, W, 2.2)}, [win("flat", 1.0, 2.2, 0.8, "cornice"), win("flat", 1.0, 2.0, 0.7, "cornice")],
                                         override=[{"bays": [1], "storeys": [0], "kind": "door_flat", "w": 1.1, "h": 2.6, "sill": 0.0}]),
                               "W": face({"n": 3, "margin": 2.5}, [win("flat", 1.0, 2.2, 0.8), win("flat", 1.0, 2.0, 0.7)]),
                               "E": face({"n": 3, "margin": 2.5}, [win("flat", 1.0, 2.2, 0.8), win("flat", 1.0, 2.0, 0.7)]),
                               "S": "blank"})],
        "chimneys": [part("attested", src, "The chimneys at the gable ends the engraving draws.", at=[0.6, 6.0], w=0.7, d=0.9, z0=6.8, h=4.2),
                     part("attested", src, "As above.", at=[W - 0.6, 6.0], w=0.7, d=0.9, z0=6.8, h=4.2)],
        "note": "Built to Andreas's engraving of Trinity Church (vol. 2, p. 670), which draws this house behind a "
                "board fence east of the church.",
        "sources": [TRINITY_PLATE],
    }
    out.append(record(
        "trinity_east_neighbour_1871", "The brick house east of Trinity Church, Jackson Street",
        {"value": "dwelling", "confidence": "inferred", "sources": [TRINITY_PLATE],
         "note": "A house, as the engraving draws it."},
        {"value": 1866, "confidence": "inferred", "sources": [TRINITY_PLATE],
         "note": "Standing in the engraving of the church, drawn from the 1860s."},
        "THE HOUSE EAST OF TRINITY CHURCH, built by T-4166 for the 1871 scene from Andreas's engraving 'Trinity "
        "Episcopal Church' (vol. 2, p. 670): a two-storey brick house with a gabled roof and chimneys, set back "
        "behind a board fence on Jackson Street east of the church.",
        {"id": "house_by_1871",
         "documented_range": {"from": "1866-01-01", "to": "1871-10-09", "confidence": "inferred", "sources": [TRINITY_PLATE],
                              "note": "Standing in the engraving; burned in the fire."},
         "build_note": "Built T-4166 (2026-12-12) on the landmark_1871 archetype from Andreas's engraving.",
         "history": "East of Trinity Church a brick house stood back from Jackson Street behind a board fence. It "
                    "burned with the church.",
         "position": position(e0, n0, rot, "South side of Jackson Street, east of Trinity Church, set back.", "inferred",
                              [TRINITY_PLATE], "East of the church's rear, behind its yard and the board fence, as the "
                              "engraving draws it beyond the church's south-east corner.", "Read off a drawn view against the church already built."),
         "footprint": {"polygon": [[0, 0], [W, 0], [W, D], [0, D]], "confidence": "reconstructed", "sources": [TRINITY_PLATE],
                       "note": f"{W} m by {D} m, reconstructed ({LIBERTY})."},
         "form": {"composition": wrap(comp)}}))
    return out


BUILDERS = [adams_house, grace_methodist, kam_synagogue, north_side_gas_works, gc_passenger_house]


def all_records():
    recs = [b() for b in BUILDERS]
    recs += trinity_neighbours()
    return recs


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
