"""What the web lays on its plain materials in 1871 and 1904, for tile_materials.py: the town's soot and mud, the streets' dung, the wear of the great works (T-4025, T-4179, T-4627).

web_patches.mjs runs the web's own functions and hands over the shader texts they write, every number that goes with
them and the pictures the web paints for itself. Here the texts become HLSL. Nothing of them is typed in again, and a
part this does not know stops the import with a plain message.

Left out, because they are states of the web's walk and not of the town: a house held open, the lamps of the night,
snow and straw. Left to Unreal: the warm light a street sends back, and what a pane mirrors. The rooms behind the
windows are a picture baked when the web is published, which the source has not; a pane shows the dark room, the
blinds, the lace and the shop's goods, as the web does without that picture.
"""
from __future__ import annotations

import functools
import hashlib
import json
import re
import subprocess
import tempfile
from pathlib import Path

import web_photos
from ground_grain import png
from web_south import shader
from web_water import CLEAR

HERE = Path(__file__).resolve().parent
WEB, TOWN = HERE.parents[1] / 'web', HERE.parents[2]
# A material's name in an export, up to its number -> the surface of tile_materials.py, by year.
TOWN_1871 = {'city_context_1871_atlas': 'City1871', **{f'fronts_{k}': f'Front1871{k.capitalize()}' for k in ('brick', 'stone', 'clapboard', 'painted')}, 'fronts_parts': 'Parts1871'}
STREETS_1871 = {f'1871_{k}': f"Street1871{''.join(w.capitalize() for w in k.split('_'))}" for k in (
    'woodblock', 'setts', 'dirt', 'plank', 'kerb', 'flags', 'kerbstone', 'kerb_raised', 'plank_raised', 'flags_raised', 'gutter', 'worn_holes', 'samuels', 'yard')}
WORKS = {'context_landmarks': 'Landmark', 'context_1871_dock_heaps': 'Heap1871', 'context_1871_river_goods': 'Goods', 'context_1871_docks': 'Goods', 'landmark_dress_goods': 'Goods',
         'rail_swing_piers_1871': 'Bridge1871'}      # an open bridge's span is not exported: every bridge stands shut
ROADS_1904 = {f'street_grid_carriageway_{k}': v for k, v in (('sheet_asphalt', 'Asphalt1904'), ('macadam', 'Macadam1904'))}
NAMED = {**TOWN_1871, **STREETS_1871, **WORKS, **ROADS_1904, 'park_water_1871': 'Pond1871', 'tree_box': 'TreeBox1871'}
FINISH = {'k12_brick': 'Alley1904Brick', 'k12_rubbed_brick': 'Alley1904Rubbed', 'k12_painted_timber': 'Alley1904Timber'}      # a material inside a building's own model, in 1904
LOCAL = (*FINISH.values(), 'TreeBox1871')      # they reckon in the metres of the thing itself, wherever it stands and however it is turned
WHOLE = ('City1871', *(f'Front1871{k}' for k in ('Brick', 'Stone', 'Clapboard', 'Painted')))      # they read their own pictures anew: a course slides, a shutter goes
ASKS = {'Landmark': 'photo', 'Heap1871': 'second', 'Asphalt1904': 'second', 'Macadam1904': 'second', 'Pond1871': 'second'}      # what an export must say of a material whose corners have second numbers
CUT = ('Heap1871',)      # a coal heap's spill thins out to single lumps
SECOND = {'aPhoto': 'round(Second.x)', 'aHeap': 'Second', 'roadMM': 'Second.x * 1000.0'}      # what travels as TEXCOORD_1 (tile_capture.js); aPhoto is a photograph's number, which is whole
SMOOTH = {'Pond1871': {'aPhoto': 'Second.x'}}      # but a pond's is the way to its shore, which runs on between corners
# What an ordinary day leaves out: the name of a switch of the web's that is off.
OFF = ('uFrOn', 'uCwHoldN', 'uYdHoldN')
DEFINED = {'USE_MAP', 'USE_COLOR', 'STANDARD'}
TYPES = {'float': 'float', 'int': 'int', 'bool': 'bool', 'vec2': 'float2', 'vec3': 'float3', 'vec4': 'float4'}
HLSL = ('if for while return float float2 float3 float4 float2x2 float3x3 mul int bool abs acos all any asin atan atan2 ceil clamp cos cross ddx ddy degrees distance dot exp exp2 floor fmod frac fwidth length lerp log log2 max min '
        'normalize pow radians reflect round saturate sign sin smoothstep sqrt step tan UnpackNormalMap').split()
