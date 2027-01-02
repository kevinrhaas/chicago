"""The waters by the web's own text and by what web_water.py and web_basin.py make of it, at one pixel, for test_unreal_slice.py (T-4675)."""
import math

import web_basin
import web_water
from shader_run_1893 import WORKS, V, compiled, quad

INPUTS = ['At', 'V', 'Px', 'Far', 'Fine', 'Body', 'Sun', 'Rough0', 'T', 'Bed', 'BedSampler']
BODY = (0.0482, 0.0685, 0.0395)      # terrain.js, waterMaterial: 0x3e4a38 as light


class Bed:
    """The bed's picture, one depth all over: 1 is the deepest it holds."""
    def __init__(self, deep):
        self.deep = deep

    def SampleLevel(self, *_):
        return V((self.deep,) * 4)
    at = lambda self, _: V((self.deep,) * 4)


class Water:
    """The basins of 1893, or with `r` of any other year its plain water, whose mirrored ray is the web's own, not bent again."""
    def __init__(self, r=None):
        self.r = r or web_water.read(False, basin={**web_basin.read(), 'box': [4000.0, 11000.0, 1 / 2000, 1 / 2000]})
        code = web_water.code(self.r)
        functions, last = code[code.index('{') + 1:].rsplit('\n};\n', 1)
        self.made = compiled(functions, 'float3 Lie; float Rough, Spec, Metal = 0;' + last.split(' S;', 1)[1].replace('S.seen(', 'seen('), INPUTS if self.r['basin'] else INPUTS[:-2])
        lake = web_water.between(web_water.LAKE.read_text(), 'function waterMaterial() {', '\n}\n', 'terrain.js: the water')
        ray = web_water.between(lake, 'float chiF = ', 'vec4 chiCl = ', 'terrain.js: the mirrored ray').replace('inverseTransformDirection(normal, viewMatrix)', 'Ripple')
        self.web = compiled('', 'vec3 chiV = normalize(cameraPosition - vChiWorld);' + ray + (self.r['basin']['ruffle'] if self.r['basin'] else 'vec3 palR = normalize(chiRd);'), ['vChiWorld', 'cameraPosition', 'uSky', 'Ripple', 'uPalTime'])

    def both(self, at, v, far=60.0, fine=(0.0, 0.0), t=3.0, px=0.02, deep=1.0, sun=(0.3, 0.8, 0.5), body=BODY):
        """(the ray the web meets its palaces with, the sky's share there), (what this surface is: colour, normal, metal, specular)."""
        v, sun = WORKS['normalize'](V(v)), WORKS['normalize'](V(sun))
        places = [[a + b for a, b in zip(at, d)] for d in ((0, 0, 0), (px, 0, 0), (0, 0, px))]
        ripple = WORKS['normalize'](V((fine[0], 1, fine[1])))
        web = quad(self.web, [{'vChiWorld': V(p), 'cameraPosition': V(a + far * b for a, b in zip(at, v)), 'uSky': V((0.6, 0.7, 0.8)), 'Ripple': ripple, 'uPalTime': t} for p in places])[0][1]
        colour, had = quad(self.made, [{'At': V(p), 'V': v, 'Px': px * math.sqrt(2), 'Far': far, 'Fine': V(fine), 'Body': V(body), 'Sun': sun, 'Rough0': 0.17, 'T': t, **({'Bed': Bed(deep), 'BedSampler': None} if self.r['basin'] else {})} for p in places])[0]
        n = had['Lie']
        return (WORKS['normalize'](web['palR']), web['chiF']), (colour, V((n.v[0], n.v[2], n.v[1])), had['Metal'], had['Spec'])


def parts(colour, metal, specular):
    """What Unreal makes of a surface: (what it sends back of the light that enters, what it mirrors seen head-on), a number a colour."""
    return [c * (1 - metal) for c in colour], [0.08 * specular * (1 - metal) + c * metal for c in colour]
