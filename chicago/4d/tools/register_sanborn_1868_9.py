#!/usr/bin/env python3
"""T-4060/T-4181: register the 1868-9 Sanborn sheets in the project datum, and keep the sheet ledger.

    python3 tools/register_sanborn_1868_9.py              write registration.json, ledger.json (and readings.json)
    python3 tools/register_sanborn_1868_9.py --check      verify the committed outputs re-derive
    python3 tools/register_sanborn_1868_9.py --self-test  fit, refuse and match on made-up sheets

The dated readings are data/traces/sanborn_1868_9/inputs.json: per sheet, street crossings
picked on the 2000-px IIIF rendering and the footprints read off it. World targets are not
typed: each is the crossing of the same two named streets in the 1871 scene's own street
geometry: either the plan's arterials (data/context/1871/plan.json, `target` = two plan ids, T-4060)
or, since T-4181, any two streets the 1871 town draws by name (data/context/1871.json streets,
`drawn` = two names, or lists of names for one street lettered differently along its length,
as South Canal / North Canal). A sheet may be cut into areas (insets, strips, specials), each
fitted on its own. Each sheet or area with enough controls gets one similarity
fit (as tools/register_century_progress_1933.py fits the 1933 Sanborn), its RMS and
per-point residuals in metres. A sheet is used only while the atlas's source record clears
its rights for geometry. Readings are projected and keyed to the 1871 structure whose
placement falls inside them, into readings.json, which is written only once a reading exists.
T-4181 adds a leave-one-out residual for every fit control, a cross-sheet check where two
registered sheets picked the same crossing, and ledger.json: one row per printed sheet and the
index, the source (what the sheet is) kept apart from its 1871 interpretation (registration,
trace status).
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import tempfile
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
TRACE_DIR = ROOT / "data/traces/sanborn_1868_9"
INPUT_PATH = TRACE_DIR / "inputs.json"
REGISTRATION_PATH = TRACE_DIR / "registration.json"
READINGS_PATH = TRACE_DIR / "readings.json"
LEDGER_PATH = TRACE_DIR / "ledger.json"
PLAN_PATH = ROOT / "data/context/1871/plan.json"
DRAWN_PATH = ROOT / "data/context/1871.json"
DRAWN_SAME_POINT_M = 3.0
SOURCES_DIR = ROOT / "data/sources"
SIDECARS_1871 = ROOT / "data/sidecars/1871"
CLEARED = {"public_domain", "no_known_restrictions", "cleared"}
SAME_POINT_M = 0.5


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def rights(source):
    """The source record's clearance for tracing geometry, or the reason it is refused."""
    if source.get("rights_status") not in CLEARED:
        return False, f"rights_status {source.get('rights_status')!r} is not cleared"
    if source.get("asset_use") != "geometry":
        return False, f"asset_use {source.get('asset_use')!r} does not permit tracing geometry"
    return True, f"{source['rights_status']}, asset_use geometry"


def segment_crossing(a, b, c, d):
    r = (b[0] - a[0], b[1] - a[1])
    s = (d[0] - c[0], d[1] - c[1])
    den = r[0] * s[1] - r[1] * s[0]
    if abs(den) < 1e-12:
        return None
    t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den
    u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den
    if -1e-9 <= t <= 1 + 1e-9 and -1e-9 <= u <= 1 + 1e-9:
        return (a[0] + t * r[0], a[1] + t * r[1])
    return None


def crossing(first, second):
    """The one crossing of two polylines; None when they miss or cross more than once."""
    found = []
    for a, b in zip(first, first[1:]):
        for c, d in zip(second, second[1:]):
            point = segment_crossing(a, b, c, d)
            if point and not any(math.dist(point, q) <= SAME_POINT_M for q in found):
                found.append(point)
    return found[0] if len(found) == 1 else None


def drawn_streets(document):
    """Named 1871 street segments, name -> [(a, b)], from the town's emitted street list."""
    named = {}
    for segment in document.get("streets", []):
        if segment.get("name"):
            named.setdefault(segment["name"], []).append((segment["a"], segment["b"]))
    return named


