# SPDX-License-Identifier: GPL-3.0-or-later
"""Compare matched H11 review captures at 1 m (T-4724, T-4798, T-4800).

python3 tools/check_skin_transitions.py before/skin after/skin

Use the same renderer, pose, view and resolution in both runs. Keep visual
review for the diagonal band, silhouette, cast shadow and complexion.
"""
import argparse
from pathlib import Path
from statistics import mean

from PIL import Image, ImageStat


def read(path):
    with Image.open(path) as source:
        frame = Image.new("RGB", source.size, "#c3c8cc")
        frame.paste(source, mask=source.convert("RGBA").getchannel("A"))
        return frame


def measure(frame):
    # Relative to the camera axis and vertical field, independent of aspect ratio.
    width, height = frame.size
    scale = height / 800

    def xy(x, y):
        return round(width / 2 + (x - 560) * scale), round(y * scale)

    def sample(x, y):
        patch = frame.crop((*xy(x - 8, y - 5), *xy(x + 8, y + 5)))
        return ImageStat.Stat(patch).mean

    # A bright point stands out from BOTH the hair above and skin below.
    # A dark-to-light step at the silhouette is not an overshoot.
    grey = frame.convert("L")
    left, top = xy(500, 336)
    right, bottom = xy(633, 359)
    dy = max(2, round(3 * scale))
    peaks = []
    for x in range(left, right):
        peaks.append(max(grey.getpixel((x, y)) -
                         max(grey.getpixel((x, y - dy)), grey.getpixel((x, y + dy)))
                         for y in range(top, bottom)))
    dots = sum(p > 10 for p in peaks)
    # On these red-dominant patches (green above blue) this is the hue
    # angle in degrees. It cancels a neutral offset and a shared gain, unlike
    # raw blue/red which varies considerably with exposure on these shots.
    def hue(x, y):
        red, green, blue = sample(x, y)
        if red - blue < 5 or green < blue or green > red:
            raise ValueError("expected a warm skin sample, check pose and light")
        return round(60 * (green - blue) / (red - blue), 2)

    return dict(dots=dots, brow=round(mean(sample(543, 381)), 2),
                cheek=hue(508, 512), chin=hue(568, 585),
                neck=hue(510, 642), shoulder=hue(490, 624))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    args = parser.parse_args()
    for light in ("daylight", "overcast", "lamplight"):
        name = f"isabella-{light}.png"
        before, after = (read(folder / name) for folder in (args.before, args.after))
        if before.size != after.size:
            raise ValueError(f"{name} sizes differ")
        a, b = measure(before), measure(after)
        print(name, a, "->", b)
        if a["dots"] <= b["dots"]:
            raise SystemExit(f"{name}: no reduction in pale hairline points")
        for region in ("chin", "neck", "shoulder"):
            if abs(b[region] - b["cheek"]) >= abs(a[region] - a["cheek"]):
                raise SystemExit(f"{name}: {region} did not move toward the cheek")


    def red_regions(folder):
        image = read(folder / "potawatomi_woman-backlight.png")
        width, height = image.size
        scale = height / 800

        def count(x, y, w, h):
            left, top = round(width / 2 + (x - 560) * scale), round(y * scale)
            pixels = image.load()
            total = 0
            for i in range(left, left + round(w * scale)):
                for j in range(top, top + round(h * scale)):
                    r, g, b = pixels[i, j]
                    total += r > 75 and r - g > 45 and r - b > 40
            return total

        return count(620, 456, 33, 70), count(422, 450, 31, 27), count(485, 450, 35, 27)

    # A regional color check catches light leaking through the eyes. The
    # visible rim, shadows and skin appearance also need visual inspection.
    old, new = red_regions(args.before), red_regions(args.after)
    print("red samples (ear, far eye, near eye)", old, "->", new)
    if new[0] <= old[0] or new[1] or new[2]:
        raise SystemExit("Review the ear and eye regions in the rear-light capture")
