#!/usr/bin/env python3
"""T-4060/T-4181: register the 1868-9 Sanborn sheets in the project datum, and keep the sheet ledger.

    python3 tools/register_sanborn_1868_9.py              write registration.json, ledger.json, readings.json, tracings.json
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
trace status). T-4182 traces every building a registered sheet draws: tracings/sheet_NN.json holds
the outlines in the same 2000-px rendering's pixels with the storeys, construction and lettering
read on them, and tracings.json their projection, with the 1871 structures, town buildings and
T-4085 readings each falls on. tracings.json is data only: no generator reads it (T-4183 will).
T-4182 also registers the sheets the town's named streets could not hold: `modern` = two of
today's centreline names (data/context/1871/modern_clip*.json, the lines the 1871 streets are
drawn on, T-3684), for streets the town draws unnamed or the sheet letters by an old name, and
`line` = one pick on a street's centre, which holds the fit across that street only (a
strip's cross streets, a lumber slip's long straight streets). A sheet or area drawn at the
lumber-district scale carries its own `expected_m_per_px`.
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
TRACINGS_DIR = TRACE_DIR / "tracings"
TRACINGS_PATH = TRACE_DIR / "tracings.json"
PLAN_PATH = ROOT / "data/context/1871/plan.json"
DRAWN_PATH = ROOT / "data/context/1871.json"
MODERN_PATHS = (ROOT / "data/context/1871/modern_clip.json", ROOT / "data/context/1871/modern_clip_south.json")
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


def modern_streets(paths=MODERN_PATHS):
    """Today's centrelines, name -> [(a, b)], from the clips the 1871 streets are drawn on."""
    named = {}
    for path in paths:
        document = read_json(path)
        for row in document["segments"]:
            points = row[-1]
            named.setdefault(document["names"][row[0]], []).extend(
                ((points[i], points[i + 1]), (points[i + 2], points[i + 3])) for i in range(0, len(points) - 2, 2))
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


def _named(control, kind, lookup, what):
    first, second = control[kind]
    for name in (first if isinstance(first, list) else [first]) + (second if isinstance(second, list) else [second]):
        if lookup is None or name not in lookup:
            raise ValueError(f"Control {control['id']} names a street {what} does not draw: {name}")
    point = drawn_crossing(lookup, first, second)
    if point is None:
        raise ValueError(f"Control {control['id']}: {first} and {second} do not cross once in {what}'s streets")
    return point


def line_segments(control, drawn=None, modern=None):
    """The segments of the one street a `line` control lies on."""
    spec = control["line"]
    (kind, name), = spec.items()
    lookup, what = (drawn, "the 1871 town") if kind == "drawn" else (modern, "the City's centrelines")
    if kind not in ("drawn", "modern") or lookup is None or name not in lookup:
        raise ValueError(f"Control {control['id']} names a street {what} does not draw: {name}")
    return lookup[name]


def foot_on(segments, point):
    """The foot of `point` on the line of the street's nearest segment, and that line's unit
    normal. Past a street's end the line runs on: a sheet may draw a street a little beyond
    where today's centreline stops, and only the offset across it is measured."""
    best = None
    for a, b in segments:
        dx, dy = b[0] - a[0], b[1] - a[1]
        length2 = dx * dx + dy * dy
        if length2 == 0:
            continue
        t = ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / length2
        clamped = max(0.0, min(1.0, t))
        d = math.dist((a[0] + clamped * dx, a[1] + clamped * dy), point)
        if best is None or d < best[0]:
            length = math.sqrt(length2)
            best = (d, (a[0] + t * dx, a[1] + t * dy), (-dy / length, dx / length))
    return best[1], best[2]


def target_of(control, plan_streets, drawn=None, modern=None):
    if "modern" in control:
        return _named(control, "modern", modern, "the City's centrelines")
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


