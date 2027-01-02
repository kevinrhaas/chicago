# SPDX-License-Identifier: GPL-3.0-or-later
"""Review individual Prairie Avenue exteriors for the July 1893 downtown scene."""
from __future__ import annotations

import datetime as dt
import json
import math
from pathlib import Path
import re

VISIT = "1893_downtown"
TARGET = dt.date(1893, 7, 1)
SOURCE = dt.date(1904, 7, 1)


def period_evidence(source):
    """Only a verified period item can anchor an address. Later views can supplement it.

    A fair-year guide may lack a day of publication. A specifically dated
    post-visit item, modern transcription or later survey cannot qualify alone.
    """
    if source.get("verified") is not True:
        return False
    stamp = source.get("date", "").removesuffix(" (publication)")
    if stamp == "1891–1892":
        return True  # Greeley–Carlson atlas, vol. 1
    if not re.fullmatch(r"18[0-9]{2}(?:-[0-9]{2}){0,2}", stamp):
        return False
    return stamp <= TARGET.isoformat()


def review_site(row, record, lifetime):
    """Keep later houses and materially altered phases out of the earlier view."""
    sid = record["id"]
    address = row["address"]
    if record.get("review_required") or not address.strip():
        raise ValueError(f"{sid}: unreviewed building or address")
    if lifetime:
        start = lifetime.get("construction_years")
        loss = lifetime.get("loss_years")
        known = lifetime.get("standing_by")
        if (lifetime["july_1893"] != "context"
                or str(lifetime["address"]) != address
                or (start and start[1] > TARGET.year)
                or (known and known > TARGET.year)
                or (loss and loss[0] <= TARGET.year)):
            raise ValueError(f"{sid}: address or July 1893 lifetime conflict")
    built = (record.get("built") or {}).get("value")
    if built and any(int(year) > TARGET.year for year in re.findall(r"\b[12][0-9]{3}\b", str(built))):
        raise ValueError(f"{sid}: later construction date")
    # The entrance of the 1904 Sears–Meeker asset is in the 1902 addition.
    if sid == "sears_meeker_house_1815_prairie":
        raise ValueError(f"{sid}: keep the earlier frontage")
    offset = row.get("north_offset_m", 0)
    # Only the long Sixteenth Street return needs a deeper setback.
    if ((not -1.5 <= offset <= 1.5 and (sid, offset) != ("house_209_e16th", -2.9))
            or (offset and not row.get("placement_note", "").strip())):
        raise ValueError(f"{sid}: review the frontage adjustment")
    if "east_offset_m" in row:
        if (sid not in {"house_1836_calumet_coach_house", "shed_1834_1900_prairie"}
                or not 0 < row["east_offset_m"] <= 0.4 or offset or row.get("face_yard")
                or not row.get("placement_note", "").strip()):
            raise ValueError(f"{sid}: review the alley clearance")


def model_footprint(row, source):
    """Carry reviewed solid wings without closing an entire courtyard."""
    common = {"confidence": "reconstructed", "sources": row["source_ids"]}
    footprint = {"polygon": source["footprint"]["polygon"], **common}
    if "occupied_parts" not in row:
        return footprint
    rectangles = {}
    if row["id"] == "pullman_glasshouse_1800_calumet_pavilion":
        # The 1904 bounds include the drive and lawn. Only the cross-wing
        # and stone gate close ground beyond the main glasshouse rectangle.
        kit = source["attributes"]["conservatory"]["value"]
        pavilion = kit["pavilion"]
        tr = pavilion["transept"]
        mid, half, reach = tr["centre_m"], tr["width_m"] / 2, tr["reach_m"]
        rectangles["transept"] = (mid - half, -kit["width_m"] - reach, mid + half, reach)
        gate = pavilion["gate"]
        x, depth = gate["north_u_m"], gate["pier_m"]
        start = x + (depth - gate["wing"]["thickness_m"]) / 2
        for i, pier in enumerate(gate["piers"]):
            rectangles[f"pier_{i}"] = (x, min(pier["v_m"]), x + depth, max(pier["v_m"]))
            a, b = sorted(pier["wing_v_m"])
            rectangles[f"return_{i}"] = (start, a, start + gate["wing"]["thickness_m"], b)
    elif row["id"] == "house_1601_prairie":
        blocks = source["attributes"]["frame_house"]["value"]["blocks"]
        rectangles = {b["id"]: b["rect_uv"] for b in blocks if b["id"] != "main"}
    else:
        # Draft wings and attached ranges have separate wall lines.
        plan = source["attributes"]["draft_plan"]["value"]
        if plan.get("skew_per_m"):
            raise ValueError(f"{row['id']}: expected rectangular wings")
        rectangles = {p["id"]: p["rect"] for p in plan["parts"] if p["role"] in ("wing", "range", "bay")}
    if list(rectangles) != row["occupied_parts"]:
        raise ValueError(f"{row['id']}: review the occupied wings")
    footprint["additional_polygons"] = []
    for key, (a, b, c, d) in rectangles.items():
        footprint["additional_polygons"].append({
            "id": key, "polygon": [[a, b], [c, b], [c, d], [a, d]], **common,
            "note": "Solid part of the reconstructed estate outside its main outline.",
        })
    return footprint


