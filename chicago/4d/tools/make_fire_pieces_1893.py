#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""T-4431: the lancework of the 1893 fireworks' set pieces, as points on their frames.

Writes renderers/web/js/fireworks-pieces-1893.js: for each piece, its lances as [x, y] pairs in
decimetres on the frame (x across, y up, the frame's foot at y 0) and a colour index per lance.

- washington: the fire portrait of Washington of 4 July 1893 (Chicago Tribune, 5 July, in
  "Fourth at the Fair, Part 17"), traced from Gilbert Stuart's portrait (begun 1795, Metropolitan
  Museum of Art 07.160, Open Access, public domain): the painting's edges are the lances, as a
  lancework portrait was a line drawing in fire, shaded (T-4441) by lances set close where the
  painting is light. The frame's size and the shading are ours (L-1893-fire-pieces-4431,
  L-1893-fire-portrait-shaded-4441).
- arms: the arms of Spain with "1492" and of the United States with "1893", shown together (the
  programme, note 3). The US shield is drawn as blazoned (paly of thirteen, a chief); Spain's is
  drawn quarterly without its charges, which no source describes as fired (same liberty).
- flag: the flag "in flame in midair", chains of fireworks about 100 yards long unrolled on a
  framework, 44 white stars in the field (Chicago Herald; Scientific American).

Usage: python3 tools/make_fire_pieces_1893.py [--image PATH]  (the image is fetched if not given)
"""
import argparse, hashlib, io, json, math, os, sys, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'renderers', 'web', 'js', 'fireworks-pieces-1893.js')
IMAGE_URL = 'https://images.metmuseum.org/CRDImages/ad/web-large/DT62.jpg'
IMAGE_SHA = 'da83c54d5a644acc61d2a87d51695c92ee2ed088ab96a776b85fbd3b5fd53470'
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf'


def portrait(path, width_m=14.0, step=3):
    raw = open(path, 'rb').read() if path else urllib.request.urlopen(IMAGE_URL, timeout=60).read()
    if hashlib.sha256(raw).hexdigest() != IMAGE_SHA:
        sys.exit('the portrait image is not the one read for T-4431 (sha256 differs)')
    im = Image.open(io.BytesIO(raw)).convert('L').crop((110, 70, 420, 470)).filter(ImageFilter.GaussianBlur(2.2))
    a = np.asarray(im, dtype=float)
    gx = np.zeros_like(a); gy = np.zeros_like(a)
    gx[:, 1:-1] = a[:, 2:] - a[:, :-2]; gy[1:-1, :] = a[2:, :] - a[:-2, :]
    mag = np.hypot(gx, gy)
    edge = mag > np.percentile(mag, 90)
    h, w = edge.shape
    m = width_m / w
    pts, fill = [], []
    # T-4441: shaded, not outlined. A lancework portrait shaded with the density of its lances: where the
    # painting is light (the powdered hair, the face, the cravat) lances stand close, where it is dark
    # none. A lance's flame is about 0.4 m across, so the shading lances stand on a coarser grid than the
    # lines (every fourth cell, about 0.54 m apart) and burn a dimmer amber, so each reads as its own
    # point and the drawn lines stay the brightest; an ordered (Bayer 2 x 2) dither of the painting's tone
    # sets which of them burn. The grid, the dither and the colour are ours (L-1893-fire-portrait-shaded-4441).
    bayer = np.array([[.2, .6], [.8, .4]])
    lo, hi = 95.0, 205.0
    edge_cells = set()
    for j, y in enumerate(range(0, h, step)):
        for i, x in enumerate(range(0, w, step)):
            if edge[y:y + step, x:x + step].any():
                pts.append((x * m - width_m / 2, (h - y) * m + 3.0))
                edge_cells.add((i, j))
    g = 4
    for j, y in enumerate(range(0, h, step * g)):
        for i, x in enumerate(range(0, w, step * g)):
            ci, cj = i * g, j * g
            # never on top of a line, nor beside one
            if any((ci + di, cj + dj) in edge_cells for di in (-1, 0, 1) for dj in (-1, 0, 1)):
                continue
            tone = min(1.0, max(0.0, (a[y:y + step * g, x:x + step * g].mean() - lo) / (hi - lo)))
            if tone > bayer[j % 2, i % 2]:
                fill.append(((x + step * g / 2) * m - width_m / 2, (h - y - step * g / 2) * m + 3.0))
    fill = [(p, 4) for p in fill]
    # the laurel frame: an oval of lances round the portrait, and the motto's bar below it
    cx, cy, rx, ry = 0.0, 3.0 + h * m / 2, width_m * .62, h * m * .58
    n = 220
    frame = [(cx + rx * math.cos(2 * math.pi * k / n), cy + ry * math.sin(2 * math.pi * k / n)) for k in range(n)]
    return pts, fill, frame


def text_points(s, height_m, step_m=.22, origin=(0, 0)):
    font = ImageFont.truetype(FONT, 200)
    l, t, r, b = font.getbbox(s)
    im = Image.new('L', (r - l + 20, b - t + 20)); ImageDraw.Draw(im).text((10 - l, 10 - t), s, fill=255, font=font)
    a = np.asarray(im) > 128
    ed = a & ~(np.roll(a, 1, 0) & np.roll(a, -1, 0) & np.roll(a, 1, 1) & np.roll(a, -1, 1))
    hpx = b - t + 20; m = height_m / hpx; st = max(1, round(step_m / m))
    out = []
    for y in range(0, ed.shape[0], st):
        for x in range(0, ed.shape[1], st):
            if ed[y:y + st, x:x + st].any():
                out.append((origin[0] + (x - ed.shape[1] / 2) * m, origin[1] + (hpx - y) * m))
    return out


def line(a, b, step=.25):
    n = max(1, round(math.dist(a, b) / step))
    return [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n + 1)]


def shield(cx, w, h, base=0.0):
    """A heater shield's outline, its top edge at base + h."""
    top = base + h; pts = line((cx - w / 2, top), (cx + w / 2, top))
    pts += line((cx - w / 2, top), (cx - w / 2, base + h * .45)) + line((cx + w / 2, top), (cx + w / 2, base + h * .45))
    for k in range(41):
        t = k / 40
        x = (w / 2) * math.cos(t * math.pi / 2); y = base + h * .45 * (1 - math.sin(t * math.pi / 2))
        pts += [(cx - x, y), (cx + x, y)]
    return pts