LIBRARY = '''float gmod(float a, float b) { return a - b * floor(a / b); }
float2 gmod(float2 a, float b) { return a - b * floor(a / b); }
float4 gmod(float4 a, float b) { return a - b * floor(a / b); }
''' + web_photos.LIBRARY[web_photos.LIBRARY.index('float at('):].replace('float at(', 'float stripAt(').replace('+= at(', '+= stripAt(')


def read(out: Path, year, web=WEB, town=TOWN) -> dict:
    """Runs the web's functions; `out` gets the pictures as PNG. {surfaces: {name: {code, pins, rough}}, pictures: {pin: {file, ...}}}"""
    out.mkdir(parents=True, exist_ok=True)
    done = subprocess.run(['node', '--no-warnings', str(HERE / 'web_patches.mjs'), str(web), str(town), str(year), str(out)], capture_output=True, text=True)
    if done.returncode:
        raise ValueError(f"the web's surfaces of {year} do not come: " + next((x for x in done.stderr.splitlines() if re.match(r'\w*Error', x)), done.stderr[-400:]))
    said = json.loads((out / 'patches.json').read_text())
    if f'!(m.metalness > {METAL})' not in (Path(web) / 'js/structure-wear-1871.js').read_text():
        raise ValueError('structure-wear-1871.js: `wears` leaves other metals out than it did')
    for name, p in said['pictures'].items():
        if 'file' not in p:
            raw = out / f'{name}.rgba'
            p['file'] = str(out / f'{name}.png')
            Path(p['file']).write_bytes(png(raw.read_bytes(), p['w'], p['h']))
            raw.unlink()
    said['pictures']['strip'] = {'file': str(web_photos.STRIP), 'wrap': True, 'smooth': True, 'mips': True}
    return {'surfaces': {k: surface(k, s, said['pictures']) for k, s in said['surfaces'].items()}, 'pictures': {pin(k): p for k, p in said['pictures'].items()}}


@functools.lru_cache(None)
def stamps(year) -> dict:
    """What each surface of a year is made of today, in short: {surface: digest}. run_tiles.py makes one anew when it moved."""
    with tempfile.TemporaryDirectory() as d:
        got = read(Path(d), year)
        seen = {k: hashlib.sha256(Path(p['file']).read_bytes()).hexdigest() for k, p in got['pictures'].items()}
        ways = {k: {w: v for w, v in p.items() if w != 'file'} for k, p in got['pictures'].items()}
    mine = (HERE / 'web_patches.py').read_bytes() + (HERE / 'tile_patches.py').read_bytes()
    return {k: hashlib.sha256(mine + json.dumps([s, [[ways[p], seen[p]] for p in s['pins']]], sort_keys=True).encode()).hexdigest() for k, s in got['surfaces'].items()}


def built(year):
    """What a building that stands as its own model wears over every wall that is neither glass nor bright metal, or None (structure-wear-1871.js)."""
    return 'Works1871' if str(year) == '1871' else None


METAL = 0.6      # and what counts as bright metal there: `wears`, held against the web's file by `read`


def finished(year, name):
    """What a material inside a building's model wears by its own name (alley-finish-1904.js), or None."""
    return FINISH.get(name) if str(year) == '1904' else None


def kits(file) -> set:
    """Which of those a building's glTF has."""
    b = Path(file).read_bytes()
    return {FINISH[m['name']] for m in json.loads(b[20:20 + int.from_bytes(b[12:16], 'little')]).get('materials', []) if m.get('name') in FINISH}


def worn(name, record=None):
    """The surface an exported material of the year wears, by its name and the export's record of it, or None. A surface that asks
    for a corner's second numbers is not given to a mesh without them: it may answer with its first."""
    kind = NAMED.get(re.sub(r'_[0-9a-f]{12}$', '', name))
    return None if kind in ASKS and not (record or {}).get(ASKS[kind]) else kind


