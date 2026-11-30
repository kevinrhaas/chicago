"""The 1835 town's dooryard gardens, planted (T-3476) — data/gardens/1835.json.

The owner, 2026-11-07: *"now that you have a knowledge of how to plant gardens, can you do a
sweep of 1812 and 1835 and improve all of the gardens? ... all of the gardens should be
unique, not necessarily wildly different crops but different sizes and layouts that are
sensible for the design of the property and the family"*.

Every garden is a run of `data/enclosures/town_dooryard_pickets.json`: its fence, size,
place, layout and beds are that record's (tools/generate_dooryard_pickets.py, laid out by
tools/dooryard_layouts.py), and renderers/web/js/yards.js lays its beds and walks on the
ground. This writes only what grows in the beds, planted the way tools/plant_gardens.py
plants the officer's garden of 1812, and at the scene's own date: 1 July, so the file says
`summer_stage: july` and renderers/web/js/gardens.js draws M'Mahon's early July
(SEASON_CROPS.july) — corn in blade, beans partway up their poles, vines running, the small
fruit ripe. Every crop here is reconstructed: no source names what any household in the
town grew. docs/LIBERTIES.md L-t3476-dooryard-gardens.

Called by tools/plant_gardens.py (which writes and checks both scenes).

T-3866 also plants the doctor's garden in Wabansia, which is a separate accepted
enclosure and was therefore missed by the town-dooryard loop. Its garden exists in
the newspaper; its beds and every crop are reconstructed. The old enclosure,
ground, gate and path stay where they are. L-wabansia-garden-3866.
"""
from __future__ import annotations

import json
import math
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RECORD = ROOT / "data" / "enclosures" / "town_dooryard_pickets.json"
TICKET = "T-3476"
LIBERTY = "L-t3476-dooryard-gardens"
DOCTOR_RECORD = ROOT / "data" / "enclosures" / "wabansia_doctors_garden.json"
DOCTOR_TICKET = "T-3866"
DOCTOR_LIBERTY = "L-wabansia-garden-3866"
FT = 0.3048
SOURCES = ["mmahon_1857_american_gardeners_calendar"]

# The kinds the town's beds grow, and the plans (bed kinds) the layouts name.
CROPS = {
    "potato": ("potatoes", "In hills two feet and a half apart, in flower at midsummer."),
    "cabbage": ("cabbages", "Set out in spring two feet apart, heading by July."),
    "corn": ("Indian corn", "In hills three feet each way, in blade at the beginning of July, not yet tasselled."),
    "pole_bean": ("running beans on poles", "A pole to each hill, the vines partway up them and in flower in July."),
    "squash": ("squashes and pumpkins", "In hills among the corn or by themselves, the runners going out in July."),
    "cucumber": ("cucumbers", "In hills four feet apart; M'Mahon's July has the first fit to pick."),
    "onion": ("onions", "In drills, in full top."),
    "beet": ("beets", "In drills a foot apart."),
    "carrot": ("carrots", "In drills a foot apart."),
    "parsnip": ("parsnips", "In drills a foot apart."),
    "lettuce": ("lettuce", "Sown in succession in drills."),
    "herb": ("pot herbs: sage, thyme, parsley", "A bed of pot herbs by the gate."),
    "currant": ("currant bushes", "Ripe in early July."),
    "gooseberry": ("gooseberry bushes", "Ripening in early July."),
    "raspberry": ("raspberry canes", "In fruit at the beginning of July."),
    "strawberry": ("strawberries", "The fruit done by July; in leaf and runner."),
}
PLANS = {
    "potato": ("potatoes", "potato"),
    "cabbage": ("cabbages", "cabbage"),
    "corn": ("Indian corn", "corn"),
    "field_corn": ("corn in hills, with squash among it", "corn"),
    "pole_bean": ("beans on poles", "pole_bean"),
    "vines": ("cucumbers and squashes", "cucumber"),
    "roots": ("onions, beets, carrots and parsnips in drills", "onion"),
    "onion_salad": ("onions and lettuce", "onion"),
    "herb": ("pot herbs", "herb"),
    "bushes": ("currants and gooseberries under the fence", "currant"),
    "raspberry": ("raspberries under the fence", "raspberry"),
    "strawberry": ("strawberries", "strawberry"),
}


def _bbox(poly):
    us = [p[0] for p in poly]
    vs = [p[1] for p in poly]
    return min(us), min(vs), max(us), max(vs)


