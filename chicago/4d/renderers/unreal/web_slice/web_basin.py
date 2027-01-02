"""The 1893 fair's water for web_water.py (T-4612, T-4675): a share of the sky seen from above too, the ruffled image, and the shallows.

fair-water-1893.js adds four things to the year's water sheet. Three are carried. From straight above the water keeps
a share of the sky. Short crossing waves shake the picture in it: the web bends the mirrored ray, and the surface here
leans by as much as would bend it so. And where less than two feet of water lie over the bed the bed shows through,
with a wet edge that comes and goes; how deep it lies is the web's own small picture, made by its own function in node
from the terrain's heights. The palaces in the water are not carried: Unreal mirrors what stands there, where the web
meets twelve boxes (mirrored rays four times as long changed nothing in the two pictures it was tried on). Not carried:
the wakes, since no craft of the fair is under way here.

Unreal's plain surface mirrors at most eight hundredths head-on, and the web asks for three tenths. So the basin is
part metal. In every colour what it sends back of the light and what it mirrors add up to the web's. Each alone is right
only as a mean of the three colours, because metal is one number: what deep water sends back is nearly grey here, and its
green tints the mirror instead, by some three hundredths.
"""
import json
import re
import subprocess
from pathlib import Path

from web_fronts import WEB
from web_photos import NUM, one, spelled
from web_south import once

WATER, SCENES, EPOCHS = WEB / 'fair-water-1893.js', WEB.parents[2] / 'data/scenes', WEB.parents[2] / 'data/terrain/epochs'
YEAR = '1893'
LEAST = 0.15      # the eye's height over the water, as a slope, under which a wave no longer leans further to shake the picture sideways; the web has no such bound, since it bends the ray itself
NAME = 'fair-water-1893.js'


def read(source=WATER):
    """{sky: the share kept from above, ruffle, shoal: GLSL}."""
    js = Path(source).read_text()
    sky = float(one(js, rf'export const SKY_FROM_ABOVE = ({NUM});', f'{NAME}: the sky kept from above'))
    deep = float(one(js, rf'const SHOAL_DEEP_M = ({NUM});', f'{NAME}: how deep the bed is recorded'))
    once(js, 'chiF = max(chiF, uPalFloor);', '', f'{NAME}: the sky kept from above')
    once(js, 'replace(hook, mirror + hook + shoal + wake)', '', f'{NAME}: the order of its parts')
    ruffle = one(js, r'(float palCalm = .*?)\n\s*float palT = ', f'{NAME}: the ruffled image')
    opens = 'const shoal = /* glsl */`'
    if js.count(opens) != 1:
        raise ValueError(f'{NAME}: the shallows are not where they were')
    shoal = spelled(js, js.index(opens) + len(opens) - 1, {'SHOAL_DEEP_M.toFixed(3)': f'{deep:.3f}'}, f'{NAME}: the shallows')[0]
    shoal, n = re.subn(r'#if NUM_DIR_LIGHTS > 0\n.*?#endif\n', '', shoal, flags=re.S)
    bed = re.findall(rf'vec3 shoalBed = (vec3\({NUM}, {NUM}, {NUM}\)) \* \(shoalKey \+ {NUM} \* chiSky\);', shoal)
    if n != 1 or len(bed) != 1:
        raise ValueError(f'{NAME}: the bed is lit otherwise now')
    # Colour and mirrored share go through the web's own mixing side by side, as one number of four parts: Unreal lights the first and fills the second.
    shoal = re.sub(r'vec3 shoalBed = .*?;', f'vec4 shoalBed = vec4({bed[0]}, 0.0);', shoal)
    shoal = once(shoal, 'texture2D(uShoalBed, shoalUv)', 'Bed.SampleLevel(BedSampler, shoalUv, 0)', f'{NAME}: the bed')
    return {'sky': sky, 'ruffle': ruffle, 'shoal': shoal}


