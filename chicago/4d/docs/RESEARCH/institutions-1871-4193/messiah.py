"""T-4193 I8, round 4: the Church of the Messiah (First Unitarian), Wabash Avenue north of Hubbard Court.

Built on the landmark_1871 archetype from John Carbutt's two stereographs of it (the J. Paul Getty
Museum, 84.XC.979.2761 '179.-Unitarian Church, Wabash Avenue' and 84.XC.979.2690 '21. Church of the
Messiah, Wabash av.', about 1865-1875, public domain). Andreas (vol. 2, p. 439): the lot 'on Wabash
Avenue, north of Hubbard Court' was chosen in June 1862, the corner-stone laid on 9 April 1863 and
services held in the building from 22 November 1863; in 1871 'it stood on the very verge of the
burned district, but was saved by the use of gunpowder in blowing up other buildings'.

What the pictures show (read from the crop of the frontal view committed as
data/sources/assets/landmarks_1871_t4193/carbutt_179_unitarian_church_wabash.jpg): a front of
rock-faced ashlar in three parts; a nave between two square buttress-towers, each carried up past
the nave's eaves as a slender octagon with a corbelled capital and a spirelet; a lower aisle on each
side behind a raking parapet, an octagonal pinnacle of the same kind at each outer corner; the nave
front a round-arched doorway in a moulded ring on clustered shafts over a broad flight of steps,
a stringcourse, three round-arched windows over it (the middle one wide and traceried), a small rose
in the gable, a corbel table under each rake, a cross on the apex; each aisle front a tall
round-arched window over a stringcourse and a smaller one below. The oblique view (no. 21) shows the
long south side going back under the aisle's roof, a house close by on the south.

The camera solved on the frontal view (data/reference_views/church_of_the_messiah_wabash_1871/
carbutt_179.json; fitted by least squares on 23 points, rms 6.2 px on the 1341 x 1374 crop) gives,
with the front taken 18.26 m wide (reconstructed: the T-4007 massing's width; it sets the scale) and
a focal length of 2100 px (reconstructed, a stereo lens of about five inches): the outer pinnacles'
cornice 12.4 m and tips 16.4 m, the buttress-towers' cornice 16.1 m and spire tips 21.2 m, the
gable's apex 18.35 m, the rose's centre 14.7 m, the stringcourse 6.9 m; the steps rise about 0.9 m
to the door's sill. The steps' risers read through it at about 0.14 m, a check on the width.
"""
from __future__ import annotations

import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / "docs/RESEARCH/civic-houses-1871-3955"))
import place  # noqa: E402

ORIGIN_E, ORIGIN_N = 447072.7, 4637395.8   # data/datum.json
LIBERTY = "L-1871-churches-pictures-4193-r4"
SID = "church_of_the_messiah_wabash_1871"
WITHDRAWS = "church_of_the_messiah_1871"      # T-4007's research massing, placed by mistake on the North Side
WITHDRAW_NOTE = ("Withdrawn from 1871 by T-4193 round 4 (2026-12-19): the church is built as its own structure, "
                 "data/structures/church_of_the_messiah_wabash_1871.json, to John Carbutt's two stereographs of it, on "
                 "Wabash Avenue north of Hubbard Court; this massing had been placed on Cass Street at Michigan Street in "
                 "the North Division (the plan's Hubbard Street read for Hubbard Court) and is kept as the record of the "
                 "first reading.")

FRONT = "getty_carbutt_unitarian_church_wabash"      # no. 179, the frontal view (camera solved on it)
OBLIQUE = "getty_carbutt_church_of_the_messiah"     # no. 21, the view from the south-west
ANDREAS = "andreas_1885_v2"
EDWARDS = "edwards_chicago_directory_1871"
MITCHELL = "mitchell_1870_chicago_map"

