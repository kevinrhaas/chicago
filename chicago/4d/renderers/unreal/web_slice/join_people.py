#!/usr/bin/env python3
"""Join each exported web person into one skinned mesh with three surfaces, for Unreal's instancing.

    python3 join_people.py --figures <slice>/figures --out <new dir> [--assets ../../../assets/humans/web]
    python3 join_people.py --figures <export>/life/dresses --out <new dir>        each dress once (life_export.mjs)

The web's exporter writes a person as 11 to 18 separate meshes, some weighted to 56 bones and some to 72.
The engine's Instanced Skinned Mesh component draws one mesh for each dress, so here they become one:

  skin   the body, with its own picture (it is lit as skin);
  cloth  every garment, shoe, button and eye: one picture that holds the garments' own pictures and a flat
         square for each plain colour, and a second one for how rough each is, and which are metal;
  hair   the hair cap and the hair strips, in one picture with holes.

Every vertex keeps its place, normal and weights; only the picture coordinates of what moved into a shared picture
change. Face shapes (morph targets) are left out: the component cannot play them.

**Whose garment a vertex is** stands in a second set of picture coordinates, so that each person can have their own colours
(people_assets.py): u = (number + 0.5) / 16, the number being 1, 2, 3 ... in the order of `garments` in people.json, and 0
for what nobody has in a colour of their own (the body, the hair, the eyes). It is a picture coordinate and not a vertex
colour because Interchange drops those. The hair's picture holds its shades as shares of the hair's own colour, and that
colour is the material's factor: in the file it looks as it did, and another colour can take its place.

Farther off the web draws the same dress from <dress>.lod2.glb and .lod3.glb. They are joined the same way, in this
person's colours, as <person>.lod1.glb and .lod2.glb. They have no hair strips. The page tailors every level in the browser
(a waistcoat is cut anew there, 2027-01), so a dress brings its own two beside it, figure_<dress>.lod2.glb and .lod3.glb, as
the page had them; only a single person from export_web_slice.mjs is joined with the levels in --assets, as they were made.
"""
import argparse
import io
import json
import struct
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parents[2] / 'assets/humans/web'
DECODER = HERE.parents[1] / 'web/vendor/three-0.185.1/addons/libs/meshopt_decoder.module.js'
TYPES = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
CLIPS = ('recorded', 'walk')          # of a person from export_web_slice.mjs
DRESS_CLIPS = ('stand', 'talk', 'walk')   # of a dress from life_export.mjs, whose file is figure_<dress>.glb
SURFACES = ('skin', 'cloth', 'hair')
GARMENT = ('garment_', 'footwear_', 'headwear_', 'accessory_')     # a material a person can have in a colour of their own
GARMENTS = 9              # the most a dress may have of them: each takes three of a person's numbers in the engine
FLAT = 32                 # pixels to a side of a plain colour's square
CLOTH = (1024, 512)
HAIR_FLAT = 64            # the hair strips' own square, at the picture's top left corner

# EXT_meshopt_compression: each packed buffer view is unpacked with the web's own decoder.
UNPACK = """
import { readFileSync, writeFileSync } from 'node:fs';
const [decoder, from, to] = process.argv.slice(1);
const { MeshoptDecoder } = await import(decoder);
await MeshoptDecoder.ready;
const d = readFileSync(from), n = d.readUInt32LE(12), j = JSON.parse(d.subarray(20, 20 + n)), bin = d.subarray(28 + n);
const parts = []; let at = 0;
for (const v of j.bufferViews) {
  const e = v.extensions?.EXT_meshopt_compression; let out;
  if (e) { out = new Uint8Array(e.count * e.byteStride);
    MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(e.byteOffset ?? 0, (e.byteOffset ?? 0) + e.byteLength), e.mode, e.filter); }
  else out = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength);
  v.byteOffset = at; v.buffer = 0; v.byteLength = out.length; delete v.extensions; parts.push(out);
  const pad = (4 - out.length % 4) % 4; if (pad) parts.push(new Uint8Array(pad)); at += out.length + pad;
}
const all = Buffer.concat(parts); j.buffers = [{ byteLength: all.length }];
let s = Buffer.from(JSON.stringify(j)); s = Buffer.concat([s, Buffer.alloc((4 - s.length % 4) % 4, 32)]);
const h = Buffer.alloc(20); h.writeUInt32LE(0x46546C67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + s.length + all.length, 8); h.writeUInt32LE(s.length, 12); h.writeUInt32LE(0x4E4F534A, 16);
const b = Buffer.alloc(8); b.writeUInt32LE(all.length, 0); b.writeUInt32LE(0x004E4942, 4);
writeFileSync(to, Buffer.concat([h, s, b, all]));
"""