DEPTH = """
import fs from 'node:fs'; import { registerHooks } from 'node:module';
const [web, three, context, epoch, out] = process.argv.slice(1);
const at = (s) => (s === 'three' ? three : new URL(s.slice('three/'.length), three).href);
registerHooks({ resolve: (s, c, next) => (/^three($|\\/)/.test(s) ? { url: at(s), shortCircuit: true } : next(s, c)) });
const { shoalBed } = await import(web + '/fair-water-1893.js'), { Heightfield } = await import(web + '/terrain.js');
const meta = JSON.parse(fs.readFileSync(epoch + '/heightfield.json', 'utf8')), raw = fs.readFileSync(epoch + '/' + meta.bin), field = new Heightfield();
const { e: [e0, e1], n: [n0, n1] } = meta.box_local_enu_m;      // past the measured field the lake is deep
field.adopt(meta, raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
const doc = JSON.parse(fs.readFileSync(context, 'utf8')), bed = shoalBed((e, n) => (e >= e0 && e <= e1 && n >= n0 && n <= n1 ? field.sample(e, n) : -99), doc.fair_basin?.water_m ?? meta.water_surface_m, doc);
if (!bed) throw new Error('no bed was made');
fs.writeFileSync(out, Buffer.from(bed.data.buffer)); const { data, ...said } = bed; console.log(JSON.stringify(said));
"""


def depth(out):
    """The picture of the bed as the web makes it: {file, box: [west, north, 1 / width, 1 / height]} in metres, z south."""
    from ground_grain import png
    epoch = EPOCHS / json.loads((SCENES / f'{YEAR}.json').read_text())['terrain_epoch']
    three = next((WEB.parent / 'vendor').glob('three-*/three.module.js'))
    raw = Path(out).with_suffix('.raw')
    done = subprocess.run(['node', '--input-type=module', '-e', DEPTH, str(WEB), three.as_uri(), str(WEB.parents[2] / f'data/context/{YEAR}.json'), str(epoch), str(raw)], capture_output=True, text=True)
    if done.returncode:
        raise ValueError(f'the bed of the basins could not be read: {done.stderr.strip()[-400:]}')
    said, data = json.loads(done.stdout.strip().splitlines()[-1]), raw.read_bytes()
    raw.unlink()
    if len(data) != said['w'] * said['h']:
        raise ValueError(f'the bed of the basins has {len(data)} bytes, not {said["w"]} by {said["h"]}')
    Path(out).write_bytes(png(b''.join(bytes((v, v, v, 255)) for v in data), said['w'], said['h']))
    return {'file': str(out), 'box': [said['x0'], said['z0'], 1 / said['sx'], 1 / said['sz']]}


def leaning(r):
    """GLSL after the long waves: how the surface leans so that it mirrors what the web's bent ray meets."""
    return f'''
float uPalTime = T;
vec3 chiRd = vec3(-V.x, V.y, -V.z);
{r['ruffle']}
float across = dot(palR.xz - chiRd.xz, vec2(-chiRd.z, chiRd.x)) / max(dot(chiRd.xz, chiRd.xz), 0.0001);
tilt += 0.5 * vec2(-chiRd.z, chiRd.x) * across / max(V.y, {LEAST}) - 0.5 * chiRd.xz * (palR.y - chiRd.y);
'''


def shallows(r):
    """GLSL before the light: the bed through the last of the water."""
    box = ', '.join(f'{v:.9g}' for v in r['box'])
    return f'''{{
vec4 uShoalBox = vec4({box}), chiSky = vec4(0.0, 0.0, 0.0, 1.0), outgoingLight = vec4(body, given);
{r['shoal']}
body = outgoingLight.rgb;
given = outgoingLight.a;
}}'''


# What gives back `share` head-on and `own` from within: Unreal's metal mirrors by its colour and keeps nothing of its own.
MIRRORS = '''
float share = clamp((given - p5) / max(1.0 - p5, 0.001), 0.02, 0.9);
Spec = 0;
Metal = share / (share + max(dot(own, vec3(0.3333)), 0.0001));
return own + share;'''


def rule():
    """What the basins are built from, for the stamp of the water (run_tiles.py)."""
    import hashlib
    epoch = EPOCHS / json.loads((SCENES / f'{YEAR}.json').read_text())['terrain_epoch']
    return [read(), Path(__file__).read_text(), *(hashlib.sha256(f.read_bytes()).hexdigest() for f in (WATER, epoch / 'heightfield.bin', WEB.parents[2] / f'data/context/{YEAR}.json'))]
