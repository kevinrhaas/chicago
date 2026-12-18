"""T-4193 I8: Grace Church (Protestant Episcopal), Wabash Avenue a little south of Fourteenth Street.

Built on the landmark_1871 archetype from Andreas's engraving (vol. 2, p. 411), the only one
of the ticket's five 'massing only' churches that Andreas pictures (his list of illustrations
has none of SS. Peter and Paul, Sinai, the Messiah or the Immaculate Conception).

What the engraving shows, read from the crop committed as
data/sources/assets/landmarks_1871_t4193/andreas_1885_v2_p411_grace_church.jpg: the front to
Wabash Avenue seen from the left (the north-west), its gable with a rose window and a lancet
beside a gabled porch with a pointed door; a tall buttress at the front's left corner rising to
a pinnacle; the long north side of six bays between buttresses, each with a tall lancet under a
gablet; the tower at the front's right (south-west) corner, a square shaft, a belfry stage of
paired lancets with pinnacles at its corners and a tall octagonal spire; a three-storey house
close by on the north and a row of houses on the south.

The camera solved on it (data/reference_views/grace_episcopal_church_1871/andreas_p411.json;
/tmp fit by least squares, eight points, rms 1.9 px) gives, with the front taken 20 m wide
(reconstructed, it sets the scale): the side walls' head 16.2 m, the gable's apex 27.4 m, the
nave 42.8 m long, the spire's tip 53.5 m; the belfry's head (about 22 m) is read off it by eye.
"""
from __future__ import annotations

import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / "docs/RESEARCH/civic-houses-1871-3955"))
import place  # noqa: E402

ORIGIN_E, ORIGIN_N = 447072.7, 4637395.8   # data/datum.json
LIBERTY = "L-1871-institutions-4193"
SETBACK = 0.3
SID = "grace_episcopal_church_1871"

PLATE = "andreas_1885_v2_grace_church_plate"
ANDREAS = "andreas_1885_v2"
EDWARDS = "edwards_chicago_directory_1871"
MITCHELL = "mitchell_1870_chicago_map"

# the solved proportions (see the docstring)
W = 20.0          # the front, across the nave (sets the scale; reconstructed)
Y0 = 3.5          # the nave's front wall, behind the porch and the tower's face
D = 42.8          # the nave's length
EAVE = 16.16      # the side walls' head
APEX = 27.38      # the front gable's apex
SPIRE = 53.46     # the spire's tip
TX0, TX1, TY0 = 15.9, 21.9, 3.0   # the tower's square, at the front's right corner
SOUTH_OF_14TH = 25.0              # 'a short distance south of Fourteenth Street' (reconstructed)


def wrap(comp):
    w = {"value": comp, "confidence": comp.get("confidence", "inferred")}
    if comp.get("sources"):
        w["sources"] = list(comp["sources"])
    w["note"] = comp.get("note")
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


def where():
    """The north-west corner of the footprint (frame origin) on Wabash Avenue's east building line."""
    n14, hw14 = place.ew_info(1000.0, -2522.0)        # Fourteenth Street on the plan
    n0 = n14 - hw14 - SOUTH_OF_14TH
    we, whw, wb = place.ns_info(990.0, n0)
    tilt = wb % 180.0
    tilt = tilt if tilt < 90 else tilt - 180.0
    rot = (90.0 + tilt) % 360.0                       # the front (S face) looks west across Wabash
    return we + whw + SETBACK, n0, rot


def where_note():
    e, n, rot = where()
    return f"E {e:8.1f} N {n:8.1f} rot {rot:6.1f}  (Wabash av. east side, {SOUTH_OF_14TH:.0f} m south of Fourteenth)"


