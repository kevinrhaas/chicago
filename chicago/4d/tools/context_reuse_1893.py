#!/usr/bin/env python3
"""Inspect the context outside the named structure registry for July 1, 1893.

    python3 tools/context_reuse_1893.py --bounds 650 -1300 2206 344
    python3 tools/context_reuse_1893.py --source 1904 --medium --pre1893-plan --rows 20

Each 1871 lot or 1904 group is tested against the inferred fire outlines.
A result is a lead for comparison, never authority to instantiate an asset.
"""
from __future__ import annotations

import argparse
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import shapely as sh

from fire_1871 import inside

ROOT = Path(__file__).resolve().parents[1]
MEDIUM = (5.5, 16.0)
ANCILLARY = {"stable", "industrial_shed", "outbuilding", "porch", "wing", "railway_shed"}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def lots(context, year):
    """Yield (group id, evidence tier, plan source, parts). Keep every wing."""
    if year == 1871:
        source = context.get("sanborn_1868_9", {}).get("source")
        for b in context["buildings"]:
            sheet = b.get("sanborn")
            tier = "sheet_informed_kit" if sheet else "generated_kit"
            yield b["id"], tier, source if sheet else None, [b]
        return
    if year != 1904:
        raise ValueError("Expected 1871 or 1904")
    batches = defaultdict(list)
    for i, row in enumerate(context["buildings"]):
        b = dict(zip(context["fields"]["buildings"], row, strict=True))
        for key in ("src", "rule", "lod", "material", "roof"):
            b[key] = context["enums"][key][b[key]]
        b["index"] = i
        # Group zero is a sentinel shared by all projected parts.
        group = b["group"]
        batches[b["src"], group or f"row{i}"].append(b)
    for (src, key), parts in batches.items():
        if src == "project":
            tier = "projected_row" if parts[0]["lod"] == "a row of lots" else "projected_lot"
        elif src == "r10":
            tier = "robinson_1886"
        elif context["sheet_sources"][src].startswith("sanborn_1911_"):
            tier = "sanborn_1911"
        else:
            raise ValueError(f"Unknown plan source {src!r}")
        yield f"context1904:{src}:{key}", tier, context["sheet_sources"].get(src), parts


def rectangles(parts):
    """Use the renderer's convention. Bearing rotates the depth clockwise from north."""
    a = np.array([(b["e"], b["n"], b["width_m"], b["depth_m"], b["bearing_deg"])
                  for b in parts], dtype=float)
    if not np.isfinite(a).all() or np.any(a[:, 2:4] <= 0):
        raise ValueError("Invalid plan")
    e, n, w, d, bearing = a.T
    t = np.deg2rad(bearing)
    front = np.stack((np.sin(t), np.cos(t)), axis=-1) * d[:, None] / 2
    side = np.stack((np.cos(t), -np.sin(t)), axis=-1) * w[:, None] / 2
    return sh.polygons(np.stack([a[:, :2] + i * front + j * side
                                 for i, j in ((1, 1), (1, -1), (-1, -1), (-1, 1))], axis=1))


def exposure(fire, polygons):
    """Use whole plans including corners and outbuildings. Touching is a warning."""
    labels = [[] for _ in polygons]
    for z in fire["zones"]:
        zone = sh.Polygon(z["local"])
        sh.prepare(zone)
        meeting = sh.intersects(zone, polygons)
        interior = sh.contains_properly(zone, polygons)
        for i in np.flatnonzero(meeting):
            labels[i].append((z["id"], "inside" if interior[i] else "edge"))
    # A spared circle describes a particular property. It never rescues a
    # generated shape in the same location or transfers that property's name.
    near = [[] for _ in polygons]
    for area in fire.get("spared", []):
        for i in np.flatnonzero(sh.distance(sh.Point(area["local"]), polygons) <= area["r_m"]):
            near[i].append(area["id"])
    return labels, near


def blocks(base, fire, bounds):
    """1871 directory names locate points along public faces, not building plans."""
    faces = {f["id"]: f for f in read(base / "directory_fronts.json")["faces"]}
    names = read(base / "block_names.json")
    faces.update({f["id"]: f for f in names.get("faces", [])})  # its own lettering faces (T-4192)
    for b in names["blocks"]:
        f = faces[b["face"]]
        e, n = [a + (c - a) * b["along"] for a, c in zip(f["a"], f["b"], strict=True)]
        if bounds and not (bounds[0] <= e <= bounds[2] and bounds[1] <= n <= bounds[3]):
            continue
        yield {"id": b["id"], "face": b["face"], "along": b["along"],
               "source": b["source_id"], "page": b.get("listing", {}).get("page"), "locator": b.get("locator"),
               "street_point": [round(e, 2), round(n, 2)],
               "zones": [z["id"] for z in fire["zones"] if inside(e, n, z["local"])]}


