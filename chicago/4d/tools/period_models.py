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
    if not -1.5 <= offset <= 1.5 or (offset and not row.get("placement_note", "").strip()):
        raise ValueError(f"{sid}: review the frontage adjustment")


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
        if (not phase or phase["id"] != row["phase"] or phase.get("drawn_by")
                or resolve(record, TARGET)):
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
        name = address + " Prairie Avenue" if address.isdigit() else address
        models.append({
            "id": sid, "name": name, "phase": "reconstructed_1893", "asset": asset,
            "scene": VISIT, "target_date": scene["target_date"],
            "model_reuse": {"scene": home["id"], "phase": phase["id"], "address": address},
            "archetype": record["archetype"], "placement": placement,
            "footprint": {"polygon": source["footprint"]["polygon"],
                          "confidence": "reconstructed", "sources": ids},
            "grade": {"value": "reconstructed",
                      "why": "Period evidence places the frontage. The 1904 exterior estimates its appearance in 1893."},
            "history": row["note"], "attributes": {}, "residents": [], "citation_ids": ids,
        })
        for key in ids:
            item = sources[key]
            references[key] = {"source_id": key, "citation": item["citation"], "url": item.get("url")}
    return {"context_models": models, "model_sources": references}