def drawn_crossing(drawn, first, second):
    """The one crossing of two drawn streets (each a name or a list of names for one street);
    None when they miss or cross at points more than DRAWN_SAME_POINT_M apart (a jog)."""
    found = []
    for name_a in first if isinstance(first, list) else [first]:
        for name_b in second if isinstance(second, list) else [second]:
            for a, b in drawn.get(name_a, ()):
                for c, d in drawn.get(name_b, ()):
                    point = segment_crossing(a, b, c, d)
                    if point and not any(math.dist(point, q) <= DRAWN_SAME_POINT_M for q in found):
                        found.append(point)
    return found[0] if len(found) == 1 else None


def street_targets(inputs, plan):
    streets = {s["id"]: s["points"] for s in plan["streets"]}
    spec = inputs["targets"]
    table = {}
    for ns in spec["north_south"]:
        for ew in spec["east_west"]:
            if ns not in streets or ew not in streets:
                raise ValueError(f"Street not in the 1871 plan: {ns if ns not in streets else ew}")
            point = crossing(streets[ns], streets[ew])
            if point:
                table[f"{ns}__{ew}"] = round_point(point)
    return table


def target_of(control, plan_streets, drawn=None):
    if "drawn" in control:
        first, second = control["drawn"]
        for name in (first if isinstance(first, list) else [first]) + (second if isinstance(second, list) else [second]):
            if drawn is None or name not in drawn:
                raise ValueError(f"Control {control['id']} names a street the 1871 town does not draw: {name}")
        point = drawn_crossing(drawn, first, second)
        if point is None:
            raise ValueError(f"Control {control['id']}: {first} and {second} do not cross once in the 1871 town's streets")
        return point
    ns, ew = control["target"]
    if ns not in plan_streets or ew not in plan_streets:
        raise ValueError(f"Control {control['id']} names a street not in the 1871 plan")
    point = crossing(plan_streets[ns], plan_streets[ew])
    if point is None:
        raise ValueError(f"Control {control['id']}: {ns} and {ew} do not cross once in the 1871 plan")
    return point


def similarity_rows(x, y):
    # A reflection because raster y goes down and project north goes up (as in 1933).
    return ((x, -y, 1, 0), (-y, -x, 0, 1))


def fit_similarity(pairs):
    rows, values = [], []
    for (x, y), (e, n) in pairs:
        rows.extend(similarity_rows(x, y))
        values.extend((e, n))
    solution, _, rank, _ = np.linalg.lstsq(np.array(rows, float), np.array(values, float), rcond=None)
    if rank != 4:
        raise ValueError("Controls do not determine a similarity")
    a, b, c, f = map(float, solution)
    return a, b, c, f


def apply(coefficients, pixel):
    a, b, c, f = coefficients
    x, y = pixel
    return (a * x - b * y + c, -b * x - a * y + f)


def control_streets(control):
    return control["drawn"] if "drawn" in control else control["target"]


def spread_ratio(points):
    """Minor over major axis of the controls' spread: 0 when they lie in one line."""
    pts = np.array(points, float)
    if len(pts) < 3:
        return 0.0
    values = np.linalg.svd(pts - pts.mean(0), compute_uv=False)
    return float(values[1] / values[0]) if values[0] > 0 else 0.0


