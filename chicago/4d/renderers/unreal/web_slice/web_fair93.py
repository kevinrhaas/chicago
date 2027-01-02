"""The World's Fair of 1893 as the web's shaders finish it, for tile_materials.py (T-4450, T-4621, T-4675).

Two of the web's files do most of what a visitor sees near by. fair-photo-1893.js lays a photograph over every piece
that has one plain colour a face: which one goes by what the piece is and which way the face looks, and over it come
grooves, single boards, bricks and stones, runs of wash, and windows with a room behind them (fair-openings-1893.js).
fair-materials-1893.js coats the halls, the Administration Building, the Peristyle, the wheel, the shops and the
benches: staff with its courses, sash, doors, flutes, gilt. fair-walks.js lays the bricks of the pavings' edging.
None of it is written again here: the web's text is read and turned from GLSL into HLSL (web_fronts.py), and a part
that is no longer where it was stops the import. The coat's picture is made by the web's own function, run by node.

The halls wear coat and photograph, as on the web, and so they do from an export whose page had put the coat alone on them.

What it is fed with (tile_capture_1893.js): a photographed piece's family as the colour's fourth channel times 255,
its windows and the way its boards lie in the second to fourth coordinates; a coat's kind in the second, and where on a crystal strip a corner lies in the second and fourth. An export
without them stops the import. All arithmetic runs in the web's frame, metres, x east, y up, z south.

A round piece is lit by its round normal (round-normals-1893.js, in the export), while its photograph and its coat go
by the face, as on the web. The face's own normal comes with each corner, in the piece's own axes.
"""
import json
import math
import re
import subprocess
from pathlib import Path

import web_paving
import web_photos
from web_fronts import WEB
from web_photos import numbers, one, spelled
from web_south import bare, once, shader

PHOTO, COAT, OPENINGS, WALKS = (WEB / f for f in ('fair-photo-1893.js', 'fair-materials-1893.js', 'fair-openings-1893.js', 'fair-walks.js'))
MODES = ('hall', 'admin', 'stone', 'ride', 'shops', 'furniture')
PHOTOGRAPHED = 'Photo1893'
COATS = {k: f'{k.capitalize()}1893' for k in MODES}
KINDS = (PHOTOGRAPHED, *COATS.values())
NAMED = re.compile(rf'fair_coat(?:_photo)?_({"|".join(MODES)})_')
ANCHOR = (4500, 11500)      # the web's own place to count the halls' metres from; near it a plain number is fine enough
NUM = web_photos.NUM
INPUTS = ('float3 Colour, float4 Corner, float3 Seen, float2 UV, float2 Told, float4 More, float3 Rel, float3 Near, float3 N, float Side, float3 Inst, float3 Size, float Placed, '
          'float3 Framed, float3 R0, float3 R1, float3 R2, float2 Atlas, float4 OffsetScale, float Rough0, float Metal0, Texture2D Strip, SamplerState StripSampler, Texture2D Cast, SamplerState CastSampler')
OUTPUTS = (('Lie', 'float3'), ('Rough', 'float'), ('Metal', 'float'))


def surface_of(name):
    """The surface a material of an export wears by its name, or None."""
    if name.startswith('fair_photo_'):
        return PHOTOGRAPHED
    m = NAMED.match(name)
    return COATS[m[1]] if m else None


class Known(dict):
    """What the web's template strings may ask for: a name as it stands, or a sum of the web's own numbers, as `(ROOM.arms / 2).toFixed(2)`."""

    def value(self, code):
        m = re.fullmatch(r'(.+)\.toFixed\((\d)\)', code)
        f = re.fullmatch(r'f\((.+)\)', code)
        said, places = (m[1], int(m[2])) if m else (f[1], 2) if f else (code, None)
        said = re.sub(r'\b[A-Za-z_][\w.]*(?:\[\w+\])?', lambda w: repr(self.numbers[w[0]]) if w[0] in self.numbers else '?', said)
        if not re.fullmatch(r'[\d.()+*/\s-]+', said) or '**' in said or '//' in said:
            return None
        v = eval(said, {'__builtins__': {}})      # digits, brackets and the four signs only
        return str(v) if places is None else f'{v:.{places}f}'

    def __init__(self, texts, tables):
        super().__init__(texts)
        self.numbers = tables

    def __contains__(self, code):
        return super().__contains__(code) or self.value(code) is not None

    def __getitem__(self, code):
        return super().__getitem__(code) if super().__contains__(code) else self.value(code)


