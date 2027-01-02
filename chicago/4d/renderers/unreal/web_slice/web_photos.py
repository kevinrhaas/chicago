"""The photographed walls and grounds of 1871 and 1904 as the web's shaders lay them, for tile_materials.py (T-3951).

A landmark or a yard has a plain colour a corner and a number that says which photograph lies over it: brick,
boards, dirt, cinders (photo-surfaces-1871.js). The stand-in grounds add trodden patches and frayed edges, and in
1871 mud, coal, thrown-down ties and the shore's stones (landmarks.js, groundMaterial). All that is read from the
web's files and turned into HLSL word by word (web_fronts.py). What it is fed with arrives in the export: the
photograph's number as the second coordinates' first part, -1 for none.

The web keeps its eleven photographs in one strip. Unreal gets the strip as it is, filled up to a power of two:
each smaller copy is then the mean of two by two points, so no copy mixes two photographs, and the code here
stays inside the one it reads.
"""
import re
from pathlib import Path

from web_fronts import WEB, hlsl

SOURCES = (WEB / 'photo-surfaces-1871.js', WEB / 'landmarks.js', WEB / 'terrain.js')
STRIP = WEB.parents[2] / 'assets/textures/photo_1871_cc0/detail/surfaces_strip.jpg'
TILE = 512              # points across one photograph of the strip
SLOTS = 16              # photographs the filled-up strip has room for
NUM = r'-?(?:\d+\.?\d*|\.\d+)'


def spelled(text, i, known, what):
    """The template string that opens at `i`, as JavaScript would put it together: `known` holds the names it may use."""
    out, k = [], i + 1
    while text[k] != '`':
        if not text.startswith('${', k):
            out.append(text[k])
            k += 1
            continue
        said, k = [], k + 2
        while text[k] != '}':
            if text[k] == '`':
                inner, k = spelled(text, k, known, what)
                said.append(('text', inner))
            else:
                said.append(('code', text[k]))
                k += 1
        k += 1
        code, texts = '', []
        for kind, x in said:
            code += x if kind == 'code' else f'\0{len(texts)}'
            if kind == 'text':
                texts.append(x)
        code = ' '.join(code.split())
        if m := re.fullmatch(r"(\w+) \? (\0\d+|'[^']*') : (\0\d+|'[^']*')", code):
            if m[1] not in known:
                raise ValueError(f'{what}: does not know "{m[1]}"')
            pick = m[2] if known[m[1]] else m[3]
            out.append(texts[int(pick[1:])] if pick[0] == '\0' else pick[1:-1])
        elif code in known:
            out.append(str(known[code]))
        else:
            raise ValueError(f'{what}: does not know "{code[:60]}"')
    return ''.join(out), k + 1


def one(text, pattern, what):
    got = re.findall(pattern, text, re.S)
    if len(got) != 1:
        raise ValueError(f'{what} is there {len(got)} times, not once')
    return got[0]


def numbers(text):
    return [float(v) for v in re.findall(NUM, re.sub(r'//[^\n]*', '', text))]


