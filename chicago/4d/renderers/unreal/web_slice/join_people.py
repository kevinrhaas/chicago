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
OVER_M = -.04, .07       # how far under another piece, or already out through it, something counts as covered by it
BAND_M = .08              # a piece no higher than this is a belt or a band, which hides nothing and hangs by its own weights
WIDE_M = .12              # and over skin: a wide trouser leg stands that far off the knee
HANG_M = -.06, .03        # how far over its frock an apron may lie, or under it, to hang on it
EDGE_M = .03              # how much of the inner piece stays under every edge of the outer one
INSIDE = .5, .6           # skin with this much cloth round it is under it wherever it lies (between the legs none is along its own normal): where the cloth's bones pull it, and anywhere
SHARED = .1               # how much of its pull a corner must have in common with the cloth over it
UNDER_M, CLOTH_M = .005, .01      # and how deep under it: skin, and cloth
SPLITS = 3                # how often a long face at such an edge is halved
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


def layer(material):
    """How far out a piece is worn: a piece covers those with a lower number. None for what neither covers nor is cut away: buttons, collars, kerchiefs, hats, hair, eyes, shoes."""
    if material == 'skin':
        return 0
    if 'braces' in material:
        return 2
    if material.startswith('garment_outer'):
        return 5 if 'coat' in material.replace('waistcoat', '') else 4
    return {'garment_upper': 1, 'garment_lower': 1}.get(material.split('__')[0])


def outward(at, to, tris, faces, reach, facing=.3):
    """How far along its own normal (`to`) each of these points has a face of `tris` that looks the same way, which face, and the shares of its second and third corner
    there; not a number where none lies from reach[0] to reach[1]."""
    which, share = np.zeros(len(at), int), np.zeros((len(at), 2))
    a, e1, e2 = tris[:, 0], tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0]
    low, high, far = tris.min(1), tris.max(1), np.full(len(at), np.nan)
    for k, (o, d) in enumerate(zip(at, to)):
        ends = np.stack([o + d * reach[0], o + d * reach[1]])
        near = (low <= ends.max(0)).all(1) & (high >= ends.min(0)).all(1) & (np.einsum('ab,b->a', faces, d) > facing)
        if not near.any():
            continue
        p = np.cross(d, e2[near])
        det = (e1[near] * p).sum(1)
        det[abs(det) < 1e-14] = 1e-14
        s = o - a[near]
        u, q = (s * p).sum(1) / det, np.cross(s, e1[near])
        v, h = np.einsum('ab,b->a', q, d) / det, (e2[near] * q).sum(1) / det
        on = np.flatnonzero((u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6) & (h > reach[0]) & (h < reach[1]))
        if on.size:
            best = on[abs(h[on]).argmin()]
            far[k], which[k], share[k] = h[best], np.flatnonzero(near)[best], (u[best], v[best])
    return far, which, share


def strongest(bones, shares):
    """The four bones that pull most, each once, and their shares of the whole."""
    pull = {}
    for j, w in zip(bones, shares):
        pull[int(j)] = pull.get(int(j), 0) + w
    pull = sorted(((w, j) for j, w in pull.items() if w > 0), reverse=True)[:4]
    pull += [(0., 0)] * (4 - len(pull))
    w = np.array([x for x, _ in pull])
    return np.array([x for _, x in pull]), w / w.sum()


def faces_of(part):
    """A piece's faces: their corners, the way each looks by its corners' normals, and their corners' numbers."""
    n = part['n'][part['i']].sum(1)
    return part['v'][part['i']], n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9) * part['out'], part['i']


def over(part, some, other, sheet, reach):
    """How far over these corners of `part` the piece `other` lies, and what moves it there: [(bones, shares)]. Cloth that moves with no bone of theirs does not count: a hand before the trousers is not under them."""
    far, which, share = outward(part['v'][some], part['n'][some] * part['out'], *sheet[:2], reach)
    pulls = [None] * len(some)
    for k in np.flatnonzero(~np.isnan(far)):
        f, (b, c), at = sheet[2][which[k]], share[k], some[k]
        pulls[k] = strongest(other['j'][f].reshape(-1), (other['w'][f] * np.array([[1 - b - c], [b], [c]])).reshape(-1))
        theirs = dict(zip(pulls[k][0], pulls[k][1]))
        if sum(min(w, theirs.get(j, 0)) for j, w in zip(part['j'][at], part['w'][at])) < SHARED:
            far[k] = np.nan
    return far, pulls


