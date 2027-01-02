"""The fair of 1933 as the web's shaders draw it: its grounds, walks and roads, the finishes of its buildings, its steel
fence and its show windows, for tile_fair33.py (T-4675).

On the web each of these is a plain colour with a shader over it, and three files write that shader one after another.
web_fair33.mjs runs the web's own functions and hands over the text they end up with, the numbers they give it and the
pictures they bake. Here that text is turned into the body of one Unreal node a surface. Nothing of it is written again:

- a finish is one text with parts switched on and off (`#ifdef S33_WEAR`). `resolved` leaves the parts that a surface
  has; what it does not know stops the import.
- what the web works out at a corner (where a picture lies, along which axes) is worked out at the pixel, by the same lines.
- everything runs in the web's frame: metres, x east, y up, z south. Unreal's x is the web's, its z the web's y and its
  y the web's z.

By day only: the lamps, footlights and lit rooms of the night are cut out as whole blocks, and the import stops when
such a block is no longer there.
"""
from __future__ import annotations

import functools
import importlib.util
import json
import re
import struct
import subprocess
import sys
from pathlib import Path

import web_south
from web_fronts import WEB, closing, hlsl
from web_south import bare, filled, once

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
SCRIPT = HERE / 'web_fair33.mjs'
EDGES, SHOWROOMS = WEB / 'edges-1933.js', WEB / 'showrooms-1933.js'
GRIT = ROOT / 'assets/textures/photo_1871_cc0/detail/dirt_detail.jpg'
# A material's name in an export starts with -> its surface. The first that fits.
KINDS = {'fair_fence33_': 'Fence1933', 'fair_yard33_': 'Yard1933', 'fair_lawn33_': 'Lawn1933', 'fair_steps33_': 'Steps1933', 'fair_walk33_': 'Walk1933',
         'fair_surface33_': 'Surface1933', 'fair_finish33_': 'Finish1933', 'showroom_glass_1933': 'Pane1933'}
NUMBERS = ('strength', 'relief', 'rough', 'broad', 'crack', 'oil', 'seam', 'layer')
# A walk of fair_walks -> which of the web's shaders it has.
WALKS = {'court': 'Cement', 'terrace': 'Cement', 'promenade': 'Cement', 'edging': 'Edging', 'path': 'Path', 'sidewalk': 'Side', 'road': 'Road', 'drive': 'Drive'}
ASKED = {'sidewalk': 'south-side-sidewalks', 'road': 'streets', 'drive': 'leif_eriksen'}      # the web's own name of what the export calls by its kind


# --- from the web ---------------------------------------------------------------
# Unreal turns a placed piece's normal with the piece and leaves out how it is stretched, where three.js divides by it (defaultnormal_vertex):
# a gable of one by one by one drawn out to a shed's low roof kept the steep slope's normal, so the side away from the sun was black.
# N as Unreal has it; X, Y and Z the piece's own sides in the world, as long as it is stretched along them.
STRETCHED = 'return normalize(' + ' + '.join(f'{k} * dot(N, {k}) / (length({k}) * dot({k}, {k}))' for k in 'XYZ') + ');'


def node(what: str, out: Path | None = None) -> dict:
    """What web_fair33.mjs says of `ground` or `finish`; with `out`, the pictures too."""
    got = subprocess.run(['node', '--no-warnings', str(SCRIPT), str(WEB.parent), what, *([str(out), sys.executable] if out else [])], capture_output=True, text=True)
    if got.returncode:
        raise ValueError(f'the web\'s shaders of 1933 ({what}) did not run: ' + next((x for x in got.stderr.splitlines() if 'Error' in x), got.stderr[-400:]))
    return json.loads(got.stdout)


asked = functools.lru_cache(maxsize=None)(node)


