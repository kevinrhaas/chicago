#!/usr/bin/env python3
"""T-3804: the 1871 street walls round the jaunt stops, matched to the period street views.

    python3 tools/build_1871_street_walls.py           # write data/context/1871/street_walls.json
    python3 tools/build_1871_street_walls.py --check   # the committed file still stands on its inputs

The generated 1871 city (generators/city_1871_emit.py) fills each downtown block with rows
facing one street, so the other street of a corner block shows the rows' side walls and
the gaps between them, and the rows' storeys and fronts are drawn from the whole city's mix.
The period views show something else on these business streets: party wall to party wall,
four and five storeys, Italianate stone and brick fronts with hooded arched windows, cast-iron
shop fronts, bracketed cornices and here and there a mansard. This tool writes, for the block
faces round the jaunt stops (the faces `directory_fronts.json` already calibrates):

  * `profiles`, one per street, read from the views listed in each (storeys, the mix of stone,
    brick and painted fronts, window heads, ground storeys, cornices, mansards, balconies);
  * `rows`, a restyle of every generated shop front standing on those faces: its storeys and
    height brought to its street's, its front's material and its style drawn from the profile;
  * `fill`, new attached fronts where a face has none (the side walls and gaps), each sized
    to the gap and set on the face's own front line, never into a row or a landmark;
  * `buildings`, the named buildings these faces held in 1871 that the stops look at
    (the St. James Hotel, the long marble block facing the Court House
    square on Clark Street), each on the rows that stand
    where the sources put it and built to its picture.

Every number here is a reconstruction bounded by those views (docs/LIBERTIES.md
L-1871-street-walls); the named buildings' identities and places are attested or inferred
as each one says. renderers/web/js/city-context.js reads the file at load and
renderers/web/js/city-fronts.js builds the fronts.
"""
from __future__ import annotations

import argparse
import glob
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTEXT = ROOT / "data" / "context" / "1871.json"
DIRECTORY = ROOT / "data" / "context" / "1871" / "directory_fronts.json"
TRACINGS = ROOT / "data" / "traces" / "sanborn_1868_9" / "tracings.json"


def sheet_read():
    """T-4183: the traced 1868-9 Sanborn outlines whose storeys and construction are legible; a
    building drawn to one (`sanborn`) is drawn at the sheet's form (generators/city_1871_emit.py)."""
    return {t["id"] for t in json.load(open(TRACINGS))["buildings"] if t["storeys"] is not None and t["construction"] is not None}
OUT = ROOT / "data" / "context" / "1871" / "street_walls.json"
SIDECARS = ROOT / "data" / "sidecars" / "1871"
SOURCES = ROOT / "data" / "sources"
LIBERTY = "L-1871-street-walls"

# Kit eave heights per storey count (data/context/1871/kit.json commercial_N).
KIT = {3: ("commercial_3", 11.5), 4: ("commercial_4", 15.2), 5: ("commercial_5", 18.5), 6: ("commercial_6", 22.0)}

# T-4159: added fronts a picture shows lower than the face's profile would build them. Andreas's
# engraving of Booksellers' Row (vol. 2, p. 484) draws the building south of the row, between it
# and Madison Street, at about two storeys, under the Western News Company's name painted on the
# row's bare south wall; the profile's four and five storeys stood in front of that name. They
# are built at the kit's lowest, three storeys (11.5 m), which leaves the painted name clear.
PICTURED_STOREYS = {
    "street_wall_1871_madison_n_wabash_state_107": 3,
    "street_wall_1871_madison_n_wabash_state_117": 3,
}

