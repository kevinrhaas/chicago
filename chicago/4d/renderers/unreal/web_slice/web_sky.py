"""The web's own sky on the dome of a year (T-4699): the picture web_sky.js took, turned into the light Unreal has to send.

The picture is linear light as the web's sky shader gives it. A visitor of the web sees it through the page's exposure and tone
curve, and a visitor here sees the dome through Unreal's, which are others: the same light would be another blue. So each point
is taken to the colour the web's screen shows (`shown`; the curve is read from three.js and the veil from world.js), and from
there back through Unreal's curve (`unshown`) to the light that gives this colour here, with the year's exposure (web_light.py).

The light of the scene is not made from it. The sky light keeps what it gave before (`kept_light`): its picture shows the web's clouds, for the
water and the panes that mirror it, and its broad light, all that a matt surface can see of a sky, is that of the engine's own sky.
No `unreal` import: tools/test_unreal_slice.py checks it without an engine.
"""
import gzip
import json
import math
import re
from pathlib import Path

import numpy as np

from web_fronts import WEB
from web_photos import NUM, one

THREE, WORLD, CLOUDS = WEB.parent / 'vendor/three-0.185.1/three.module.js', WEB / 'world.js', WEB / 'sky-clouds.js'
LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)


# ---------------------------------------------------------------- the file

def read(packed, size):
    """web_sky.js `packed` the other way round: (rows, columns, 3) of half floats, the top row first."""
    w, h = size
    raw = gzip.decompress(Path(packed).read_bytes())
    if len(raw) != w * h * 6:
        raise ValueError(f'{packed}: {len(raw)} bytes are no {w} by {h} picture of half floats')
    steps = np.frombuffer(raw, np.uint8).reshape(6, h, w)
    b = np.cumsum(steps, axis=2, dtype=np.uint8)
    return np.stack([(b[2 * c].astype(np.uint16) << 8) | b[2 * c + 1] for c in range(3)], -1).view(np.float16)


def layout(source=CLOUDS):
    """Where the web's layout has its lowest row: radians over the horizon. The rows follow the square root of the height over it."""
    text = source.read_text()
    one(text, r'(vec2\(az / \(2\.0 \* CHI_PI\) \+ 0\.5, sqrt\(clamp\(\(el - CHI_EMIN\) / \(0\.5 \* CHI_PI - CHI_EMIN\), 0\.0, 1\.0\)\)\);)', 'sky-clouds.js: how the picture is laid out')
    one(text, r'(float az = atan\(d\.x, -d\.z\);)', 'sky-clouds.js: where the picture has its north')
    return float(one(text, rf'const float CHI_EMIN = ({NUM});', 'sky-clouds.js: the lowest row'))


def ways(size, lowest):
    """Which way each row (up) and each column (bearing, from north round by the east) of the picture looks, in radians."""
    w, h = size
    v = 1 - (np.arange(h) + 0.5) / h
    return lowest + v * v * (math.pi / 2 - lowest), ((np.arange(w) + 0.5) / w - 0.5) * 2 * math.pi


def seen(picture, d, lowest):
    """What the picture holds toward `d` (..., 3) in (east, south, up), between its points as a graphics chip reads it."""
    h, w = picture.shape[:2]
    d = d / np.linalg.norm(d, axis=-1, keepdims=True)
    u = (np.arctan2(d[..., 0], -d[..., 1]) / (2 * math.pi) + 0.5) * w - 0.5
    v = (1 - np.sqrt(np.clip((np.arcsin(np.clip(d[..., 2], -1, 1)) - lowest) / (math.pi / 2 - lowest), 0, 1))) * h - 0.5
    x, y = np.floor(u).astype(int), np.floor(v).astype(int)
    fx, fy = (u - x)[..., None], (v - y)[..., None]
    at = lambda i, j: picture[np.clip(j, 0, h - 1), i % w].astype(np.float32)
    return (at(x, y) * (1 - fx) + at(x + 1, y) * fx) * (1 - fy) + (at(x, y + 1) * (1 - fx) + at(x + 1, y + 1) * fx) * fy


