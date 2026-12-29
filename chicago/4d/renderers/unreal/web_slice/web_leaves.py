"""The leaves of the web's grown trees for tile_materials.py (T-3910): the two shapes the web packs into a picture coordinate.

From 170 m a tree wears tufts: two triangles on a common ridge, U from 2. Within 14 m single leaves are blades: U under
-0.5, whose outline, veins and colour are computed. leaf-soft.js unpacks both. Read as plain coordinates the tufts show
the empty margin of the picture and a far tree stands bare. Both are read from that file and turned into HLSL word by
word (web_fronts.py).

What differs: every blade has the form the web gives one without a number of its own (its number bends with the wind,
which is not exported), and a blade's raised veins and thinner tissue are left out: they need the web's own light.
"""
import re

from web_fronts import WEB, hlsl
from web_photos import one

SOURCE = WEB / 'leaf-soft.js'


def cut(text, start, end, what):
    if text.count(start) != 1 or text.split(start)[1].count(end) < 1:
        raise ValueError(f'leaf-soft.js: {what} is written otherwise now')
    return text.split(start)[1].split(end)[0]


def said(text, old, new, what):
    if old not in text:
        raise ValueError(f'leaf-soft.js: {what} is written otherwise now')
    return text.replace(old, new)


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