# ---------------------------------------------------------------------------
# PROFILES. Weights are shares of a face's fronts; every one is a reconstruction
# bounded by the views named (forms read from the pictures; no pixel is sampled).
PROFILES = {
    "lake": {
        "label": "Lake Street, the old wholesale row",
        "sources": ["nypl_carbutt_lake_street_east_from_clark_stereo"],
        "note": "Carbutt's 'Lake street, East from Clark': attached four- and five-storey fronts party wall to party wall, segmental and round-headed windows in hooded surrounds, bracketed cornices, lettered friezes, cast-iron shop fronts under awnings. The late-1860s Lake Street stereoview in the owner's references (rights not yet traced, so read only) shows the same row with cream stone fronts, a mansard or two, round-arched iron arcades and an iron balcony.",
        "storeys": {4: .45, 5: .55}, "facade": {"stone": .5, "brick": .25, "painted": .25},
        "heads": {"segmental": .45, "round": .4, "hood": .15}, "ground": {"piers": .55, "arcade": .45},
        "cornice": {"bracketed": .7, "heavy": .3}, "mansard": .18, "balcony": .14, "top": .2,
    },
    "clark_square": {
        "label": "Clark Street facing the Court House square",
        "sources": ["nypl_carbutt_clark_street_north_from_washington_stereo"],
        "note": "Carbutt's 'Clark street, North from Washington': on the east side, facing the square, one long pale stone front of five storeys, its windows round-headed in even rows, an iron balcony along the first upper storey, a lettered frieze under the cornice and an arched ground floor under awnings.",
        "storeys": {5: 1.0}, "facade": {"stone": 1.0}, "heads": {"round": 1.0}, "ground": {"arcade": 1.0},
        "cornice": {"heavy": 1.0}, "mansard": 0, "balcony": 1.0, "top": 0, "tone": 0,
    },
    "clark": {
        "label": "Clark Street",
        "sources": ["nypl_carbutt_clark_street_north_from_washington_stereo", "nypl_carbutt_lake_street_east_from_clark_stereo"],
        "note": "Carbutt's Clark Street view: pale stone and brick fronts of four and five storeys, round and segmental heads, awnings.",
        "storeys": {4: .45, 5: .55}, "facade": {"stone": .45, "brick": .35, "painted": .2},
        "heads": {"round": .45, "segmental": .4, "hood": .15}, "ground": {"piers": .6, "arcade": .4},
        "cornice": {"bracketed": .75, "heavy": .25}, "mansard": .12, "balcony": .1, "top": .2,
    },
    "state": {
        "label": "State Street",
        "sources": ["nypl_carbutt_booksellers_row_state_street_stereo"],
        "note": "Carbutt's 'Book Seller's Row, State Street': a five-storey pale stone ('Athens marble') front of identical units, round-arched windows in even rows, a heavy bracketed cornice, iron and glass shop fronts under awnings.",
        "storeys": {4: .35, 5: .65}, "facade": {"stone": .6, "brick": .25, "painted": .15},
        "heads": {"round": .55, "segmental": .3, "hood": .15}, "ground": {"piers": .6, "arcade": .4},
        "cornice": {"heavy": .55, "bracketed": .45}, "mansard": .15, "balcony": .1, "top": .1,
    },
    "lasalle": {
        "label": "LaSalle Street",
        "sources": ["nypl_carbutt_140_chamber_of_commerce"],
        "note": "Carbutt's Chamber of Commerce card shows across LaSalle a brick block of five storeys under a tall mansard; Kurz's 1865 'La Salle Street from Court House Square' in the owner's references (rights not yet traced, so read only) shows the street as attached stone fronts of four and five storeys with arched windows, several under mansards.",
        "storeys": {4: .45, 5: .55}, "facade": {"stone": .5, "brick": .35, "painted": .15},
        "heads": {"round": .5, "segmental": .35, "hood": .15}, "ground": {"piers": .65, "arcade": .35},
        "cornice": {"bracketed": .6, "heavy": .4}, "mansard": .3, "balcony": .1, "top": .15,
    },
    "south_water": {
        "label": "South Water Street, the commission row",
        "sources": ["nypl_carbutt_lake_street_east_from_clark_stereo", "loc_3c13719_south_water_east_from_market_1893"],
        "note": "No pre-fire view of South Water Street's fronts was found in the sources read. Its blocks are built as the wholesale row Carbutt photographed on Lake Street one block south (attached brick and stone fronts of four and five storeys, a tall iron-and-glass ground storey under awnings, hooded windows, bracketed cornices), with the commission house's own ground storey and hoist: S. L. Stein's 1893 'South Water Street, East from Market', the street as rebuilt after the fire in the same trade, shows wide doors at the walk between iron columns, goods and wagons at the kerb, loft doors and hoists above. That picture is twenty-two years late and is read only for the trade's form, not for any building.",
        "storeys": {4: .55, 5: .3, 3: .15}, "facade": {"brick": .6, "stone": .25, "painted": .15},
        "heads": {"segmental": .6, "round": .25, "hood": .15}, "ground": {"commission": .75, "piers": .25},
        "cornice": {"bracketed": .8, "heavy": .2}, "mansard": .05, "balcony": 0, "top": .15,
    },
    "cross": {
        "label": "Randolph, Washington, Madison and Dearborn",
        "sources": ["nypl_carbutt_lake_street_east_from_clark_stereo", "loc_stereo_1s47902_crosbys_opera_house"],
        "note": "The business streets between: Carbutt's Lake Street and Crosby's Opera House cards show four- and five-storey brick and stone fronts, segmental heads on the brick, round on the stone, bracketed cornices.",
        "storeys": {4: .5, 5: .4, 3: .1}, "facade": {"brick": .45, "stone": .35, "painted": .2},
        "heads": {"segmental": .5, "round": .35, "hood": .15}, "ground": {"piers": .7, "arcade": .3},
        "cornice": {"bracketed": .75, "heavy": .25}, "mansard": .1, "balcony": .08, "top": .2,
    },
}
FACE_PROFILE = {"lake": "lake", "clark": "clark", "state": "state", "lasalle": "lasalle", "south": "south_water"}

# T-3947-fronts: South Water Street's south side, the commission row (the owner, 2026-12-01: "south
# water was such a big deal in its day"; a five-storey block showed the street its back wall,
# windows to the ground and a strip of grass before the walk). The generated rows on these blocks
# front the alleys behind (Haddock, Couch and Benton places), so the street saw their backs; these
# faces close the street's own front line with commission-house fronts set on the walk, each as
# deep as the ground between the walk and the row behind allows (min_depth_m), the two reading
# as one building through the block. The directory's faces do not reach this street (its numbers
# are not modelled), so the faces are the street's own segments between its cross streets.
# `band_m`: how far behind the front line a standing row still counts as the face's front.
EXTRA_FACES = [
    {"id": f"south_water_s_{k}", "street": "South Water Street", "side": "s", "half_m": 12.2,
     "cross_half_m": ch, "a": a, "b": b, "band_m": 4.5, "min_depth_m": 4.0}
    for k, (a, b, ch) in {
        "fifth_lasalle": ([330.0, -3.0], [452.0, -2.5], [10.0, 10.0]),
        "lasalle_clark": ([452.0, -2.5], [577.0, -2.5], [10.0, 12.2]),
        "clark_dearborn": ([577.0, -2.5], [699.0, -2.5], [12.2, 10.0]),
        "dearborn_state": ([699.0, -2.5], [827.0, 3.4], [10.0, 12.2]),
        "state_wabash": ([827.0, 3.4], [962.9, 4.4], [12.2, 12.2]),
        "wabash_michigan": ([962.9, 4.4], [1113.0, 1.6], [12.2, 12.2]),
    }.items()
]
# The four faces bounding the Court House square have no fronts: its fence and lawn.
SQUARE_FACES = {"clark_w_randolph_washington", "lasalle_e_randolph_washington",
                "randolph_s_clark_lasalle", "washington_n_clark_lasalle"}

