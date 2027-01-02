"""The web's river and lake for tile_materials.py (T-3910): colour, waves and how much sky the water gives back.

The web has one water sheet a year (terrain.js, waterMaterial). In 1871 the river and its plume in the harbour are
brown, opaque and ruffled (river-water-1871.js). Where the river is, its waves, its patches of wind and its colour, and
the lake's long swells, are read from those files and turned into HLSL word by word (web_fronts.py).

What differs, because Unreal mirrors the real bank and sky and the web only a sky colour: the share the web's formula
gives to its mirror picture is what the surface reflects here, set through the specular value; and waves too small for
a pixel make the surface rougher by the slope they had, where the web takes a middle colour. The small ripple shakes the
mirror by the web's own tenth, and not at all past 120 m; the sun's glitter on it, which the web draws with the whole, is
weaker here for that. The basins of 1893's fair have
more (web_basin.py), the park's lagoon of 1871 is laid over the lake (web_lagoon.py), and the ponds of 1871 are a surface of
their own (web_patches.py). Not carried: the waters of 1933's fair, the Moon, the current round the piers (PIER_FLOW). The web's
moving sunlight (riverGlint) needs nothing here: Unreal lights the same waves already.
"""
import json
import re

import web_basin
import web_lagoon
from web_fronts import WEB, hlsl
from web_photos import NUM, one, spelled
from web_south import once

LAKE, RIVER = WEB / 'terrain.js', WEB / 'river-water-1871.js'
WIND = WEB.parents[2] / 'data/boats/vessels_1871.json'

CALM = 0.5      # how much of a wave's slope the surface has here; the rest makes it rougher. One slope serves light and mirror, and a low sun would light each wave's side

CLEAR = 0.07    # the web mirrors its clouds unblurred and keeps its own 0.17 for the sun's glitter; one number serves both here


def between(text, start, end, what):
    """What stands from `start` up to `end`; each must be there, `start` once."""
    if text.count(start) != 1 or end not in text.split(start)[1]:
        raise ValueError(f'{what} is written otherwise now')
    return start + text.split(start)[1].split(end)[0]


