"""The painted house fronts of 1904 and 1933 as the web's shaders draw them, for tile_materials.py (T-2833, T-4272).

A stand-in house is a box with a tint. Its storeys, windows, doors, brick and shop fronts are arithmetic in the
web's shaders: context.js for 1904, south-walls-1933.js for the streets south of the 1933 fair. That arithmetic is
not written again here: it is read from the web's file and turned from GLSL into Unreal's HLSL word by word, so a
change on the web comes along. What the arithmetic is fed with arrives in the export:

- 1904: one shared box, placed once a house. Corners: first coordinates the web's own unscaled `position` along the
  wall and up, second 1 where the wall faces x, and 1 on a wall (0 on roof and cornice). Each house, as custom data:
  0 to 2 the tint, 3 to 6 the web's `aStyle`, 7 to 9 the box's width, height and depth in metres.
- 1933: whole boxes (tile_capture_fairs.js). Corners: first coordinates metres along the wall and up, second half
  its length and its height, in the colour's fourth channel kind, finish and which wall it is; third and fourth
  coordinates the web's random number in three whole parts (the first plus 1) and a row house's width. Off the walls:
  a cornice's first coordinates end in how far down it a corner lies, 0 to 1; a roof's are metres from the house's
  middle, its second half its size.

The web's glass is a matte colour. Here a pane is smooth as well, so it mirrors the sky; that is the one thing added.
"""
import re
from pathlib import Path

WEB = Path(__file__).resolve().parents[2] / 'web/js'
SOURCES = (WEB / 'south-walls-1933.js', WEB / 'context.js')
FIELDS = 10             # custom data a house of 1904 carries
GLASS_ROUGH = 0.12      # a pane's roughness; set by eye, the web has none
WORDS = {'vec2': 'float2', 'vec3': 'float3', 'vec4': 'float4', 'fract': 'frac', 'mix': 'lerp', 'mod': 'gmod', 'module': 'module_'}
# What the web's code calls what: here from the corners, and by day alone (its night comes from the web's clock).
BEFORE_33 = '''
int Code = round(Packed * 255);
bool Own = Told.x > 0.5;      // an export before the house's own numbers has none: a number from colour and height, and 7.6 m for a row house
float4 vFacB = float4(Code % 4, (Code / 4) % 3, Own ? ((round(Told.x) - 1) * 65536 + round(Told.y) * 256 + round(Told.z)) / 16777216 : Seed, Own ? Told.w : 7.6);
int Wall = (Code / 12) % 3;
float vWall = Wall == 2 ? 1 : Wall == 1 ? -1 : 0;      // 2 is a wall that faces the box's own x: the web's plus
float vSouthFront = Code >= 36 ? 1 : 0;
float4 vFacA = float4(UV, Half);
float3 Along = normalize(cross(float3(0, 0, 1), N) + float3(1e-6, 0, 0));
Along *= dot(ddx(P), Along) * ddx(UV.x) + dot(ddy(P), Along) * ddy(UV.x) < 0 ? -1 : 1;
bool Flat = N.z > 0.5;
float4 vSouthEye = float4(float3(dot(-P, Along), -P.z, abs(dot(P, N))) / 100, Flat ? 0 : Capped ? max(UV.y, 0.002) : 1);      // under .001 is the web's word for a roof
float4 vSouthRoof = Capped ? float4(UV, Half) : float4(EN, 1e4, 1e4);
float uSouthNight = 0, uSouthShare = 0, uSouthShop = 0;
float3 totalEmissiveRadiance = 0;
float4 diffuseColor = float4(Colour, 1);
if (vWall == 0 && !Flat && !Capped) return float4(Colour, 0);      // an export before the cornice's own numbers
'''
BEFORE_04 = '''
bool xFace = Which.x > 0.5;
float Long = xFace ? Size.z : Size.x;
float4 vFacA = float4(UV.x * Long, UV.y * Size.y, 0.5 * Long, Size.y);
float4 vFacB = Style;
float vWall = Which.y * (xFace ? 1 : -1);
float4 diffuseColor = float4(Colour, 1);
'''