def dds(raw: bytes, w: int, h: int, layers: int) -> bytes:
    """A stack of pictures as one file the engine reads: DirectDraw Surface with the DX10 header, 8 bits a channel, no smaller ones."""
    if len(raw) != w * h * layers * 4:
        raise ValueError(f'{len(raw)} bytes are not {layers} pictures of {w} by {h}')
    head = struct.pack('<4s7I44x', b'DDS ', 124, 0x100F, h, w, w * 4, 1, 1) + struct.pack('<2I4s5I', 32, 4, b'DX10', 0, 0, 0, 0, 0) + struct.pack('<5I', 0x1000, 0, 0, 0, 0)
    return head + struct.pack('<5I', 28, 3, 0, layers, 0) + raw


# --- the web's language -----------------------------------------------------------
def resolved(text: str, on: dict, what: str) -> str:
    """The text with its #if parts decided. `on`: name -> True, or the words a value stands for. A name of the text's own #define counts too."""
    on, out, stack = dict(on), [], []
    for line in text.splitlines():
        m = re.match(r'\s*#\s*(\w+)\s*(.*?)\s*(//.*)?$', line)
        live = all(s[0] for s in stack)
        if not m or m[1] in ('include', 'extension'):
            if live:
                out.append(line)
            continue
        word, rest = m[1], m[2]
        if word == 'define':
            if live:
                name, _, value = rest.partition(' ')
                if '(' in name:
                    raise ValueError(f'{what}: a #define with arguments, {name}')
                on.setdefault(name, value.strip() or True)
        elif word in ('ifdef', 'ifndef', 'if'):
            yes = (rest in on) == (word == 'ifdef') if word != 'if' else decided(rest, on, what)
            stack.append([yes, yes])
        elif word == 'elif':
            yes = not stack[-1][1] and decided(rest, on, what)
            stack[-1] = [yes, stack[-1][1] or yes]
        elif word == 'else':
            stack[-1] = [not stack[-1][1], True]
        elif word == 'endif':
            stack.pop()
        else:
            raise ValueError(f'{what}: #{word} is not known here')
    if stack:
        raise ValueError(f'{what}: an #if is not closed')
    got = '\n'.join(out)
    for name, value in on.items():
        if value is not True:
            got = re.sub(rf'\b{name}\b', str(value), got)
    return got


def decided(rest: str, on: dict, what: str) -> bool:
    words = re.sub(r'defined\s*\(\s*(\w+)\s*\)|defined\s+(\w+)', lambda m: str((m[1] or m[2]) in on), rest)
    words = words.replace('&&', ' and ').replace('||', ' or ').replace('!', ' not ')
    if not re.fullmatch(r'(True|False|and|or|not|[()\s])+', words):
        raise ValueError(f'{what}: "#if {rest}" is not known here')
    return bool(eval(words, {'__builtins__': {}}))      # noqa: S307  only the words above


def matrices(glsl: str) -> str:
    """mat2(a, b, c, d) * v: GLSL names columns and HLSL rows, so the same four numbers stand on the other side."""
    at = 0
    while m := re.compile(r'\bmat2\(').search(glsl, at):
        end, _ = closing(glsl, m.end() - 1)
        star = re.compile(r'\s*\*\s*').match(glsl, end + 1)
        if not star:
            at = m.end()
            continue
        k = star.end()
        if glsl[k] == '(':
            stop = closing(glsl, k)[0] + 1
        else:
            stop = re.compile(r'[\w.]+').match(glsl, k).end()
            if glsl[stop:stop + 1] == '(':
                stop = closing(glsl, stop)[0] + 1
        new = f'mul({glsl[k:stop]}, float2x2({glsl[m.end():end]}))'
        glsl, at = glsl[:m.start()] + new + glsl[stop:], m.start() + 4
    return glsl


STACKS = ('uS33', 'uFairSurfaces')      # pictures one over another, asked for by a third number
UPSIDE_DOWN = ('fairGrit',)              # a photograph: three turns it over as it loads it, and Unreal does not