def period_models(scene, records, sources, resolve, build, root: Path):
    """Return compact contextual geometry separately from the four dated sidecars."""
    if scene["id"] != VISIT or not scene.get("structure_ids"):
        return {}
    data = root / "data"
    study = json.loads((data / "traces/fairgrounds/1893/prairie-models.json").read_text(encoding="utf-8"))
    home = json.loads((data / "scenes/1904.json").read_text(encoding="utf-8"))
    if not (scene["target_date"] == study["date"] == TARGET.isoformat()
            and home["id"] == study["source_scene"] == "1904"
            and home["target_date"] == SOURCE.isoformat()):
        raise ValueError("Prairie model review is for a different pair of dates")

    timeline = json.loads((data / "traces/structure_lifetimes.json").read_text(encoding="utf-8"))
    history = {h["id"]: h for h in timeline["houses"]}
    addresses = {str(h["address"]): h["id"] for h in timeline["houses"]}
    seen = set(scene["structure_ids"])
    if seen != {h["id"] for h in history.values() if h["july_1893"] == "asset"}:
        raise ValueError("Review the dated Prairie Avenue selection")
    by_id = {r["id"]: r for r in records}
    assets = json.loads((root / "assets/manifest.json").read_text(encoding="utf-8"))["assets"]
    used_addresses = set()
    models, references = [], {}
    for row in study["models"]:
        sid, address = row["id"], row["address"]
        if sid in seen or sid not in by_id or address in used_addresses or addresses.get(address, sid) != sid:
            raise ValueError(f"{sid}: repeated or unknown model or address")
        seen.add(sid)
        used_addresses.add(address)
        record = by_id[sid]
        review_site(row, record, history.get(sid))
        phase = resolve(record, SOURCE)
        # Normally a matching July phase belongs among the dated sidecars.
        # The palm house needs a different placement in this reconstruction.
        # The 1893 guide independently dates that same wing to 1892.
        july = resolve(record, TARGET)
        if sid == "pullman_house_1729_prairie_conservatory":
            if (not july or july != phase or "rand_mcnally_1893_guide_prairie_avenue_text" not in row["source_ids"]
                    or "pullman_house_1729_prairie" not in seen or "north_offset_m" not in row):
                raise ValueError(f"{sid}: review the dated palm house and its placement")
        elif july:
            raise ValueError(f"{sid}: review the existing July phase")
        if not phase or phase["id"] != row["phase"] or phase.get("drawn_by"):
            raise ValueError(f"{sid}: review the source and target phases")
        ids = row["source_ids"]
        if (not row["note"].strip() or not all(key in sources for key in ids)
                or not any(period_evidence(sources[key]) for key in ids)):
            raise ValueError(f"{sid}: missing period evidence")

        # Use the regular compiler for the datum and local rotation, then
        # take only the geometry. The later phase keeps its own date range,
        # occupants, attributes, aliases and alternate versions.
        source = build(record, phase)
        asset = source["asset"]
        master = assets.get(f"{sid}__{phase['id']}.glb", {})
        if (asset != f"gltf/{sid}__{phase['id']}.glb" or master.get("structure_id") != sid
                or master.get("phase_id") != phase["id"] or not (root / "assets" / asset).is_file()):
            raise ValueError(f"{sid}: missing or mismatched exterior")
        if source["placement"].get("placement_provisional") or not source["footprint"]["polygon"]:
            raise ValueError(f"{sid}: unlocated exterior")
        placement = {k: source["placement"][k] for k in
                     ("local_e", "local_n", "rotation_deg", "vertical_anchor", "walk_surface_m")}
        if row.get("face_yard"):
            # The west stoop of the 1904 draft intersects 2133 Indiana.
            # Turn about the centre of this rectangle, preserving all four walls.
            polygon = source["footprint"]["polygon"]
            if (sid != "house_212_e22nd" or phase["id"] != "draft_1904"
                    or "north_offset_m" in row or not row.get("placement_note", "").strip()
                    or polygon != [[0, 0], [9.99, 0], [9.99, 17.89], [0, 17.89]]):
                raise ValueError(f"{sid}: review the yard entrance")
            u, v = polygon[2]
            angle = math.radians(placement["rotation_deg"])
            c, s = math.cos(angle), math.sin(angle)
            placement["local_e"] = round(placement["local_e"] + u*c + v*s, 6)
            placement["local_n"] = round(placement["local_n"] - u*s + v*c, 6)
            placement["rotation_deg"] = round(placement["rotation_deg"] - 180, 3)
            placement["position_note"] = row["placement_note"]
        if "north_offset_m" in row:
            placement["local_n"] = round(placement["local_n"] + row["north_offset_m"], 3)
            placement["position_note"] = row["placement_note"]
        if "east_offset_m" in row:
            placement["local_e"] = round(placement["local_e"] + row["east_offset_m"], 3)
            placement["position_note"] = row["placement_note"]
        name = address + " Prairie Avenue" if address.isdigit() else address
        models.append({
            "id": sid, "name": name, "phase": "reconstructed_1893", "asset": asset,
            "scene": VISIT, "target_date": scene["target_date"],
            "model_reuse": {"scene": home["id"], "phase": phase["id"], "address": address},
            "archetype": record["archetype"], "placement": placement,
            "footprint": model_footprint(row, source),
            "grade": {"value": "reconstructed",
                      "why": "Period evidence places the frontage. The 1904 exterior estimates its appearance in 1893."},
            "history": row["note"], "attributes": {}, "residents": [], "citation_ids": ids,
        })
        for key in ids:
            item = sources[key]
            references[key] = {"source_id": key, "citation": item["citation"], "url": item.get("url")}
    return {"context_models": models, "model_sources": references}
