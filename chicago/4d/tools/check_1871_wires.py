#!/usr/bin/env python3
"""Every 1871 telegraph wire runs from a pole to a pole, or to a fixture on a standing building,
and none runs through a building (T-3951; the owner, 2026-12-01: "electrical lines to and from
nowhere, dont let this happen").

    python3 tools/check_1871_wires.py              # check data/street_furniture/1871.json
    python3 tools/check_1871_wires.py --self-test  # prove the check refuses what it must

WHAT IT READS. The wires and poles of data/street_furniture/1871.json (written by
tools/lay_1871_street_furniture.py), and, at the moment it runs, every footprint the 1871 scene
stands up: the context city's rows (data/context/1871.json) with the street walls' restyled rows
and added fronts (data/context/1871/street_walls.json), the river front's rows and derricks
(data/context/1871/river_front_1871.json, T-3947, when present), the landmark massings
(data/landmarks/1871.json) and the scene's own structures (their sidecars' footprints). So a
building another layer adds after the furniture was laid is a solid here too, and a wire that
now runs into it is refused.

WHAT IT REFUSES.
  * a wire end that is not a pole of the file (a line span's `from` or `to`, a guy's `from`);
  * a line span longer than a telegraph span can be, or one whose band of wires (the crossarm's
    width) crosses or touches any footprint, seen from above: a wire never passes through a
    building, however tall the building is;
  * a pole standing in a footprint, and a pole that carries no wire;
  * a dead end (a pole with one span) without a guy wire, and a guy whose anchor is in a
    footprint, too short or too long, or whose line crosses one;
  * a pole leaning more than LEAN_MAX_DEG, and a dead end not leaning back against its span;
  * a fire-alarm wire from the Court House cupola that does not end on the cornice of a building
    standing in the city now, or that passes through any other building on its way down.

Not a generator: it changes nothing. `tools/lay_1871_street_furniture.py` lays the wires with the
same solids (`Solids`), so a fresh laying passes; a red here after another layer moved buildings
means: re-run that tool (under the shared heavy lock in a shared checkout) and commit its files.
"""
from __future__ import annotations

import argparse
import copy
import json
import math
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FURNITURE = ROOT / "data" / "street_furniture" / "1871.json"
CONTEXT = ROOT / "data" / "context" / "1871.json"
STREET_WALLS = ROOT / "data" / "context" / "1871" / "street_walls.json"
RIVER_FRONT = ROOT / "data" / "context" / "1871" / "river_front_1871.json"
LANDMARKS = ROOT / "data" / "landmarks" / "1871.json"
SCENE = ROOT / "data" / "scenes" / "1871.json"
SIDECARS = ROOT / "data" / "sidecars" / "1871"

GROUND_M = 3.2              # the 1871 grade the city stands on (its base_m)
WIRE_MAX_M = 62.0           # the longest span a telegraph line is strung over
BAND_PAD_M = 0.2            # clear of a wall beyond the crossarm's half length
POLE_R_M = 0.2
LEAN_MAX_DEG = 3.0
GUY_MIN_M, GUY_MAX_M = 2.0, 8.0
DERRICK_R_M = 1.2           # a dock derrick's mast and heel, as a solid post
FIXTURE_REACH_M = 1.5       # a fire-alarm wire's end is on its building's wall, within this
ROOF_ALLOW_M = 3.0          # a context row's roof above its eave, for the cupola wires' clearance
SIDECAR_TOP_M = 30.0        # a named structure with no stated height: taken this tall


def inside(p, poly) -> bool:
    x, y = p
    c = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def seg_dist(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = dx * dx + dy * dy
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) if L else 0.0
    return math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)


def _cross(a, b, c):
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def segs_meet(a, b, c, d) -> bool:
    return _cross(a, b, c) * _cross(a, b, d) < 0 and _cross(c, d, a) * _cross(c, d, b) < 0


def seg_seg_dist(a, b, c, d) -> float:
    if segs_meet(a, b, c, d):
        return 0.0
    return min(seg_dist(a, c, d), seg_dist(b, c, d), seg_dist(c, a, b), seg_dist(d, a, b))