def block(text, start, what):
    """The template string that begins after `start`."""
    if text.count(start) != 1:
        raise ValueError(f'{what} is there {text.count(start)} times, not once')
    body = text.split(start)[1]
    body = body[:body.index('`')]
    if '${' in body:
        raise ValueError(f'{what} is put together from parts now')
    return body


def closing(text, i):
    """Where the bracket opened at `i` closes, and whether a comma stands directly inside it."""
    depth, comma = 0, False
    for k in range(i, len(text)):
        depth += {'(': 1, ')': -1}.get(text[k], 0)
        comma |= text[k] == ',' and depth == 1
        if not depth:
            return k, comma
    raise ValueError('a bracket is not closed')


def hlsl(glsl):
    s = re.sub(r'//[^\n]*', '', glsl)
    s = re.sub(r'\b(' + '|'.join(WORDS) + r')\b', lambda m: WORDS[m[1]], s)
    at = 0
    while m := re.compile(r'\b(float[234])\(').search(s, at):      # vec3(x) is three times x; HLSL says that as a cast
        end, comma = closing(s, m.end() - 1)
        if comma:
            at = m.end()
        else:
            s = f'{s[:m.start()]}(({m[1]})({s[m.end():end]})){s[end + 1:]}'
            at = m.start() + len(m[1]) + 4
    return s


def held(text, line, more, what):
    """`text` with `more` after the one place that says `line`: how much of a spot is glass is known only there."""
    if text.count(line) != 1:
        raise ValueError(f'{what}: "{line}" is there {text.count(line)} times, not once')
    return text.replace(line, line + more)


def helpers(context):
    text = block(context, 'const FACADE_FRAGMENT_DECL = `', 'context.js: the helpers of the house fronts')
    return '\n'.join(x for x in text.splitlines() if not re.match(r'\s*(flat )?varying', x))


def node(name, functions, inputs, before, body, call):
    """A Custom node may hold no function of its own, but a struct with functions."""
    return (f'struct {name} {{\nfloat gmod(float a, float b) {{ return a - b * floor(a / b); }}\n{hlsl(functions)}\n'
            f'float4 seen({inputs}) {{\nfloat Glass = 0;{before}{hlsl(body)}return float4(diffuseColor.rgb, saturate(Glass));\n}}\n}};\n{name} S;\nreturn S.seen({call});')


def fronts_33(sources=SOURCES, capped=True):
    """`capped`: the export has the cornices' and roofs' own numbers. Colour, Packed, UV, Half, Told, P (from the camera, cm), N, EN (metres) -> the wall's colour, and how much of it is glass."""
    walls, context = (Path(p).read_text() for p in sources)
    own = block(walls, 'export const declarations = varying + `', 'south-walls-1933.js: its helpers')
    own = '\n'.join(x for x in own.splitlines() if not x.startswith('uniform'))
    body = held(block(walls, 'export const walls = `', 'south-walls-1933.js: the walls'), 'wall=mix(wall,portal,opening);',
                ' Glass = visible * opening * pane * (1. - bar) * (1. - max(brass, 0.));', 'south-walls-1933.js')
    return node('South', helpers(context) + own, 'float3 Colour, float Packed, float2 UV, float2 Half, float4 Told, float Seed, float3 P, float3 N, float2 EN', f'\nbool Capped = {str(capped).lower()};' + BEFORE_33, body,
                'Colour, Packed, UV, Half, Told, frac(dot(floor(Colour * 255 + 0.5), float3(0.137, 0.311, 0.523)) + Half.y * 1.7), P, N, EN')


def fronts_04(source=SOURCES[1]):
    """Colour, UV, Which, Style, Size -> the wall's colour, and how much of it is glass."""
    context = Path(source).read_text()
    body = held(block(context, 'const FACADE_FRAGMENT = `', 'context.js: the house fronts'), 'diffuseColor.rgb = mix(far, c, crisp);',
                ' Glass = win * (1. - clamp(sash, 0., 1.)) * (1. - door) * crisp;', 'context.js')
    return node('Front', helpers(context), 'float3 Colour, float2 UV, float2 Which, float4 Style, float3 Size', BEFORE_04, body, 'Colour, UV, Which, Style, Size')