def table(js, name, what):
    text = re.sub(r'/\*.*?\*/|//[^\n]*', '', one(js, rf'{name} = Object\.freeze\(\{{(.*?)\}}\)', what), flags=re.S)
    return {k: float(v) if '.' in v else int(v) for k, v in re.findall(rf'(\w+):\s*({NUM})', text)}


def text(js, opens, known, what):
    if js.count(opens) != 1:
        raise ValueError(f'{what} is there {js.count(opens)} times, not once')
    return spelled(js, js.index(opens) + len(opens) - 1, known, what)[0]


def chosen(glsl, on, off, what):
    """The lines a shader with these words defined would compile."""
    out, stack = [], []

    def holds(cond):
        for w in re.findall(r'defined\((\w+)\)', cond):
            if w not in on and w not in off:
                raise ValueError(f'{what}: asks for {w}, which nobody here knows')
        said = re.sub(r'defined\((\w+)\)', lambda m: str(m[1] in on), cond).replace('&&', ' and ').replace('||', ' or ').replace('!', ' not ')
        if re.sub(r'True|False|and|or|not|[()\s]', '', said):
            raise ValueError(f'{what}: does not understand "{cond}"')
        return eval(said, {'__builtins__': {}})      # words of logic only
    for line in glsl.splitlines():
        m = re.match(r'\s*#(ifdef|ifndef|if|elif|else|endif)\b\s*(.*)', line)
        if not m:
            if all(now for now, _ in stack):
                out.append(line)
            continue
        kind, rest = m[1], m[2].split('//')[0].strip()
        if kind in ('ifdef', 'ifndef', 'if'):
            yes = holds(f'defined({rest})' if kind == 'ifdef' else f'!defined({rest})' if kind == 'ifndef' else rest)
            stack.append((yes, yes))
        elif kind == 'endif':
            stack.pop()
        else:
            _, had = stack.pop()
            yes = not had and (kind == 'else' or holds(rest))
            stack.append((yes, had or yes))
    if stack:
        raise ValueError(f'{what}: an #if is not closed')
    return '\n'.join(out)


