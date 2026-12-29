"""The South Side of 1933 as the web's shaders draw it, for tile_materials.py (T-4675).

Its halls, hospitals, churches and brick landmark are plain boxes with a tint: every window, door, brick, stone and
slate is arithmetic in the web's shaders, and so are the treads of the steps, the turf and cinders of the yards, the
stems of the weeds and the paper on the billboards. As in web_fronts.py nothing is written again here: the web's text
is read and turned from GLSL into HLSL, and a piece of it that is no longer where it was stops the import.

What it is fed with (tile_capture_fairs.js, SOUTH): the colour's fourth channel times 255 is the kind of surface, and
the four sets of coordinates hold the web's own numbers of a corner. All arithmetic runs in the web's frame, metres,
x east, y up, z south; the lit windows of the night are left out, as the web leaves them out by day.

The web paints a pane's mirrored sky as light of its own. Here it goes into the pane's colour, and the pane is smooth
besides, as in the painted fronts.
"""
import re
from pathlib import Path

from web_fronts import WEB, block, hlsl

WALLS, HALLS, HOSPITALS, CHURCHES, LANDMARKS, FABRIC, GROUND = (WEB / f'{n}-1933.js' for n in (
    'south-walls', 'south-halls', 'south-hospitals', 'south-churches', 'south-landmarks', 'south-fabric', 'ground-materials'))
# The recipe's name in an export -> the surface of tile_materials.py.
KINDS = {'fair_hall33': 'Hall1933', 'fair_hospital33': 'Hospital1933', 'fair_church33': 'Church1933', 'fair_brick33': 'Landmark1933',
         'fair_steps33': 'Steps1933', 'fair_lawn33': 'Lawn1933', 'fair_yard33': 'Yard1933', 'fair_poster33': 'Poster1933', 'fair_weeds33': 'Weeds1933'}
MASKED = ('Weeds1933',)
NUMBERED = ('Hall1933', 'Hospital1933', 'Church1933', 'Poster1933', 'Weeds1933', 'Steps1933')      # their corners carry four sets of numbers; the others have the world's place alone
INPUTS = 'float3 Colour, float Packed, float4 A, float4 B, float3 P, float3 W, float3 N, float Side'
CALL = 'Colour, Packed, A, B, P, W, N, Side'
# Unreal's x is the web's, its z the web's y and its y the web's z.
BEFORE = '''
Pane = 0; Keep = 1;
float Kind = round(Packed * 255);
float3 WebN = normalize(N.xzy), WebP = W.xzy / 100, toEye = -P.xzy / 100, cameraPosition = WebP + toEye, vViewPosition = toEye;
float3 normal = WebN * Side;
bool gl_FrontFacing = Side > 0;
float4 diffuseColor = float4(Colour, 1);
'''


def once(text, old, new, what):
    if text.count(old) != 1:
        raise ValueError(f'{what}: "{old}" is there {text.count(old)} times, not once')
    return text.replace(old, new)


def filled(text, start, what, parts=None):
    """The template string after `start`, its ${...} replaced by `parts`; one nobody named stops it."""
    if text.count(start) != 1:
        raise ValueError(f'{what} is there {text.count(start)} times, not once')
    body = text.split(start)[1]
    body = body[:body.index('`')]
    for k, v in (parts or {}).items():
        body = once(body, '${' + k + '}', v, what)
    if '${' in body:
        raise ValueError(f'{what} has a new part: {body[body.index("${"):][:60]}')
    return body


def bare(glsl):
    """Without what a Custom node declares by itself."""
    return '\n'.join(x for x in glsl.splitlines() if not re.match(r'\s*(#include|varying|uniform|precision|attribute)\b', x))


def said(text, name, what):
    got = re.findall(rf'\b{name} = (-?[\d.]+)', text)
    if len(got) != 1:
        raise ValueError(f'{what}: {name} is given {len(got)} times, not once')
    return got[0]


