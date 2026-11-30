#!/usr/bin/env python3
"""The 1871 river tunnels, the water crib and the Lake Tunnel (T-3887).

    python3 tools/build_tunnels_1871.py           # writes data/tunnels/1871.json
    python3 tools/build_tunnels_1871.py --check   # rebuilds in memory; fails on drift or a refusal

The owner, 2026-11-29: fill the gaps against Davis's 1871 bird's-eye view, "the LaSalle and
Washington tunnels with their open ramps" and "the water crib with the Lake Tunnel", and "we
should be able to walk or ride the crib through the tunnel".

INPUT is the authored data/tunnels/research.json: each tunnel's ends and face walls by the
streets the sources name, its documented length, grade, depth and passages, and the sources
for each. This tool finds those streets on the 1871 plan (data/context/1871.json, the 1870
Mitchell map's lines), lays each tunnel's axis down the middle of its street, works out its
roadway's fall (the documented grade from each end down to the documented floor), where its
face walls stand, and writes everything the renderer needs in the scene's metres:
data/tunnels/1871.json, drawn and walked by renderers/web/js/tunnels-1871.js.

REFUSED (--check fails): a source id that does not resolve in data/sources/; a face wall where
the roadway is not yet deep enough to pass under the arch (headway); an open cut whose walls
leave the carriageway the plan draws; a crib that is not in the lake; the output drifting from
what this tool writes.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RESEARCH = ROOT / "data/tunnels/research.json"
PLAN = ROOT / "data/context/1871.json"
HEIGHTFIELD = ROOT / "data/terrain/epochs/e1871_prefire/heightfield.json"
OUT = ROOT / "data/tunnels/1871.json"
SOURCES = ROOT / "data/sources"
FT = 0.3048
MILE = 1609.344
# Masonry over an arch's crown and under the street at a face wall (m): the arch ring, its
# backing and the street's own bed. Reconstructed: the engravings show the face wall's top
# course a little over a metre above the arch's crown.
COVER_M = 0.9
# How far the open cut's walls may come to the carriageway's edge (m): the cut must leave a
# roadway each side, as both engravings show carriages passing beside it. The plan's LaSalle
# Street jogs 1.6 m south of the Court House, so the bar is half a metre at the worst point.
ROADWAY_LEFT_M = 0.5


def r(v, k=3):
    return round(float(v), k)


def load(p):
    return json.loads(Path(p).read_text())


class Plan:
    """The 1871 plan's named street centrelines (segments by name) and widths."""

    def __init__(self, doc):
        self.by = {}
        for s in doc["streets"]:
            if s.get("name"):
                self.by.setdefault(s["name"], []).append(s)
        self.road_y = doc["surface_heights_m"]["road"]
        self.walk_y = doc["surface_heights_m"]["walk"]
        self.ground_y = doc["surface_heights_m"]["ground"]

    def segs(self, name):
        if name not in self.by:
            raise SystemExit(f"build_tunnels_1871: the 1871 plan has no street named {name!r}")
        return self.by[name]

    def cross(self, a, b):
        """Where the centrelines of two named streets cross: the nearest approach of any pair of
        their segments (the plan's junctions are not always exact)."""
        best = None
        for s in self.segs(a):
            for t in self.segs(b):
                p = seg_seg(s["a"], s["b"], t["a"], t["b"])
                if p and (best is None or p[2] < best[2]):
                    best = (p[0], p[1], p[2], s, t)
        if best is None or best[2] > 3.0:
            raise SystemExit(f"build_tunnels_1871: {a} and {b} do not meet on the plan")
        return best

    def half_road_at(self, name_list, e, n):
        """The half-width of the named street's carriageway nearest (e, n), and the offset of
        its centreline from that point (for the cut-in-roadway refusal)."""
        best = None
        for name in name_list:
            for s in self.segs(name):
                d, foot = point_seg(e, n, s["a"], s["b"])
                if best is None or d < best[0]:
                    best = (d, s["width_m"] / 2, foot)
        return best


