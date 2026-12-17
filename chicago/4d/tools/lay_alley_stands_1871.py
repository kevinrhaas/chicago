#!/usr/bin/env python3
"""A wagon and its standing team down the 1871 business district's alleys.

    python3 tools/lay_alley_stands_1871.py           # write the alley rows into placements.json
    python3 tools/lay_alley_stands_1871.py --check   # the committed rows are what this writes

Kevin, 2026-12-17 ("Chicago This Week"): the ground between the downtown buildings was "too
uniform and open", with "no alley furniture, horses, wagons". The commission and wholesale
streets already have their drays at the kerb (town_work_1871.py `dray_stands`); the alleys behind
the State, Wabash, Dearborn and Clark Street fronts had none. Here each long alley run in the
business district gets at most one farm-box wagon with its standing team, as at a back door taking
in or putting out goods, kept to one side so a walker and a rig still pass.

RECONSTRUCTED (docs/LIBERTIES.md L-1871-alley-stands): no source puts a wagon in a particular
alley. The rows reuse the project's photographed farm-box wagon and standing team (the Union
Depot stand's), the same stand-in the dray stands use. Deterministic: every pick is a hash of the
alley run's id. town_people_1871.py rewrites only the `dray_stand_1871_` rows and keeps these.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONTEXT = ROOT / "data/context/1871.json"
PARKED = ROOT / "data/transport/parked/placements.json"
DRIVEN = ROOT / "data/transport/driven/loops.json"
HORSE_CARS = ROOT / "data/transport/horse_railways_1871.json"
TEMPLATE = "union_depot_canal_wagon_1"
PREFIX = "alley_stand_1871_"
LIBERTY = "L-1871-alley-stands"
# The business district the fire took, river to Van Buren, the lake to the river's South Branch.
BOX = (180.0, 1200.0, -1110.0, 20.0)
ALLEY_MAX_W = 8.0
RUN_MIN_M = 40.0        # a run this long before a rig stands in it
APART_M = 45.0          # from any other stand: one in sight at a time on a phone
SIDE_M = 1.45           # the wagon's centre off the alley's centreline (7 m alley: 0.6 m to spare)
CLEAR_DRIVEN_M = 3.2
CLEAR_BUILDING_M = 0.4
TEAM_AHEAD_M = 5.5      # the team stands before the wagon along its bearing
# The standing pair is the Clark Street hack rank's (the reviewed parked-team binding), hitched to
# the farm-box wagon by its own hitch binding (farm_box_w01: the tongue, the horses 3.4987 m ahead).
TEAM_FROM = "hack_stand_clark_court_house_1"
WAGON = "farm_box_w01"


def load(path):
    return json.loads(Path(path).read_text())


def seg_dist(p, a, b):
    ve, vn = b[0] - a[0], b[1] - a[1]
    l2 = ve * ve + vn * vn
    t = max(0.0, min(1.0, ((p[0] - a[0]) * ve + (p[1] - a[1]) * vn) / l2)) if l2 else 0.0
    return math.hypot(p[0] - a[0] - ve * t, p[1] - a[1] - vn * t)


def frac(key):
    return int(hashlib.sha256(key.encode()).hexdigest()[:8], 16) / 0xFFFFFFFF


def in_box(p, b, pad):
    """Whether p falls within the oriented building box b, grown by pad."""
    th = math.radians(b.get("bearing_deg", 0.0))
    de, dn = p[0] - b["e"], p[1] - b["n"]
    x = de * math.cos(th) - dn * math.sin(th)
    y = de * math.sin(th) + dn * math.cos(th)
    return abs(x) <= b["width_m"] / 2 + pad and abs(y) <= b["depth_m"] / 2 + pad


# an alley wagon is drawn within this many metres, at every tier that draws parked vehicles
REACH_M = 40


def stands():
    ctx = load(CONTEXT)
    e0, e1, n0, n1 = BOX
    runs = [r for r in ctx["streets"] if isinstance(r, dict) and 0 < r.get("width_m", 0) <= ALLEY_MAX_W
            and math.dist(r["a"], r["b"]) >= RUN_MIN_M
            and e0 <= (r["a"][0] + r["b"][0]) / 2 <= e1 and n0 <= (r["a"][1] + r["b"][1]) / 2 <= n1]
    runs.sort(key=lambda r: (r["street_id"], r["a"][0], r["a"][1]))
    driven = [r["route"]["points_enu_m"] for r in load(DRIVEN).get("rows", [])
              if str(r.get("scene")) == "1871" and isinstance(r.get("route", {}).get("points_enu_m"), list)]
    driven += [r["pts"] for r in load(HORSE_CARS).get("rails", []) if isinstance(r.get("pts"), list)]
    buildings = [b for b in ctx["buildings"]
                 if e0 - 60 <= b["e"] <= e1 + 60 and n0 - 60 <= b["n"] <= n1 + 60]
    others = [r["at_local_enu_m"] for r in load(PARKED)["scenes"]["1871"] if not r["id"].startswith(PREFIX)]
    out = []
    for r in runs:
        key = f'{r["street_id"]}:{r["a"][0]:.1f}:{r["a"][1]:.1f}'
        (ae, an), (be, bn) = r["a"], r["b"]
        length = math.dist(r["a"], r["b"])
        ue, un = (be - ae) / length, (bn - an) / length
        t = 0.3 + 0.4 * frac(key)
        flip = frac(key + ":side") < 0.5
        # Kept to the right of the way it faces, as the teams drive; which way is hashed.
        de, dn = (ue, un) if flip else (-ue, -un)
        side = (dn, -de)
        mid = (ae + ue * length * t, an + un * length * t)
        wagon = (mid[0] + side[0] * SIDE_M, mid[1] + side[1] * SIDE_M)
        team = (wagon[0] + de * TEAM_AHEAD_M, wagon[1] + dn * TEAM_AHEAD_M)
        tail = (wagon[0] - de * 2.0, wagon[1] - dn * 2.0)
        if any(math.dist(wagon, q) < APART_M for q in others + [s["at"] for s in out]):
            continue
        if any(seg_dist(p, line[i], line[i + 1]) < CLEAR_DRIVEN_M
               for p in (wagon, team, tail) for line in driven for i in range(len(line) - 1)):
            continue
        if any(in_box(p, b, CLEAR_BUILDING_M) for p in (wagon, team, tail) for b in buildings):
            continue
        out.append({"run": r["street_id"], "name": r.get("name"),
                    "at": [round(wagon[0], 2), round(wagon[1], 2)],
                    "bearing_deg": round(math.degrees(math.atan2(de, dn)) % 360, 1)})
    for i, s in enumerate(out):
        s["id"] = f"{PREFIX}{i + 1:02d}"
    return out


def sha256(rel):
    return hashlib.sha256((ROOT / "renderers/web" / rel).read_bytes()).hexdigest()


def team(doc, rows):
    """The standing pair for a farm-box wagon: the hack rank's horses, harness and contacts, bound
    to the wagon's tongue and to each tier's wagon file by its hash."""
    spec = json.loads(json.dumps(next(r for r in rows if r["id"] == TEAM_FROM)["stationary_team"]))
    model = doc["models"][WAGON]
    binding = load(ROOT / "data" / spec["hitch"]["bindings_file"])["vehicle_bindings"][WAGON]
    spec["pole_node"] = binding["pole_node"]
    spec["horse_offset_m"] = [0, 0, binding["horse_center_z_root_m"]]
    spec["vehicles"] = {"near": {"file": model["file"], "sha256": sha256(model["file"])},
                        "light": {"file": model["file_light"], "sha256": sha256(model["file_light"])}}
    spec["hitch"]["vehicle_binding"] = WAGON
    spec["liberty"] = spec["horse_appearance"]["liberty"] = LIBERTY
    return spec


def parked_doc():
    doc = load(PARKED)
    rows = [r for r in doc["scenes"]["1871"] if not r["id"].startswith(PREFIX)]
    tpl = next(r for r in rows if r["id"] == TEMPLATE)
    # Before the dray stands, which town_people_1871.py rewrites at the foot of the list.
    at = next((i for i, r in enumerate(rows) if r["id"].startswith("dray_stand_1871_")), len(rows))
    rows, tail = rows[:at], rows[at:]
    pair = team(doc, rows)
    for s in stands():
        where = s["name"] or "an alley behind the business fronts"
        rows.append({**{k: v for k, v in tpl.items() if k not in ("id", "name", "location", "at_local_enu_m",
                                                                   "bearing_deg", "note", "source_ids", "liberty")},
                     "id": s["id"], "name": "A wagon at a back door (stand-in)",
                     "location": f"{where[0].upper() + where[1:]}, at a back door",
                     "at_local_enu_m": s["at"], "bearing_deg": s["bearing_deg"],
                     "source_ids": [], "liberty": LIBERTY,
                     "note": ("A wagon and its team standing in the alley at a store's back door, where goods came and went "
                              "off the street. The project's photographed farm-box wagon and standing team; the alley, "
                              "the door and the hour are reconstructed (L-1871-alley-stands)."),
                     # Kevin 2026-12-17 (1871 desktop memory): seen down the alley, not across a
                     # square: drawn within REACH_M, at the wagon's mid level (a quarter the texture)
                     "reach_m": REACH_M, "light_model": True,
                     "stationary_team": pair})
    doc["scenes"]["1871"] = rows + tail
    return doc


def render(doc):
    return json.dumps(doc, indent=2, ensure_ascii=True) + "\n"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    text = render(parked_doc())
    if args.check:
        if PARKED.read_text() != text:
            print(f"FAIL {PARKED.relative_to(ROOT)} is not what lay_alley_stands_1871.py writes; run it", file=sys.stderr)
            return 1
        print(f"ok alley stands reproduce: {len(stands())} in the business district's alleys")
        return 0
    PARKED.write_text(text)
    print(f"wrote {len(stands())} alley stands into {PARKED.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