def plant_bed(plan, poly, rng, grid, inside, edge_dist):
    """[(kind, u, v, yaw_local_deg, scale)] for one bed of the town, by its plan."""
    out = []
    u0, v0, u1, v1 = _bbox(poly)
    along_u = (u1 - u0) >= (v1 - v0)

    def put(kind, u, v, scale=(0.88, 1.12), yaw=None, skip=0.0):
        if rng.random() < skip:
            return
        out.append((kind, u, v, rng.uniform(0, 360) if yaw is None else yaw, rng.uniform(*scale)))

    def drills(order, pitch=0.45, step=1.0, margin=0.35):
        """Drills down the bed's long side, one metre of row to an instance, by crop."""
        k = 0
        if along_u:
            v = v1 - margin
            while v > v0 + margin * 0.9 and order:
                u = u0 + 0.6
                while u < u1 - 0.5:
                    if inside(poly, u, v) and edge_dist(poly, u, v) > 0.3:
                        put(order[k % len(order)], u, v, (0.92, 1.08), yaw=180.0 * rng.randrange(2) + rng.uniform(-3, 3))
                    u += step
                v -= pitch
                k += 1
        else:
            u = u0 + margin
            while u < u1 - margin * 0.9 and order:
                v = v0 + 0.6
                while v < v1 - 0.5:
                    if inside(poly, u, v) and edge_dist(poly, u, v) > 0.3:
                        put(order[k % len(order)], u, v, (0.92, 1.08), yaw=90.0 + 180.0 * rng.randrange(2) + rng.uniform(-3, 3))
                    v += step
                u += pitch
                k += 1

    def row_of(kinds, spacing):
        """One row of bushes down the middle of a border bed."""
        if along_u:
            v = (v0 + v1) / 2
            u = u0 + spacing / 2
            i = 0
            while u < u1 - spacing / 3:
                put(kinds[i % len(kinds)], u + rng.uniform(-0.1, 0.1), v + rng.uniform(-0.1, 0.1), (0.8, 1.1))
                u += spacing
                i += 1
        else:
            u = (u0 + u1) / 2
            v = v0 + spacing / 2
            i = 0
            while v < v1 - spacing / 3:
                put(kinds[i % len(kinds)], u + rng.uniform(-0.1, 0.1), v + rng.uniform(-0.1, 0.1), (0.8, 1.1))
                v += spacing
                i += 1

    if plan == "potato":
        for u, v, _ in grid(poly, 0.76, 0.9, 0.35, rng, jitter=0.07):
            put("potato", u, v, (0.85, 1.12))
    elif plan == "cabbage":
        for u, v, _ in grid(poly, 0.65, 0.62, 0.32, rng, stagger=True):
            put("cabbage", u, v, (0.85, 1.15), skip=0.05)
    elif plan == "corn":
        for u, v, _ in grid(poly, 3 * FT, 3 * FT, 0.4, rng, jitter=0.06):
            put("corn", u, v, (0.9, 1.08))
    elif plan == "field_corn":
        # hills three and a half feet each way, and a squash hill in about one in nine
        for u, v, _ in grid(poly, 3.5 * FT, 3.5 * FT, 0.45, rng, jitter=0.1):
            if rng.random() < 0.11:
                put("squash", u, v, (0.9, 1.1))
            else:
                put("corn", u, v, (0.88, 1.08))
    elif plan == "pole_bean":
        for u, v, _ in grid(poly, 3 * FT, 4 * FT, 0.4, rng, jitter=0.05):
            put("pole_bean", u, v, (0.9, 1.08))
    elif plan == "vines":
        for u, v, _ in grid(poly, 4 * FT, 4 * FT, 0.5, rng, jitter=0.1, stagger=True):
            put("cucumber" if rng.random() < 0.6 else "squash", u, v, (0.9, 1.1))
    elif plan == "roots":
        order = ["onion", "onion", "beet", "beet", "carrot", "carrot", "parsnip"]
        rng.shuffle(order)
        drills(order)
    elif plan == "onion_salad":
        drills(["onion", "lettuce", "onion", "lettuce", "lettuce"])
    elif plan == "herb":
        for u, v, _ in grid(poly, 0.6, 0.6, 0.28, rng, jitter=0.08):
            put("herb", u, v, (0.9, 1.2))
    elif plan == "bushes":
        row_of(["currant", "gooseberry"] if rng.random() < 0.5 else ["currant", "currant", "gooseberry"], 1.5)
    elif plan == "raspberry":
        for u, v, _ in grid(poly, 0.8, 0.8, 0.35, rng, jitter=0.12):
            put("raspberry", u, v)
    elif plan == "strawberry":
        for u, v, _ in grid(poly, 0.5, 0.6, 0.28, rng, jitter=0.05):
            put("strawberry", u, v, (0.9, 1.1))
    else:
        raise ValueError(f"no plan {plan!r}")
    return out