class Glb:
    def __init__(self, path):
        d = Path(path).read_bytes()
        if b'EXT_meshopt_compression' in d[:400000]:
            with tempfile.TemporaryDirectory() as tmp:
                plain = Path(tmp) / 'plain.glb'
                subprocess.run(['node', '--input-type=module', '-e', UNPACK, str(DECODER), str(path), str(plain)], check=True)
                d = plain.read_bytes()
        n = struct.unpack('<I', d[12:16])[0]
        self.j, self.b = json.loads(d[20:20 + n]), d[28 + n:]

    def raw(self, i):
        a = self.j['accessors'][i]
        v, width, kind = self.j['bufferViews'][a['bufferView']], WIDTH[a['type']], np.dtype('<' + TYPES[a['componentType']])
        at, step = v.get('byteOffset', 0) + a.get('byteOffset', 0), v.get('byteStride') or kind.itemsize * width
        rows = np.frombuffer(self.b, np.uint8, offset=at, count=step * (a['count'] - 1) + kind.itemsize * width)
        rows = np.lib.stride_tricks.as_strided(rows, (a['count'], kind.itemsize * width), (step, 1)).copy()
        return rows.view(kind).reshape(a['count'], width), a

    def real(self, i):
        x, a = self.raw(i)
        if a.get('normalized'):
            return np.maximum(x / np.float64(np.iinfo(x.dtype).max), -1)
        return x.astype(np.float64)

    def picture(self, texture):
        v = self.j['bufferViews'][self.j['images'][self.j['textures'][texture]['source']]['bufferView']]
        return Image.open(io.BytesIO(self.b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]))


def linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def painted(picture, factor):
    """The picture with the material's own colour already in it. The colour can be far over 1 where the picture is dark."""
    p = np.asarray(picture.convert('RGBA'), np.float64) / 255
    p[..., :3] = srgb(linear(p[..., :3]) * np.array(factor[:3]))
    return Image.fromarray(np.round(p * 255).astype(np.uint8))


def surface_of(name):
    return 'skin' if name == 'skin' else 'hair' if name.startswith('hair') else 'cloth'


def garments(g):
    """The garments of a figure's file in the order of their numbers: the first is 1."""
    names = list(dict.fromkeys(m['name'] for m in g.j['materials'] if m['name'].startswith(GARMENT)))
    if len(names) > GARMENTS:
        raise ValueError(f'{len(names)} garments, and there is room for {GARMENTS}')
    return names


