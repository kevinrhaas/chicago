"""side_by_side.py — the app's frame beside the path-traced still (T-4173).

    python3 tools/pathtrace/side_by_side.py RASTER.png PATHTRACED.png OUT.jpg [--width 2560]

Labels each half ("App (real time)", "Path traced"), same size, one picture.
"""
import sys

from PIL import Image, ImageDraw, ImageFont


def main():
    args = sys.argv[1:]
    width = 2560
    if '--width' in args:
        i = args.index('--width')
        width = int(args[i + 1])
        del args[i:i + 2]
    raster, traced, out = args
    b = Image.open(traced).convert('RGB')
    a = Image.open(raster).convert('RGB').resize(b.size, Image.LANCZOS)
    half = width // 2
    h = round(b.size[1] * half / b.size[0])
    a, b = a.resize((half, h), Image.LANCZOS), b.resize((half, h), Image.LANCZOS)
    pad = 4
    c = Image.new('RGB', (half * 2 + pad, h), (16, 16, 16))
    c.paste(a, (0, 0))
    c.paste(b, (half + pad, 0))
    d = ImageDraw.Draw(c)
    try:
        font = ImageFont.truetype('DejaVuSans-Bold.ttf', max(14, h // 28))
    except OSError:
        font = ImageFont.load_default()
    for x, label in ((0, 'App (real time)'), (half + pad, 'Path traced')):
        tw = d.textlength(label, font=font)
        d.rectangle((x + 12, 12, x + 28 + tw, 20 + font.size + 8), fill=(0, 0, 0))
        d.text((x + 20, 16), label, fill=(255, 255, 255), font=font)
    c.save(out, quality=90)


if __name__ == '__main__':
    main()