def shader(glsl):
    """GLSL's two-number arc tangent and its derivatives, besides what web_fronts.hlsl does. `half2` is a type to HLSL."""
    s = re.sub(r'\bhalf2\b', 'halfTwo', glsl)
    s = re.sub(r'\bdFdx\b', 'ddx', re.sub(r'\bdFdy\b', 'ddy', s))
    out, at = '', 0
    for m in re.finditer(r'\batan\(', s):
        depth, comma, k = 1, False, m.end()
        while depth:
            depth += {'(': 1, ')': -1}.get(s[k], 0)
            comma |= s[k] == ',' and depth == 1
            k += 1
        out += s[at:m.start()] + ('atan2(' if comma else 'atan(')
        at = m.end()
    return hlsl(out + s[at:])


def node(name, functions, varyings, body, after=''):
    """One struct with the web's functions; `seen` gives the colour, and sets Pane, Keep and Lie."""
    return (f'struct {name} {{\nfloat Pane, Keep, uSouthNight, uSouthShare, uSouthShop, uCourse;\nfloat gmod(float a, float b) {{ return a - b * floor(a / b); }}\n'
            f'{shader(bare(functions))}\nfloat3 seen({INPUTS}, out float3 Bent) {{{BEFORE}uSouthNight = uSouthShare = uSouthShop = 0; uCourse = 1;{varyings}\n'
            f'{shader(bare(body))}\n{after}\nBent = normal.xzy;\nreturn diffuseColor.rgb;\n}}\n}};\n{name} S;\nfloat3 Seen = S.seen({CALL}, Lie);\nGlass = saturate(S.Pane); Keep = S.Keep;\nreturn Seen;')


