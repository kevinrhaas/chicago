#!/usr/bin/env python3
"""The baked 1871 landmarks' round things (the smoothing sweep, round 3).

    python3 tools/test_landmark_rounds_1871.py [--self-test]

Builds five real records in memory with generators/archetypes/landmark_1871.py, both twins, and holds:

  - the Great Central depot's portal arches are struck in 32 chords on the full twin and 24 on
    the phone's, its shed's door arches in 16 on both;
  - its shed roof is one curve: no face stands inside it where two slabs meet (they glinted
    through the crown as a dashed line), and no crease is left between two gently bent slabs;
  - the dark panel behind a window in a solid wall is two triangles, covers its opening, and
    never reaches past the wall that hides it (Crosby's Opera House);
  - the Court House dome turns in 32 sides on the full twin, 16 on the phone's;
  - a grave's mound is as long, broad and high as its record says, and heaped, not a hipped house.

--self-test requires each check to fire on a build with that fix undone (exit 0 when they do).
"""
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "generators"))
from archetypes import landmark_1871 as L  # noqa: E402
from archetypes import landmark_1871_params as P  # noqa: E402


def params(sid):
    st = json.loads((ROOT / "data" / "structures" / f"{sid}.json").read_text())
    return P.from_phase(st["phases"][0], st)


def heads(prm, light):
    """The chord count of every head `_arc` strikes in a build, by the opening's width."""
    seen, real = {}, L._arc

    def spy(o, a, b, zt):
        out = real(o, a, b, zt)
        seen.setdefault(round(b - a, 2), set()).add(len(out) - 1)
        return out
    L._arc = spy
    try:
        mesh = L.build(prm, light=light)
    finally:
        L._arc = real
    return seen, mesh


def tris(prim):
    for i in range(0, len(prim.idx), 3):
        yield [(prim.pos[k], prim.nrm[k]) for k in prim.idx[i:i + 3]]