def read(river, sources=(LAKE, RIVER, WIND), lagoon=None, basin=None):
    """The web's shader texts; `river` adds 1871's, `lagoon` (web_lagoon.py `read`, which needs node) the basin in Lake Park,
    `basin` (web_basin.read and depth) the waters of the 1893 fair."""
    lake, brown = (p.read_text() for p in sources[:2])
    water = between(lake, 'function waterMaterial() {', '\n}\n', 'terrain.js: the water')
    r = {'swells': between(water, 'vec2 chiSw = ', 'float chiRip = ', 'terrain.js: the swells'),
         'waves': between(water, 'vec2 chiWv = ', 'chiWv += ', 'terrain.js: the long waves'),
         'mirror': [float(v) for v in one(water, rf'chiF = pow\(1\.0 - clamp\(dot\(chiV, vec3\(0\.0, 1\.0, 0\.0\)\), 0\.0, 1\.0\), ({NUM})\);.*?clamp\(chiF, 0\.0, ({NUM})\)', 'terrain.js: the share of sky')],
         'river': None, 'lagoon': lagoon, 'basin': basin}
    # What is mirrored leans by a tenth of the small ripple, and far out by none: whole, it throws the picture of a house up into the sky.
    line = one(water, r'(chiWv \+= [^;]*;)', 'terrain.js: the ripple in the mirror')
    r['ripple'] = once(line, 'inverseTransformDirection(normal, viewMatrix).xz', 'normalize(vec3(Fine.x, 1.0, Fine.y)).xz', 'terrain.js: the ripple in the mirror')
    if not river:
        return r
    said = lambda pattern: [float(v) for v in re.findall(NUM, one(brown, pattern, f'river-water-1871.js: {pattern[6:16]}'))]
    shore = said(r'const SHORE = \[(.*?)\];')
    box, lagoon = said(r'const PLUME_BOX = \[(.*?)\];'), said(r'const LAGOON = \[(.*?)\];')
    pier, wall = ({k: float(v) for k, v in re.findall(rf'(\w+): ({NUM})', one(brown, rf'const {name} = \{{(.*?)\}};', f'river-water-1871.js: {name}'))} for name in ('NORTH_PIER', 'BREAKWATER'))
    n = len(shore) // 2
    known = {'SHORE.length': n, 'SHORE.length - 1': n - 1, 'glslVec2Array(SHORE)': ', '.join(f'vec2({shore[2 * i]:.2f}, {shore[2 * i + 1]:.2f})' for i in range(n)),
             **{f'PLUME_BOX[{i}].toFixed(1)': f'{v:.1f}' for i, v in enumerate(box)}, **{f'LAGOON[{i}].toFixed(1)': f'{v:.1f}' for i, v in enumerate(lagoon)},
             'NORTH_PIER.e1.toFixed(1)': f"{pier['e1']:.1f}", '(NORTH_PIER.n - 5).toFixed(1)': f"{pier['n'] - 5:.1f}", '(NORTH_PIER.n + 5).toFixed(1)': f"{pier['n'] + 5:.1f}",
             **{f'BREAKWATER.{k}.toFixed(1)': f'{v:.1f}' for k, v in wall.items()}, '(BREAKWATER.e1 - BREAKWATER.e0).toFixed(1)': f"{wall['e1'] - wall['e0']:.1f}",
             'ULTRA.riverWeight.toFixed(2)': '1.0', 'flow': False, "flow ? PIER_FLOW : ''": ''}

    def text(opens, what):
        if brown.count(opens) != 1:
            raise ValueError(f'river-water-1871.js: {what} is written otherwise now')
        return spelled(brown, brown.index(opens) + len(opens) - 1, known, f'river-water-1871.js: {what}')[0]
    # the web lays the waves before its light or, without moving sunlight, here: the same text either way
    known["early ? '' : surface"] = text('const surface = /* glsl */`', 'its waves')
    tools, body = text('shader.fragmentShader = `', 'its functions'), text("shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`", 'its colour')
    tools = tools.split('uniform float uRivDay;')[1]
    line = one(tools, r'(const vec2 chiRivShore\[\d+\] = vec2\[\d+\]\(.*?\);)\n', 'river-water-1871.js: the shoreline')
    tools = tools.replace(line, '')      # a struct holds no table: it moves into the function that reads it
    head = 'float chiRivWest(vec2 en) {'
    if tools.count(head) != 1:
        raise ValueError('river-water-1871.js: chiRivWest is written otherwise now')
    r['tools'] = tools.replace(head, f"{head}\nstatic {re.sub(r'vec2.[0-9]+..(?=vec2)', '{', line)[:-2]}}};")
    r['where'] = between(body, 'vec2 chiRivEN = ', '// derivatives first', 'river-water-1871.js: where the river is')
    r['ruffled'] = between(body, 'vec2 p = vChiWorld.xz', "// and the material's own", 'river-water-1871.js: the ripples')
    r['each'] = [(float(a), float(b)) for a, b in re.findall(rf'chiRivWave\(p, ({NUM}), ({NUM}), {NUM}, chiRivPx\)', r['ruffled'])]
    r['fade'] = [float(v) for v in one(brown, rf'fade = 1\.0 - smoothstep\(lambda \* ({NUM}), lambda \* ({NUM}), px\)', 'river-water-1871.js: how a wave fades')]
    r['fine'] = [float(v) for v in one(body, rf'sl \+= ({NUM}) \* \(1\.0 - smoothstep\(({NUM}), ({NUM}), length', 'river-water-1871.js: the fine ripple')]
    r['far'] = [float(v) for v in one(body, rf'chiRivFar = smoothstep\(({NUM}), ({NUM}), chiRivPx\)', 'river-water-1871.js: what is far')]
    three = rf'vec3\(({NUM}), ({NUM}), ({NUM})\)'
    murk = [float(v) for v in one(body, rf'chiRivMurk = {three} / max\({three}', 'river-water-1871.js: the brown')]
    r['murk'] = [a / b for a, b in zip(murk[:3], murk[3:])]
    r['uneven'] = [float(v) for v in one(body, rf'chiRivMurk \* \(({NUM}) \+ ({NUM}) \* chiRivNoise\(chiRivP / 3\.1\)\)', 'river-water-1871.js: the uneven brown')]
    r['day'] = float(one(body, rf'chiRivSky \*= mix\({NUM}, ({NUM}), uRivDay\)', 'river-water-1871.js: the sky it gives back'))
    r['bank'] = float(one(body, rf'chiRivBank = mix\(chiRivBank, ({NUM}), chiRivFar\)', 'river-water-1871.js: the far bank'))
    r['edge'] = [float(v) for v in one(body, rf'float chiRivF = ({NUM}) \+ ({NUM}) \* pow\(.*?, ({NUM})\);\s*chiRivF = min\(chiRivF, mix\(({NUM}), ({NUM}), chiRivFar\)\)', 'river-water-1871.js: its share of sky')]
    r['wind'] = float(json.loads(sources[2].read_text())['wind']['from_bearing'])
    if len(r['each']) < 2:
        raise ValueError('river-water-1871.js: no waves were found')
    r['river'] = True
    return r


INPUTS = 'float3 At, float3 V, float Px, float Far, float2 Fine, float3 Body, float3 Sun, float Rough, float T'