def sampled(s: str) -> str:
    """texture2D(name, at) in the engine's own words, with its bias for a picture drawn from fewer pixels than the screen has."""
    at = 0
    while m := re.compile(r'\btexture(2D|Grad)?\(').search(s, at):
        end, depth, cuts = closing(s, m.end() - 1)[0], 0, [m.end()]
        for k in range(m.end(), end):
            depth += {'(': 1, ')': -1}.get(s[k], 0)
            if s[k] == ',' and not depth:
                cuts.append(k + 1)
        args = [s[a:b - 1 if b != end else b].strip() for a, b in zip(cuts, cuts[1:] + [end])]
        name, where = args[0], args[1]
        if name in UPSIDE_DOWN:
            where = f'float2(1, -1) * ({where})'
        how = f"Texture2D{'Array' if name in STACKS else ''}Sample{'Grad' if m[1] == 'Grad' else 'Bias'}"
        rest = args[2:] if m[1] == 'Grad' else ['View.MaterialTextureMipBias']
        if len(args) != (4 if m[1] == 'Grad' else 2):
            raise ValueError(f'a picture is read otherwise now: {s[m.start():end + 1][:80]}')
        new = f"{how}({name}, {name}Sampler, {', '.join([where, *rest])})"
        s, at = s[:m.start()] + new + s[end + 1:], m.start() + len(how)
    return s


def translated(glsl: str) -> str:
    s = re.sub(r'//[^\n]*', '', glsl)
    s = re.sub(r'\bdFdy\(', '-dFdy(', s)      # the web's screen counts upwards, Unreal's down
    s = matrices(s)
    s = re.sub(r'mat3\(viewMatrix\)\s*\*\s*', '', s)      # what the web turns to the eye stays in the town's frame here
    s = s.replace('viewMatrix[1].xyz', 'vec3(0.,1.,0.)')
    s = re.sub(r'\binversesqrt\b', 'rsqrt', s)
    return web_south.shader(sampled(s))


LEFT = re.compile(r'\b(vec[234]|mat[234]|fract|mix|varying|uniform|attribute|dFdx|dFdy|texture|texture2D|textureGrad|viewMatrix|modelMatrix|normalMatrix|instanceMatrix|inversesqrt|S33_\w+|FAIR_\w+|USE_\w+)\b|[`$#]')


def checked(code: str, what: str) -> str:
    if left := LEFT.search(code):
        raise ValueError(f'{what}: "{left[0]}" is left, which Unreal does not know')
    for a, b in ('{}', '()', '[]'):
        if code.count(a) != code.count(b):
            raise ValueError(f'{what}: the brackets {a}{b} do not close')
    return code


def parts(text: str, what: str) -> dict:
    """The pieces of web_fair33.mjs' template by their marks; what three itself puts in is left out."""
    got = re.split(r'^//@(\w+)$', text, flags=re.M)
    # What stands before the first mark belongs to the head, and the web puts some of it before the template.
    out = {'head': got[0]}
    for k, body in zip(got[1::2], got[2::2]):
        out[k] = out.get(k, '') + body
    wanted = re.findall(r'#include <(\w+)>', text)
    lost = [k for k in wanted if k not in out and k != 'begin_vertex']
    if lost or 'void main()' not in out['head']:
        raise ValueError(f'{what}: the shader is put together otherwise now ({lost})')
    out['head'] = out['head'].replace('void main() {', '')
    return {k: re.sub(r'#include <\w+>', '', v) for k, v in out.items() if k != 'end'}


def split_head(head: str):
    """Tables of numbers apart from functions: a struct may not hold the first."""
    tables = re.findall(r'^const float (\w+)\[(\d+)\]\s*=\s*float\[\d+\]\(([^)]*)\);', head, re.M)
    head = re.sub(r'^const float \w+\[.*$', '', head, flags=re.M)
    return bare(head), ''.join(f'static const float {n}[{k}] = {{{v}}};\n' for n, k, v in tables)