def read(sources=SOURCES):
    """The web's tables, and its two shader texts: over any photographed face, and over a stand-in ground by year."""
    photo, land, terrain = (Path(p).read_text() for p in sources)
    r = {k: numbers(one(photo, rf'const {v} = \[(.*?)\];', f'photo-surfaces-1871.js: {v}'))
         for k, v in (('tile_m', 'TILE_M'), ('strength', 'STRENGTH'), ('relief', 'RELIEF'), ('soot', 'SOOTY'))}
    r['layer'] = {k: int(v) for k, v in re.findall(r'(\w+): (\d+)', one(photo, r'PHOTO_LAYER = Object\.freeze\(\{(.*?)\}\)', 'photo-surfaces-1871.js: the layers'))}
    shore = {k: int(v) for k, v in re.findall(r'(\w+): (\d+)', one(photo, r'PHOTO_SHORE = Object\.freeze\(\{(.*?)\}\)', 'photo-surfaces-1871.js: the shore'))}
    n = len(r['tile_m'])
    if n > SLOTS or {len(r[k]) for k in ('strength', 'relief', 'soot', 'layer')} != {n} or sorted(r['layer'].values()) != list(range(n)):
        raise ValueError('photo-surfaces-1871.js: its tables do not agree about how many photographs there are')
    known = {'LAYERS': n, 'LAYERS - 1': n - 1, 'PHOTO_SHORE.stone': shore['stone'], **{f'PHOTO_LAYER.{k}': v for k, v in r['layer'].items()}}

    def text(source, opens, what, **more):
        if source.count(opens) != 1:
            raise ValueError(f'{what} is there {source.count(opens)} times, not once')
        got = spelled(source, source.index(opens) + len(opens) - 1, {**known, **more}, what)[0]
        return got.replace('#include <color_fragment>', '')
    r['face'] = text(photo, "shader.fragmentShader.replace('#include <color_fragment>', `", 'photo-surfaces-1871.js: the photograph')
    r['bend'] = float(one(photo, rf'photoDh \* ({NUM}) \* PHOTO_RELIEF', 'photo-surfaces-1871.js: the relief'))
    begin = land.index('function groundMaterial(')
    ground = land[begin:begin + 9 + re.search(r'\n(export |function )', land[begin + 9:]).start()]      # to the next function; a line of its own shader is a lone brace too
    stones = numbers(one(land, r'const SHORE_STONE_TILE_M = \[(.*?)\];', 'landmarks.js: the shore\'s stones'))
    values = {'SHORE_STONE_TILE_M[0].toFixed(2)': f'{stones[0]:.2f}', 'SHORE_STONE_TILE_M[1].toFixed(2)': f'{stones[1]:.2f}',
              'SHORE_STONE_Y.toFixed(2)': f"{float(one(land, rf'const SHORE_STONE_Y = ({NUM});', 'landmarks.js: the shore')):.2f}",
              'WATER_Y.toFixed(3)': f"{float(one(terrain, rf'export const WATER_Y = ({NUM});', 'terrain.js: the water')):.3f}"}
    opens = "shader.fragmentShader.replace('#include <color_fragment>', `"
    r['ground'] = {muddy: text(ground, opens, 'landmarks.js: the grounds', muddy=muddy, edges=False, **{'edges.strength.toFixed(2)': 1}, **values) for muddy in (False, True)}
    r['ground']['edges'] = text(ground, opens, 'landmarks.js: the worn edges of the grounds', muddy=True, edges=True, **{**values, 'edges.strength.toFixed(2)': 'Edge'})      # the web lays them in 1871 alone
    r['wet'] = float(one(ground, rf'mix\(roughnessFactor, ({NUM}), chiYardWet\)', 'landmarks.js: a wet yard'))
    return r


LIBRARY = f'''
float hash(float2 p) {{ float3 p3 = frac(p.xyx * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return frac((p3.x + p3.y) * p3.z); }}
float noise(float2 p) {{
float2 i = floor(p), f = frac(p), u = f * f * (3 - 2 * f);
return lerp(lerp(hash(i), hash(i + float2(1, 0)), u.x), lerp(hash(i + float2(0, 1)), hash(i + float2(1, 1)), u.x), u.y);
}}
float2 plane(float3 w, float3 n) {{
float3 t = abs(n.y) > 0.97 ? float3(1, 0, 0) : normalize(cross(float3(0, 1, 0), n));
float3 b = abs(n.y) > 0.97 ? float3(0, 0, -1) : normalize(cross(n, t));
return float2(dot(w, t), dot(w, b));
}}
float at(Texture2D S, SamplerState SS, float2 uv, float layer, float lod) {{
float edge = 0.5 * exp2(ceil(lod)) / {TILE};
float2 q = frac(uv);
return S.SampleLevel(SS, float2(uv.x, (layer + clamp(q.y, edge, 1 - edge)) / {SLOTS}), lod).r;
}}
float strip(Texture2D S, SamplerState SS, float2 uv, float layer, float2 gx, float2 gy, float bias) {{
float a = length(gx), b = length(gy), most = max(max(a, b), 1e-7), least = max(min(a, b), most / 4);
float2 way = a > b ? gx : gy;
float lod = clamp(log2(least * {TILE}) + bias, 0, 9), got = 0;
for (int i = 0; i < 4; i++) got += at(S, SS, uv + way * ((i + 0.5) / 4 - 0.5) * (1 - least / most), layer, lod);
return got / 4;
}}
'''


