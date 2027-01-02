"""One pixel of the 1893 fair by the web's own shaders and by what web_fair93.py makes of them, for test_unreal_slice.py (T-4675).

shader_cases.mjs gives small pieces of the fair, each corner as the web's shaders read it and as the export writes it.
Here the web's text runs at the three corners and then at a pixel between them, and the HLSL runs at the same pixel
with what Unreal feeds it there (web_fair93.py, `finished`). Both sides put the photographs on a hall, as
fair-photo-1893.js means to; the live page does not today (docs/unreal/TILES.md). What is not held here: the nodes that feed it in the
engine, the real pictures (a smooth one stands in), and the eight or sixteen bits a number has on its way.
"""
import json
import subprocess
from pathlib import Path

import web_fair93 as fair
import web_photos
from shader_run import WORKS, Cloth, Eye, Matrix, V, blend, compiled, each, length, product, quad, three

SIZES = {'vFairFace': 4, 'vFairFinish': 4, 'vFairStaffHall': 1, 'vFairFamily': 1, 'vFairP': 3, 'vFairPN': 3, 'vFairWN': 3, 'vFairPane': 4}
TYPE = {1: 'float', 3: 'vec3', 4: 'vec4'}
CORNER = ('position', 'normal', 'color', 'uv', 'aFairObject', 'aFairCloth', 'aFairFamily', 'aFairPane')
PIXEL = ('vViewPosition', 'vNormal', 'viewMatrix', 'faceDirection', 'uFairFinish', 'uPhotoStrip', 'map', 'vMapUv', 'uPhotoOn', 'sampledDiffuseColor', 'colour_', 'Absolute')
ROUGH = 0.85
unreal, swapped = (lambda v: V(100 * v[i] for i in (0, 2, 1))), (lambda v: V(v[i] for i in (0, 2, 1)))      # x east, y south, z up, and centimetres


def cases():
    done = subprocess.run(['node', str(Path(__file__).with_name('shader_cases.mjs'))], capture_output=True, text=True)
    if done.returncode:
        raise ValueError(done.stderr[-800:])
    return json.loads(done.stdout.strip().splitlines()[-1])


