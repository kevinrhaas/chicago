#!/usr/bin/env python3
"""The White Stockings' ball grounds, round 5 (Kevin 2026-12-01, on the dev preview):

  "the white stockings park entrance is flashy and jagged when you move past it"; "those stands
  look like a grey blob"; "you need textures ... like this bench"; "more texture to the grass and
  dirt on the field ... there is no mound? and the dirt is very sharp at the edge you need to
  fade"; "if that is a flag it should blow with the wind like the fort flags"; "the fences have a
  little flashy jagged problem too"; "ladies entrance on the other side has a whole other flashy
  thing too"; walks to the gates.

Rewrites data/structures/white_stockings_ball_grounds_1871.json and the ball field's ground in
data/landmarks/research.json in place. Run once from chicago/4d (it refuses a second time):

    python3 docs/RESEARCH/ball-ground-1871-3888/round5.py

What it changes, and why:
  * Faces that lay in one plane, facing one way, and flickered as a walker moved (coplanar.py
    lists them): the gate posts and the fence ends they stood flush with; the grandstand's
    north-wing posts, which stood inside its back wall; the gate heads and their posts; both
    entrance signs, 5 mm off their boards; the club's long boards, whose north one faced into
    its own wall; the partition and the front row; the two stand roofs, which overlapped at the
    corner and now meet on a valley.
  * The stands: plank treads and risers, seats on legs open beneath, gangways through the rows.
  * The players' benches, the club house's barrel and crate, in planks and iron.
  * The flags fly in the renderer's cloth; the club's foul-ball posts at the ends of the foul
    lines fly its colours, as the 1871 rules ask.
  * The pitcher's lines are where the 1871 rules put them: two lines six feet long, 45 and 51
    feet from home, each centred on a flat iron plate painted white. There was no mound.
  * The field: the terrain's own grass, the infield's earth feathered into it, chalk lines.
"""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SID = "white_stockings_ball_grounds_1871"
REC = ROOT / "data/structures" / f"{SID}.json"
RES = ROOT / "data/landmarks/research.json"
RULES = "base_ball_guide_1871"
MARK = "round 5 (2026-12-01)"

rec = json.loads(REC.read_text())
ph = rec["phases"][0]
if MARK in ph.get("change_note", ""):
    raise SystemExit("round 5 is already in the record")
c = ph["form"]["composition"]["value"]
SRC = c["blocks"][0]["sources"]


def r(*v):
    return [round(x, 3) for x in v]


# --- the fence's ends stop inside the gate posts --------------------------------------------
TRIM = {"the fence, west, to the gate": [0, 0.2, 0.2, 80.8],
        "the fence, west, gate to the ticket office": [0, 85.2, 0.2, 86.3],
        "the fence, north, to the ladies' gate": [62, 139.8, 63.4, 140.0],
        "the fence, north, ladies' gate to the club gate": [67.6, 139.8, 100.3, 140.0],
        "the fence, north, east of the club gate": [103.4, 139.8, 108.0, 140.0]}
for b in c["blocks"]:
    if b["name"] in TRIM:
        b["box"] = TRIM[b["name"]]
LINES = {((0, 81), (0, 0.2)): [[0, 80.8], [0, 0.2]],
         ((63.6, 140.0), (62, 140.0)): [[63.4, 140.0], [62, 140.0]],
         ((100.5, 140.0), (67.4, 140.0)): [[100.3, 140.0], [67.6, 140.0]],
         ((108.0, 140.0), (103.2, 140.0)): [[108.0, 140.0], [103.4, 140.0]],
         # the grandstand's north-wing posts stood inside its back wall, their faces in its
         # face: run the other way, they stand outside it like every fence post
         ((0, 140.0), (62, 140.0)): [[62, 140.0], [0, 140.0]]}