def body(glsl):
    s = re.sub(r'//[^\n]*', '', glsl)
    s = re.sub(r'^\s*#(ifdef USE_COLOR|endif)\s*$', '', s, flags=re.M)
    s = s.replace('if (chiHeld()) discard;', '').replace('uPhotoOn > 0.5 && ', '')      # a room held open is a state of the web's walk
    s = re.sub(r'\bdiscard;', 'Keep = 0.0;', s)
    s = re.sub(r'mat2\(([^()]*)\) \* (\w+)', r'mul(\2, float2x2(\1))', s)
    s = re.sub(r'texture\(uPhotoStrip, vec3\(([^()]*), ([\d.]+)\), ([\d.]+)\)\.r', r'W.strip(Strip, StripSampler, \1, \2, dFdx(\1), dFdy(\1), \3)', s)
    s = re.sub(r'textureGrad\(uPhotoStrip, vec3\((\w+), (float\(\w+\)|[\d.]+)\), (\w+), (\w+)\)\.r', r'W.strip(Strip, StripSampler, \1, \2, \3, \4, 0)', s)
    for a, b in (('dFdx', 'ddx'), ('dFdy', 'ddy'), ('photoPlane', 'W.plane'), ('photoHash', 'W.hash'), ('photoNoise', 'W.noise'), ('chiYardHash', 'W.hash'), ('chiYardNoise', 'W.noise')):
        s = re.sub(rf'\b{a}\b', b, s)
    if left := re.findall(r'uPhoto\w*|texture\w*\(|gl_\w+|#\w+|\$\{', s):
        raise ValueError(f'the photographed surfaces have a part this does not know: {left[:3]}')
    return hlsl(s)


def code(r, ground=None):
    """HLSL for one Custom node. In: Colour, Vertex (the corner's), Layer, P (cm, Unreal's axes), N, Near (from the camera, cm),
    Scale, Soot, Bump, Strip. Out: the colour; and more, Lie (the bent normal), Keep, Wet. `ground` is None for a
    building, 'edges' for the strips blended over two grounds (Keep is then how much of the strip is there, and Edge its
    strength), else whether the year's grounds are muddy."""
    row = {k: ', '.join(map(str, r[k])) for k in ('tile_m', 'strength', 'relief', 'soot')}
    n = len(r['tile_m'])
    return (f'struct FPhoto {{{LIBRARY}}}; FPhoto W;\n'
            f'const float TILE[{n}] = {{{row["tile_m"]}}}; const float PHOTO_STRENGTH[{n}] = {{{row["strength"]}}};\n'
            f'const float PHOTO_RELIEF[{n}] = {{{row["relief"]}}}; const float SOOTY[{n}] = {{{row["soot"]}}};\n'
            f'float PHOTO_TILE[{n}], PHOTO_SOOT[{n}];\nfor (int k = 0; k < {n}; k++) {{ PHOTO_TILE[k] = TILE[k] * Scale; PHOTO_SOOT[k] = SOOTY[k] * Soot; }}\n'
            # Unreal's y is the web's z, south; its z is up
            'float3 vPhotoW = float3(P.x, P.z, P.y) / 100, vPhotoN = float3(N.x, N.z, N.y);\nfloat2 vChiYardXZ = vPhotoW.xz;\nfloat vPhotoLayer = Layer;\n'
            'float4 vColor = Vertex, diffuseColor = float4(Colour, Vertex.a);\nfloat photoHeight = 0.5, photoLayerK = -1, photoShore = 0, chiYardWet = 0;\nKeep = 1;\n'
            f'{body(r["face"])}\n{body(r["ground"][ground]) if ground is not None else ""}\nWet = chiYardWet;\nLie = N;\n{"Keep = saturate(diffuseColor.a);" if ground == "edges" else ""}\n'
            'float2 Dh = float2(ddx(photoHeight), ddy(photoHeight));\nfloat3 Sx = ddx(Near) / 100, Sy = ddy(Near) / 100;\n'
            f'if (photoLayerK > -0.5) {{\nfloat2 D = Dh * {r["bend"]} * PHOTO_RELIEF[int(photoLayerK + 0.5)] * Bump;\n'
            'float3 R1 = cross(Sy, N), R2 = cross(N, Sx);\nfloat Det = dot(Sx, R1);\n'
            'Lie = normalize(abs(Det) * N - sign(Det) * (D.x * R1 + D.y * R2) + N * 1e-12);\n}\nreturn diffuseColor.rgb;')