def pin(name):
    return 'Web' + ''.join(w.capitalize() for w in re.split(r'\W|_', name))


# --- From GLSL to HLSL --------------------------------------------------------------------------------------------------
def shut(text, i):
    """Where the bracket opened at `i` closes."""
    pair, depth = {'(': ')', '{': '}', '[': ']'}[text[i]], 0
    for k in range(i, len(text)):
        depth += {text[i]: 1, pair: -1}.get(text[k], 0)
        if not depth:
            return k
    raise ValueError('a bracket is not closed')


def parts(text):
    """What stands between the commas, brackets kept whole."""
    got, depth, at = [], 0, 0
    for k, c in enumerate(text):
        depth += {'(': 1, '[': 1, ')': -1, ']': -1}.get(c, 0)
        if c == ',' and not depth:
            got.append(text[at:k].strip())
            at = k + 1
    return [*got, text[at:].strip()]


def chosen(text, defined, what):
    """The lines that stay after #ifdef, #if and #else."""
    out, stack = [], []
    for line in text.splitlines():
        s = line.strip()
        m = re.match(r'#\s*(ifdef|ifndef|if|elif|else|endif|define|undef)\b\s*(.*)', s)
        if not m or m[1] in ('define', 'undef'):
            if all(x[0] for x in stack):
                out.append(line)
            continue
        kind, rest = m[1], m[2]
        if kind in ('ifdef', 'ifndef', 'if'):
            yes = says(rest if kind == 'if' else f'defined({rest})', defined, what) != (kind == 'ifndef')
            stack.append([yes, yes])
        elif kind == 'elif':
            yes = not stack[-1][1] and says(rest, defined, what)
            stack[-1] = [yes, stack[-1][1] or yes]
        elif kind == 'else':
            stack[-1] = [not stack[-1][1], True]
        else:
            stack.pop()
    return '\n'.join(out)


def says(condition, defined, what):
    s = re.sub(r'defined\s*\(?\s*(\w+)\s*\)?', lambda m: str(m[1] in defined), condition.split('//')[0])
    s = re.sub(r'\b(?!True\b|False\b)[A-Za-z_]\w*', '0', s).replace('&&', ' and ').replace('||', ' or ').replace('!', ' not ')
    if not re.fullmatch(r'(?:True|False|and|or|not|[\d\s()<>=])+', s):
        raise ValueError(f'{what}: does not know "#if {condition}"')
    return bool(eval(s, {'__builtins__': {}}))


def quiet(text, name, what):
    """Without what stands under `if (name > 0.5 ...)`, a switch that is off."""
    while m := re.search(rf'(\belse\s+)?\bif\s*\(\s*{name} > 0\.5\b', text):
        end = shut(text, text.index('(', m.start()))
        if '||' in text[m.end():end]:
            raise ValueError(f'{what}: does not know how "{name}" is asked for now')
        k = end + 1 + len(text[end + 1:]) - len(text[end + 1:].lstrip())
        end = shut(text, k) + 1 if text[k] == '{' else text.index(';', k) + 1
        if more := re.match(r'\s*else\b', text[end:]):
            if m[1]:
                raise ValueError(f'{what}: does not know how "{name}" is asked for now')
            end += more.end()
        text = text[:m.start()] + text[end:]
    return text


def things(text, what):
    """What a shader says before its main part: functions {name: text}, and plain names [(type, name, size, value)]."""
    functions, names, k = {}, [], 0
    while True:
        k += len(text[k:]) - len(text[k:].lstrip())
        if k >= len(text):
            return functions, names
        stop = min((i for i in (text.find(c, k) for c in ';{') if i >= 0), default=-1)
        if stop < 0:
            raise ValueError(f'{what}: does not know "{text[k:k + 60]}"')
        if text[stop] == '{':
            end = shut(text, stop) + 1
            m = re.match(r'\w+\s+(\w+)\s*\(', text[k:])
            if not m:
                raise ValueError(f'{what}: does not know "{text[k:k + 60]}"')
            functions[m[1]] = text[k:end]
            k = end
            continue
        said = ' '.join(text[k:stop].split())
        k = stop + 1
        if said.startswith('precision'):
            continue
        m = re.match(r'(uniform|varying|attribute|const|flat)?\s*(?:highp |mediump |lowp )?(\w+) (.*)', said)
        for one in parts(m[3]) if m else []:
            n = re.fullmatch(r'(\w+)(?:\[(\d+)\])?(?:\s*=\s*(.*))?', one)
            if not n or m[2] not in (*TYPES, 'sampler2D', 'sampler2DArray'):
                raise ValueError(f'{what}: does not know "{said[:60]}"')
            names.append((m[2], n[1], n[2], n[3]))
        if not m:
            raise ValueError(f'{what}: does not know "{said[:60]}"')