def query(root=ROOT, *, years=(1871, 1904), bounds=None, medium=False, pre1893_plan=False,
          outside=False, rows=0):
    if rows < 0:
        raise ValueError("rows must be non-negative")
    base = Path(root) / "data"
    fire = read(base / "fire/1871.json")
    clip = None
    if bounds is not None:
        w, s, e, n = bounds
        if not all(math.isfinite(x) for x in bounds) or not (w < e and s < n):
            raise ValueError("Use finite bounds in west south east north order")
        clip = sh.box(*bounds)
    summary = defaultdict(Counter)
    sample = []
    for year in years:
        records = list(lots(read(base / f"context/{year}.json"), year))
        if not records:
            continue
        polygons = rectangles([p for _, _, _, parts in records for p in parts])
        labels, near = exposure(fire, polygons)
        included = sh.covers(clip, polygons) if clip is not None else None
        start = 0
        for sid, tier, source, parts in records:
            index = range(start, start + len(parts))
            start = index.stop
            if included is not None and not all(included[i] for i in index):
                continue
            main = [p for p in parts if p.get("kit", p.get("rule")) not in ANCILLARY]
            height = max((p["eave_m"] for p in main), default=0)
            if medium and not MEDIUM[0] <= height < MEDIUM[1]:
                continue
            if pre1893_plan and tier != "robinson_1886":
                continue
            if outside and any(labels[i] for i in index):
                continue
            zones = sorted({z for i in index for z, _ in labels[i]})
            if not zones:
                location = "outside"
            elif all(labels[i] and all(k == "inside" for _, k in labels[i]) for i in index):
                location = "inside"
            else:
                location = "edge_or_mixed"
            spared = sorted({name for i in index for name in near[i]})
            counts = summary[f"{year}:{tier}"]
            counts["lots_or_groups"] += 1
            counts["parts"] += len(parts)
            counts[location] += 1
            counts["near_spared_property"] += bool(spared)
            if len(sample) < rows:
                fields = ("index", "e", "n", "width_m", "depth_m", "bearing_deg", "eave_m",
                          "kit", "rule", "material", "sanborn", "sheet_storeys", "district")
                sample.append({"id": sid, "source_year": year, "tier": tier, "plan_source": source,
                               "fire": location, "zones": zones, "near_spared_property": spared,
                               "parts": [{k: p[k] for k in fields if k in p} for p in parts]})
    names = list(blocks(base / "context/1871", fire, bounds)) if 1871 in years else []
    return {"target": "1893-07-01", "bounds": bounds, "medium_eave_m": MEDIUM if medium else None,
            "outside_only": outside, "pre1893_plan_only": pre1893_plan, "counts": dict(summary),
            "sample": sample, "block_points_in_bounds": names,
            "warning": "Research leads only. Location outside a fire outline cannot establish survival. "
                      "A 1904 or projected shape does not establish presence in July 1893."}


def annotate_plans(sample, context):
    """Relate atlas groups to compiled plans without turning them into identities."""
    rulings = {
        63: ("railway", "Engine house. Verify the yard after Central Station opened."),
        68: ("hold", "Folded sheet. Check the ice house parcel on section 13."),
        70: ("hold", "Folded sheet. Verify the frame buildings near the curved tracks."),
        71: ("railway", "Engine house. Keep out of the housing inventory."),
        72: ("service", "Private alley at the tracks, section 14."),
        75: ("row", "East of Indiana, section 14. Split the overlapping rectangles at party walls."),
        76: ("row", "West of Indiana, section 13. Continue to the alley."),
    }
    groups = {f"context1904:r10:{n}": reading for n, reading in rulings.items()}
    drawn = defaultdict(list)
    for site in context["south_fronts"]:
        if "plan_group" in site:
            drawn[site["plan_group"]].append(site["id"])
    for row in sample:
        if row["id"] in groups:
            kind, note = groups[row["id"]]
            row["review"] = {"reading": kind, "note": note, "context_ids": drawn[row["id"]],
                             "comparison_source": "greeley_carlson_1891_92_volume_1"}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--source", type=int, choices=(1871, 1904))
    ap.add_argument("--bounds", nargs=4, type=float, metavar=("W", "S", "E", "N"),
                    help="local EN metres, keeping only complete groups")
    ap.add_argument("--outside-fire", action="store_true", help="omit every group touching a fire outline")
    ap.add_argument("--pre1893-plan", action="store_true", help="only plans traced from Robinson 1886")
    ap.add_argument("--medium", action="store_true", help="principal eave >=5.5 and <16 metres")
    ap.add_argument("--rows", type=int, default=0, help="include at most this many lots or groups")
    a = ap.parse_args()
    if a.rows < 0:
        ap.error("--rows must be non-negative")
    result = query(years=(a.source,) if a.source else (1871, 1904), bounds=a.bounds,
                   medium=a.medium, pre1893_plan=a.pre1893_plan, outside=a.outside_fire, rows=a.rows)
    if any(row["tier"] == "robinson_1886" for row in result["sample"]):
        annotate_plans(result["sample"], read(ROOT / "data/context/1893_downtown.json"))
    print(json.dumps(result, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
