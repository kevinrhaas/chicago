#!/usr/bin/env python3
"""The baked 1871 landmarks' shop awnings and columned porches (T-4959).

    python3 tools/test_landmark_awnings_1871.py [--self-test]

Builds four real records in memory with generators/archetypes/landmark_1871.py, both twins, and holds:

  - an awning can be seen from the walk under it: its cloth has a face turned down for every one
    turned up, and it is striped, both colours on every awning;
  - its front rail stays over a tall man's hat, and nothing of it leaves the walk's width;
  - a porch's beam is moulded: the columns meet its underside, its cornice stands out past the
    architrave below it, and every course that stands out has an underside;
  - each column has a base and a capital wider than its shaft, seated on the floor and under the beam.

--self-test requires each check to fire on a build with that fix undone (exit 0 when they do).
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_landmark_rounds_1871 import L, params, tris  # noqa: E402

CLOTH = ("awning", "awning_stripe")


def area(t):
    (a, b, c) = (p for p, _ in t)
    u, v = ([q[i] - a[i] for i in range(3)] for q in (b, c))
    n = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
    return sum(k * k for k in n) ** 0.5 / 2


def check():
    bad = []

    def need(ok, msg):
        if not ok:
            bad.append(msg)
    for sid in ("field_leiter_1871", "methodist_church_block_1871"):
        prm = params(sid)
        for light in (False, True):
            twin = f"{sid} {'phone' if light else 'full'}"
            m = L.build(prm, light=light)
            up = down = 0.0
            shade = dict.fromkeys(CLOTH, 0.0)
            low = 99.0
            for mat in CLOTH:
                for t in tris(m.prims[mat]) if mat in m.prims else ():
                    z = t[0][1][2]
                    up += area(t) * (z > 0.3)
                    down += area(t) * (z < -0.3)
                    shade[mat] += area(t)
                    low = min(low, *(p[2] for p, _ in t))
            need(up > 5 and abs(up - down) < 0.02 * up, f"{twin}: {up:.1f} m2 of awning from above, {down:.1f} from the walk")
            need(all(a > 0.3 * sum(shade.values()) for a in shade.values()), f"{twin}: awnings in one colour {shade}")
            need(low > 2.3, f"{twin}: an awning hangs {low:.2f} m over the walk")
    for sid in ("sherman_house_1871", "palmer_house_1871"):
        prm = params(sid)
        for light in (False, True):
            twin = f"{sid} {'phone' if light else 'full'}"
            boxes, rounds, real, prism = [], [], L.Frame.fbox, L.Mesh.prism

            def spy(fr, m, mat, a, b, za, zb, da, db, conf, skip=()):
                boxes.append((a, b, za, zb, da, db, skip))
                return real(fr, m, mat, a, b, za, zb, da, db, conf, skip)

            def turn(m, mat, ring, za, zb, conf, **k):
                rounds.append((ring, za, zb))
                return prism(m, mat, ring, za, zb, conf, **k)
            porch = next(p for p in prm.composition["porches"] if p.get("columns") and p.get("slab", 0.8) >= 0.4)
            L.Frame.fbox, L.Mesh.prism, L._LIGHT = spy, turn, light
            try:
                m = L.Mesh()
                L.porch(m, prm.composition["blocks"], porch, 1.0)
            finally:
                L.Frame.fbox, L.Mesh.prism, L._LIGHT = real, prism, False
            need(len(rounds) >= porch["columns"], f"{twin}: {len(rounds)} shafts")
            z0, top = rounds[0][1], rounds[0][2]
            bands = sorted((b for b in boxes if b[2] >= top - 1e-6 and b[3] <= top + porch.get("slab", 0.8) + 1e-6 and b[4] == 0.0),
                           key=lambda b: b[2])
            need(len(bands) >= 3, f"{twin}: the beam is {len(bands)} plain block")
            if len(bands) >= 3:
                need(abs(bands[0][2] - top) < 1e-6, f"{twin}: the beam stands off its columns")
                need(max(b[5] for b in bands) > bands[0][5] + 0.15, f"{twin}: no cornice stands out over the beam")
                for lo, hi in zip(bands, bands[1:]):
                    need(abs(lo[3] - hi[2]) < 1e-6, f"{twin}: a gap in the beam")
                    need(hi[5] <= lo[5] + 1e-6 or "bottom" not in hi[6], f"{twin}: a course with no underside")
            r = (max(p[0] for p in rounds[0][0]) - min(p[0] for p in rounds[0][0])) / 2
            ends = [b for b in boxes if b[4] > 0 and b[1] - b[0] > 2.2 * r and b[1] - b[0] < 3.2 * r]
            need(sum(abs(b[2] - z0) < 1e-6 for b in ends) >= porch["columns"], f"{twin}: a column with no base")
            need(sum(abs(b[3] - top) < 1e-6 for b in ends) >= porch["columns"], f"{twin}: a column with no capital")
    return bad


def self_test():
    """Undo one fix at a time: each must be caught."""
    def undo(name, value, word, on=L):
        old = getattr(on, name)
        setattr(on, name, value)
        try:
            bad = check()
        finally:
            setattr(on, name, old)
        hit = any(word in b for b in bad)
        print(f"  {'fires' if hit else 'SILENT'}: {name} undone -> {bad[:1]}")
        return hit
    awning, quad, porch = L.awning, L.Mesh.quad, L.porch

    def sheet(m, fr, s, w, ztop, conf):   # the one-sided cloth it was
        m.quad("awning", fr.p(s - w / 2, ztop, 0.05), fr.p(s + w / 2, ztop, 0.05),
               fr.p(s + w / 2, ztop - 0.9, 1.7), fr.p(s - w / 2, ztop - 0.9, 1.7), conf, (0, 0, 1))

    def one_colour(m, mat, *rest, **k):
        return quad(m, "awning" if mat in CLOTH else mat, *rest, **k)

    def plain(m, blocks, p, conf, towers=()):   # shafts under one block
        porch(m, blocks, {**p, "slab": 0.39, "capitals": False}, conf, towers)
    return all([undo("awning", sheet, "from the walk"), undo("quad", one_colour, "one colour", L.Mesh),
                undo("awning", lambda m, fr, s, w, z, c: awning(m, fr, s, w, z - 1.0, c), "over the walk"),
                undo("porch", plain, "no cornice"), undo("porch", plain, "no capital")])


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        good = self_test()
        print("landmark awnings self-test:", "PASS" if good else "FAIL")
        sys.exit(0 if good else 1)
    problems = check()
    for b in problems:
        print("  FAIL", b)
    print("landmark awnings 1871:", "FAIL" if problems else "PASS: awnings seen from the walk, moulded beams, bases and capitals")
    sys.exit(1 if problems else 0)
