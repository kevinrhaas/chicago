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
        "condensed": "sign-anton-400.woff2", "italic": "sign-old-standard-400-italic.woff2"}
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


def _lettered(b, ppm, rng):
    w, h = round(b["w_m"] * ppm), round(b["h_m"] * ppm)
    ground = _rgb(b["ground"])
    im = Image.new("RGB", (w, h), ground)
    _weather(im, rng, round(b.get("seams_m", 0) * ppm), ground)
    d = ImageDraw.Draw(im)
    letter, shade = _rgb(b["letter"]), _rgb(b.get("shade", b["letter"]))
    # a painted border, a finger's width in from the edge; a shallow fascia board (T-3919,
    # a shop's name over its window) sets its own `margin_m` so the letters fill its height
    m = max(2, round(b.get("margin_m", 0.08) * ppm))
    if h > 0.6 * ppm:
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
    head = h * 0.26
    name_w = w * 0.28
    cell = (w - name_w - 0.1 * ppm) / n
    f = _font("roman", head * 0.62)
    lw = max(1, round(0.03 * ppm))
    for i in range(n):
        x = name_w + i * cell
        t = str(i + 1)
        d.text((x + (cell - d.textlength(t, font=f)) / 2, head * 0.12), t, font=f, fill=letter)
    rh = (h - head - 0.1 * ppm) / len(rows)
    for r, name in enumerate(rows):
        y = head + r * rh
        fn = _fit(d, name, "egyptian", rh * 0.5, name_w - 0.3 * ppm)
        d.text((0.15 * ppm, y + rh * 0.22), name, font=fn, fill=letter)
        for i in range(n):   # the empty frames the score is hung in, chalk-white edged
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


PAINT = {"lettered": _lettered, "scoreboard": _scoreboard, "us_flag": _us_flag, "pennant": _pennant}


def paint(name: str) -> None:
    spec = json.loads((SPECS / f"{name}.json").read_text())
    ppm = spec["px_per_m"]
    W, H = spec["sheet_px"]
    sheet = Image.new("RGB", (W, H), (120, 112, 100))
    rng = random.Random(name)
    # shelf packing, tallest boards first; each board keeps its bleed
    items = [(bid, PAINT[b.get("kind", "lettered")](b, ppm, rng)) for bid, b in spec["boards"].items()]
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