def read(sources=(PHOTO, COAT, OPENINGS)):
    """The web's texts with its numbers in them, still GLSL."""
    photo, coat, openings = (Path(p).read_text() for p in sources)
    strip, pave = web_photos.read(), web_paving.read()
    sizes = {f'{t}.{k}': v for t in ('PANE', 'ROOM', 'HALL_BEHIND') for k, v in table(openings, t, f'fair-openings-1893.js: {t}').items()}
    sizes.update({k.replace('HALL_BEHIND.', 'H.'): v for k, v in sizes.items()})
    sizes.update({f'ROOM_FAMILIES[{i}]': int(v) for i, v in enumerate(numbers(one(openings, r'ROOM_FAMILIES = Object\.freeze\(\[(.*?)\]\)', 'fair-openings-1893.js: who has a furnished room')))})
    sizes.update({n: float(one(photo, rf'export const {n} = ({NUM});', f'fair-photo-1893.js: {n}')) for n in ('NEAR_RELIEF_FLOOR', 'NEAR_GRAIN')})
    sizes.update({f'L.{k}': v for k, v in strip['layer'].items()}, N=len(strip['tile_m']))
    w = pave['stone_m']['macadam']
    tread = text(web_paving.SOURCE.read_text(), '  return `', Known({
        'zones': ''.join(f'\nfairBusy = max(fairBusy, {k:.3f} * fairBox(fairEn + Absolute, vec4({", ".join(map(str, b))})));' for b, k in pave['trod']),
        'en': 'fairEn', 'px': 'fairEnPx', 'light': False, "TREAD_DARK.map((v) => v.toFixed(2)).join(', ')": ', '.join(f'{v:.2f}' for v in pave['dark'])},
        {'stone': w, 'STONE_K[finish]': pave['stone_k']['macadam']}), 'fair-paving-1893.js: the tread')
    row = {k: ', '.join(f'{v:.3f}' for v in strip[k]) for k in ('tile_m', 'strength', 'relief')}
    known = Known({'floats(PHOTO_TILE_M)': row['tile_m'], 'floats(PHOTO_STRENGTH)': row['strength'], 'floats(PHOTO_RELIEF)': row['relief'], 'treadLibrary': '\n' + pave['library'],
                   'paneGlsl': text(openings, 'export const paneGlsl = /* glsl */`', Known({}, sizes), 'fair-openings-1893.js: a window'),
                   "treadGlsl('macadam', false, 'fairEn', 'fairEnPx')": tread}, sizes)
    r = {'photo_head': text(photo, 'const fragmentHead = paneHead + /* glsl */`', known, 'fair-photo-1893.js: its helpers'),
         'photo': text(photo, 'const colour = /* glsl */`', known, 'fair-photo-1893.js: the photographs'),
         'photo_relief': text(photo, 'const relief = /* glsl */`', known, 'fair-photo-1893.js: the relief')}
    behind = text(openings[openings.index('export const hallBehindGlsl'):], '  return /* glsl */`', Known({}, sizes), 'fair-openings-1893.js: the hall behind its glass')
    for k, v in (('project', 'project'), ('coat_head', 'library'), ('coat', 'surfaces'), ('coat_relief', 'bump')):
        r[k] = text(coat, f'const {v}=/* glsl */`', Known({'hallBehindGlsl': behind}, {}), f'fair-materials-1893.js: {v}')
    # the order of the two: the photograph goes under the coat, because its text was put in later at the same place
    for js, lines in ((photo, ("shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>' + colour)", "'#include <normal_fragment_maps>' + relief")),
                      (coat, (".replace('#include <color_fragment>','#include <color_fragment>'+surfaces)", ".replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>'+bump)"))):
        for line in lines:
            once(js, line, line, 'the 1893 fair\'s finishes: where their text goes')
    return r


OFF = ('FAIR_HALL', 'FAIR_ADMIN', 'FAIR_STONE', 'FAIR_RIDE', 'FAIR_SHOPS', 'FAIR_FURNITURE', 'USE_MAP', 'CHI_ROUGH_LIGHT_3748', 'FAIR_CLOTH_1893')


def eye(glsl):
    """The web's shader looks from the camera's axes; here everything stays in the town's. Level and up are all it asks them for."""
    for a, b in (('viewMatrix[1].xyz', 'vec3(0., 1., 0.)'), ('viewMatrix[2].xyz', 'vec3(0., 0., 1.)'), ('mat3(viewMatrix) * ', '')):
        glsl = glsl.replace(a, b)
    return glsl


def turned(glsl, what):
    """Into HLSL: a word it keeps for itself gets another name, and the pictures are read by Unreal's own means."""
    s = re.sub(r'//[^\n]*', '', eye(glsl))
    s = re.sub(r'\bline\b', 'rule', s)
    s = re.sub(r'const float (\w+)\[(\d+)\] = float\[\d+\]\(([^()]*)\);', r'const float \1[\2] = {\3};', s)
    s = re.sub(r'textureGrad\(uPhotoStrip, vec3\((\w+), float\((\w+)\)\), (\w+ / \w+), (\w+ / \w+)\)\.r', r'strip(Strip, StripSampler, \1, \2, \3, \4, 0)', s)
    s = s.replace('textureSize(uPhotoStrip, 0).x', f'{web_photos.TILE}').replace('textureSize(map,0)', 'Atlas')
    s = re.sub(r'texture2D\(uFairFinish,', 'cast(Cast, CastSampler,', s)
    s = s.replace('uPhotoOn > 0.5 && ', '')
    s = shader(bare(s))
    if left := re.findall(r'\b(?:vec[234]|mat[234]|u[A-Z]\w+|texture\w*|gl_\w+|viewMatrix|instanceMatrix|modelMatrix|batchingMatrix|aFair\w+)\b|#\w+|[$`]', s):
        raise ValueError(f'{what} has a part this does not know: {sorted(set(left))[:4]}')
    return s


