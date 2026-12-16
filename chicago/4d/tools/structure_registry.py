#!/usr/bin/env python3
"""T-4270. An inventory of the dated, named structure records and their reusable assets.

    python3 tools/structure_registry.py
    python3 tools/structure_registry.py --date 1893-07-01 --bounds 1000 -4000 1700 -2200 --eligible-only
    python3 tools/structure_registry.py --scene 1933 --id glessner_house
    python3 tools/structure_registry.py --scene 1893_downtown --sites --id pullman_house_1729_prairie

A date query proposes candidates. Only an explicit scene query applies that
scene's membership and version choices. Neither operation edits a scene.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import math
import re
from collections import defaultdict
from pathlib import Path

import structure_versions
from common import versions
from common.phases import drawn_by_another_layer
from fire_1871 import inside
from scene_selection import structure_is_selected
from town_year import touches_year
from validate import CONFIDENCE, built_years

ROOT = structure_versions.ROOT



def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def _date(value):
    if type(value) is dt.date:
        return value
    if isinstance(value, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        return dt.date.fromisoformat(value)
    raise ValueError(f"expected YYYY-MM-DD, got {value!r}")


def _finite(value):
    return type(value) in (int, float) and math.isfinite(value)


def _range_ok(span):
    try:
        return _date(span["from"]) <= _date(span["to"])
    except (KeyError, TypeError, ValueError):
        return False


def _fire(fire, sid, e, n):
    """Keep recorded damage apart from an inferred risk by location."""
    entry = fire["structures"].get(sid, {})
    fate = entry.get("fate")
    if sid in fire["survivors"]:
        fate = "survives" if fate in (None, "survives") else "conflict"
    zone = next((z for z in fire["zones"] if inside(e, n, z["local"])), None)
    if not zone and not fate:
        return None
    # The National Elevator is inside the Saturday perimeter but has
    # a named Great Fire observation. A location cannot override the pin.
    start = fire["start"] if entry.get("burning_by") else (zone or {}).get("burnt_at", fire["start"])
    return {"fate": fate, "note": entry.get("note"), "zone": zone and zone["id"],
            "start": start, "end": fire["end"], "burning_by": entry.get("burning_by")}


def _asset(row, manifest, web, version_assets):
    """Match the sidecar's exact asset and both bake receipts. Never read the mesh."""
    sid, pid, label = row["id"], row["phase"], row["version"]
    if row["drawn_by"] or not pid:
        return None, False
    key = versions.asset_key(sid, label, pid) if label else f"{sid}__{pid}.glb"
    entry = (version_assets if label else manifest).get(key) or {}
    master = entry.get("web_master_sha256") if label else web.get(key)
    matches = (entry.get("structure_id") == sid and entry.get("phase_id") == pid
               and entry.get("version_label") == label and entry.get("archetype") == row["archetype"]
               and all(isinstance(v, str) and re.fullmatch("[0-9a-f]{64}", v)
                       for v in (entry.get("inputs_sha256"), master)))
    return "gltf/" + key, matches