def register_sheet(sheet, plan, fit_spec, rms_limit, drawn=None):
    streets = {s["id"]: s["points"] for s in plan["streets"]}
    fits = [c for c in sheet["controls"] if c.get("role", "fit") == "fit"]
    checks = [c for c in sheet["controls"] if c.get("role") == "check"]
    if len(fits) < fit_spec["min_fit_controls"]:
        return None, f"{len(fits)} fit controls; a fit needs {fit_spec['min_fit_controls']}"
    coefficients = fit_similarity([(c["pixel"], target_of(c, streets, drawn)) for c in fits])
    a, b, c, f = coefficients
    scale = math.hypot(a, b)
    low, high = fit_spec["expected_m_per_px"]
    if not low <= scale <= high:
        raise ValueError(f"Sheet {sheet['sheet']}: scale {scale:.4f} m/px outside {low}-{high}")

    def residuals(controls):
        out = []
        for control in controls:
            fitted, target = apply(coefficients, control["pixel"]), target_of(control, streets, drawn)
            out.append({
                "id": control["id"], "streets": control_streets(control), "pixel": control["pixel"],
                "what": control.get("what", ""), "fitted_en_m": round_point(fitted),
                "target_en_m": round_point(target), "residual_m": round(math.dist(fitted, target), 2),
            })
        return out

    fit_points, check_points = residuals(fits), residuals(checks)
    rms = math.sqrt(sum(p["residual_m"] ** 2 for p in fit_points) / len(fit_points))
    if rms > rms_limit:
        raise ValueError(f"Sheet {sheet['sheet']}: fit RMS {rms:.2f} m exceeds {rms_limit} m")
    fit = {
        "model": "similarity",
        "formula": "local_e = a*px + b*py + c; local_n = d*px + e*py + f; px,py on the 2000-px rendering",
        "coefficients": {"a": round(a, 10), "b": round(-b, 10), "c": round(c, 6),
                         "d": round(-b, 10), "e": round(-a, 10), "f": round(f, 6)},
        "scale_m_per_px": round(scale, 8),
        "rotation_deg": round(math.degrees(math.atan2(-b, a)), 3),
        "fit_controls": len(fit_points),
        "rms_m": round(rms, 2),
        "max_residual_m": max(p["residual_m"] for p in fit_points),
        "residuals": fit_points,
        "checks": check_points,
    }
    if check_points:
        fit["check_rms_m"] = round(math.sqrt(math.fsum(p["residual_m"] ** 2 for p in check_points) / len(check_points)), 2)
    if any("drawn" in c for c in fits):
        # T-4181: a held-out residual for every fit control (refit without it) and the spread of
        # the controls, so a fit from one line of crossings (a strip) says so.
        loo = []
        for i, control in enumerate(fits):
            rest = [(c["pixel"], target_of(c, streets, drawn)) for j, c in enumerate(fits) if j != i]
            refit = fit_similarity(rest)
            loo.append(round(math.dist(apply(refit, control["pixel"]), target_of(control, streets, drawn)), 2))
        fit["held_out_m"] = loo
        fit["held_out_rms_m"] = round(math.sqrt(math.fsum(v * v for v in loo) / len(loo)), 2)
        ratio = spread_ratio([c["pixel"] for c in fits])
        fit["control_spread"] = round(ratio, 3)
        fit["control_geometry"] = "one line (a strip: across-street positions rest on the line's direction)" if ratio < 0.05 else "spread"
    return fit, None


def inside(point, ring):
    e, n = point
    hits = 0
    for a, b in zip(ring, ring[1:] + ring[:1]):
        if (a[1] > n) != (b[1] > n) and e < a[0] + (n - a[1]) * (b[0] - a[0]) / (b[1] - a[1]):
            hits += 1
    return hits % 2 == 1


def structures_1871(directory):
    found = []
    for path in sorted(Path(directory).glob("*.json")):
        record = read_json(path)
        if isinstance(record, dict) and isinstance(record.get("placement"), dict) and record.get("id"):
            place = record["placement"]
            if "local_e" in place and "local_n" in place:
                found.append((record["id"], (place["local_e"], place["local_n"])))
    return found


def project_readings(sheet, fit, structures, source_id):
    out = []
    for reading in sheet["readings"]:
        if len(reading["pixel_polygon"]) < 3:
            raise ValueError(f"Reading {reading['id']} has fewer than three corners")
        polygon = [round_point(apply(_coeffs(fit), p)) for p in reading["pixel_polygon"]]
        matches = [sid for sid, point in structures if inside(point, polygon)]
        out.append({
            "id": reading["id"], "sheet": sheet["sheet"], "structures_1871": matches,
            "polygon_local_en_m": polygon,
            "use": reading["use"], "use_label": reading.get("use_label", ""),
            "storeys": reading.get("storeys"), "construction": reading.get("construction"),
            "lettering": reading.get("lettering", ""), "note": reading.get("note", ""),
            "grade": "inferred", "describes": "1868-1869", "sources": [source_id],
        })
    return out


def _coeffs(fit):
    k = fit["coefficients"]
    return (k["a"], -k["b"], k["c"], k["f"])


def register_part(part, label, plan, inputs, rms_limit, structures, drawn, readings):
    """Fit one sheet or one area of a sheet; returns its registration fields."""
    fit, reason = register_sheet(part, plan, inputs["fit"], rms_limit, drawn)
    if fit is None:
        if part.get("readings"):
            raise ValueError(f"{label} has readings but no fit ({reason})")
        if part.get("status") == "not_fetched":
            reason = f"image not fetched (see access); {reason}"
        if part.get("why_not_registered"):
            reason = f"{reason}: {part['why_not_registered']}"
        return {"registered": False, "reason": reason}
    projected = project_readings(part, fit, structures, inputs["map_source"])
    readings.extend(projected)
    if part.get("why_not_registered"):
        raise ValueError(f"{label} is fitted but also says why it is not registered")
    if part.get("control_method"):
        fit["control_method"] = part["control_method"]
    if part.get("note"):
        fit["note"] = part["note"]
    return {"registered": True, "fit": fit, "footprints_read": len(projected),
            "footprints_matched": sum(1 for r in projected if r["structures_1871"])}


