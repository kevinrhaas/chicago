"""The World's Fair's pavings as the web's shader lays them, for tile_materials.py (T-4621).

The web's picture is eight metres of paving at three centimetres to a texel. Its shader adds a
slow dust and a fine grit from the picture's fourth channel, single stones at the size they
were laid, the tread of the crowd, and a boardwalk's joints and nail heads. Every number here is read from the web's own file,
fair-paving-1893.js, and a number that is no longer where it was stops the import.
"""
import re
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[2] / 'web/js/fair-paving-1893.js'
CELLS = 2048          # stones after which their pattern starts again: 16 m of sand, 61 m of trodden earth
NUM = r'-?(?:\d+\.?\d*|\.\d+)'


def numbers(text):
    return [float(v) for v in re.findall(NUM, text)]


def read(source=SOURCE):
    js = Path(source).read_text()

    def one(what, pattern):
        got = re.findall(pattern, js, re.S)
        if len(got) != 1:
            raise ValueError(f'{Path(source).name}: {what} is there {len(got)} times, not once')
        return got[0]

    def table(what, pattern):
        return {k: float(v) for k, v in re.findall(rf'(\w+):\s*({NUM})', one(what, pattern))}

    r = {'stone_m': table('the stones\' size', r'STONE_M = Object\.freeze\(\{(.*?)\}\)'),
         'stone_k': table('the stones\' strength', r'const STONE_K = \{(.*?)\}'),
         'dark': numbers(one('the tread\'s darkness', r'TREAD_DARK = Object\.freeze\(\[(.*?)\]\)')),
         'trod': [(numbers(b), float(w)) for b, w in re.findall(rf"box: \[(.*?)\], w: ({NUM})", one('the busy places', r'TROD = Object\.freeze\(\[(.*?)\n\]\)'))],
         'dust_turn': numbers(one('the dust\'s turn', r'float dust = texture2D\(map, mat2\((.*?)\)\*vMapUv\)\.a - \.5')),
         'grit_turn': numbers(one('the grit\'s turn', r'float grit = texture2D\(map, mat2\((.*?)\)\*vMapUv\)\.a - \.5'))}
    lift, dust, grit = one('the colour\'s change', rf'diffuseColor\.rgb \*= ({NUM}) \+ dust\*vec3\((.*?)\) \+ grit\*({NUM});')
    r['colour'] = {'lift': float(lift), 'dust': numbers(dust), 'grit': float(grit)}
    r['rough'] = dict(zip(('dust', 'grit', 'trod', 'least', 'most'), map(float, one('the roughness\'s change',
        rf"roughnessFactor \+ ({NUM})\*dust \+ ({NUM})\*grit\$\{{tread\?' - ({NUM})\*fairTrod':''\}}, ({NUM}), ({NUM})\)"))))
    share = one('how much tread a place shows', rf'trodShare = \(w\) => Math\.min\(1, Math\.max\(0, \(w - ({NUM})\) / ({NUM})\)\)')
    r['trod'] = [(b, min(1.0, max(0.0, (w - float(share[0])) / float(share[1])))) for b, w in r['trod']]
    r['rim'] = [float(v) for v in one('how trodden ground runs out', rf'if \(vFairEdge < ({NUM}) \+ ({NUM})\*dust \+ ({NUM})\*grit\) discard;')]
    # The rest is taken over word for word, so its words are held to the web's.
    r['library'] = one('the noises', r'export const treadLibrary = `\n(.*?)`;')
    r['tread'] = one('the tread and the stones', r"\n( *float fairDrift = .*?)\n *\}`\}")
    r['plank'] = one('the boards\' joints and nails', r"\$\{plank\?`\n( *// A texel is .*?)\n *`:''\}")
    r['plank_m'] = float(one('how far one picture of boards goes', r'\*vec2\((\d+)\./6\.,\1\./52\.\)'))
    if len(r['trod']) != 4 or len(r['dark']) != 3 or len(r['dust_turn']) != 4 or len(r['grit_turn']) != 4 or set(r['stone_m']) != set(r['stone_k']):
        raise ValueError(f'{Path(source).name}: its tables have changed shape')
    return r


def stone(r, finish):
    """(metres of a stone, how strongly it shows); a finish without stones and tread has none."""
    return (r['stone_m'][finish], r['stone_k'][finish]) if finish in r['stone_m'] else (0.0, 0.0)


def boards(finish):
    """0: not a boardwalk; 1: its boards are counted along the picture's U, 2: along V (finish1893's `across`)."""
    return {'plank_ew': 1.0, 'plank_ns': 2.0}.get(finish, 0.0)


