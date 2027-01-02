"""The leaves of the web's grown trees for tile_materials.py (T-3910): the two shapes the web packs into a picture coordinate.

From 170 m a tree wears tufts: two triangles on a common ridge, U from 2. Within 14 m single leaves are blades: U under
-0.5, whose outline, veins and colour are computed. leaf-soft.js unpacks both. Read as plain coordinates the tufts show
the empty margin of the picture and a far tree stands bare. Both are read from that file and turned into HLSL word by
word (web_fronts.py).

The same file grades the colour: a spray is dark at its twig and lighter at its tips, and says how thin it is there (`chiMembrane`).
leaf-light.js then lights the crown of a grown tree: the further out on its sunward side a branch sits, the more and the
yellower the light on it, the deeper in its shade, the less and the bluer (CROWN_VERTEX, CROWN_SHADE). Both are read here too.

Both ask the day: how far the leaves have turned, what the heat and a dry spell did to them (season.js). The export says it
(`scene.shown.leaves`), and 1871, dated 8 October after weeks without rain, has all three. Street trees are another thing far
off: past 44 m the web draws them as a picture (tree-cards.js) whose light has no crown in it, so here the crown light ends there too.

What differs: every blade has the form the web gives one without a number of its own (its number bends with the wind,
which is not exported). Left out, and named in web_shaders.json: the raised veins, a card that thins out when it
is seen from its edge (its shadow would thin with it), the pigment the sky's light takes up in a shaded spray (a material
does not know its shadow here), what the crown does to the sky's light that Lumen brings, the warmer core of the light that
comes through a leaf, and the halo round the sun.
"""
import math
import re

import web_light
from web_fronts import WEB, hlsl
from web_photos import one

SOURCE = WEB / 'leaf-soft.js'
LIGHT = WEB / 'leaf-light.js'
DAY = WEB / 'time-of-day.js'


def cut(text, start, end, what, file='leaf-soft.js'):
    if text.count(start) != 1 or text.split(start)[1].count(end) < 1:
        raise ValueError(f'{file}: {what} is written otherwise now')
    return text.split(start)[1].split(end)[0]


def said(text, old, new, what, file='leaf-soft.js'):
    if old not in text:
        raise ValueError(f'{file}: {what} is written otherwise now')
    return text.replace(old, new)


# For the near trees whose leaves and trunk share one sheet: what leaf-light.js leaves of that share, by estimated means: the fill by where the blade faces, the sky it sees,
# the cooler light under the branches. Until January 2027 this was 0.61, rounded up to fit stills whose far leaves were 13 to 17% too dark (texture_positions.js, colourUnderCut).
KEPT_INSIDE = 0.86 * 0.85 * 0.8
SKY_AND_SUN = 0.40              # Unreal's day round a crown (tile_materials.py `day`) over its sun's own light / pi: 0.395 to 0.40 from 15 to 63 degrees


def leaf_sky(source=DAY):
    """The share of its colour that the web gives every leaf as light from the sky."""
    found = re.findall(r'^const LEAF_SKY_DAY = ([\d.]+);', source.read_text(), re.M)
    if len(found) != 1:
        raise ValueError(f'time-of-day.js: LEAF_SKY_DAY is there {len(found)} times, not once')
    return float(found[0])


def in_days_light():
    """Unreal's light for one unit of the web's: both as shares of a white surface under their own sun, whose light the day round a crown is SKY_AND_SUN of."""
    return math.pi / (web_light.sun() * SKY_AND_SUN)


WHITE = 'return dot(Day, float3(0.2126, 0.7152, 0.0722));'        # the day round a crown by its lightness alone: `uLeafSky` is one number, whatever the sun's colour


def sky_share(through, source=DAY):
    """How much of the day round it a leaf inside a crown sends on. The web gives every leaf a fixed share of its colour as light from the
    sky, however deep it sits; without it the shaded side of a crown is black. `through` is the lightness of what passes a leaf."""
    return round(leaf_sky(source) * in_days_light() * KEPT_INSIDE / through, 2)


# What leaf-soft.js asks the day, by the names season.js and rain-wet.js have for it. The export writes them down.
ASKED = {'turn': 'chiCanopyTurn', 'wilt': 'chiCanopyHeat', 'fresh': 'chiCanopyLife', 'dry': 'chiCanopyDust'}
NOT_DRAWN = {'snow': 'snow on the leaves', 'rain': 'rain on the leaves', 'ice': 'ice on the leaves', 'dew': 'dew on the leaves', 'frost': 'frost on the leaves'}