def placed(project, mode):
    """The coat's vertex text, run at the point seen: what a corner is asked there is the same all over its face."""
    s = chosen(project, {f'FAIR_{mode.upper()}', 'FAIR_CLOTH_1893', *(['USE_MAP'] if mode == 'hall' else [])}, OFF, 'fair-materials-1893.js: project')
    what = 'fair-materials-1893.js: where a face lies'
    if mode == 'furniture':
        s = once(s, 'p*=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));', 'p*=Size.xzy;', what)      # Size goes by Unreal's axes: its second is south, the web's third
    if mode == 'ride':
        s = once(s, 'if(p.x>1000.) p.xz-=', 'if(p.x+Anchor.x>1000.) p.xz-=', what)
    if mode in ('hall', 'stone', 'ride'):      # the metres come in counted from ANCHOR already
        s = re.sub(r'p\.xz-=(vec2\([\d., ]+\));', r'p.xz-=\1-Anchor;', s)
        if s.count('-Anchor') != 1:
            raise ValueError(f'{what}: the metres are counted from another place')
    if mode == 'stone':      # its paving's coordinates lie a thousand up, past what sixteen bits hold: the export says which faces they are, and where in two parts
        s = once(s, 'if(uv.y>900.)', 'if(Told.x>1.5)', what)
        s = once(s, 'st=uv-vec2(0.,1000.);', 'st=Paved;', what)
    if mode == 'hall':      # the web takes the corner out of the number at the corner; here the export has, since the numbers a pixel gets are already blended
        s = once(s, 'float corner=floor(aFairObject/8.);', '', what)
        s = once(s, 'st=vec2(mod(corner,2.),floor(corner/2.));', 'st=vec2(More.w,-Told.y);', what)
    return once(s, 'aFairCloth.w', 'max(Told.y,0.)', what).replace('aFairObject', 'round(Told.x)')      # rounded: a blend of three 64s may come out a hair under


# The web's place and normals at the point seen. `Placed`: 0 where the web has it in the town's metres, 1 in a frame of its own, 2 a shape set down many times.
BEFORE = f'''
float3 near = Near.xzy / 100, up_ = float3(0, 1, 0);
float3 WN = normalize(N.xzy), face = cross(ddx(near), ddy(near));
face = dot(face, face) > 1e-16 ? normalize(face) : WN;      // the face's own, where the corner's normal is a round piece's
face *= dot(face, WN) < 0 ? -1 : 1;
float3 rel = Rel.xzy / 100, inst = Inst.xzy / 100, normal = WN * Side, vViewPosition = -near, vNormal = WN;
float faceDirection = Side;
float2 Anchor = float2({ANCHOR[0]}, {ANCHOR[1]}), Absolute = float2({ANCHOR[0]}, -{ANCHOR[1]});
float3 color = Corner.rgb;
float4 diffuseColor = float4(Colour, 1), sampledDiffuseColor = float4(Seen, 1);
float roughnessFactor = Rough0, metalnessFactor = Metal0;
'''
PHOTO_PLACE = '''
bool Window = abs(Told.x) > 0.25;
float Way = Window ? 0 : Told.y, c_ = cos(Way), s_ = sin(Way);
bool Many = Way > 5;      // tile_capture_1893.js: a shape set down many times; else how far the piece is turned
float3 vFairP = Many ? inst : float3(c_ * rel.x - s_ * rel.z, rel.y, s_ * rel.x + c_ * rel.z);
float3 vFairPN = Window ? face : normalize(float3(More.x, More.z, More.y)), vFairWN = face;
float4 vFairPane = Window ? float4(More.xy, Told.xy) : 0;
float vFairFamily = Corner.a > 0.99 ? 0 : round(Corner.a * 255);      // without the byte the web reads nought
'''
HALL_PLACE = '''
float3 vFairP = rel, vFairPN = normal_, vFairWN = face;
float4 vFairPane = 0;
float vFairFamily = Corner.a > 0.99 ? 0 : round(Corner.a * 255);
'''
COAT_PLACE = '''
float2 uv = UV, vMapUv = UV * OffsetScale.zw + OffsetScale.xy, Paved = More.xy + More.zw;
if (Placed < 0.5) { framed = rel; } else { Anchor = 0; float3 off = Framed.xzy / 100; framed = float3(dot(R0, off), dot(R1, off), dot(R2, off)); }
float3 position = Placed > 1.5 ? inst : framed;
float3 normal_ = Told.x > PAVED ? float3(0, 1, 0) : normalize(float3(More.x, More.z, More.y));
float4 vFairFace, vFairFinish;
float vFairStaffHall;
'''
LIBRARY = f'''
float gmod(float a, float b) {{ return a - b * floor(a / b); }}
float2 gmod(float2 a, float2 b) {{ return a - b * floor(a / b); }}
float at(Texture2D S, SamplerState SS, float2 uv, float layer, float lod) {{
float edge = 0.5 * exp2(ceil(lod)) / {web_photos.TILE};
float2 q = frac(uv);
return S.SampleLevel(SS, float2(uv.x, (layer + clamp(q.y, edge, 1 - edge)) / {web_photos.SLOTS}), lod).r;
}}
float strip(Texture2D S, SamplerState SS, float2 uv, float layer, float2 gx, float2 gy, float bias) {{
float a = length(gx), b = length(gy), most = max(max(a, b), 1e-7), least = max(min(a, b), most / 4);
float2 way = a > b ? gx : gy;
float lod = clamp(log2(least * {web_photos.TILE}) + bias, 0, 9);
way *= 1 - least / most;
return 0.5 * (at(S, SS, uv + way * 0.25, layer, lod) + at(S, SS, uv - way * 0.25, layer, lod));
}}
float4 cast(Texture2D S, SamplerState SS, float2 uv) {{ return S.SampleGrad(SS, uv, ddx(uv), ddy(uv)); }}
'''


