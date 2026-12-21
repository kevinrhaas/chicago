#!/usr/bin/env python3
"""T-4195: the notable houses of the 1871 scene (the Clarke house, Bellinger's cottage, E. B.
McCagg's place and W. B. Ogden's).

    python3 docs/RESEARCH/houses-1871-4195/build.py          # write the records
    python3 docs/RESEARCH/houses-1871-4195/build.py --probe  # print where each lands

Writes data/structures/clarke_house_1871.json and bellinger_cottage_1871.json (landmark_1871
records, built by generators/landmark_1871_emit.py) and merges three massings into
data/landmarks/research.json in place (W. B. Ogden's house and grounds, E. B. McCagg's house
and grounds, McCagg's west conservatory), built by tools/build_landmarks.py. Places are read
off the 1871 plan's own street lines (docs/RESEARCH/civic-houses-1871-3955/place.py).
Cyrus H. McCormick's house is not drawn: no source read gives its site (README.md).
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
LIBERTY = "L-1871-houses-4195"
TICKET = "T-4195"

HABS = "habs_clarke_house_il_135_drawings"
HABS_PHOTO = "habs_clarke_house_il_135_photo_1"
CCL = "commission_chicago_landmarks_clarke_house"
ANDREAS = "andreas_1885_v2"
EDWARDS = "edwards_chicago_directory_1871"
MITCHELL = "mitchell_1870_chicago_map"
COLBERT = "colbert_chamberlin_1871_great_conflagration"
GCF_BELLINGER = "greatchicagofire_org_bellinger_cottage"
MCCAGG_PLATE = "andreas_1885_v2_mccagg_ruins_plate"

FT = 0.3048
PLAN_REASON = ("Set on the 1871 plan's street lines (traced from Mitchell's 1870 map) where the texts put it; "
               "no platted lot or traced frontage for the 1871 city is in data/traces/street_control.json "
               "to recompute it from.")


def wrap(comp):
    w = {"value": comp, "confidence": comp.get("confidence", "inferred")}
    if comp.get("sources"):
        w["sources"] = list(comp["sources"])
    w["note"] = comp.get("note") or "Read from the sources named on each part; the rest is reconstructed."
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


def position(e, n, rot, where, conf, sources, note, reason=PLAN_REASON):
    return {
        "utm_e": round(ORIGIN_E + e, 3), "utm_n": round(ORIGIN_N + n, 3), "rotation_deg": round(rot % 360.0, 2),
        "symbolic_location": where, "confidence": conf, "sources": sources,
        "note": note + f" The footprint's origin is local E {e:.2f} N {n:.2f}.",
        "derivation": {"method": "not_derivable", "reason": reason},
    }


def record(sid, name, function, built, research_note, phase):
    return {"id": sid, "name": name, "archetype": "landmark_1871", "function": function, "built": built,
            "research_note": research_note, "phases": [phase]}


# --------------------------------------------------------------------------- the Clarke house

# HABS IL-135, sheet 2 (elevations, 1/8" = 1'-0") and sheet 1 (plan): measured in feet.
CL_W = round(42.5 * FT, 2)        # 42'-6" east-west, the gable fronts north and south
CL_D = round(47.583 * FT, 2)      # 47'-7" north-south, the five-bay fronts east and west
CL_BASE = round(6.5 * FT, 2)      # 6'-6" brick basement above grade
CL_FIRST = round(12.0 * FT, 2)    # 12'-0" first storey
CL_EAVE = round(17.75 * FT, 2)    # 17'-9" first floor to the eaves
CL_PED = round(25.833 * FT, 2)    # 25'-10" first floor to the pediment's apex
CL_TOP = round(29.333 * FT, 2)    # 29'-4" first floor to the ridge


def clarke_house():
    me, mhw, mb = place.ns_info(1137.6, -3000.0)      # Michigan Avenue's line, half-width to its building line
    sn, shw = place.ew_info(1150.0, -2947.0)           # Sixteenth Street
    rot = mb % 360.0
    # The lot: from Michigan Avenue's east building line back 32 m, 26.8 m along the avenue
    # between the generated rows south and north of it, about 45 m south of Sixteenth Street.
    LOT_W, LOT_D = 32.0, 26.8
    e0 = me + mhw + 0.3
    n0 = -3015.0
    hx0, hy0 = 8.0, round((LOT_D - CL_D) / 2, 2)       # the house's south-west corner in the lot
    hx1, hy1 = round(hx0 + CL_W, 2), round(hy0 + CL_D, 2)
    upper_h = round(CL_EAVE - CL_FIRST, 2)
    roof_h = round(CL_TOP - CL_EAVE, 2)
    ped_h = round(CL_PED - CL_EAVE, 2)
    # HABS IL-135 sheet 2, measured across the east wall between the basement corners.
    bays = [1.68, 4.46, 7.25, 10.04, 12.82]
    src = [HABS]
    basement_w = win("segment", 1.16, 1.54, 0.15, "segment", rise=0.10, shutters=True, pane_grid=[4, 4], depth=0.14)
    first_w = win("flat", 1.12, 2.9, 0.13, "cornice", shutters=True, pane_grid=[3, 6], depth=0.12)
    frieze_w = win("flat", 1.14, 0.36, 0.79, pane_grid=[3, 1], depth=0.10)
    # Sheet 3 gives the single leaf as 3 ft 2½ in by 7 ft 7 in.
    door = {"bays": [2], "storeys": [0], "kind": "door_flat", "w": 2.04, "h": 3.03, "sill": 0.0,
            "hood": "none", "leaf": [0.98, 2.31], "pane_grid": [4, 1], "shutters": False}
    long_face = face({"at": bays}, [first_w, frieze_w], override=[door])
    end_face = face({"at": [2.2, 6.475, 10.75]}, [first_w, None])
    base_long = face({"at": bays}, [basement_w], override=[{"bays": [2], "storeys": [0], "kind": "blank"}])
    base_end = face({"at": [2.2, 6.475, 10.75]}, [basement_w])
    cornice = {"kind": "light", "proj": 0.35, "material": "wood_white", "sides": ["W", "E"]}
    blocks = [
        part("attested", src,
             "The brick basement, 6 ft 6 in above the ground, with segment-headed shuttered windows, as HABS "
             "sheets 2 and 3 measure it.",
             name="the basement", box=[hx0, hy0, hx1, hy1], storeys=[CL_BASE], wall="brick_red", trim="wood_white",
             roof={"kind": "flat", "covering": "tin"},
             faces={"W": base_long, "E": base_long, "N": base_end, "S": base_end}),
        part("attested", src,
             "The frame house over it, clapboarded and painted white: five bays to the east and west fronts, "
             "the tall first-floor windows with shutters and the door with side lights and transom in the "
             "middle, the low windows of the frieze under the eaves, and in each gable end a round-headed "
             "window, as HABS sheets 2 and 3 measure them. The gable roof of wood shingles runs north and south.",
             name="the house", box=[hx0, hy0, hx1, hy1], z0=CL_BASE, storeys=[CL_FIRST, upper_h], wall="clapboard",
             trim="wood_white", cornice=cornice,
             roof={"kind": "gable", "h": roof_h, "eave": 0.45, "covering": "shingle", "ridge": "y"},
             faces={"W": long_face, "E": long_face, "N": end_face, "S": end_face}),
    ]
    # The two porticoes: four columns from the porch floor (on the basement) to the entablature
    # at the house's eaves, a pediment over the middle three bays, wide steps down to the ground.
    porticoes, pediments, steps = [], [], []
    s0, s1, depth = 2.8, 11.7, 3.0
    for k, (fc, bx) in enumerate((("W", [hx0 - depth, hy0 + s0, hx0, hy0 + s1]), ("E", [hx1, hy0 + s0, hx1 + depth, hy0 + s1]))):
        side = "west, to Michigan Avenue" if fc == "W" else "east, to the garden and the lake"
        # Run the little cross ridge back into the main slope, avoiding
        # an exposed triangular back above the wall's eaves.
        run = round(ped_h * CL_W / (2 * roof_h), 2)
        bx[2 if fc == "W" else 0] += run if fc == "W" else -run
        blocks.append(part("inferred", [HABS_PHOTO, HABS],
                           f"The roof of the {side} portico: its pediment over the middle three bays, its apex 25 ft "
                           "10 in above the first floor (HABS sheet 2); the photograph at the house's first site "
                           "shows it on four columns.",
                           name=f"the {'front' if fc == 'W' else 'rear'} portico's pediment", box=bx,
                           z0=round(CL_BASE + CL_EAVE - 0.15, 2), storeys=[0.15], wall="clapboard", trim="wood_white",
                           roof={"kind": "gable", "h": ped_h, "eave": 0.25, "covering": "shingle", "ridge": "x"},
                           faces={"W": "none", "E": "none", "N": "none", "S": "none"}))
        pediments.append(part("inferred", [HABS, HABS_PHOTO], "The oculus appears on the later east elevation. "
                              "The west photograph shows a plain field, so only the east gets the oculus.",
                              block=len(blocks) - 1, face=fc, s=(s1 - s0) / 2, w=s1 - s0 - 0.2, h=ped_h - 0.05,
                              depth=0.08, material="wood_white", covering="wood_white", oculus=(fc == "E")))
        porticoes.append(part("attested" if fc == "W" else "inferred", [HABS_PHOTO, HABS],
                              f"The {side} portico has four columns under a moulded entablature. "
                              "The house 'originally had porticos with wide steps both front and rear' (HABS sheet "
                              "1), and the photograph of the house at Michigan Avenue and Sixteenth Street shows the "
                              "front one. The east column spacing and trim are inferred from the west.",
                              block=1, face=fc, s0=s0, s1=s1, z0=CL_BASE, h=round(CL_EAVE - 0.9, 2), depth=depth,
                              columns=4, column_r=0.3, slab=0.9, capitals=True, material="wood_white"))
        steps.append(part("inferred", [HABS, HABS_PHOTO],
                          "The portico's floor on the basement, at the first floor's level.",
                          block=0, face=fc, s0=s0, s1=s1, n=1, rise=CL_BASE, tread=depth, material="wood_white"))
        steps.append(part("attested", [HABS_PHOTO, HABS],
                          "Wide steps the whole width of the portico down to the ground, as the photograph shows them "
                          "and HABS sheet 1 records; their number is reconstructed.",
                          block=len(blocks) - 1, face=fc, s0=0.3, s1=s1 - s0 - 0.3, n=8, rise=round(CL_BASE / 8, 3),
                          tread=0.32, material="wood_white"))
    cx, cy = round((hx0 + hx1) / 2, 2), round((hy0 + hy1) / 2, 2)
    ztop = CL_BASE + CL_TOP
    towers = [part("attested", [HABS, HABS_PHOTO],
                   "The square cupola on the ridge, its paired round-headed windows on each side under a bracketed "
                   "cornice. The cap and spire follow sheet 2, as they disappear against the sky in the photograph. "
                   "Stage proportions above the ridge are scaled from that later sheet.",
                   name="the cupola", at=[cx, cy], z0=round(ztop - 1.2, 2), plan="square", wall="clapboard",
                   stages=[{"w": 3.14, "h": 4.56, "cornice_proj": 0.61,
                            "openings": {"kind": "round", "count": 2, "w": 0.56, "h": 1.68, "sill": 2.06,
                                         "spacing": 0.75, "hood": "arch", "depth": 0.13, "pane_grid": [2, 4]}}],
                   cap={"kind": "pyramid", "h": 0.91, "w_ratio": 1.28, "covering": "tin_dark"}, finial=1.39)]
    chim = []
    for x in (hx0 + 2.6, hx1 - 2.6):
        for y in (hy0 + 0.5, hy1 - 0.5):
            chim.append(part("attested", [HABS, HABS_PHOTO], "The four capped brick chimneys at the gable ends "
                             "(HABS sheet 2). Buff brick approximates the light tone in the first-site photograph. "
                             "The actual colour and surface finish are unknown.",
                             at=[round(x, 2), round(y, 2)], w=0.85, d=0.7, z0=round(CL_BASE + CL_EAVE + 1.0, 2),
                             h=round(CL_TOP - CL_EAVE + 0.15, 2), material="brick_cream", cap=True))
    comp = {
        "confidence": "attested",
        "tint": {"clapboard": [0.95, 0.94, 0.9]},
        "fire": {"fate": "survived", "left": "whole", "sources": [HABS],
                 "note": "Outside the burnt district (data/fire/1871.json): it stood. It was moved in 1872 and "
                         "survives (HABS IL-135 data pages)."},
        "blocks": blocks, "towers": towers, "porches": porticoes, "pediments": pediments, "steps": steps,
        "chimneys": chim,
        "classical_trim": [
            part("inferred", [HABS_PHOTO, HABS], "The west portico has raised panels on its return in the "
                 "photograph. Their depth and number and the corresponding east treatment are reconstructed.",
                 kind="porticoes", parapet_h=0.68),
            part("inferred", [HABS_PHOTO, HABS], "The photograph shows the south round-headed sash. Its "
                 "position and the matching north light follow the later survey.",
                 kind="gable_sash", block=1, sides=["N", "S"], w=0.93, h=2.16, zs=6.68, pane_grid=[2, 4]),
            part("inferred", [HABS, HABS_PHOTO], "The cornice brackets, corner boards and base course "
                 "follow the later survey where the first-site photograph is indistinct.",
                 kind="cupola", tower=0, plinth=1.48),
        ],
        "note": "Built to the Historic American Buildings Survey's measured drawings of the house (HABS IL-135, "
                "1934-35) and its copy of a photograph taken at the first site, Michigan Avenue near Sixteenth "
                "Street: a frame Greek Revival house on a brick basement, its gable ends north and south, a "
                "pedimented portico on each long front and a cupola on the ridge. HABS drew the house after it "
                "was moved and its porticoes taken off; the porticoes are put back from the photograph and the "
                "survey's own account. The sash, entry panels, chimney caps and cupola profiles use the later "
                "survey as a reconstruction for 1871. Paint colours and the brick finish remain uncertain.",
        "sources": [HABS, HABS_PHOTO],
    }
    poly = [[0.0, 0.0], [LOT_W, 0.0], [LOT_W, LOT_D], [0.0, LOT_D]]
    pos = position(e0, n0, rot, "East side of Michigan Avenue, about 45 m south of Sixteenth Street, set back in its grounds.",
                   "inferred", [HABS, HABS_PHOTO, MITCHELL],
                   "'Originally located on Michigan Avenue, near Sixteenth Street' (HABS IL-135, sheet 0); the "
                   "copy photograph is captioned 'Original location, 16th Street and Michigan Av.'; the data pages "
                   "put the lot in block 2 between State Street and the lake, Sixteenth to Eighteenth Streets, and "
                   "say the house kept its orientation when moved, its front to the west. Set on the avenue's east "
                   "building line, its front 8 m back in the lot; the place along the avenue is reconstructed.")
    phase = {
        "id": "house_1836_1871",
        "documented_range": {"from": "1836-01-01", "to": "1871-10-09", "confidence": "attested", "sources": [HABS],
                             "note": "Built in 1836 for Henry B. Clarke; it stood at Michigan Avenue until it was sold "
                                     "to John Chrimes and moved in 1872 (HABS IL-135 data pages). The phase ends with "
                                     "the scene."},
        "build_note": "Built T-4195 (2026-12-18) on the landmark_1871 archetype from the HABS drawings and photograph.",
        "history": "Henry B. Clarke built this house in 1836 on the open prairie south of the town. By 1871 the "
                   "city had grown round it on Michigan Avenue, and the fire never reached it. A year later it "
                   "was moved south, and it still stands.",
        "position": pos,
        "footprint": {"polygon": poly, "confidence": "reconstructed", "sources": [HABS],
                      "note": f"The house {CL_W} m by {CL_D} m as HABS measures it, with its porticoes and steps, in a lot "
                              f"{LOT_D} m along the avenue by {LOT_W} m deep; the lot's size is reconstructed ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "clarke_house_1871", "The Clarke house, Michigan Avenue near Sixteenth Street",
        {"value": "dwelling", "confidence": "inferred", "sources": [HABS, CCL],
         "note": "Built for Henry B. Clarke as his house (HABS IL-135 data pages). His widow lost the property in "
                 "1860 and it was subdivided in 1862; who lived in the house in 1871 is not in the sources read. A "
                 "house still, inferred."},
        {"value": 1836, "confidence": "attested", "sources": [HABS],
         "note": "Built 1836 (HABS IL-135 data pages)."},
        "THE CLARKE HOUSE, built by T-4195 for the 1871 scene: Henry B. Clarke's frame Greek Revival house of "
        "1836, Chicago's oldest, on Michigan Avenue near Sixteenth Street, where it stood until 1872. Built to "
        "the Historic American Buildings Survey's measured drawings and its copy photograph of the house at "
        "its first site, with both porticoes, which were taken off when it was moved.",
        phase)


# --------------------------------------------------------------------------- Bellinger's cottage

def bellinger_cottage():
    ce, chw, cb = place.ns_info(-144.5, 3760.0)        # Church Street (Lincoln Place), its line and half-width
    rot = cb % 360.0
    # The lot and the vacant spaces either side of it: 21 m along the street by 30 m deep.
    LOT_W, LOT_D = 30.0, 21.0                           # deep from the street (x) by along it (y)
    e0 = ce + chw + 0.3
    n0 = 3752.0
    W, D = 12.0, 7.0                                     # the cottage, deep from the street by wide
    hx0, hy0 = 2.7, 1.5
    hx1, hy1 = hx0 + W, hy0 + D
    src = [ANDREAS, COLBERT]
    rec_src = [ANDREAS, COLBERT, GCF_BELLINGER]
    seg = win("segment", 0.9, 2.1, 0.75, "crown")
    blocks = [
        part("inferred", rec_src,
             "A small frame house (Andreas vol. 2, p. 759) with a shingled roof (Colbert and Chamberlin, p. 349) "
             "and a cellar (Andreas), its gable to the street: one storey and a half on a raised basement under "
             "bracketed eaves, hooded windows, as the house that stands on the lot today is built; its size "
             "and its details in 1871 are reconstructed.",
             name="the cottage", box=[hx0, hy0, hx1, hy1], storeys=[1.0, 3.3, 1.2], wall="clapboard", trim="wood_white",
             water_table=0.25,
             cornice={"kind": "bracketed", "proj": 0.45, "brackets": 0.9, "material": "wood_white"},
             roof={"kind": "gable", "h": 3.0, "eave": 0.45, "covering": "shingle", "ridge": "x"},
             faces={"W": face({"at": [1.9, 5.1]}, [win("segment", 0.6, 0.45, 0.3), seg,
                                                    {"bays": {"at": [3.5]}, **win("round", 0.7, 0.95, 0.15)}]),
                    "S": face({"at": [1.8, 5.0, 8.6, 10.8]}, [win("segment", 0.6, 0.45, 0.3), seg],
                              override=[{"bays": [0], "storeys": [1], "kind": "door_flat", "w": 1.0, "h": 2.35, "sill": 0.0,
                                         "hood": "crown"}]),
                    "N": face({"at": [2.5, 6.5, 10.0]}, [None, seg]),
                    "E": face({"at": [3.5]}, [None, seg])}),
    ]
    steps = [part("reconstructed", src, "A stoop of wooden steps up to the side door on the basement.",
                  block=0, face="S", s0=1.2, s1=2.4, n=6, rise=0.17, tread=0.3, landing=0.9, material="wood_white")]
    comp = {
        "confidence": "inferred",
        "fire": {"fate": "survived", "left": "whole", "sources": [ANDREAS, COLBERT],
                 "note": "'A small frame house on Lincoln Place, about midway between Sophia Street and Webster Avenue, "
                         "was saved by its owner': Policeman Bellinger tore up the wooden sidewalks, raked and burned "
                         "the leaves, covered the house with blankets and carpets and, when his water gave out, wetted "
                         "them with cider from his cellar (Andreas vol. 2, p. 759; Colbert and Chamberlin, p. 349)."},
        "blocks": blocks, "steps": steps,
        "note": "No picture of the house in 1871 was found. It is built as a small frame cottage of the kind the "
                "texts describe, in the form of the house that still stands on the lot (an Italianate cottage of "
                "the late 1860s, greatchicagofire.org): reconstructed.",
        "sources": [ANDREAS, COLBERT, EDWARDS, GCF_BELLINGER],
    }
    pos = position(e0, n0, rot, "East side of Lincoln Place (the plan's Church Street) between Sophia Street and Webster Avenue.",
                   "inferred", [ANDREAS, EDWARDS, GCF_BELLINGER, MITCHELL],
                   "'Bellinger Richard, policeman, central station, r. 17 Lincoln pl.' (Edwards 1871); 'on Lincoln "
                   "Place, about midway between Sophia Street and Webster Avenue' (Andreas vol. 2, p. 759). The house "
                   "that survives there today is 2121 North Hudson Street (greatchicagofire.org), on the east side "
                   "about a fifth of the way from Dickens (Sophia) to Webster; it is set there, the cottage 3 m back "
                   "from the walk. Andreas's 'about midway' would put it some 55 m further north.")
    phase = {
        "id": "cottage_by_1871",
        "documented_range": {"from": "1868-01-01", "to": "1871-10-09", "confidence": "inferred", "sources": [EDWARDS, GCF_BELLINGER],
                             "note": "Standing and lived in by Bellinger in 1871 (Edwards); built in the late 1860s "
                                     "(greatchicagofire.org). The phase ends with the scene."},
        "build_note": "Built T-4195 (2026-12-18) on the landmark_1871 archetype, its form reconstructed.",
        "history": "Richard Bellinger, a policeman, lived in this little frame house on Lincoln Place. When the "
                   "fire came he tore up the wooden walks and covered the house with blankets and carpets, wet "
                   "with cider when the water gave out. It was one of the few North Side houses left standing.",
        "position": pos,
        "footprint": {"polygon": [[0.0, 0.0], [LOT_W, 0.0], [LOT_W, LOT_D], [0.0, LOT_D]],
                      "confidence": "reconstructed", "sources": [ANDREAS],
                      "note": f"The cottage {W} m deep by {D} m wide, on its lot with the 'vacant spaces contiguous' "
                              f"Andreas names either side of it: 21 m along the street by 30 m deep ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return record(
        "bellinger_cottage_1871", "Policeman Bellinger's cottage, Lincoln Place",
        {"value": "dwelling", "confidence": "attested", "sources": [EDWARDS, ANDREAS],
         "note": "'Bellinger Richard, policeman, central station, r. 17 Lincoln pl.' (Edwards 1871); 'Policeman "
                 "Bellinger, who lived there' (Andreas vol. 2, p. 759)."},
        {"value": 1868, "confidence": "inferred", "sources": [GCF_BELLINGER],
         "note": "Late 1860s (greatchicagofire.org)."},
        "POLICEMAN BELLINGER'S COTTAGE, built by T-4195 for the 1871 scene: the small frame house on Lincoln "
        "Place that Richard Bellinger saved from the fire with blankets, carpets and the cider in his cellar "
        "(Andreas vol. 2, p. 759; Colbert and Chamberlin, p. 349). It stands in the after-fire roam. It survives "
        "as 2121 North Hudson Street. No picture of it in 1871 was found: its form is reconstructed.",
        phase)


# --------------------------------------------------------------------------- research massings

def fence_ring(W, D, h, t, mat, gate=None):
    """Board fence round a W x D ground (x across, z along, centred), open `gate` m in its -z side."""
    out = [["box", 0, D / 2 - t / 2, 0, W, h, t, mat],
           ["box", -W / 2 + t / 2, 0, 0, t, h, D, mat], ["box", W / 2 - t / 2, 0, 0, t, h, D, mat]]
    if gate:
        half = (W - gate) / 2
        out += [["box", -W / 2 + half / 2, -D / 2 + t / 2, 0, half, h, t, mat],
                ["box", W / 2 - half / 2, -D / 2 + t / 2, 0, half, h, t, mat]]
    else:
        out.append(["box", 0, -D / 2 + t / 2, 0, W, h, t, mat])
    return out


def r2(parts):
    return [[p[0]] + [round(v, 2) if isinstance(v, float) else v for v in p[1:]] for p in parts]


def wb_ogden():
    # The block of Erie, Ontario, Rush and Cass Streets, inside its walks.
    cass, chw, cb = place.ns_info(933.0, 768.0)
    rush, rhw, rb = place.ns_info(1044.7, 768.0)
    ont, ohw = place.ew_info(990.0, 723.7)
    erie, ehw = place.ew_info(990.0, 812.7)
    e0, e1 = cass + chw + 0.5, rush - rhw - 0.5
    n0, n1 = ont + ohw + 0.5, erie - ehw - 0.5
    W, D = e1 - e0, n1 - n0
    bearing = ((cb + rb) / 2) % 360.0
    parts = [
        ["box", 0, -6.0, 0, 18.0, 8.4, 14.0, "frame_white"],
        ["pyramid", 0, -6.0, 8.4, 18.8, 3.4, 14.8, "roof_dark"],
        ["box", 0, -14.6, 0, 8.0, 6.4, 3.2, "frame_white"],
        ["gable", 0, -14.6, 6.4, 8.4, 1.8, 3.4, "roof_dark"],
        ["box", -30.0, 22.0, 0, 10.0, 5.0, 14.0, "timber_grey"],
        ["gable", -30.0, 22.0, 5.0, 10.0, 2.8, 14.0, "roof_dark"],
    ] + fence_ring(W, D, 1.5, 0.15, "frame_white", gate=4.0)
    return {
        "id": "wb_ogden_house_1871",
        "name": "William B. Ogden's house",
        "kind": "massing",
        "kind_words": "A house in its grounds",
        "years": ["1871"],
        "ticket": TICKET,
        "liberty": LIBERTY,
        "at": {"local": [round((e0 + e1) / 2, 2), round((n0 + n1) / 2, 2)], "bearing": round(bearing, 2),
               "basis": "in the block bounded by Erie, Ontario, Rush and Cass streets, its grounds the whole block inside the walks"},
        "where": "the block bounded by Erie, Ontario, Rush and Cass streets, the house fronting Ontario Street",
        "form": {"parts": r2(parts)},
        "sources": [
            {"id": ANDREAS, "locator": "vol. 2, pp. 743-744, Arnold's narrative: 'the Newberry Block, with only one house, in front, and the Ogden Block, with only one house, to the right, directly in the pathway of the flames'; vol. 1, Van Osdel's life: in 1836 he came to Chicago through William B. Ogden 'and the following year designed and erected for Mr. Ogden the residence on Ontario Street'"},
            {"id": COLBERT, "locator": "p. 259 (Arnold's narrative, as Andreas); and the chapter's 'the Newberry, the Ogden (Wm. B.), and the Arnold places, with the famous McCagg place, on North Clark Street ... occupied territory which alone was worth at least a quarter of a million to each place'"},
            {"id": HABS, "locator": "data pages: Ogden's house, designed by John M. Van Osdel and built in 1836-37, one of the two most pretentious houses of the town with the Clarke house"},
        ],
        "grade": "documented",
        "position_grade": "inferred",
        "form_grade": "reconstructed",
        "form_note": "A large two-storey frame house with a pedimented porch toward Ontario Street, its barn behind, the whole block fenced round; no picture of the house was found and the forms are this project's.",
        "note": "The sources put Ogden's house on Ontario Street and his grounds on a block of their own with only the one house, beside Arnold's block (Erie, Huron, Pine and Rush). The block bounded by Erie, Ontario, Rush and Cass is the one that answers both; no source read prints the four streets, so the block is inferred. Edwards' directory of 1871 lists no house for Ogden himself, who lived in New York by then.",
        "burned_1871": True,
    }


def mccagg_frame():
    clark, khw, kb = place.ns_info(559.6, 1484.0)
    lasalle, lhw, lb = place.ns_info(436.6, 1484.0)
    oak, ohw = place.ew_info(447.0, 1532.0)          # Oak Street's line falls to the west: its lowest point
    n0, n1 = 1448.0, oak - ohw - 0.4
    bearing = ((kb + lb) / 2) % 360.0
    return lasalle + lhw + 0.5, clark - khw - 0.5, n0, n1, bearing


CONSERVATORY_STRIP = 24.0


def mccagg_house():
    e0, e1, n0, n1, bearing = mccagg_frame()
    e0 = e0 + CONSERVATORY_STRIP + 0.3
    W, D = e1 - e0, n1 - n0
    cx = 0.0
    hx = (e0 + e1) / 2
    # the mansion in the centre of the whole grounds (LaSalle to Clark), so west of this frame's middle
    mid = ((e0 - CONSERVATORY_STRIP - 0.3) + e1) / 2
    dx = mid - hx
    parts = [
        ["box", dx, 2.0, 0, 20.0, 11.5, 16.0, "brick"],
        ["gable", dx, 2.0, 11.5, 20.0, 4.6, 16.0, "slate"],
        ["box", dx, -8.6, 0, 9.0, 13.5, 5.2, "brick"],
        ["gable", dx, -8.6, 13.5, 9.0, 3.6, 5.2, "slate"],
        ["box", dx - 7.0, 2.0, 15.0, 1.0, 3.2, 1.6, "brick_dark"],
        ["box", dx + 7.0, 2.0, 15.0, 1.0, 3.2, 1.6, "brick_dark"],
        ["box", dx + 24.0, 14.0, 0, 14.0, 3.6, 6.0, "glass_dark"],
        ["gable", dx + 24.0, 14.0, 3.6, 14.0, 1.4, 6.0, "glass_dark"],
    ]
    # the fence along Clark Street (with the gate), Oak Street and the south side; open to the west,
    # where the conservatory's ground continues the grounds
    t, h = 0.15, 1.5
    gate = 4.0
    half = (D - gate) / 2
    parts += [["box", W / 2 - t / 2, -D / 2 + half / 2, 0, t, h, half, "frame_white"],
              ["box", W / 2 - t / 2, D / 2 - half / 2, 0, t, h, half, "frame_white"],
              ["box", 0, D / 2 - t / 2, 0, W, h, t, "frame_white"],
              ["box", 0, -D / 2 + t / 2, 0, W, h, t, "frame_white"]]
    return {
        "id": "mccagg_house_1871",
        "name": "E. B. McCagg's house",
        "kind": "massing",
        "kind_words": "A house in its grounds",
        "years": ["1871"],
        "ticket": TICKET,
        "liberty": LIBERTY,
        "at": {"local": [round((e0 + e1) / 2, 2), round((n0 + n1) / 2, 2)], "bearing": round(bearing, 2),
               "basis": "on the west side of Clark Street, between the line of Whiting Street and Oak Street, opposite M. D. Ogden's block"},
        "where": "North Clark Street, west side, from the line of Whiting Street to Oak Street, its grounds reaching back toward LaSalle Street",
        "form": {"parts": r2(parts)},
        "sources": [
            {"id": EDWARDS, "locator": "'McCagg Ezra B. (Scammon, McCagg & Fuller), r. 299 N. Clark'"},
            {"id": COLBERT, "locator": "p. 349: 'one of the elegant conservatories of Mr. E. B. McCagg, directly west of Mr. Ogden's house, and close upon Lasalle Street, went through the fire without the cracking of a glass ... while the other green-house to the leeward, and the mansion, in the center of the spacious grounds ... were consumed'; and 'the famous McCagg place, on North Clark Street'"},
            {"id": MCCAGG_PLATE, "locator": "p. 752, 'RUINS OF E. B. MCCAGG'S RESIDENCE; WITH UNBURNED CONSERVATORY'"},
        ],
        "grade": "documented",
        "position_grade": "inferred",
        "form_grade": "reconstructed",
        "form_note": "A large brick house of two and a half storeys with gables and chimneys, as the ruins Andreas engraves stand; the leeward greenhouse towards Clark Street; the grounds fenced. Sizes, the plan of the grounds and the materials are this project's.",
        "note": "The house stood 'in the center of the spacious grounds', directly west of Mahlon D. Ogden's house, the grounds reaching to LaSalle Street (Colbert and Chamberlin); Edwards puts McCagg at 299 North Clark. The grounds are drawn from the line of Whiting Street to Oak Street, opposite Ogden's block; their south side is inferred. The conservatory that survived is drawn on its own (mccagg_conservatory_1871).",
        "burned_1871": True,
    }


def mccagg_conservatory():
    e0, e1, n0, n1, bearing = mccagg_frame()
    e1 = e0 + CONSERVATORY_STRIP
    e0 += 0.6        # LaSalle Street's line leans more than the grounds' bearing: clear of its walk
    W, D = e1 - e0, n1 - n0
    t, h = 0.15, 1.5
    parts = [
        ["box", 1.0, 4.0, 0, 6.0, 3.2, 26.0, "glass_dark"],
        ["gable", 1.0, 4.0, 3.2, 6.0, 1.3, 26.0, "glass_dark"],
        ["box", 1.0, 4.0, 0, 7.5, 4.6, 7.5, "glass_dark"],
        ["pyramid", 1.0, 4.0, 4.6, 7.5, 2.4, 7.5, "glass_dark"],
        ["box", 1.0, -6.0, 0, 6.6, 0.6, 1.2, "brick"],
        ["cylinder", 5.0, 15.0, 0, 0.9, 7.5, 0.9, "brick_dark"],
        ["box", -W / 2 + t / 2, 0, 0, t, h, D, "frame_white"],
        ["box", 0, D / 2 - t / 2, 0, W, h, t, "frame_white"],
        ["box", 0, -D / 2 + t / 2, 0, W, h, t, "frame_white"],
    ]
    return {
        "id": "mccagg_conservatory_1871",
        "name": "E. B. McCagg's conservatory",
        "kind": "massing",
        "kind_words": "A conservatory in a house's grounds",
        "years": ["1871"],
        "ticket": TICKET,
        "liberty": LIBERTY,
        "at": {"local": [round((e0 + e1) / 2, 2), round((n0 + n1) / 2, 2)], "bearing": round(bearing, 2),
               "basis": "the west end of McCagg's grounds, on LaSalle Street, directly west of M. D. Ogden's house"},
        "where": "the west end of E. B. McCagg's grounds, close upon LaSalle Street",
        "form": {"parts": r2(parts)},
        "sources": [
            {"id": COLBERT, "locator": "p. 349: 'one of the elegant conservatories of Mr. E. B. McCagg, directly west of Mr. Ogden's house, and close upon Lasalle Street, went through the fire without the cracking of a glass or the withering of a leaf'"},
            {"id": MCCAGG_PLATE, "locator": "p. 752, 'RUINS OF E. B. MCCAGG'S RESIDENCE; WITH UNBURNED CONSERVATORY': the long glass house with a raised middle and a chimney stack, standing whole beside the ruins"},
        ],
        "grade": "documented",
        "position_grade": "inferred",
        "form_grade": "reconstructed",
        "form_note": "A long glass house with a raised middle and a stove's stack, as Andreas engraves it standing after the fire; its size and its line along LaSalle Street are this project's.",
        "note": "It survived the fire whole while the house and the other greenhouse burned (Colbert and Chamberlin, p. 349); data/fire/1871.json spares it.",
        "burned_1871": False,
    }


STRUCTURES = [clarke_house, bellinger_cottage]
MASSINGS = [wb_ogden, mccagg_house, mccagg_conservatory]


def world_poly(rec):
    p = rec["phases"][0]["position"]
    e, n = p["utm_e"] - ORIGIN_E, p["utm_n"] - ORIGIN_N
    th = math.radians(p["rotation_deg"]); c, s = math.cos(th), math.sin(th)
    return [(round(e + u * c + v * s, 1), round(n - u * s + v * c, 1)) for u, v in rec["phases"][0]["footprint"]["polygon"]]


def merge_research(entries):
    path = ROOT / "data/landmarks/research.json"
    doc = json.loads(path.read_text())
    by = {L["id"]: i for i, L in enumerate(doc["landmarks"])}
    for L in entries:
        if L["id"] in by:
            doc["landmarks"][by[L["id"]]] = L
        else:
            doc["landmarks"].append(L)
    path.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n")
    print("merged", len(entries), "massings into", path.relative_to(ROOT))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--probe", action="store_true")
    ap.add_argument("--only")
    a = ap.parse_args()
    want = set(a.only.split(",")) if a.only else None
    for b in STRUCTURES:
        rec = b()
        if want and rec["id"] not in want:
            continue
        if a.probe:
            print(rec["id"], world_poly(rec))
            continue
        out = ROOT / "data/structures" / f"{rec['id']}.json"
        out.write_text(json.dumps(rec, indent=1, ensure_ascii=False) + "\n")
        print("wrote", out.relative_to(ROOT))
    ms = [m() for m in MASSINGS]
    ms = [m for m in ms if not want or m["id"] in want]
    if a.probe:
        for m in ms:
            print(m["id"], m["at"])
    elif ms:
        merge_research(ms)


if __name__ == "__main__":
    main()