def fit_mixed(points, lines):
    """A similarity from point pairs [(pixel, target)] and line picks [(pixel, segments)]: a line
    pick adds one row, its fitted point's offset across the street's nearest segment. The
    segment is chosen from the fit so far, so the fit is iterated until the choice settles."""
    if len(points) >= 2:
        coefficients = fit_similarity(points)
    else:
        # One crossing: start from each street's segment nearest that crossing (a sheet covers a
        # few hundred metres, where these streets run straight), then let the choice settle.
        anchor = points[0][1]
        rows, values = list(similarity_rows(*points[0][0])), list(anchor)
        for (x, y), segments in lines:
            foot, (ne, nn) = foot_on(segments, anchor)
            row_e, row_n = similarity_rows(x, y)
            rows.append(tuple(ne * p + nn * q for p, q in zip(row_e, row_n)))
            values.append(ne * foot[0] + nn * foot[1])
        solution, _, rank, _ = np.linalg.lstsq(np.array(rows, float), np.array(values, float), rcond=None)
        if rank != 4:
            raise ValueError("Controls do not determine a similarity")
        coefficients = tuple(map(float, solution))
    for _ in range(8):
        rows, values = [], []
        for (x, y), (e, n) in points:
            rows.extend(similarity_rows(x, y))
            values.extend((e, n))
        for (x, y), segments in lines:
            foot, (ne, nn) = foot_on(segments, apply(coefficients, (x, y)))
            row_e, row_n = similarity_rows(x, y)
            rows.append(tuple(ne * p + nn * q for p, q in zip(row_e, row_n)))
            values.append(ne * foot[0] + nn * foot[1])
        solution, _, rank, _ = np.linalg.lstsq(np.array(rows, float), np.array(values, float), rcond=None)
        if rank != 4:
            raise ValueError("Controls do not determine a similarity")
        settled = tuple(map(float, solution))
        if max(abs(p - q) for p, q in zip(settled, coefficients)) < 1e-9:
            return settled
        coefficients = settled
    return coefficients


def apply(coefficients, pixel):
    a, b, c, f = coefficients
    x, y = pixel
    return (a * x - b * y + c, -b * x - a * y + f)


def control_streets(control):
    if "line" in control:
        return ["line", *control["line"].values()]
    for kind in ("modern", "drawn"):
        if kind in control:
            return control[kind]
    return control["target"]


def spread_ratio(points):
    """Minor over major axis of the controls' spread: 0 when they lie in one line."""
    pts = np.array(points, float)
    if len(pts) < 3:
        return 0.0
    values = np.linalg.svd(pts - pts.mean(0), compute_uv=False)
    return float(values[1] / values[0]) if values[0] > 0 else 0.0