def composition():
    src = [PLATE]
    stone = "limestone"            # 'the walls being of Athens stone' (Andreas p. 410): the buff Joliet-Lemont limestone
    trim = {"kind": "light", "proj": 0.3, "material": "stone_trim"}
    roof = {"kind": "gable", "h": round(APEX - EAVE, 2), "eave": 0.4, "covering": "slate", "ridge": "y"}
    pitch = D / 6.0
    bay_s = [round(pitch * (i + 0.5), 2) for i in range(6)]
    butt = [{"s": round(pitch * k, 2), "w": 1.2, "proj": 1.2, "joints": False} for k in range(1, 6)]
    lancet = win("pointed", 2.6, 8.0, 0.5)
    side_levels = [1.5, round(EAVE - 1.5, 2)]
    blocks = [
        part("attested", src,
             "The nave, its long north side of six bays between buttresses, a tall lancet in each under a "
             "gablet, and its front gable to Wabash Avenue with a lancet beside the porch, as Andreas's "
             "engraving draws it. Its walls' head (16.2 m), the gable's apex (27.4 m) and its length (42.8 m) "
             "are read through the camera solved on the engraving, on a front taken 20 m wide "
             f"(reconstructed, {LIBERTY}). The south side, hidden in the engraving, repeats the north; the east end is reconstructed.",
             name="the nave", box=[0.0, Y0, W, Y0 + D], storeys=side_levels, wall=stone, water_table=0.7,
             trim="stone_trim", cornice=trim, roof=roof,
             faces={
                 "S": face({"at": [3.0]}, [None, win("pointed", 1.6, 6.4, 1.4)]),
                 "W": face({"at": bay_s}, [None, lancet], levels=side_levels, pilasters=butt),
                 "E": face({"at": bay_s[1:]}, [None, lancet], levels=side_levels,
                           pilasters=[b for b in butt if b["s"] > TY0 + 6.0 - Y0]),
                 "N": face({"at": [W / 2]}, [None, win("pointed", 4.2, 9.6, 1.0)], levels=side_levels),
             }),
        part("attested", src,
             "The tall gabled porch before the front, its deep pointed doorway to Wabash Avenue, its gable rising "
             "to the rose's foot, as the engraving draws it; its depth is reconstructed.",
             name="the porch", box=[6.2, 0.8, 13.8, Y0], storeys=[7.0], wall=stone, water_table=0.5,
             cornice={"kind": "light", "proj": 0.2, "material": "stone_trim"},
             roof={"kind": "gable", "h": 5.4, "eave": 0.3, "covering": "slate", "ridge": "y"},
             faces={"S": face({"at": [3.8]}, [win("door_pointed", 3.6, 6.4, 0.0, "arch")]),
                    "W": "blank", "E": "blank", "N": "none"}),
        part("attested", src,
             "The rose window in the front gable, its centre at about the side walls' head (16.1 m through the "
             "solved camera) and about 5.7 m across, as the engraving draws it in its moulded ring; the archetype "
             "opens windows only in a wall under its own head, so the rose is carried on a shallow panel of the "
             "gable wall standing 0.3 m proud of it, the rose's ring in the pale trim of the 'exterior ornaments of "
             "Iowa marble' (Andreas p. 410); the panel is reconstructed.",
             name="the rose's panel", box=[6.95, Y0 - 0.3, 13.05, Y0 + 0.1], storeys=[8.0, 5.25], wall=stone,
             roof={"kind": "mansard", "h": 5.95, "inset": 0.0, "run": 0.01, "covering": "rubble_stone",
                   "dormers": {"S": {"kind": "oculus", "w": 5.7, "h": 5.7, "z_off": 0.0, "at": [3.05], "body": "stone_trim"}}},
             faces={"W": "blank", "E": "blank", "N": "none"}),
    ]
    gablets = [part("attested", src, "A gablet over a bay of the long side, as the engraving draws them.",
                    block=0, face=face_k, s=s, w=round(pitch - 0.5, 2), h=5.0, depth=2.2, material="stone_wall", covering="slate")
               for face_k, ss in (("W", bay_s), ("E", bay_s[1:])) for s in ss]
    tc = [(TX0 + TX1) / 2, TY0 + (TX1 - TX0) / 2]
    tw = TX1 - TX0
    belfry_w = tw - 0.4
    z1 = 13.5 + 0.3
    z2 = z1 + 8.0 + 0.3
    towers = [
        part("attested", src,
             "The tower at the front's south-west corner, a square shaft of stone with a lancet to each street "
             "side, as the engraving draws it; its door is reconstructed.",
             name="the tower", at=tc, z0=0.0, plan="square", wall=stone,
             stages=[{"w": tw, "h": 13.5, "cornice_proj": 0.3,
                      "openings": [{"kind": "door_pointed", "w": 1.8, "h": 3.4, "sill": 0.0, "faces": [2]},
                                   {"kind": "pointed", "w": 1.2, "h": 4.2, "sill": 6.5, "faces": [3]}]},
                     {"w": belfry_w, "h": 8.0, "cornice_proj": 0.35,
                      "openings": {"kind": "pointed", "w": 0.95, "h": 5.4, "sill": 0.4, "count": 2, "louvre": True}}],
             cap={"kind": "flat"}),
        part("attested", src,
             "The tall octagonal spire on the tower, its tip read at 53.5 m through the solved camera; its "
             "covering is reconstructed (slate).",
             name="the spire", at=tc, z0=z2, plan="octagon", wall=stone,
             stages=[{"w": belfry_w - 2.0, "h": 0.6, "cornice": False}],
             cap={"kind": "pyramid", "h": round(SPIRE - z2 - 0.6 - 1.0, 2), "covering": "slate"}, finial=1.0),
    ]
    for dx in (-1, 1):
        for dy in (-1, 1):
            towers.append(part("attested", src, "A pinnacle at a corner of the belfry, as the engraving draws them.",
                               name="a belfry pinnacle", at=[round(tc[0] + dx * (belfry_w / 2 - 0.3), 2),
                                                             round(tc[1] + dy * (belfry_w / 2 - 0.3), 2)],
                               z0=z2, plan="square", wall=stone, stages=[{"w": 0.8, "h": 1.4, "cornice": False}],
                               cap={"kind": "pyramid", "h": 3.4, "covering": "stone_trim"}, finial=0.5))
    towers.append(part("attested", src,
                       "The buttress at the front's north-west corner rising to a pinnacle above the gable's foot, "
                       "about 26 m, as the engraving draws it.",
                       name="the corner pinnacle", at=[0.0, Y0], z0=0.0, plan="square", wall=stone,
                       stages=[{"w": 1.6, "h": 21.6, "cornice_proj": 0.15}],
                       cap={"kind": "pyramid", "h": 4.0, "covering": "stone_trim"}, finial=0.5))
    towers.append(part("attested", src, "The cross on the front gable's apex, as the engraving draws it (its form simplified).",
                       name="the gable's cross", at=[W / 2, Y0], z0=APEX - 0.4, plan="square", wall=stone,
                       stages=[{"w": 0.5, "h": 1.2, "cornice": False}],
                       cap={"kind": "pyramid", "h": 0.6, "covering": "stone_trim"}, finial=2.2))
    comp = {
        "confidence": "inferred",
        "fire": {"fate": "survived", "left": "whole", "sources": [ANDREAS],
                 "note": "South of the burnt district (its southern edge on Wabash Avenue was at Congress Street, "
                         "Andreas vol. 2, p. 740); Grace Church stood after the fire."},
        "blocks": blocks, "towers": towers, "pediments": gablets,
        "steps": [{"block": 1, "face": "S", "s0": 2.1, "s1": 4.7, "n": 3, "confidence": "reconstructed"}],
        "note": "Built to Andreas's engraving of Grace Church (vol. 2, p. 411) and his account (p. 410): a lot "
                "'on Wabash Avenue, a short distance south of Fourteenth Street', 'in the style of architecture "
                "prevalent in the thirteenth century, the walls being of Athens stone, and the exterior ornaments "
                "of Iowa marble', dedicated on Easter Sunday, 28 March 1869. Heights and lengths are read through "
                "the camera solved on the engraving from a reconstructed 20 m front; the east end, the south side "
                "and the roofs' covering are reconstructed.",
        "sources": [PLATE, ANDREAS, EDWARDS],
    }
    return comp