# the solved proportions (see the docstring); x across the front from its north (left) end, y back from it
W = 18.26            # the front's width (reconstructed: sets the scale)
D = 39.28            # the church's length (reconstructed: the T-4007 massing's; the pictures do not show the east end)
XN = 4.31            # the nave's side walls, on the buttress-towers' centre lines
TW = 1.31            # a buttress-tower's square shaft
XO = 0.91            # an outer pinnacle's square shaft
NAVE_HEAD = 14.0     # the nave's walls' head, where the gable's rakes meet the towers' lines
APEX = 18.35
AISLE_HEAD = 10.6    # the aisles' side walls (their raking parapets meet the outer pinnacles at 11.3 m)
AISLE_RIDGE = 13.8   # the aisles' lean-to roofs against the nave's walls, kept below the raking parapets
PARAPET_FOOT, PARAPET_TOP = 10.75, 14.33   # the aisles' raking parapets on the front: 11.5 m at the pinnacles, 13.8 m at the towers
STRING = 6.95        # the nave front's stringcourse
SILL = 0.9           # the door's sill: the steps' rise
SETBACK = 2.2        # the front behind Wabash Avenue's building line: the steps stand clear of the walk
SOUTH_SETBACK = 0.6  # the south wall behind Hubbard Court's building line


def wrap(comp):
    w = {"value": comp, "confidence": comp.get("confidence", "inferred")}
    if comp.get("sources"):
        w["sources"] = list(comp["sources"])
    w["note"] = comp.get("note")
    return w


def part(conf, sources, note, **kw):
    kw.update({"confidence": conf, "sources": sources, "note": note})
    return kw


def where():
    """The front's north end (the frame origin) on Wabash Avenue's east side, the south wall on Hubbard
    Court's north building line (the north-east corner, T-4007's choice of the four)."""
    e_line, hw_ns, bearing = place.ns_info(983.3, -1516.7)     # Wabash Avenue at Hubbard Court (the plan's junction)
    n_line, hw_ew = place.ew_info(983.3, -1516.7)
    tilt = bearing % 180.0
    tilt = tilt if tilt < 90 else tilt - 180.0
    rot = (90.0 + tilt) % 360.0                     # the front (S face) looks west across Wabash Avenue
    n0 = n_line + hw_ew + SOUTH_SETBACK + W         # the front's north end
    return e_line + hw_ns + SETBACK, n0, rot


def where_note():
    e, n, rot = where()
    return f"E {e:8.1f} N {n:8.1f} rot {rot:6.1f}  (Wabash av. east side, north of Hubbard ct.)"