def doctors_garden(grid, inside, edge_dist) -> dict:
    """Plant the accepted enclosure, leaving its west gate's straight path clear.

    Four narrow beds occupy its north-east corner. Their 0.9 m width, 0.45 m
    alleys, 0.6 m fence inset and 7 m maximum length are the existing yards.js
    kitchen-patch dimensions, adopted as reconstruction rather than a claim that
    anybody measured these beds. The newspaper states only that a garden existed.
    """
    rec = json.loads(DOCTOR_RECORD.read_text())
    ring = rec["ground"]["interior_local_enu_m"]
    e0, e1 = min(p[0] for p in ring), max(p[0] for p in ring)
    n0, n1 = min(p[1] for p in ring), max(p[1] for p in ring)
    gate = next(o for o in rec["openings"] if o["id"] == "house_gate")
    ge, gn = gate["at_local_enu_m"]
    # The accepted ring is an axis-aligned rectangle, entered from the house on
    # its west. A changed enclosure needs a new reading, not a silent new layout.
    if set(map(tuple, ring)) != {(e0, n0), (e1, n0), (e1, n1), (e0, n1)} or ge != e0:
        raise ValueError("the Wabansia garden's accepted rectangle or west gate changed")
    inset, width, alley, length = 0.6, 0.9, 0.45, min(7.0, n1 - n0 - 1.2)
    plans = ["potato", "cabbage", "roots", "bushes"]
    west = e1 - inset - len(plans) * (width + alley) + alley
    south = n1 - inset - length
    # yards.js draws the existing gateway's path straight east across the plot.
    # An extra half metre beyond that path leaves leaves clear as well as roots.
    path_half = max(0.4, gate.get("width_m", 1.07) * 0.42)
    if south <= gn + path_half + 0.5 or west <= e0 + inset or length < 2:
        raise ValueError("the Wabansia garden's north-east beds no longer clear its path")
    beds, plants = [], {}
    sources = ["chicago_democrat_1833_1835", *SOURCES]
    for i, plan in enumerate(plans):
        left = west + i * (width + alley)
        poly = [[round(e - e0, 2), round(n - n0, 2)] for e, n in
                ((left, south), (left + width, south), (left + width, south + length), (left, south + length))]
        name, crop = PLANS[plan]
        bid = f"bed{i + 1}"
        beds.append({"id": bid, "name": name, "crop": crop, "grade": "reconstructed", "sources": sources,
                     "note": ("The 16 July 1834 advertisement (claim chicago_democrat_1834_07_16#c017) "
                              "states a garden attached to the doctor's house, not these beds or crops. "
                              "Four beds within its accepted enclosure, clear of the existing gate path; "
                              "their dimensions, crops, counts and places are reconstructed from the ordinary "
                              "kitchen-garden practice already used for the town, read in M'Mahon's later "
                              f"1857 printing. {DOCTOR_LIBERTY}."), "poly": poly})
        rng = random.Random(f"{DOCTOR_TICKET}:{rec['id']}:{bid}")
        grown = plant_bed(plan, poly, rng, grid, inside, edge_dist)
        if plan == "roots" and grown:
            # A narrow bed has room for one drill. Name the root actually dealt
            # to it instead of labelling a carrot-only drill as onions.
            kinds = sorted({p[0] for p in grown})
            beds[-1]["crop"] = kinds[0]
            beds[-1]["name"] = ", ".join(CROPS[k][0] for k in kinds) + " in drills"
        for kind, u, v, yaw, scale in grown:
            plants.setdefault(kind, []).append([round(e0 + u, 2), round(n0 + v, 2), round(yaw % 360, 1),
                                                round(scale, 3), rng.randrange(3)])
    return {
        "id": rec["id"], "structure_id": rec["belongs_to"][0], "name": rec["name"],
        "where": "Inside the doctor's existing garden fence in Wabansia, north of its gate path",
        "frame": {"origin": [e0, n0], "u": [1, 0], "v": [0, 1]},
        "size_m": [round(e1 - e0, 2), round(n1 - n0, 2)], "ground": "beds",
        "walk_grade": "reconstructed", "paling_inset_m": inset,
        "existence": {"confidence": rec["existence"]["confidence"],
                      "sources": rec["existence"]["sources"],
                      "note": ("The garden alone is attested in the 1834 advertisement; its continuation to "
                               "1 July 1835 follows the accepted enclosure's inferred documented_range. "
                               "No source names its crops or bed layout.")},
        "beds": beds, "plants": {k: plants[k] for k in sorted(plants)},
    }