class Pixels:
    """Both programs of every surface, made once."""

    def __init__(self, r=None):
        self.r, self.made = r or fair.read(), {}
        self.project = fair.text(fair.PHOTO.read_text(), 'const project = /* glsl */`', {}, 'fair-photo-1893.js: project') + '\nvFairPane = aFairPane * 0.001;'      # fair-openings-1893.js, paneProject
        self.strip, self.cast = Cloth(web_photos.SLOTS), Cloth()

    def web(self, case, eye, places, seen):
        r, coat, corners = self.r, case['coat'], case['corners']
        photo, on = coat in (None, 'FAIR_HALL'), {coat, 'FAIR_CLOTH_1893', *(['USE_MAP'] if coat == 'FAIR_HALL' else [])} if coat else set()
        gives = [k for k in SIZES if (coat if k in ('vFairFace', 'vFairFinish', 'vFairStaffHall') else photo)]
        key = coat, case['many']
        if key not in self.made:
            settled = lambda k: fair.chosen(r[k], on, fair.OFF, k)
            vertex = (settled('project') if coat else '') + (fair.chosen(self.project, {'USE_INSTANCING'} if case['many'] else set(), ('USE_BATCHING', 'USE_INSTANCING'), 'project') if photo else '')
            head, runs = fair.head_of(r) if photo else ('', '')
            order = [settled(k) for k, yes in (('photo', photo), ('coat', coat), ('photo_relief', photo), ('coat_relief', coat)) if yes]
            sink = f'vec4 diffuseColor = vec4(colour_, 1.0); float roughnessFactor = {ROUGH}, metalnessFactor = 0.0; vec3 normal = normalize(vNormal) * faceDirection;'
            self.made[key] = (compiled('', ''.join(f'{TYPE[SIZES[g]]} {g};' for g in gives) + fair.bare(vertex), [*CORNER, 'instanceMatrix', 'modelMatrix', 'transformed']),
                              compiled(fair.bare((r['coat_head'] if coat else '') + head), sink + runs + '\n'.join(order), [*PIXEL, *gives]))
        vertex, pixel = self.made[key]
        M = case['matrix']
        put, still = Matrix([M[0:3], M[4:7], M[8:11]]), Matrix([(1, 0, 0), (0, 1, 0), (0, 0, 1)])
        for c in corners:
            a = {k: (0 if k in ('aFairObject', 'aFairFamily') else V((0,) * 4)) if v is None else v[0] if len(v) == 1 else V(v) for k, v in c['web'].items()}
            _, had = vertex(slope=None, instanceMatrix=put, modelMatrix=still if case['many'] else put, transformed=a['position'], **a)
            c['between'] = {g: list(had[g]) if isinstance(had[g], V) else [had[g]] for g in gives}
        lanes, turned = [], lambda v: product(eye.view, V(v))
        for w in places:
            away = [a - b for a, b in zip(blend(corners, 'P', 'tile', w), eye.at)]
            between = {g: blend(corners, g, 'between', w) for g in gives}
            lanes.append({**{g: V(v) if len(v) > 1 else v[0] for g, v in between.items()}, 'vViewPosition': turned([-x for x in away]), 'vNormal': turned(blend(corners, 'N', 'tile', w)), 'viewMatrix': eye.view,
                          'faceDirection': 1.0, 'uFairFinish': self.cast, 'uPhotoStrip': self.strip, 'map': self.cast, 'vMapUv': V(blend(corners, 'uv', 'web', w)), 'uPhotoOn': 1.0,
                          'sampledDiffuseColor': V((seen, seen, seen, 1)), 'colour_': V(x / 65535 for x in blend(corners, 'C', 'tile', w)[:3]), 'Absolute': V((0, 0))})
        had = quad(pixel, lanes)[0][1]
        return had['diffuseColor'].part('rgb'), eye.town(had['normal']), had['roughnessFactor'], had['metalnessFactor']

    def here(self, case, eye, places, seen):
        coat, corners, M = case['coat'], case['corners'], case['matrix']
        mode = coat and coat[5:].lower()
        kind = fair.COATS[mode] if coat else fair.PHOTOGRAPHED
        if kind not in self.made:
            code = fair.code(self.r, kind)
            functions, last = code[code.index('{') + 1:].rsplit('\n};\n', 1)
            self.made[kind] = compiled(functions, 'float3 Lie; float Rough, Metal;' + last.split(' S;', 1)[1].replace('S.seen(', 'seen('), [x.split()[-1] for x in fair.INPUTS.split(',')])
        said = fair.numbers_of(f'fair_coat_{mode}_0' if coat else 'fair_photo_0', case['record'])
        columns, lanes, vectors = [V(M[i:i + 3]) for i in (0, 4, 8)], [], said['vectors']
        for w in places:
            of = lambda k: blend(corners, k, 'tile', w)
            P, C = of('P'), V(x / 65535 for x in of('C'))
            off = [a - b for a, b in zip(P, M[12:15])]
            lanes.append({'Colour': C.part('rgb'), 'Corner': C, 'Seen': V((seen,) * 3), 'UV': V(of('UV')), 'Told': V(of('UV1')), 'More': V(of('UV2') + of('UV3')),
                          'Rel': unreal((P[0] - fair.ANCHOR[0], P[1], P[2] - fair.ANCHOR[1])), 'Near': unreal([a - b for a, b in zip(P, eye.at)]), 'N': swapped(of('N')), 'Side': 1.0,
                          'Inst': unreal([sum(a * b for a, b in zip(c, off)) / length(c) ** 2 for c in columns]), 'Size': swapped([length(c) for c in columns]), 'Placed': said['scalars'].get('Placed', 0.0),
                          'Framed': V(a - b for a, b in zip(unreal(P), vectors.get('Origin', (0, 0, 0)))), **{f'R{i}': V(vectors.get(f'Turn{i}', [float(i == k) for k in range(3)])) for i in range(3)},
                          'Atlas': V(vectors.get('Atlas', (1, 1))[:2]), 'OffsetScale': V((0, 0, 1, 1)), 'Rough0': ROUGH, 'Metal0': 0.0, 'Strip': self.strip, 'StripSampler': None, 'Cast': self.cast, 'CastSampler': None})
        colour, had = quad(self.made[kind], lanes)[0]
        return colour, swapped(list(had['Lie'])), had['Rough'], had['Metal']

    def both(self, case, w=(0.313, 0.427, 0.26), seen=1.0):
        """(colour, how it lies, how rough, how much of a metal) of one pixel by the web and here, both in the web's axes."""
        corners, M = case['corners'], case['matrix']
        for c in corners:      # where a corner stands in the town: the export's own word has 32 bits, a millimetre there, and the finest grain is finer
            exact = [sum(M[4 * k + i] * v for k, v in enumerate((*c['web']['position'], 1))) for i in range(3)]
            if max(abs(a - b) for a, b in zip(exact, c['tile']['P'])) > 0.002:
                raise ValueError('the export puts a corner elsewhere')
            c['tile']['P'] = exact
        middle, out = (V(blend(corners, k, 'tile', (1 / 3, 1 / 3, 1 / 3))) for k in 'PN')
        eye = Eye(each(lambda p, n, k: p + 4 * n + k, middle, out, V((1.5, 1.1, 0.9))), middle)
        places = three(w, 2e-4)
        return self.web(case, eye, places, seen), self.here(case, eye, places, seen)