def day_of(scene):
    """How the day left the leaves, 0 to 1 each: from a manifest's `scene`. None: an export from before that was written down."""
    said = (scene.get('shown') or {}).get('leaves')
    if said is None:
        return None
    if missing := sorted({*ASKED, *NOT_DRAWN} - set(said)):
        raise ValueError(f"the export does not say of the leaves: {', '.join(missing)}")
    if seen := [v for k, v in NOT_DRAWN.items() if said[k] > 0.01]:
        raise ValueError(f"the web shows {' and '.join(seen)}, and Unreal does not draw that")
    return {k: float(said[k]) for k in ASKED}


def days(day):
    return ', '.join(f'{name} = {(day or {}).get(k, 0):.4f}' for k, name in ASKED.items())


def read(source=SOURCE, day=None):
    """`seat`, for each corner: where it reads the picture, and its place in a tuft. `leaf`, for each pixel: colour, what is cut, and in `Membrane` how thin it is."""
    text = source.read_text()
    seat = cut(text, 'chiTuft = vec2(-1.);\n#ifdef USE_MAP\n', '  #ifdef USE_BUMPMAP', 'where a tuft reads its picture')
    one(seat, r'^if \(uv\.x > ([\d.]+)\) \{\n', 'leaf-soft.js: what tells a tuft')
    tuft = cut(text, 'if (chiTuft.x>-.5) {', '\n}\n#endif', 'the outline of a tuft')
    blade = cut(text, 'if (vMapUv.x < -.5) {', '\n}\n#endif', 'a blade')
    one(text, r"replace\('#include <alphatest_fragment>', `#include <alphatest_fragment>\s*if \(chiCutTuft\) (discard);`", 'leaf-soft.js: what cuts a tuft')
    one(text, r"varying vec2 (chiTuft);", 'leaf-soft.js: the place in a tuft')
    for old, new, what in (('gl_FrontFacing', '(Front > 0)', 'the back of a blade'), ('atan(', 'atan2(', 'the lobes of a blade'), ('discard;', 'return 0;', 'what is cut from a blade'),
                           ('fwidth(t)', 'Wide / (1.-stalk)', 'how fine a vein is drawn'), ('diffuseColor = bladeBase*sampledDiffuseColor;', '', 'the colour of a blade')):
        blade = said(blade, old, new, what)
    grade = cut(text, '#ifdef USE_MAP\n  // a spray darkens toward its twig', '#endif\n}\n${at}', 'the grading of a spray')
    grade = grade[grade.index('\n') + 1:]
    for old, new, what in (('${LEAF_ROWS.toFixed(1)}', one(text, r'(?m)^const LEAF_ROWS = (\d+);', 'leaf-soft.js: the rows of the leaves') + '.', 'the rows of the leaves'),
                           ("${!lowSpec ? `", '', 'the age of a spray'), ("${relief ? 'vMapUv.x<-.5 ? chiBladeId :' : ''}", 'vMapUv.x<-.5 ? chiBladeId :', 'the age of a blade'), ("` : ''}\n  // Pigment", '\n  // Pigment', 'the end of the age'),
                           ('${relief ? `', '', 'the overlap of two blades'), ("}` : ''}", '}', 'the end of the overlap'), ('#ifdef USE_BUMPMAP', '', 'the relief of a spray'), ('#endif', '', 'the end of the relief'),
                           ('bumpScale', '0.', 'the height of a spray')):
        grade = said(grade, old, new, what)
    if '`' in grade or '#' in grade or '$' in grade:
        raise ValueError('leaf-soft.js: the grading of a spray is put together from other parts now')
    thin = one(text, r'(?m)^  (chiMembrane \*= mix\(1\.,chiTissue,chiIndividual \? 1\. : chiRelief\);)$', 'leaf-soft.js: how thin a blade is')
    grade += said(said(thin, 'chiIndividual', 'vMapUv.x < -.5', 'how thin a blade is'), 'chiRelief', '0.', 'how thin a spray is')
    grade += '\n' + one(text, r'(?m)^  (chiMembrane \*= [^\n]*chiCanopyLife[^\n]*chiCanopyHeat[^\n]*chiCanopyTurn;)$', 'leaf-soft.js: how thin an old leaf is')
    return {'seat': f'float2 vMapUv = uv, chiTuft = float2(-1, -1);\n{hlsl(seat)}}}\nreturn float4(vMapUv, chiTuft);',
            'leaf': f'Membrane = 1;\nfloat4 sampledDiffuseColor = Seen;\nfloat chiBladeId = 0.5, chiVeinHeight = 0, chiTissue = 1;\nif (chiTuft.x>-.5) {{{hlsl(said(tuft, "chiCutTuft = true;", "return 0;", "what is cut from a tuft"))}\n}}\n'
                    f'if (vMapUv.x < -.5) {{{hlsl(blade)}\n}}\n'      # and then it is graded like a spray
                    f'float4 diffuseColor = sampledDiffuseColor;\nfloat chiMembrane = 1, {days(day)};\n{hlsl(grade)}\nMembrane = chiMembrane;\nreturn diffuseColor;'}