def composition():
    src = [FRONT]
    both = [FRONT, OBLIQUE]
    stone = "limestone"     # rock-faced ashlar, pale in both prints (its quarry is not named: reconstructed as the Joliet-Lemont stone)
    L = W - 2 * XN          # the nave's front between the towers' centre lines
    c = L / 2
    nave_faces = {
        "S": {"bays": {"at": [round(c - 2.43, 2), round(c, 2), round(c + 2.43, 2)]},
              "levels": [STRING, round(NAVE_HEAD - STRING, 2)],
              "storeys": [{"kind": "door_round", "w": 2.97, "h": 4.3, "sill": 0.95, "hood": "arch", "bays": {"at": [round(c, 2)]}},
                          {"kind": "round", "w": 0.94, "h": 4.3, "sill": 0.23, "hood": "arch"}],
              "override": [{"bays": [1], "storeys": [1], "w": 2.16, "h": 5.17, "sill": 0.21}],
              "belts": [1]},
        "N": {"bays": {"at": [round(c, 2)]}, "levels": [STRING, round(NAVE_HEAD - STRING, 2)],
              "storeys": [None, {"kind": "round", "w": 2.2, "h": 5.0, "sill": 0.4, "hood": "arch"}]},
        "W": "blank", "E": "blank",
    }
    bays_side = [round(3.2 + 5.4 * i, 2) for i in range(7)]
    aisle_side = {"bays": {"at": bays_side}, "levels": [6.1, 4.5],
                  "storeys": [{"kind": "round", "w": 1.05, "h": 2.45, "sill": 2.2, "hood": "arch"},
                              {"kind": "round", "w": 1.13, "h": 3.05, "sill": 0.35, "hood": "arch"}],
                  "belts": [1]}
    aisle_front = lambda s, span: {"bays": {"at": [s]}, "levels": [6.1, 4.5], "span": span,
                             "storeys": [{"kind": "round", "w": 1.05, "h": 2.45, "sill": 2.2, "hood": "arch"},
                                         {"kind": "round", "w": 1.13, "h": 3.05, "sill": 0.35, "hood": "arch"}],
                             "belts": [1]}
    lean = {"kind": "gable", "h": round(AISLE_RIDGE - AISLE_HEAD, 2), "eave": 0.0, "covering": "slate", "ridge": "y"}
    blocks = [
        part("attested", src,
             "The nave's front between the buttress-towers: the round-arched doorway in its moulded ring over the steps, "
             "the stringcourse, the three round-arched windows (the middle one wide), the gable to its apex, as Carbutt's "
             "frontal view shows them; heights and widths read through the camera solved on it, on a front taken "
             f"{W} m wide (reconstructed, {LIBERTY}). The nave's length and its east end are reconstructed.",
             name="the nave", box=[XN, 0.0, round(W - XN, 2), D], storeys=[STRING, round(NAVE_HEAD - STRING, 2)],
             wall=stone, water_table=0.6, trim="stone_trim",
             roof={"kind": "gable", "h": round(APEX - NAVE_HEAD - 0.75, 2), "eave": 0.3, "covering": "slate", "ridge": "y"},
             faces=nave_faces),
        part("attested", both,
             "The north aisle: its front behind a raking parapet, a tall round-arched window over a stringcourse and a "
             "smaller one below, as the frontal view shows the south aisle's (this one is behind a tree there); its lean-to "
             "roof against the nave. Its long north side, two tiers of round-arched windows in seven bays, is reconstructed "
             "after the front's.",
             name="the north aisle", box=[0.0, 0.15, round(2 * XN, 2), D], storeys=[6.1, 4.5], wall=stone,
             water_table=0.6, trim="stone_trim", roof=lean,
             faces={"S": aisle_front(2.3, [0.0, XN]), "W": aisle_side, "N": "blank", "E": "none"}),
        part("attested", both,
             "The south aisle: its front behind a raking parapet, a tall round-arched window over a stringcourse and a "
             "smaller one below, as the frontal view shows it; its lean-to roof against the nave going back along the "
             "south side, as the oblique view shows it. The side's windows are reconstructed after the front's.",
             name="the south aisle", box=[round(W - 2 * XN, 2), 0.15, W, D], storeys=[6.1, 4.5], wall=stone,
             water_table=0.6, trim="stone_trim", roof=lean,
             faces={"S": aisle_front(round(2 * XN - 2.3, 2), [XN, round(2 * XN, 2)]), "E": aisle_side, "N": "blank", "W": "none"}),
    ]
    rake = [part("attested", src,
                 f"The {side} aisle's front carried up as a raking parapet with a coping, standing clear of its lean-to "
                 "roof behind, as the frontal view shows it (no roof shows over it).",
                 block=k + 1, face="S", s=XN, w=round(2 * XN, 2), h=round(PARAPET_TOP - PARAPET_FOOT, 2),
                 z=PARAPET_FOOT, depth=0.35, material="stone_wall", covering="stone_trim")
            for k, side in enumerate(("north", "south"))]
    rake += [part("attested", src,
                 "The gable's coping along both rakes, as the frontal view shows it.",
                 block=0, face="S", s=round(c, 2), w=round(L + 0.5, 2), h=round(APEX - NAVE_HEAD + 0.25, 2),
                 z=round(NAVE_HEAD - 0.05, 2), depth=0.35, material="stone_wall", covering="stone_trim")]
    towers = []
    for k, x in enumerate((XN, W - XN)):
        side = "north" if k == 0 else "south"
        towers.append(part("attested", src,
                           f"The {side} buttress-tower beside the nave's front: a square shaft of the ashlar, about 0.95 m a side, to a "
                           "corbelled cornice 1.3 m across at 16.1 m, set back over a wider stage at the stringcourse, as the frontal view shows it.",
                           name=f"the {side} buttress-tower", at=[round(x, 2), 0.0], z0=0.0, plan="square", wall=stone,
                           stages=[{"w": TW - 0.06, "h": STRING, "cornice_proj": 0.06},
                                   {"w": TW - 0.36, "h": round(16.1 - STRING, 2), "cornice_proj": 0.18}], cap={"kind": "flat"}))
        towers.append(part("attested", src,
                           f"The {side} tower's octagon over its cornice, its corbelled capital at 18.4-19.2 m and its "
                           "spirelet to 21.2 m with a finial, as the frontal view shows them.",
                           name=f"the {side} tower's octagon and spirelet", at=[round(x, 2), 0.0], z0=16.4, plan="octagon",
                           wall=stone, stages=[{"w": 0.72, "h": 2.03, "cornice": False},
                                               {"w": 1.05, "h": 0.8, "cornice_proj": 0.08}],
                           cap={"kind": "pyramid", "h": 1.7, "covering": "stone_trim"}, finial=0.6))
    for k, x in enumerate((XO / 2, W - XO / 2)):
        side = "north" if k == 0 else "south"
        towers.append(part("attested", src,
                           f"The pinnacle at the front's {side} corner: a square shaft, set back over a wider stage at the aisle's stringcourse, to a cornice at 12.4 m, an octagon "
                           "with a capital and a spirelet to 16.4 m, as the frontal view shows it.",
                           name=f"the {side} corner pinnacle", at=[round(x, 2), 0.0], z0=0.0, plan="square", wall=stone,
                           stages=[{"w": XO + 0.14, "h": 6.1, "cornice_proj": 0.05},
                                   {"w": XO - 0.06, "h": 6.26, "cornice_proj": 0.2}], cap={"kind": "flat"}))
        towers.append(part("attested", src,
                           f"The {side} corner pinnacle's octagon, capital and spirelet.",
                           name=f"the {side} pinnacle's octagon and spirelet", at=[round(x, 2), 0.0], z0=12.6,
                           plan="octagon", wall=stone, stages=[{"w": 0.54, "h": 1.7, "cornice": False},
                                                               {"w": 0.8, "h": 0.36, "cornice_proj": 0.05}],
                           cap={"kind": "pyramid", "h": 1.4, "covering": "stone_trim"}, finial=0.35))
    towers.append(part("attested", src, "The cross on the gable's apex, to about 20.2 m, as the frontal view shows it (its form simplified).",
                       name="the gable's cross", at=[round(W / 2, 2), 0.0], z0=APEX - 0.4, plan="square", wall=stone,
                       stages=[{"w": 0.45, "h": 0.9, "cornice": False}],
                       cap={"kind": "pyramid", "h": 0.5, "covering": "stone_trim"}, finial=0.8))
    rose = [part("attested", src,
                 "The small rose in the gable, its centre at 14.7 m and about 1.3 m across through the solved camera, a "
                 "moulded ring round its dark glass (its tracery is not drawn).",
                 at=[round(W / 2, 2), -0.02], normal=[0.0, -1.0], z=14.7, r=0.67, face_material="sash")]
    boxes = []

    def corbels(block, s0, s1, z_at, note):
        n = int((s1 - s0) / 0.36)
        at = [round(s0 + (s1 - s0) * (i + 0.5) / n, 3) for i in range(n)]
        for s in at:
            zt = round(z_at(s) - 0.22, 3)
            boxes.append(part("attested", src, note, block=block, face="S", at=[s], w=0.15,
                              z0=round(zt - 0.45, 3), z1=zt, d0=0.0, d1=0.2, material="stone_trim"))

    half = (L + 0.5) / 2
    hp = APEX - NAVE_HEAD + 0.25
    nave_rake = lambda s: NAVE_HEAD - 0.05 + hp * (1 - abs(s - c) / half)
    note = "The corbel table under the gable's rakes, small corbels close-set, as the frontal view shows it."
    corbels(0, TW / 2 + 0.1, c - 0.2, nave_rake, note)
    corbels(0, c + 0.2, L - TW / 2 - 0.1, nave_rake, note)
    ah = AISLE_RIDGE - AISLE_HEAD
    note = "The corbel table under each aisle's raking parapet, as the frontal view shows it."
    ph = PARAPET_TOP - PARAPET_FOOT
    corbels(1, XO + 0.1, XN - TW / 2 - 0.1, lambda s: PARAPET_FOOT + ph * s / XN, note)
    corbels(2, XN + TW / 2 + 0.1, 2 * XN - XO - 0.1, lambda s: PARAPET_FOOT + ph * (2 * XN - s) / XN, note)
    spring = SILL + 0.05 + 4.3 - 2.97 / 2
    for s0, s1 in ((c - 2.5, c - 1.52), (c + 1.52, c + 2.5)):
        boxes.append(part("attested", src,
                          "The clustered shafts either side of the doorway, carrying its moulded ring, as the frontal view "
                          "shows them (drawn as one pier of shafts a side; their capitals simplified).",
                          block=0, face="S", s0=round(s0, 2), s1=round(s1, 2), z0=SILL, z1=round(spring, 2),
                          d0=0.0, d1=0.22, material="stone_trim"))
        boxes.append(part("attested", src, "The shafts' capitals.", block=0, face="S", s0=round(s0 - 0.08, 2),
                          s1=round(s1 + 0.08, 2), z0=round(spring, 2), z1=round(spring + 0.25, 2), d0=0.0, d1=0.3,
                          material="stone_trim"))
    # the moulded ring over the doorway, 1.55 to 2.5 m from its centre, laid in thin courses
    r0, r1, dz = 1.55, 2.5, 0.15
    z = spring + 0.25
    while z < spring + r1 - 1e-6:
        zm = min(z + dz, spring + r1) - spring
        lo = z - spring
        outer = math.sqrt(max(r1 * r1 - lo * lo, 0.0))
        inner = math.sqrt(r0 * r0 - zm * zm) if zm < r0 else None
        spans = [(c - outer, c - inner), (c + inner, c + outer)] if inner is not None else [(c - outer, c + outer)]
        for a, b in spans:
            boxes.append(part("attested", src, "The doorway's moulded ring, as the frontal view shows it (its mouldings "
                              "simplified to a plain band laid in courses).", block=0, face="S", s0=round(a, 3),
                              s1=round(b, 3), z0=round(z, 3), z1=round(z + dz, 3), d0=0.0, d1=0.16, material="stone_trim"))
        z += dz
    pots = []
    zr = AISLE_HEAD + ah * (1 - 1.6 / XN)
    for y in (9.0, 16.0, 23.0, 30.0):
        pots.append(part("attested", [OBLIQUE],
                         "A ventilator on the south aisle's roof, a short round-capped stack, as the oblique view shows "
                         "four there (their places along it read roughly).",
                         at=[round(W - XN + 1.6, 2), y], w=0.5, d=0.5, z0=round(zr - 0.4, 2), h=1.3, material="stone_trim",
                         cap=True))
    comp = {
        "confidence": "inferred",
        "fire": {"fate": "survived", "left": "whole", "sources": [ANDREAS],
                 "note": "'It stood on the very verge of the burned district, but was saved by the use of gunpowder in "
                         "blowing up other buildings' (Andreas vol. 2, p. 439)."},
        "blocks": blocks, "towers": towers, "pediments": rake, "medallions": rose, "face_boxes": boxes,
        "chimneys": pots,
        "steps": [{"block": 0, "face": "S", "s0": round(c - 3.4, 2), "s1": round(c + 3.4, 2), "n": 5, "rise": 0.18,
                   "tread": 0.4, "confidence": "inferred",
                   "note": "Read through the camera solved on Carbutt's frontal view (no. 179): the flight rises "
                           "about 0.9 m to the door's sill in risers of about 0.14-0.18 m, and spans the doorway's "
                           "moulded ring; the tread depth is reconstructed."}],
        "note": "Built to John Carbutt's stereographs of the church (the frontal view no. 179 and the view from the "
                "south-west no. 21, J. Paul Getty Museum) and Andreas's account (vol. 2, p. 439): the First Unitarian "
                "Church's building of 1863 on Wabash Avenue north of Hubbard Court, the Church of the Messiah. Heights and "
                "widths are read through the camera solved on the frontal view from a reconstructed 18.26 m front; the "
                "length, the east end, the long sides' windows and the roofs' covering are reconstructed.",
        "sources": [FRONT, OBLIQUE, ANDREAS, EDWARDS],
    }
    return comp


