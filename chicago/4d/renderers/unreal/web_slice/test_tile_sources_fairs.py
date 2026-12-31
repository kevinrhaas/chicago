"""Hold tile_sources_fairs.py to its rules on a made-up block: python3 test_tile_sources_fairs.py (one second)."""
import base64, collections, json, os, struct, sys, tempfile
import numpy as np
import tile_sources_fairs as F
from tile_sources import inside

bad = []


def ok(name, yes, more=''):
    print(f"{'ok   ' if yes else 'FAIL '} {name}{f'  ({more})' if more != '' else ''}")
    bad.extend([] if yes else [name])


def slab(e0, n0, e1, n1, y):
    """A flat roof in tile-local metres (tile 200 m, x east, z south), as the exporter writes it."""
    a, b, c, d = [e0, y, -n0], [e1, y, -n0], [e1, y, -n1], [e0, y, -n1]
    return [[a, b, c], [a, c, d]]


class Check:
    def __init__(self, partial=False, keys=('e0_n0', 'e1_n0')):
        self.t = type('T', (), {'m': {'grid': {'tile_m': 200.0}, 'partial': partial, 'tiles': {k: {} for k in keys}}, 'root': ''})()
        self.rows = []

    def row(self, layer, what, source, tiles, why=None):
        self.rows.append({'what': what, 'missing': source - tiles - sum((why or {}).values()), 'n': source, 'why': dict(why or {})})


# Town metres: the ground at 2 m, a 9 m house over the line between two tiles, a street 1 cm over the ground.
town = {'e0_n0': {'terrain': slab(0, 0, 200, 200, 2), 'context': slab(190, 20, 206, 30, 11) + slab(20, 100, 180, 106, 2.01)},
        'e1_n0': {'terrain': slab(200, 0, 400, 200, 2), 'context': []}}


def parts(root, key, want):
    i = int(key[1])
    for layer, t in town[key].items():
        if want(layer, 'm') and t:
            yield layer, 'm', np.array(t, float) - np.array([(i + .5) * 200, 0, -100])


def sq(e0, n0, e1, n1):
    return [[e0, n0], [e1, n0], [e1, n1], [e0, n1]]


def run(records, own=(), drawn=(), **k):
    c = Check(**k)
    F.stands(c, F.Roofs(c, parts), 'x', records, lambda r: r['h'], inside, own, drawn=drawn)
    return c.rows[0]


house = {'id': 'a', 'pts': sq(190, 20, 206, 30), 'h': 9}
ok('a house over the line between two tiles is found', run([house])['missing'] == 0)
ok('a house 30 m from its record is not', run([dict(house, pts=sq(220, 20, 236, 30))])['missing'] == 1)
ok('nor one of half its height', run([dict(house, h=18)])['missing'] == 1)
ok('nor half a house', run([dict(house, pts=sq(190, 20, 222, 30))])['missing'] == 1)
r = run([dict(house, pts=sq(220, 20, 236, 30))], own=[sq(215, 15, 240, 35)])
ok('a building with a model on the spot is a named reason', r['missing'] == 0 and sum(r['why'].values()) == 1)
ok('a partial export is not asked for what stands outside it', run([house], partial=True, keys=('e0_n0',))['n'] == 0)


def line(pts):
    c = Check()
    F.along(c, F.Roofs(c, parts), 'x', [('s', pts)], 1)
    return c.rows[0]['missing']


ok('a street laid all along its line is found', line([[25, 103], [175, 103]]) == 0)
ok('a street that stops short is not', line([[25, 103], [250, 103]]) == 1)
ok('a line under a house only is not a street', line([[191, 25], [205, 25]]) == 1)

c = Check()
F.over_ground(c, F.Roofs(c, parts), 'x', [('s', [[25, 103], [175, 103]])])
ok('a street a centimetre over the ground is over it', c.rows[0]['missing'] == 0 and c.rows[0]['n'] == 19, c.rows[0]['n'])
town['e0_n0']['context'] += slab(20, 60, 180, 66, 1.95)
c = Check()
F.over_ground(c, F.Roofs(c, parts), 'x', [('s', [[25, 63], [175, 63]])])
ok('one 5 cm under it is not', c.rows[0]['missing'] == 19, c.rows[0]['missing'])