def dust(text):
    """What a dry spell lays on a leaf that faces the sky (leaf-soft.js): its three lines, colour, roughness and thinness, and how much dust lies here before them."""
    block = cut(text, 'if (chiCanopyDust>0.) {', '\n}\n', 'the dust on a leaf')
    for old, new, what in (('(normal*mat3(viewMatrix)).y', 'normal.y', 'which way a dusty leaf faces'), ('gl_FrontFacing', '(Front > 0)', 'the underside of a dusty leaf'), ('(1.-canopyRain.x)*', '', 'the rain on the dust')):
        block = said(block, old, new, what)
    lines = [s.strip() for s in block.strip().split('\n')]
    heads = ('float face = ', 'float dust = ', 'diffuseColor.rgb = ', 'roughnessFactor = ', 'chiMembrane *= ')
    if len(lines) != len(heads) or any(not s.startswith(h) for s, h in zip(lines, heads)):
        raise ValueError('leaf-soft.js: the dust on a leaf is written otherwise now')
    return {'lies': '\n'.join(lines[:2]), 'colour': lines[2], 'rough': lines[3], 'thin': lines[4]}


# How far off a street tree is the web's picture of itself and not its mesh: 0 before `CardFrom` metres, 1 past it. Three metres of both, as the web dissolves the one into the other.
NEVER_M = 1e6        # a tree that the web never draws as a picture
FAR = 'return smoothstep(CardFrom - 1.5, CardFrom + 1.5, length(Stand.xy) / 100);'


