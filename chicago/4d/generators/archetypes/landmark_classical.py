"""T-4474. Optional joinery and masonry profiles for landmark_1871.

Dimensions, counts, signs and evidence live in the composition. All runs follow
the parent wall's s (left to right), z (up), d (out) frame.
"""
from archetypes import landmark_1871 as lm


def _panel(m, fr, mat, a, b, z0, z1, d, conf):
    m.quad(mat, fr.p(a, z0, d), fr.p(b, z0, d), fr.p(b, z1, d), fr.p(a, z1, d), conf, fr.out)


def sash(m, fr, o, ring, spring, depth, conf, trim):
    """Divided lights in a cut opening, including a glazed surround to a single door."""
    s, z, w = o["s"], o["zs"], o["w"]
    a, b, top = s - w / 2, s + w / 2, z + o["h"]
    for mat, d in (("backing", -depth - 0.04), ("glass", -depth)):
        m.face(mat, [fr.p(*q, d) for q in ring], conf, fr.out)
    grid = o["pane_grid"]
    rail = -depth + 0.015
    paint = o.get("paint", "wood_white")
    for edge in (a, b):
        x0, x1 = (edge - 0.095, edge + 0.02) if edge == a else (edge - 0.02, edge + 0.095)
        fr.fbox(m, trim, x0, x1, z, spring, -0.03, 0.06, conf, skip=lm._BACK())
    if o["kind"] in ("flat", "door_flat"):
        fr.fbox(m, trim, a - 0.095, b + 0.095, top, top + 0.095, -0.03, 0.06, conf, skip=lm._BACK())
    if o.get("shutters"):
        for x in (a - 0.105 - w * 0.46, b + 0.105):
            end = x + w * 0.46
            fr.fbox(m, "paint_black", x, end, z, spring, 0, 0.085, conf, skip=lm._BACK())
            if not lm._LIGHT:
                count = round((spring - z) / 0.10)
                for j in range(1, count):
                    h = z + j * (spring - z) / count
                    _panel(m, fr, "grime", x + 0.045, end - 0.045, h - 0.015, h, 0.10, conf)
    if o.get("leaf"):
        width, height = o["leaf"]
        left, right = s - width / 2, s + width / 2
        spring = z + height
        # The transom spans the full opening. The side lights sit on panelled aprons.
        _panel(m, fr, paint, a, b, spring - 0.05, spring + 0.075, rail, conf)
        for lo, hi in ((a, left), (right, b)):
            _panel(m, fr, paint, lo, hi, z, z + height * 0.37, rail, conf)
            for j in range(1, 4):
                h = z + height * (0.37 + j * 0.1575)
                _panel(m, fr, paint, lo, hi, h, h + 0.035, rail, conf)
        for j in range(1, grid[0]):
            x = a + w * j / grid[0]
            _panel(m, fr, paint, x - 0.02, x + 0.02, spring + 0.075, top, rail, conf)
        fr.fbox(m, paint, left, right, z, spring, rail, rail + 0.06, conf, skip=lm._BACK())
        for x in (left, s):
            for y0, y1 in ((0.09, 0.23), (0.34, 0.79), (0.85, 0.94)):
                lo, hi = z + y0 * height, z + y1 * height
                _panel(m, fr, "wood_trim", x + 0.07, x + width / 2 - 0.07, lo, hi, rail + 0.072, conf)
                _panel(m, fr, paint, x + 0.10, x + width / 2 - 0.10, lo + 0.03, hi - 0.03, rail + 0.085, conf)
    elif o.get("transom"):
        h = z + o["transom"]
        _panel(m, fr, paint, a, b, h, h + 0.105, rail, conf)
        _panel(m, fr, paint, s - 0.046, s + 0.046, z, h, rail, conf)
        _panel(m, fr, paint, a, b, z, z + 0.33, rail, conf)
    elif not lm._LIGHT:
        nx, ny = grid
        for j in range(1, nx):
            x = a + w * j / nx
            _panel(m, fr, paint, x - 0.017, x + 0.017, z, top if 2 * j == nx else spring, rail, conf)
        for j in range(1, ny):
            h = z + (spring - z) * j / ny
            half = 0.034 if j % 2 == 0 else 0.018
            _panel(m, fr, paint, a, b, h - half, h + half, rail, conf)