def tapped(text, pictures, uniforms, what):
    """Each look at a picture, as Unreal writes it."""
    while m := re.search(r'\b(texture2D|textureGrad|texture)\s*\(', text):
        end = shut(text, m.end() - 1)
        name, *at = parts(text[m.end():end])
        if name == 'uPhotoStrip' and m[1] == 'textureGrad':
            where, layer = parts(re.fullmatch(r'vec3\((.*)\)', at[0], re.S)[1])
            got = f'strip({name}, {name}Sampler, {where}, {layer}, {at[1]}, {at[2]}, 0.0)'
        elif name in ('map', 'normalMap') or name in uniforms:
            p = pictures.get((uniforms.get(name) or {}).get('picture'), {'mips': True})
            where = f'flipped({at[0]})' if p.get('flip') else at[0]
            dx, dy = at[1:] if m[1] == 'textureGrad' else (f'dFdx({at[0]})', f'dFdy({at[0]})')
            if p.get('flip') and m[1] == 'textureGrad':
                raise ValueError(f'{what}: does not know how "{name}" is looked at now')
            got = f'{name}.SampleGrad({name}Sampler, {where}, {dx}, {dy})' if p.get('mips') else f'{name}.SampleLevel({name}Sampler, {where}, 0.0)'
            got = f'laid({got})' if name == 'normalMap' else got
        else:
            raise ValueError(f'{what}: does not know the picture "{name}"')
        text = text[:m.start()] + got + text[end + 1:]
    return text


def spoken(text):
    """The rest: turns and the eye's frame, which here is the world's."""
    text = re.sub(r'mat2\(([^()]*)\) \* (\w+)', r'mul(\2, float2x2(\1))', text)
    text = re.sub(r'\bmat3\s*\(\s*(?:modelMatrix|viewMatrix)\s*\)\s*\*\s*', '', text)
    text = re.sub(r'\b(?:modelMatrix|viewMatrix)\s*\*\s*', '', text).replace('tbn * mapN', 'mul(mapN, tbn)')
    return shader(text)


def number(v):
    return repr(round(float(v), 9))


def given(kind, v, what):
    """A number of the web's as HLSL."""
    if kind in ('float', 'int', 'bool'):
        return number(v)
    if not isinstance(v, (list, tuple)) or len(v) != int(kind[-1]):
        raise ValueError(f'{what}: {v} is no {kind}')
    return f"{TYPES[kind]}({', '.join(number(x) for x in v)})"


def lots(s):
    """Where a place lies in the picture of the lots (web_patches.mjs); below nought in no box: the graded ground of the Water Works."""
    a, b = s['a_metre']
    return 'lotuv = -1;\n' + ''.join(f"if (WebP.x >= {number(x0)} && WebP.x <= {number(x1)} && WebP.z >= {number(z0)} && WebP.z <= {number(z1)}) lotuv = float2({number(u)} + WebP.x * {number(a)}, {number(v)} + WebP.z * {number(b)});\n"
                                     for (x0, z0, x1, z1), (u, v) in ((o['box'], o['from']) for o in s['boxes']))