def record():
    e, n, rot = where()
    comp = composition()
    poly = [[-1.2, 2.6], [6.6, 2.6], [6.6, 0.0], [13.4, 0.0], [13.4, 2.6], [TX1, 2.6], [TX1, TY0 + 6.0],
            [W + 1.0, TY0 + 6.0], [W + 1.0, Y0 + D], [-1.2, Y0 + D]]
    pos = {
        "utm_e": round(ORIGIN_E + e, 3), "utm_n": round(ORIGIN_N + n, 3), "rotation_deg": round(rot, 2),
        "symbolic_location": "East side of Wabash Avenue, a short distance south of Fourteenth Street.",
        "confidence": "inferred", "sources": [ANDREAS, EDWARDS, MITCHELL],
        "note": "'A lot was purchased on Wabash Avenue, a short distance south of Fourteenth Street' (Andreas vol. 2, "
                "p. 410); 'GRACE CHURCH - Wabash av. near Fourteenth' (Edwards 1871). Set on the plan's east "
                f"building line of Wabash Avenue, its north wall {SOUTH_OF_14TH:.0f} m south of Fourteenth Street's "
                "building line, the front to the avenue. Neither source names the side; the east side follows the "
                "T-4007 research placement (data/landmarks/research.json), and the distance south is reconstructed "
                f"({LIBERTY}). The footprint's origin is local E {e:.2f} N {n:.2f}.",
        "derivation": {"method": "not_derivable",
                       "reason": "Set on the 1871 plan's street lines (traced from Mitchell's 1870 map) at the place the "
                                 "texts name in words; no platted lot or traced frontage for the 1871 city is in "
                                 "data/traces/street_control.json to recompute it from."},
    }
    phase = {
        "id": "church_1869_1871",
        "documented_range": {"from": "1869-03-28", "to": "1871-12-31", "confidence": "attested", "sources": [ANDREAS],
                             "note": "Dedicated on Easter Sunday, 28 March 1869 (Andreas vol. 2, p. 410); outside the "
                                     "burnt district, it stood after the fire; the range ends with the year the 1871 "
                                     "scene covers."},
        "build_note": "Built T-4193 (2026-12-18) on the landmark_1871 archetype from Andreas's engraving (vol. 2, p. 411).",
        "history": "Grace Church was the Episcopal parish's new stone church, dedicated at Easter 1869. It stood "
                   "south of the fire's reach, its spire high over Wabash Avenue.",
        "position": pos,
        "footprint": {"polygon": poly, "confidence": "reconstructed", "sources": [PLATE, ANDREAS],
                      "note": f"The nave {W:.0f} m across by {D:.1f} m long, the tower at its south-west corner and the "
                              "porch before its front; the length and the tower's size are read through the solved "
                              f"camera on the reconstructed 20 m front ({LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return {
        "id": SID, "name": "Grace Church (Episcopal), Wabash Avenue near Fourteenth Street",
        "archetype": "landmark_1871",
        "function": {"value": "church", "confidence": "attested", "sources": [ANDREAS, EDWARDS],
                     "note": "Grace Church, Protestant Episcopal; Rev. Clinton Locke, rector (Andreas vol. 2, p. 410; "
                             "Edwards 1871)."},
        "built": {"value": 1868, "confidence": "attested", "sources": [ANDREAS],
                  "note": "Dedicated on Easter Sunday, 28 March 1869 (Andreas vol. 2, p. 410); built 1868-69."},
        "research_note": "GRACE CHURCH (Protestant Episcopal), built by T-4193 for the 1871 scene, replacing the "
                         "generic church massing T-4007 drew from words alone. Andreas (vol. 2, p. 410): a lot on "
                         "Wabash Avenue 'a short distance south of Fourteenth Street', thirteenth-century Gothic, "
                         "walls of Athens stone, ornaments of Iowa marble, lot $25,000, church $100,000, dedicated "
                         "Easter 1869; the old church at Wabash and Peck Court sold to Kehilath Anshe Maarab. Edwards "
                         "1871: 'Wabash av. near Fourteenth', Rev. Clinton Locke rector. Andreas engraves it on p. 411; "
                         "a camera is solved on the engraving in data/reference_views/grace_episcopal_church_1871/.",
        "phases": [phase],
    }