def build(grid, inside, edge_dist) -> dict:
    rec = json.loads(RECORD.read_text())
    gardens = []
    for run in rec["runs"]:
        gd = run.get("garden")
        if not gd:
            continue
        (oe, on), (ue, un), (ve, vn) = gd["frame"]["origin"], gd["frame"]["u"], gd["frame"]["v"]
        theta = math.degrees(math.atan2(un, ue))

        house = run["belongs_to"][0]["structures"][0] if run.get("belongs_to") else None
        beds, plants = [], {}
        for i, b in enumerate(gd["beds"]):
            plan, poly = b["plan"], b["poly"]
            name, crop = PLANS[plan]
            bid = f"bed{i + 1}"
            beds.append({"id": bid, "name": name, "crop": crop, "grade": "reconstructed", "sources": [],
                         "note": (f"Laid out '{gd['style']}' by tools/dooryard_layouts.py for this house "
                                  f"(T-3476); the bed and what grows in it are invented."),
                         "poly": poly})
            rng = random.Random(f"{TICKET}:{run['id']}:{bid}")
            for kind, u, v, yaw, scale in plant_bed(plan, poly, rng, grid, inside, edge_dist):
                e = oe + ue * u + ve * v
                n = on + un * u + vn * v
                plants.setdefault(kind, []).append([round(e, 2), round(n, 2), round((yaw + theta) % 360, 1),
                                                    round(scale, 3), rng.randrange(3)])
        gardens.append({
            "id": run["id"],
            "structure_id": house,
            "name": "A dooryard garden",
            "where": f"Behind the house on {run['id'].replace('blk_', '').replace('_lot', ', lot ').replace('_', ' and ', 1)}",
            "frame": gd["frame"],
            "size_m": gd["size_m"],
            "ground": "beds",
            "walk_grade": "reconstructed",
            "paling_inset_m": 0.3,
            "beds": beds,
            "plants": {k: plants[k] for k in sorted(plants)},
        })
    gardens.append(doctors_garden(grid, inside, edge_dist))
    return {
        "_doc": ("The 1835 town's dooryard gardens (T-3476): what grows in the beds of each run of "
                 "data/enclosures/town_dooryard_pickets.json, whose fence, size, layout and beds are that "
                 "record's; yards.js lays the walks, and the gardens layer lays and plants the beds. "
                 "T-3866 adds the separately enclosed doctor's garden in Wabansia; its garden existence "
                 "is attested, its crops and beds are reconstructed. GENERATED by "
                 "tools/plant_gardens.py (tools/plant_dooryards_1835.py) -- do not hand-edit; re-run the tool. "
                 "Beds are in each garden's frame (u across, v back from the house, metres); plants are "
                 "[e, n, yaw_deg, scale, variant] in local ENU. Drawn by renderers/web/js/gardens.js."),
        "scene": "1835",
        "target_date": "1835-07-01",
        "summer_stage": "july",
        # the plants are drawn out to this distance and no farther (gardens.js deal): a town
        # garden is behind its fence and among houses, and ninety of them reach a kilometre
        "reach_m": 160,
        "ticket": TICKET,
        "tickets": [TICKET, DOCTOR_TICKET],
        "generated_by": "tools/plant_gardens.py",
        "liberty": LIBERTY,
        "liberties": [LIBERTY, DOCTOR_LIBERTY],
        "layout_note": ("Each garden's size, place, layout and fence follow its house's class, read off a hash "
                        "of its lot (tools/generate_dooryard_pickets.py); none of those is attested. "
                        "The doctor's garden instead uses its existing accepted enclosure and gate path; "
                        "four reconstructed beds lie north-east of the path, leaving the old ground and "
                        "walk in place. The newspaper attests the garden alone, not its planting."),
        "crops": {**{k: {"name": v[0], "grade": "reconstructed", "sources": SOURCES, "note": v[1]}
                     for k, v in CROPS.items()}},
        "gardens": gardens,
    }