def arms():
    red, white, blue, gold = 0, 1, 2, 3
    out = []
    W, H, base = 7.0, 8.4, 3.2
    # Spain, on the left: quarterly, crowned, "1492" beneath
    sx = -6.5
    out += [(p, gold) for p in shield(sx, W, H, base)]
    out += [(p, gold) for p in line((sx, base + .3), (sx, base + H))]
    out += [(p, gold) for p in line((sx - W / 2, base + H * .55), (sx + W / 2, base + H * .55))]
    out += [(p, red) for p in shield(sx, W - .8, H - .9, base + .45)]
    for k in range(5):  # the crown's points
        x = sx - 2.4 + k * 1.2
        out += [(p, gold) for p in line((x, base + H + .2), (x, base + H + 1.5))]
    out += [(p, gold) for p in line((sx - 2.6, base + H + .2), (sx + 2.6, base + H + .2))]
    out += [(p, white) for p in text_points('1492', 2.4, origin=(sx, 0))]
    # the United States, on the right: paly of thirteen under a chief, "1893" beneath
    ux = 6.5
    out += [(p, white) for p in shield(ux, W, H, base)]
    chief = base + H * .74
    out += [(p, blue) for p in line((ux - W / 2, chief), (ux + W / 2, chief))]
    for k in range(13):
        x = ux - W / 2 + (k + .5) * W / 13
        for y in np.arange(base + .5, chief - .1, .25):
            half = (W / 2) * math.cos(math.asin(min(1, max(0, (base + H * .45 - y) / (H * .45))))) if y < base + H * .45 else W / 2
            if abs(x - ux) <= half - .1:
                out.append(((x, float(y)), red if k % 2 == 0 else white))
    for x in np.arange(ux - W / 2 + .3, ux + W / 2 - .2, .5):
        for y in np.arange(chief + .3, base + H - .1, .5):
            out.append(((float(x), float(y)), blue))
    out += [(p, white) for p in text_points('1893', 2.4, origin=(ux, 0))]
    return out


def flag():
    """91.4 m by 48 m: thirteen stripes and a canton of 44 stars (6-row 1891 pattern: 8,7,7,7,7,8)."""
    red, white, blue = 0, 1, 2
    L, Hh = 91.44, 48.0
    out = []
    stripe = Hh / 13
    for k in range(13):
        y = Hh - (k + .5) * stripe
        for x in np.arange(0, L, 1.1):
            if k < 7 and x < L * .4:
                continue
            out.append(((float(x - L / 2), float(y)), red if k % 2 == 0 else white))
    ch = stripe * 7
    for x in np.arange(0, L * .4, 1.6):
        for y in np.arange(Hh - ch + .6, Hh, 1.6):
            out.append(((float(x - L / 2), float(y)), blue))
    rows = [8, 7, 7, 7, 7, 8]
    for r, cnt in enumerate(rows):
        y = Hh - ch * (r + 1) / (len(rows) + 1)
        for c in range(cnt):
            x = L * .4 * (c + (1 if cnt == 7 else .5)) / (8.5 if cnt == 7 else 8)
            for dx, dy in [(0, 0), (.7, 0), (-.7, 0), (0, .7), (0, -.7)]:
                out.append(((float(x - L / 2 + dx), float(y + dy)), white))
    return out


def pack(pairs):
    xs = [round(p[0] * 10) for p, _ in pairs]; ys = [round(p[1] * 10) for p, _ in pairs]
    flat = [v for xy in zip(xs, ys) for v in xy]
    return flat, [c for _, c in pairs]


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--image'); a = ap.parse_args()
    lines, fill, frame = portrait(a.image)
    wash = [(p, 3) for p in lines] + fill + [(p, 1) for p in frame]
    pieces = {'washington': wash, 'arms': arms(), 'flag': flag()}
    body = ['// SPDX-License-Identifier: GPL-3.0-or-later',
            '// GENERATED by tools/make_fire_pieces_1893.py (T-4431): the lances of the 1893 fireworks\' set pieces.',
            '// Each piece: xy, [x, y] in decimetres on its frame (x across, y up from the frame\'s foot);',
            '// c, a colour per lance (0 red, 1 white, 2 blue, 3 gold). Do not edit by hand.',
            'export const FIRE_PIECES = Object.freeze({']
    for name, pairs in pieces.items():
        xy, c = pack(pairs)
        body.append(f'  {name}: Object.freeze({{ xy: new Int16Array({json.dumps(xy, separators=(",", ":"))}), c: new Uint8Array({json.dumps(c, separators=(",", ":"))}) }}),')
    body.append('});')
    open(OUT, 'w').write('\n'.join(body) + '\n')
    for name, pairs in pieces.items():
        print(f'{name}: {len(pairs)} lances')
    print(f'wrote {os.path.relpath(OUT, ROOT)} ({os.path.getsize(OUT)} bytes)')


if __name__ == '__main__':
    main()
