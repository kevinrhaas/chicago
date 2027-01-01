"""The boards, logs, shingles, brick and clay a building wears on the web (T-3910).

The web lays three photographed sheets over a building's walls and roof in shader code
(wall-relief.js, roof-relief.js): the relief, and light and dark as a share of the sheet's own
mean, by the wall's place in the world. The glTF holds none of it. This module asks the web's own
rule (wall-grain.js) which sheet each building takes and how much of its wood shows through the
paint; tile_materials.py builds the surface. The early town's plain brick and its chimneys go the
same way by masonry-surfaces.js. The web also swaps the bricks of that sheet about, so that it
does not repeat; that is not carried. Soil stains the foot of the early towns' walls, and of their
pickets, by the height over the building's own foot (T-4778, T-4868): those sums are the web's, word
for word. A picket's rounded edges and drying checks need its faces one by one and are not carried.
"""
import json
import re
import struct
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve()
WEB, DATA = HERE.parents[2] / 'web/js', HERE.parents[3] / 'data/sidecars'
LIBRARY = HERE.parents[3] / 'assets/textures/chicago_1835_pbr'
RULE = """
import fs from 'node:fs'; import { registerHooks } from 'node:module';
const [web, three] = process.argv.slice(1);
const at = (s) => (s === 'three' ? three : new URL(s.slice('three/'.length), three).href);
registerHooks({ resolve: (s, c, next) => (/^three($|\\/)/.test(s) ? { url: at(s), shortCircuit: true } : next(s, c)) });
const { wallRelief } = await import(web + '/wall-grain.js'), { masonrySubstrate } = await import(web + '/masonry-surfaces.js');
const said = {};
for (const [name, { file, year, surfaces }] of Object.entries(JSON.parse(fs.readFileSync(0, 'utf8')))) {
  const record = JSON.parse(fs.readFileSync(file, 'utf8'));
  const masonry = Object.entries(surfaces).map(([k, mapped]) => [k, masonrySubstrate(k, { ...record, scene: year }, mapped)]).filter((x) => x[1]);
  said[name] = { walls: wallRelief(record), masonry: Object.fromEntries(masonry) };
}
console.log(JSON.stringify(said));
"""


# Where the web stains a wall's foot; held to its words, since foot() below says the same in Python.
STAINED = "['1812', '1835'].includes(String(sidecar?.scene))\n          && name !== 'deck' && !rule.upright && sidecar?.id !== 'first_fort_wharf'"
PICKETS = "sidecar?.archetype !== 'palisade'\n      || sidecar.attributes?.wall_kind?.value !== 'picket_stockade'\n      || !['1812', '1835'].includes(String(sidecar.scene))"


def foot(name, rule, record):
    """0: a clean foot, 1: a wall stained by the soil, 2: a stockade's pickets."""
    if str(record.get('scene')) not in ('1812', '1835') or name not in ('wall', 'log'):
        return 0
    if not rule.get('upright'):
        return int(record.get('id') != 'first_fort_wharf')
    return 2 * (record.get('archetype') == 'palisade' and name == 'log' and ((record.get('attributes') or {}).get('wall_kind') or {}).get('value') == 'picket_stockade')


def table(name, text, source):
    """`const NAME = { key: 'dir', ... }` out of a web file."""
    got = re.findall(rf"const {name} = (?:Object\.freeze\()?\{{(.*?)\}}\)?;", text, re.S)
    if len(got) != 1:
        raise ValueError(f'{source}: {name} is there {len(got)} times, not once')
    return dict(re.findall(r"(\w+): '?([\w/.]+)'?", got[0]))


def sheets(web=WEB):
    """{sheet: {dir, tile_m, tone, on}}: the walls', the roofs' and the early masonry's sheets; `tone` is None where the wall's own rule says it."""
    web = Path(web)
    walls, roofs = (web / 'wall-relief.js').read_text(), (web / 'roof-relief.js').read_text()
    toned, out = table('TONED', roofs, 'roof-relief.js'), {}
    for k, d in table('SUBSTRATES', walls, 'wall-relief.js').items():
        out[k] = {'dir': d, 'tone': None, 'on': 'wall'}
    for k, d in table('COVERINGS', roofs, 'roof-relief.js').items():
        out[k] = {'dir': d, 'tone': float(toned.get(k, 0)), 'on': 'roof'}
    for k, d in table('EARLY_MASONRY', (web / 'masonry-surfaces.js').read_text(), 'masonry-surfaces.js').items():
        if k in out:
            raise ValueError(f'masonry-surfaces.js: {k} is a sheet already')
        out[k] = {'dir': d, 'tone': 1.0, 'on': 'masonry'}
    for s in out.values():
        at = LIBRARY / s['dir']
        sheet = json.loads((at / 'material.json').read_text())
        s['tile_m'] = float(sheet['span_m'])
        s['files'] = {k: str(at / f"{sheet['id']}_{f}.png") for k, f in (('Normal', 'normal_gl'), ('Colour', 'basecolor'), ('Packed', 'orm'))}      # packed: how open to the sky (red), roughness (green)
        for f in s['files'].values():
            if not Path(f).is_file():
                raise ValueError(f'{f} is missing')
    return out