# --- the grounds, walks and bodies ------------------------------------------------
# What every one of these surfaces is fed with, and the names the web's lines look for.
INPUTS = ('float3 Base, float3 Map, float3 Own, float3 Told, float2 UV, float3 P, float3 W, float3 N, float3 Laid, float3 L, float3 X, float3 Y, float3 Z, float Side, float2 Shine')
NAMES = [x.split()[-1] for x in INPUTS.split(', ')]
HALF, EIGHT = 2047, 8      # tile_capture_fair33.js
FRAME = '''float3 WebN = normalize(N.xzy), WebP = W.xzy / 100, toEye = -P.xzy / 100, vViewPosition = toEye, cameraPosition = WebP + toEye;
float3 normal = normalize(Laid.xzy), vNormal = WebN;
float faceDirection = Side;
'''
TURNED = '''float3 AX, AY, AZ; float4 Kn, Km;
float3 turned(float3 v) { return v.x * AX + v.y * AY + v.z * AZ; }
'''
ORTHO = '''float3 Long = float3(length(X), length(Y), length(Z));
AX = X / Long.x; AY = Y / Long.y; AZ = Z / Long.z;
float3 LocalN = normalize(Long * float3(dot(WebN, AX), dot(WebN, AY), dot(WebN, AZ)));
'''


def textures(names):
    return ''.join(f', {t} {n}, SamplerState {n}Sampler' for n, t in names), ''.join(f', {n}, {n}Sampler' for n, _ in names)


def stands(vertex: str, on: dict, what: str) -> tuple[str, str]:
    """Where a pixel lies on the ten pictures, by the lines the web has for a corner: (the struct's own numbers and function, the call)."""
    p = parts(vertex, what)
    s = resolved(p['head'] + '\n//@@\n' + p['begin_vertex'], on, what).split('//@@')[1]
    for old, new in (('modelMatrix * ', ''), ('mat3 s33Frame = mat3(1.);', ''), ('viewMatrix * ', '')):
        s = s.replace(old, new)
    s = re.sub(r'normalMatrix \* \(s33Frame \* (\w+)\)', r'turned(\1)', s)
    return (f'float2 vS33P; float vS33L; float3 vS33T, vS33B;\nvoid stand(float3 position, float3 transformed, float3 normal, float2 uv, float aSurface33) {{\n{translated(bare(s))}\n}}\n',
            'stand(L, WebP, LocalN, UV, round(Told.y));\n')


def three_bump(three: dict) -> tuple[str, str]:
    """How three turns the walk's own picture into small bumps: (its functions, its line)."""
    what = "three's bumps"
    pars = once(bare(resolved(three['pars'], {'USE_BUMPMAP': True}, what)), 'vec2 dHdxy_fwd()', 'vec2 dHdxy_fwd(Texture2D bumpMap, SamplerState bumpMapSampler, vec2 vBumpMapUv, float bumpScale)', what)
    line = once(resolved(three['normal'], {'USE_BUMPMAP': True}, what), 'dHdxy_fwd()', 'dHdxy_fwd(bumpMap, bumpMapSampler, UV, Walk.w)', what)
    return translated(pars), translated(line)