def build(inputs, plan, source, structures, drawn=None):
    cleared, why = rights(source)
    rms_limit = plan["map_control"]["registration_planning_allowance_m"]
    sheets, readings = [], []
    for sheet in inputs["sheets"]:
        row = {"sheet": sheet["sheet"], "canvas": sheet["canvas"], "covers": sheet["covers"],
               "rights": why, "status": sheet["status"]}
        if "pin" in sheet:
            row["pin"] = sheet["pin"]
        parts = sheet.get("areas")
        if not cleared:
            if any(p.get("controls") or p.get("readings") for p in (parts or [sheet])):
                raise ValueError(f"Sheet {sheet['sheet']} is read although its rights are not cleared: {why}")
            row.update(registered=False, reason=f"not used: {why}")
        elif parts is None:
            row.update(register_part(sheet, f"Sheet {sheet['sheet']}", plan, inputs, rms_limit, structures, drawn, readings))
        else:
            if sheet.get("controls") or sheet.get("readings"):
                raise ValueError(f"Sheet {sheet['sheet']} has areas and also sheet-wide controls or readings")
            areas = []
            for part in parts:
                result = register_part({**part, "sheet": sheet["sheet"], "status": sheet["status"]},
                                       f"Sheet {sheet['sheet']} area {part['area']}", plan, inputs, rms_limit,
                                       structures, drawn, readings)
                areas.append({"area": part["area"], "covers": part["covers"], **result})
            row["registered"] = any(a["registered"] for a in areas)
            if not row["registered"]:
                row["reason"] = "no area of the sheet has a fit; each area says why"
            row["areas"] = areas
        sheets.append(row)
    registered = [s for s in sheets if s["registered"]]
    fitted = [p for s in sheets for p in (s.get("areas") or [s]) if p.get("registered")]
    registration = {
        "source_id": inputs["map_source"],
        "describes": inputs["describes"],
        "coordinate_system": "local_enu_m",
        "origin_utm": plan["origin_utm"],
        "target_geometry": inputs["targets"]["geometry"],
        "rms_limit_m": rms_limit,
        "access": inputs["access"],
        "summary": {
            "sheets_in_scope": len(sheets), "sheets_registered": len(registered),
            "areas_registered": len(fitted),
            "fit_controls": sum(p["fit"]["fit_controls"] for p in fitted),
            "footprints_read": len(readings),
            "footprints_matched": sum(1 for r in readings if r["structures_1871"]),
        },
        "sheets": sheets,
        "cross_sheet_checks": cross_sheet_checks(sheets),
        "street_targets_en_m": street_targets(inputs, plan),
    }
    readings_doc = None
    if readings:
        readings_doc = {
            "source_id": inputs["map_source"], "describes": inputs["describes"], "scene": "1871",
            "coordinate_system": "local_enu_m",
            "note": "Footprints read off the registered 1868-9 Sanborn sheets, keyed to the 1871 structure whose placement falls inside each. Inferred for 1871: the survey is two to three years older than the scene.",
            "footprints": readings,
        }
    return registration, readings_doc


def cross_sheet_checks(sheets):
    """Where two registered sheets picked the same crossing, how far apart their fits put it."""
    seen = {}
    for sheet in sheets:
        for part in sheet.get("areas") or [sheet]:
            if not part.get("registered"):
                continue
            for point in part["fit"]["residuals"] + part["fit"]["checks"]:
                key = json.dumps(sorted(json.dumps(v) for v in point["streets"]))
                seen.setdefault(key, []).append((sheet["sheet"], part.get("area"), point))
    out = []
    for key, hits in sorted(seen.items()):
        for i, (sheet_a, area_a, a) in enumerate(hits):
            for sheet_b, area_b, b in hits[i + 1:]:
                if sheet_a != sheet_b:
                    out.append({"streets": a["streets"], "sheets": [sheet_a, sheet_b],
                                "ids": [a["id"], b["id"]],
                                "apart_m": round(math.dist(a["fitted_en_m"], b["fitted_en_m"]), 2)})
    return out