def mirrored(main, what):
    """A pond's water (ponds-1871.js) mixes its bed with the sky's light. Unreal wants a colour and a share of the sky, and every line of the mix
    is linear in both: it runs once with no sky, which leaves the colour, and once over a black bed under a white sky, which leaves the share."""
    start, end = 'vec3 bed = ', 'outgoingLight = mix(pond, outgoingLight, uChiSnow);'
    if main.count(start) != 1 or main.count(end) != 1 or main.count('vec3 light = uPondSky;') != 1:
        raise ValueError(f'{what}: its water is mixed otherwise now')
    mix = start + main.split(start)[1].split(end)[0] + end
    return main.replace('vec3 light = uPondSky;', '').replace(mix, f'''normal = n;
{{ vec3 light = vec3(0.0), outgoingLight = diffuseColor.rgb; {mix} diffuseColor.rgb = outgoingLight; }}
{{ vec3 light = vec3(1.0), outgoingLight = vec3(0.0); {mix} Mirror = outgoingLight.x; }}
float edge5 = pow(1.0 - clamp(dot(v, n), 0.0, 1.0), 5.0);
Mirror = Mirror / (1.0 + 49.0 * edge5) > 0.02 ? (Mirror - edge5) / max(1.0 - edge5, 0.001) : Mirror / (1.0 + 49.0 * edge5);      // Unreal's edge is 50 times its head-on value, up to 1
roughnessFactor = {CLEAR};''')


PINS = 'float3 Colour, float3 Own, float2 UV, float3 P, float3 Near, float3 N, float Side, float Rough'
BEFORE = '''
float3 WebP = P.xzy / 100, position = WebP, WebN = normalize(N.xzy) * Side, eye = Near.xzy / 100, transformed = WebP, objectNormal = WebN;
cameraPosition = WebP - eye; vViewPosition = -eye;
float2 vMapUv = UV, vNormalMapUv = UV;
float4 diffuseColor = float4(Colour, 1); vColor = float4(Own, 1); Kept = 1; Mirror = 0.04; faceDirection = Side;
float3 normal = WebN, nonPerturbedNormal = WebN, totalEmissiveRadiance = 0;
'''
# The frame of a picture on a face, from how both run across the screen: three.js getTangentFrame, whichever way up the screen is counted.
FRAME = '''float3 e0 = ddx(eye), e1 = ddy(eye); float2 s0 = ddx(vNormalMapUv), s1 = ddy(vNormalMapUv);
float3 f0 = cross(e1, WebN), f1 = cross(WebN, e0), along = f0 * s0.x + f1 * s1.x, down = f0 * s0.y + f1 * s1.y;
float most = max(dot(along, along), dot(down, down)), size = most > 0 ? sign(dot(cross(e0, e1), WebN)) / sqrt(most) : 0;
float3x3 tbn = float3x3(along * size, down * size, WebN); float2 normalScale = Bend;
'''