def records(masters, year, data=DATA):
    """{master: its record's file} for the masters that have one in this year."""
    found = {m: Path(data) / str(year) / f"{m.split('__')[0]}.json" for m in masters}
    return {m: str(f) for m, f in found.items() if f.is_file()}


def surfaces(model):
    """{surface name: whether it brings a picture of its own}, out of a building's glTF."""
    head = Path(model).read_bytes()
    said = json.loads(head[20:20 + struct.unpack('<I', head[12:16])[0]])
    return {s['name']: 'baseColorTexture' in s.get('pbrMetallicRoughness', {}) for s in said.get('materials', []) if s.get('name')}


def worn(masters, year, web=WEB, data=DATA):
    """{master: {surface name: {sheet, tone, upright}}} for {master: its glTF, or None}; a wall the web leaves plain is not named."""
    ask = {m: {'file': f, 'year': str(year), 'surfaces': surfaces(masters[m]) if masters[m] else {}} for m, f in records(masters, year, data).items()}
    three = next((Path(web).parent / 'vendor').glob('three-*/three.module.js'))
    said = json.loads(subprocess.run(['node', '--input-type=module', '-e', RULE, str(web), three.as_uri()], input=json.dumps(ask),
                                     check=True, capture_output=True, text=True).stdout) if ask else {}
    have, out, record = sheets(web), {}, {m: json.loads(Path(a['file']).read_text()) for m, a in ask.items()}
    roofs = {k: {'sheet': k, 'tone': s['tone'], 'upright': False} for k, s in have.items() if s['on'] == 'roof'}
    for m in masters:
        got = said.get(m) or {'walls': None, 'masonry': {}}
        out[m] = {**roofs, **{k: {'sheet': r['substrate'], 'tone': r['grain'], 'upright': bool(r.get('upright')), 'foot': foot(k, r, record[m])} for k, r in (got['walls'] or {}).items() if r},
                  **{k: {'sheet': s, 'tone': have[s]['tone'], 'upright': False} for k, s in got['masonry'].items()}}
    return out


# The web's own frame has y up and z south, Unreal's z up and y south. One turn each way, and the sums are the web's.
FRAME = ('float3 N3 = N.xzy, P3 = P.xzy / 100;\n'
         'float3 T3 = cross(N3, float3(0, 1, 0)); float L = length(T3); T3 = L > 0.0001 ? T3 / L : float3(1, 0, 0);\n'
         'float3 B3 = cross(T3, N3);\n')
PLACE = FRAME + 'float2 UV = float2(dot(P3, T3), dot(P3, B3)) / Tile;\nif (Upright > 0.5) UV = UV.yx;\nreturn float2(UV.x, -UV.y);'
# Many of the web's walls are wound inwards (a log house's logs, most clapboard). The web turns their normal to the eye and leaves
# the boards where they are; Unreal does the first by itself only for a normal said in the surface's own frame, and this one is the world's.
LIE = FRAME + ('float3 M = S;\nif (Upright > 0.5) M.xy = M.yx;\n'
               'float3 W3 = normalize(T3 * M.x + B3 * M.y + N3 * Side * M.z);\nreturn W3.xzy;')
# The sheet's light and dark over its own mean; twice the mean is the most the web's packed picture can hold.
TONE = ('float3 W = float3(0.2126, 0.7152, 0.0722);\nfloat boardGrain = min(2, dot(S, W) / max(dot(M, W), 0.0001));\n'
        'float3 colour = C * lerp(1, boardGrain, Tone);\n')


def toned(web=WEB):
    """HLSL for one Custom node. In: C, the wall's colour; S and M, its sheet here and on the whole; Tone; Up, metres over the building's own foot; Foot, as foot() says."""
    text = (Path(web) / 'wall-relief.js').read_text()

    def one(what, pattern):
        got = re.findall(pattern, text, re.S)
        if len(got) != 1:
            raise ValueError(f'wall-relief.js: {what} is there {len(got)} times, not once')
        return got[0]
    for what, words in (('the walls it stains', STAINED), ('its pickets', PICKETS)):
        one(what, re.escape(words))
    soil = one('the soil at a wall\'s foot', r"\n  (if \(vWallElevation < .*?\n  \})` : ''\}`\)")
    picket = one('the soil at a picket\'s foot', r'\n(    float grain = clamp\(boardGrain.*? \* foot\);)\n')
    for a, b in (('vWallElevation', 'Up'), ('vPicket.z', 'Up'), ('vPicket.w', '0.0'), ('vChiWallGrain', 'Tone'), ('diffuseColor.rgb', 'colour')):
        soil, picket = soil.replace(a, b), picket.replace(a, b)
    soil, picket = (re.sub(r'\bmix\b', 'lerp', re.sub(r'\bvec3\b', 'float3', x)) for x in (soil, picket))
    soil, picket = soil.replace('float3(1.0)', '1.0'), picket.replace('float3(1.0)', '1.0')      # HLSL fills no vector from one number
    if re.search(r'vWall|vPicket|vChi|\$|float[234]\([\d.]+\)', soil + picket):
        raise ValueError('wall-relief.js: the foot of a wall has a part this does not know')
    return f'{TONE}if (Foot > 1.5) {{\n{picket}\n}} else if (Foot > 0.5) {{\n  {soil}\n}}\nreturn colour;'


ROUGH = 'return R * clamp(S / max(M, 0.0001), 0, 1.6);'