def ground(said_: dict, flags=(), walk: str | None = None, extra: str = '', more: str = '', what: str = 'ground-materials-1933.js') -> dict:
    """{code, textures, walk}: one surface over ground-materials-1933.js. `flags` of its record; `walk` a finish of fair-walks.js;
    `extra` a text that the web puts between the colour and the gloss, `more` that text's own functions."""
    on = {f'S33_{f.upper()}': True for f in flags}
    on.update({f'S33_{k.upper()}': w for k, w in zip(NUMBERS, ('Kn.x', 'Kn.y', 'Kn.z', 'Kn.w', 'Km.x', 'Km.y', 'Km.z', 'Km.w'))})
    text, tint = said_['surface']['fragment'], ''
    used = [('uS33', 'Texture2DArray')]
    bump = ('', '')
    if walk:
        w = said_['walks'][ASKED.get(walk, walk)]
        text, what = w['fragment'], 'fair-walks.js'
        own = {f.lower() for f in re.findall(r'^#define S33_(GROUND|UV|CODES|LIGHT|WEAR)$', text, re.M)}
        if own != set(flags):
            raise ValueError(f'{what}: a {walk} is {sorted(own)} on the web and {sorted(flags)} in the export')
        on.update({'USE_BUMPMAP' if w['bump'] else 'USE_NORMALMAP': True, **({} if walk == 'drive' else {'USE_MAP': True})})      # the city's own picture is under a street and its walks, and none under the drive
        used += [('fairWear', 'Texture2D'), ('fairGrit', 'Texture2D')] + ([('bumpMap', 'Texture2D')] if w['bump'] else [])
        if w['bump']:
            if not w['ownBump']:
                raise ValueError(f'{what}: a {walk} takes its bumps from another picture than its own now')
            bump = three_bump(said_['three'])
        if said_['grid'][0] < 0.12 or not re.search(r'fairEN=vec2\(position\.x,-position\.z\);', w['vertex']):
            raise ValueError(f'{what}: the walks are laid otherwise now')
        tint = ', float4 Tint, float4 Bond, float4 Walk'
    p = parts(resolved(text, on, what), what)
    functions, tables = split_head(p['head'])
    if set_ := re.findall(r'^#define (S33_(?:GROUND|UV|CODES|LIGHT|WEAR))$', said_['surface']['vertex'] + '\n' + said_['surface']['fragment'], re.M):
        raise ValueError(f'ground-materials-1933.js: the trial surface comes with {set_[0]} switched on, and would hand it to every surface')
    place, call = stands(said_['surface']['vertex'], on, 'ground-materials-1933.js')
    decl, give = textures(used)
    # Down the upright lip of the edging the plan stands still, and the web's picture goes on straight outwards (web_fair33.mjs, foldOf).
    flat, fold = 'fairEN', said_['fold']
    if walk == 'edging':
        flat = f"(fairEN + (WebN.y < .5 ? saturate(({fold['top']:.4f} - Own.r) / {fold['top'] - fold['low']:.4f}) * {fold['drop']:.4f} : 0.) * float2(WebN.x, -WebN.z))"
    lay = f'''float2 fairEN = float2(WebP.x, -WebP.z), fairLaid = {flat}; float3 fairTint = Tint.rgb; float2 fairGrain = Walk.xy; float4 fairBond = Bond; float vAcross = Told.x;
float2 vMapUv = float2({said_['grid'][0]!r} * fairLaid.x - {said_['grid'][1]!r} * fairLaid.y, {said_['grid'][1]!r} * fairLaid.x + {said_['grid'][0]!r} * fairLaid.y);
''' if walk else ''
    along = f'UV.x += {EIGHT} * round(Told.x);\n' if 'uv' in flags else ''
    body = (f'{FRAME}{ORTHO}{along}{call}{tables}{lay}float4 diffuseColor = float4(Base, 1), sampledDiffuseColor = float4(Map, 1);\n'
            f"{translated(p['map_fragment'])}\ndiffuseColor.rgb *= Own;\n{translated(p['color_fragment'])}\n{translated(extra)}\n"
            f"float roughnessFactor = Shine.x, metalnessFactor = Shine.y;\n{translated(p['roughnessmap_fragment'])}\n{translated(p['metalnessmap_fragment'])}\n"
            f"{bump[1]}\n{translated(p['normal_fragment_maps'])}\n"
            'Bent = normal.xzy; Rough = saturate(roughnessFactor); Metal = saturate(metalnessFactor);\nreturn max(diffuseColor.rgb, 0);')
    code = (f'struct Fair33 {{\nfloat gmod(float a, float b) {{ return a - b * floor(a / b); }}\nfloat2 gmod(float2 a, float b) {{ return a - b * floor(a / b); }}\n{TURNED}{translated(functions)}\n{translated(bare(more))}\n{bump[0]}\n{place}'
            f'float3 seen({INPUTS}{tint}{decl}, out float3 Bent, out float Rough, out float Metal) {{\n{body}\n}}\n}};\nFair33 S = (Fair33)0; S.Kn = Kn; S.Km = Km;\n'
            f"return S.seen({', '.join(NAMES)}{', Tint, Bond, Walk' if walk else ''}{give}, Lie, Rough, Metal);")
    return {'code': tidy(checked(code, what)), 'textures': [n for n, _ in used], 'walk': bool(walk)}


