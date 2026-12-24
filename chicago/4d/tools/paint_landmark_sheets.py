#!/usr/bin/env python3
"""paint_landmark_sheets.py — letter a landmark's painted boards into one sheet (T-3888).

A ball ground's fence advertisements, its club's signs, its scoreboard and its flag are
painted boards: words, not carpentry. `data/landmarks/sheets/<name>.json` lists them (each
board's size in metres, its ground and letter colours, its lines of words and their face);
this tool letters every board, at the spec's `px_per_m`, into one JPEG atlas and writes the
board -> UV rectangle layout beside it:

    assets/textures/landmark_1871_sheets/<name>.jpg
    assets/textures/landmark_1871_sheets/<name>.json

The landmark generator (generators/archetypes/landmark_1871.py, `lettered`) maps each
board's rectangle onto the quad its record places. The faces are the period sign faces the
1871 shop signs already ship (renderers/web/fonts/sign-*.woff2), so the boards read like the
city's own signs: a fat face, an Egyptian slab, a Tuscan slab, a roman and a condensed sans.

The sheet is committed, so the generator's bytes never depend on this machine's FreeType:
run this tool only when a spec changes, then re-emit the landmark.

    python3 tools/paint_landmark_sheets.py [name ...]
"""

from __future__ import annotations

import io
import json
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
SPECS = ROOT / "data" / "landmarks" / "sheets"
OUT = ROOT / "assets" / "textures" / "landmark_1871_sheets"
FONTS = ROOT / "renderers" / "web" / "fonts"
FACE = {"roman": "sign-old-standard-700.woff2", "fat": "sign-abril-fatface-400.woff2",
        "egyptian": "sign-alfa-slab-one-400.woff2", "tuscan": "sign-alfa-slab-one-400.woff2",
        "condensed": "sign-anton-400.woff2", "italic": "sign-old-standard-400-italic.woff2",
        "roman_plain": "sign-old-standard-400.woff2",
        # T-4194: a round geometric sans (circular O and C, plain stems), for letters cut in
        # stone in that style (the Couch tomb's name); its weight is the line's `weight`
        "geometric": "jost.woff2"}
PAD = 4   # px of bleed round each board, so a mip never samples its neighbour