def seg_seg(a, b, c, d):
    """Intersection of segments ab and cd (extended a little), or their nearest points."""
    x1, y1 = a; x2, y2 = b; x3, y3 = c; x4, y4 = d
    den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4)
    if abs(den) > 1e-9:
        t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / den
        u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / den
        if -0.05 <= t <= 1.05 and -0.05 <= u <= 1.05:
            return (x1 + t * (x2 - x1), y1 + t * (y2 - y1), 0.0)
    # Nearest endpoints otherwise.
    cands = []
    for p, (q0, q1) in ((a, (c, d)), (b, (c, d)), (c, (a, b)), (d, (a, b))):
        dist, foot = point_seg(p[0], p[1], q0, q1)
        cands.append((dist, foot))
    dist, foot = min(cands, key=lambda x: x[0])
    return (foot[0], foot[1], dist)


def point_seg(e, n, a, b):
    ax, ay = a; bx, by = b
    dx, dy = bx - ax, by - ay
    L2 = dx * dx + dy * dy or 1e-12
    t = max(0.0, min(1.0, ((e - ax) * dx + (n - ay) * dy) / L2))
    fx, fy = ax + t * dx, ay + t * dy
    return math.hypot(e - fx, n - fy), (fx, fy)


class Field:
    def __init__(self, meta_path):
        import array
        m = load(meta_path)
        self.m = m
        raw = (meta_path.parent / m["bin"]).read_bytes()
        a = array.array("h")
        a.frombytes(raw)
        if sys.byteorder != "little":
            a.byteswap()
        self.a = a

    def sample(self, e, n):
        m = self.m
        gx = (e - m["origin_e"]) / m["cell_m"]
        gy = (n - m["origin_n"]) / m["cell_m"]
        if gx < 0 or gy < 0 or gx > m["cols"] - 1 or gy > m["rows"] - 1:
            return None
        x0 = min(int(gx), m["cols"] - 2); y0 = min(int(gy), m["rows"] - 2)
        fx, fy = gx - x0, gy - y0
        c = m["cols"]; s = m["scale"]
        h00 = self.a[y0 * c + x0] * s; h10 = self.a[y0 * c + x0 + 1] * s
        h01 = self.a[(y0 + 1) * c + x0] * s; h11 = self.a[(y0 + 1) * c + x0 + 1] * s
        return (h00 * (1 - fx) + h10 * fx) * (1 - fy) + (h01 * (1 - fx) + h11 * fx) * fy


def source_ids(obj, out):
    if isinstance(obj, dict):
        if "id" in obj and "locator" in obj and isinstance(obj["id"], str):
            out.add(obj["id"])
        for v in obj.values():
            source_ids(v, out)
    elif isinstance(obj, list):
        for v in obj:
            source_ids(v, out)
    return out


