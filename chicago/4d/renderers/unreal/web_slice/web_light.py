"""The one exposure the web looks at a year with, for tile_frame.py (T-4675).

The web's eye does not adapt: its sun, its exposure and so the brightness of a sunlit surface are fixed. Unreal's camera
adapted over two stops and opened up wherever half a view lay in shade, so sunlit ground turned pale in every year. Here
the exposure is worked out once, from the sun's height and from a grey card held into the web's own light.

CARDS is that measurement (28 December 2026): lying cards of 18% grey, 60 m over the visitor's start in the web's page,
unshadowed, read from the picture and taken back through the web's tone curve and exposure: the light a white surface would
send. They hold for the sun and the exposure named in MEASURED_WITH. When world.js changes one of these, `read` stops the
import: the cards have to be measured again. 1835's own card lay under its closed sky and is left out, since a clear day's
exposure is kept in all weathers, as the web keeps it.
"""
import math
import re

from web_fronts import WEB

SOURCE = WEB / 'world.js'
MEASURED_WITH = {'BASE_EXPOSURE': 0.95, 'SUN_INTENSITY': 3.0, 'SUN_COLOR': 0xfff2dc}
# The sun's height in degrees, and the light sent back: 1871, 1812, 1933, 1893 (both scenes), 1904.
CARDS = ((15.4, 0.466), (43.2, 0.581), (54.7, 0.692), (62.2, 0.758), (62.9, 0.763))
# Stops between the exposure that would show the card with the web's own light and the one the pictures agree at. Unreal's
# tone curve and local exposure lift dark ground, which most of a view is, so the card itself stands lighter than the web's.
# Found in four views of 1933, whose lower thirds stood at 62, 74, 57 and 98 beside the web's 63, 69, 58 and 94.
STOPS = -3.0


def read(source=SOURCE):
    """The web's sun and exposure, which must be the ones the cards were measured with."""
    text, got = source.read_text(), {}
    for name, form in (('BASE_EXPOSURE', r'^const BASE_EXPOSURE = ([\d.]+);'), ('SUN_INTENSITY', r'^\s*const SUN_INTENSITY = ([\d.]+);'),
                       ('SUN_COLOR', r'^\s*const SUN_COLOR = new THREE\.Color\((0x[0-9a-f]{6})\);')):
        found = re.findall(form, text, re.M)
        if len(found) != 1:
            raise ValueError(f'world.js: {name} is there {len(found)} times, not once')
        got[name] = int(found[0], 16) if found[0].startswith('0x') else float(found[0])
    if got != MEASURED_WITH:
        raise ValueError(f'world.js lights the town otherwise now ({got}): the grey cards of web_light.py have to be measured again')
    return got


def sun():
    """The web's sun as a leaf or a wall gets it head on: its strength times the lightness of its colour."""
    got = read()
    parts = [((got['SUN_COLOR'] >> k) & 255) / 255 for k in (16, 8, 0)]
    return got['SUN_INTENSITY'] * sum(w * (c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for w, c in zip((0.2126, 0.7152, 0.0722), parts))


def card(elevation_deg):
    """The light the web's sunlit card sends back with the sun this high: between two cards by the sine of the height, over the last one in step with it."""
    s, rows = math.sin(math.radians(elevation_deg)), [(math.sin(math.radians(h)), v) for h, v in CARDS]
    if elevation_deg < CARDS[0][0] - 0.1:
        raise ValueError(f'no grey card was measured for a sun at {elevation_deg:.1f} degrees')
    if s >= rows[-1][0]:
        return rows[-1][1] * s / rows[-1][0]
    for (a, x), (b, y) in zip(rows, rows[1:]):
        if s <= b:
            return x + (y - x) * max(0.0, (s - a) / (b - a))


def exposure(elevation_deg, ground_lux):
    """EV100 for a year: the light on Unreal's level ground over the light of the web's card."""
    read()
    return round(math.log2(ground_lux / card(elevation_deg) / math.pi * 100.0 / 12.5) + STOPS, 2)