def register_sheet(sheet, plan, fit_spec, rms_limit, drawn=None, modern=None):
    streets = {s["id"]: s["points"] for s in plan["streets"]}
    fits = [c for c in sheet["controls"] if c.get("role", "fit") == "fit"]
    checks = [c for c in sheet["controls"] if c.get("role") == "check"]
    if len(fits) < fit_spec["min_fit_controls"]:
        return None, f"{len(fits)} fit controls; a fit needs {fit_spec['min_fit_controls']}"
    if not any("line" not in c for c in fits):
        return None, "no crossing among the fit controls; street-line picks alone do not place a sheet"
    if sum(1 for c in fits if "line" not in c) < 2 and sum(1 for c in fits if "line" in c) < 3:
        return None, "one crossing needs at least three street-line picks to hold scale and turn"

    def solve(controls):
        points = [(c["pixel"], target_of(c, streets, drawn, modern)) for c in controls if "line" not in c]
        lines = [(c["pixel"], line_segments(c, drawn, modern)) for c in controls if "line" in c]
        return fit_mixed(points, lines) if lines else fit_similarity(points)

    def miss(coefficients, control):
        fitted = apply(coefficients, control["pixel"])
        if "line" in control:
            target, _ = foot_on(line_segments(control, drawn, modern), fitted)
        else:
            target = target_of(control, streets, drawn, modern)
        return fitted, target

    coefficients = solve(fits)
    a, b, c, f = coefficients
    scale = math.hypot(a, b)
    low, high = sheet.get("expected_m_per_px") or fit_spec["expected_m_per_px"]
    if not low <= scale <= high:
        raise ValueError(f"Sheet {sheet['sheet']}: scale {scale:.4f} m/px outside {low}-{high}")

    def residuals(controls):
        out = []
        for control in controls:
            fitted, target = miss(coefficients, control)
            out.append({
                "id": control["id"], "streets": control_streets(control), "pixel": control["pixel"],
                "what": control.get("what", ""), "fitted_en_m": round_point(fitted),
                "target_en_m": round_point(target), "residual_m": round(math.dist(fitted, target), 2),
                **({"kind": "line"} if "line" in control else {"kind": "modern"} if "modern" in control else {}),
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
    if sheet.get("expected_m_per_px"):
        fit["expected_m_per_px"] = sheet["expected_m_per_px"]
    kinds = {}
    for control in fits:
        kind = next((k for k in ("line", "modern", "drawn") if k in control), "target")
        kinds[kind] = kinds.get(kind, 0) + 1
    if set(kinds) & {"line", "modern"}:
        fit["control_kinds"] = kinds
    if check_points:
        fit["check_rms_m"] = round(math.sqrt(math.fsum(p["residual_m"] ** 2 for p in check_points) / len(check_points)), 2)
    if set(kinds) - {"target"}:
        # T-4181: a held-out residual for every fit control (refit without it) and the spread of
        # the controls, so a fit from one line of crossings (a strip) says so. T-4182: a control
        # whose removal leaves too little to fit has no held-out residual (null).
        loo = []
        for i, control in enumerate(fits):
            rest = [c for j, c in enumerate(fits) if j != i]
            points = sum(1 for c in rest if "line" not in c)
            if points < 1 or (points < 2 and len(rest) - points < 3):
                loo.append(None)
                continue
            fitted, target = miss(solve(rest), control)
            loo.append(round(math.dist(fitted, target), 2))
        fit["held_out_m"] = loo
        known = [v for v in loo if v is not None]
        fit["held_out_rms_m"] = round(math.sqrt(math.fsum(v * v for v in known) / len(known)), 2) if known else None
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


def register_part(part, label, plan, inputs, rms_limit, structures, drawn, readings, modern=None):
    """Fit one sheet or one area of a sheet; returns its registration fields."""
    fit, reason = register_sheet(part, plan, inputs["fit"], rms_limit, drawn, modern)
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


def build(inputs, plan, source, structures, drawn=None, modern=None):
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
            row.update(register_part(sheet, f"Sheet {sheet['sheet']}", plan, inputs, rms_limit, structures, drawn, readings, modern))
        else:
            if sheet.get("controls") or sheet.get("readings"):
                raise ValueError(f"Sheet {sheet['sheet']} has areas and also sheet-wide controls or readings")
            areas = []
            for part in parts:
                scale = {"expected_m_per_px": sheet["expected_m_per_px"]} if sheet.get("expected_m_per_px") else {}
                result = register_part({**scale, **part, "sheet": sheet["sheet"], "status": sheet["status"]},
                                       f"Sheet {sheet['sheet']} area {part['area']}", plan, inputs, rms_limit,
                                       structures, drawn, readings, modern)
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
                if point.get("kind") == "line":
                    continue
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


def _bbox(ring):
    es, ns = [p[0] for p in ring], [p[1] for p in ring]
    return min(es), max(es), min(ns), max(ns)


def _centroid(ring):
    a = cx = cy = 0.0
    for (x0, y0), (x1, y1) in zip(ring, ring[1:] + ring[:1]):
        k = x0 * y1 - x1 * y0
        a += k; cx += (x0 + x1) * k; cy += (y0 + y1) * k
    if abs(a) < 1e-9:
        return [sum(p[0] for p in ring) / len(ring), sum(p[1] for p in ring) / len(ring)]
    return [cx / (3 * a), cy / (3 * a)]


BEYOND_CONTROLS_M = 40.0


def _hull(points):
    pts = sorted(set(map(tuple, points)))
    if len(pts) < 3:
        return pts
    def half(seq):
        out = []
        for p in seq:
            while len(out) >= 2 and (out[-1][0] - out[-2][0]) * (p[1] - out[-2][1]) - (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0]) <= 0:
                out.pop()
            out.append(p)
        return out
    lower, upper = half(pts), half(reversed(pts))
    return lower[:-1] + upper[:-1]


def _outside_by(point, hull):
    """How far a point lies outside the controls' hull, in metres (0 inside)."""
    if len(hull) >= 3 and inside(point, [list(p) for p in hull]):
        return 0.0
    best = math.inf
    for a, b in zip(hull, hull[1:] + hull[:1]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        t = 0.0 if dx == dy == 0 else max(0.0, min(1.0, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / (dx * dx + dy * dy)))
        best = min(best, math.dist(point, (a[0] + t * dx, a[1] + t * dy)))
    return best


TRACING_FIGURES = {"read", "none found", "not legible", "differs within the outline"}
TRACING_CONSTRUCTION = {"brick", "frame", None}


def project_tracings(inputs, registration, tracings, structures, town, readings):
    """T-4182: project each traced sheet's outlines with its sheet's or area's fit and say what each
    falls on. A sheet's `frames` (pixel polygons on the 2000-px rendering) say which part of the sheet
    an outline is drawn in: a framed inset on a whole-sheet fit, or one area of a sheet fitted by
    area. An outline in a frame whose area is not registered is kept in its sheet's tracing but not
    projected, since no fit holds there."""
    fits = {}
    for row in registration["sheets"]:
        if row.get("areas"):
            for part in row["areas"]:
                if part.get("registered"):
                    fits[(row["sheet"], part["area"])] = part["fit"]
        elif row.get("registered"):
            fits[(row["sheet"], None)] = row["fit"]
    sheets = {s["sheet"]: s for s in inputs["sheets"]}
    pins = {n: s.get("pin", {}) for n, s in sheets.items()}
    town_boxes = [(b["id"], b["e"], b["n"]) for b in town]
    by_sheet = {}
    for r in (readings or {}).get("footprints", []):
        by_sheet.setdefault(r["sheet"], []).append((r["id"], _centroid(r["polygon_local_en_m"])))
    out, census = [], {}
    for number, doc in sorted(tracings.items()):
        if doc["sheet"] != number:
            raise ValueError(f"tracings/sheet_{number:02d}.json says it is sheet {doc['sheet']}")
        sheet = sheets.get(number, {})
        by_area = bool(sheet.get("areas"))
        names = {a["area"] for a in sheet.get("areas", [])}
        frames = sheet.get("frames", [])
        for frame in frames:
            if (frame["area"] is not None) != by_area or (by_area and frame["area"] not in names):
                raise ValueError(f"Sheet {number}'s frame {frame['frame']!r} names area {frame['area']!r}, "
                                 f"which is not {'one of its areas' if by_area else 'allowed on a whole-sheet fit'}")
        if not any(key[0] == number for key in fits):
            raise ValueError(f"Sheet {number} is traced but has no fit to project it with")
        full = pins[number].get("full_px")
        if doc["rendering"]["rendered_px"] != full:
            raise ValueError(f"Sheet {number}'s tracing was read on {doc['rendering']['rendered_px']} px, not the full {full} px scan")
        if abs(doc["rendering"]["to_fit_px"] - 2000 / full[0]) > 1e-6:
            raise ValueError(f"Sheet {number}'s tracing does not scale to the 2000-px rendering its fit was picked on")
        solved = {}
        seen, rows, held = set(), [], {}
        for b in doc["buildings"]:
            if b["id"] in seen or not b["id"].startswith(f"s{number}_t"):
                raise ValueError(f"Tracing {b['id']} is repeated or not named for sheet {number}")
            seen.add(b["id"])
            if b["figure"] not in TRACING_FIGURES or (b["figure"] == "read") != (b["storeys"] is not None):
                raise ValueError(f"Tracing {b['id']}: storeys {b['storeys']!r} and figure {b['figure']!r} disagree")
            if b["construction"] not in TRACING_CONSTRUCTION or len(b["pixel_polygon"]) < 3:
                raise ValueError(f"Tracing {b['id']} has an unknown construction or fewer than three corners")
            centre = _centroid(b["pixel_polygon"])
            within = [f for f in frames if inside(centre, f["pixel_polygon"])]
            if len(within) > 1:
                raise ValueError(f"Tracing {b['id']} lies in two frames: {[f['frame'] for f in within]}")
            if by_area and not within:
                raise ValueError(f"Tracing {b['id']} lies in none of sheet {number}'s area frames")
            key = (number, within[0]["area"] if within else None)
            if within and (key[1] is None or key not in fits):
                held[within[0]["frame"]] = held.get(within[0]["frame"], 0) + 1
                continue
            if key not in solved:
                fit = fits[key]
                solved[key] = (_coeffs(fit), _hull([pt["target_en_m"] for pt in fit["residuals"] + fit["checks"]]))
            k, hull = solved[key]
            ring = [round_point(apply(k, p)) for p in b["pixel_polygon"]]
            e0, e1, n0, n1 = _bbox(ring)
            hits = [i for i, e, n in town_boxes if e0 <= e <= e1 and n0 <= n <= n1 and inside((e, n), ring)]
            beyond = _outside_by(_centroid(ring), hull)
            rows.append({"id": b["id"], "sheet": number, **({"area": key[1]} if by_area else {}),
                         "polygon_local_en_m": ring,
                         "beyond_controls_m": round(beyond, 1) if beyond > BEYOND_CONTROLS_M else 0,
                         "structures_1871": [sid for sid, point in structures if inside(point, ring)],
                         "town_buildings": hits,
                         "readings": [rid for rid, c in by_sheet.get(number, []) if e0 <= c[0] <= e1 and n0 <= c[1] <= n1 and inside(c, ring)],
                         "construction": b["construction"], "storeys": b["storeys"], "figure": b["figure"],
                         "use_label": b["use_label"], "lettering": b["lettering"], "note": b["note"],
                         "grade": "inferred", "describes": "1868-1869", "sources": [inputs["map_source"]]})
        carried = {rid for r in rows for rid in r["readings"]}
        census[str(number)] = {
            "traced": len(seen),
            "projected": len(rows),
            **({"held_in_unregistered_frames": held} if held else {}),
            "storeys_read": sum(1 for r in rows if r["figure"] == "read"),
            "storeys_not_legible": sum(1 for r in rows if r["figure"] == "not legible"),
            "storeys_none_found": sum(1 for r in rows if r["figure"] == "none found"),
            "storeys_differ_within": sum(1 for r in rows if r["figure"] == "differs within the outline"),
            "brick": sum(1 for r in rows if r["construction"] == "brick"),
            "frame": sum(1 for r in rows if r["construction"] == "frame"),
            "no_colour": sum(1 for r in rows if r["construction"] is None),
            "lettered": sum(1 for r in rows if r["use_label"]),
            "matched": sum(1 for r in rows if r["town_buildings"] or r["structures_1871"]),
            "unmatched": sum(1 for r in rows if not (r["town_buildings"] or r["structures_1871"])),
            "town_buildings_on_sheet_traced": len({t for r in rows for t in r["town_buildings"]}),
            "beyond_controls": sum(1 for r in rows if r["beyond_controls_m"]),
            "readings_carried": len(carried), "readings_on_sheet": len(by_sheet.get(number, [])),
            "dropped": doc.get("dropped", {}),
        }
        out.extend(rows)
    if not out:
        return None, census
    return ({"source_id": inputs["map_source"], "describes": inputs["describes"], "scene": "1871", "ticket": "T-4182",
             "coordinate_system": "local_enu_m",
             "note": "Every building the traced 1868-9 Sanborn sheets draw, each outline the sheet's walls close, projected with its sheet's or area's fit (registration.json); outlines in a framed inset or area no fit holds stay in tracings/sheet_NN.json and are not here (census held_in_unregistered_frames). storeys is the lower figure on the outline (feet over stories), null with `figure` saying why; construction from the key's colours (pink brick, yellow frame, green special hazard frame unless edged pink, uncoloured null); use_label the name printed on it as written. town_buildings and structures_1871 are the 1871 buildings whose centre or placement falls inside; readings the T-4085 readings whose centre does. beyond_controls_m, where not 0, is how far an outline's centre lies outside the hull of the street crossings its sheet was fitted and checked on (over 40 m): its place is extrapolated, as across the river from a sheet's controls. Inferred for 1871, never attested. generators/city_1871_emit.py draws the town to it (T-4183), reading every field but town_buildings, which is read from that town.",
             "census": census, "buildings": out}, census)


def read_tracings():
    found = {}
    if TRACINGS_DIR.exists():
        for path in sorted(TRACINGS_DIR.glob("sheet_*.json")):
            doc = read_json(path)
            found[int(path.stem.split("_")[1])] = doc
    return found


def ledger(inputs, registration, census=None):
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
        c = (census or {}).get(str(sheet["sheet"]))
        if c:
            trace = (f"traced (T-4182): {c['traced']} outlines, storeys read on {c['storeys_read']}, "
                     f"{c['matched']} on a building the 1871 town draws, {c['unmatched']} on none"
                     + (f"; {sum(c['held_in_unregistered_frames'].values())} in framed parts the sheet's fits do not hold, kept on the sheet and not placed"
                        if c.get("held_in_unregistered_frames") else ""))
        status = ("registered" if len(registered) == len(parts) else
                  "partly registered" if registered else "not registered")
        out.append({"sheet": sheet["sheet"], "canvas": sheet["canvas"], "source": source,
                    "interpretation_1871": {"status": status, "areas": areas, "footprints_read": read,
                                            "buildings_traced": c["traced"] if c else 0, "trace": trace}})
    return {"source_id": registration["source_id"], "ticket": "T-4181",
            "note": "One row per printed sheet of the 1868-9 atlas and its index (31 canvases). source: what the sheet shows and the scratch copy it was read from (never committed). interpretation_1871: whether and how well each sheet or area is registered to the 1871 town's drawn streets, and how far it is traced. Written by tools/register_sanborn_1868_9.py from inputs.json and registration.json.",
            "summary": {"sheets": len(inputs["sheets"]),
                        "registered": sum(1 for r in out[1:] if r["interpretation_1871"]["status"] == "registered"),
                        "partly_registered": sum(1 for r in out[1:] if r["interpretation_1871"]["status"] == "partly registered"),
                        "not_registered": sum(1 for r in out[1:] if r["interpretation_1871"]["status"] == "not registered"),
                        "traced": sum(1 for r in out[1:] if r["interpretation_1871"]["footprints_read"] or r["interpretation_1871"]["buildings_traced"]),
                        "buildings_traced": sum(r["interpretation_1871"]["buildings_traced"] for r in out[1:])},
            "rows": out}


def round_point(point):
    return [round(float(v), 2) for v in point]


def serialize(document):
    return json.dumps(document, indent=2, ensure_ascii=False) + "\n"


def serialize_rows(document, key):
    """One record per line under `key`, so a tracing's diff stays one line per building."""
    head = {k: v for k, v in document.items() if k != key}
    text = json.dumps(head, indent=2, ensure_ascii=False)
    rows = ",\n".join("    " + json.dumps(r, ensure_ascii=False) for r in document[key])
    return text[:-2] + f',\n  "{key}": [\n{rows}\n  ]\n}}\n'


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
    # T-4182: today's centrelines (`modern`) and street-line picks (`line`) recover the same fit,
    # one crossing with three street lines is enough, and lines alone or too few are refused.
    modern = {f"M NS{i}": v for i, v in ((i, drawn[f"NS{i}"]) for i in range(4))}
    modern.update({f"M EW{j}": drawn[f"EW{j}"] for j in range(4)})
    mixed = [{"id": "m11", "modern": ["M NS1", "M EW1"], "pixel": pixel_of((100.0, 100.0))},
             {"id": "m32", "drawn": ["NS3", "EW2"], "pixel": pixel_of((300.0, 200.0))},
             {"id": "ln0", "line": {"modern": "M NS0"}, "pixel": pixel_of((0.0, 260.0))},
             {"id": "ln3", "line": {"drawn": "EW3"}, "pixel": pixel_of((420.0, 300.0))}]
    for controls, ok in ((mixed, True), ([mixed[0]] + mixed[2:] + [{"id": "ln2", "line": {"drawn": "NS2"}, "pixel": pixel_of((200.0, -40.0))}], True),
                         ([mixed[0]] + mixed[2:], False), ([c for c in mixed if "line" in c] * 2, False)):
        registration, _ = build({**inputs, "sheets": [{**two, "areas": [{**good, "controls": controls}]}]},
                                plan, source, structures, drawn, modern)
        part = registration["sheets"][0]["areas"][0]
        assert part["registered"] is ok, (ok, part)
        if ok:
            assert abs(part["fit"]["scale_m_per_px"] - 0.28) < 1e-6 and part["fit"]["rms_m"] < 0.01, part["fit"]
            assert part["fit"]["control_kinds"].get("line") and any(r.get("kind") == "line" for r in part["fit"]["residuals"])
    lumber = {**two, "areas": [{**good, "controls": mixed, "expected_m_per_px": [0.45, 0.75]}]}
    try:
        build({**inputs, "sheets": [lumber]}, plan, source, structures, drawn, modern)
    except ValueError as error:
        assert "outside 0.45-0.75" in str(error), error
    else:
        raise AssertionError("a fit outside the sheet's own expected scale was accepted")
    # T-4182: a traced sheet projects with its own fit and names what each outline falls on;
    # a tracing that disagrees with itself or with its rendering is refused.
    registration, readings = build(test_inputs, plan, source, structures)
    pin = {"full_px": [8000, 6000]}
    t_inputs = {**test_inputs, "sheets": [{**sheet, "pin": pin}]}
    ring = reading["pixel_polygon"]
    traced = {"sheet": 99, "rendering": {"rendered_px": [8000, 6000], "to_fit_px": 0.25},
              "buildings": [{"id": "s99_t0000", "pixel_polygon": ring, "construction": "brick", "storeys": 4,
                             "figure": "read", "use_label": "", "lettering": "", "note": ""},
                            {"id": "s99_t0001", "pixel_polygon": [[p[0] + 2000, p[1]] for p in ring], "construction": "frame",
                             "storeys": None, "figure": "not legible", "use_label": "", "lettering": "", "note": ""}]}
    town = [{"id": "town_one", "e": 562.0, "n": -518.0}]
    doc, census = project_tracings(t_inputs, registration, {99: traced}, structures, town, readings)
    first = doc["buildings"][0]
    assert first["structures_1871"] == ["inside_one"] and first["town_buildings"] == ["town_one"], first
    assert first["readings"] == ["t_footprint"] and first["grade"] == "inferred", first
    assert census["99"]["matched"] == 1 and census["99"]["unmatched"] == 1 and census["99"]["readings_carried"] == 1, census
    assert doc["buildings"][1]["beyond_controls_m"] > 40, doc["buildings"][1]
    for broken, why in (({**traced, "rendering": {"rendered_px": [4000, 3000], "to_fit_px": 0.5}}, "not the full"),
                        ({**traced, "buildings": [{**traced["buildings"][0], "storeys": None}]}, "disagree"),
                        ({**traced, "buildings": traced["buildings"][:1] * 2}, "repeated")):
        try:
            project_tracings(t_inputs, registration, {99: broken}, structures, town, readings)
        except ValueError as error:
            assert why in str(error), error
        else:
            raise AssertionError(f"a tracing was accepted although {why}")
    # A framed inset on a whole-sheet fit is held back; a frame naming an area on a whole sheet is refused.
    inset = {"frame": "inset", "area": None, "covers": "test inset",
             "pixel_polygon": [[x - 1, y - 1] for x, y in [[1900, -10], [5000, -10], [5000, 9000], [1900, 9000]]]}
    framed = {**t_inputs, "sheets": [{**sheet, "pin": pin, "frames": [inset]}]}
    doc, census = project_tracings(framed, registration, {99: traced}, structures, town, readings)
    assert [b["id"] for b in doc["buildings"]] == ["s99_t0000"], doc["buildings"]
    assert census["99"]["traced"] == 2 and census["99"]["projected"] == 1 and census["99"]["held_in_unregistered_frames"] == {"inset": 1}, census
    try:
        project_tracings({**framed, "sheets": [{**framed["sheets"][0], "frames": [{**inset, "area": "nowhere"}]}]},
                         registration, {99: traced}, structures, town, readings)
    except ValueError as error:
        assert "not allowed on a whole-sheet fit" in str(error), error
    else:
        raise AssertionError("a frame naming an area on a whole-sheet fit was accepted")
    # A sheet fitted by area projects each outline with its own area's fit; an outline in an area
    # no fit holds is held back, and one outside every area frame is refused.
    reg98, _ = build({**inputs, "sheets": [two]}, plan, source, structures, drawn)
    band = lambda x0, x1: [[x0, -10], [x1, -10], [x1, 9000], [x0, 9000]]
    area_frames = [{"frame": "fa", "area": "a", "covers": "test", "pixel_polygon": band(-5000, 1900)},
                   {"frame": "fb", "area": "b", "covers": "test", "pixel_polygon": band(1900, 5000)}]
    traced98 = {**traced, "sheet": 98, "buildings": [{**b, "id": b["id"].replace("s99", "s98")} for b in traced["buildings"]]}
    doc, census = project_tracings({**t_inputs, "sheets": [{**two, "pin": pin, "frames": area_frames}]},
                                   reg98, {98: traced98}, structures, town, readings)
    assert [(b["id"], b["area"]) for b in doc["buildings"]] == [("s98_t0000", "a")], doc["buildings"]
    assert census["98"]["traced"] == 2 and census["98"]["held_in_unregistered_frames"] == {"fb": 1}, census
    try:
        project_tracings({**t_inputs, "sheets": [{**two, "pin": pin, "frames": area_frames[:1]}]},
                         reg98, {98: traced98}, structures, town, readings)
    except ValueError as error:
        assert "lies in none of sheet 98's area frames" in str(error), error
    else:
        raise AssertionError("an outline outside every area frame was accepted")
    print("Sanborn 1868-9 registration self-test OK · similarity recovered at 0.28 m/px · "
          "uncleared rights, thin control and a bad pick refused · footprint keyed to its structure · "
          "drawn-street controls, areas, held-out residuals, one-line strips and cross-sheet checks · "
          "today's centrelines, street-line picks and a sheet's own scale · "
          "tracings projected, matched and refused when inconsistent, framed insets held back, area sheets read by area")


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
        town = read_json(DRAWN_PATH)
        drawn = drawn_streets(town)
        structures = structures_1871(SIDECARS_1871)
        registration, readings = build(inputs, read_json(PLAN_PATH), source, structures, drawn, modern_streets())
        tracings, census = project_tracings(inputs, registration, read_tracings(), structures, town["buildings"], readings)
        products = {REGISTRATION_PATH: serialize(registration), LEDGER_PATH: serialize(ledger(inputs, registration, census))}
        if tracings:
            products[TRACINGS_PATH] = serialize_rows(tracings, "buildings")
        elif TRACINGS_PATH.exists():
            raise ValueError(f"{TRACINGS_PATH.relative_to(ROOT)} exists but no sheet is traced")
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
          f"{len(registration['street_targets_en_m'])} street targets"
          + (f" · {sum(c['traced'] for c in census.values())} buildings traced on {len(census)} sheets" if census else ""))


if __name__ == "__main__":
    sys.exit(main())