def inside(at, tris):
    """How much of all directions round each of these points a garment fills: 1 within a closed one, 0 out in the open."""
    share = np.zeros(len(at))
    for some in np.array_split(np.arange(len(at)), len(at) * len(tris) // 1000000 + 1):
        a, b, c = (tris[None, :, k] - at[some, None] for k in range(3))
        la, lb, lc = (np.sqrt((x * x).sum(2)) for x in (a, b, c))
        share[some] = np.arctan2((a * np.cross(b, c)).sum(2), la * lb * lc + (a * b).sum(2) * lc + (b * c).sum(2) * la + (c * a).sum(2) * lb).sum(1) / (2 * np.pi)
    return abs(share)


def outside(inner, outer):
    """Is `outer` worn over `inner`? By what they are, and a skirt or trousers over a bodice or a shirt by which of the two lies farther out."""
    a, b = layer(inner['material']), layer(outer['material'])
    if np.ptp(outer['v'][:, 1]) < BAND_M:
        return False
    if a is None or b is None or a != b or a != 1 or inner['material'].split('__')[0] == outer['material'].split('__')[0]:
        return a is not None and b is not None and a < b
    out, under = (over(p, np.arange(len(p['v'])), q, faces_of(q), OVER_M)[0] for p, q in ((inner, outer), (outer, inner)))
    out, under = (float(np.median(x[~np.isnan(x)])) if (~np.isnan(x)).any() else 0 for x in (out, under))
    return out > under


def hang(parts):
    """An apron or a pinafore hangs on the frock it lies on: each of its corners moves as the cloth right under it does. By weights of its own the frock's folds went through it."""
    for apron in (p for p in parts if ('apron' in p['material'] or 'pinafore' in p['material']) and np.ptp(p['v'][:, 1]) >= BAND_M):
        near = np.full(len(apron['v']), np.inf)
        for under in (p for p in parts if layer(p['material']) == 1):
            far, pulls = over(apron, np.arange(len(near)), under, faces_of(under), HANG_M)
            for k in np.flatnonzero(abs(far) < near):
                near[k] = abs(far[k])
                apron['hangs'] = apron.get('hangs', {}) | {k: pulls[k]}
        for k, pull in apron.get('hangs', {}).items():
            apron['j'][k], apron['w'][k] = pull


def split(part, edges, key):
    """A corner in the middle of each of these edges (pairs of places, the numbers of `key`), and the faces that have them cut in two, three or four."""
    made, v, faces = {}, {k: list(part[k]) for k in ('v', 'n', 'uv', 'j', 'w')}, []

    def middle(a, b):
        a, b = min(a, b), max(a, b)
        if (a, b) not in made:
            made[a, b] = len(v['v'])
            for k in ('v', 'uv'):
                v[k].append((v[k][a] + v[k][b]) / 2)
            n = v['n'][a] + v['n'][b]
            v['n'].append(n / max(1e-9, np.linalg.norm(n)))
            j, w = strongest(np.concatenate([v['j'][a], v['j'][b]]), np.concatenate([v['w'][a], v['w'][b]]))
            v['j'].append(j)
            v['w'].append(w)
        return made[a, b]
    for f in part['i']:
        cut = [(min(key[f[k]], key[f[(k + 1) % 3]]), max(key[f[k]], key[f[(k + 1) % 3]])) in edges for k in range(3)]
        if not any(cut):
            faces.append(f)
            continue
        m = [middle(f[k], f[(k + 1) % 3]) if cut[k] else None for k in range(3)]
        if all(cut):
            faces += [(f[0], m[0], m[2]), (m[0], f[1], m[1]), (m[2], m[1], f[2]), (m[0], m[1], m[2])]
            continue
        k = cut.index(False) if sum(cut) == 2 else cut.index(True)
        a, b, c = f[k], f[(k + 1) % 3], f[(k + 2) % 3]
        if sum(cut) == 1:
            faces += [(a, m[k], c), (m[k], b, c)]
        else:           # the side from a to b is whole
            p, q = m[(k + 1) % 3], m[(k + 2) % 3]
            faces += [(a, b, p), (a, p, q), (q, p, c)]
    part.update({k: np.array(x) for k, x in v.items()}, i=np.array(faces, np.int64).reshape(-1, 3))


def cut_under(parts):
    """Take away what lies well under another piece: the frock under a pinafore, a shirt under trousers, braces under a waistcoat, skin under all of them.

    The pieces of a dress have weights of their own, so in a stride the inner one comes out through the outer one, more so at the farther levels with
    their few corners. What nobody can see cannot do that. A face goes when each of its corners, and everything of its piece within EDGE_M of them, is covered
    in the pose at rest: under every edge of the outer piece a strip of the inner one stays, so that no gap opens where the two part. Long faces at such an edge are
    split first, and the strip is pressed UNDER_M or CLOTH_M deep. `parts` are dicts of a piece's material and its corners (v, n, uv, j, w) and faces (i), which are changed."""
    worn = [p for p in parts if layer(p['material']) is not None and len(p['i'])]
    covers = {id(p): [q for q in worn if q is not p and outside(p, q)] for p in worn}
    whole = {id(p): faces_of(p)[0] for p in worn}       # before anything is cut
    done = []
    while len(done) < len(worn):        # from the outermost piece inwards, so that each is held against what is over it as that lies in the end
        inner = next((p for p in worn if not any(p is d for d in done) and all(any(q is d for d in done) for q in covers[id(p)])), None)
        if inner is None:
            raise ValueError('pieces that lie over each other in a ring')
        done.append(inner)
        outers = covers[id(inner)]
        if not outers:
            continue
        sheets, press, hid = [(p, faces_of(p)) for p in outers], np.zeros(0), np.zeros(0, bool)
        moved = np.zeros(256, bool)         # the bones that carry some of the cloth over it: a hand in the lap is not under anything
        moved[np.concatenate([p['j'][p['w'] > .3] for p in outers])] = True
        for turn in range(SPLITS + 1):
            at, new = inner['v'], slice(len(hid), None)
            press, hid = (np.concatenate([x, np.zeros(len(at) - len(x), x.dtype)]) for x in (press, hid))
            for outer, sheet in sheets:
                tris = sheet[0]
                ask = np.flatnonzero((at[new] >= tris.min((0, 1)) - .05).all(1) & (at[new] <= tris.max((0, 1)) + .05).all(1)) + new.start
                far = over(inner, ask, outer, sheet, (OVER_M[0], WIDE_M) if inner['material'] == 'skin' else OVER_M)[0]
                hid[ask] |= ~np.isnan(far)
                press[ask] = np.maximum(press[ask], np.nan_to_num((UNDER_M if inner['material'] == 'skin' else CLOTH_M) - far))
            if inner['material'] == 'skin':
                ask = np.flatnonzero(~hid[new]) + new.start
                ask = ask[at[ask, 1] > min(s[0][:, :, 1].min() for _, s in sheets)]
                round_ = np.max([inside(at[ask], whole[id(q)]) for q in outers], axis=0)
                hid[ask] |= round_ > np.where(moved[inner['j'][ask, inner['w'][ask].argmax(1)]], *INSIDE)
            # Corners in one place are one: a seam of the picture must not open.
            _, first, key = np.unique(np.round(at * 1e5).astype(np.int64), axis=0, return_index=True, return_inverse=True)
            key = key.reshape(-1)
            hidden = np.ones(len(first), bool)
            np.logical_and.at(hidden, key, hid)
            bare, deep = at[first][~hidden], hidden.copy()
            for k in np.flatnonzero(hidden):
                deep[k] = not len(bare) or ((bare - at[first[k]]) ** 2).sum(1).min() > EDGE_M ** 2
            f = key[inner['i']]
            gone = deep[f].all(1)
            if turn == SPLITS:
                break
            edges = set()
            for a, b, c in f[hidden[f].any(1) & ~gone]:
                for x, y in ((a, b), (b, c), (c, a)):
                    if (hidden[x] or hidden[y]) and ((at[first[x]] - at[first[y]]) ** 2).sum() > EDGE_M ** 2:
                        edges.add((min(x, y), max(x, y)))
            if not edges:
                break
            split(inner, edges, key)
        deepest = np.zeros(len(first))
        np.maximum.at(deepest, key, press)
        inner['v'] = at - inner['n'][first][key] * inner['out'] * np.where(hidden, deepest, 0)[key][:, None]
        inner['i'] = inner['i'][~gone]


def joined(source, skeleton, look, cut=True):
    """All of `source`'s parts on `skeleton`'s bones, grouped by surface. What lies under another garment is taken out (cut_under)."""
    g, bones = skeleton
    whole = {name: k for k, name in enumerate(bones)}
    inverse = {}
    for s in g.j['skins']:
        for k, m in zip(s['joints'], g.real(s['inverseBindMatrices'])):
            inverse[g.j['nodes'][k]['name']] = m.reshape(4, 4).T
    out = {s: {'v': [], 'n': [], 'uv': [], 'whose': [], 'j': [], 'w': [], 'i': [], 'at': 0, 'pieces': []} for s in SURFACES}
    parts = []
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
            v, n = source.real(at['POSITION']), source.real(at['NORMAL'])
            own, w = source.raw(at['JOINTS_0'])[0].astype(int), source.real(at['WEIGHTS_0'])
            bone, w = np.array([whole[x] for x in names])[own], w / w.sum(1, keepdims=True)
            move = np.einsum('vk,vkab->vab', w, back[own])
            v, n = np.einsum('vab,vb->va', move[:, :3, :3], v) + move[:, :3, 3], np.einsum('vab,va->vb', np.linalg.inv(move[:, :3, :3]), n)
            parts.append({'material': name, 'v': v, 'n': n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9), 'j': np.where(w > 0, bone, 0), 'w': w,
                          'uv': look.place(name, source.real(at['TEXCOORD_0']) if 'TEXCOORD_0' in at else None, len(v)),
                          'i': source.raw(p['indices'])[0].reshape(-1, 3).astype(np.int64)})
    if cut:
        # Some pieces have their normals turned inwards, which a surface seen from both sides does not show: 1 for outwards, -1 for inwards.
        skin = np.concatenate([p['v'] for p in parts if p['material'] == 'skin'])
        for p in parts:
            middle = np.array([skin[abs(skin[:, 1] - y) < .04][:, [0, 2]].mean(0) if (abs(skin[:, 1] - y) < .04).any() else skin[:, [0, 2]].mean(0) for y in p['v'][:, 1]])
            p['out'] = 1 if (p['n'][:, [0, 2]] * (p['v'][:, [0, 2]] - middle)).sum(1).mean() > 0 else -1
        hang(parts)
        cut_under(parts)
    for p in parts:
        o = out[surface_of(p['material'])]
        for k in ('v', 'n', 'uv', 'j', 'w'):
            o[k].append(p[k])
        o['whose'].append(np.full((len(p['v']), 2), ((look.number(p['material']) + .5) / 16, .5)))
        o['i'].append(p['i'].reshape(-1) + o['at'])
        o['at'] += len(p['v'])
        o['pieces'].append((p['material'], len(p['v'])))
    return {s: {k: x if k == 'pieces' else np.concatenate(x) for k, x in o.items() if k != 'at'} for s, o in out.items()}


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
        said['levels'].append({'file': file.name, 'triangles': {s: len(o['i']) // 3 for s, o in shape.items()}, 'pieces': {s: o['pieces'] for s, o in shape.items()}, 'vertices': len(v),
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