def barrel_dormer(m, fr, s, z, inset, run, spec, conf, cov):
    """A rounded housing returning into the mansard, with a projecting archivolt."""
    r = spec["w"] / 2
    spring = z + spec["h"] - r
    front, back = spec["projection"], -inset - run - 0.04

    # the light's head and the hood over it turn on one centre, chord for chord
    chords = lm._chords("round", 2 * r, 8, spring)

    def outline(radius):
        return ([(s - radius, z)] + lm._arc({"kind": "round", "chords": chords}, s - radius, s + radius, spring)
                + [(s + radius, z)])

    # Glazing sits ahead of the entire slope. Carry the cheeks and hood back
    # to the curb and close the end above the deck.
    inner, outer = outline(r), outline(r + 0.27)
    m.face(cov, [fr.p(*p, back) for p in outer], conf, lm._mul(fr.out, -1))
    for mat, d in (("backing", front - 0.16), ("glass", front - 0.14)):
        m.face(mat, [fr.p(*p, d) for p in inner], conf, fr.out)
    for i in range(1, len(inner)):
        a, b = inner[i - 1:i + 1]
        c, e = outer[i - 1:i + 1]
        m.quad("stone_trim", fr.p(*a, front), fr.p(*b, front), fr.p(*e, front), fr.p(*c, front), conf, fr.out)
        if i in (1, len(inner) - 1):   # the cheeks: upright, flat
            hint = lm._add(lm._mul((*fr.t, 0), c[0] - a[0]), (0, 0, c[1] - a[1]))
            m.quad(cov, fr.p(*c, back), fr.p(*e, back), fr.p(*e, front), fr.p(*c, front), conf, hint)
            m.quad("stone_trim", fr.p(*a, front - 0.16), fr.p(*b, front - 0.16),
                   fr.p(*b, front), fr.p(*a, front), conf, lm._mul(hint, -1))
    # the hood's back and the head's soffit, shaded round the head's centre
    lm.curved_band(m, cov, fr, outer[1:-1], (s, spring), back, front, conf, -1.0)
    lm.curved_band(m, "stone_trim", fr, inner[1:-1], (s, spring), front - 0.16, front, conf, 1.0)
    h = (spring + z) / 2
    _panel(m, fr, "sash", s - r, s + r, h, h + 0.085, front - 0.115, conf)
    for x in (s - r - 0.135, s + r + 0.135):
        for base in (z, spring - 0.12):
            fr.fbox(m, "stone_trim", x - 0.22, x + 0.22, base, base + 0.17, 0, front + 0.09, conf)
    lm.finial(m, {"at": fr.p(s, spring + r + 0.23, front - 0.13), "h": 0.60, "w": 0.27}, conf)


def _rake(m, fr, length, z, rise, eave, conf):
    for end in (0, length):
        for lift, depth in ((0, eave), (0.15, eave - 0.04)):
            m.quad("wood_white", fr.p(end, z - lift, depth), fr.p(length / 2, z + rise - lift, depth),
                   fr.p(length / 2, z + rise - lift - 0.15, depth), fr.p(end, z - lift - 0.15, depth),
                   conf, fr.out)
        for lift, back, front in ((0.15, eave - 0.04, eave), (0.30, 0.0, eave - 0.04)):
            m.quad("wood_white", fr.p(end, z - lift, back), fr.p(length / 2, z + rise - lift, back),
                   fr.p(length / 2, z + rise - lift, front), fr.p(end, z - lift, front), conf, (0, 0, -1))