def head_of(r):
    """The photographs' functions for the struct, and what a struct may not hold, for the body: its tables and its running numbers."""
    what, text_ = 'fair-photo-1893.js: its helpers', r['photo_head']
    tables = re.findall(r'^const float \w+\[\d+\] = [^\n]*;$', text_, re.M)
    runs = ['float fairPhotoHeight = 0.5;', 'vec2 fairRockDh = vec2(0.0);', 'float fairRockOn = 0.0;', 'float fairPhotoRelief = 0.0;', 'float fairTrod = 0.0;']
    for x in (*tables, *runs):
        text_ = once(text_, x, '', what)
    if len(tables) != 5:
        raise ValueError(f'{what}: {len(tables)} tables, not five')
    return text_, '\n'.join((*tables, *runs))


def code(r, kind):
    """HLSL for one Custom node: INPUTS in, the colour and OUTPUTS out."""
    photo_head, runs = head_of(r)
    hall, mode = kind == COATS['hall'], next((m for m, k in COATS.items() if k == kind), None)
    on = {f'FAIR_{mode.upper()}'} if mode else set()
    if hall:
        on.add('USE_MAP')
    functions, before, colour, relief = '', BEFORE, '', ''
    if mode:
        functions += r['coat_head']
        before += 'float3 framed;' + COAT_PLACE.replace('PAVED', '1.5' if mode == 'stone' else '1e9') + turned(re.sub(r'\bnormal\b', 'normal_', placed(r['project'], mode)), 'fair-materials-1893.js: project')
    if hall or not mode:
        functions += photo_head
        before += HALL_PLACE if hall else PHOTO_PLACE
        body = chosen(r['photo'], on, OFF, 'fair-photo-1893.js: the photographs')
        if not hall:      # a window's own number travels with it: worked out again here it would change from pixel to pixel
            body = once(body, 'vec2 fairCorner = floor((fairUv - fairQ) * 8.0 + 0.5);', 'vec2 fairCorner = More.zw;', 'fair-openings-1893.js: a window\'s own number')
        colour, relief = runs + body, r['photo_relief']
    if mode:
        colour += chosen(r['coat'], on, OFF, 'fair-materials-1893.js: surfaces')
        relief += chosen(r['coat_relief'], on, OFF, 'fair-materials-1893.js: bump')
    names = [re.split(r'[ ]', x.strip())[-1] for x in INPUTS.split(',')]
    sig = f"{INPUTS}, out float3 Bent, out float RoughOut, out float MetalOut"
    call = ', '.join(names)
    return (f'struct F{kind} {{{LIBRARY}{turned(functions, "the 1893 fair: its helpers")}\nfloat3 seen({sig}) {{{before}\n'
            f'{turned(colour, "the 1893 fair: " + kind)}\n{turned(relief, "the 1893 fair: " + kind)}\n'
            f'Bent = normal.xzy; RoughOut = roughnessFactor; MetalOut = metalnessFactor;\nreturn diffuseColor.rgb;\n}}\n}};\nF{kind} S;\nreturn S.seen({call}, Lie, Rough, Metal);')