# ---------------------------------------------------------------------------
# NAMED BUILDINGS. `rows` are generated rows restyled into the building; `wing` is a new
# front added where the generated city leaves a gap the building filled.
BUILDINGS = [
    {
        "id": "st_james_hotel_1871", "name": "St. James Hotel",
        "rows": ["context1871_core_0193_037_s_r00", "context1871_core_0193_037_s_r01", "context1871_core_0193_037_s_r02"],
        "wing": {"face": "washington_n_state_dearborn", "from_e": 791.05, "to_e": 810.62, "depth_m": 24.0},
        "storeys": 5, "facade": "brick", "tone": 4,
        "style": {"heads": "round", "pair": True, "attic": True, "ground": "piers", "cornice": "parapet", "awning": True},
        "lettering": "ST. JAMES HOTEL",
        "grade": "inferred",
        "sources": ["edwards_chicago_directory_1871", "andreas_1885_v2", "loc_stereo_1s47902_crosbys_opera_house"],
        "identity": "Edwards' 1871 directory: 'St. James Hotel, Washington Libbey propr. State, nw. cor. Washington'. Andreas (vol. 2, p. 508): the Stewart House at the corner of State and Washington, 'including Nos. 92, 94, 96 and 98' State, reopened as the Merchants' Hotel, burnt, 're-built on a larger scale' and opened in January 1868 as the St. James, kept by Libby & Harlow until the fire.",
        "place": "The State Street front from the Washington corner north over the three generated rows there (about 41 m, the corner and Nos. 92-98 at the directory's spacing), and its Washington Street front from the corner west to Crosby's.",
        "form": "Carbutt's card of Crosby's Opera House shows the corner building beside it before 1868: five storeys of brick, paired round-arched windows in hooded surrounds on three upper storeys, an arcaded attic of small arched windows under a bracketed cornice with blocks along its parapet, a shop storey under awnings. The St. James that replaced it in 1867-68 is not pictured; it is built in the same form at the same height, which is reconstructed.",
    },
    {
        "id": "clark_street_marble_block_1871", "name": "Marble front facing the Court House square",
        "rows": [],  # the whole face takes profile clark_square
        "face": "clark_e_randolph_washington",
        "grade": "reconstructed",
        "sources": ["nypl_carbutt_clark_street_north_from_washington_stereo"],
        "identity": "Unnamed: the long pale stone front Carbutt photographed on the east side of Clark Street from Washington north. The directory places the firms in it by number; the building itself is not named in the sources read.",
        "place": "Clark Street's east side between Washington and Randolph, opposite the Court House square.",
        "form": "Five storeys of pale stone under one heavy cornice, round-headed windows in even rows, an iron balcony along the first upper storey, an arched ground floor under awnings.",
    },
]

# ---------------------------------------------------------------------------
def fnv(s: str) -> int:
    h = 2166136261
    for ch in s:
        h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
    return h


def pick(weights: dict, key: str):
    """A deterministic weighted choice."""
    u = (fnv(key) % 10007) / 10007
    acc = 0.0
    items = list(weights.items())
    for k, w in items:
        acc += w
        if u < acc:
            return k
    return items[-1][0]


def chance(p: float, key: str) -> bool:
    return (fnv(key) % 10007) / 10007 < p


def landmark_polys():
    out = []
    for f in sorted(glob.glob(str(SIDECARS / "*.json"))):
        try:
            d = json.load(open(f))
        except Exception:
            continue
        if not isinstance(d, dict) or not d.get("footprint") or "placement" not in d:
            continue
        p = d["placement"]
        if p.get("vertical_anchor") == "water":
            continue
        th = math.radians(p.get("rotation_deg", 0))
        c, s = math.cos(th), math.sin(th)
        fp = d["footprint"]
        polys = fp.get("polygons") or [fp.get("polygon")]
        for poly in polys:
            if poly:
                out.append((d.get("id", Path(f).stem),
                            [(p["local_e"] + u * c + v * s, p["local_n"] - u * s + v * c) for u, v in poly]))
    return out


def inside(x, y, P):
    r = False
    j = len(P) - 1
    for i in range(len(P)):
        a, b = P[i], P[j]
        if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]:
            r = not r
        j = i
    return r


def corners(b):
    w, d = b["width_m"], b["depth_m"]
    r = -b["bearing_deg"] * math.pi / 180
    c, s = math.cos(r), math.sin(r)
    return [(b["e"] + c * x + s * z, b["n"] + s * x - c * z) for x, z in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2))]


REACH_M = 0.5        # city-context.js REACH_M
CORNER_M = 10.0      # a landmark this near its face's corner owns the corner


def dropped(b, lms, named=False):
    """city-context.js droppedByStructure: the centre inside a landmark, or a landmark corner inside the row."""
    w, d = b["width_m"], b["depth_m"]
    r = -b["bearing_deg"] * math.pi / 180
    c, s = math.cos(r), math.sin(r)
    for _, P in lms:
        if inside(b["e"], b["n"], P):
            return True
        for e, n in P:
            dx, dz = e - b["e"], -(n - b["n"])
            x, z = c * dx - s * dz, s * dx + c * dz
            if abs(x) < w / 2 + .25 and abs(z) < d / 2 + .25:
                return True
        # ...or a row's corner, REACH_M in from its own walls, inside the landmark (2026-12-04:
        # a row whose middle fell just outside the Chamber of Commerce stood 0.8 m inside it).
        for x, z in (() if named else ((-1, -1), (1, -1), (1, 1), (-1, 1))):
            x, z = x * max(w / 2 - REACH_M, 0), z * max(d / 2 - REACH_M, 0)
            if inside(b["e"] + c * x + s * z, b["n"] + s * x - c * z, P):
                return True
    return False