# ------------------------------------------------- the web's side of the screen

def said(text, form, what):
    """The numbers at the places marked # in `form`, a piece of the web's text in which every blank may be any run of blanks."""
    pattern = r'\s+'.join(re.escape(w).replace(r'\#', rf'({NUM})') for w in form.split())
    found = re.findall(pattern, text)
    if len(found) != 1:
        raise ValueError(f'{what} is written otherwise now ({len(found)} times as it was)')
    return [float(v) for v in ((found[0],) if isinstance(found[0], str) else found[0])] if '#' in form else []


def curves(source=THREE):
    """The numbers of the two tone curves of three.js that the page can wear."""
    text = source.read_text().replace('\\n', '\n').replace('\\t', ' ')
    a, b, pale, x0, sq, foot = said(text, """float StartCompression = # - #; const float Desaturation = #; color *= toneMappingExposure; float x = min( color.r, min( color.g, color.b ) );
        float offset = x < # ? x - # * x * x : #; color -= offset; float peak = max( color.r, max( color.g, color.b ) ); if ( peak < StartCompression ) return color; float d = 1. - StartCompression;
        float newPeak = 1. - d * d / ( peak + d - StartCompression ); color *= newPeak / peak; float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. ); return mix( color, vec3( newPeak ), g );""", 'three.js: the neutral curve')
    fit = said(text, 'vec3 a = v * ( v + # ) - #; vec3 b = v * ( # * v + # ) + #; return a / b;', 'three.js: the fit of its film curve')
    column = 'vec3( #, #, # )'
    film = said(text, f"""vec3 ACESFilmicToneMapping( vec3 color ) {{ const mat3 ACESInputMat = mat3( {column}, {column}, {column} ); const mat3 ACESOutputMat = mat3( {column}, {column}, {column} );
        color *= toneMappingExposure / #; color = ACESInputMat * color; color = RRTAndODTFit( color ); color = ACESOutputMat * color; return saturate( color );""", 'three.js: its film curve')
    return {'NeutralToneMapping': {'bend': a - b, 'pale': pale, 'foot': (x0, sq, foot)},
            'ACESFilmicToneMapping': {'in': np.reshape(film[:9], (3, 3)).T, 'out': np.reshape(film[9:18], (3, 3)).T, 'over': film[18], 'fit': fit}}


def veil(source=WORLD):
    """How the last step of the web's sky lays its haze over it, as numbers."""
    text = source.read_text()
    lift = said(text, 'export const VEIL_LIFT = #;', 'world.js: VEIL_LIFT')[0]
    luma = said(text, 'const vec3 veilLuma = vec3( #, #, # );', 'world.js: the lightness under the veil')
    said(text, 'vec3 veilColor = uVeilTint * max( dot( gl_FragColor.rgb, veilLuma ) * ${VEIL_LIFT.toFixed(2)}, dot( uHazeColor, veilLuma ) );', 'world.js: the colour of the veil')
    less, low, high = said(text, 'gl_FragColor.rgb = mix( gl_FragColor.rgb, veilColor, uHazeVeil * ( 1.0 - # * smoothstep( #, #, direction.y ) ) );', 'world.js: where the veil thins')
    said(text, 'if ( uHazeBand > 0.0 ) gl_FragColor.rgb = mix( gl_FragColor.rgb, uHazeColor, 1.0 - smoothstep( 0.0, uHazeBand, direction.y ) );', 'world.js: the band at the horizon')
    return {'lift': round(lift, 2), 'luma': luma, 'less': less, 'from': (low, high)}


def encoded(c):
    """Light as a screen's number, sRGB."""
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-8) ** (1 / 2.4) - 0.055)