def edging(source=WALKS):
    """(each paving's bond: a brick's length and height in metres, how far the next course is set off, how dark the joint is; HLSL: the colour's factor
    from Rel, centimetres from ANCHOR, and Bond). The web reads the joints off the picture's own coordinates; sixteen bits
    hold those to a few centimetres only, half a brick, so they are worked out here from where the point is, by the web's own turn."""
    js = Path(source).read_text()
    rows = one(js, r'const bond1893=\{(.*?)\};', 'fair-walks.js: the bonds of 1893')
    bond = {}
    for name, four in re.findall(r'(\w+):\[(.*?)\]', rows):
        said = [x.split('/') for x in four.split(',')]
        bond[name] = [float(x[0]) / float(x[1]) if len(x) == 2 else float(x[0]) for x in said]
    if 'edging' not in bond or any(len(b) != 4 for b in bond.values()):
        raise ValueError('fair-walks.js: the bonds of 1893 have changed shape')
    body = one(js, r"`#include <map_fragment>\n(  vec2 paver=.*?diffuseColor\.rgb\*=1\.-contrast\*max\(area\.x,area\.y\);)", 'fair-walks.js: the joints')
    body = chosen(body, set(), ('FAIR_MIDWAY',), 'fair-walks.js: the joints').replace('fairBond', 'Bond').replace('vMapUv', 'UV')
    body = once(body, 'diffuseColor.rgb*=1.-contrast*max(area.x,area.y);', 'return 1.-contrast*max(area.x,area.y);', 'fair-walks.js: the joints')
    body = shader(re.sub(r'mod\((floor\(paver\.y\)),2\.\)', r'(\1 - 2. * floor(\1 / 2.))', body))
    if re.search(r'fair|gmod|\$|#', body):
        raise ValueError('fair-walks.js: the joints have a part this does not know')
    turn = one(js, r"const a = \(year === '1893' \? (-?\d+) : -?\d+\) \* Math\.PI / 180;\n  const c = Math\.cos\(a\)/8, s = Math\.sin\(a\)/8;", 'fair-walks.js: how the pavings are turned')
    once(js, 'uv.push(c*e - s*n, s*e + c*n);', '', 'fair-walks.js: how the pavings are turned')
    c, s = (f(math.radians(float(turn))) / 8 for f in (math.cos, math.sin))
    e, n = ANCHOR[0], -ANCHOR[1]
    at = [(c * e - s * n) % 1, (s * e + c * n) % 2]      # the courses are counted in pairs
    return bond, f'''if (Bond.x <= 0) return 1;
float2 EN = float2(Rel.x, -Rel.y) / 100;
float2 UV = float2({c:.9f} * EN.x - {s:.9f} * EN.y + {at[0]:.6f}, {s:.9f} * EN.x + {c:.9f} * EN.y + {at[1]:.6f});
{body}'''


CAST = """
const [file, out] = process.argv.slice(1); const fs = await import('node:fs');
const js = fs.readFileSync(file, 'utf8'), at = js.indexOf('function surfaceTile() {'); if (at < 0 || js.indexOf('function surfaceTile() {', at + 1) > 0) throw new Error('fair-materials-1893.js: surfaceTile is not there once');
const body = js.slice(at, js.indexOf('\\n}\\n', at) + 3), THREE = { DataTexture: class { constructor(data, w, h) { Object.assign(this, { data, w, h }); } }, RepeatWrapping: 1, LinearFilter: 1, LinearMipmapLinearFilter: 1 };
const map = new Function('THREE', body + '; return surfaceTile();')(THREE); fs.writeFileSync(out, Buffer.from(map.data.buffer)); console.log(JSON.stringify({ w: map.w, h: map.h }));
"""