def written(rows):
    """An export with one placed piece: a lid 1 m square at a height of 1, drawn as often as `rows` says."""
    root = tempfile.mkdtemp()
    os.makedirs(os.path.join(root, 'tiles', 'e0_n0')), os.makedirs(os.path.join(root, 'prototypes'))
    json.dump({'instances': [{'layer': 'context', 'prototype': 'lid', 'rows': rows}], 'structures': []}, open(os.path.join(root, 'tiles', 'e0_n0', 'instances.json'), 'w'))
    p = np.array(slab(-.5, -.5, .5, .5, 1), '<f4').reshape(-1, 3).tobytes()
    q = np.arange(6, dtype='<u4').tobytes()
    g = json.dumps({'nodes': [{'name': 'lid_L0', 'mesh': 0}], 'meshes': [{'primitives': [{'attributes': {'POSITION': 0}, 'indices': 1}]}],
                    'accessors': [{'bufferView': 0, 'componentType': 5126, 'count': 6}, {'bufferView': 1, 'componentType': 5125, 'count': 6}],
                    'bufferViews': [{'byteOffset': 0, 'byteLength': 72}, {'byteOffset': 72, 'byteLength': 24}]}).encode()
    g += b' ' * (-len(g) % 4)
    with open(os.path.join(root, 'prototypes', 'lid.glb'), 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(g) + 96) + struct.pack('<I4s', len(g), b'JSON') + g + struct.pack('<I4s', 96, b'BIN\0') + p + q)
    return root


# A mass 30 m wide, 10 deep and 40 high at e 50, n 50 of the first tile, turned a quarter; and a lamp beside it.
c = Check()
c.t.root = written([[-50, 2, 50, 0, .70710678, 0, .70710678, 30, 40, 10], [0, 2, 50, 0, 0, 0, 1, .3, 4, .3]])
roofs = F.Roofs(c, parts)
ok('a mass placed by a list roofs its middle at its own height', abs((roofs.rise(50, 50) or 0) - 40) < 1e-3, roofs.rise(50, 50))
ok('it is turned with its row', roofs.rise(50, 63) is not None and roofs.rise(63, 50) is None)
ok('a lamp roofs nothing', roofs.rise(100, 50) is None)
ok('a hall that does not reach its height is passed only if the web was found to draw it whole',
   run([dict(house, id='a:0', h=18)])['missing'] == 1 and run([dict(house, id='a:0', h=18)], drawn={'a'})['missing'] == 0)
# A corner is looked for within a centimetre, and one that is not there is not found.
roofs = F.Roofs(Check(), parts)
cm = lambda *p: base64.b64encode(np.array(p, '<i4').tobytes()).decode()
ok('corners of the house are found, a centimetre off as well', roofs.whole(cm([19000, 1100, -2000], [20601, 1099, -3000])) == (2, 2))
ok('a corner 3 cm off is not', roofs.whole(cm([19000, 1100, -2000], [20603, 1100, -3000])) == (2, 1))
town['e1_n0']['context'] = slab(280, 80, 320, 120, 3)
roofs = F.Roofs(Check(), parts)
ok('a ramp is found at its own height, not a metre off', F.ramp(roofs, [[280, 100], [320, 100], [320, 110]], 3) and not F.ramp(roofs, [[280, 100], [320, 100], [320, 110]], 4))
ok('a raised track is looked for at its height', roofs.low(300, 100, .5, 1.0) and not roofs.low(300, 100, .5, 5.0))
ok('a gondola a metre off her route is on it, one past its end is not', F.off_line([5, 1], [0, 0], [10, 0]) == 1 and F.off_line([13, 0], [0, 0], [10, 0]) == 3)
c = Check()
c.t.m['prototypes'] = {}
F.opened(c, F.Roofs(c, parts))
ok('a surface of the town lies open', c.rows[0] == {'what': 'surfaces and placed shapes, none folded flat', 'missing': 0, 'n': 1, 'why': {}})
town['e0_n0']['context'] += [[[5, 9, -5]] * 3] * 9
F.opened(c, F.Roofs(c, parts))
ok('one most of whose triangles lie on their staff does not pass', c.rows[1]['missing'] == 1 and c.rows[1]['first_missing'] == ['m: 9 of 17 triangles'], c.rows[1]['first_missing'])
# Two houses of the South Side: the seed from the place, the unit from the depth in lots of 7.6 m.
homes = [{'e': 50.5, 'n': 40.25, 'w': 8, 'd': 19, 'height_m': 10, 'style': 1}, {'e': 90.0, 'n': 40.0, 'w': 8, 'd': 12, 'height_m': 10, 'style': 0}]
def painted(seeds, units, at=homes):
    return lambda root, key, t: [np.array([[m['e'] + 4, m['n'] - 5, np.floor(np.float32(s) * 16777216.0), u]] * 24) for m, s, u in zip(at, seeds, units)] if key == 'e0_n0' else []