def rect(b):
    """A context row's footprint (city-context.js's frame: x along the front, the front facing bearing)."""
    rb = math.radians(b["bearing_deg"])
    out = (math.sin(rb), math.cos(rb))
    along = (math.cos(rb), -math.sin(rb))
    e, n, w, d = b["e"], b["n"], b["width_m"] / 2, b["depth_m"] / 2
    return [(e + along[0] * x + out[0] * z, n + along[1] * x + out[1] * z) for x, z in ((-w, -d), (w, -d), (w, d), (-w, d))]


class Solids:
    """Every footprint the 1871 scene stands up, read now, in a 25 m grid: (id, polygon, top y)."""
    CELL = 25.0

    def __init__(self, polys=None):
        self.polys = []
        self.grid = defaultdict(list)
        self.by_id = {}
        for sid, pts, top in polys if polys is not None else self._load():
            self.add(sid, pts, top)

    def add(self, sid, pts, top):
        k = len(self.polys)
        xs, ys = [p[0] for p in pts], [p[1] for p in pts]
        self.polys.append((sid, pts, top, (min(xs), min(ys), max(xs), max(ys))))
        self.by_id.setdefault(sid, k)
        for i in range(int(min(xs) // self.CELL), int(max(xs) // self.CELL) + 1):
            for j in range(int(min(ys) // self.CELL), int(max(ys) // self.CELL) + 1):
                self.grid[(i, j)].append(k)

    @staticmethod
    def _load():
        ctx = json.loads(CONTEXT.read_text())
        rows = list(ctx["buildings"])
        if STREET_WALLS.exists():
            sw = json.loads(STREET_WALLS.read_text())
            over = sw.get("rows", {})
            rows = [{**b, "eave_m": over[b["id"]][1]} if b["id"] in over else b for b in rows]
            for fid, e, n, w, d, eave, bearing, *_rest in sw.get("fill", []):
                rows.append({"id": fid, "e": e, "n": n, "width_m": w, "depth_m": d, "eave_m": eave, "bearing_deg": bearing})
        if RIVER_FRONT.exists():
            rf = json.loads(RIVER_FRONT.read_text())
            rows.extend(rf.get("buildings", []))
            for k, dk in enumerate((rf.get("props") or {}).get("derricks", [])):
                e, n, r = dk["e"], dk["n"], DERRICK_R_M
                yield (f"derrick.{k}", [(e - r, n - r), (e + r, n - r), (e + r, n + r), (e - r, n + r)],
                       dk.get("y", GROUND_M) + dk.get("mast_m", 12.0))
        for b in rows:
            yield (b["id"], rect(b), b.get("base_m", GROUND_M) + b.get("eave_m", 12.0) + ROOF_ALLOW_M)
        if LANDMARKS.exists():
            for lm in json.loads(LANDMARKS.read_text()).get("landmarks", []):
                if lm.get("pts"):
                    yield (lm["id"], [tuple(p) for p in lm["pts"]], GROUND_M + lm.get("top", SIDECAR_TOP_M))
        for sid in json.loads(SCENE.read_text()).get("structure_ids", []):
            p = SIDECARS / f"{sid}.json"
            if not p.exists():
                continue
            sc = json.loads(p.read_text())
            fp = sc.get("footprint") or {}
            poly = fp.get("polygon") if isinstance(fp, dict) else None
            if not poly or sc.get("drawn_by"):
                continue
            pl = sc.get("placement") or {}
            th = math.radians(pl.get("rotation_deg", 0))
            c, s = math.cos(th), math.sin(th)
            e0, n0 = pl.get("local_e", 0), pl.get("local_n", 0)
            yield (sid, [(e0 + u * c + v * s, n0 - u * s + v * c) for u, v in poly], GROUND_M + SIDECAR_TOP_M)

    def near(self, x0, y0, x1, y1):
        seen = set()
        for i in range(int(min(x0, x1) // self.CELL), int(max(x0, x1) // self.CELL) + 1):
            for j in range(int(min(y0, y1) // self.CELL), int(max(y0, y1) // self.CELL) + 1):
                for k in self.grid.get((i, j), ()):
                    if k not in seen:
                        seen.add(k)
                        yield self.polys[k]

    def at(self, p, pad=0.0):
        """The footprints a point stands in, or within `pad` of."""
        out = []
        for sid, pts, _top, bb in self.near(p[0] - pad - 1, p[1] - pad - 1, p[0] + pad + 1, p[1] + pad + 1):
            if inside(p, pts) or (pad and min(seg_dist(p, pts[i], pts[(i + 1) % len(pts)]) for i in range(len(pts))) < pad):
                out.append(sid)
        return out

    def across(self, a, b, pad=0.0, skip=()):
        """The footprints the segment a-b (from above) crosses, stands in, or passes within `pad` of."""
        out = []
        for sid, pts, _top, bb in self.near(min(a[0], b[0]) - pad - 1, min(a[1], b[1]) - pad - 1,
                                            max(a[0], b[0]) + pad + 1, max(a[1], b[1]) + pad + 1):
            if sid in skip:
                continue
            if (inside(a, pts) or inside(b, pts)
                    or any(seg_seg_dist(a, b, pts[i], pts[(i + 1) % len(pts)]) <= pad for i in range(len(pts)))):
                out.append(sid)
        return out

    def through(self, a3, b3, skip=(), step=1.0):
        """The footprints a straight wire from a3 to b3 ([e, n, y]) passes through below their tops."""
        out = []
        L = math.hypot(b3[0] - a3[0], b3[1] - a3[1])
        cand = [q for q in self.near(min(a3[0], b3[0]), min(a3[1], b3[1]), max(a3[0], b3[0]), max(a3[1], b3[1]))
                if q[0] not in skip]
        for sid, pts, top, bb in cand:
            for k in range(int(L / step) + 1):
                f = k * step / L if L else 0.0
                p = (a3[0] + (b3[0] - a3[0]) * f, a3[1] + (b3[1] - a3[1]) * f)
                if bb[0] <= p[0] <= bb[2] and bb[1] <= p[1] <= bb[3] and inside(p, pts) and a3[2] + (b3[2] - a3[2]) * f < top:
                    out.append(sid)
                    break
        return out


def lean_vector(it):
    """The pole's lean as (east, north) of the top's offset per metre of height."""
    deg = it.get("lean_deg", 0.0) or 0.0
    to = math.radians(it.get("lean_to_deg", 0.0) or 0.0)
    t = math.tan(math.radians(deg))
    return (t * math.sin(to), t * math.cos(to))


def check(doc, solids: Solids) -> list[str]:
    bad = []
    model = (doc.get("kinds", {}).get("utility_pole", {}) or {}).get("model_m", {})
    half_arm = max((m.get("arm_len_m", 2.0) for m in model.values() if isinstance(m, dict)), default=2.0) / 2
    poles = {it["id"]: it for it in doc.get("items", []) if it.get("kind") == "utility_pole"}
    degree = defaultdict(list)
    guyed = set()
    for it in poles.values():
        p = (it["e"], it["n"])
        hit = solids.at(p, POLE_R_M)
        if hit:
            bad.append(f"{it['id']} stands in a building ({hit[0]}) at {p}")
        if abs(it.get("lean_deg", 0.0) or 0.0) > LEAN_MAX_DEG:
            bad.append(f"{it['id']} leans {it['lean_deg']} degrees, more than {LEAN_MAX_DEG}")
    for w in doc.get("wires", []):
        kind = w.get("kind")
        if kind == "line":
            a, b = poles.get(w.get("from")), poles.get(w.get("to"))
            for end, pole in (("from", a), ("to", b)):
                if pole is None:
                    bad.append(f"a wire's end is not anchored: {w.get(end)!r} ({end}) is no pole of the file")
            if a is None or b is None:
                continue
            A, B = (a["e"], a["n"]), (b["e"], b["n"])
            L = math.hypot(B[0] - A[0], B[1] - A[1])
            if L > WIRE_MAX_M + 0.5:
                bad.append(f"span {a['id']}-{b['id']} is {L:.1f} m, longer than a span ({WIRE_MAX_M} m)")
            hit = solids.across(A, B, half_arm + BAND_PAD_M)
            if hit:
                bad.append(f"span {a['id']}-{b['id']} crosses a building ({hit[0]}) between {A} and {B}")
            degree[a["id"]].append(B)
            degree[b["id"]].append(A)
        elif kind == "guy":
            a = poles.get(w.get("from"))
            if a is None:
                bad.append(f"a guy wire's end is not anchored: {w.get('from')!r} is no pole of the file")
                continue
            A, G = (a["e"], a["n"]), tuple(w.get("to", (None, None)))[:2]
            if None in G:
                bad.append(f"guy of {a['id']} has no anchor")
                continue
            L = math.hypot(G[0] - A[0], G[1] - A[1])
            if not GUY_MIN_M <= L <= GUY_MAX_M:
                bad.append(f"guy of {a['id']} is {L:.1f} m long, outside {GUY_MIN_M}-{GUY_MAX_M} m")
            hit = solids.across(A, G, 0.1)
            if hit:
                bad.append(f"guy of {a['id']} runs into a building ({hit[0]}) to its anchor {G}")
            guyed.add(a["id"])
        elif kind == "radial":
            to = w.get("to")
            a3, b3 = w.get("a"), w.get("b")
            k = solids.by_id.get(to)
            if k is None:
                bad.append(f"a fire-alarm wire runs to {to!r}, a building not standing in the city now: its end is in mid-air")
            else:
                sid, pts, top, _bb = solids.polys[k]
                d = 0.0 if inside(b3[:2], pts) else min(seg_dist(b3[:2], pts[i], pts[(i + 1) % len(pts)]) for i in range(len(pts)))
                if d > FIXTURE_REACH_M:
                    bad.append(f"a fire-alarm wire to {to} ends {d:.1f} m off its wall, in mid-air")
                if not (top - ROOF_ALLOW_M - 1.5 <= b3[2] <= top + 0.5):
                    bad.append(f"a fire-alarm wire to {to} ends at {b3[2]} m, not at its cornice (about {top - ROOF_ALLOW_M:.1f} m)")
            src = solids.at(a3[:2])
            hit = solids.through(a3, b3, skip=set(src) | {to})
            if hit:
                bad.append(f"a fire-alarm wire to {to} passes through a building ({hit[0]})")
    for pid, it in poles.items():
        ends = degree.get(pid, [])
        if not ends:
            bad.append(f"{pid} is a telegraph pole that carries no wire")
            continue
        if len(ends) == 1:
            if pid not in guyed:
                bad.append(f"{pid} is a dead end without a guy wire")
            lv = lean_vector(it)
            away = (it["e"] - ends[0][0], it["n"] - ends[0][1])
            if lv[0] * away[0] + lv[1] * away[1] <= 0:
                bad.append(f"{pid} is a dead end that does not lean back against its span")
    return bad


def self_test(doc, solids) -> int:
    """Prove the check refuses each thing it must, on the committed file and the city as it stands."""
    fails = 0
    good = check(doc, solids)
    if good:
        print("FAIL the committed wires are not clean:", good[:3])
        fails += 1
    poles = [it for it in doc["items"] if it.get("kind") == "utility_pole"]
    lines = [w for w in doc["wires"] if w.get("kind") == "line"]
    guys = [w for w in doc["wires"] if w.get("kind") == "guy"]
    radials = [w for w in doc["wires"] if w.get("kind") == "radial"]
    byid = {it["id"]: it for it in poles}
    # a building near a span, to push a pole into and a span across
    span = lines[len(lines) // 2]
    pa = byid[span["from"]]
    bld = next(q for q in sorted(solids.near(pa["e"] - 40, pa["n"] - 40, pa["e"] + 40, pa["n"] + 40),
                                 key=lambda q: math.hypot((q[3][0] + q[3][2]) / 2 - pa["e"], (q[3][1] + q[3][3]) / 2 - pa["n"]))
               if not q[0].startswith("derrick"))
    cx, cy = (bld[3][0] + bld[3][2]) / 2, (bld[3][1] + bld[3][3]) / 2
    ux, uy = cx - pa["e"], cy - pa["n"]
    k = math.hypot(ux, uy) or 1.0
    beyond = (cx + ux / k * 30, cy + uy / k * 30)
    tall = next(q for q in solids.polys if not q[0].startswith("derrick") and q[2] > GROUND_M + 8 and (q[3][2] - q[3][0]) > 6)
    tx, ty = (tall[3][0] + tall[3][2]) / 2, (tall[3][1] + tall[3][3]) / 2
    end_guy = guys[0]
    ge = byid[end_guy["from"]]
    # the nearest rectangular footprint to a dead end: its middle is inside it
    near_end = min((q for q in solids.near(ge["e"] - 60, ge["n"] - 60, ge["e"] + 60, ge["n"] + 60)
                    if not q[0].startswith("derrick") and len(q[1]) == 4
                    and inside(((q[3][0] + q[3][2]) / 2, (q[3][1] + q[3][3]) / 2), q[1])),
                   key=lambda q: math.hypot((q[3][0] + q[3][2]) / 2 - ge["e"], (q[3][1] + q[3][3]) / 2 - ge["n"]))
    into = ((near_end[3][0] + near_end[3][2]) / 2, (near_end[3][1] + near_end[3][3]) / 2)
    cases = []

    def case(what, why, mutate):
        d = copy.deepcopy(doc)
        mutate(d)
        cases.append((what, why, d))

    case("a wire to a pole that is not there", "not anchored",
         lambda d: d["wires"].append({"from": span["from"], "to": "pole.99999", "kind": "line"}))
    case("a span through a building", "crosses a building",
         lambda d: [it.update(e=round(beyond[0], 2), n=round(beyond[1], 2)) for it in d["items"] if it["id"] == span["to"]])
    case("a pole inside a building", "stands in a building",
         lambda d: [it.update(e=round(cx, 2), n=round(cy, 2)) for it in d["items"] if it["id"] == span["from"]])
    case("a dead end with no guy", "without a guy wire",
         lambda d: d["wires"].remove(next(w for w in d["wires"] if w == end_guy)))
    case("a pole with no wire", "carries no wire",
         lambda d: d["items"].append({**pa, "id": "pole.99998", "e": pa["e"] + 0.5}))
    case("a pole leaning ten degrees", "leans",
         lambda d: [it.update(lean_deg=10.0) for it in d["items"] if it["id"] == span["from"]])
    case("a dead end leaning into its span", "does not lean back",
         lambda d: [it.update(lean_to_deg=(it.get("lean_to_deg", 0) + 180) % 360) for it in d["items"] if it["id"] == end_guy["from"]])
    case("a guy anchored in a building", "runs into a building",
         lambda d: [w.update(to=[round(into[0], 2), round(into[1], 2)]) for w in d["wires"] if w == end_guy])
    if radials:
        case("a cupola wire to a building that is gone", "not standing in the city",
             lambda d: [w.update(to="context1871_gone") for w in d["wires"] if w == radials[0]])
        case("a cupola wire ending in mid-air", "off its wall",
             lambda d: [w.update(b=[w["b"][0] + 25, w["b"][1] + 25, w["b"][2]]) for w in d["wires"] if w == radials[0]])
        case("a cupola wire through a building", "passes through",
             lambda d: d["wires"].append({**radials[0], "a": [tx - 40, ty, 4.5], "b": [tx + 40, ty, 4.5]}))
    for what, why, d in cases:
        bad = check(d, solids)
        hit = [b for b in bad if why in b]
        print(f"   {what}: {'refused' if hit else 'FAIL — not refused for it'} {(hit or bad)[:1]}")
        fails += 0 if hit else 1
    n = len(cases)
    print(f"SELF-TEST PASS: the wire check refuses all {n}" if not fails else f"SELF-TEST FAIL ({fails})")
    return 1 if fails else 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--self-test", action="store_true")
    ap.add_argument("--file", default=str(FURNITURE))
    a = ap.parse_args()
    doc = json.loads(Path(a.file).read_text())
    solids = Solids()
    if a.self_test:
        return self_test(doc, solids)
    bad = check(doc, solids)
    poles = sum(1 for it in doc.get("items", []) if it.get("kind") == "utility_pole")
    kinds = defaultdict(int)
    for w in doc.get("wires", []):
        kinds[w.get("kind")] += 1
    if bad:
        print(f"FAIL: {len(bad)} wire(s) or pole(s) to or from nowhere, or through a building:")
        for b in bad[:40]:
            print("  ", b)
        print("Re-lay with: python3 tools/lay_1871_street_furniture.py (then commit data/street_furniture/1871.json "
              "and data/street_trees/1871.json)")
        return 1
    print(f"OK: {poles} poles, {dict(kinds)}: every wire runs pole to pole or to a standing building's cornice, "
          f"every dead end guyed, none through a building ({len(solids.polys)} footprints)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