BOXES = {(-0.2, 80.6, 0.25, 81.0): ([-0.2, 80.6, 0.25, 81.0], [0, 4.9]),
         (-0.2, 85.0, 0.25, 85.4): ([-0.2, 85.0, 0.25, 85.4], [0, 4.9]),
         (-0.12, 80.6, 0.12, 85.4): ([-0.12, 80.65, 0.12, 85.35], None),
         (63.2, 139.75, 63.6, 140.2): ([63.2, 139.75, 63.6, 140.2], [0, 4.9]),
         (67.4, 139.75, 67.80000000000001, 140.2): ([67.4, 139.75, 67.8, 140.2], [0, 4.9]),
         (63.2, 139.88, 67.8, 140.12): ([63.25, 139.88, 67.75, 140.12], None),
         (40.0, 131.6, 40.08, 139.75): ([40.0, 131.64, 40.08, 139.75], None)}
DROP = {(51.24, 115.81, 51.62, 116.19), (51.24, 88.38, 51.62, 88.75999999999999),
        (23.81, 88.38, 24.19, 88.75999999999999)}   # kept: the bases (listed so nothing else matches)
GONE = {(32.78, 105.38, 34.620000000000005, 105.44), (32.78, 107.16, 34.620000000000005, 107.22),
        (32.78, 105.38, 32.84, 107.22), (34.56, 105.38, 34.620000000000005, 107.22),
        (13.0, 98.0, 13.5, 106.0), (32.0, 126.0, 40.0, 126.5), (92.0, 121.0, 92.6, 121.6),
        (88.0, 121.0, 89.6, 121.7)}
out = []
for t in c["timbers"]:
    if "line" in t:
        key = tuple(tuple(p) for p in t["line"])
        if key in LINES:
            t["line"] = LINES[key]
    else:
        key = tuple(t["box"])
        if key in GONE:
            continue
        if key in BOXES:
            t["box"], z = BOXES[key]
            if z:
                t["z"] = z
    out.append(t)
note_rules = ("The 1871 rules (the Base-Ball Guide for 1871, as re-adopted by the professional and amateur "
              "associations in March 1871): 'The pitcher's position shall be designated by two lines, two yards "
              "in length, drawn at right angles to the line from home to the second base, having their centres "
              "upon that line at two fixed iron plates, placed at points fifteen and seventeen yards distant from "
              "the home base'; 'the home base and pitcher's points to be each marked by a flat plate, painted "
              "white'. The pitcher threw from level ground; there was no mound.")
home = (24.0, 116.0)
u = (math.sqrt(0.5), -math.sqrt(0.5))   # home toward second base
for dist in (15 * 0.9144, 17 * 0.9144):
    cx, cy = home[0] + u[0] * dist, home[1] + u[1] * dist
    h = 0.15 / 2 / math.sqrt(2)
    out.append({"line": [r(cx - h, cy - h), r(cx + h, cy + h)], "z": [0, 0.015], "w": 0.15,
                "material": "wood_white", "confidence": "attested", "sources": [RULES],
                "note": "A pitcher's point: " + note_rules})
c["timbers"] = out

# --- the two stand roofs meet on a valley instead of overlapping -----------------------------
for s in c["slabs"]:
    p = s["pts"]
    if p[0] == [0.25, 139.75, 8.4] and p[1] == [62.2, 139.75, 8.4]:
        s["pts"] = [[0.25, 139.75, 8.4], [62.2, 139.75, 8.4], [62.2, 130.55, 7.2], [9.7, 130.55, 7.2]]
    elif p[0] == [0.25, 89.3, 8.4]:
        s["pts"] = [[0.25, 89.3, 8.4], [0.25, 139.75, 8.4], [9.7, 130.55, 7.2], [9.7, 89.3, 7.2]]

# --- the stands: plank treads, seats on legs, gangways ---------------------------------------
AISLES = {((8.65, 131.6), (62, 131.6)): [15.0, 41.0], ((8.65, 90.0), (8.65, 131.6)): [14.0, 28.0],
          ((5.6, 28.0), (5.6, 76.0)): [16.0, 32.0], ((69.0, 134.2), (92.0, 134.2)): [11.5]}
