"""Connect surviving mainland streets in the July 1933 context only.

USGS picks are raster centres on the same 4 m warp as context_inputs.json.
The July chart confirms continuity. See century_progress_1933_context.md.
"""
from pathlib import Path
import json

from shapely.geometry import LineString, Point


def mainland_links(features, raster, registration):
    directory = Path(__file__).resolve().parents[1] / "data" / "context"
    old = json.loads((directory / "1871.json").read_text())["streets"]
    avenue = {tuple(v) for s in old if s["street_id"] == "michigan_avenue"
              and s["run"] == 600 and s["alignment"] == "core_platted" for v in [s["a"], s["b"]]}
    # Use the 1871 vertices only where they agree with the measured later
    # line. Keep every 1933 endpoint and adjoining junctions.
    bends = [(1135.1, -2760.), (1136.2, -2884.3)]
    context = json.loads((directory / "1904.json").read_text())

    def measured(i, name):
        e, n, x, y, key, tier = context["streets"][i]
        if (context["enums"]["street_name"][key] != name
                or context["enums"]["street_tier"][tier] != "measured"):
            raise ValueError(f"Recheck 1904 street row {i}")
        return LineString([(e, n), (x, y)])

    later = measured(35, "Michigan Avenue")
    if any(p not in avenue or later.distance(Point(p)) > 3 for p in bends):
        raise ValueError("Michigan Avenue registers disagree")
    cermak = measured(61, "22nd Street")
    by_id = {r["id"]: r["geometry"]["coordinates"] for r in features}
    middle = by_id["prairie_context_1904_row_35"]
    ox, oy = registration["origin_utm_e_n"]
    rx, ry = raster["origin_utm_e_n"]
    cell = raster["pixel_m"]

    # Rigid east correction for the small surviving bend. The two 1871
    # points fall west of the centre stripe in the USGS warp. Measure it
    # at three rows, keeping the bend and the existing adjoining endpoints.
    stripe = [[89.7, 287], [89.8, 300], [89.4, 315]]
    historic = LineString(bends)

    def survey(u, v):
        return Point(rx-ox+(u+.5)*cell, ry-oy-(v+.5)*cell)

    def correction_at(point):
        return point.x - historic.interpolate(historic.project(point)).x

    correction = sorted(correction_at(survey(*p)) for p in stripe)[1]
    if abs(correction) > cell:
        raise ValueError("Check Michigan Avenue against the 1926 survey")
    bends = [(round(x+correction, 2), n) for x, n in bends]

    def link(key, name, points, picks, row, source, inherited):
        way = LineString(points)
        distances = [round(way.distance(survey(*p)), 2) for p in picks]
        if not way.is_simple or max(distances) > 12:
            raise ValueError(f"Recheck 1926 street survey at {key}")
        return {"type": "Feature", "id": key, "properties": {
            "id": key, "name": name, "district": "south_side", "role": "street",
            "describes": "1933-07-01", "alignment_confidence": "inferred",
            "sources": [raster["source"], source],
            "checked_in_1933": ["us_lake_survey_chicago_harbor_july_1933"],
            "reused_alignment": {"file": "data/context/1904.json", "row_index_zero_based": row,
                                 "connection": inherited},
            "survey_picks_px": picks, "survey_cross_track_offset_m": distances},
            "geometry": {"type": "LineString", "coordinates": list(way.coords)}}

    return [
        link("michigan_14_16", "South Michigan Avenue",
             [by_id["michigan_roosevelt_north"][-1], by_id["south_side_12"][0], *bends, middle[-1]],
             [[88.7, 208], [88.8, 240], [89.4, 262], *stripe, [89.7, 323]],
             35, "mitchell_1870_chicago_map", "1871 Michigan Avenue bends, 1904 and USGS junctions"),
        link("michigan_20_21", "South Michigan Avenue",
             [middle[0], by_id["michigan_cermak"][0]], [[90.7, 479], [90.8, 488], [90.9, 493]],
             35, "sanborn_1911_chicago_v3_sheet_20", "1904 to Cermak grid"),
        link("south_side_cermak_east", "Cermak Road (East 22nd Street)",
             [by_id["cermak_roosevelt_west"][-1], *cermak.coords],
             [[176, 534], [197, 534], [208, 534], [219, 534]],
             61, "sanborn_1911_chicago_v3_sheet_35", "City street west of the railway"),
    ]