def ledger(inputs, registration):
    """T-4181: one row per printed sheet and the index. `source` is what the sheet is and where it
    came from; `interpretation_1871` is what this project made of it (registration, tracing)."""
    rows = {s["sheet"]: s for s in registration["sheets"]}
    traced = inputs.get("trace_status", {})
    index = inputs["index"]
    out = [{"sheet": "index", "canvas": index["canvas"],
            "source": {"reads": index["reads"], **{k: index["pin"][k] for k in ("canvas_id", "image_service", "full_px")},
                       "fetched": {k: index["pin"][k] for k in ("request", "rendered_px", "rendered_sha256", "rights_read")}},
            "interpretation_1871": {"status": "not a map sheet: read for sheet coverage, key and scale"}}]
    for sheet in inputs["sheets"]:
        row = rows[sheet["sheet"]]
        pin = sheet["pin"]
        parts = row.get("areas") or [row]
        registered = [p for p in parts if p.get("registered")]
        lumber_scale = any(p.get("registered") and p["fit"]["scale_m_per_px"] > 0.4 for p in parts)
        source = {"covers": sheet["covers"],
                  "scale": "smaller than 50 ft to an inch (the lumber districts)" if 20 <= sheet["sheet"] <= 25 or lumber_scale
                           else "50 ft to an inch",
                  "rights": row["rights"],
                  **{k: pin[k] for k in ("canvas_id", "image_service", "full_px")},
                  "fetched": {k: pin[k] for k in ("request", "rendered_px", "rendered_sha256", "rights_read")}}
        if sheet.get("areas"):
            source["areas"] = [{"area": a["area"], "covers": a["covers"]} for a in sheet["areas"]]
        areas = []
        for part in parts:
            entry = {"area": part.get("area", "whole sheet")}
            if part.get("registered"):
                fit = part["fit"]
                entry.update(registered=True, fit_controls=fit["fit_controls"], scale_m_per_px=fit["scale_m_per_px"],
                             rms_m=fit["rms_m"], max_residual_m=fit["max_residual_m"])
                for key in ("held_out_rms_m", "check_rms_m", "control_geometry"):
                    if key in fit:
                        entry[key] = fit[key]
            else:
                entry.update(registered=False, reason=part["reason"])
            areas.append(entry)
        read = row.get("footprints_read", 0) + sum(p.get("footprints_read", 0) for p in row.get("areas", []))
        trace = traced.get(str(sheet["sheet"])) or ("not traced" if not read else f"{read} footprints read")
        status = ("registered" if len(registered) == len(parts) else
                  "partly registered" if registered else "not registered")
        out.append({"sheet": sheet["sheet"], "canvas": sheet["canvas"], "source": source,
                    "interpretation_1871": {"status": status, "areas": areas, "footprints_read": read, "trace": trace}})
    return {"source_id": registration["source_id"], "ticket": "T-4181",
            "note": "One row per printed sheet of the 1868-9 atlas and its index (31 canvases). source: what the sheet shows and the scratch copy it was read from (never committed). interpretation_1871: whether and how well each sheet or area is registered to the 1871 town's drawn streets, and how far it is traced. Written by tools/register_sanborn_1868_9.py from inputs.json and registration.json.",
            "summary": {"sheets": len(inputs["sheets"]),
                        "registered": sum(1 for r in out[1:] if r["interpretation_1871"]["status"] == "registered"),
                        "partly_registered": sum(1 for r in out[1:] if r["interpretation_1871"]["status"] == "partly registered"),
                        "not_registered": sum(1 for r in out[1:] if r["interpretation_1871"]["status"] == "not registered"),
                        "traced": sum(1 for r in out[1:] if r["interpretation_1871"]["footprints_read"])},
            "rows": out}


def round_point(point):
    return [round(float(v), 2) for v in point]


def serialize(document):
    return json.dumps(document, indent=2, ensure_ascii=False) + "\n"