def code(r):
    """HLSL over the web's own axes and metres (x east, y up, z south). Returns the colour; Lie, Rough and Spec are its other outputs."""
    more = river = ''
    if r['river']:
        more = f'float uRivT; float2 uRivWind;\n{r["tools"]}'
        e, spread = r['edge'], ' + '.join(f'{a * a / 2:.6g} * lost({w}, Px)' for w, a in r['each'])
        river = f'''
{r['where']}
float chiRivPx = Px, chiUltraW = 1;
if (chiRivM > 0.002) {{
{r['ruffled']}
sl += {r['fine'][0]} * (1.0 - smoothstep({r['fine'][1]}, {r['fine'][2]}, Far)) * Fine;
float far = smoothstep({r['far'][0]}, {r['far'][1]}, Px);
vec3 facet = normalize(vec3(-sl.x, 1.0, -sl.y));
float f = min({e[0]} + {e[1]} * pow(1.0 - clamp(dot(V, facet), 0.0, 1.0), {e[2]}), mix({e[3]}, {e[4]}, far));
body = mix(body, Body * vec3({', '.join(f'{v:.6g}' for v in r['murk'])}) * ({r['uneven'][0]} + {r['uneven'][1]} * chiRivNoise(p / 3.1)) * (1.0 - f), chiRivM);
given = mix(given, f * {r['day']} * mix(1.0, {r['bank']}, far), chiRivM);
tilt = mix(tilt, facet.xz * {CALM}, chiRivM);
keen = mix(keen, Rough, chiRivM);
unseen = mix(unseen, gust * gust * ({spread}) + {(1 - CALM) ** 2} * dot(facet.xz, facet.xz), chiRivM);
}}'''
    if r['lagoon']:
        tools, basin = web_lagoon.code(r['lagoon'])
        more += tools
        river += basin.replace('CALM', str(CALM)).replace('CHOP', str((1 - CALM) ** 2))
    lost = f'float lost(float w, float px) {{ float k = 1 - smoothstep(w * {r["fade"][0]}, w * {r["fade"][1]}, px); return 1 - k * k; }}' if r['river'] else ''
    power, most = r['mirror']
    basin = r.get('basin')
    only = lambda text: text if basin else ''
    ends = web_basin.MIRRORS if basin else '\nreturn own;'
    sky = f"max({basin['sky']}, " if basin else '('
    main = f'''
vec3 vChiWorld = At;
float chiDist = Far, chiPx = Px;
{r['swells']}{r['waves']}
{r['ripple']}
vec2 tilt = chiWv;
{only(basin and web_basin.leaning(basin))}
float f0 = clamp({sky}pow(1.0 - clamp(V.y, 0.0, 1.0), {power})), 0.0, {most});
vec3 body = Body * (1.0 - f0);
float given = 0.04 * (1.0 - f0) + f0, unseen = 0, keen = min(Rough, {CLEAR});
{river}{only(basin and web_basin.shallows(basin))}
vec3 n = normalize(vec3(tilt.x, 1.0, tilt.y));
float p5 = pow(1.0 - clamp(dot(V, n), 0.0, 1.0), 5.0);
float head = given / (1.0 + 49.0 * p5);      // Unreal's edge is 50 times its head-on value, up to 1
if (head > 0.02) head = (given - p5) / max(1.0 - p5, 0.001);
float level = max(Sun.y, 0.02);      // the web lights the water's body as if it lay flat, half by the sun and half by the sky
Lie = float3(n.x, n.z, n.y);
Spec = saturate(clamp(head, 0.0005, 0.08) / 0.08);
Rough = pow(pow(keen, 4.0) + unseen, 0.25);
vec3 own = body * 2.0 * level / (level + max(dot(n, Sun), 0.0));{ends}'''
    inputs, more_out = INPUTS + only(', Texture2D Bed, SamplerState BedSampler'), only(', out float Metal')
    names = [x.split()[-1] for x in inputs.split(', ')]
    wind = ''
    if r['river']:
        wind = f"S.uRivT = T; float to = radians({r['wind']} + 180); S.uRivWind = float2(sin(to), -cos(to));\n"
    return (f'struct Water {{\nfloat gmod(float a, float b) {{ return a - b * floor(a / b); }}\n{hlsl(more)}\n{lost}\n'
            f"float3 seen({inputs.replace('float Rough', 'inout float Rough')}, out float3 Lie, out float Spec{more_out}) {{\n{hlsl(main)}\n}}\n}};\nWater S;\n{wind}"
            f"float rough = Rough0;\nfloat3 got = S.seen({', '.join('rough' if n == 'Rough' else n for n in names)}, Lie, Spec{only(', Metal')});\nRough = rough;\nreturn got;")