for t in c["tiers"]:
    t["material"], t["bench"], t["legs"] = "plank", "plank_fresh", 1.83
    t["aisles"] = AISLES[tuple(tuple(p) for p in t["line"])]

# --- the players' benches, and the club house's barrel and crate ------------------------------
conf = {"confidence": "reconstructed", "sources": SRC}
c["benches"] = [
    {"line": [[13.25, 98.0], [13.25, 106.0]], "h": 0.45, "depth": 0.32, "every": 1.8, "material": "plank_fresh", **conf,
     "note": "The players' bench on the first-base side, a plank on legs (reconstructed)."},
    {"line": [[32.0, 126.25], [40.0, 126.25]], "h": 0.45, "depth": 0.32, "every": 1.8, "material": "plank_fresh", **conf,
     "note": "The visitors' bench before the stand (reconstructed)."}]
c["barrels"] = [{"at": [92.3, 121.3], "r": 0.3, "h": 0.9, "material": "staves", "hoops": "iron", **conf,
                 "note": "A water barrel by the club house (reconstructed)."}]
c["crates"] = [{"box": [88.0, 121.0, 89.6, 121.7], "z": [0, 0.7], "material": "plank_fresh", "straps": "iron", **conf,
                "note": "The club's chest of bats and balls by its house (reconstructed)."}]

# --- the signs: clear of their boards, posts and heads, read from the street ------------------
for p in c["lettered"]:
    b = p["board"]
    if b == "entrance":
        p["line"] = [[-0.25, 85.6], [-0.25, 80.4]]
    elif b == "ladies_entrance":   # read from Randolph Street, where the ladies came in
        p["line"] = [[67.6, 140.25], [63.4, 140.25]]
    elif b == "tickets":           # on the office's front over its window, under the eave
        p.update({"line": [[-1.2, 89.2], [-1.2, 86.6]], "z": [2.0, 2.5], "d": 0.05, "back": "wood_trim"})
    elif b == "club_n":            # it faced into its own wall; read from Randolph Street
        p.update({"line": [[54.0, 140.0], [6.0, 140.0]], "back": "wood_trim"})
    elif b == "club_w":
        p["back"] = "wood_trim"
    elif b in ("fascia_club", "fascia_ladies"):
        p["d"] = 0.03

# --- the flags fly; the foul-ball posts --------------------------------------------------------
for f in c["flagpoles"]:
    f["wave"] = {"us_flag": "us_flag_37_star", "pennant": "club_pennant_chicago"}[f["board"]]
FOUL = ("'The captain of the nine on whose ground a game is played, should see to it that the chalk lines "
        "from the home-base to the foul-ball posts are laid down. Each club should have its own set of "
        "foul-ball colors, and always fly them on their own ground' (the Base-Ball Guide for 1871). The posts "
        "stand at the ends of the foul lines by the fences; the flags' blue and white, their size and cut are "
        "reconstructed.")
for at in ([24.0, 2.0, 0.0], [106.0, 116.0, 0.0]):
    c["flagpoles"].append({"at": at, "h": 5.0, "material": "wood_white", "flag": [1.2, 0.75], "wave": "foul_ball_chicago",
                           "confidence": "inferred", "sources": [RULES], "note": FOUL})
ph["change_note"] = (ph.get("change_note", "") + " Then " + MARK + ", on Kevin's report from the dev preview: the "
                     "faces that flickered (gate posts and fence ends, the stand's posts in its back wall, the signs "
                     "on their boards) parted; plank stands with open seats and gangways; benches, barrel and chest; "
                     "the flags flying; the pitcher's lines, plates and foul-ball posts of the 1871 rules.")
c["note"] = c["note"] + (" The pitcher's points, the chalk lines to the foul-ball posts and the posts' flags are the "
                         "1871 rules' (base_ball_guide_1871); there was no pitcher's mound.")