class Look:
    """One person's three surfaces: their pictures, and where each of the web's materials sits in them."""

    def __init__(self, g):
        self.seat, self.pictures, self.metal = {}, {}, False
        self.garments = garments(g)
        cloth, rough = Image.new('RGBA', CLOTH, (128, 128, 128, 255)), Image.new('RGB', CLOTH, (255, 255, 0))
        x, flat, strips = 0, 0, None
        for m in g.j['materials']:
            name, pbr = m['name'], m['pbrMetallicRoughness']
            factor, map_ = pbr.get('baseColorFactor', [1, 1, 1, 1]), pbr.get('baseColorTexture')
            if name in self.seat:
                continue
            kind, r, metal = surface_of(name), round(pbr['roughnessFactor'] * 255), round(pbr.get('metallicFactor', 1) * 255)
            if 'normalTexture' in m or 'metallicRoughnessTexture' in pbr or metal and (kind != 'cloth' or map_):
                raise ValueError(f'{name}: this has a map or a shine that joining would lose')
            self.metal |= metal > 0
            if kind == 'hair' and map_:
                self.cap = name, g.picture(map_['index']).convert('RGBA'), factor[:3]
                self.cut, self.seat[name] = m['alphaCutoff'], (0, 0, 1, 1)
                continue
            own = painted(g.picture(map_['index']), factor) if map_ else None
            if kind == 'skin':
                self.pictures['skin'], self.seat[name] = own.convert('RGB'), (0, 0, 1, 1)
            elif kind == 'cloth' and own:
                own = own.convert('RGB').resize((min(own.width, 512), min(own.height, 448)), Image.LANCZOS)
                if x + own.width > CLOTH[0]:
                    raise ValueError(f'{name}: no room left in the shared picture')
                cloth.paste(own, (x, 0))
                rough.paste((255, r, 0), (x, 0, x + own.width, own.height))
                # half a pixel in, so that the picture's edge never draws from its neighbour
                self.seat[name] = ((x + .5) / CLOTH[0], .5 / CLOTH[1], (own.width - 1) / CLOTH[0], (own.height - 1) / CLOTH[1])
                x += own.width
            elif kind == 'cloth':
                at = (flat * FLAT, CLOTH[1] - FLAT)
                flat += 1
                colour = tuple(int(v) for v in np.round(srgb(np.array(factor[:3])) * 255))
                for picture, fill in ((cloth, colour + (255,)), (rough, (255, r, metal))):
                    picture.paste(fill, (*at, at[0] + FLAT, at[1] + FLAT))
                self.seat[name] = ((at[0] + FLAT / 2) / CLOTH[0], (at[1] + FLAT / 2) / CLOTH[1], 0, 0)
            else:
                strips = name, factor
        # The strips have the hair's own colour; the cap has it lighter and darker from place to place.
        name, cap, factor = self.cap
        self.hair = np.array(strips[1][:3] if strips else factor)
        shade = linear(np.asarray(cap, np.float64)[..., :3] / 255) * np.array(factor) / self.hair
        self.gain = max(1., float(np.percentile(shade[np.asarray(cap)[..., 3] > 127], 99.9)))      # the lightest place of the cap is white in the picture, but for a few stray pixels
        hair = painted(cap, np.array(factor) / self.hair / self.gain)
        if strips:
            if np.asarray(hair)[:HAIR_FLAT, :HAIR_FLAT, 3].max():
                raise ValueError('the corner kept for the hair strips is not empty')
            hair.paste((int(round(float(srgb(np.array(1 / self.gain))) * 255)),) * 3 + (255,), (0, 0, HAIR_FLAT, HAIR_FLAT))
            self.seat[strips[0]] = (HAIR_FLAT / 2 / hair.width, HAIR_FLAT / 2 / hair.height, 0, 0)
        self.pictures['hair'] = hair
        self.pictures['cloth'], self.pictures['cloth_rough'] = cloth.convert('RGB'), rough

    def place(self, name, uv, count):
        x, y, w, h = self.seat[name]
        return np.full((count, 2), (x, y)) if not w else np.array((x, y)) + np.clip(uv, 0, 1) * (w, h)

    def number(self, name):
        return self.garments.index(name) + 1 if name in self.garments else 0


def joined(source, skeleton, look):
    """All of `source`'s parts on `skeleton`'s bones, grouped by surface."""
    g, bones = skeleton
    whole = {name: k for k, name in enumerate(bones)}
    inverse = {}
    for s in g.j['skins']:
        for k, m in zip(s['joints'], g.real(s['inverseBindMatrices'])):
            inverse[g.j['nodes'][k]['name']] = m.reshape(4, 4).T
    out = {s: {'v': [], 'n': [], 'uv': [], 'whose': [], 'j': [], 'w': [], 'i': [], 'at': 0} for s in SURFACES}
    for node in source.j['nodes']:
        if 'mesh' not in node:
            continue
        skin = source.j['skins'][node['skin']]
        names = [source.j['nodes'][k]['name'] for k in skin['joints']]
        # The exporter writes a person standing at rest, the dress files have the arms held out; the packed files also keep
        # their vertices in whole numbers and put the scale back in the bones' matrices. One mesh has one rest pose, so each
        # vertex goes through its own bones from theirs to the person's.
        back = np.array([np.linalg.inv(inverse[b]) @ m.reshape(4, 4).T for b, m in zip(names, source.real(skin['inverseBindMatrices']))])
        for p in source.j['meshes'][node['mesh']]['primitives']:
            at, name = p['attributes'], source.j['materials'][p['material']]['name']
            o = out[surface_of(name)]
            v, n = source.real(at['POSITION']), source.real(at['NORMAL'])
            own, w = source.raw(at['JOINTS_0'])[0].astype(int), source.real(at['WEIGHTS_0'])
            bone, w = np.array([whole[x] for x in names])[own], w / w.sum(1, keepdims=True)
            move = np.einsum('vk,vkab->vab', w, back[own])
            v, n = np.einsum('vab,vb->va', move[:, :3, :3], v) + move[:, :3, 3], np.einsum('vab,va->vb', np.linalg.inv(move[:, :3, :3]), n)
            o['v'].append(v)
            o['n'].append(n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9))
            o['uv'].append(look.place(name, source.real(at['TEXCOORD_0']) if 'TEXCOORD_0' in at else None, len(v)))
            o['whose'].append(np.full((len(v), 2), ((look.number(name) + .5) / 16, .5)))
            o['j'].append(np.where(w > 0, bone, 0))
            o['w'].append(w)
            o['i'].append(source.raw(p['indices'])[0].reshape(-1).astype(np.int64) + o['at'])
            o['at'] += len(v)
    return {s: {k: np.concatenate(x) for k, x in o.items() if k != 'at'} for s, o in out.items()}