def river_tunnel(t, plan, dress, problems):
    ax = t["axis"]
    a = plan.cross(*ax["from"])
    if "to" in ax:
        b = plan.cross(*ax["to"])
        L_doc = t["length_ft"] * FT
        A = (a[0], a[1]); B = (b[0], b[1])
        L = math.hypot(B[0] - A[0], B[1] - A[1])
        if abs(L - L_doc) > 0.06 * L_doc:
            problems.append(f"{t['id']}: the plan's ends are {L:.1f} m apart against the documented {L_doc:.1f} m")
    else:
        toward = plan.cross(*ax["toward"])
        A = (a[0], a[1])
        dx, dy = toward[0] - A[0], toward[1] - A[1]
        k = math.hypot(dx, dy)
        L = t["length_ft"] * FT
        sh = float(ax.get("shift_m", 0.0))
        A = (A[0] + sh * dy / k, A[1] - sh * dx / k)     # to the right of the way north
        B = (A[0] + dx / k * L, A[1] + dy / k * L)
    ue, un = (B[0] - A[0]) / L, (B[1] - A[1]) / L
    street = plan.road_y
    floor = -t["floor_below_water_ft"] * FT
    g = float(t["grade"])
    run = (street - floor) * g
    pw = t["passage_w_ft"] * FT
    ph = t["passage_h_ft"] * FT
    pier = t["pier_ft"] * FT
    need = ph + COVER_M
    # The roadway: down at the grade from each end to the floor; flat between.
    s0, s1 = run, L - run
    if s0 > s1:     # the two inclines meet before the floor: a V, its bottom at the middle
        s0 = s1 = L / 2
        problems.append(f"{t['id']}: the grade does not reach the documented floor inside the length")
    profile = [[0.0, street], [s0, street - s0 / g], [s1, street - (L - s1) / g], [L, street]]

    def z_at(s):
        return max(floor, street - min(s, L - s) / g)

    portals = []
    for p in t["portals"]:
        end = p["end"]
        if p.get("depth") == "headway":
            s = need * g
        else:
            # The face wall at the cross street's kerb nearer the tunnel's end.
            hit = None
            for name in ax["street"]:
                try:
                    hit = plan.cross(p["street"], name)
                    break
                except SystemExit:
                    continue
            if hit is None:
                raise SystemExit(f"build_tunnels_1871: {p['street']} does not cross {t['name']}")
            sc = (hit[0] - A[0]) * ue + (hit[1] - A[1]) * un
            half = hit[3]["width_m"] / 2
            dist = sc if end == "from" else L - sc
            s = dist - half if p.get("kerb") == "near" else dist + half
        s_abs = s if end == "from" else L - s
        depth = street - z_at(s_abs)
        if depth + 1e-6 < need:
            problems.append(f"{t['id']}: its {end} face wall stands where the roadway is {depth:.2f} m down, "
                            f"short of the {need:.2f} m the arch needs")
        portals.append(r(s_abs, 2))
    portals.sort()
    clear = dress["clear_w_ft"] * FT
    wall = dress["wall_ft"] * FT
    coping = dress["coping_w_ft"] * FT
    outer = clear / 2 + max(wall, coping)
    # The cut keeps to the carriageway, a roadway left each side.
    names = ax["street"]
    for s in [x * 2.0 for x in range(int(L / 2) + 1)]:
        if portals[0] < s < portals[1] or s < 8 or s > L - 8:
            continue    # the covered way, and the mouths, which open in the cross street
        e, n = A[0] + ue * s, A[1] + un * s
        got = plan.half_road_at(names, e, n)
        if got is None:
            continue
        off, half, _ = got
        if off + outer > half - ROADWAY_LEFT_M + 1e-6 and off < half:
            problems.append(f"{t['id']}: the open cut at s={s:.0f} m leaves less than {ROADWAY_LEFT_M} m of roadway "
                            f"(centre {off:.2f} m off, road half-width {half:.2f} m)")
            break
    lamps = []
    every = dress["lamp_every_ft"] * FT
    k = portals[0] + every / 2
    while k < portals[1]:
        lamps.append(r(k, 2)); k += every
    return {
        "id": t["id"], "name": t["name"], "opened": t["opened"],
        "a": [r(A[0], 2), r(A[1], 2)], "b": [r(B[0], 2), r(B[1], 2)],
        "u": [r(ue, 6), r(un, 6)], "length_m": r(L, 2),
        "profile": [[r(s, 2), r(z, 3)] for s, z in profile],
        "grade": g, "floor_y": r(floor, 3), "street_y": street,
        "portals": portals,
        "passage_w": r(pw, 3), "passage_h": r(ph, 3), "pier_w": r(pier, 3),
        "foot_passage": ({"side": t["foot_passage"]["side"], "w": r(t["foot_passage"]["w_ft"] * FT, 3),
                          "h": r(t["foot_passage"].get("h_ft", 10) * FT, 3),
                          "stairs": t["foot_passage"].get("stairs", []),
                          "built": bool(t["foot_passage"].get("built"))} if t.get("foot_passage") else None),
        "pump_house": bool(t.get("pump_house")),
        "pavement": t.get("pavement", "woodblock"),
        "lamps_s": lamps,
        "fire": t.get("fire"),
        "card": card_of(t, [
            ("length", f"{t['length_ft']:,} ft ({L:.0f} m on the 1870 plan)", "documented"),
            ("grade", f"1 in {int(g)} from each end to the floor", "documented"),
            ("depth", f"the roadway {t['floor_below_water_ft']} ft below the river's water under the river", "documented" if t["floor_below_water_ft"] == 32.4 else "inferred"),
            ("passages", f"two roadways {t['passage_w_ft']} ft wide and {t['passage_h_ft']} ft high, a {t['pier_ft']} ft pier between", "documented"),
            ("opened", t["opened"], "documented"),
            *([("foot passage", f"{t['foot_passage']['w_ft']} ft wide on the {'south' if t['foot_passage']['side'] == 's' else 'north'} side, "
                f"by winding stairs on {' and '.join(t['foot_passage'].get('stairs', []))}", "documented")]
              if (t.get("foot_passage") or {}).get("built") else []),
        ]),
    }


