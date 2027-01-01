"""The leaves of the web's grown trees for tile_materials.py (T-3910): the two shapes the web packs into a picture coordinate.

From 170 m a tree wears tufts: two triangles on a common ridge, U from 2. Within 14 m single leaves are blades: U under
-0.5, whose outline, veins and colour are computed. leaf-soft.js unpacks both. Read as plain coordinates the tufts show
the empty margin of the picture and a far tree stands bare. Both are read from that file and turned into HLSL word by
word (web_fronts.py).

What differs: every blade has the form the web gives one without a number of its own (its number bends with the wind,
which is not exported), and a blade's raised veins and thinner tissue are left out: they need the web's own light.
"""
import math
import re

import web_light
from web_fronts import WEB, hlsl
from web_photos import one

SOURCE = WEB / 'leaf-soft.js'
DAY = WEB / 'time-of-day.js'


def cut(text, start, end, what):
    if text.count(start) != 1 or text.split(start)[1].count(end) < 1:
        raise ValueError(f'leaf-soft.js: {what} is written otherwise now')
    return text.split(start)[1].split(end)[0]


def said(text, old, new, what):
    if old not in text:
        raise ValueError(f'leaf-soft.js: {what} is written otherwise now')
    return text.replace(old, new)


# What leaf-light.js leaves of that share inside a crown, by estimated means: the fill by where the blade faces (0.86), the sky it sees
# (0.85), the cooler light under the branches (0.8) make about 0.6. At 0.61 the share is the 0.6 the stills were judged with.
KEPT_INSIDE = 0.61
SKY_AND_SUN = 0.40              # Unreal's day round a crown (tile_materials.py `day`) over its sun's own light / pi: 0.395 to 0.40 from 15 to 63 degrees


def sky_share(through, source=DAY):
    """How much of the day round it a leaf inside a crown sends on. The web gives every leaf a fixed share of its colour as light from the
    sky, however deep it sits; without it the shaded side of a crown is black. `through` is the lightness of what passes a leaf."""
    found = re.findall(r'^const LEAF_SKY_DAY = ([\d.]+);', source.read_text(), re.M)
    if len(found) != 1:
        raise ValueError(f'time-of-day.js: LEAF_SKY_DAY is there {len(found)} times, not once')
    return round(float(found[0]) * math.pi / web_light.sun() * KEPT_INSIDE / (through * SKY_AND_SUN), 2)


def read(source=SOURCE):
    """`seat`, for each corner: where it reads the picture, and its place in a tuft. `leaf`, for each pixel: colour and what is cut."""
    text = source.read_text()
    seat = cut(text, 'chiTuft = vec2(-1.);\n#ifdef USE_MAP\n', '  #ifdef USE_BUMPMAP', 'where a tuft reads its picture')
    one(seat, r'^if \(uv\.x > ([\d.]+)\) \{\n', 'leaf-soft.js: what tells a tuft')
    tuft = cut(text, 'if (chiTuft.x>-.5) {', '\n}\n#endif', 'the outline of a tuft')
    blade = cut(text, 'if (vMapUv.x < -.5) {', '\n}\n#endif', 'a blade')
    one(text, r"replace\('#include <alphatest_fragment>', `#include <alphatest_fragment>\s*if \(chiCutTuft\) (discard);`", 'leaf-soft.js: what cuts a tuft')
    one(text, r"varying vec2 (chiTuft);", 'leaf-soft.js: the place in a tuft')
    for old, new, what in (('gl_FrontFacing', '(Front > 0)', 'the back of a blade'), ('atan(', 'atan2(', 'the lobes of a blade'), ('discard;', 'return 0;', 'what is cut from a blade'),
                           ('fwidth(t)', 'Wide / (1.-stalk)', 'how fine a vein is drawn'), ('diffuseColor = bladeBase*sampledDiffuseColor;', 'return sampledDiffuseColor;', 'the colour of a blade')):
        blade = said(blade, old, new, what)
    return {'seat': f'float2 vMapUv = uv, chiTuft = float2(-1, -1);\n{hlsl(seat)}}}\nreturn float4(vMapUv, chiTuft);',
            'leaf': f'float4 sampledDiffuseColor = Seen;\nfloat chiBladeId = 0.5, chiVeinHeight = 0, chiTissue = 1;\nif (chiTuft.x>-.5) {{{hlsl(said(tuft, "chiCutTuft = true;", "return 0;", "what is cut from a tuft"))}\n}}\n'
                    f'if (vMapUv.x < -.5) {{{hlsl(blade)}\n}}\nreturn sampledDiffuseColor;'}