def self_test():
    """Made-up sheets: a known similarity is recovered; uncleared rights and thin control are refused."""
    plan = read_json(PLAN_PATH)
    inputs = read_json(INPUT_PATH)
    streets = {s["id"]: s["points"] for s in plan["streets"]}
    true = (0.28 * math.cos(0.01), 0.28 * math.sin(0.01), 300.0, -60.0)
    a, b, c, f = true
    det = a * a + b * b

    def pixel_of(point):  # invert apply(): [e-c, n-f] = [[a,-b],[-b,-a]] [x,y]
        de, dn = point[0] - c, point[1] - f
        return [(a * de - b * dn) / det, (-b * de - a * dn) / det]

    pairs = [("wells_street", "lake_street"), ("clark_street", "lake_street"), ("wells_street", "madison_street"),
             ("dearborn_street", "madison_street"), ("lasalle_street", "monroe_street"), ("clark_street", "washington_street")]
    jitter = [(1.5, -1.0), (-1.0, 0.5), (0.5, 1.5), (-1.5, -0.5), (1.0, 1.0), (0.0, -1.5)]
    controls = []
    for (ns, ew), (jx, jy) in zip(pairs, jitter):
        px = pixel_of(crossing(streets[ns], streets[ew]))
        controls.append({"id": f"t_{ns}_{ew}", "target": [ns, ew], "pixel": [px[0] + jx, px[1] + jy],
                         "role": "check" if ns == "clark_street" and ew == "washington_street" else "fit"})
    corner = pixel_of((560.0, -520.0))
    reading = {"id": "t_footprint", "use": "S", "storeys": 4, "construction": "brick",
               "pixel_polygon": [[corner[0] - 30, corner[1] - 30], [corner[0] + 30, corner[1] - 30],
                                 [corner[0] + 30, corner[1] + 30], [corner[0] - 30, corner[1] + 30]]}
    sheet = {"sheet": 99, "canvas": 100, "covers": "test", "status": "test", "controls": controls, "readings": [reading]}
    test_inputs = {**inputs, "sheets": [sheet]}
    structures = [("inside_one", (562.0, -518.0)), ("outside_one", (600.0, -560.0))]
    source = {"rights_status": "public_domain", "asset_use": "geometry"}
    registration, readings = build(test_inputs, plan, source, structures)
    fit = registration["sheets"][0]["fit"]
    assert abs(fit["scale_m_per_px"] - 0.28) < 0.002, fit["scale_m_per_px"]
    assert fit["rms_m"] < 1.0 and fit["fit_controls"] == 5 and len(fit["checks"]) == 1, fit["rms_m"]
    assert readings["footprints"][0]["structures_1871"] == ["inside_one"]
    assert readings["footprints"][0]["grade"] == "inferred"
    for bad in ({"rights_status": "check_required", "asset_use": "geometry"},
                {"rights_status": "public_domain", "asset_use": "orientation"}):
        try:
            build(test_inputs, plan, bad, structures)
        except ValueError as error:
            assert "rights are not cleared" in str(error)
        else:
            raise AssertionError("a sheet read without cleared rights was accepted")
    thin = {**sheet, "controls": controls[:3], "readings": []}
    registration, readings = build({**inputs, "sheets": [thin]}, plan, source, structures)
    assert registration["sheets"][0]["registered"] is False and readings is None
    far = [dict(cn, pixel=[cn["pixel"][0] + (400 if i == 0 else 0), cn["pixel"][1]]) for i, cn in enumerate(controls)]
    try:
        build({**inputs, "sheets": [{**sheet, "controls": far, "readings": []}]}, plan, source, structures)
    except ValueError as error:
        assert "exceeds" in str(error)
    else:
        raise AssertionError("a fit beyond the RMS limit was accepted")
    with tempfile.TemporaryDirectory() as tmp:
        assert structures_1871(tmp) == []
    # T-4181: controls on streets the town draws by name, a sheet cut into areas, held-out
    # residuals and the cross-sheet check. Made-up streets: a 100 m grid with one jogged street.
    drawn = {f"NS{i}": [((100.0 * i, -500.0), (100.0 * i, 500.0))] for i in range(4)}
    drawn.update({f"EW{j}": [((-500.0, 100.0 * j), (800.0, 100.0 * j))] for j in range(4)})
    drawn["Jog"] = [((150.0, -500.0), (150.0, 150.0)), ((150.0, 150.0), (160.0, 150.0)), ((160.0, 150.0), (160.0, 500.0)),
                    ((140.0, 90.0), (140.0, 110.0))]
    picks = [(i, j) for i in range(4) for j in range(4) if (i + j) % 2 == 0]
    drawn_controls = [{"id": f"d{i}{j}", "drawn": [f"NS{i}", f"EW{j}"], "pixel": pixel_of((100.0 * i, 100.0 * j)),
                       "role": "check" if (i, j) == (2, 2) else "fit"} for i, j in picks]
    good = {"area": "a", "covers": "test", "controls": drawn_controls, "readings": []}
    thin_area = {"area": "b", "covers": "test", "controls": drawn_controls[:2], "readings": [],
                 "why_not_registered": "two crossings"}
    two = {"sheet": 98, "canvas": 99, "covers": "test", "status": "test", "areas": [good, thin_area]}
    one = {**sheet, "controls": controls + [{"id": "t_shared", "drawn": ["NS1", "EW1"], "role": "check",
                                             "pixel": pixel_of((100.0, 100.0))}]}
    registration, _ = build({**inputs, "sheets": [two, one]}, plan, source, structures, drawn)
    area = registration["sheets"][0]["areas"][0]
    assert area["registered"] and abs(area["fit"]["scale_m_per_px"] - 0.28) < 1e-6, area
    assert area["fit"]["held_out_rms_m"] < 0.01 and area["fit"]["control_geometry"] == "spread", area["fit"]
    assert registration["sheets"][0]["areas"][1]["registered"] is False
    assert registration["sheets"][0]["registered"] is True and registration["summary"]["areas_registered"] == 2
    shared = [c for c in registration["cross_sheet_checks"] if c["streets"] == ["NS1", "EW1"]]
    assert shared and shared[0]["sheets"] == [98, 99] and shared[0]["apart_m"] < 1.0, registration["cross_sheet_checks"]
    line = {"area": "c", "covers": "test", "readings": [],
            "controls": [{"id": f"l{i}", "drawn": [f"NS{i}", "EW1"], "pixel": pixel_of((100.0 * i, 100.0))} for i in range(4)]}
    registration, _ = build({**inputs, "sheets": [{**two, "areas": [line]}]}, plan, source, structures, drawn)
    assert registration["sheets"][0]["areas"][0]["fit"]["control_geometry"].startswith("one line")
    for bad, why in (({"id": "x", "drawn": ["NS1", "Nowhere"], "pixel": [0, 0]}, "does not draw"),
                     ({"id": "x", "drawn": ["Jog", "EW1"], "pixel": [0, 0]}, "do not cross once")):
        try:
            build({**inputs, "sheets": [{**two, "areas": [{**good, "controls": drawn_controls + [bad]}]}]},
                  plan, source, structures, drawn)
        except ValueError as error:
            assert why in str(error), error
        else:
            raise AssertionError(f"a control was accepted although {why}")
    print("Sanborn 1868-9 registration self-test OK · similarity recovered at 0.28 m/px · "
          "uncleared rights, thin control and a bad pick refused · footprint keyed to its structure · "
          "drawn-street controls, areas, held-out residuals, one-line strips and cross-sheet checks")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--check", action="store_true", help="verify the committed outputs without writing")
    parser.add_argument("--self-test", action="store_true", help="run the fit and refusals on made-up sheets")
    options = parser.parse_args()
    try:
        if options.self_test:
            self_test()
            return
        inputs = read_json(INPUT_PATH)
        source = read_json(SOURCES_DIR / f"{inputs['map_source']}.json")
        drawn = drawn_streets(read_json(DRAWN_PATH))
        registration, readings = build(inputs, read_json(PLAN_PATH), source, structures_1871(SIDECARS_1871), drawn)
        products = {REGISTRATION_PATH: serialize(registration), LEDGER_PATH: serialize(ledger(inputs, registration))}
        if readings:
            products[READINGS_PATH] = serialize(readings)
        elif READINGS_PATH.exists():
            raise ValueError(f"{READINGS_PATH.relative_to(ROOT)} exists but no footprint is read")
        for path, content in products.items():
            if options.check:
                if not path.exists() or path.read_text(encoding="utf-8") != content:
                    raise ValueError(f"Stale output: {path.relative_to(ROOT)}")
            else:
                path.write_text(content, encoding="utf-8")
    except (ValueError, OSError, KeyError) as error:
        parser.exit(1, f"1868-9 Sanborn registration: {error}\n")
    s = registration["summary"]
    print(f"1868-9 Sanborn registration OK · {s['sheets_registered']} of {s['sheets_in_scope']} "
          f"sheets registered ({s['areas_registered']} fits) · {s['fit_controls']} fit controls · {s['footprints_read']} footprints read, "
          f"{s['footprints_matched']} matched to 1871 structures · "
          f"{len(registration['street_targets_en_m'])} street targets")


if __name__ == "__main__":
    sys.exit(main())