REC.write_text(json.dumps(rec, indent=2, ensure_ascii=False) + "\n")

# --- the field -----------------------------------------------------------------------------------
A = math.radians(1.42)
O = (1136.1, -414.0)


def L(x, y):
    return [round(O[0] + x * math.cos(A) - y * math.sin(A), 2), round(O[1] + x * math.sin(A) + y * math.cos(A), 2)]


def hull(pts):
    pts = sorted(set(pts))
    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, hi = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(hi) >= 2 and cross(hi[-2], hi[-1], p) <= 0:
            hi.pop()
        hi.append(p)
    return lo[:-1] + hi[:-1]


# the diamond's earth: the base square and 3 m round it, its corners cut, and the catcher's
# ground behind home (the catcher of 1871 stood well back), feathered 1.6 m into the grass
x0, x1, y0, y1, m_, ch = 24.0, 51.43, 88.57, 116.0, 3.0, 2.6
sq = [(x0 - m_ + ch, y0 - m_), (x1 + m_ - ch, y0 - m_), (x1 + m_, y0 - m_ + ch), (x1 + m_, y1 + m_ - ch),
      (x1 + m_ - ch, y1 + m_), (x0 - m_ + ch, y1 + m_), (x0 - m_, y1 + m_ - ch), (x0 - m_, y0 - m_ + ch)]
behind = [(home[0] + 7.0 * math.cos(math.radians(a)), home[1] + 7.0 * math.sin(math.radians(a))) for a in range(100, 175, 15)]
infield = [L(*p) for p in hull([(round(a, 2), round(b, 2)) for a, b in sq + behind])]


def chalk(a, b, w=0.075):
    return {"a": L(*a), "b": L(*b), "w": w, "kind": "chalk"}


v = (math.sqrt(0.5), math.sqrt(0.5))   # square to home-second
lines = [chalk(home, (24.0, 2.0)), chalk(home, (106.0, 116.0)),
         chalk((home[0] - 1.13 * v[0], home[1] - 1.13 * v[1]), (home[0] + 1.13 * v[0], home[1] + 1.13 * v[1]))]
for dist in (15 * 0.9144, 17 * 0.9144):
    cx, cy = home[0] + u[0] * dist, home[1] + u[1] * dist
    lines.append(chalk((cx - 0.9144 * v[0], cy - 0.9144 * v[1]), (cx + 0.9144 * v[0], cy + 0.9144 * v[1])))

R = json.loads(RES.read_text())
R["ground_kinds"]["ball_grass"] = {"hex": "#5f7040", "jitter": 0.12, "draw": False,
                                   "what": "a ball ground's grass: the terrain's own sward, so nothing is laid over it"}
R["ground_kinds"]["chalk"] = {"hex": "#e9e5d8", "jitter": 0.03,
                              "what": "a chalk line on a ball field (a line, drawn over the ground in order)"}
for g in R["grounds"]:
    if g["id"] != "white_stockings_ball_ground_field_1871":
        continue
    for p in g["polys"]:
        if p["kind"] == "turf":
            p["kind"] = "ball_grass"
        elif p["kind"] == "infield":
            p["pts"] = infield
            p["feather"] = 1.6
    g["lines"] = lines
    g["surface"] = "grass worn by play, the diamond bare, chalk lines from home to the foul-ball posts"
    g["sources"].append({"id": RULES, "locator": "Rule I, sections 4-6 and the note to section 5: the bases, "
                         "the pitcher's lines and plates, the chalk lines from home to the foul-ball posts"})
    g["note"] = (g["note"] + " Round 5 (Kevin 2026-12-01): the grass is the terrain's own sward, the diamond's earth "
                 "frays into it over 1.6 m, and the chalk lines and pitcher's lines are the 1871 rules'.")
RES.write_text(json.dumps(R, indent=1, ensure_ascii=False) + "\n")
print("round 5 written")