def build_registry(root=ROOT):
    """Generate a JSON-compatible snapshot in stable id, version and phase order."""
    root = Path(root)
    data = root / "data"
    datum = read(data / "datum.json")
    if datum.get("verified") is not True:
        raise ValueError("structure registry needs a verified datum")
    fire = read(data / "fire/1871.json")
    lost = read(data / "jaunts/_names/demolished.json")["houses"]
    manifest = read(root / "assets/manifest.json")["assets"]
    web = read(root / "assets/manifest.web.json")["masters"]
    alternates = versions.read_manifest(root)["assets"]
    scenes = {p.stem: read(p) for p in sorted((data / "scenes").glob("*.json"))}
    scene_dates = {sid: _date(scene["target_date"]) for sid, scene in scenes.items()}
    records = {}
    scene_years = sorted({day.year for day in scene_dates.values()})
    for path in sorted((data / "structures").glob("*.json")):
        records[path.stem, ""] = read(path)
    for alt in versions.load_versions(root):
        records[alt["id"], alt["label"]] = alt["record"]

    rows = []
    for (sid, label), record in sorted(records.items()):
        tag = record.get("version") or {}
        if record.get("id") != sid or tag.get("label", "") != label or (sid, "") not in records:
            raise ValueError(f"structure identity mismatch for {sid} {label}")
        canonical = records[sid, ""]
        phases = record.get("phases") or []
        # Preserve even an empty or malformed history for inspection.
        invalid = not phases or any(not _range_ok(p.get("documented_range")) for p in phases)
        selected = defaultdict(list)
        if not invalid:
            for scene_id, scene in scenes.items():
                if not structure_is_selected(scene, sid):
                    continue
                if scene.get("structure_versions", {}).get(sid, "") != label:
                    continue
                # The compiler aborts for overlapping phases. An inventory must
                # still show both records, with neither eligible on that day.
                target = scene_dates[scene_id]
                if sum(_date(p["documented_range"]["from"]) <= target <= _date(p["documented_range"]["to"])
                       for p in phases) > 1:
                    continue
                phase = structure_versions.resolve_phase(record, target)
                if phase:
                    selected[phase["id"]].append(scene_id)
        for phase in sorted(phases or [{}], key=lambda p: p.get("id") or ""):
            pos = phase.get("position") or {}
            e, n = pos.get("utm_e"), pos.get("utm_n")
            if _finite(e) and _finite(n):
                e = round(e - datum["origin_utm_e"], 3)
                n = round(n - datum["origin_utm_n"], 3)
            else:
                e = n = None
            span = phase.get("documented_range") or {}
            # Calendar ledgers count even a phase that misses the scene's day.
            ledgers = [year for year in scene_years if touches_year({"phases": [phase]}, year)]
            exposure = None
            if e is not None and _range_ok(span) and span["from"] <= fire["end"][:10] and span["to"] >= fire["start"][:10]:
                exposure = _fire(fire, sid, e, n)
            row = {
                "id": sid, "phase": phase.get("id"), "name": record["name"],
                "archetype": record["archetype"], "version": label or None,
                "test_fixture": bool(tag.get("test_fixture")),
                "record": (versions.record_path(sid, label, root).relative_to(root).as_posix()
                           if label else f"data/structures/{sid}.json"),
                "documented_range": span, "built": canonical.get("built"),
                "present_status": canonical.get("present_status"),
                "demolition": lost.get(sid), "change_note": phase.get("change_note"),
                "review_required": bool(record.get("review_required")),
                "part_of": (record.get("part_of") or {}).get("value"),
                "reconstruction": (record.get("reconstruction") or {}).get("status"),
                "local_e": e, "local_n": n, "rotation_deg": pos.get("rotation_deg", 0),
                "position_confidence": pos.get("confidence"),
                "position_sources": pos.get("sources", []),
                "fire_1871": exposure, "inventory_years": ledgers,
                "drawn_by": phase.get("drawn_by") if drawn_by_another_layer(phase) else None,
                "selected_scenes": selected[phase.get("id")], "invalid_history": invalid,
            }
            row["asset"], row["asset_registered"] = _asset(row, manifest, web, alternates)
            if not row["asset_registered"]:
                row["asset"] = None
            rows.append(row)
    return {"schema_version": 1, "scenes": {s: d.isoformat() for s, d in scene_dates.items()},
            "phases": rows}


def _reason(row, day, bounds, covering, scene, chosen):
    """Return a single primary exclusion. Evidence stays on excluded rows."""
    sid, label = row["id"], row["version"]
    span = row["documented_range"]
    if row["test_fixture"]:
        return "test_fixture"
    if scene is not None and scene not in row["selected_scenes"]:
        return "not_in_scene"
    if scene is None and chosen.get(sid) != label:
        return "version_not_selected"
    if row["invalid_history"] or not _range_ok(span) or not row["phase"]:
        return "unknown_range"
    if len(covering[sid, label]) > 1:
        return "overlapping_phases"
    if day < _date(span["from"]):
        return "before_phase"
    # A year or decade is not an exact demolition day. Avoid the whole
    # uncertain interval. A lost main house dates none of its outbuildings.
    demolition = row["demolition"]
    if demolition is not None:
        year = demolition.get("year", "")
        if not re.fullmatch(r"\d{4}s?", str(year)):
            return "unknown_loss_date"
        if day.year >= int(str(year)[:4]):
            return "demolition_year_or_later"
    fire = row["fire_1871"]
    if fire:
        # A day query is at the start of that local day. The Oct 8 scene
        # starts before the evening fire. Its animations handle that night.
        if day > _date(fire["start"][:10]) and fire["fate"] != "survives":
            return "fire_damage" if fire["fate"] in ("roof_burns", "walls_stand", "collapses") else "fire_risk"
    if day > _date(span["to"]):
        return "phase_ended" if span.get("to_is") == "ended" else "after_phase"
    if label and (len(covering[sid, None]) != 1 or covering[sid, None][0]["invalid_history"]
                  or covering[sid, None][0]["drawn_by"]):
        return "no_unique_canonical_phase"
    if (span.get("confidence") not in CONFIDENCE or not (span.get("sources") or span.get("note"))
            or span.get("from_is") not in (None, "began", "seen")
            or span.get("to_is") not in (None, "ended", "seen")):
        return "unknown_date_evidence"
    if (span["confidence"] == "reconstructed" or row["reconstruction"]) and day.year not in row["scene_years"]:
        return "reconstruction_other_year"
    if row["built"] is not None:
        block = row["built"]
        years = built_years(block.get("value")) if isinstance(block, dict) else []
        if not years or not all(1 <= y <= 9999 for y in years):
            return "unknown_build_date"
        if day.year < min(years):
            return "before_construction"
        if day.year < max(years):
            return "ambiguous_construction"
        if block.get("confidence") == "reconstructed" and day.year not in row["scene_years"]:
            return "reconstruction_other_year"
        if (day.year == max(years) and span["from"].endswith("-01-01")
                and span.get("from_is") != "seen"
                and not (span.get("from_is") == "began" and span["confidence"] == "attested")):
            return "unknown_start_day"
    if row["drawn_by"]:
        return "another_layer"
    if not row["asset_registered"] or not row["asset"]:
        return "unregistered_asset"
    e, n = row["local_e"], row["local_n"]
    if not all(map(_finite, (e, n, row["rotation_deg"]))) or row["position_confidence"] not in CONFIDENCE:
        return "unknown_position"
    if bounds and not (bounds[0] <= e <= bounds[2] and bounds[1] <= n <= bounds[3]):
        return "outside_bounds"
    return None