def card_of(t, rows):
    return {"rows": [{"key": k, "value": v, "grade": g} for k, v, g in rows],
            "sources": t.get("sources", []), "picture": t.get("picture"),
            "notes": [x for x in (t.get("axis", {}).get("note"), t.get("floor_note"),
                                  *(p.get("note") for p in t.get("portals", [])),
                                  (t.get("foot_passage") or {}).get("note"), t.get("pump_house_note")) if x]}


def lake(doc, plan, field, problems):
    lt = doc["lake_tunnel"]; cb = doc["crib"]
    S = lt["shore_shaft"]["at"]
    br = math.radians(lt["bearing_deg"])
    ue, un = math.sin(br), math.cos(br)
    L = lt["length_mi"] * MILE
    C = (S[0] + ue * L, S[1] + un * L)
    crib_bottom = -lt["crib_bottom_below_water_ft"] * FT
    shore_bottom = crib_bottom - lt["fall_ft_per_mi"] * FT * lt["length_mi"]
    h_shore = field.sample(*S)
    if h_shore is None or h_shore < 0.5:
        problems.append(f"the shore shaft at {S} is not on the shore's dry ground ({h_shore})")
    h_crib = field.sample(*C)
    if h_crib is not None and h_crib > -0.1:
        problems.append(f"the crib at {C[0]:.0f}, {C[1]:.0f} is not in the lake")
    for f in (0.02, 0.1, 0.5, 0.9):
        h = field.sample(S[0] + ue * L * f, S[1] + un * L * f)
        if f >= 0.1 and h is not None and h > 0:
            problems.append(f"the Lake Tunnel's line comes ashore {f * L:.0f} m out")
    w = lt["inside_w_ft"] * FT
    hgt = lt["inside_h_ft"] * FT
    crib_top = cb["above_water_ft"] * FT
    crib_h = cb["height_ft"] * FT
    ks = lt["keystone"]["from_shore_mi"] * MILE
    out_tunnel = {
        "id": lt["id"], "name": lt["name"], "opened": lt["opened"],
        "shore": [r(S[0], 2), r(S[1], 2)], "crib": [r(C[0], 2), r(C[1], 2)],
        "u": [r(ue, 6), r(un, 6)], "bearing_deg": lt["bearing_deg"], "length_m": r(L, 2),
        "bottom_shore_y": r(shore_bottom, 3), "bottom_crib_y": r(crib_bottom, 3),
        "inside_w": r(w, 3), "inside_h": r(hgt, 3), "brick": r(lt["brick_in"] * 0.0254, 3),
        "shaft_d": r(lt["shaft_d_ft"] * FT, 3), "shore_ground_y": r(h_shore if h_shore is not None else plan.ground_y, 3),
        "keystone_s": r(ks, 1), "keystone_text": lt["keystone"]["text"],
        "cars": lt["railway"]["cars"],
        "card": {"rows": [
            {"key": "length", "value": f"{lt['length_mi']} miles, in a straight line from the shore shaft", "grade": "documented"},
            {"key": "bearing", "value": "some two points north of east", "grade": "documented"},
            {"key": "bore", "value": "5 ft wide, 5 ft 2 in high, brick 8 in thick in two rings", "grade": "documented"},
            {"key": "depth", "value": "66 ft under the water at the crib, falling 2 ft a mile to the shore", "grade": "documented"},
            {"key": "opened", "value": "water first let in 25 March 1867", "grade": "documented"},
            {"key": "dry", "value": lt["dry_liberty"], "grade": "reconstructed"},
            {"key": "shore shaft", "value": lt["shore_shaft"]["note"], "grade": lt["shore_shaft"]["grade"]},
        ], "sources": lt["sources"], "notes": [lt["bearing_note"], lt["railway"]["note"], lt["keystone"]["note"]]},
    }
    out_crib = {
        "id": cb["id"], "name": cb["name"], "at": [r(C[0], 2), r(C[1], 2)],
        "r_circ": r(cb["circle_d_ft"] * FT / 2, 3), "top_y": r(crib_top, 3), "bottom_y": r(crib_top - crib_h, 3),
        "walls_apart": r(cb["walls_apart_ft"] * FT, 3), "well_r": r(cb["well_d_ft"] * FT / 2, 3),
        "armour_w": r(cb["armour"]["each_way_ft"] * FT, 3), "armour_down": r(cb["armour"]["down_ft"] * FT, 3),
        "angle_bearing_deg": lt["bearing_deg"],
        "house": {k: v for k, v in cb["house"].items() if k != "note"},
        "keeper": ({"dress_of": cb["keeper"]["figure"]["dress_of"], "basis": cb["keeper"]["figure"]["basis"]}
                   if cb["keeper"].get("figure") else None),
        "card": {"rows": [
            {"key": "form", "value": "a pentagon in a circle 98 1/2 ft across, 40 1/2 ft high, three timber walls 11 ft apart, filled with stone", "grade": "documented"},
            {"key": "above water", "value": "12 ft", "grade": "documented"},
            {"key": "armour", "value": "iron 2 1/2 in thick on each angle, 2 ft each way, 12 ft down", "grade": "documented"},
            {"key": "house", "value": cb["house"]["note"], "grade": "reconstructed"},
            {"key": "angles", "value": cb["rotation_note"], "grade": "reconstructed"},
            {"key": "keeper", "value": cb["keeper"]["note"], "grade": "documented"},
        ], "sources": cb["sources"], "notes": []},
    }
    return out_tunnel, out_crib