def tidy(code: str) -> str:
    return '\n'.join(x.rstrip() for x in code.splitlines() if x.strip())


def walk_numbers(said_: dict, paving: str) -> dict:
    """The numbers the web gives one finish of the walks: its tint by the Midway, its bond, its grain and how deep its bumps are."""
    w = said_['walks'][ASKED.get(paving, paving)]
    u = w['uniforms']
    return {'Tint': [*u['fairTint'], 0.0], 'Bond': u.get('fairBond') or [1.0, 1.0, 0.0, 0.0], 'Walk': [*u['fairGrain'], 0.0, float(w['bump'])]}


# --- the finishes of the buildings ------------------------------------------------
NIGHT = ('if(uFairLight>0.) {', "if(uFairLight>0. && abs(vFairT.w-25.)<.5) {")
GLOW = 'totalEmissiveRadiance+=.5*fairSheen*fairMirror;'


def by_day(text: str, what: str) -> str:
    """Without the two blocks that only the night has."""
    for start in NIGHT:
        i = once(text, start, start, what).index(start)
        depth, k = 0, i + len(start) - 1
        while True:
            depth += {'{': 1, '}': -1}.get(text[k], 0)
            k += 1
            if not depth:
                break
        text = text[:i] + text[k:]
    return text


def finish(said_: dict, picture: bool) -> dict:
    """{code, textures}: a finish of fair-materials-1933.js, with or without the sheet of windows and doors."""
    what, f = 'fair-materials-1933.js', said_['finish']
    on = {'USE_COLOR': True, **({'USE_MAP': True} if picture else {})}
    p = parts(resolved(by_day(f['fragment'], what), on, what), what)
    # The sky's own light in a pane: the web paints half of it on and adds the other half as light. Here the pane is as smooth as the web says and mirrors the sky itself.
    if re.sub(r'//.*', '', once(p['emissivemap_fragment'], GLOW, '', what)).strip():
        raise ValueError(f'{what}: by day there is more light than the sky in a pane')
    v = parts(f['vertex'], what)
    corner = resolved(v['head'] + '\n//@@\n' + v['begin_vertex'], on, what).split('//@@')[1]
    for old, new in (('transformed.y-=max(aFairFinish.y*.25-.25,0.)*.086*(1.-cos(5.*uFountain));', ''), ('normalMatrix*fairT', 'normalize(turned(Long*fairT))')):      # a furnishing that is stretched stretches the direction too
        corner = once(corner, old, new, what)
    functions, tables = split_head(p['head'])
    lamps = re.search(r'vec3 fairLampAt\(vec2 p\)\{.*?^\}', functions, re.S | re.M)      # the lanterns' own map: the night's
    if not lamps:
        raise ValueError(f'{what}: the lanterns are read otherwise now')
    functions = functions.replace(lamps[0], '')
    colour = p['color_fragment']
    for old, new in (('4.17*fairTurn*vFairUv.xy', '4.17*mul(vFairUv.xy, fairTurn)'), ('(fairFine.gb-.5)*fairTurn', 'mul(fairTurn, fairFine.gb-.5)'), ('mat2 fairTurn=mat2(', 'float2x2 fairTurn=float2x2(')):
        colour = once(colour, old, new, what)
    decl, give = textures([('uFairSurfaces', 'Texture2DArray')])
    body = (f'{FRAME}{ORTHO}{tables}float uFairLight = 0, uFairGain = 1, uFountain = 0;\nint Pack = (int(round(Told.x)) + {HALF}) * 4096 + int(round(Told.y)) + {HALF};\nfloat2 aFairFinish = float2(Pack >> 16, round(Told.z * 255)), aFairFrame = float2((Pack >> 8) & 255, Pack & 255), uv = UV; float3 position = L; float4 vFairUv, vFairT; float2 vFairOpening = 0; float3 vColor = Own;\n'
            f"{translated(corner)}\nfloat4 diffuseColor = float4(Base, 1);\n{translated(colour)}\ndiffuseColor.rgb *= Own;\n"
            f"float roughnessFactor = Shine.x, metalnessFactor = Shine.y;\n{translated(p['normal_fragment_maps'])}\n"
            'Bent = normal.xzy; Rough = saturate(roughnessFactor); Metal = saturate(metalnessFactor);\nreturn max(diffuseColor.rgb, 0);')
    code = (f'struct Fair33 {{\nfloat gmod(float a, float b) {{ return a - b * floor(a / b); }}\n{TURNED}{translated(functions)}\n'
            f'float3 seen({INPUTS}{decl}, out float3 Bent, out float Rough, out float Metal) {{\n{body}\n}}\n}};\nFair33 S = (Fair33)0;\n'
            f"return S.seen({', '.join(NAMES)}{give}, Lie, Rough, Metal);")
    return {'code': tidy(checked(code, what)), 'textures': ['uFairSurfaces'], 'walk': False}