def select(registry, target, bounds=None, versions=None, *, scene=None):
    """One decision per phase. Bounds include local EN reference points on the edges."""
    day = _date(target)
    if bounds is not None:
        if (len(bounds) != 4 or not all(map(_finite, bounds))
                or bounds[0] > bounds[2] or bounds[1] > bounds[3]):
            raise ValueError("expected ordered finite west, south, east, north bounds")
    if scene is not None and (versions is not None or registry["scenes"].get(scene) != day.isoformat()):
        raise ValueError("use the scene's target date and its own version choices")
    phases = registry["phases"]
    if versions is not None:
        choices = {(row["id"], row["version"]) for row in phases if row["version"]}
        if not isinstance(versions, dict) or any(not isinstance(label, str) or (sid, label) not in choices
                                                for sid, label in versions.items()):
            raise ValueError("expected a mapping of structure ids to existing version labels")
    covering = defaultdict(list)
    for row in phases:
        span = row["documented_range"]
        if _range_ok(span) and _date(span["from"]) <= day <= _date(span["to"]):
            covering[row["id"], row["version"]].append(row)
    results = []
    for row in phases:
        years = sorted({int(registry["scenes"][s][:4]) for s in row["selected_scenes"]})
        result = {**row, "scene_years": years}
        reason = _reason(result, day, bounds, covering, scene, versions or {})
        result.update(eligible=reason is None, reason=reason)
        results.append(result)
    return results


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--date", type=_date, help="test reuse at the start of this local day")
    source.add_argument("--scene", help="use this scene's date, membership and selected versions")
    parser.add_argument("--bounds", type=float, nargs=4, metavar=("WEST", "SOUTH", "EAST", "NORTH"))
    parser.add_argument("--id", dest="sid", help="inspect this structure including its other phases")
    parser.add_argument("--eligible-only", action="store_true", help="omit excluded rows from a query")
    parser.add_argument("--sites", action="store_true", help="group by ID with dated reviews and compiled placements")
    args = parser.parse_args(argv)
    registry = build_registry()
    rows = registry["phases"]
    target = args.date
    if args.scene is not None:
        if args.scene not in registry["scenes"]:
            parser.error(f"unknown scene {args.scene!r}")
        target = _date(registry["scenes"][args.scene])
    if target:
        try:
            rows = select(registry, target, args.bounds, scene=args.scene)
        except ValueError as error:
            parser.error(str(error))
        registry["query"] = {"date": target.isoformat(), "scene": args.scene, "bounds": args.bounds}
    elif args.bounds or args.eligible_only or args.sites:
        parser.error("--bounds, --sites and --eligible-only need --date or --scene")
    if args.sid is not None:
        rows = [row for row in rows if row["id"] == args.sid]
        if not rows:
            parser.error(f"unknown structure {args.sid!r}")
    if args.eligible_only:
        rows = [row for row in rows if row["eligible"]]
    if args.sites:
        from cross_year_sites import sites
        scenes = registry["scenes"] if args.scene is None else {args.scene: target.isoformat()}
        registry = {"query": registry["query"], "sites": sites(rows, target, scenes)}
    else:
        registry["phases"] = rows
    print(json.dumps(registry, ensure_ascii=False, indent=2, allow_nan=False))


if __name__ == "__main__":
    main()
