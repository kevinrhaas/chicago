#!/usr/bin/env python3
"""The ways to the White Stockings' ball grounds from Randolph Street (Kevin 2026-12-01: "the
road ends sharp here you cant walk through that entry way on the left and to the right i would
think maybe there is a fence or border and walkways leading to the ballpark ladies entrance").

Writes into data/landmarks/research.json (run once, from chicago/4d):
  * ground `ball_ground_approaches_1871`: Randolph Street's roadway carried on past its paving as
    a dirt road to the railway fence's foot gate, its end frayed into the grass; and a trodden
    path along the outside of the ball grounds' north fence from Randolph's south walk to the
    ladies' gate and the club's gate. Both reconstructed: no picture of these approaches is known.
  * `walk_parts` on the Michigan row's back yards and the railway's fence on the lane, so the
    walker meets their fences and sheds and passes their gates, instead of a solid block the
    size of the whole yard (landmarks.js `solids`).
"""
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
RES = ROOT / "data/landmarks/research.json"
R = json.loads(RES.read_text())
if any(g["id"] == "ball_ground_approaches_1871" for g in R["grounds"]):
    raise SystemExit("already written")
A = math.radians(1.42)
O = (1136.1, -414.0)


def L(x, y):
    return [round(O[0] + x * math.cos(A) - y * math.sin(A), 2), round(O[1] + x * math.sin(A) + y * math.cos(A), 2)]


# Randolph's carriageway ends at local E 1156.2 (data/context/1871/plan.json, 24 m with 3 m walks);
# its roadway (n -261..-249) goes on 21 m to the railway fence's foot gate at n -262.1..-258.2
road = {"kind": "road", "pts": [[1152.0, -261.0], [1176.2, -261.0], [1176.2, -249.0], [1152.0, -249.0]],
        "feather": 1.5, "seams": [3]}
# the path: 2.4 m wide, 0.4 m off the fence's outside face, from Randolph's south walk to past the club gate
path = {"kind": "park_path", "pts": [L(14.0, 140.4), L(105.0, 140.4), L(105.0, 142.8), L(14.0, 142.8)], "feather": 0.6}
R["grounds"].append({
    "id": "ball_ground_approaches_1871", "name": "The ways to the ball grounds from Randolph Street",
    "years": ["1871"], "kind": "road", "ticket": "T-3888", "liberty": "L-1871-birdseye-edges-3888",
    "polys": [road, path],
    "where": "Randolph Street's east end, outside the ball grounds' north fence",
    "surface": "a dirt road and a trodden path",
    "says": "Randolph Street's roadway carried on past its paving to the railway fence's foot gate, and a path "
            "along the ball grounds' north fence to the ladies' gate and the club's gate.",
    "grade": "reconstructed", "position_grade": "reconstructed", "surface_grade": "reconstructed",
    "placed_by": "from Randolph Street's end on the 1870 plan to the gates in the ball grounds' north fence",
    "sources": [{"id": "chicago_tribune_1871_01_28_base_ball_grounds",
                 "locator": "the ground in the lake shore park between Randolph and Madison streets"}],
    "note": "Round 5 (Kevin 2026-12-01): where the street ended at the park there must have been a way on to "
            "the gates; its line and surface are this project's."})
for Lm in R["landmarks"]:
    if Lm["id"] in ("michigan_row_back_yards_1871", "ic_yard_fence_1871"):
        Lm["walk_parts"] = True
RES.write_text(json.dumps(R, indent=1, ensure_ascii=False) + "\n")
print("approaches written")