def read():
    t = {p: Path(p).read_text() for p in (WALLS, HALLS, HOSPITALS, CHURCHES, LANDMARKS, FABRIC, GROUND)}
    masonry = bare(block(t[WALLS], 'export const declarations = varying + `', 'south-walls-1933.js: its helpers'))
    out = {}

    # Halls: aHall = kind, width, spring, rise; aCell = metres along and up the wall, and a kind of filling.
    js = t[HALLS]
    functions = filled(js, 'const GLSL = `', 'south-halls-1933.js: its helpers', {'southWallGLSL.slice(southWallVarying.length)': masonry})
    functions = once(functions, 'float glass = seen * (1. - bar);', 'float glass = seen * (1. - bar); Pane = glass * (1. - drawn);', 'south-halls-1933.js: a pane')
    out['Hall1933'] = node('Hall', functions, '\nfloat4 vHall = float4(Kind, A.zw, B.x); float3 vCell = float3(A.xy, B.y), vHallN = WebN, vHallP = WebP;',
                           filled(js, ".replace('#include <color_fragment>', `", 'south-halls-1933.js: the walls') + '\ndiffuseColor.rgb += hallGlow;\n'
                           + filled(js, ".replace('#include <normal_fragment_maps>', `", 'south-halls-1933.js: the relief'))

    # Hospitals: aWin = the place in a bay and half its opening; aHosp = kind, a number of its own, a style.
    js = t[HOSPITALS]
    functions = filled(js, 'const helpers = `', 'south-hospitals-1933.js: its first helpers') + masonry + filled(js, 'southGLSL.slice(southVarying.length) + `', 'south-hospitals-1933.js: its helpers')
    out['Hospital1933'] = node('Hospital', functions, '\nfloat4 vWin = A; float3 vHosp = float3(Kind, B.xy), vHospAt = WebP, vHospN = WebN; float uHospBase = B.z;',
                               filled(js, 'const paint = `', 'south-hospitals-1933.js: the walls'), 'diffuseColor.rgb += hospGlow; Pane = hospGlass;')

    # Churches: aSurf = metres along and up, kind, a number of its own; aWin = half width, spring, top, a type.
    js = t[CHURCHES]
    colour = once(filled(js, 'const COLOR = `', 'south-churches-1933.js: the walls'), '(viewMatrix*vec4(0.,1.,0.,0.)).xyz', 'vec3(0.,1.,0.)', 'south-churches-1933.js: up')
    out['Church1933'] = node('Church', filled(js, 'const PARS = `', 'south-churches-1933.js: its helpers'),
                             '\nfloat4 vChurch = float4(A.xy, Kind, B.z), vChurchWin = float4(A.zw, B.xy); uCourse = B.w;',
                             colour + '\nif (chKind > 3.5 && chKind < 4.5) Pane = chRough;\n' + filled(js, ".replace('#include <normal_fragment_maps>', `", 'south-churches-1933.js: the relief'))

    # The Binga Arcade: 1 where a wall is brick.
    js = t[LANDMARKS]
    box = re.findall(r"'(float fBox\(.*?\})\\n'", js)
    if len(box) != 1:
        raise ValueError(f'south-landmarks-1933.js: fBox is there {len(box)} times, not once')
    out['Landmark1933'] = node('Landmark', box[0] + '\n' + masonry, '\nfloat vMasonry = Kind; float3 vMasonryAt = WebP, vMasonryN = WebN;',
                               filled(js, ".replace('#include <color_fragment>', `", 'south-landmarks-1933.js: the bricks'))

    # The lots: each finish is a function of its own in one file.
    parts = {}
    for name in ('stepFlight', 'yardGround', 'tufts', 'posterPaper'):
        got = t[FABRIC].split(f'function {name}(')
        if len(got) != 2:
            raise ValueError(f'south-fabric-1933.js: {name} is there {len(got) - 1} times, not once')
        parts[name] = got[1][:got[1].index('\n}\n')]
    paint = ".replace('#include <color_fragment>', `"
    rise = said(t[FABRIC], 'STEP_RISE_M', 'south-fabric-1933.js')
    js = parts['stepFlight'].replace('${STEP_RISE_M}', rise)
    out['Steps1933'] = node('Steps', '', '\nfloat2 vStep = A.xy;', filled(js, paint, 'south-fabric-1933.js: the steps'))
    noise = functions_of(t[GROUND], ('s33Hash', 's33Noise'))
    js = parts['yardGround']
    for kind, i in (('Lawn1933', 1), ('Yard1933', 2)):
        two = {}
        for k in ('cover', 'turf'):
            got = re.findall(rf"const {k} = lawn \? '([^']*)' : '([^']*)';", js)
            if len(got) != 1:
                raise ValueError(f'south-fabric-1933.js: {k} is there {len(got)} times, not once')
            two[k] = got[0][i - 1]
        # The grain of the ground's own picture comes with the ground (ground-materials-1933.js); until then its mean, a half.
        out[kind] = node(kind[:4], noise, '\nfloat2 vS33P = WebP.xz; float4 s33Tex = 0.5;', filled(js, ".replace('#include <roughnessmap_fragment>', `", 'south-fabric-1933.js: the yards', two))
    js = parts['posterPaper']
    out['Poster1933'] = node('Poster', filled(js, 'shader.fragmentShader = `', 'south-fabric-1933.js: a poster\'s helpers'), '\nfloat4 vPoster = A;', filled(js, paint, 'south-fabric-1933.js: a poster'))
    js = filled(parts['tufts'], paint, 'south-fabric-1933.js: the weeds')
    out['Weeds1933'] = node('Weeds', '', '\nfloat3 vWeed = A.xyz;', once(js, 'discard;', 'Keep = 0;', 'south-fabric-1933.js: the weeds'))
    if set(out) != set(KINDS.values()):
        raise ValueError(f'surfaces without a text: {sorted(set(KINDS.values()) ^ set(out))}')
    return out


def functions_of(js, names):
    """Whole GLSL functions by their names."""
    got = []
    for n in names:
        found = re.findall(rf'^float {n}\(.*?^\}}', js, re.S | re.M)
        if len(found) != 1:
            raise ValueError(f'ground-materials-1933.js: {n} is there {len(found)} times, not once')
        got.append(found[0])
    return '\n'.join(got)