def _porch_trim(m, c, spec, conf):
    for porch in c["porches"]:
        # Mouldings on three faces, the raised panels on the two returns.
        block = c["blocks"][porch["block"]]
        fr, _ = lm.face_frame(block["box"], porch["face"])
        p = fr.p(porch["s0"], 0)
        q = fr.p(porch["s1"], 0, porch["depth"])
        box = [min(p[0], q[0]), min(p[1], q[1]), max(p[0], q[0]), max(p[1], q[1])]
        z = porch["z0"] + porch["h"] + porch["slab"]
        sides = (porch["face"], "N", "S")
        pediment = next(g for g in c["pediments"] if g["face"] == porch["face"])
        front, width = lm.face_frame(box, porch["face"])
        _rake(m, front, width, z + 0.05, pediment["h"], 0.25, conf)
        for lift, width in ((-porch["slab"], 0.13), (-0.25, 0.10), (-0.08, 0.25)):
            lm.sweep_box(m, "wood_white", box, sides, z + lift,
                         [(0, 0), (width, 0.04), (width, 0.13), (0, 0.13)], conf)
        for side in ("N", "S"):
            fr, length = lm.face_frame(box, side)
            top = z + spec["parapet_h"]
            fr.fbox(m, "wood_white", 0, length, z, top, -0.15, 0.055, conf)
            for h in (z + 0.06, top - 0.14):
                fr.fbox(m, "wood_white", -0.05, length + 0.05, h, h + 0.14, -0.17, 0.13, conf)
            for x in (0.1, length / 2, length - 0.1):
                fr.fbox(m, "wood_white", x - 0.09, x + 0.09, z, top + 0.035, -0.17, 0.12, conf)


def _cupola(m, c, spec, conf):
    tower = c["towers"][spec["tower"]]
    st = tower["stages"][0]
    x, y = tower["at"]
    r = st["w"] / 2
    box = (x - r, y - r, x + r, y + r)
    base, top = tower["z0"] + spec["plinth"], tower["z0"] + st["h"]
    for z in (base, top - 0.36):
        lm.sweep_box(m, "wood_white", box, "NESW", z,
                     [(0, -0.1), (0.09, -0.1), (0.25, 0), (0.25, 0.08), (0, 0.08)], conf)
    for face in "NESW":
        fr, length = lm.face_frame(box, face)
        for x in (0.27, length - 0.27):
            fr.fbox(m, "wood_white", x - 0.14, x + 0.14, base, top, 0, 0.10, conf)
            for offset in (-0.16, 0.16):
                lm._console(m, fr, x + offset, top - 0.04, 0.34, 0.45, 0.16, "wood_white", conf)


def dress(m, c, spec, conf):
    kind = spec["kind"]
    if kind == "cupola":
        _cupola(m, c, spec, conf)
    elif kind == "porticoes":
        _porch_trim(m, c, spec, conf)
    elif kind == "gable_sash":
        block = c["blocks"][spec["block"]]
        for side in spec["sides"]:
            fr, length = lm.face_frame(block["box"], side)
            _rake(m, fr, length, lm.storey_z(block)[-1] + 0.08,
                  block["roof"]["h"], block["roof"]["eave"], conf)
            frame = lm.Frame(fr.p(0, 0, 0.12)[:2], fr.t, fr.n)
            lm.opening_fill(m, frame, dict(spec, kind="round", s=length / 2, depth=0.05,
                                           reveal="wood_white", hood="arch"), conf, "wood_white")
    elif kind == "piers":
        block = c["blocks"][spec["block"]]
        fr, _ = lm.face_frame(block["box"], spec["face"])
        top = lm.storey_z(block)[-1] - 0.28
        face = block["faces"][spec["face"]]
        if spec.get("frieze"):
            for centre in face["bays"]["at"]:
                for j in range(-5, 6, 2 if lm._LIGHT else 1):
                    x = centre + 0.17 * j
                    fr.fbox(m, "stone_trim", x - 0.035, x + 0.035, top - 1.18, top - 0.65,
                            0.0, 0.115, conf, skip=(2, "top"))
        for pilaster in face["pilasters"]:
            s, w, d = pilaster["s"], pilaster["w"], pilaster["proj"]
            lm._console(m, fr, s, top, spec["drop"], block["cornice"]["proj"], w, "stone_trim", conf)
            z = top - spec["drop"] * 0.75
            fr.fbox(m, "stone_trim", s - w * 0.6, s + w * 0.6, z, z + 0.2, 0, d + 0.13, conf)
            if not lm._LIGHT:
                for j in (-1, 0, 1):
                    x = s + w * j * 0.32
                    fr.fbox(m, "stone_trim", x - 0.032, x + 0.032, spec["base"], z,
                            d - 0.01, d + 0.06, conf, skip=(2, "bottom", "top"))
    else:
        raise ValueError(f"Unknown classical_trim kind {kind!r}")