def decoded(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def toned(light, curve, exposure, numbers):
    """The web's tone curve over linear light: linear light of the screen, 0 to 1."""
    k, c = numbers[curve], np.asarray(light, np.float32) * exposure
    if curve == 'ACESFilmicToneMapping':
        c = c / k['over'] @ k['in'].T
        a, b, d, e, f = k['fit']
        return np.clip((c * (c + a) - b) / (c * (d * c + e) + f) @ k['out'].T, 0, 1)
    low, sq, foot = k['foot']
    x = c.min(-1, keepdims=True)
    c = c - np.where(x < low, x - sq * x * x, foot)
    peak, d = c.max(-1, keepdims=True), 1 - k['bend']
    over = np.maximum(peak, k['bend'])
    new = 1 - d * d / (over + d - k['bend'])
    g = 1 - 1 / (k['pale'] * (over - new) + 1)
    return np.clip(np.where(peak < k['bend'], c, c * (new / over) * (1 - g) + new * g), 0, 1)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def shown(light, up, sky, numbers, air, bearing=0):
    """The colour a visitor of the web sees, as the screen's own numbers 0 to 1. `up`: how high each point looks (the sine), `bearing`: where to, in
    radians from north by the east, since the haze has the colour of the horizon behind it. `sky`: the export's record."""
    s, c = sky['shown'], encoded(toned(light, sky['shown']['curve'], sky['shown']['exposure'], numbers))
    up, haze, grey = np.asarray(up, np.float32)[..., None], np.array(s['haze'], np.float32).reshape(-1, 3), np.array(air['luma'], np.float32)
    at = np.asarray(bearing) / (2 * math.pi) * len(haze)
    i = np.floor(at).astype(int)
    haze = haze[i % len(haze)] + (haze[(i + 1) % len(haze)] - haze[i % len(haze)]) * (at - i)[..., None].astype(np.float32)
    if s['band'] > 0:
        c = c + (haze - c) * (1 - smooth(0, s['band'], up))
    if s['veil'] > 0:
        pale = np.array(s['veil_tint'], np.float32) * np.maximum((c * grey).sum(-1) * air['lift'], (haze * grey).sum(-1))[..., None]
        c = c + (pale - c) * s['veil'] * (1 - air['less'] * smooth(*air['from'], up))
    return np.clip(c, 0, 1).astype(np.float32)


# --------------------------------------------------------- Unreal's side of the screen
# The engine's own film curve at its defaults, which every year keeps (UE 5.8: TonemapCommon.ush FilmToneMap, PostProcessCombineLUTs.usf
# CombineLUTsCommon, ACESCommon.ush; the settings in Scene.cpp). They are the engine's and not in this repository, so they stand here as numbers.
M = lambda *v: np.array(v, np.float64).reshape(3, 3)
SRGB_XYZ, XYZ_SRGB = M(0.4123907993, 0.3575843394, 0.1804807884, 0.2126390059, 0.7151686788, 0.0721923154, 0.0193308187, 0.1191947798, 0.9505321522), M(3.2409699419, -1.5373831776, -0.4986107603, -0.9692436363, 1.8759675015, 0.0415550574, 0.0556300797, -0.2039769589, 1.0569715142)
AP1_XYZ, XYZ_AP1 = M(0.6624541811, 0.1340042065, 0.1561876870, 0.2722287168, 0.6740817658, 0.0536895174, -0.0055746495, 0.0040607335, 1.0103391003), M(1.6410233797, -0.3248032942, -0.2364246952, -0.6636628587, 1.6153315917, 0.0167563477, 0.0117218943, -0.0082844420, 0.9883948585)
AP0_AP1, AP1_AP0 = M(1.4514393161, -0.2365107469, -0.2149285693, -0.0765537734, 1.1762296998, -0.0996759264, 0.0083161484, -0.0060324498, 0.9977163014), M(0.6954522414, 0.1406786965, 0.1638690622, 0.0447945634, 0.8596711185, 0.0955343182, -0.0055258826, 0.0040252103, 1.0015006723)
D65_60, D60_65 = M(1.0130349146, 0.0061052578, -0.0149709436, 0.0076982301, 0.9981633521, -0.0050320385, -0.0028413174, 0.0046851567, 0.9245061375), M(0.9872240087, -0.0061132286, 0.0159532883, -0.0075983718, 1.0018614847, 0.0053300358, 0.0030725771, -0.0050959615, 1.0816806031)
WIDE_XYZ = M(0.5441691, 0.2395926, 0.1666943, 0.2394656, 0.7021530, 0.0583814, -0.0023439, 0.0361834, 1.0552183)
BLUE, BLUE_BACK = M(0.9404372683, -0.0183068787, 0.0778696104, 0.0083786969, 0.8286599939, 0.1629613092, 0.0005471261, -0.0008833746, 1.0003362486), M(1.06318, 0.0233956, -0.0865726, -0.0106337, 1.20632, -0.19569, -0.000590887, 0.00105248, 0.999538)
AP1_Y = np.array([0.2722287168, 0.6740817658, 0.0536895174])
SLOPE, TOE, SHOULDER, BLACK, WHITE, BLUE_SHARE, WIDER = 0.88, 0.55, 0.26, 0.0, 0.04, 0.6, 1.0
TO_AP1, FROM_AP1 = XYZ_AP1 @ D65_60 @ SRGB_XYZ, XYZ_SRGB @ D60_65 @ AP1_XYZ
WIDE = XYZ_AP1 @ WIDE_XYZ @ FROM_AP1
BLUE_IN, BLUE_OUT = (np.eye(3) * (1 - BLUE_SHARE) + BLUE_SHARE * (AP0_AP1 @ b @ AP1_AP0) for b in (BLUE, BLUE_BACK))


def turned(c, *by):
    """Colours through matrices, one after the other. (This Mac's numpy warns of overflows in a product that has none.)"""
    with np.errstate(all='ignore'):
        for m in by:
            c = c @ m.T
    return c


def film(x):
    """Unreal's tone curve over exposed light (1 is its white before the curve): linear light of the screen. What is under 0 or over 1 the screen cuts."""
    c = turned(np.maximum(np.asarray(x, np.float64), 0), TO_AP1)
    y = np.maximum(turned(c, AP1_Y), 1e-9)[..., None]
    far = ((c / y - 1) ** 2).sum(-1, keepdims=True)
    c = c + (turned(c, WIDE) - c) * (1 - np.exp2(-4 * far)) * (1 - np.exp2(-4 * WIDER * y * y))
    c = turned(c, BLUE_IN, AP1_AP0)
    high, low = c.max(-1, keepdims=True), c.min(-1, keepdims=True)
    full = (np.maximum(high, 1e-10) - np.maximum(low, 1e-10)) / np.maximum(high, 1e-2)
    r, g, b = c[..., :1], c[..., 1:2], c[..., 2:]
    yc = (r + g + b + 1.75 * np.sqrt(np.maximum(b * (b - g) + g * (g - r) + r * (r - b), 0))) / 3
    s = (full - 0.4) / 0.2
    gain = 0.05 * 0.5 * (1 + np.sign(s) * (1 - np.maximum(1 - np.abs(0.5 * s), 0) ** 2))
    c = c * (1 + np.where(yc <= 2 / 3 * 0.08, gain, np.where(yc >= 0.16, 0, gain * (0.08 / np.maximum(yc, 1e-9) - 0.5))))
    hue = np.degrees(np.arctan2(math.sqrt(3) * (c[..., 1:2] - c[..., 2:]), 2 * c[..., :1] - c[..., 1:2] - c[..., 2:]))      # -180 to 180, red at 0
    red = smooth(0, 1, 1 - np.abs(2 * hue / 135)) ** 2 * full * (0.03 - c[..., :1]) * (1 - 0.82)
    c = np.concatenate([c[..., :1] + red, c[..., 1:]], -1)
    c = np.maximum(turned(c, AP0_AP1), 0)
    grey = turned(c, AP1_Y)[..., None]
    log = np.log10(np.maximum(grey + (c - grey) * 0.96, 1e-12))
    toe, shoulder = 1 + BLACK - TOE, 1 + WHITE - SHOULDER
    bt = (0.18 + BLACK) / toe - 1
    at_toe = math.log10(0.18) - 0.5 * math.log((1 + bt) / (1 - bt)) * (toe / SLOPE)
    straight = (1 - TOE) / SLOPE - at_toe
    at_shoulder = SHOULDER / SLOPE - straight
    line = SLOPE * (log + straight)
    dark = np.where(log < at_toe, -BLACK + 2 * toe / (1 + np.exp(np.clip(-2 * SLOPE / toe * (log - at_toe), -700, 700))), line)
    light = np.where(log > at_shoulder, 1 + WHITE - 2 * shoulder / (1 + np.exp(np.clip(2 * SLOPE / shoulder * (log - at_shoulder), -700, 700))), line)
    t = np.clip((log - at_toe) / (at_shoulder - at_toe), 0, 1)
    t = 1 - t if at_shoulder < at_toe else t
    c = dark + (light - dark) * t * t * (3 - 2 * t)
    grey = turned(c, AP1_Y)[..., None]
    return turned(np.maximum(grey + (c - grey) * 0.93, 0), BLUE_OUT, FROM_AP1)


BRIGHTEST = 12.0        # exposed light: nothing of the sky is brighter than this, and the curve is white before it


def film_back(steps=49):
    """A table over the screen's own numbers: the exposed light that Unreal's curve turns into each colour, or the nearest it can show."""
    ax = np.linspace(0, 1, steps)
    want = np.stack(np.meshgrid(ax, ax, ax, indexing='ij'), -1).reshape(-1, 3)
    p = np.log(np.clip(decoded(want) * 1.2, 1e-4, BRIGHTEST))
    off = lambda p: encoded(film(np.exp(p))) - want
    e, damp = off(p), np.full(len(p), 1e-3)
    for _ in range(60):
        j = np.stack([(off(p + np.eye(3)[k] * 1e-4) - e) / 1e-4 for k in range(3)], -1)
        a = np.einsum('nki,nkj->nij', j, j) + (damp[:, None, None] + 1e-9) * np.eye(3)
        q = np.clip(p - np.clip(np.linalg.solve(a, np.einsum('nki,nk->ni', j, e)[..., None])[..., 0], -1, 1), math.log(1e-5), math.log(BRIGHTEST))
        f = off(q)
        better = (f ** 2).sum(-1) < (e ** 2).sum(-1)
        p, e, damp = np.where(better[:, None], q, p), np.where(better[:, None], f, e), np.where(better, damp * 0.3, np.minimum(damp * 4, 1e3))
    return p.reshape(steps, steps, steps, 3).astype(np.float32)


def through(table, c):
    """`table` at the colours `c` (..., 3), between its points."""
    n = len(table) - 1
    f = np.clip(c, 0, 1) * n
    i = np.minimum(f.astype(int), n - 1)
    f, out = f - i, 0
    for k in range(8):
        o = [(k >> b) & 1 for b in range(3)]
        w = np.prod([np.where(o[b], f[..., b], 1 - f[..., b]) for b in range(3)], 0)[..., None]
        out = out + w * table[i[..., 0] + o[0], i[..., 1] + o[1], i[..., 2] + o[2]]
    return out


# What the camera does to a light before its curve, beside the year's exposure. The local exposure (tile_frame.py HIGHLIGHT, SHADE) draws every
# brightness toward middle grey, by what stands round it: 0.6 of that is a mean over half the view. SURROUND is that mean, in stops of exposed
# light, and GAIN is everything that only scales. Both were fitted in stills; see docs/unreal/TILES.md "Light and weather".
SURROUND, GAIN, WIDE_SHARE, MIDDLE = -3.2, 0.75, 0.6, math.log2(0.18)


def exposed(ev100):
    """Exposed light for one cd/m2."""
    return 1 / 2 ** ev100


def eased(light, scales, surround=None, back=False):
    """What the local exposure makes of exposed light; `back`: the exposed light it makes this of."""
    b = SURROUND if surround is None else surround
    u = np.log2(np.maximum(turned(np.asarray(light), LUMA), 1e-9))[..., None]
    out = None
    for s, side in zip(scales, (1, -1)):       # the bright side of middle grey, then the dark one
        k, c = (1 - WIDE_SHARE) * s + WIDE_SHARE, MIDDLE * (1 - s) + WIDE_SHARE * b * (s - 1)
        v = (u - c) / k if back else u * k + c
        base = (1 - WIDE_SHARE) * (v if back else u) + WIDE_SHARE * b - MIDDLE
        out = v if out is None else np.where(base * side > 0, v, out)
    return light * np.exp2(out - u)


def sent(display, table, ev100, scales):
    """The light in cd/m2 that the dome sends, so that the screen shows `display`."""
    return (eased(np.exp(through(table, display)), scales, back=True) / GAIN / exposed(ev100)).astype(np.float32)


def screen(light, ev100, scales, surround=None, gain=None):
    """The other way: what the screen shows of a light in cd/m2."""
    return np.clip(encoded(film(eased(np.asarray(light) * (GAIN if gain is None else gain) * exposed(ev100), scales, surround))), 0, 1)


# ------------------------------------------------------------ is the file right?

def check(picture, sky, lowest):
    """What is wrong with the picture, in words. Its record says what the page saw in 24 places without the picture's layout, and where the sun is."""
    wrong, f = [], picture.astype(np.float32)
    w, h = sky['size']
    if picture.shape != (h, w, 3) or w < 4096 or h < 1280:       # twice the web's own picture of its clouds (sky-clouds.js, 2048 by 640)
        wrong.append(f'it is {picture.shape[1]} by {picture.shape[0]}')
    if not np.isfinite(f).all() or f.min() < 0 or f.max() > 60000:
        wrong.append('it holds light that is none')
    if not 1e-3 < float(np.median(turned(f, LUMA))) < 10:
        wrong.append(f'its light is {float(np.median(turned(f, LUMA))):.3g} in the middle')
    say = np.array([m['light'] for m in sky['marks']], np.float32)
    ways_ = np.array([m['toward'] for m in sky['marks']], np.float32)[:, [0, 2, 1]]
    here = seen(picture, ways_, lowest)
    apart = (np.abs(here - say) / np.maximum(say, 1e-3)).max(-1)
    close = apart < 0.06
    # Half of the marks agree to 0.0013 or better in 1812, 1835 and 1933; turned by a single degree they are 0.012 to 0.033 apart. A mark at a cloud's torn edge may fall between two points.
    if len(say) < 24 or np.median(apart) > 0.005 or close.sum() < len(say) - 6:
        off = [f'{math.degrees(math.atan2(e, -s)) % 360:.0f}' for (e, s, _), ok in zip(ways_, close) if not ok]
        wrong.append(f'the page saw something else toward {", ".join(off) or "most"} degrees: it lies another way round')
    return wrong


# ------------------------------------------------------- the two pictures for Unreal

def dds(path, picture, cube=False):
    """Half floats with a fourth part for the engine's importer. A cube: six squares, east, west, south, north, up, down, as the engine lays them."""
    import struct
    faces = picture if cube else picture[None]
    n, h, w = faces.shape[:3]
    head = struct.pack('<4s7I44x', b'DDS ', 124, 0x100F, h, w, w * 8, 0, 0) + struct.pack('<8I', 32, 4, 113, 0, 0, 0, 0, 0) + struct.pack('<5I', 0x1008 if cube else 0x1000, 0xFE00 if cube else 0, 0, 0, 0)
    with open(path, 'wb') as f:
        f.write(head)
        for face in faces:
            f.write(np.concatenate([face.astype(np.float16), np.ones((h, w, 1), np.float16)], -1).tobytes())


def face_ways(size):
    """Which way each point of the engine's cube looks, (6, size, size, 3) in (east, south, up)."""
    c = (np.arange(size) + 0.5) / size * 2 - 1
    u, v = np.meshgrid(c, c)
    one_ = np.ones_like(u)
    d = np.stack([np.stack(p, -1) for p in ((one_, -v, -u), (-one_, -v, u), (u, one_, v), (u, -one_, -v), (u, -v, one_), (-u, -v, -one_))])
    return d, 4 / size ** 2 / (d ** 2).sum(-1) ** 1.5       # and how much of the sky it is


def broad(d):
    """The nine broad waves that carry all the light a matt surface gets from a sky."""
    x, y, z = np.moveaxis(d / np.linalg.norm(d, axis=-1, keepdims=True), -1, 0)
    return np.stack([np.ones_like(x), x, y, z, x * y, y * z, x * z, 3 * z * z - 1, x * x - y * y], -1)


GLARE, GREY = 0.75, (0.25, 0.8)      # the most light of each colour that the mirror gets, as exposed light: above the clouds', and the glow round the sun is white with it; how much colour a cloud has at most, and how much clear air at least


def kept_light(web, old, d, share, glare):
    """The sky light's picture: the web's clouds before the engine's clear air, each in its place and brightness, and a slow factor over it that gives its
    broad light in each colour the strength of `old`'s. So the mirror has the web's clouds, and the year keeps its light. `glare`: the most light of a colour.

    The web's air is not taken. Turned back through the engine's film curve, its glow round the sun asks for fifty times the blue of the rest, and whatever
    makes up for that stained the whole mirror green. Of all changes that restore the light the factor e^wave is the least one, and it leaves no point dark."""
    up = d[..., 2] > 0
    n, w = d[up] / np.linalg.norm(d[up], axis=-1, keepdims=True), share[up].astype(np.float64)
    a, b, y = np.minimum(web[up], glare).astype(np.float64), old[up].astype(np.float64), broad(d[up]).astype(np.float64)
    high = np.degrees(np.arcsin(n[:, 2]))
    low = [np.percentile(b[(high >= h) & (high < h + 6)], 20, axis=0) for h in range(0, 90, 6)]      # the clear air at each height: what the engine's clouds leave free
    air = np.stack([np.interp(high, np.arange(3, 90, 6), c) for c in np.transpose(low)], -1)
    grey = 1 - smooth(*GREY, (a.max(-1) - a.min(-1)) / np.maximum(a.max(-1), 1e-6))
    base = a * grey[:, None] + air * (1 - grey[:, None])
    wave, want = np.zeros((9, 3)), y.T @ (w[:, None] * b)
    for _ in range(40):
        out = base * np.exp(np.clip(y @ wave, -4, 4))
        for c in range(3):      # held a little to what the three colours share, or a cloud takes on a tint
            bend = y.T @ (y * (w * out[:, c])[:, None])
            hold = 0.03 * np.trace(bend) / 9 * (np.arange(9) > 0)
            wave[:, c] -= 0.7 * np.linalg.solve(bend + np.diag(hold), y.T @ (w * out[:, c]) - want[:, c] + hold * (wave[:, c] - wave.mean(1)))
    out = base * np.exp(np.clip(y @ wave, -4, 4))
    lit = old.astype(np.float64).copy()      # under the horizon the sky light is black in every year
    lit[up] = out
    off = np.abs(y.T @ (w[:, None] * (out - b))).max() / (w @ b).min()
    return np.clip(lit, 0, 65000), {'broad_light_off_by': round(float(off), 4), 'clouds': round(float(np.average(grey, weights=w)), 3), 'mean_was': np.average(b, axis=0, weights=w).round().tolist(), 'mean_is': np.average(out, axis=0, weights=w).round().tolist()}


def longlat(path):
    """The engine's own .hdr of a cube: north in the middle, east right of it, the zenith on top (SimpleElementPixelShader.usf CubemapTextureProperties)."""
    import sky_picture
    return np.array([line for _, line in sky_picture.rows(path, 1)], np.float32)


def from_longlat(picture, d):
    h, w = picture.shape[:2]
    d = d / np.linalg.norm(d, axis=-1, keepdims=True)
    x = ((np.arctan2(d[..., 0], -d[..., 1]) / (2 * math.pi) + 0.5) * w).astype(int) % w
    return picture[np.clip((np.arccos(np.clip(d[..., 2], -1, 1)) / math.pi * h).astype(int), 0, h - 1), x]


def scales():
    """How much of the contrast over and under middle grey the year's camera keeps, from the file that sets it (it needs an engine to be imported)."""
    text = (Path(__file__).resolve().parent / 'tile_frame.py').read_text()
    return said(text, 'HIGHLIGHT, SHADE = #, #', 'tile_frame.py: the local exposure')


def read_web():
    """Every number this takes from the web's files: part of the frame's stamp (run_tiles.py)."""
    c = curves()
    return {'curves': {k: {n: np.asarray(v).round(7).tolist() for n, v in d.items()} for k, d in c.items()}, 'veil': veil(), 'lowest': layout()}


LIGHT_SIZE = 256


def dome(export, sky, ev100, out):
    """The picture for the dome as exposed light: the material multiplies it with 2 ** ev100. Says what it holds."""
    lowest = layout()
    picture = read(Path(export) / sky['file'], sky['size'])
    if wrong := check(picture, sky, lowest):
        raise ValueError("the web's sky is not whole: " + '; '.join(wrong))
    table, numbers, air, keep = film_back(), curves(), veil(), scales()
    up, bearing = ways(sky['size'], lowest)
    up = np.sin(up)
    lit = np.empty(picture.shape, np.float16)
    for y in range(0, len(up), 64):
        rows = picture[y:y + 64].astype(np.float32)
        lit[y:y + 64] = sent(shown(rows, np.repeat(up[y:y + 64, None], rows.shape[1], 1), sky, numbers, air, bearing[None]), table, 0, keep)
    dds(out / 'T_Year_WebSky.dds', lit)
    np.save(out / 'web_sky.npy', lit)
    sun = np.array(sky['sun'])[[0, 2, 1]]
    disc = sent(shown(np.array(sky['disc']['light'], np.float32), sun[2], sky, numbers, air, math.atan2(sun[0], -sun[1])), table, 0, keep)
    return {'picture': 'T_Year_WebSky', 'size': list(sky['size']), 'mean': [round(float(v), 4) for v in lit[:len(up) // 2].astype(np.float32).mean((0, 1))], 'ev100': ev100, 'lowest': lowest,
            'sun': {'toward': sun.tolist(), 'from_cos': sky['disc']['from_cos'], 'over': sky['disc']['over'], 'light': [float(v) for v in disc]}}


def light(job):
    """The sky light's cube, once the engine has drawn its own sky: in cd/m2."""
    out = Path(job['sky_result']).parent
    d, share = face_ways(LIGHT_SIZE)
    web = seen(np.load(out / 'web_sky.npy'), d, job['web_sky']['lowest']) * 2 ** job['web_sky']['ev100']
    lit, how = kept_light(web, from_longlat(longlat(out / 'T_Year_SkyLight.hdr'), d), d, share, GLARE * 2 ** job['web_sky']['ev100'])
    dds(out / 'T_Year_WebLight.dds', lit, cube=True)
    (out / 'web_light.json').write_text(json.dumps(how))


if __name__ == '__main__':       # tile_sky.py calls it from inside the engine, whose Python has no numpy
    import sys
    light(json.loads(Path(sys.argv[1]).read_text()))