def overlaps(b, c, reach=REACH_M):
    """Does row b stand more than `reach` inside row c (or c inside b)? Points over each box,
    taken `reach` in from its walls, tested against the other box: two rectangles crossing in a
    plus have no corner in each other, and the corner test let two such fronts stand (2026-12-04)."""
    def grid(x):
        w, d = x["width_m"] / 2 - reach, x["depth_m"] / 2 - reach
        if w <= 0 or d <= 0:
            return [(x["e"], x["n"])]
        r = -x["bearing_deg"] * math.pi / 180
        cs, sn = math.cos(r), math.sin(r)
        nx, nz = max(2, int(w * 2) + 1), max(2, int(d * 2) + 1)
        return [(x["e"] + cs * u + sn * v, x["n"] + sn * u - cs * v)
                for u in (-w + 2 * w * i / (nx - 1) for i in range(nx))
                for v in (-d + 2 * d * j / (nz - 1) for j in range(nz))]

    def inbox(x, e, n):
        r = -x["bearing_deg"] * math.pi / 180
        cs, sn = math.cos(r), math.sin(r)
        dx, dz = e - x["e"], -(n - x["n"])
        return abs(cs * dx - sn * dz) < x["width_m"] / 2 and abs(sn * dx + cs * dz) < x["depth_m"] / 2

    if math.dist((b["e"], b["n"]), (c["e"], c["n"])) > (math.hypot(b["width_m"], b["depth_m"]) + math.hypot(c["width_m"], c["depth_m"])) / 2:
        return False
    return any(inbox(c, e, n) for e, n in grid(b)) or any(inbox(b, e, n) for e, n in grid(c))


def clip_band(poly, o0, o1):
    """Sutherland-Hodgman clip of a (t, o) polygon to o0 <= o <= o1; returns t-range or None."""
    def clip(pts, keep, inter):
        out = []
        for i in range(len(pts)):
            a, b = pts[i - 1], pts[i]
            ka, kb = keep(a), keep(b)
            if kb:
                if not ka:
                    out.append(inter(a, b))
                out.append(b)
            elif ka:
                out.append(inter(a, b))
        return out

    def at(o):
        return lambda a, b: (a[0] + (b[0] - a[0]) * (o - a[1]) / (b[1] - a[1]), o)
    pts = clip(poly, lambda p: p[1] >= o0, at(o0))
    if pts:
        pts = clip(pts, lambda p: p[1] <= o1, at(o1))
    if len(pts) < 2:
        return None
    return min(p[0] for p in pts), max(p[0] for p in pts)


def face_frame(f):
    a, b = f["a"], f["b"]
    L = math.dist(a, b)
    u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
    # The side's inward direction (away from the street's centre line).
    nrm = (-u[1], u[0])
    want = {"n": (0, 1), "s": (0, -1), "e": (1, 0), "w": (-1, 0)}[f["side"]]
    if nrm[0] * want[0] + nrm[1] * want[1] < 0:
        nrm = (-nrm[0], -nrm[1])
    return a, u, nrm, L


def to_to(a, u, nrm, e, n):
    return (e - a[0]) * u[0] + (n - a[1]) * u[1], (e - a[0]) * nrm[0] + (n - a[1]) * nrm[1]


def walk_rects(ctx):
    """T-3870: every walk surface as its rectangle [(e, n) x 4], with its unit run and half width."""
    out = []
    for ws in ctx["walk_surfaces"]:
        if ws["kind"] != "walk":
            continue
        a, b = ws["a"], ws["b"]
        L = math.dist(a, b)
        if L < .5:
            continue
        u = ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        hw = ws["width_m"] / 2
        q = (-u[1] * hw, u[0] * hw)
        out.append({"id": ws["id"], "a": a, "b": b, "u": u, "L": L, "hw": hw,
                    "poly": [(a[0] + q[0], a[1] + q[1]), (b[0] + q[0], b[1] + q[1]), (b[0] - q[0], b[1] - q[1]), (a[0] - q[0], a[1] - q[1])]})
    return out


def on_walk(e, n, walks, margin=.02):
    """The walk a point stands on (more than `margin` inside its rectangle), or None."""
    for w in walks:
        if abs(e - w["a"][0]) > w["L"] + 8 or abs(n - w["a"][1]) > w["L"] + 8:
            continue
        t = (e - w["a"][0]) * w["u"][0] + (n - w["a"][1]) * w["u"][1]
        o = -(e - w["a"][0]) * w["u"][1] + (n - w["a"][1]) * w["u"][0]
        if margin < t < w["L"] - margin and abs(o) < w["hw"] - margin:
            return w["id"]
    return None


def style_of(prof, key):
    st = {
        "heads": pick(prof["heads"], key + ":heads"),
        "ground": pick(prof["ground"], key + ":ground"),
        "cornice": pick(prof["cornice"], key + ":cornice"),
    }
    if chance(prof["mansard"], key + ":mansard"):
        st["mansard"] = True
    if chance(prof["balcony"], key + ":balcony"):
        st["balcony"] = True
    if chance(prof["top"], key + ":top"):
        st["top"] = True
    return st