def _rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def _mix(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def _font(face, px):
    return ImageFont.truetype(str(FONTS / FACE.get(face, FACE["roman"])), max(6, round(px)))


def _fit(draw, text, face, px, width):
    """The face at `px` high, condensed in size until the line fits `width`."""
    f = _font(face, px)
    while px > 6 and draw.textlength(text, font=f) > width:
        px *= 0.94
        f = _font(face, px)
    return f


def _weather(im, rng, seams_px, ground):
    """Board seams, a little grain and the paint's wear: the boards are weathered wood."""
    d = ImageDraw.Draw(im)
    w, h = im.size
    if seams_px:
        x = seams_px
        while x < w:
            d.line([(x, 0), (x, h)], fill=_mix(ground, (20, 16, 12), 0.35), width=1)
            x += seams_px
    for _ in range(int(w * h / 90)):
        x, y = rng.randrange(w), rng.randrange(h)
        c = _mix(ground, (40, 34, 26) if rng.random() < 0.6 else (250, 246, 236), rng.uniform(0.05, 0.22))
        d.point((x, y), fill=c)
    for _ in range(int(w / 30)):   # vertical streaks where the rain ran
        x = rng.randrange(w)
        y0 = rng.randrange(h)
        d.line([(x, y0), (x, min(h, y0 + rng.randrange(4, max(5, h // 2))))],
               fill=_mix(ground, (60, 52, 42), 0.18), width=1)


def _brick(im, rng, spec, ppm, ground):
    """A sign painted on a brick wall (T-4159, the Western News Company's name on Booksellers'
    Row): the wall's courses showing through the paint, as `spec` gives them: `course_m` (a
    course with its joint), `mortar` (the joints' colour) and `show` (how far they read
    through, 0 to 1). Running bond: every course's joints are offset half a brick."""
    d = ImageDraw.Draw(im)
    w, h = im.size
    course = max(2.0, spec.get("course_m", 0.075) * ppm)
    brick = course * spec.get("brick_courses", 3.0)   # a stretcher is about three courses long
    joint = _mix(ground, _rgb(spec.get("mortar", "#6a5a4c")), spec.get("show", 0.3))
    y, row = 0.0, 0
    while y < h:
        d.line([(0, round(y)), (w, round(y))], fill=joint, width=1)
        x = (brick / 2) * (row % 2)
        while x < w:
            d.line([(round(x), round(y)), (round(x), round(y + course))], fill=joint, width=1)
            x += brick
        y += course
        row += 1
    for _ in range(int(w * h / 400)):   # a few bricks whose own colour bleeds through the paint
        x, y0 = rng.randrange(w), rng.randrange(h)
        tone = _mix(ground, _rgb(spec.get("bleed", "#8a4a38")), rng.uniform(0.04, 0.12))
        d.rectangle([x, y0, x + round(brick * 0.8), y0 + round(course * 0.7)], fill=tone)


def _lettered(b, ppm, rng):
    w, h = round(b["w_m"] * ppm), round(b["h_m"] * ppm)
    ground = _rgb(b["ground"])
    im = Image.new("RGB", (w, h), ground)
    if b.get("brick"):
        _brick(im, rng, b["brick"], ppm, ground)
    _weather(im, rng, round(b.get("seams_m", 0) * ppm), ground)
    d = ImageDraw.Draw(im)
    letter, shade = _rgb(b["letter"]), _rgb(b.get("shade", b["letter"]))
    # a painted border, a finger's width in from the edge; a shallow fascia board (T-3919,
    # a shop's name over its window) sets its own `margin_m` so the letters fill its height
    m = max(2, round(b.get("margin_m", 0.08) * ppm))
    # T-4024: `border: false` for letters set straight on a wall (the Briggs House's name)
    if h > 0.6 * ppm and b.get("border", True):
        d.rectangle([m, m, w - 1 - m, h - 1 - m], outline=letter, width=max(1, round(0.035 * ppm)))
    lines = b["lines"]
    total = sum(ln["size"] for ln in lines)
    usable = h - 4 * m
    gap = (usable - total * usable * 0.86) / max(1, len(lines) + 1)
    y = 2 * m + gap
    for ln in lines:
        px = ln["size"] * usable * 0.86
        f = _fit(d, ln["text"], ln["face"], px, w - 6 * m)
        tw = d.textlength(ln["text"], font=f)
        bbox = f.getbbox(ln["text"])
        x = (w - tw) / 2
        if b.get("align") == "left":   # T-4159: a wall sign set from the wall's front corner
            x = b.get("indent_m", 0.3) * ppm - bbox[0]
        yy = y - bbox[1] + (px - (bbox[3] - bbox[1])) / 2
        off = max(1, round(px * 0.06))
        if shade != letter:
            d.text((x + off, yy + off), ln["text"], font=f, fill=shade)
        d.text((x, yy), ln["text"], font=f, fill=letter)
        y += px + gap
    return im


def _scoreboard(b, ppm, rng):
    w, h = round(b["w_m"] * ppm), round(b["h_m"] * ppm)
    ground, letter = _rgb(b["ground"]), _rgb(b["letter"])
    im = Image.new("RGB", (w, h), ground)
    _weather(im, rng, 0, ground)
    d = ImageDraw.Draw(im)
    rows = b["rows"]
    n = b["innings"]
    # T-4175 (round four): `total` adds a last frame, headed "R", for the runs in all
    cols = n + (1 if b.get("total") else 0)
    head = h * 0.26
    name_w = w * 0.28
    cell = (w - name_w - 0.1 * ppm) / cols
    f = _font("roman", head * 0.62)
    lw = max(1, round(0.03 * ppm))
    for i in range(cols):
        x = name_w + i * cell
        t = str(i + 1) if i < n else "R"
        d.text((x + (cell - d.textlength(t, font=f)) / 2, head * 0.12), t, font=f, fill=letter)
    if cols > n:   # the total's frame set off from the innings by a rule
        x = name_w + n * cell
        d.line([(x, head * 0.2), (x, h - 0.1 * ppm)], fill=letter, width=lw)
    rh = (h - head - 0.1 * ppm) / len(rows)
    for r, name in enumerate(rows):
        y = head + r * rh
        fn = _fit(d, name, "egyptian", rh * 0.5, name_w - 0.3 * ppm)
        d.text((0.15 * ppm, y + rh * 0.22), name, font=fn, fill=letter)
        for i in range(cols):   # the empty frames the score is hung in, chalk-white edged
            x = name_w + i * cell
            d.rectangle([x + 0.08 * ppm, y + 0.1 * ppm, x + cell - 0.08 * ppm, y + rh - 0.1 * ppm],
                        outline=_mix(letter, ground, 0.35), width=lw)
    d.line([(0, head), (w, head)], fill=letter, width=lw)
    d.rectangle([0, 0, w - 1, h - 1], outline=letter, width=lw * 2)
    return im


def _us_flag(b, ppm, rng):
    w, h = round(b["w_m"] * ppm), round(b["h_m"] * ppm)
    red, white, blue = (178, 34, 52), (240, 236, 226), (40, 48, 98)
    im = Image.new("RGB", (w, h), white)
    d = ImageDraw.Draw(im)
    for i in range(13):
        if i % 2 == 0:
            d.rectangle([0, h * i / 13, w, h * (i + 1) / 13 - 0.01], fill=red)
    cw, ch = w * 0.4, h * 7 / 13
    d.rectangle([0, 0, cw, ch], fill=blue)
    # 37 stars, in the common 1867 rows of 8, 7, 7, 7, 8 (a dot each at this size)
    rows = (8, 7, 7, 7, 8)
    r = max(1, round(min(cw, ch) * 0.035))
    for j, k in enumerate(rows):
        y = ch * (j + 0.6) / (len(rows) + 0.2)
        for i in range(k):
            x = cw * (i + 0.5 + (0.5 if k == 7 else 0.0)) / 8.5
            d.ellipse([x - r, y - r, x + r, y + r], fill=white)
    return im


def _pennant(b, ppm, rng):
    w, h = round(b["w_m"] * ppm), round(b["h_m"] * ppm)
    ground = _rgb(b["ground"])
    im = Image.new("RGB", (w, h), ground)
    d = ImageDraw.Draw(im)
    ln = b["lines"][0]
    f = _fit(d, ln["text"], ln["face"], h * ln["size"], w * 0.8)
    bbox = f.getbbox(ln["text"])
    d.text(((w - d.textlength(ln["text"], font=f)) / 2, (h - (bbox[3] - bbox[1])) / 2 - bbox[1]),
           ln["text"], font=f, fill=_rgb(b["letter"]))
    return im


def _arch_screen(b, ppm, rng):
    """T-3944: a train shed's arched front, painted whole (w_m by h_m, ground line at the
    bottom): its ground, the moulding along the arc, the archivolts round its openings, and
    lines of letters set along arcs concentric with its head, as the North-Western's
    'CHICAGO & NORTH WESTERN RAILWAY / PASSENGER DEPOT'. `spring_m` is the wall's height at
    its two ends; each line's `below_m` is how far under the head its letters' tops ride."""
    import math
    w, h = round(b["w_m"] * ppm), round(b["h_m"] * ppm)
    ground = _rgb(b["ground"])
    im = Image.new("RGB", (w, h), ground)
    d = ImageDraw.Draw(im)
    for _ in range(int(w * h / 60)):   # the paint's grain, faint: no board seams on a plastered face
        d.point((rng.randrange(w), rng.randrange(h)),
                fill=_mix(ground, (60, 54, 46) if rng.random() < 0.6 else (250, 246, 236), rng.uniform(0.03, 0.12)))
    letter, trim = _rgb(b["letter"]), _rgb(b.get("trim", b["letter"]))
    L, H = b["w_m"], b["h_m"]
    rise = H - b["spring_m"]
    R = (L * L / 4 + rise * rise) / (2 * rise)
    cx, cz = L / 2, H - R   # the head's centre, metres (z up from the ground line)

    def px(s, z):
        return (s * ppm, (H - z) * ppm)
    # the moulded band under the coping, and a thin line under it
    for off, wid in ((0.16, 0.10), (0.36, 0.035)):
        pts = []
        for i in range(97):
            th = -math.asin((L / 2) / R) + 2 * math.asin((L / 2) / R) * i / 96
            r = R - off
            pts.append(px(cx + r * math.sin(th), cz + r * math.cos(th)))
        d.line(pts, fill=trim, width=max(1, round(wid * ppm)))
    # the archivolts round the openings, and the pilaster lines between them
    for o in b.get("openings") or []:
        a, ow, oh = o["s"] - o["w"] / 2, o["w"], o["h"]
        orise = min(o.get("rise", ow / 2), ow / 2)
        oR = (ow * ow / 4 + orise * orise) / (2 * orise)
        ozc = oh - oR
        th0 = math.asin((ow / 2) / oR)
        for off, wid in ((0.22, 0.09), (0.42, 0.03)):
            pts = [px(o["s"] + (oR + off) * math.sin(-th0 + 2 * th0 * i / 48),
                      ozc + (oR + off) * math.cos(-th0 + 2 * th0 * i / 48)) for i in range(49)]
            d.line(pts, fill=trim, width=max(1, round(wid * ppm)))
        zj = oh - orise
        for e in (a, a + ow):
            for off in (-0.12, 0.12):
                d.line([px(e + off, 0), px(e + off, zj)], fill=_mix(ground, trim, 0.5), width=1)
    # the letters, one at a time along their arcs
    for ln in b["lines"]:
        text, size = ln["text"], ln["size_m"]
        r_mid = R - ln["below_m"] - size / 2
        face = FONTS / FACE.get(ln.get("face", "roman"), FACE["roman"])
        fpx = size * ppm / 0.70   # the face's capitals stand about 0.7 of its size
        track = ln.get("track_m", 0.12) * ppm
        span = ln.get("span_m")   # the arc length the line fills: smaller letters if it overruns
        while True:
            f = ImageFont.truetype(str(face), max(6, round(fpx)))
            widths = [d.textlength(ch, font=f) + track for ch in text]
            total = sum(widths) - track
            if not span or total <= span * ppm or fpx < 8:
                break
            fpx *= 0.96
        if span:   # open the tracking to fill the arc
            extra = (span * ppm - total) / max(1, len(text) - 1)
            widths = [x + extra for x in widths]
            total = span * ppm
        ang = -total / 2 / (r_mid * ppm)
        for ch, cw in zip(text, widths):
            mid = ang + (cw - track) / 2 / (r_mid * ppm)
            if ch != " ":
                bb = f.getbbox(ch)
                gw, gh = int(bb[2] - bb[0]) + 6, int(bb[3] - bb[1]) + 6
                g = Image.new("L", (gw, gh), 0)
                ImageDraw.Draw(g).text((3 - bb[0], 3 - bb[1]), ch, font=f, fill=255)
                g = g.rotate(-math.degrees(mid), resample=Image.Resampling.BICUBIC, expand=True)
                x, y = px(cx + r_mid * math.sin(mid), cz + r_mid * math.cos(mid))
                im.paste(Image.new("RGB", g.size, letter), (round(x - g.size[0] / 2), round(y - g.size[1] / 2)), g)
            ang += cw / (r_mid * ppm)
    return im


def _roundel(b, ppm, rng):
    """T-3944: a signal's disc board: a pale disc ringed and centred dark, on its post's ground."""
    w, h = round(b["w_m"] * ppm), round(b["h_m"] * ppm)
    ground = _rgb(b["ground"])
    im = Image.new("RGB", (w, h), ground)
    d = ImageDraw.Draw(im)
    disc, ring = _rgb(b["disc"]), _rgb(b["ring"])
    r = min(w, h) / 2 - 1
    d.ellipse([w / 2 - r, h / 2 - r, w / 2 + r, h / 2 + r], fill=ring)
    r2 = r * 0.82
    d.ellipse([w / 2 - r2, h / 2 - r2, w / 2 + r2, h / 2 + r2], fill=disc)
    r3 = r * b.get("eye", 0.34)
    d.ellipse([w / 2 - r3, h / 2 - r3, w / 2 + r3, h / 2 + r3], fill=ring)
    return im


def _composed(b, ppm, rng):
    """T-4160: a sign board laid out piece by piece, as a photograph shows it, rather than as
    centred lines: each of `items` is set where the picture puts it, in metres from the
    board's left edge (`x_m`, a centre) and top edge (`y_m`, a centre):

      text      `text` in `face`, capitals `cap_m` high, squeezed to `max_w_m`; `track_m`
                spaces the letters; `shade` (and `shade_m`) a drop shadow; `edge` (and
                `edge_m`) an outline round each letter
      flourish  a pen scroll `w_m` by `h_m` (a curl at its end, a tail; `mirror` turns it)
      rosette   a ring of petals `r_m` across
      rule      a line from `x0_m` to `x1_m` at `y_m`, `w_m` thick
      frame     an arched or square picture frame `x0_m`..`x1_m`, `y0_m`..`y1_m`
      figure    a standing figure in a long dress, `h_m` tall, feet at `y_m` (a sample of
                the studio's work, as a gallery's sign shows one)
      scallops  a toothed rim following the board's arched head (`arch_rise_m`), the
                crest's edge; `n` teeth, `depth_m` deep

    The ground is `ground`, weathered without seams; `border` draws a painted rule round it."""
    import math
    w, h = round(b["w_m"] * ppm), round(b["h_m"] * ppm)
    ground = _rgb(b["ground"])
    im = Image.new("RGB", (w, h), ground)
    _weather(im, rng, round(b.get("seams_m", 0) * ppm), ground)
    d = ImageDraw.Draw(im)
    P = lambda m: m * ppm
    if b.get("border"):
        bd = b["border"]
        m = P(bd.get("in_m", 0.06))
        d.rectangle([m, m, w - 1 - m, h - 1 - m], outline=_rgb(bd["color"]), width=max(1, round(P(bd.get("w_m", 0.03)))))
    for it in b["items"]:
        t = it["type"]
        col = _rgb(it.get("color", b.get("letter", "#e8e2d2")))
        if t == "text":
            face = FONTS / FACE.get(it.get("face", "roman"), FACE["roman"])
            cap = P(it["cap_m"])
            fpx = cap / it.get("cap_ratio", 0.72)
            track = P(it.get("track_m", 0.0))
            maxw = P(it.get("max_w_m", b["w_m"]))
            while True:
                f = ImageFont.truetype(str(face), max(6, round(fpx)))
                widths = [d.textlength(ch, font=f) + track for ch in it["text"]]
                total = sum(widths) - track
                if total <= maxw or fpx < 8:
                    break
                fpx *= 0.96
            x = P(it["x_m"]) - total / 2
            bb = f.getbbox("H")
            yy = P(it["y_m"]) - (bb[1] + bb[3]) / 2
            sw = max(0, round(P(it.get("edge_m", 0.0)))) if it.get("edge") else 0
            for ch, cw in zip(it["text"], widths):
                if it.get("shade"):
                    o = max(1, round(P(it.get("shade_m", 0.03))))
                    d.text((x + o, yy + o), ch, font=f, fill=_rgb(it["shade"]))
                d.text((x, yy), ch, font=f, fill=col, stroke_width=sw,
                       stroke_fill=_rgb(it["edge"]) if sw else None)
                x += cw
        elif t == "flourish":
            cx, cy, fw, fh = P(it["x_m"]), P(it["y_m"]), P(it["w_m"]), P(it["h_m"])
            sgn = -1 if it.get("mirror") else 1
            lw = max(1, round(P(it.get("line_m", 0.025))))
            pts = []
            for k in range(60):   # the tail: a long shallow S along the board
                u = k / 59
                pts.append((cx + sgn * (u - 0.5) * fw, cy + math.sin(u * math.pi * 2) * fh * 0.18))
            d.line(pts, fill=col, width=lw)
            ex, ey = pts[-1]
            r0 = fh * 0.32
            curl = []   # the curl at the outer end, winding in
            for k in range(70):
                a = k / 69 * math.pi * 3.2
                r = r0 * (1 - k / 80)
                curl.append((ex - sgn * r0 + sgn * r * math.cos(a), ey - r * math.sin(a)))
            d.line(curl, fill=col, width=lw)
            sx, sy = pts[0]
            leaf = [(sx, sy), (sx - sgn * fw * 0.08, sy - fh * 0.3), (sx - sgn * fw * 0.14, sy), (sx - sgn * fw * 0.08, sy + fh * 0.3)]
            d.polygon(leaf, outline=col)
        elif t == "rosette":
            cx, cy, r = P(it["x_m"]), P(it["y_m"]), P(it["r_m"]) / 2
            for k in range(8):
                a = k * math.pi / 4
                px, py = cx + r * 0.55 * math.cos(a), cy + r * 0.55 * math.sin(a)
                d.ellipse([px - r * 0.3, py - r * 0.3, px + r * 0.3, py + r * 0.3], outline=col, width=max(1, round(r * 0.08)))
            d.ellipse([cx - r * 0.22, cy - r * 0.22, cx + r * 0.22, cy + r * 0.22], fill=col)
        elif t == "rule":
            d.line([(P(it["x0_m"]), P(it["y_m"])), (P(it["x1_m"]), P(it["y_m"]))], fill=col, width=max(1, round(P(it.get("w_m", 0.02)))))
        elif t == "frame":
            x0, y0, x1, y1 = P(it["x0_m"]), P(it["y0_m"]), P(it["x1_m"]), P(it["y1_m"])
            lw = max(1, round(P(it.get("w_m", 0.04))))
            if it.get("fill"):
                d.rectangle([x0, y0 + (x1 - x0) / 2 if it.get("arch") else y0, x1, y1], fill=_rgb(it["fill"]))
                if it.get("arch"):
                    d.pieslice([x0, y0, x1, y0 + (x1 - x0)], 180, 360, fill=_rgb(it["fill"]))
            if it.get("arch"):
                rr = (x1 - x0) / 2
                d.arc([x0, y0, x1, y0 + 2 * rr], 180, 360, fill=col, width=lw)
                d.line([(x0, y0 + rr), (x0, y1)], fill=col, width=lw)
                d.line([(x1, y0 + rr), (x1, y1)], fill=col, width=lw)
                d.line([(x0, y1), (x1, y1)], fill=col, width=lw)
            else:
                d.rectangle([x0, y0, x1, y1], outline=col, width=lw)
        elif t == "figure":
            cx, fy, fh = P(it["x_m"]), P(it["y_m"]), P(it["h_m"])
            hr = fh * 0.065   # head
            hy = fy - fh + hr
            d.ellipse([cx - hr, hy - hr, cx + hr, hy + hr], fill=col)
            sh = fh * 0.13    # shoulders and bodice to the waist
            d.polygon([(cx - hr * 0.5, hy + hr), (cx + hr * 0.5, hy + hr), (cx + sh * 0.8, hy + hr + fh * 0.1),
                       (cx + sh * 0.45, hy + hr + fh * 0.33), (cx - sh * 0.45, hy + hr + fh * 0.33),
                       (cx - sh * 0.8, hy + hr + fh * 0.1)], fill=col)
            wy = hy + hr + fh * 0.33   # the skirt, a bell to the ground
            d.polygon([(cx - sh * 0.45, wy), (cx + sh * 0.45, wy), (cx + sh * 1.5, fy), (cx - sh * 1.5, fy)], fill=col)
            d.line([(cx + sh * 0.8, hy + hr + fh * 0.1), (cx + sh * 1.0, wy + fh * 0.05)], fill=col, width=max(1, round(hr * 0.5)))
        elif t == "scallops":
            L, H = b["w_m"], b["h_m"]
            rise = it["arch_rise_m"]
            R = (L * L / 4 + rise * rise) / (2 * rise)
            zc = H - R
            th0 = math.asin(min(1.0, (L / 2) / R))
            n, dep = it["n"], it["depth_m"]
            pts = []
            for k in range(n * 8 + 1):
                th = -th0 + 2 * th0 * k / (n * 8)
                tooth = abs(math.sin(k / 8 * math.pi))   # n round teeth along the head
                r = R - 0.04 - dep * (1 - tooth)
                pts.append((P(L / 2 + r * math.sin(th)), P(H - (zc + r * math.cos(th)))))
            d.line(pts, fill=col, width=max(1, round(P(it.get("w_m", 0.04)))))
    return im


def _carved(b, ppm, rng):
    """T-4194: letters cut in a stone face (the Couch tomb's name on its attic block): a sunk
    panel, `panel` (`in_m` in from the board's edge, `radius_m` its corners' radius, as much as
    half its height for round ends), and in it one line of letters, `text` in `face` (and its
    `weight`, for a variable face), capitals `cap_m` high, `track_m` apart, `relief` "raised"
    (standing proud of the panel's floor) or "incised" (cut into it). Lit from above: an edge
    facing down is in shadow, an edge facing up catches the light, `depth_m` deep. The ground is
    the stone's own colour with a faint grain, so the board reads as the wall it is set on."""
    from PIL import ImageChops
    w, h = round(b["w_m"] * ppm), round(b["h_m"] * ppm)
    ground = _rgb(b["ground"])
    im = Image.new("RGB", (w, h), ground)
    d = ImageDraw.Draw(im)
    for _ in range(int(w * h / 40)):   # the stone's grain
        d.point((rng.randrange(w), rng.randrange(h)),
                fill=_mix(ground, (60, 54, 46) if rng.random() < 0.6 else (240, 236, 224), rng.uniform(0.03, 0.12)))
    shadow, light = _rgb(b.get("shadow", "#3e3a30")), _rgb(b.get("light", "#e4dcc6"))
    k = max(1, round(b.get("depth_m", 0.02) * ppm))
    dx = round(k * b.get("from_left", 0.5))   # the light a little from the left, as the shadows fall

    def edges(mask, raised):
        """Paint the shadowed and the lit edges of `mask` (L, 255 inside): a raised shape
        throws its shadow below it and catches the light on its top edge; a sunk one the
        reverse (its upper lip shadows its floor, its lower reveal faces up)."""
        down = Image.new("L", mask.size, 0)   # shifted, not rolled: nothing wraps round the edge
        down.paste(mask, (dx, k))
        up = Image.new("L", mask.size, 0)
        up.paste(mask, (-dx, -k))
        if raised:
            sh = ImageChops.subtract(down, mask)      # just below the shape, outside it
            li = ImageChops.subtract(mask, down)      # its top edge
        else:
            sh = ImageChops.subtract(mask, down)      # inside, under the upper lip
            li = ImageChops.subtract(mask, up)        # inside, the lower reveal
        im.paste(Image.new("RGB", im.size, _mix(ground, shadow, 0.75)), (0, 0), sh)
        im.paste(Image.new("RGB", im.size, _mix(ground, light, 0.6)), (0, 0), li)
    pn = b["panel"]
    m = round(pn.get("in_m", 0.02) * ppm)
    pm = Image.new("L", (w, h), 0)
    ImageDraw.Draw(pm).rounded_rectangle([m, m, w - 1 - m, h - 1 - m], radius=round(pn.get("radius_m", 0.0) * ppm), fill=255)
    # the panel's floor, a shade darker than the face round it
    im.paste(Image.new("RGB", im.size, _mix(ground, shadow, pn.get("floor", 0.12))), (0, 0), pm)
    for _ in range(int(w * h / 40)):
        x, y = rng.randrange(w), rng.randrange(h)
        if pm.getpixel((x, y)):
            d.point((x, y), fill=_mix(ground, (60, 54, 46), rng.uniform(0.08, 0.2)))
    edges(pm, raised=False)
    ln = b["line"]
    font = ImageFont.truetype(str(FONTS / FACE.get(ln.get("face", "roman"), FACE["roman"])), 40)
    if ln.get("weight") and font.get_variation_axes():
        font.set_variation_by_axes([ln["weight"]])
    cap = ln["cap_m"] * ppm
    bb = font.getbbox("H")
    fpx = 40 * cap / (bb[3] - bb[1])
    font = ImageFont.truetype(str(FONTS / FACE.get(ln.get("face", "roman"), FACE["roman"])), max(6, round(fpx)))
    if ln.get("weight") and font.get_variation_axes():
        font.set_variation_by_axes([ln["weight"]])
    track = ln.get("track_m", 0.0) * ppm
    widths = [d.textlength(ch, font=font) for ch in ln["text"]]
    total = sum(widths) + track * (len(widths) - 1)
    x = (w - total) / 2
    bb = font.getbbox("H")
    y = h / 2 - (bb[1] + bb[3]) / 2
    lm = Image.new("L", (w, h), 0)
    ld = ImageDraw.Draw(lm)
    for ch, cw in zip(ln["text"], widths):
        ld.text((x, y), ch, font=font, fill=255)
        x += cw + track
    im.paste(Image.new("RGB", im.size, _mix(ground, light, 0.12) if ln.get("relief", "raised") == "raised"
                       else _mix(ground, shadow, 0.35)), (0, 0), lm)
    edges(lm, raised=ln.get("relief", "raised") == "raised")
    return im


PAINT = {"lettered": _lettered, "scoreboard": _scoreboard, "us_flag": _us_flag, "pennant": _pennant,
         "arch_screen": _arch_screen, "roundel": _roundel, "composed": _composed, "carved": _carved}


def paint(name: str) -> None:
    spec = json.loads((SPECS / f"{name}.json").read_text())
    ppm = spec["px_per_m"]
    W, H = spec["sheet_px"]
    sheet = Image.new("RGB", (W, H), (120, 112, 100))
    rng = random.Random(name)
    # shelf packing, tallest boards first; each board keeps its bleed
    # a board may set its own `px_per_m` (T-4159: a 46 m wall sign beside close-read shop boards)
    items = [(bid, PAINT[b.get("kind", "lettered")](b, b.get("px_per_m", ppm), rng)) for bid, b in spec["boards"].items()]
    items.sort(key=lambda kv: (-kv[1].size[1], kv[0]))
    x = y = 0
    shelf = 0
    layout = {}
    for bid, im in items:
        w, h = im.size
        if w + 2 * PAD > W:
            raise SystemExit(f"{name}: board {bid} is {w} px wide, wider than the sheet")
        if x + w + 2 * PAD > W:
            x, y, shelf = 0, y + shelf, 0
        if y + h + 2 * PAD > H:
            raise SystemExit(f"{name}: the boards do not fit a {W} x {H} sheet")
        # bleed: the board's own edge pixels carried PAD px out
        bled = im.resize((w + 2 * PAD, h + 2 * PAD), Image.Resampling.NEAREST)
        bled.paste(im, (PAD, PAD))
        sheet.paste(bled, (x, y))
        u0, v0 = (x + PAD + 0.5) / W, (y + PAD + 0.5) / H
        u1, v1 = (x + PAD + w - 0.5) / W, (y + PAD + h - 0.5) / H
        layout[bid] = [round(u0, 6), round(v0, 6), round(u1, 6), round(v1, 6)]
        x += w + 2 * PAD
        shelf = max(shelf, h + 2 * PAD)
    OUT.mkdir(parents=True, exist_ok=True)
    buf = io.BytesIO()
    sheet.save(buf, "JPEG", quality=84, optimize=True)
    (OUT / f"{name}.jpg").write_bytes(buf.getvalue())
    doc = {"_doc": f"Written by tools/paint_landmark_sheets.py from data/landmarks/sheets/{name}.json: "
                   "each board's UV rectangle [u0, v0, u1, v1] in the sheet (glTF's, v down from the top).",
           "sheet": f"{name}.jpg", "px": [W, H], "boards": dict(sorted(layout.items()))}
    (OUT / f"{name}.json").write_text(json.dumps(doc, indent=1) + "\n")
    print(f"paint_landmark_sheets: {name}: {len(layout)} boards, {len(buf.getvalue())} bytes")


def main(argv) -> int:
    names = argv or sorted(p.stem for p in SPECS.glob("*.json"))
    for n in names:
        paint(n)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