def record():
    e, n, rot = where()
    comp = composition()
    poly = [[-0.1, -0.7], [round(W + 0.1, 2), -0.7], [round(W + 0.1, 2), D], [-0.1, D]]   # the towers 0.6 m proud of the front, the pinnacles 0.1 m past the sides
    pos = {
        "utm_e": round(ORIGIN_E + e, 3), "utm_n": round(ORIGIN_N + n, 3), "rotation_deg": round(rot, 2),
        "symbolic_location": "East side of Wabash Avenue, north of Hubbard Court.",
        "confidence": "inferred", "sources": [ANDREAS, EDWARDS, MITCHELL],
        "note": "'A lot upon which to erect a new edifice was selected on Wabash Avenue, north of Hubbard Court' (Andreas "
                "vol. 2, p. 439); 'CHURCH OF THE MESSIAH - Wabash av. corner Hubbard ct.' (Edwards 1871). Set on the 1870 "
                "plan's east building line of Wabash Avenue, its south wall on Hubbard Court's north building line (the "
                "north-east corner of the four, T-4007's choice, the south-west being the First Baptist Church's), the "
                f"front {SETBACK} m back so that its steps stand off the walk. T-4007's massing of it stood on Cass Street "
                "at Michigan Street in the North Division, the plan's Hubbard Street having been read for Hubbard Court; "
                "both sources put it in the South Division. Which side of the avenue and how far north of the court are "
                f"reconstructed ({LIBERTY}); Carbutt's view from the south-west shows a house close by the church's south "
                f"side, which may mean it stood a lot or more north of the corner. The footprint's origin is local E {e:.2f} N {n:.2f}.",
        "derivation": {"method": "not_derivable",
                       "reason": "Set on the 1871 plan's street lines (traced from Mitchell's 1870 map) at the place the "
                                 "texts name in words; no platted lot or traced frontage for the 1871 city is in "
                                 "data/traces/street_control.json to recompute it from."},
    }
    phase = {
        "id": "church_1863_1871",
        "documented_range": {"from": "1863-11-22", "to": "1871-12-31", "confidence": "attested", "sources": [ANDREAS],
                             "note": "Services were first held in it on 22 November 1863 (Andreas vol. 2, p. 439); it "
                                     "survived the fire; the range ends with the year the 1871 scene covers."},
        "build_note": "Built T-4193 round 4 (2026-12-19) on the landmark_1871 archetype from Carbutt's stereographs.",
        "history": "The First Unitarian Society's stone church, the Church of the Messiah, opened in 1863. In the fire "
                   "it stood at the very edge of the burned district and was saved when buildings near it were blown up.",
        "position": pos,
        "footprint": {"polygon": poly, "confidence": "reconstructed", "sources": [FRONT, ANDREAS],
                      "note": f"The front {W} m wide with its towers standing 0.6 m proud of it and its corner pinnacles 0.1 m past the sides, by {D} m long; the "
                              "front's width sets the scale of every reading through the solved camera, and the length is "
                              f"the T-4007 massing's (both reconstructed, {LIBERTY})."},
        "form": {"composition": wrap(comp)},
    }
    return {
        "id": SID, "name": "Church of the Messiah (Unitarian), Wabash Avenue at Hubbard Court",
        "archetype": "landmark_1871",
        "function": {"value": "church", "confidence": "attested", "sources": [ANDREAS, EDWARDS],
                     "note": "The First Unitarian Church, called the Church of the Messiah; Rev. Robert Laird Collier, "
                             "pastor from 1866 (Andreas vol. 2, p. 439; Edwards 1871)."},
        "built": {"value": 1863, "confidence": "attested", "sources": [ANDREAS],
                  "note": "Corner-stone laid 9 April 1863; services from 22 November 1863 (Andreas vol. 2, p. 439)."},
        "research_note": "CHURCH OF THE MESSIAH (First Unitarian), built by T-4193 round 4 for the 1871 scene, replacing "
                         "the generic church massing T-4007 drew from words alone (and set on the North Side by a misread "
                         "street name). Andreas (vol. 2, p. 439): lot on Wabash Avenue north of Hubbard Court chosen June "
                         "1862, corner-stone 9 April 1863, services from 22 November 1863, debt paid 1868, 'not destroyed' "
                         "in 1871, saved by gunpowder at the burned district's edge. Edwards 1871: 'Wabash av. corner "
                         "Hubbard ct.' John Carbutt photographed it twice for his 'Views of Chicago' (J. Paul Getty Museum "
                         "84.XC.979.2761 and 84.XC.979.2690); a camera is solved on the frontal view in "
                         "data/reference_views/church_of_the_messiah_wabash_1871/.",
        "phases": [phase],
    }