def cast(out, source=COAT):
    """The coat's picture (the trowel, its two slopes, the grain of boards) as the web's own function makes it: a PNG at `out`."""
    from ground_grain import png
    raw = Path(out).with_suffix('.rgba')
    done = subprocess.run(['node', '--input-type=module', '-e', CAST, str(source), str(raw)], capture_output=True, text=True)
    if done.returncode:
        raise ValueError(f'the coat\'s picture could not be made: {done.stderr.strip()[-400:]}')
    said = json.loads(done.stdout)
    data = raw.read_bytes()
    raw.unlink()
    if len(data) != said['w'] * said['h'] * 4 or said['w'] & (said['w'] - 1) or said['w'] != said['h']:
        raise ValueError(f'the coat\'s picture is {said["w"]} by {said["h"]} and {len(data)} bytes')
    Path(out).write_bytes(png(data, said['w']))
    return str(out)


def numbers_of(name, record):
    """What an instance is told: {'scalars': {...}, 'vectors': {...}} from the export's record of the material. An export that says too little stops it."""
    kind, scalars, vectors = surface_of(name), {}, {}
    if kind == PHOTOGRAPHED:
        if 'corners' not in record:
            raise ValueError(f'{name}: this export does not say where its windows are; export the year again')
        return {'scalars': scalars, 'vectors': vectors}
    frame = record.get('frame')
    if 'corners' not in record or (kind == COATS['hall'] and 'how far across it' not in record['corners']):      # the second: an export that still packs a crystal strip's corners
        raise ValueError(f'{name}: this export does not say what its faces are; export the year again')
    if frame == 'many':
        scalars['Placed'] = 2.0
    elif frame:      # columns of the web's matrix; its inverse is its transpose, since a frame only turns and moves
        rows = [frame[0:3], frame[4:7], frame[8:11]]
        if any(abs(sum(v * v for v in r) - 1) > 1e-3 for r in rows):
            raise ValueError(f'{name}: its frame is stretched')
        scalars['Placed'] = 1.0
        x, y, z = frame[12:15]
        vectors.update(Origin=(x * 100, z * 100, y * 100), **{f'Turn{i}': tuple(r) for i, r in enumerate(rows)})
    if kind == COATS['hall']:
        vectors['Atlas'] = (*record['atlas'], 0)
    return {'scalars': scalars, 'vectors': vectors}


def rule(kind):
    """What a surface is built from, for the stamp of the units that wear it (run_tiles.py)."""
    import hashlib
    return [code(read(), kind), hashlib.sha256(COAT.read_bytes()).hexdigest(), hashlib.sha256(web_photos.STRIP.read_bytes()).hexdigest(), Path(__file__).read_text()]


def anchored(node, join):
    """Where a point is from ANCHOR, in centimetres: taken off the exact position, so that a brick's joint is a joint."""
    import unreal
    here, off, plain = node('WorldPosition', -2100, 10000), node('Subtract', -1900, 10000), node('TruncateLWC', -1700, 10000)
    join(here, '', off, 'A')
    join(node('Constant3Vector', -2100, 10100, constant=unreal.LinearColor(ANCHOR[0] * 100, ANCHOR[1] * 100, 0, 1)), '', off, 'B')
    join(off, '', plain, '')
    return here, plain