class Writer:
    def __init__(self):
        self.views, self.accessors, self.parts, self.at = [], [], [], 0

    def view(self, data):
        data = bytes(data) + b'\0' * (-len(data) % 4)
        self.views.append({'buffer': 0, 'byteOffset': self.at, 'byteLength': len(data)})
        self.parts.append(data)
        self.at += len(data)
        return len(self.views) - 1

    def add(self, x, type_, kind, ends=False, **more):
        x = np.ascontiguousarray(x, '<' + kind)
        a = {'bufferView': self.view(x.tobytes()), 'componentType': next(k for k, v in TYPES.items() if v == kind),
             'count': len(x), 'type': type_, **more}
        if ends:
            a['min'], a['max'] = ([float(v) for v in np.atleast_1d(f(x, axis=0))] for f in (np.min, np.max))
        self.accessors.append(a)
        return len(self.accessors) - 1


def write(path, name, g, bones, shape, look, clips):
    w, keep = Writer(), {}
    nodes = [n for n in g.j['nodes']]
    order = [i for i, n in enumerate(nodes) if 'mesh' not in n]
    keep = {old: new for new, old in enumerate(order)}
    out = [{k: v for k, v in nodes[i].items() if k not in ('extras', 'skin')} for i in order]
    for n in out:
        if 'children' in n:
            n['children'] = [keep[c] for c in n['children'] if c in keep]
    named = {n['name']: i for i, n in enumerate(out)}
    inverse = {}
    for s in g.j['skins']:
        for k, m in zip(s['joints'], g.real(s['inverseBindMatrices'])):
            inverse[nodes[k]['name']] = m
    images = [{'name': f'{name}_{k}', 'mimeType': 'image/png', 'bufferView': None} for k in ('skin', 'cloth', 'cloth_rough', 'hair')]
    for im, k in zip(images, ('skin', 'cloth', 'cloth_rough', 'hair')):
        f = io.BytesIO()
        look.pictures[k].save(f, 'PNG')
        im['bufferView'] = w.view(f.getvalue())
    tex = lambda i: {'index': i}
    materials = [{'name': 'skin', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': tex(0), 'metallicFactor': 0, 'roughnessFactor': .68}},
                 {'name': 'cloth', 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': tex(1), 'metallicRoughnessTexture': tex(2), 'metallicFactor': int(look.metal)}},
                 {'name': 'hair', 'doubleSided': True, 'alphaMode': 'MASK', 'alphaCutoff': look.cut,
                  'pbrMetallicRoughness': {'baseColorTexture': tex(3), 'baseColorFactor': [*(look.hair * look.gain).tolist(), 1], 'metallicFactor': 0, 'roughnessFactor': .65}}]
    primitives = []
    for k, s in enumerate(SURFACES):
        o = shape[s]
        weights = np.round(o['w'] * 255).astype(int)
        weights[np.arange(len(weights)), weights.argmax(1)] += 255 - weights.sum(1)
        primitives.append({'material': k, 'indices': w.add(o['i'], 'SCALAR', 'u4'), 'attributes': {
            'POSITION': w.add(o['v'], 'VEC3', 'f4', True), 'NORMAL': w.add(o['n'], 'VEC3', 'f4'), 'TEXCOORD_0': w.add(o['uv'], 'VEC2', 'f4'), 'TEXCOORD_1': w.add(o['whose'], 'VEC2', 'f4'),
            'JOINTS_0': w.add(o['j'], 'VEC4', 'u1'), 'WEIGHTS_0': w.add(weights, 'VEC4', 'u1', normalized=True)}})
    skin = {'joints': [named[b] for b in bones], 'skeleton': named[bones[0]],
            'inverseBindMatrices': w.add(np.array([inverse[b] for b in bones]), 'MAT4', 'f4')}
    out[0]['children'] = out[0].get('children', []) + [len(out)]
    out.append({'name': name, 'mesh': 0, 'skin': 0})
    doc = {'asset': {'version': '2.0', 'generator': 'chicago4d join_people'}, 'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': out,
           'meshes': [{'name': name, 'primitives': primitives}], 'skins': [skin], 'materials': materials, 'images': images,
           'samplers': [{'magFilter': 9729, 'minFilter': 9987}], 'textures': [{'source': i, 'sampler': 0} for i in range(4)]}
    for clip in clips:
        a = next(x for x in g.j['animations'] if x['name'] == clip)
        made = {'name': f'{name}_{clip}', 'samplers': [], 'channels': []}
        times = {}
        for c in a['channels']:
            if c['target']['node'] not in keep:
                continue
            s = a['samplers'][c['sampler']]
            if s['input'] not in times:
                times[s['input']] = w.add(g.real(s['input']), 'SCALAR', 'f4', True)
            values = g.real(s['output'])
            made['samplers'].append({'input': times[s['input']], 'interpolation': s.get('interpolation', 'LINEAR'),
                                     'output': w.add(values, 'VEC4' if values.shape[1] == 4 else 'VEC3', 'f4')})
            made['channels'].append({'sampler': len(made['samplers']) - 1, 'target': {'node': keep[c['target']['node']], 'path': c['target']['path']}})
        doc.setdefault('animations', []).append(made)
    doc.update(bufferViews=w.views, accessors=w.accessors, buffers=[{'byteLength': w.at}])
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    body = b''.join(w.parts)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(body)) + struct.pack('<I4s', len(text), b'JSON') + text
                     + struct.pack('<I4s', len(body), b'BIN\0') + body)


