#!/usr/bin/env python3
"""Put a slice's web still and Unreal render side by side (or stacked), labelled.

    python3 compose_pair.py <slice dir> [--stack] [--out pair.jpg]
"""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


def font(size):
    for f in ('/System/Library/Fonts/SFNS.ttf', '/System/Library/Fonts/Helvetica.ttc',
              '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'):
        try:
            return ImageFont.truetype(f, size)
        except OSError:
            continue
    return ImageFont.load_default()


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('slice', type=Path)
    p.add_argument('--stack', action='store_true', help='one above the other instead of side by side')
    p.add_argument('--out', type=Path)
    a = p.parse_args()
    stamp = json.loads((a.slice / 'export.json').read_text())
    web = Image.open(a.slice / 'web.jpg').convert('RGB')
    ue = Image.open(a.slice / 'unreal.png').convert('RGB').resize(web.size, Image.LANCZOS)
    w, h = web.size
    bar = 56
    size = (w, 2 * (h + bar)) if a.stack else (2 * w, h + bar)
    out = Image.new('RGB', size, (18, 22, 30))
    d = ImageDraw.Draw(out)
    f = font(30)
    labels = [(web, f'Web renderer (three.js) · {stamp["year"]}'),
              (ue, f'Unreal Engine 5.8 · same export, same camera')]
    for i, (img, text) in enumerate(labels):
        x, y = (0, i * (h + bar)) if a.stack else (i * w, 0)
        d.text((x + 20, y + 12), text, font=f, fill=(235, 235, 235))
        out.paste(img, (x, y + bar))
    dest = a.out or a.slice / ('pair-stacked.jpg' if a.stack else 'pair.jpg')
    out.save(dest, quality=88)
    print(dest)


if __name__ == '__main__':
    main()