def check():
    bad = []

    def need(ok, msg):
        if not ok:
            bad.append(msg)
    depot = params("great_central_depot_1871")
    for light, portal in ((False, 32), (True, 24)):
        twin = "phone" if light else "full"
        seen, m = heads(depot, light)
        need(seen.get(13.0) == {portal}, f"depot {twin}: the middle portal's chords {seen.get(13.0)}")
        need(seen.get(3.2) == {16}, f"depot {twin}: the shed doors' chords {seen.get(3.2)}")
        # the roof: tin above the eaves, every upright face at the eave or a gable end
        inside, by_corner = 0, {}
        for t in tris(m.prims["tin"]):
            n = t[0][1]
            xs = [p[0] for p, _ in t]
            if abs(n[2]) < 0.05 and max(xs) - min(xs) < 1e-3 and 0.5 < xs[0] < 50.0 \
                    and max(p[2] for p, _ in t) <= 16.3 + 1e-6:   # (the vent along its crown stands above)
                inside += 1
            for p, q in t:
                if q[2] > 0.3 and p[2] > 9.6:
                    by_corner.setdefault(tuple(round(v, 3) for v in p), set()).add(tuple(round(v, 2) for v in q))
        need(inside == 0, f"depot {twin}: {inside} triangles stand inside the shed roof")
        split = sum(len(v) > 1 for v in by_corner.values())
        need(split == 0, f"depot {twin}: {split} corners of the shed roof keep a crease")
    crosby = params("crosbys_opera_house_1871")
    seen, real = [], L._dark_panel

    def spy(m, fr, o, ring, depth, conf):
        pr = m._prim("backing")
        k, j = len(pr.idx), len(pr.pos)
        real(m, fr, o, ring, depth, conf)
        if o.get("panel"):
            s = [(p[0] - fr.o[0]) * fr.t[0] + (p[1] - fr.o[1]) * fr.t[1] for p in pr.pos[j:]]
            seen.append((o, (len(pr.idx) - k) // 3, min(s), max(s), max(p[2] for p in pr.pos[j:])))
    L._dark_panel = spy
    try:
        L.build(crosby)
    finally:
        L._dark_panel = real
    need(len(seen) >= 50, f"Crosby's: {len(seen)} dark panels")
    need(all(n == 2 for _, n, *_ in seen), "Crosby's: a dark panel costs more than two triangles")
    for o, _, a, b, top in seen:
        lo, hi, head = o["panel"]
        oa, ob, oz = o["s"] - o["w"] / 2, o["s"] + o["w"] / 2, o["zs"] + o["h"]
        need(a <= oa + 1e-6 and b >= ob - 1e-6 and top >= oz - 1e-6, "Crosby's: a dark panel leaves its opening bare")
        need(a >= min(lo, oa) - 1e-6 and b <= max(hi, ob) + 1e-6 and top <= max(head, oz) + 1e-6,
             "Crosby's: a dark panel reaches past its wall")
    court = params("cook_county_court_house_1871")
    x, y = next(t for t in court.composition["towers"] if t.get("plan") == "round")["at"]
    for light, sides in ((False, 32), (True, 16)):
        m = L.build(court, light=light)
        ring = {}
        for p in m.prims["tin_dark"].pos:
            r = math.hypot(p[0] - x, p[1] - y)
            if r > 1.0:
                ring.setdefault((round(r, 2), round(p[2], 2)), set()).add(round(math.atan2(p[1] - y, p[0] - x), 3))
        most = max(len(v) for k, v in ring.items() if k[1] > 40)
        need(most == sides, f"Court House {'phone' if light else 'full'}: its dome turns in {most} sides")
    for sid in ("old_city_cemetery_1871", "catholic_cemetery_1871"):
        g = next(b for b in params(sid).composition["blocks"] if b.get("wall") == "sod")
        for light in (False, True):
            m = L.Mesh()
            L._LIGHT = light
            try:
                L.grave_mound(m, g, 1.0)
            finally:
                L._LIGHT = False
            pos, e = m.prims["sod"].pos, g["roof"]["eave"]
            for k in (0, 1):
                size = max(p[k] for p in pos) - min(p[k] for p in pos)
                want = g["box"][k + 2] - g["box"][k] + 2 * e
                need(want - 0.12 < size <= want + 1e-6, f"{sid}: a mound {size:.2f} m on its axis {k} for {want:.2f}")
            high = max(p[2] for p in pos)
            need(abs(high - g["storeys"][0] - g["roof"]["h"]) < 0.04, f"{sid}: a mound {high:.2f} m high")
            need(all(n[2] > 0.1 for n in m.prims["sod"].nrm), f"{sid}: a mound with an upright wall")
    return bad


def self_test():
    def undo(name, value, word):
        old = getattr(L, name)
        setattr(L, name, value)
        try:
            bad = check()
        finally:
            setattr(L, name, old)
        hit = any(word in b for b in bad)
        print(f"  {'fires' if hit else 'SILENT'}: {name} undone -> {bad[:1]}")
        return hit

    def plain(m, specs, conf_of):
        for s in specs:
            L.slab(m, s, conf_of(s))

    def outline(m, fr, o, ring, depth, conf):
        m.face("backing", [fr.p(q[0], q[1], -depth - 0.4) for q in ring], conf, fr.out)

    def hipped(m, b, conf):
        L.roof(m, b, L.block_faces(m, b, conf), conf, ["S", "E", "N", "W"])
    ok = [undo("HEAD_CHORDS_LIGHT", {"round": (), "segment": (), "pointed": ()}, "chords"),
          undo("slabs", plain, "inside the shed roof"), undo("_dark_panel", outline, "two triangles"),
          undo("grave_mound", hipped, "upright wall")]
    return all(ok)


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        good = self_test()
        print("landmark rounds self-test:", "PASS" if good else "FAIL")
        sys.exit(0 if good else 1)
    problems = check()
    for b in problems:
        print("  FAIL", b)
    print("landmark rounds 1871:", "FAIL" if problems else "PASS: arches, shed roof, dark panels, dome and mounds")
    sys.exit(1 if problems else 0)