def build():
    doc = load(RESEARCH)
    plan = Plan(load(PLAN))
    field = Field(HEIGHTFIELD)
    problems = []
    known = {p.stem for p in SOURCES.glob("*.json")}
    for sid in sorted(source_ids(doc, set())):
        if sid not in known:
            problems.append(f"source {sid!r} does not resolve in data/sources/")
    rivers = [river_tunnel(t, plan, doc["river_tunnel_dress"], problems) for t in doc["river_tunnels"]]
    d = doc["river_tunnel_dress"]
    lake_tunnel, crib = lake(doc, plan, field, problems)
    out = {
        "_doc": "GENERATED by tools/build_tunnels_1871.py from data/tunnels/research.json and the 1871 plan. Do not hand-edit.",
        "kind": "tunnels_1871", "ticket": doc["ticket"], "liberty": doc["liberty"],
        "inputs_sha256": hashlib.sha256(RESEARCH.read_bytes() + PLAN.read_bytes()).hexdigest(),
        "street_y": plan.road_y, "walk_y": plan.walk_y, "ground_y": plan.ground_y,
        "dress": {"clear_w": r(d["clear_w_ft"] * FT, 3), "wall": r(d["wall_ft"] * FT, 3),
                  "coping_w": r(d["coping_w_ft"] * FT, 3), "coping_up": r(d["coping_up_ft"] * FT, 3),
                  "rail_h": r(d["rail_h_ft"] * FT, 3), "rail_post": r(d["rail_post_ft"] * FT, 3),
                  "end_pier": r(d["end_pier_ft"] * FT, 3), "note": d["note"]},
        "river_tunnels": rivers, "lake_tunnel": lake_tunnel, "crib": crib,
        "gas_lamps": doc["gas_lamps"],
    }
    return out, problems


def dump(v):
    return (json.dumps(v, indent=1, ensure_ascii=False) + "\n").encode()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    out, problems = build()
    body = dump(out)
    if problems:
        for p in problems:
            print(f"build_tunnels_1871: REFUSED — {p}")
        if a.check:
            sys.exit(1)
    if a.check:
        if not OUT.exists() or OUT.read_bytes() != body:
            print("build_tunnels_1871: data/tunnels/1871.json drifts from what the tool writes — run "
                  "python3 tools/build_tunnels_1871.py")
            sys.exit(1)
        lt = out["lake_tunnel"]
        print(f"build_tunnels_1871: ok — {len(out['river_tunnels'])} river tunnels, the crib "
              f"{lt['length_m']:.0f} m out at {lt['crib'][0]:.0f}, {lt['crib'][1]:.0f}")
        return
    if problems:
        sys.exit(1)
    OUT.write_bytes(body)
    print(f"build_tunnels_1871: wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
