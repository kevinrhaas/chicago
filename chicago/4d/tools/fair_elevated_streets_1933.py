"""Street approaches for the 1933 South Side elevated.

Lake Survey chart 752, full resolution tiles 4_6 through 4_9. Route IDs
prefixed south_side_ receive the same two walks as the older city grid.
"""
import json
from pathlib import Path

from shapely.geometry import LineString

CHART = "us_lake_survey_chicago_harbor_july_1933"
# At each crossing, tile, northing pick (tile row), scene crossing, east join.
# Some minor streets end at State or Michigan. Do not project these through
# the adjoining block. Retain the map's generic labels where names are unclear.
CROSSINGS = [
    ("12", 6, 88, 923, -2137, "roosevelt_west_grid"),
    ("13", 6, 243, 926, -2334, "south_side_11"),
    ("14", 6, 398, 927, -2531, "south_side_12"),
    ("16", 6, 726, 930, -2948, "south_side_14"),
    ("18", 6, 924, 932, -3199, "prairie_context_1904_row_66"),
    ("20", 6, 1127, 933, -3457, "prairie_context_1904_row_64"),
    ("21", 6, 1235, 933, -3594, "prairie_context_1904_row_62"),
    ("22", 7, 72, 933, -3743, "cermak_roosevelt_west"),
    ("23", 7, 236, 935, -3951, "east_23rd_west_grid"),
    ("24", 7, 402, 936, -4162, "south_side_15"),
    ("25", 7, 568, 937, -4373, "south_side_16"),
    ("26", 7, 722, 938, -4569, "south_side_17"),
    ("state_rail", 7, 921, 940, -4822, None),
    ("29", 7, 1043, 942, -4977, "south_side_19"),
    ("30", 7, 1255, 944, -5246, "south_side_20"),
    ("31", 8, 82, 945, -5382, "south_side_21"),
    ("32", 8, 240, 947, -5583, "south_side_22"),
    ("33", 8, 404, 950, -5791, "south_side_23"),
    ("34", 8, 558, 952, -5987, None),
    ("35", 8, 712, 954, -6183, "south_side_24"),
    ("south_a", 8, 842, 955, -6348, None),
    ("south_b", 8, 916, 956, -6442, None),
    ("37", 8, 1035, 958, -6593, "south_side_25"),
    ("south_c", 8, 1113, 959, -6692, None),
    ("38", 8, 1193, 961, -6794, "south_side_26"),
    ("39", 9, 73, 963, -6997, "south_side_27"),
]
# Tile number, tile row, centre between the two street edges for State,
# and the equivalent pick for Wabash one block east.
AVENUES = [(6, 0, 695, 798), (6, 87, 697, 800), (6, 727, 708, 814),
           (6, 925, 710, 819), (7, 73, 718, 826), (7, 722, 728, 837),
           (8, 84, 745, 852), (8, 714, 757, 864), (9, 73, 765, 872),
           (9, 177, 768, 874)]


def chart(tile, col, row):
    x, y = 5119 + col, tile * 1280 - 1 + row
    return [round(1.27182727*x - .01069864*y - 6454.61979, 3),
            round(-.010642*x - 1.27051907*y + 7793.74537, 3)]


def street(key, name, coords, **evidence):
    key = "south_side_l_" + key
    if not LineString(coords).is_simple:
        raise ValueError("Crossed 1933 street " + key)
    return {"type": "Feature", "id": key, "properties": {
        "id": key, "name": name, "district": "south_side", "role": "street",
        "describes": "1933-07", "alignment_confidence": "inferred",
        "sources": [CHART], "checked_in_1933": [],
        "note": "July chart street edges and station crossings tied to the adjoining survey grid. Widths and bends are reconstructed.",
        **evidence}, "geometry": {"type": "LineString", "coordinates": coords}}


def elevated_streets(features):
    old = json.loads((Path(__file__).resolve().parents[1] / "data/context/1904.json").read_text())
    by_id = {f["id"]: f for f in features}
    state = [chart(t, a, y) for t, y, a, _ in AVENUES]
    wabash = [chart(t, b, y) for t, y, _, b in AVENUES]
    yield street("state", "South State Street", state)
    yield street("wabash", "South Wabash Avenue", wabash)
    michigan = by_id["south_side_01"]["geometry"]["coordinates"]

    def meet(line, n):
        # Segment ends need only be tied to the intersecting carriageway.
        p = LineString(line).intersection(LineString([(805, n), (1200, n)]))
        if p.geom_type != "Point" or p.is_empty:
            raise ValueError(f"Missing avenue at {n}")
        return [round(p.x, 3), n]

    old_rows = {"16": 67, "18": 66, "20": 64, "21": 62, "22": 60}
    for key, tile, row, e, n, link in CROSSINGS:
        meta = {"chart_tile_4_row": [tile, row]}
        if abs(chart(tile, 770, row)[1] - n) > 2:
            raise ValueError(f"Recheck chart registration at {key}")
        if link:
            target = by_id[link]
            end = target["geometry"]["coordinates"][0]
            name = target["properties"]["name"]
            meta["joins"] = link
        else:
            end = meet(michigan, n)
            name = "South Side cross street"
        if key in ("37", "38", "39"):
            name = "East " + key + "th Street"
        if key == "13" or key.startswith("south_") or key == "state_rail":
            start = meet(state, n)
        else:
            start = [808, n]
        if key in old_rows:
            # Carry forward only the short western bearing. The absolute
            # 1904 grid drifts away from the July chart farther south.
            i = old_rows[key]
            x0, y0, x1, y1, name_id, tier = old["streets"][i]
            if old["enums"]["street_tier"][tier] != "measured" or not old["enums"]["street_name"][name_id].startswith(key):
                raise ValueError(f"Recheck 1904 bearing for {key}")
            start[1] = round(n + (start[0] - (e-24)) * (y1-y0)/(x1-x0), 3)
            meta["reused_alignment"] = {"file": "data/context/1904.json",
                                        "row_index_zero_based": i, "connection": "western bearing only"}
        # Keep the crossing and both stair approaches level in plan. Ease
        # the local map-registration disagreement toward the east seam.
        coords = [start, [e-24, n], [e+24, n]]
        if abs(end[1]-n) > 3:
            for t in (.2, .5, .8):
                coords.append([round(e+24 + t*(end[0]-e-24), 3),
                               round(n + (end[1]-n)*t*t*(3-2*t), 3)])
        yield street(key, name, [*coords, end], **meta)

    for key, row in (("15", 577), ("17", 828), ("19", 1032)):
        n = chart(6, 705, row)[1]
        yield street(key, "South Side cross street", [[808, n], meet(state, n)],
                     chart_tile_4_row=[6, row])