def build():
    ctx = json.load(open(CONTEXT))
    dfr = json.load(open(DIRECTORY))
    lms = landmark_polys()
    named_ids = {rid for bd in BUILDINGS for rid in bd["rows"]}
    rows = [b for b in ctx["buildings"] if not dropped(b, lms, b["id"] in named_ids)]
    read = sheet_read()
    near = [b for b in rows if 250 < b["e"] < 1150 and -800 < b["n"] < 100]
    walks = [w for w in walk_rects(ctx) if 200 < w["a"][0] < 1150 and -850 < w["a"][1] < 150]
    byid = {b["id"]: b for b in near}
    named_rows = {rid: bd for bd in BUILDINGS for rid in bd["rows"]}
    face_override = {bd["face"]: bd for bd in BUILDINGS if bd.get("face")}

    out_rows, fill, report = {}, [], []
    # Each street's front line: the median offset of the shop fronts standing on it.
    street_offs = {}
    for f in dfr["faces"]:
        a, u, nrm, L = face_frame(f)
        for b in near:
            P = corners(b)
            r = -b["bearing_deg"] * math.pi / 180
            out = (-math.sin(r), math.cos(r))
            t, o = to_to(a, u, nrm, (P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2)
            if -(out[0] * nrm[0] + out[1] * nrm[1]) > .7 and f["half_m"] - 4 < o < f["half_m"] + 6 and -1 < t < L + 1:
                street_offs.setdefault(f["street"], []).append(o)
    street_front = {k: sorted(v)[len(v) // 2] for k, v in street_offs.items()}
    for f in dfr["faces"] + EXTRA_FACES:
        a, u, nrm, L = face_frame(f)
        band_m = f.get("band_m", 10.5)
        street = f["street"].split()[0].lower()
        pid = FACE_PROFILE.get(street, "cross")
        if f["id"] in face_override:
            pid = "clark_square"
        prof = PROFILES[pid]
        # The rows standing on this face: front facing the street, its front centre on the face's band.
        on, occ, offs = [], [], []
        band0 = street_front.get(f["street"], f["half_m"]) - .5
        for b in near:
            P = corners(b)
            tp = [to_to(a, u, nrm, e, n) for e, n in P]
            r = -b["bearing_deg"] * math.pi / 180
            out = (-math.sin(r), math.cos(r))
            fe, fn = (P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2
            t, o = to_to(a, u, nrm, fe, fn)
            facing = -(out[0] * nrm[0] + out[1] * nrm[1])
            if facing > .7 and f["half_m"] - 4 < o < f["half_m"] + 6 and -1 < t < L + 1 and b["kit"].startswith("commercial"):
                on.append((t, b))
                offs.append(o)
            span = clip_band(tp, band0, band0 + band_m)
            if span:
                occ.append(span)
        # T-3843: a street or alley that runs into the face (Couch, Benton and Calhoun places
        # among them) keeps its mouth open: its roadway is no gap to close.
        for sc in ctx["streets"]:
            sa, sb = sc["a"], sc["b"]
            sl = math.dist(sa, sb)
            if sl < 1 or abs((sb[0] - sa[0]) * u[0] + (sb[1] - sa[1]) * u[1]) / sl > .5:
                continue
            hw = sc["width_m"] / 2 + .3
            q = ((sa[1] - sb[1]) / sl * hw, (sb[0] - sa[0]) / sl * hw)
            poly = [(sa[0] + q[0], sa[1] + q[1]), (sb[0] + q[0], sb[1] + q[1]), (sb[0] - q[0], sb[1] - q[1]), (sa[0] - q[0], sa[1] - q[1])]
            span = clip_band([to_to(a, u, nrm, e, n) for e, n in poly], band0, band0 + max(band_m, 10.5))
            if span:
                occ.append(span)
        # T-3870: and its walks with it. A cross street's roadway is its width; the plank walks
        # either side lie outside that, so a corner lot cut at the roadway stood on them.
        for w in walks:
            if abs(w["u"][0] * u[0] + w["u"][1] * u[1]) > .5:
                continue
            span = clip_band([to_to(a, u, nrm, e, n) for e, n in w["poly"]], band0, band0 + max(band_m, 10.5))
            if span:
                occ.append((span[0] - .05, span[1] + .05))
        lo_t, hi_t = f["cross_half_m"][0] + .3, L - f["cross_half_m"][1] - .3
        for _, P in lms:
            span = clip_band([to_to(a, u, nrm, e, n) for e, n in P], band0, band0 + max(band_m, 10.5))
            if span:
                # city-context.js drops a row a landmark's corner comes within 0.25 m of.
                t0, t1 = span[0] - .4, span[1] + .4
                # A landmark standing within CORNER_M of the face's corner is the corner building:
                # no added front squeezes between it and the cross street (the Chamber of Commerce's
                # corner of Washington and LaSalle had one, 2026-12-04).
                if 0 < t0 - lo_t < CORNER_M:
                    t0 = lo_t - 1
                if 0 < hi_t - t1 < CORNER_M:
                    t1 = hi_t + 1
                occ.append((t0, t1))
        if f["id"] in SQUARE_FACES:
            continue
        # Restyle the rows on the face.
        for t, b in on:
            if b["id"] in named_rows:
                continue
            key = b["id"]
            storeys = pick(prof["storeys"], key + ":storeys") if b["kit"] != "commercial_6" or 6 not in prof["storeys"] else 6
            kit, eave = KIT[storeys]
            sheet = b.get("sanborn") in read
            if sheet:
                # T-4113: a building the 1868-9 Sanborn sheet reads keeps the sheet's storeys and
                # its form (generators/city_1871_emit.py lay_sanborn); a half storey's gable is
                # left as the kit draws it, under no restyled front.
                if b.get("sheet_storeys", 0) != int(b.get("sheet_storeys", 0)):
                    continue
                kit, eave = b["kit"], b["eave_m"]
            facade = pick(prof["facade"], key + ":facade")
            tone = prof.get("tone", b.get("tone", 0))
            if "tone" in prof or sheet:  # one front, one height and one stone (the marble block); or the sheet's height
                out_rows[key] = [kit, eave, facade, tone, style_of(prof, key), pid]
                continue
            out_rows[key] = [kit, round(eave * (0.97 + 0.06 * ((fnv(key + ':h') % 100) / 100)), 2), facade, tone, style_of(prof, key), pid]
        # Fill the gaps.
        front_o = sorted(offs)[len(offs) // 2] if offs else street_front.get(f["street"], f["half_m"])
        # T-3843: never in front of the walk's building edge (the walks' own surfaces along the
        # face): a face with no front of its own took its street's median, which put a few on it.
        walk_edge = []
        for ws in ctx["walk_surfaces"]:
            if ws["kind"] != "walk":
                continue
            wl = math.dist(ws["a"], ws["b"])
            if wl < 2 or abs((ws["b"][0] - ws["a"][0]) * u[0] + (ws["b"][1] - ws["a"][1]) * u[1]) / wl < .9:
                continue
            wt, wo = to_to(a, u, nrm, (ws["a"][0] + ws["b"][0]) / 2, (ws["a"][1] + ws["b"][1]) / 2)
            if 0 < wo < f["half_m"] + 3 and -wl / 2 < wt < L + wl / 2:
                walk_edge.append(wo + ws["width_m"] / 2)
        edge = sorted(walk_edge)[len(walk_edge) // 2] if walk_edge else f["half_m"]
        front_o = max(front_o, edge + .06)
        lo, hi = f["cross_half_m"][0] + .3, L - f["cross_half_m"][1] - .3
        occ.sort()
        free, cur = [], lo
        for t0, t1 in occ:
            if t1 <= cur:
                continue
            if t0 > cur:
                free.append((cur, min(t0, hi)))
            cur = max(cur, t1)
        if cur < hi:
            free.append((cur, hi))
        base = next((b.get("base_m", 3.2) for _, b in on), 3.2)
        for g0, g1 in free:
            g0, g1 = g0 + .02, g1 - .02
            span = g1 - g0
            if span < 4.5:
                continue
            n_lots = max(1, round(span / 10.5))
            widths = [8.5 + 4 * ((fnv(f"{f['id']}:{g0:.1f}:{k}") % 100) / 100) for k in range(n_lots)]
            sc = span / sum(widths)
            t = g0
            for k, w0 in enumerate(widths):
                w = w0 * sc
                tc = t + w / 2
                t += w
                fid = f"street_wall_1871_{f['id']}_{int(round(tc))}"
                # T-3870: the front behind the walk's building edge where this lot stands. The
                # face's median edge is not enough where the walk's segments are skewed: on
                # Clark Street south of Washington one end of a segment stands 1.4 m further
                # out than the other, and a front set on the median stood 0.38 m on the walk.
                lot_o = front_o
                for wk in walks:
                    if abs(wk["u"][0] * u[0] + wk["u"][1] * u[1]) < .9:
                        continue
                    ta, oa = to_to(a, u, nrm, *wk["a"])
                    tb, ob = to_to(a, u, nrm, *wk["b"])
                    if ta > tb:
                        ta, oa, tb, ob = tb, ob, ta, oa
                    if tb < tc - w / 2 or ta > tc + w / 2 or not (0 < (oa + ob) / 2 < f["half_m"] + 3):
                        continue
                    for tt in (max(ta, tc - w / 2), min(tb, tc + w / 2)):
                        oo = oa + (ob - oa) * (tt - ta) / max(tb - ta, 1e-6)
                        lot_o = max(lot_o, oo + wk["hw"] + .06)
                # Depth: as far back as the block allows, 8 to 22 m, and never onto a walk
                # behind (T-3870).
                depth = 22.0
                for step in range(1, 45):
                    d = step * .5
                    hit = False
                    for dt in (-w / 2 + .3, 0, w / 2 - .3):
                        pe = a[0] + u[0] * (tc + dt) + nrm[0] * (lot_o + d)
                        pn = a[1] + u[1] * (tc + dt) + nrm[1] * (lot_o + d)
                        if any(inside(pe, pn, corners(b)) for b in near if abs(b["e"] - pe) < 40 and abs(b["n"] - pn) < 40) \
                                or any(inside(pe, pn, P) for _, P in lms) or on_walk(pe, pn, walks, -.3):
                            hit = True
                            break
                    if hit:
                        depth = max(f.get("min_depth_m", 8.0), d - .3)
                        break
                ce = a[0] + u[0] * tc + nrm[0] * (lot_o + depth / 2)
                cn = a[1] + u[1] * tc + nrm[1] * (lot_o + depth / 2)
                bearing = math.degrees(math.atan2(-nrm[0], -nrm[1]))
                storeys = PICTURED_STOREYS.get(fid, pick(prof["storeys"], fid + ":storeys"))
                kit, eave = KIT[storeys]
                facade = pick(prof["facade"], fid + ":facade")
                tone = prof.get("tone", fnv(fid) % 12)
                if dropped({"e": ce, "n": cn, "width_m": w - .04, "depth_m": depth, "bearing_deg": bearing}, lms):
                    continue
                fill.append([fid, round(ce, 2), round(cn, 2), round(w - .04, 2), round(depth, 2),
                             round(eave * (0.97 + 0.06 * ((fnv(fid + ':h') % 100) / 100)), 2), round(bearing, 2),
                             kit, tone, facade, style_of(prof, fid), pid, base])
        report.append((f["id"], pid, len(on), sum(1 for x in fill if x[0].startswith(f"street_wall_1871_{f['id']}_"))))

    # Named buildings.
    named = []
    for bd in BUILDINGS:
        rec = {k: bd[k] for k in ("id", "name", "grade", "sources", "identity", "place", "form")}
        rec["rows"] = list(bd["rows"])
        if bd.get("face"):
            rec["face"] = bd["face"]
            rec["rows"] = sorted(k for k, v in out_rows.items() if v[5] == "clark_square")
            for k in rec["rows"]:
                out_rows[k][3] = 0
        else:
            st = dict(bd["style"])
            storeys = bd["storeys"]
            kit, eave = KIT[min(6, max(3, storeys))]
            eave = bd.get("eave_m", eave)
            for rid in bd["rows"]:
                if rid not in byid:
                    raise SystemExit(f"{bd['id']}: row {rid} is not a standing generated row")
                b0 = byid[rid]
                if dropped(b0, lms):
                    # The generated row reaches into a landmark behind it (the St. James's back
                    # into Crosby's, 2026-12-04): the building takes the same front, cut back to
                    # clear it, as a row of its own; the generated row is left to be dropped.
                    rb = math.radians(b0["bearing_deg"])
                    out = (math.sin(rb), math.cos(rb))
                    front = (b0["e"] + out[0] * b0["depth_m"] / 2, b0["n"] + out[1] * b0["depth_m"] / 2)
                    d = b0["depth_m"]
                    while d > 4 and dropped({**b0, "depth_m": d, "e": front[0] - out[0] * d / 2, "n": front[1] - out[1] * d / 2}, lms):
                        d -= .25
                    cid = f"{bd['id']}_{rid.rsplit('_', 1)[-1]}"
                    fill.append([cid, round(front[0] - out[0] * d / 2, 2), round(front[1] - out[1] * d / 2, 2), b0["width_m"], d, eave,
                                 b0["bearing_deg"], kit, bd["tone"], bd["facade"], {k: v for k, v in st.items() if k != "tower"}, bd["id"], b0.get("base_m", 3.2)])
                    rec["rows"] = [cid if x == rid else x for x in rec["rows"]]
                    continue
                out_rows[rid] = [kit, eave, bd["facade"], bd["tone"], {k: v for k, v in st.items() if k != "tower"}, bd["id"]]
            if st.get("tower"):
                # One belvedere over the middle of the whole front, on the row that holds it:
                # [e, n] of the front's middle and the belvedere's width.
                ends = [c for rid in bd["rows"] for c in corners(byid[rid])[:2]]
                ax = (ends[1][0] - ends[0][0], ends[1][1] - ends[0][1])
                L0 = math.hypot(*ax)
                ax = (ax[0] / L0, ax[1] / L0)
                ts = [(c[0] - ends[0][0]) * ax[0] + (c[1] - ends[0][1]) * ax[1] for c in ends]
                tm = (min(ts) + max(ts)) / 2
                me, mn = ends[0][0] + ax[0] * tm, ends[0][1] + ax[1] * tm
                width = min(8.0, (max(ts) - min(ts)) * .38)
                host = min(bd["rows"], key=lambda rid: math.dist((byid[rid]["e"], byid[rid]["n"]), (me, mn)))
                for rid in bd["rows"]:
                    P = corners(byid[rid])
                    q = [(c[0] - ends[0][0]) * ax[0] + (c[1] - ends[0][1]) * ax[1] for c in P[:2]]
                    if min(q) - .01 <= tm <= max(q) + .01:
                        host = rid
                out_rows[host][4] = {**out_rows[host][4], "tower": [round(me, 2), round(mn, 2), round(width, 2)]}
            if bd.get("wing"):
                wg = bd["wing"]
                face = next(f for f in dfr["faces"] if f["id"] == wg["face"])
                a, u, nrm, L = face_frame(face)
                e0, e1 = wg["from_e"], wg["to_e"]
                # The wing's front on the face's line, its own rows' offset.
                n_front = a[1] + nrm[1] * (wg.get("front_o", face["half_m"]) + .36)
                # T-4167: the wing stops at the back of the building's own rows on the other
                # street: laid at its full depth over them, its roof lay in theirs at the same
                # eave and the two flickered (the St. James's, over its State Street row).
                own = [byid[r] for r in bd["rows"] if r in byid] + [
                    {"e": x[1], "n": x[2], "width_m": x[3], "depth_m": x[4], "bearing_deg": x[6]} for x in fill if x[11] == bd["id"]]
                depth = wg["depth_m"]
                wing_bearing = round(math.degrees(math.atan2(-nrm[0], -nrm[1])), 2)
                def wing_box(d):
                    return {"e": (e0 + e1) / 2, "n": n_front + nrm[1] * d / 2, "width_m": e1 - e0, "depth_m": d, "bearing_deg": wing_bearing}
                while depth > 6 and any(overlaps(wing_box(depth), o, reach=0.05) for o in own):
                    depth -= .25
                ce, cn = (e0 + e1) / 2, n_front + nrm[1] * depth / 2
                wid = f"{bd['id']}_wing"
                fill.append([wid, round(ce, 2), round(cn, 2), round(e1 - e0, 2), depth, eave,
                             round(math.degrees(math.atan2(-nrm[0], -nrm[1])), 2), kit, bd["tone"], bd["facade"], st, bd["id"], 3.2])
                rec["rows"].append(wid)
            if bd.get("lettering"):
                rec["lettering"] = bd["lettering"]
        named.append(rec)

    # Fill rows must not stand in each other: drop any whose footprint overlaps an earlier one.
    kept = []
    named_ids = {bd["id"] for bd in BUILDINGS}
    # ...nor in a standing generated row (2026-12-04: a corner lot on South Water Street did).
    for x in sorted(fill, key=lambda x: 0 if x[11] in named_ids else 1):
        b = {"e": x[1], "n": x[2], "width_m": x[3], "depth_m": x[4], "bearing_deg": x[6]}
        P = corners(b)
        clash = False
        for y in kept:
            if x[11] in named_ids and y[11] == x[11]:
                continue    # one named building's own parts
            Q = corners({"e": y[1], "n": y[2], "width_m": y[3] - .2, "depth_m": y[4] - .2, "bearing_deg": y[6]})
            if any(inside(e, n, Q) for e, n in P) or any(inside(e, n, P) for e, n in Q) \
                    or overlaps(b, {"e": y[1], "n": y[2], "width_m": y[3], "depth_m": y[4], "bearing_deg": y[6]}):
                clash = True
                break
        if not clash and x[11] not in named_ids:
            clash = any(overlaps(b, r) for r in near)
        if not clash:
            kept.append(x)
    fill = kept

    doc = {
        "_doc": "T-3804. The 1871 street walls round the jaunt stops: per-street profiles read from the period street views, a restyle of each generated shop front on the stops' block faces, new attached fronts where a face had only side walls and gaps, and the named buildings the stops look at. Written by tools/build_1871_street_walls.py; read by renderers/web/js/city-context.js, built by renderers/web/js/city-fronts.js. Every form is reconstructed (L-1871-street-walls) unless a building says otherwise.",
        "schema": "chicago-1871-street-walls-v1",
        "ticket": "T-3804",
        "scene": "1871",
        "liberty": LIBERTY,
        "fields": {"rows": ["kit", "eave_m", "facade", "tone", "style", "profile_or_building"],
                   "fill": ["id", "e", "n", "width_m", "depth_m", "eave_m", "bearing_deg", "kit", "tone", "facade", "style", "profile_or_building", "base_m"]},
        "profiles": {k: {kk: vv for kk, vv in v.items()} for k, v in PROFILES.items()},
        "buildings": named,
        "rows": dict(sorted(out_rows.items())),
        "fill": fill,
    }
    for p in doc["profiles"].values():
        p["storeys"] = {str(k): v for k, v in p["storeys"].items()}
    return doc, report


def check(doc):
    problems = []
    ctx = json.load(open(CONTEXT))
    ids = {b["id"] for b in ctx["buildings"]}
    for rid in doc["rows"]:
        if rid not in ids:
            problems.append(f"row {rid} is not in data/context/1871.json")
    # T-4113: a restyled row the 1868-9 Sanborn sheet reads keeps the sheet's form and height
    read = sheet_read()
    sheet = {b["id"]: b for b in ctx["buildings"] if b.get("sanborn") in read}
    named_rows = {rid for bd in doc["buildings"] for rid in bd.get("rows", [])}
    for rid, row in doc["rows"].items():
        b = sheet.get(rid) if rid not in named_rows else None   # a named building is built to its pictures
        if b and (row[0] != b["kit"] or row[1] != b["eave_m"] or b.get("sheet_storeys", 0) != int(b.get("sheet_storeys", 0))):
            problems.append(f"row {rid} restyles the form the 1868-9 Sanborn sheet gives it")
    seen = set()
    for x in doc["fill"]:
        if x[0] in seen or x[0] in ids:
            problems.append(f"fill id {x[0]} is not unique")
        seen.add(x[0])
    lms = landmark_polys()
    for x in doc["fill"]:
        b = {"e": x[1], "n": x[2], "width_m": x[3], "depth_m": x[4], "bearing_deg": x[6]}
        if dropped(b, lms, x[11] in {bd["id"] for bd in doc["buildings"]}):
            problems.append(f"fill {x[0]} stands in a landmark's footprint")
    # T-3843: no added front stands across a street's or an alley's roadway.
    roads = []
    for sc in ctx["streets"]:
        sa, sb = sc["a"], sc["b"]
        sl = math.dist(sa, sb)
        if sl >= 1:
            roads.append((sa, ((sb[0] - sa[0]) / sl, (sb[1] - sa[1]) / sl), sl, sc["width_m"] / 2, sc.get("name") or sc.get("street_id")))
    for x in doc["fill"]:
        for e, n in corners({"e": x[1], "n": x[2], "width_m": x[3] - .6, "depth_m": x[4] - .6, "bearing_deg": x[6]}) + [(x[1], x[2])]:
            hit = next((nm for sa, du, sl, hw, nm in roads if abs(e - sa[0]) < sl + 20 and abs(n - sa[1]) < sl + 20
                        and -.5 < (e - sa[0]) * du[0] + (n - sa[1]) * du[1] < sl + .5
                        and abs(-(e - sa[0]) * du[1] + (n - sa[1]) * du[0]) < hw - .2), None)
            if hit:
                problems.append(f"fill {x[0]} stands across the roadway of {hit}")
                break
    # T-3870: no added front stands on a walk, at its front or anywhere else: its corners and
    # the middles of its sides all stand clear of every walk surface's rectangle.
    walks = walk_rects(ctx)
    for x in doc["fill"]:
        P = corners({"e": x[1], "n": x[2], "width_m": x[3] - .04, "depth_m": x[4] - .04, "bearing_deg": x[6]})
        pts = P + [((P[i][0] + P[i - 1][0]) / 2, (P[i][1] + P[i - 1][1]) / 2) for i in range(4)]
        hit = next((wid for e, n in pts for wid in [on_walk(e, n, walks)] if wid), None)
        if hit:
            problems.append(f"fill {x[0]} stands on the walk {hit}")
    srcs = set()
    for p in doc["profiles"].values():
        srcs.update(p["sources"])
    for bd in doc["buildings"]:
        srcs.update(bd["sources"])
        if bd["grade"] not in ("attested", "inferred", "reconstructed"):
            problems.append(f"{bd['id']}: grade {bd['grade']}")
    for s in sorted(srcs):
        if not (SOURCES / f"{s}.json").exists():
            problems.append(f"source {s} does not resolve in data/sources/")
    lib = (ROOT / "docs" / "LIBERTIES.md").read_text()
    if f"### {LIBERTY} " not in lib:
        problems.append(f"{LIBERTY} is not in docs/LIBERTIES.md")
    return problems


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--report", action="store_true")
    args = ap.parse_args()
    if args.check:
        doc = json.load(open(OUT))
        problems = check(doc)
        for p in problems:
            print("street walls 1871:", p)
        print(f"street walls 1871: {len(doc['rows'])} fronts restyled, {len(doc['fill'])} added, {len(doc['buildings'])} named"
              + (" — OK" if not problems else f" — {len(problems)} problem(s)"))
        sys.exit(1 if problems else 0)
    doc, report = build()
    OUT.write_text(json.dumps(doc, separators=(",", ":"), ensure_ascii=False) + "\n")
    if args.report:
        for r in report:
            print(*r)
    print(f"wrote {OUT.relative_to(ROOT)}: {len(doc['rows'])} fronts restyled, {len(doc['fill'])} added, "
          f"{len(doc['buildings'])} named, {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
