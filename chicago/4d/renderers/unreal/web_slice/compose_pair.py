#!/usr/bin/env python3
"""Put a slice's web still and Unreal render side by side (or stacked), labelled.

    python3 compose_pair.py <slice dir> [--stack] [--out pair.jpg]
    python3 compose_pair.py --views <capture_views.mjs dir> [--stack]

The second form makes <view>/pair.jpg for every view that has both pictures and one
sheet of them all, sheet.jpg, and fails if a view lacks its Unreal picture.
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


BAR = 56


def pair(web, ue, labels, stack=False):
    """Two pictures of one size, each under its own label."""
    ue = ue.resize(web.size, Image.LANCZOS)
    w, h = web.size
    out = Image.new('RGB', (w, 2 * (h + BAR)) if stack else (2 * w, h + BAR), (18, 22, 30))
    d = ImageDraw.Draw(out)
    f = font(30)
    for i, (img, text) in enumerate(zip((web, ue), labels)):
        x, y = (0, i * (h + BAR)) if stack else (i * w, 0)
        d.text((x + 20, y + 12), text, font=f, fill=(235, 235, 235))
        out.paste(img, (x, y + BAR))
    return out


def compose_views(root, stack=False):
    """Every view's pair and the sheet. Returns (written, views without an Unreal picture)."""
    stamp = json.loads((root / 'views.json').read_text())
    pairs, missing = [], []
    for v in stamp['views']:
        d = root / v['view']
        if not (d / 'unreal.png').exists():
            missing.append(v['view'])
            continue
        place = v['view'].replace('_', ' ')
        img = pair(Image.open(d / 'web.jpg').convert('RGB'), Image.open(d / 'unreal.png').convert('RGB'),
                   (f'Web (three.js) · {stamp["year"]} · {place}', f'Unreal Engine 5.8 · same camera · {place}'), stack)
        img.save(d / 'pair.jpg', quality=90)
        pairs.append((d / 'pair.jpg', img))
    if pairs:
        w = pairs[0][1].width // 2
        small = [im.resize((w, round(im.height * w / im.width)), Image.LANCZOS) for _, im in pairs]
        sheet = Image.new('RGB', (w, sum(im.height for im in small)), (18, 22, 30))
        y = 0
        for im in small:
            sheet.paste(im, (0, y))
            y += im.height
        sheet.save(root / 'sheet.jpg', quality=90)
    return [p for p, _ in pairs] + ([root / 'sheet.jpg'] if pairs else []), missing


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('slice', type=Path, nargs='?')
    p.add_argument('--views', type=Path)
    p.add_argument('--stack', action='store_true', help='one above the other instead of side by side')
    p.add_argument('--out', type=Path)
    a = p.parse_args()
    if a.views:
        written, missing = compose_views(a.views, a.stack)
        print('\n'.join(str(w) for w in written))
        if missing:
            raise SystemExit('No Unreal picture for: ' + ', '.join(missing))
        return
    if not a.slice:
        p.error('give a slice directory or --views')
    stamp = json.loads((a.slice / 'export.json').read_text())
    out = pair(Image.open(a.slice / 'web.jpg').convert('RGB'), Image.open(a.slice / 'unreal.png').convert('RGB'),
               (f'Web renderer (three.js) · {stamp["year"]}', 'Unreal Engine 5.8 · same export, same camera'), a.stack)
    dest = a.out or a.slice / ('pair-stacked.jpg' if a.stack else 'pair.jpg')
    out.save(dest, quality=88)
    print(dest)


if __name__ == '__main__':
    main()