def planked(r):
    """The joints and the nail heads, for code(). The web asks how many boards a pixel covers; here the metres of a pixel say it."""
    body = hlsl(r['plank'])
    for a, b in (('vMapUv', 'UV'), ('fairBoardAxis', 'axis'), ('fwidth(board)', f"dot(Px, axis) * 52.0 / {r['plank_m']}"), ('fwidth(along)', f"dot(Px, axis.yx) * 6.0 / {r['plank_m']}"), ('diffuseColor.rgb', 'colour')):
        if a not in body:
            raise ValueError(f'the web\'s boards no longer say {a}')
        body = body.replace(a, b)
    if re.search(r'fwidth|\$|`|\bfair', body):
        raise ValueError('the web\'s boards have a part this does not know')
    return f'if (Board > 0.5) {{\nfloat2 axis = Board < 1.5 ? float2(1, 0) : float2(0, 1);\n{body}\n}}\n'


def turned(m):
    """GLSL's mat2(a, b, c, d) * uv, columns first."""
    a, b, c, d = m
    return f'float2({a} * UV.x + {c} * UV.y, {b} * UV.x + {d} * UV.y)'


def hlsl(glsl):
    for a, b in ((r'\bvec([234])\b', r'float\1'), (r'\bfract\b', 'frac'), (r'\bmix\b', 'lerp'), (r'\bfloat2\(0\.0\)', 'float2(0.0, 0.0)')):
        glsl = re.sub(a, b, glsl)
    return glsl


def code(r):
    """HLSL for one Custom node. In: EN, metres east and north; Cell, the same in stones, starting again
    each CELLS; Px, metres to a pixel; UV, the picture's place; Dust, Grit; StoneM, StoneK; Board, as boards() says. Out: rgb to multiply the colour by, a the tread."""
    lib = hlsl(r['library']).replace('float fairTrod = 0.0;', '')
    body = hlsl(r['tread'])
    zones = '\n'.join(f'fairBusy = max(fairBusy, {k:.3f} * F.fairBox(EN, float4({", ".join(str(v) for v in b)})));' for b, k in r['trod'])
    body = body.replace('${en}', 'EN').replace('${px}', 'Px')
    body = re.sub(r"\$\{light \? '' : `", '', body)
    body = body.replace("vec3(${TREAD_DARK.map((v) => v.toFixed(2)).join(', ')})", '').replace(
        "float3(${TREAD_DARK.map((v) => v.toFixed(2)).join(', ')})", f"float3({', '.join(map(str, r['dark']))})")
    body = body.replace('${(stone * 0.45).toFixed(4)}', '0.45 * StoneM').replace('${(stone * 1.5).toFixed(4)}', '1.5 * StoneM')
    body = body.replace('EN / ${stone.toFixed(4)}', 'Cell').replace('${STONE_K[finish].toFixed(2)}', 'StoneK')
    body = body.replace('diffuseColor.rgb', 'colour')
    # the pattern starts again after CELLS stones, and a stone's neighbour over that line is the first one
    body = body.replace('fairHash2(fairCi + o)', f'fairHash2(fmod(fairCi + o + {CELLS}.0, {CELLS}.0))').replace(
        'fairId = fairCi + o;', f'fairId = fmod(fairCi + o + {CELLS}.0, {CELLS}.0);')
    body = re.sub(r'\bfair(Hash2|Vnoise)\(', r'F.fair\1(', body)
    if '$' in body or '`' in body or '$' in lib:
        raise ValueError('the web\'s tread has a part this does not know')
    return (f'struct FFair {{\n{lib}\n}}; FFair F;\nfloat fairTrod = 0.0;\nfloat3 colour = {r["colour"]["lift"]} + Dust * '
            f'float3({", ".join(map(str, r["colour"]["dust"]))}) + Grit * {r["colour"]["grit"]};\n'
            f'{planked(r)}if (StoneM > 0.0) {{\nfloat fairBusy = 0.0;\n{zones}\n{body}\n}}\n}}\nreturn float4(colour, fairTrod);')


def rim_code(r):
    """Trodden ground ends in rags: nought where the web leaves a place out. Edge: 0 at the rim and 1 within, TEXCOORD_1.x (tile_capture.js, `second`)."""
    return 'return Edge < {} + {} * Dust + {} * Grit ? 0.0 : 1.0;'.format(*r['rim'])


def rough_code(r):
    k = r['rough']
    return f"return clamp(Rough + {k['dust']} * Dust + {k['grit']} * Grit - {k['trod']} * Trod, {k['least']}, {k['most']});"