def pane() -> str:
    """How much of a show window is seen: more of it where one looks along it (showrooms-1933.js)."""
    what = 'showrooms-1933.js: a pane'
    text = filled(SHOWROOMS.read_text(), ".replace('#include <opaque_fragment>', `", what).replace('#include <opaque_fragment>', '')
    return tidy(checked(f'float3 vViewPosition = -P, normal = N; float4 diffuseColor = float4(0, 0, 0, A);\n{translated(text)}\nreturn diffuseColor.a;', what))


# --- which surface of this file a material wears ------------------------------------
def kind_of(name: str, record: dict | None = None) -> str | None:
    """The surface of this file that a material wears, or None: an export from before the finishes' numbers, or one that does not say what it gave a ground, keeps the plain colour."""
    kind, r = next((k for start, k in KINDS.items() if name.startswith(start)), None), record or {}
    if kind and kind != 'Pane1933' and not r.get('numbers' if kind == 'Finish1933' else 'surface'):
        return None
    return kind


def look(name: str, record: dict | None, see_through: bool = False) -> str:
    """The variant of a material's surface: what its record says the web switched on. One variant is one master."""
    kind, r = kind_of(name, record), record or {}
    if kind is None:
        raise ValueError(f'{name}: the export does not say what the web gave it; export the year again')
    if kind == 'Pane1933':
        return kind
    if kind == 'Finish1933':
        if r.get('sheet') and see_through:
            raise ValueError(f'{name}: a finish with windows on it that is glass all through has no surface here')
        return kind + ('_Sheet' if r.get('sheet') else '') + ('_Clear' if see_through else '')
    s = r['surface']
    flags = [f for f in ('ground', 'uv', 'codes', 'light', 'wear') if s.get(f)]
    if kind == 'Walk1933':
        if r.get('paving') not in WALKS:
            raise ValueError(f'{name}: a walk of {r.get("paving")!r} has no shader here')
        return f"{kind}_{WALKS[r['paving']]}" + ('_Plain' if 'light' in flags else '')
    return '_'.join([kind, *(f.capitalize() for f in flags)])