def seen(*a, **k):
    c = Check()
    F.fronts(c, F.Roofs(c, parts), homes, 7.6, painted(*a, **k))
    return [r['missing'] for r in c.rows]
right = [(50.5 * .731 + 40.25 * .377) % 1, (90 * .731 + 40 * .377) % 1]
ok('each house carries its own seed and unit', seen(right, [19 / 3, 0]) == [0, 0], seen(right, [19 / 3, 0]))
ok('two houses with their seeds exchanged do not pass', seen(right[::-1], [19 / 3, 0]) == [2, 48])
ok('nor a unit of the wrong width', seen(right, [7.6, 0]) == [1, 24])
ok('nor an export without them', seen([], []) == [2, 0])
# Two pots of 1933: one a clay pot, one a bowl on a pedestal.
def planted(*laid):
    c = Check()
    c.t.inst = {('context', f'context fair:furnishing:{k}'): np.array(at, float) for k, at in laid}
    F.gardens(c, F.Roofs(c, parts), {'planter:clay': [[50, 40]], 'planter:bowl': [[90, 40]]})
    return [r['missing'] for r in c.rows]
clay, bowl = ('planter:clay', [[50, 40, 0]]), ('planter:bowl', [[90, 40, 0]])
ok('a garden with each pot once passes', planted(clay, bowl) == [0, 0], planted(clay, bowl))
ok('a pot with its far shape in the same place does not', planted(clay, bowl, ('planter', [[50, 40, 0]])) == [0, 1])
ok('nor a pot in its far shape alone', planted(bowl, ('planter', [[50, 40, 0]])) == [1, 1])
ok('nor the same shape twice in one place', planted(('planter:clay', [[50, 40, 0]] * 2), bowl) == [0, 1])
# A clay pot of 8 triangles with 4 of petals, in a town that has one, its flower red.
red, web_pots = [.8, .1, .2], {'planter:clay': [[50, 40, .8, .1, .2]]}
def in_flower(cuts):
    c = Check()
    F.petals(c, F.Roofs(c, parts), web_pots, {'planter:clay': {'0.000': 8, '1.000': 3, '0.940': 1}}, {'planter:clay': cuts})
    return [r['missing'] for r in c.rows]
petal = [1 - .97 + .97 * v for v in red]
ok('red petals over a clay pot pass', in_flower({0: [8, [[50, 40, 1, 1, 1]]], .97: [4, [[50, 40, *petal]]]}) == [0, 0])
ok('a pot red all over does not', in_flower({0: [12, [[50, 40, *red]]]}) == [12, 2], in_flower({0: [12, [[50, 40, *red]]]}))
ok('nor petals of the wrong red', in_flower({0: [8, [[50, 40, 1, 1, 1]]], .97: [4, [[50, 40, *red]]]}) == [0, 1])
ok('nor a cut that took a part of the pot along', in_flower({0: [7, [[50, 40, 1, 1, 1]]], .97: [5, [[50, 40, *petal]]]}) == [12, 0])
print(f'{len(bad)} FAILED' if bad else 'all passed')
sys.exit(bool(bad))