def sources(figure, assets):
    """The name a figure's file gets here, and the files it is joined from: itself, and its dress's two farther levels."""
    name = Path(figure).stem.replace('figure_hi_inside_', 'person_').replace('figure_', 'dress_')
    dress = Glb(figure).j['nodes'][1]['extras']['chicago4d_human']['asset_id']
    own = name.startswith('dress_')
    return name, dress, [Path(figure), *(Path(figure).with_suffix(f'.lod{k}.glb') if own else Path(assets) / f'{dress}.lod{k}.glb' for k in (2, 3))]


def join(figure, out, assets):
    """One figure: writes <name>.glb, .lod1.glb and .lod2.glb into `out`, and says what is in them."""
    name, dress, files = sources(figure, assets)
    g = Glb(files[0])
    clips = DRESS_CLIPS if name.startswith('dress_') else CLIPS
    if missing := set(clips) - {x['name'] for x in g.j.get('animations', [])}:
        raise ValueError(f'{name}: it has no movement called {", ".join(sorted(missing))}')
    bones = [g.j['nodes'][k]['name'] for k in max((s['joints'] for s in g.j['skins']), key=len)]
    lost = {g.j['nodes'][k]['name'] for s in g.j['skins'] for k in s['joints']} - set(bones)
    if lost:
        raise ValueError(f'{name}: bones outside its largest set: {sorted(lost)}')
    look = Look(g)
    said = {'person': name, 'dress': dress, 'bones': len(bones), 'parts_before': sum('mesh' in n for n in g.j['nodes']), 'clips': list(clips),
            'garments': look.garments, 'hair': look.hair.round(6).tolist(), 'hair_gain': round(look.gain, 6), 'levels': []}
    for level, source in enumerate((g, *map(Glb, files[1:]))):
        shape = joined(source, (g, bones), look)
        file = Path(out) / (f'{name}.glb' if not level else f'{name}.lod{level}.glb')
        write(file, name, g, bones, shape, look, clips if not level else ())
        v = np.concatenate([o['v'] for o in shape.values()])
        said['levels'].append({'file': file.name, 'triangles': {s: len(o['i']) // 3 for s, o in shape.items()}, 'vertices': len(v),
                               'low': v.min(0).round(3).tolist(), 'high': v.max(0).round(3).tolist()})
    return said


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--figures', type=Path, required=True)
    p.add_argument('--out', type=Path, required=True)
    p.add_argument('--assets', type=Path, default=ASSETS)
    a = p.parse_args()
    a.out.mkdir(parents=True)
    report = []
    for f in sorted(f for f in a.figures.glob('*.glb') if '.lod' not in f.name):
        report.append(join(f, a.out, a.assets))
        print(json.dumps(report[-1]), flush=True)
    (a.out / 'people.json').write_text(json.dumps(report, indent=1) + '\n')


if __name__ == '__main__':
    main()
