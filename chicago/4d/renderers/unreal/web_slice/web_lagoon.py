"""The Lake Park lagoon of 1871 on web_water.py's water (lagoon-1871.js): silt brown, lighter over the shelf, cat's-paws of wind, and a shore
that wanders by a metre or two and lays bare the mud of the bank's toe.

web_lagoon.mjs runs the web's function over the year's plan and heightfield, so where the water begins is the web's own finding. The text it
sends to the GPU is used word by word. The web mixes light; Unreal wants a colour and a share of the sky. Every line of the mix is linear in
both, so it runs twice: once with all light and no sky, which leaves the colour, once with no light and a white sky, which leaves the share.
"""
import json
import re
import subprocess
from pathlib import Path

from web_fronts import WEB, hlsl

HERE = Path(__file__).resolve().parent
NAMES = {'uLagoonKnots', 'uLagoonN0', 'uLagoonStep', 'uLagoonTime', 'uLagoonMurk', 'uLagoonSilt'}


def read(web=WEB.parent, town=HERE.parents[2]) -> dict:
    """What the web sends: {fragment, uniforms}. Needs node."""
    done = subprocess.run(['node', '--no-warnings', str(HERE / 'web_lagoon.mjs'), str(web), str(town)], capture_output=True, text=True)
    if done.returncode:
        raise ValueError('the lagoon of 1871 does not come: ' + next((x for x in done.stderr.splitlines() if re.match(r'\w*Error', x)), done.stderr[-400:]))
    got = json.loads(done.stdout)
    code(got)
    return got


def cut(text, start, end, what):
    if text.count(start) != 1 or end not in text.split(start)[1]:
        raise ValueError(f'lagoon-1871.js: {what} is written otherwise now')
    return start + text.split(start)[1].split(end)[0]


def code(said) -> tuple:
    """(functions, what follows the river) for web_water.py `code`, in the web's language but for its tables."""
    text, u = re.sub(r'//[^\n]*', '', said['fragment']), said['uniforms']
    if set(u) != NAMES:
        raise ValueError(f"lagoon-1871.js: its numbers are {sorted(u)} now")
    tools, block = text[:text.index('vec2 chiLagP = ')].rstrip().rstrip('{'), text[text.index('vec2 chiLagP = '):]
    tools = re.sub(r'^\s*uniform [^\n]*\n', '', tools, flags=re.M)
    head = 'vec2 chiLagKnot(int k) {'
    if tools.count(head) != 1:
        raise ValueError('lagoon-1871.js: chiLagKnot is written otherwise now')
    table = ', '.join(f"vec4({', '.join(f'{v:.2f}' for v in k)})" for k in u['uLagoonKnots'])
    tools = tools.replace(head, f"{head} static const vec4 uLagoonKnots[{len(u['uLagoonKnots'])}] = {{{table}}};").replace('mat2(0.8, -0.6, 0.6, 0.8) * p', 'vec2(dot(p, vec2(0.8, 0.6)), dot(p, vec2(-0.6, 0.8)))')
    tools = tools.replace('uLagoonKnots', 'knots')
    for k in ('uLagoonN0', 'uLagoonStep'):
        tools = re.sub(rf'\b{k}\b', f'{u[k]:.4f}', tools)
    where = cut(block, 'vec2 chiLagP = ', 'vec3 chiLagV = ', 'where it lies')
    lies = cut(block, 'float chiLagT = ', 'vec3 chiLagRd = ', 'its ripple')
    share = cut(block, 'float chiLagF = ', 'chiLagCol = ', 'its share of sky')
    mixed = cut(block, 'vec3 chiLagCol = ', 'float chiLagT = ', 'its colour') + block[block.index(share) + len(share):].split('outgoingLight = ')[0] + cut(block, 'outgoingLight = ', '}', 'its end')
    if re.search(r'\b(chiLagRd|chiLagCl|uSky)\b', mixed):
        raise ValueError('lagoon-1871.js: its colour asks the sky itself now')
    for k in ('uLagoonMurk', 'uLagoonSilt'):
        mixed = re.sub(rf'\b{k}\b', f"vec3({', '.join(f'{v:.6f}' for v in u[k])})", mixed)
    main = f'''
{where}vec3 chiLagV = V;
float chiLagPx = Px, chiLagDist = Far, uLagoonTime = gmod(T, 3600.0);
{lies}{share}
{{ vec3 chiLagIrr = vec3(1.0), chiLagSky = vec3(0.0), totalSpecular = vec3(0.0), outgoingLight = body;
{mixed} body = outgoingLight; }}
{{ vec3 chiLagIrr = vec3(0.0), chiLagSky = vec3(1.0), totalSpecular = vec3(0.04), outgoingLight = vec3(given);
{mixed} given = outgoingLight.x; }}
tilt = mix(tilt, chiLagN.xz * CALM, chiLagIn);
unseen = mix(unseen, CHOP * dot(chiLagN.xz, chiLagN.xz), chiLagIn);
}}'''
    if left := re.findall(r'\b(?:uLagoon(?!Time)\w+|cameraPosition|vChiWorld\.y|fwidth|mat2|totalDiffuse|diffuseColor)\b', tools + main):
        raise ValueError(f'lagoon-1871.js: a part this does not know: {sorted(set(left))}')
    return tools, main