def finished(r, kind, node, join, custom, colour, corner, seen, strip, coat):
    """The surface over the piece's own colour: the colour, then how it lies, how rough and how much of a metal it is; each but the first (expression, its output)."""
    import unreal
    here, rel = anchored(node, join)
    way, place = unreal.MaterialVectorCoordTransformSource, unreal.MaterialPositionTransformSource
    near = node('WorldPosition', -2100, 10300, world_position_shader_offset=unreal.WorldPositionIncludedOffsets.WPT_CAMERA_RELATIVE)
    n = node('VertexNormalWS', -2100, 10400)
    inst = node('TransformPosition', -1700, 10500, transform_source_type=place.TRANSFORMPOSSOURCE_WORLD, transform_type=place.TRANSFORMPOSSOURCE_INSTANCE)
    join(here, '', inst, '')
    axes = []
    for i in range(3):
        axes.append(node('Transform', -1700, 10700 + 100 * i, transform_source_type=way.TRANSFORMSOURCE_INSTANCE, transform_type=unreal.MaterialVectorCoordTransform.TRANSFORM_WORLD))
        join(node('Constant3Vector', -1900, 10700 + 100 * i, constant=unreal.LinearColor(*(float(i == k) for k in range(3)), 1)), '', axes[i], '')

    def vector(name, y, default, parts='rgb'):
        e, m = node('VectorParameter', -1900, y, parameter_name=name, default_value=unreal.LinearColor(*default)), node('ComponentMask', -1700, y, **{c: c in parts for c in 'rgba'})
        join(e, 'RGBA', m, '')
        return m, ''
    off, framed = node('Subtract', -1700, 11100), node('TruncateLWC', -1550, 11100)
    join(here, '', off, 'A')
    join(*vector('Origin', 11150, (0, 0, 0, 0)), off, 'B')
    join(off, '', framed, '')
    sets = [node('TextureCoordinate', -1700, 11300 + 90 * i, coordinate_index=i) for i in range(4)]
    more = custom('return float4(X.xy, Y.xy);', -1500, 11500, 'CMOT_FLOAT4', X=(sets[2], ''), Y=(sets[3], ''))
    picture = [node('TextureObject', -1500, 11700 + 150 * i, texture=t, sampler_type=unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR) for i, t in enumerate((strip, coat))]
    pins = {'Colour': (colour, ''), 'Corner': (custom('return float4(C.rgb, A);', -1500, 10900, 'CMOT_FLOAT4', C=(corner, ''), A=(node('VertexColor', -1700, 10950), 'A')), ''),
            'Seen': (seen, 'RGB'), 'UV': (sets[0], ''), 'Told': (sets[1], ''), 'More': (more, ''), 'Rel': (rel, ''), 'Near': (near, ''), 'N': (n, ''), 'Side': (node('TwoSidedSign', -1700, 10450), ''),
            'Inst': (inst, ''), 'Size': (custom('return float3(length(X), length(Y), length(Z));', -1500, 10800, 'CMOT_FLOAT3', **{k: (a, '') for k, a in zip('XYZ', axes)}), ''),
            'Placed': (node('ScalarParameter', -1700, 11250, parameter_name='Placed', default_value=0.0), ''), 'Framed': (framed, ''),
            **{f'R{i}': vector(f'Turn{i}', 12000 + 100 * i, tuple(float(i == k) for k in range(3)) + (0,)) for i in range(3)},
            'Atlas': vector('Atlas', 12300, (1, 1, 0, 0), 'rg'), 'OffsetScale': vector('BaseColorTexture_OffsetScale', 12400, (0, 0, 1, 1), 'rgba'),
            'Rough0': (node('ScalarParameter', -1700, 12600, parameter_name='RoughnessFactor', default_value=1.0), ''), 'Metal0': (node('ScalarParameter', -1700, 12700, parameter_name='MetallicFactor', default_value=0.0), ''),
            'Strip': (picture[0], ''), 'Cast': (picture[1], '')}
    wanted = [re.split(' ', x.strip())[-1] for x in INPUTS.split(',') if 'SamplerState' not in x]
    if list(pins) != wanted:
        raise ValueError('web_fair93.py: what the node is fed with is not what it asks for')
    e = custom(code(r, kind), -700, 10000, 'CMOT_FLOAT3', **pins)
    out = []
    for k, t in OUTPUTS:
        o = unreal.CustomOutput()
        o.set_editor_property('output_name', k)
        o.set_editor_property('output_type', getattr(unreal.CustomMaterialOutputType, 'CMOT_' + t.upper() + ('1' if t == 'float' else '')))
        out.append(o)
    e.set_editor_property('additional_outputs', out)
    first = node('ComponentMask', -400, 10000, r=True, g=True, b=True, a=False)
    join(e, 'return', first, '')
    return first, *((e, k) for k, _ in OUTPUTS)