def build(materials: dict, said_=None, finishes=None) -> dict:
    """{variant: {code, textures, walk}} for the materials of an export, and {material: its numbers} for the walks."""
    codes, walks = {}, {}
    lots = None
    for name, r in sorted(materials.items()):
        kind = kind_of(name, r)
        if not kind:
            continue
        v = look(name, r)
        if kind == 'Walk1933':
            walks[name] = walk_numbers(said_ or asked('ground'), r['paving'])
        if v in codes:
            continue
        if kind == 'Pane1933':
            codes[v] = {'code': pane(), 'textures': [], 'walk': False}
        elif kind == 'Finish1933':
            codes[v] = finish(finishes or asked('finish'), bool(r.get('sheet')))
        else:
            s, more, extra = r['surface'], '', ''
            if kind == 'Fence1933':
                more, extra = fence()
            elif kind in web_south.LOTS:
                lots = lots or web_south.lots()
                extra = lots[kind]
            codes[v] = ground(said_ or asked('ground'), [f for f in ('ground', 'uv', 'codes', 'light', 'wear') if s.get(f)], r.get('paving') if kind == 'Walk1933' else None, extra, more)
    return {'codes': codes, 'walks': walks}


def fence() -> tuple[str, str]:
    """The steel fence's sheets (edges-1933.js): (functions, colour). Its corners bring metres along, metres up, and 1 on a sheet."""
    what, js = 'edges-1933.js: the sheets', EDGES.read_text()
    return filled(js, 'shader.fragmentShader=`varying vec3 vSheet;', what), 'vec3 vSheet = vec3(UV, Told.y);\n' + filled(js, "shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>", what)


def write(out: Path, materials: dict) -> dict | None:
    """What tile_fair33.py is given in its job: the codes, the walks' numbers and the pictures as files."""
    got = build(materials)
    if not got['codes']:
        return None
    out.mkdir(parents=True, exist_ok=True)
    need, files = {t for c in got['codes'].values() for t in c['textures']}, {}
    if 'uFairSurfaces' in need and not importlib.util.find_spec('PIL'):
        raise ValueError(f"the finishes of 1933 are made of four photographs, and {sys.executable} has no Pillow to open them (pip install pillow)")
    for what, name in (('ground', 'uS33'), ('finish', 'uFairSurfaces')):
        if name not in need:
            continue
        r = node(what, out)
        a = r['array']
        (out / f'{name}.dds').write_bytes(dds((out / a['file']).read_bytes(), a['w'], a['h'], a['layers']))
        (out / a['file']).unlink()
        files[name] = str(out / f'{name}.dds')
        if what == 'ground' and 'fairWear' in need:
            from ground_grain import png
            (out / 'fairWear.png').write_bytes(png((out / r['wear']['file']).read_bytes(), r['wear']['w'], r['wear']['h']))
            files.update(fairWear=str(out / 'fairWear.png'), fairGrit=str(GRIT))
        for left in out.glob('*.rgba'):
            left.unlink()
    return {**got, 'files': files}


def sources() -> list[Path]:
    """The files the pictures are made from, besides the shaders' text, which `build` says."""
    a = ROOT / 'assets/textures'
    return [HERE / 'web_fair33.py', SCRIPT, HERE / 'tile_fair33.py', HERE / 'web_south.py', HERE / 'web_fronts.py', WEB / 'ground-materials-1933.js', WEB / 'fair-walks.js', WEB / 'fair-materials-1933.js', GRIT,
            *(a / 'interiors_cc0/masters/lime_plaster' / f'lime_plaster_{k}.jpg' for k in ('basecolor', 'normal_gl')), a / 'photo_1871_cc0/detail/surfaces_strip.jpg',
            a / 'interiors_cc0/masters/grained_wood/grained_wood_basecolor.jpg']
