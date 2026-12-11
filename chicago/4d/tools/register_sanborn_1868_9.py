#!/usr/bin/env python3
"""T-4060: register the 1868-9 Sanborn sheets of the business district in the project datum.

    python3 tools/register_sanborn_1868_9.py              write registration.json (and readings.json)
    python3 tools/register_sanborn_1868_9.py --check      verify the committed outputs re-derive
    python3 tools/register_sanborn_1868_9.py --self-test  fit, refuse and match on made-up sheets

The dated readings are data/traces/sanborn_1868_9/inputs.json: per sheet, street crossings
picked on the 2000-px IIIF rendering and the footprints read off it. World targets are not
typed: each is the crossing of the same two named streets in the 1871 scene's own street
geometry (data/context/1871/plan.json). Each sheet with enough controls gets one similarity
fit (as tools/register_century_progress_1933.py fits the 1933 Sanborn), its RMS and
per-point residuals in metres. A sheet is used only while the atlas's source record clears
its rights for geometry. Readings are projected and keyed to the 1871 structure whose
placement falls inside them, into readings.json, which is written only once a reading exists.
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
PLAN_PATH = ROOT / "data/context/1871/plan.json"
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


def target_of(control, plan_streets):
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


def register_sheet(sheet, plan, fit_spec, rms_limit):
    streets = {s["id"]: s["points"] for s in plan["streets"]}
    fits = [c for c in sheet["controls"] if c.get("role", "fit") == "fit"]
    checks = [c for c in sheet["controls"] if c.get("role") == "check"]
    if len(fits) < fit_spec["min_fit_controls"]:
        return None, f"{len(fits)} fit controls; a fit needs {fit_spec['min_fit_controls']}"
    coefficients = fit_similarity([(c["pixel"], target_of(c, streets)) for c in fits])
    a, b, c, f = coefficients
    scale = math.hypot(a, b)
    low, high = fit_spec["expected_m_per_px"]
    if not low <= scale <= high:
        raise ValueError(f"Sheet {sheet['sheet']}: scale {scale:.4f} m/px outside {low}-{high}")

    def residuals(controls):
        out = []
        for control in controls:
            fitted, target = apply(coefficients, control["pixel"]), target_of(control, streets)
            out.append({
                "id": control["id"], "streets": control["target"], "pixel": control["pixel"],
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


def build(inputs, plan, source, structures):
    cleared, why = rights(source)
    rms_limit = plan["map_control"]["registration_planning_allowance_m"]
    sheets, readings = [], []
    for sheet in inputs["sheets"]:
        row = {"sheet": sheet["sheet"], "canvas": sheet["canvas"], "covers": sheet["covers"],
               "rights": why, "status": sheet["status"]}
        if "pin" in sheet:
            row["pin"] = sheet["pin"]
        if not cleared:
            if sheet["controls"] or sheet["readings"]:
                raise ValueError(f"Sheet {sheet['sheet']} is read although its rights are not cleared: {why}")
            row.update(registered=False, reason=f"not used: {why}")
        else:
            fit, reason = register_sheet(sheet, plan, inputs["fit"], rms_limit)
            if fit is None:
                if sheet["readings"]:
                    raise ValueError(f"Sheet {sheet['sheet']} has readings but no fit ({reason})")
                if sheet["status"] == "not_fetched":
                    reason = f"image not fetched (see access); {reason}"
                if sheet.get("why_not_registered"):
                    reason = f"{reason}: {sheet['why_not_registered']}"
                row.update(registered=False, reason=reason)
            else:
                projected = project_readings(sheet, fit, structures, inputs["map_source"])
                readings.extend(projected)
                if sheet.get("why_not_registered"):
                    raise ValueError(f"Sheet {sheet['sheet']} is fitted but also says why it is not registered")
                if sheet.get("control_method"):
                    fit["control_method"] = sheet["control_method"]
                if sheet.get("note"):
                    fit["note"] = sheet["note"]
                row.update(registered=True, fit=fit, footprints_read=len(projected),
                           footprints_matched=sum(1 for r in projected if r["structures_1871"]))
        sheets.append(row)
    registered = [s for s in sheets if s["registered"]]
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
            "fit_controls": sum(s["fit"]["fit_controls"] for s in registered),
            "footprints_read": len(readings),
            "footprints_matched": sum(1 for r in readings if r["structures_1871"]),
        },
        "sheets": sheets,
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
    print("Sanborn 1868-9 registration self-test OK · similarity recovered at 0.28 m/px · "
          "uncleared rights, thin control and a bad pick refused · footprint keyed to its structure")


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
        registration, readings = build(inputs, read_json(PLAN_PATH), source, structures_1871(SIDECARS_1871))
        products = {REGISTRATION_PATH: serialize(registration)}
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
    print(f"1868-9 Sanborn registration OK · {s['sheets_registered']} of {s['sheets_in_scope']} business-district "
          f"sheets registered · {s['fit_controls']} fit controls · {s['footprints_read']} footprints read, "
          f"{s['footprints_matched']} matched to 1871 structures · "
          f"{len(registration['street_targets_en_m'])} street targets")


if __name__ == "__main__":
    sys.exit(main())
