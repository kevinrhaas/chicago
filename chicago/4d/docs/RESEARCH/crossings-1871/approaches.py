"""T-4485. Run from chicago/4d against the generated October 8 public geometry."""
import json
from pathlib import Path

import numpy as np
import shapely as g


# Reconstructed ENU metres, search windows only. Deliberately include both
# Western channels, and Archer at both the South Branch bend and South Fork.
# label, street id prefix, east, north, square half-width
WINDOWS = [
    ("Erie", "erie_street_", -480, 775, 205),
    ("Twenty-second", "twenty_second_street_", -250, -3770, 155),
    ("Main", "sside_main_street", -1660, -4295, 320),
    ("Fuller", "sside_fuller_street_", -2200, -4880, 175),
    ("Archer/bend", "sside_archer_road", -400, -4170, 170),
    ("Archer/fork", "sside_archer_road", -2205, -5315, 135),
    ("Western/fork", "western_avenue", -3995, -4785, 145),
    ("Western/canal", "western_avenue", -3975, -5520, 150),
    ("Halsted/canal", "halsted_street_0085", -822, 1710, 120),
]


# Ends of the two approach ribbons on either bank in the October model.
# "a" or "b" selects the water-facing end of that road.  Neither a
# historical bridge centre nor a claim that the opposing streets aligned.
BANKS = {
    "Erie": (("erie_street_0071__3195_road", "b"), ("erie_street_0220__5353_road", "a")),
    "Twenty-second": (("twenty_second_street_0206__5209_road", "b"),
                      ("twenty_second_street_0244__5543_road", "a")),
    "Archer/fork": (("sside_archer_road__10612_road", "b"), ("sside_archer_road__10613_road", "a")),
    "Western/fork": (("western_avenue__5788_road", "b"), ("western_avenue__1312_road", "a")),
    "Halsted/canal": (("halsted_street_0085__3362_road", "b"), ("halsted_street_0085__3363_road", "a")),
}


def road_end(strip, end):
    """Transverse edge across the whole width at this end of the road."""
    centre = np.array(strip[end])
    along = np.array(strip["b"]) - strip["a"]
    normal = np.array([-along[1], along[0]]) / np.linalg.norm(along)
    half = normal * strip["width_m"] / 2
    return g.LineString([centre - half, centre + half])


def water_cells():
    """Conservative wet set, including banks, slips and all other water."""
    folder = Path("data/terrain/epochs/e1871_prefire")
    meta = json.loads((folder / "heightfield.json").read_text())
    cells = np.fromfile(folder / meta["bin"], dtype="<i2").reshape(meta["rows"], meta["cols"])
    h = cells * meta["scale"] + meta["offset"]
    cutoff = meta["water_surface_m"] + meta["mesh_max_interpolation_error_m"] + meta["quantisation_error_m"]
    # Bilinear interpolation lies between the four corner values.
    low = h <= cutoff
    row, col = np.nonzero(low[:-1, :-1] | low[1:, :-1] | low[:-1, 1:] | low[1:, 1:])
    step = meta["cell_m"]
    x, y = meta["origin_e"] + step * col, meta["origin_n"] + step * row
    return g.STRtree(g.box(x, y, x + step, y + step))


def main():
    city = json.loads(Path("data/context/1871.json").read_text())
    plan = json.loads(Path("data/context/1871/plan.json").read_text())
    if (city["target_date"] != "1871-10-08"
            or city["bridge_omissions"] != plan["bridge_omissions"]
            or len(plan["bridge_omissions"]) != 4):
        raise SystemExit("Scene date or omission inventory changed. Revisit the comparison.")
    water = water_cells()
    decks = [(d["id"], g.Polygon(d["pts"])) for d in city["walk_decks"] if d["kind"] == "bridge"]
    strips = city["walk_surfaces"]
    points = np.array([[s["a"], s["b"]] for s in strips])
    widths = np.array([s["width_m"] for s in strips])
    low = points.min(axis=1) - widths[:, None] / 2
    high = points.max(axis=1) + widths[:, None] / 2
    failures = []
    for label, prefix, x, y, radius in WINDOWS:
        window = g.box(x - radius, y - radius, x + radius, y + radius)
        local = np.all((low <= [x + radius, y + radius]) & (high >= [x - radius, y - radius]), axis=1)
        ids, = np.nonzero(local)
        parts = g.buffer(g.linestrings(points[ids]), widths[ids] / 2, cap_style="flat")
        parts = g.intersection(parts, window)
        keep = ~g.is_empty(parts)
        ids, parts = ids[keep], parts[keep]
        named = [i for i, idx in enumerate(ids) if strips[idx]["id"].startswith(prefix)
                 and strips[idx]["kind"] == "road"]
        bridges = [name for name, deck in decks if deck.intersects(window)]
        if not named or bridges:
            failures.append((label, "missing road or unexpected bridge", bridges))
            continue
        pairs, distances = water.query_nearest(parts, all_matches=False, return_distance=True)
        clearance = np.zeros(len(parts))
        clearance[pairs[0]] = distances
        for i in np.flatnonzero(clearance <= 0):
            failures.append((label, "potential wet cell at", strips[ids[i]]["id"]))
        print(f"{label:16} {len(parts):4} strips  {clearance.min():6.2f} m all  "
              f"{clearance[named].min():6.2f} m road   {len(bridges)} bridges")
        if label in BANKS:
            roads = {strips[ids[i]]["id"]: strips[ids[i]] for i in named}
            ends = [road_end(roads[k], end) for k, end in BANKS[label]]
            gap = g.LineString([end.centroid for end in ends])
            clear = [end.distance(water.geometries[water.nearest(end)]) for end in ends]
            if not all(window.covers(end) for end in ends) or min(clear) <= 0:
                failures.append((label, "end outside window or on wet ground", clear))
            if not water.query(gap, predicate="intersects").size:
                failures.append((label, "no water between road ends"))
            print(f"  ends {clear[0]:.2f} / {clear[1]:.2f} m clear, {gap.length:.2f} m apart")
    if failures:
        raise SystemExit(str(failures))


if __name__ == "__main__":
    main()