def surface(name, s, pictures) -> dict:
    """{code, pins, takes, ...}: HLSL for one Custom node, and which of the web's pictures and of the material's own it asks for.

    In (`second`: also Second, the corner's TEXCOORD_1): Colour (the picture times the material's and the corner's own; in a `whole` one the material's alone), Own (the corner's
    times the instance's), UV, P (cm, Unreal's axes), Near (from the camera, cm), N, Side, Rough; a `whole` one also its own
    pictures (Map, Bump and, in the city's atlas, Packed and Shade) and Bend. Out: the colour; Lie (the bent normal), Smooth (how rough), Sky (how much
    of the sky it sees), Keep (nought where nothing is)."""
    what, whole = f"the web's {name}", name in WHOLE
    defined = DEFINED | ({'USE_NORMALMAP', 'USE_NORMALMAP_TANGENTSPACE'} if whole else set())
    clean = lambda t: re.sub(r'//[^\n]*', '', re.sub(r'/\*.*?\*/', '', t, flags=re.S))
    said = {}
    for part in ('fragment', 'vertex'):
        for where in ('head', 'main'):
            t = chosen(clean(s[part][where]), defined, what)
            for switch in OFF:
                t = quiet(t, switch, what)
            said[part, where] = re.sub(r'#include <(common|uv_pars_\w+|clipping_planes_fragment|alphamap_fragment|emissivemap_fragment|aomap_fragment|opaque_fragment|uv_vertex|begin_vertex|project_vertex)>', '', t)
    functions, names = {}, {}
    told = {}
    for where in said:      # its own short names
        told.update(re.findall(r'^#define (\w+) ([\w.]+)$', said[where], re.M))
        said[where] = re.sub(r'^#define \w+ [\w.]+$', '', said[where], flags=re.M)
    said = {k: re.sub(r'\b\w+\b', lambda m: told.get(m[0], m[0]), t) for k, t in said.items()}
    for part in ('vertex', 'fragment'):
        f, n = things(said[part, 'head'], what)
        functions.update(f)
        names.update({x[1]: x for x in n})
    main = said['vertex', 'main'] + '\n' + said['fragment', 'main']
    # Colour comes with the corner's own in it. Where the web lays something on before it multiplies that in (a street's mud), it is taken out and put back in its turn.
    late = not whole and 'diffuseColor' in main.split('#include <map_fragment>')[-1].split('#include <color_fragment>')[0]
    for mark, here in (('map_fragment', 'diffuseColor.rgb *= texture2D(map, vMapUv).rgb;' if whole else 'diffuseColor.rgb /= max(vColor.rgb, vec3(0.0001));' if late else ''), ('color_fragment', 'diffuseColor.rgb *= vColor.rgb;' if whole or late else ''),
                       ('metalnessmap_fragment', ''), ('roughnessmap_fragment', 'float roughnessFactor = Rough;')):
        if main.count(f'#include <{mark}>') > 1 or (mark == 'roughnessmap_fragment' and f'#include <{mark}>' not in main):
            raise ValueError(f'{what}: writes at {mark} in a way this does not know')
        main = main.replace(f'#include <{mark}>', here)
    # Only what the main part comes to.
    used, ask = set(), set(re.findall(r'\b[A-Za-z_]\w*', main))
    while ask:
        k = ask.pop()
        if k not in used and (k in functions or k in names):
            used.add(k)
            ask |= set(re.findall(r'\b[A-Za-z_]\w*', functions.get(k) or names[k][3] or ''))
    functions = {k: f for k, f in functions.items() if k in used}
    uniforms, pins = s['uniforms'], {}
    for k in (k for k in names if k in used and names[k][0].startswith('sampler')):
        if not (uniforms.get(k) or {}).get('picture'):
            raise ValueError(f'{what}: its picture "{k}" is not there')
        pins[k] = pin(uniforms[k]['picture'])
    # A struct's functions do not see the node's pictures: those that look at one are handed them all.
    looks, grown = {k for k, f in functions.items() if re.search(r'\btexture(2D|Grad)?\s*\(', f)}, True
    while grown:
        more = {k for k, f in functions.items() if k not in looks and re.search(rf"\b({'|'.join(looks)})\s*\(", f)} if looks else set()
        looks, grown = looks | more, bool(more)
    own = {'map': 'Map', 'normalMap': 'Bump', **({'packedMap': 'Packed', 'shadeMap': 'Shade'} if name == 'City1871' else {})} if whole else {}
    pass_ = ', '.join(f'{k}, {k}Sampler' for k in pins)
    take = ', '.join(f'Texture2D {k}, SamplerState {k}Sampler' for k in pins)

    def through(t, heading=False):
        for k in looks:
            n = [0]

            def each(m):
                n[0] += 1
                return f'{m[0]}{take if heading and n[0] == 1 and k == here_ else pass_}, '
            t = re.sub(rf'\b{k}\s*\(', each, t)
        return t
    bodies = []
    for k, f in functions.items():
        here_ = k
        bodies.append(spoken(tapped(through(f, True), pictures, uniforms, what)))
    # Where nothing is cut in Unreal nothing may be cut by the web: a landmark's coal never runs out (heap-surfaces-1871.js: its second number is nought there).
    cut, second = 'discard' in main and name in CUT, any(k in used for k in SECOND)
    if 'discard' in main and name not in (*CUT, 'Landmark'):
        raise ValueError(f'{what}: leaves places out, which this does not carry')
    main = re.sub(r'\bdiscard;', 'Kept = 0.0;', main)
    members, first = ['float3 cameraPosition, vViewPosition; float4 vColor; float Kept, Mirror, faceDirection;'], []
    attributes = {'aFrForm': '0.0', 'lotuv': None, **SECOND, **SMOOTH.get(name, {}), **{k: f"float4({', '.join(number(x) for x in v)})" for k, v in s.get('corner', {}).items()}, 'uGustClock': 'View.GameTime'}
    for k, (kind, _, size, value) in names.items():
        if k not in used or k in pins or k in ('vViewPosition', 'cameraPosition', 'vColor', 'faceDirection'):
            continue
        members.append(f"{TYPES[kind]} {k}{f'[{size}]' if size else ''};")
        if k in uniforms:
            v = uniforms[k]
            first += [f'{k}[{i}] = {given(kind, x, what)};' for i, x in enumerate(v)] if size else [f'{k} = {given(kind, v, what)};']
        elif value is not None:
            m = re.fullmatch(r'\w+\[\d+\]\((.*)\)', value, re.S)
            if bool(m) != bool(size) or (m and len(parts(m[1])) != int(size)):
                raise ValueError(f'{what}: does not know "{k} = {value[:40]}"')
            first += [f'{k}[{i}] = {shader(x)};' for i, x in enumerate(parts(m[1]))] if m else [f'{k} = {shader(value)};']
        elif k in attributes:
            first.append(lots(s) if k == 'lotuv' else f'{k} = {attributes[k]};')
        elif size or not re.search(rf'\b{k}\s*[-+*]?=[^=]', main):
            raise ValueError(f'{what}: nothing says what "{k}" is')
    if name == 'Pond1871':
        main = mirrored(main, what)
    main = spoken(tapped(through(main), pictures, uniforms, what))
    bent, sky = whole or bool(re.search(r'\bnormal\s*=', main)), 'cwAo' in main
    textures = ''.join(f', Texture2D {k}, SamplerState {k}Sampler' for k in (*own, *pins))
    handed = ''.join(f', {own.get(k) or pins[k]}, {own.get(k) or pins[k]}Sampler' for k in (*own, *pins))
    code = (f'struct F{name} {{\n{LIBRARY}float2 flipped(float2 p) {{ return float2(p.x, -p.y); }}\n'
            + ('float4 laid(float4 c) { return float4(UnpackNormalMap(c).xyz * 0.5 + 0.5, 1); }\n' if whole else '') + '\n'.join([*members, *bodies])
            + f"\nfloat3 seen({PINS}{', float2 Second' if second else ''}{', float2 Bend' if whole else ''}{textures}, out float3 Bent, out float Roughened, out float Seen, out float Stays, out float Given) {{{BEFORE}" + '\n'.join(first) + '\n' + (FRAME if whole else '')
            + main + ('\nroughnessFactor *= lerp(packedMap.SampleGrad(packedMapSampler, vMapUv, ddx(vMapUv), ddy(vMapUv)).g, 1.0, cwGlass);' if name == 'City1871' else '')
            + f"\nBent = normal.xzy; Roughened = saturate(roughnessFactor); Seen = {'saturate(cwAo)' if sky else '1'}{' * shadeMap.SampleGrad(shadeMapSampler, vMapUv, ddx(vMapUv), ddy(vMapUv)).r' if name == 'City1871' else ''};"
            + f"\nStays = Kept; Given = saturate(clamp(Mirror, 0.0005, 0.08) / 0.08);\nreturn max(diffuseColor.rgb, 0.0);\n}}\n}};\nF{name} S;\nreturn S.seen(Colour, Own, UV, P, Near, N, Side, Rough{', Second' if second else ''}{', Bend' if whole else ''}{handed}, Lie, Smooth, Sky, Keep, Shine);")
    if left := re.findall(r'\b(?:[biu]?vec[234]|mat[234]|fract|mix|mod|varying|uniform|attribute|discard|dFd[xy]|texture\w*|texelFetch|modelMatrix|viewMatrix|instanceMatrix|gl_\w+|uFr(?:Atlas|Forms|Kinds)|THREE)\b|#include|[`$]', code):
        raise ValueError(f'{what} has a part this does not know: {sorted(set(left))[:4]}')
    made = re.findall(r'^\s*(?:static |const )*(?:float[234]?|int|bool|void) (\w+)\(', code, re.M) + re.findall(r'#define (\w+)\(', code)
    if left := set(re.findall(r'(?<![\w.])(\w+)\s*\(', code)) - {*made, *HLSL}:
        raise ValueError(f'{what} calls something this does not know: {sorted(left)[:4]}')
    return {'code': code, 'pins': sorted(pins.values()), 'takes': sorted(own.values()), 'whole': whole, 'bent': bent, 'second': second, 'cut': cut, 'shines': name == 'Pond1871', 'local': name in LOCAL}