def crown(source=LIGHT, day=DAY, soft=SOURCE, leaves=None):
    """leaf-light.js, for a grown tree's crown. `dusty`: its colour and, in `Left`, how thin it is under the dust of a dry spell (`leaves`, the day's: day_of). `reach`, for each corner: how far out to the side its branch sits. `lit`, for each pixel: what the sun's
    light is multiplied by, and in `Within` the light the leaf has from the sky and from its neighbours, as a share of the day round it; `Far` is 1 where the web draws the tree as a picture, whose
    light (`lowSpec`) is the sky's share alone. `gloss`: how rough it is, and its highlight, which a far spray of many
    leaves has not."""
    text, file = source.read_text(), 'leaf-light.js'
    one(text, r"(?m)^  const crown = !lowSpec && (mask === 'chiMembrane') && crownLight$", 'leaf-light.js: whose crown is lit')
    one(text, r"(?m)^    const useCrown = crown && shader\.vertexShader\.includes\('(mat3 chiWindFrame =)'\);", 'leaf-light.js: that the crown is a planted tree')
    reach = cut(text, 'const CROWN_VERTEX = /* glsl */ `\n#if defined(USE_BATCHING) || defined(USE_INSTANCING)\n', '#else', 'the reach of a branch', file)
    reach = said(reach, 'chiWindFrame * position', 'Limb.xzy / 100', 'the reach of a branch', file)      # Unreal counts centimetres, and its second number runs south
    fill = cut(text, 'float chiLeafFill = 1.0;\n#if NUM_DIR_LIGHTS > 0\n', '#endif', 'the light in a leaf from behind', file)
    line = one(text, r'(?m)^(reflectedLight\.indirectDiffuse \+= diffuseColor\.rgb \* \(uLeafSky \* chiLeafFill \* \(\$\{mask\}\)\);)$', 'leaf-light.js: the sky in a leaf')
    sides = '  float chiBladeWeight' + cut(text, '  float chiBladeWeight', "${useCrown ? CROWN_SHADE : ''}", 'the two sides of a leaf', file)
    shade = cut(text, 'const CROWN_SHADE = /* glsl */ `\n#if NUM_DIR_LIGHTS > 0\n  if (chiCrownActive && chiCrownSide.z > 0.)\n', '#endif\n`;', 'the light in a crown', file)
    whole = f'{fill}{line}\nvec3 Plain = reflectedLight.indirectDiffuse;\n{sides}{shade}'
    for old, new, what in (('float chiSun = dot(reflectedLight.directDiffuse,vec3(.28,.62,.10));', '', 'the sun on a leaf'), ('(1.-smoothstep(.025,.46,chiSun/chiPeak))*(1.-.6*chiSkyView)', '0.', 'the pigment in a shaded spray'),
                           ('${mask}', 'chiMembrane', 'the mask of a leaf'), ('normal * mat3(viewMatrix)', 'normal', 'the sky a leaf sees'), ('gl_FrontFacing', '(Front > 0)', 'the back of a leaf'),
                           ('directionalLights[0].direction * mat3(viewMatrix)', 'Sun', 'where the sun stands'), ('directionalLights[0].direction', 'Sun', 'the sun behind a leaf'),
                           ('clamp(directionalLights[0].color.g,0.,1.)', '1.', "the sun's strength"), ('reflectedLight.directDiffuse', 'Beam', 'the beam'), ('reflectedLight.indirectDiffuse', 'Inner', 'the fill')):
        whole = said(whole, old, new, what, file)
    left = re.findall(r'reflectedLight|\$|#|`|viewMatrix|chiSun|lowSpec', whole + reach)
    if left:
        raise ValueError(f'leaf-light.js: the light in a crown is put together from other parts now ({left[0]})')
    dull = one(text, r'(?m)^  (float chiSpray = smoothstep\([^\n]*\);\n  float chiGloss = [^\n]*;\n  reflectedLight\.directSpecular \*= mix\(1\.,chiGloss,chiBladeWeight\);)$', 'leaf-light.js: the gloss of a leaf')
    for old, new, what in (('gl_FrontFacing', '(Front > 0)', 'the gloss of its back'), ('reflectedLight.directSpecular *= mix(1.,chiGloss,chiBladeWeight);', 'float Shine = mix(1.,chiGloss,clamp(chiMembrane,0.,1.));', 'how much of it is left')):
        dull = said(dull, old, new, what, file)
    soft = soft.read_text()
    rough = one(soft, r'(?m)^(float chiMany = smoothstep\([^\n]*\);\nroughnessFactor = mix\([^\n]*\);)$', 'leaf-soft.js: how rough a leaf is')
    lies = dust(soft)
    here = f"float3 normal = N.xzy;\nfloat chiCanopyDust = {(leaves or {}).get('dry', 0):.4f};\n{hlsl(lies['lies'])}\n"
    return {'dusty': f"{here}float4 diffuseColor = float4(Colour, 1);\nfloat chiMembrane = Membrane;\n{hlsl(lies['colour'])}\n{hlsl(lies['thin'])}\nLeft = chiMembrane;\nreturn diffuseColor.rgb;",
            'gloss': f"float3 vViewPosition = Near / 100;\n{here}float chiMembrane = Membrane, roughnessFactor;\n{hlsl(rough)}\n{hlsl(lies['rough'])}\n{hlsl(lies['thin'])}\n{hlsl(dull)}\nreturn float2(roughnessFactor, 0.5 * lerp(Shine, 1, Far));",      # 0.5 is the 4% a leaf mirrors head on, here and in three.js
            'reach': f'float3 chiCrownSide = 0;\n{hlsl(reach)}return chiCrownSide;',
            'lit': f'float3 normal = N.xzy, Sun = L.xzy, Beam = 1, Inner = 0;\nfloat chiLeafFill = 1;\nfloat4 diffuseColor = float4(Colour, 1);\nfloat chiMembrane = Membrane, uLeafSky = {leaf_sky(day)};\n'
                   f'{hlsl(whole)}\nWithin = lerp(Inner, Plain, Far) * {in_days_light():.4f};\nreturn lerp(Beam, 1, Far);'}
