#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Put re-cut garments into a figure's published master, and touch nothing else (T-3553).

  python3 tools/human_graft_garments.py NEW.glb PUBLISHED.glb OUT.glb PIECE [PIECE...]

NEW is the same figure's fresh export (tools/human_teamster_blend.py, then human_export.py).
Blender's decimator and split normals are not bit-stable from one machine to the next, so a
whole re-export also moves the reduced body, its normals and the faces fitted to them. Here only
the named garment meshes are replaced: their accessors, their mesh extras and the figure's own
record of its recipe. PIECE@FILE.glb takes that piece from another
level's export of the same figure (a stiff box the decimator would flatten). Every other buffer view
stays byte for byte as published. The two files
must agree on the skeleton, the inverse binds, the materials' names and every other mesh's name.
"""
import json
import struct
import sys

SIZE = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
RECORD = ('wardrobe_assembly_json', 'basis')


def load(path):
    raw = open(path, 'rb').read(); n = struct.unpack_from('<I', raw, 12)[0]
    return json.loads(raw[20:20+n]), raw[28+n:]


def view(doc, data, index):
    v = doc['bufferViews'][index]; at = v.get('byteOffset', 0)
    return data[at:at+v['byteLength']]


def refuse(ok, why):
    if not ok:
        raise SystemExit('refused: '+why)


def worn_normals(doc, blobs, mesh):
    """Smooth normals for a piece shaped as worn (extras.pattern cut_worn_*). At the bind pose, arms
    out, such a cloth lies folded under the arms and its normals there are nonsense; they are taken
    with the arms down instead and carried back through each vertex's own skin, so the browser's
    blend brings them out right."""
    from human_women_1812 import TAILORING, _arm_pose, _inverse
    p = mesh['primitives'][0]; at = p['attributes']; skin = doc['skins'][0]
    def read(i):
        a = doc['accessors'][i]; w = WIDTH[a['type']]; f = {5121: 'B', 5123: 'H', 5125: 'I', 5126: 'f'}[a['componentType']]
        v = struct.unpack(f'<{a["count"]*w}{f}', blobs[a['bufferView']]); return [v[k:k+w] for k in range(0, len(v), w)] if w > 1 else v
    P, N, J, W, I = (read(i) for i in (at['POSITION'], at['NORMAL'], at['JOINTS_0'], at['WEIGHTS_0'], p['indices']))
    names = [doc['nodes'][j]['name'] for j in skin['joints']]; heads = {}
    for n, m in zip(names, read(skin['inverseBindMatrices'])):
        heads[n] = dict(head_m=[-sum(m[4*r+c]*m[12+c] for c in range(3)) for r in range(3)])
    of = _arm_pose(heads, *TAILORING['potawatomi_woman_1812']['blanket']['arm_poses'][0])
    top = 255. if doc['accessors'][at['WEIGHTS_0']]['componentType'] == 5121 else 65535. if doc['accessors'][at['WEIGHTS_0']]['componentType'] == 5123 else 1.
    M = [of({n: sum(w[k]/top for k in range(4) if names[j[k]] == n) for n in {names[q] for q in j}}) for j, w in zip(J, W)]
    X = [[sum(A[r][c]*q[c] for c in range(3))+o[r] for r in range(3)] for q, (A, o) in zip(P, M)]
    key = lambda x: tuple(round(v*2e4) for v in x); total = {}
    for f in zip(I[::3], I[1::3], I[2::3]):
        a, b, c = (X[i] for i in f); u = [b[k]-a[k] for k in range(3)]; v = [c[k]-a[k] for k in range(3)]
        n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]]
        for i in f:
            t = total.setdefault(key(P[i]), [0., 0., 0.])
            for k in range(3):
                t[k] += n[k]
    out = []
    for q, old, (A, _) in zip(P, N, M):
        n = _inverse(A, total.get(key(q), [0., 0., 0.])) or old; l = sum(v*v for v in n)**.5
        out += [v/l for v in n] if l > 1e-12 else old
    blobs[doc['accessors'][at['NORMAL']]['bufferView']] = struct.pack(f'<{len(out)}f', *out)


def graft(new_path, old_path, out_path, pieces):
    new, nb = load(new_path); old, ob = load(old_path)
    names = lambda d, k: [x.get('name') for x in d.get(k, [])]
    refuse(names(new, 'meshes') == names(old, 'meshes'), 'the two figures do not have the same meshes')
    refuse(names(new, 'materials') == names(old, 'materials'), 'the two figures do not have the same materials')
    refuse(len(new['skins']) == len(old['skins']), 'skins differ')
    for a, b in zip(new['skins'], old['skins']):
        refuse([new['nodes'][j]['name'] for j in a['joints']] == [old['nodes'][j]['name'] for j in b['joints']], 'joint order differs')
        x, y = (view(d, r, d['accessors'][s['inverseBindMatrices']]['bufferView']) for d, r, s in ((new, nb, a), (old, ob, b)))
        refuse(len(x) == len(y) and max(abs(u-v) for (u,), (v,) in zip(struct.iter_unpack('<f', x), struct.iter_unpack('<f', y))) < 1e-6,
               'inverse binds differ by more than a micron')
    blobs = [view(old, ob, i) for i in range(len(old['bufferViews']))]
    users = {}
    for m in old['meshes']:
        for p in m['primitives']:
            for i in [*p['attributes'].values(), p['indices'], *(a for t in p.get('targets', []) for a in t.values())]:
                a = old['accessors'][i]; sparse = a.get('sparse', {})   # a morph may be sparse, with no view of its own
                for q in (a, sparse.get('indices', {}), sparse.get('values', {})):
                    if 'bufferView' in q:
                        users.setdefault(q['bufferView'], set()).add(m['name'])
    done = []; own = (new, nb)
    for mesh, fresh in zip(old['meshes'], new['meshes']):
        piece = next((p for p in pieces if '_'+p.split('@')[0]+'_lod' in mesh['name']), None)
        if not piece:
            continue
        new, nb = own
        if '@' in piece:
            new, nb = load(piece.split('@', 1)[1]); fresh = next(m for m in new['meshes'] if '_'+piece.split('@')[0]+'_lod' in m['name'])
            refuse([new['nodes'][j]['name'] for j in new['skins'][0]['joints']] == [old['nodes'][j]['name'] for j in old['skins'][0]['joints']], 'joint order differs')
        refuse(len(mesh['primitives']) == len(fresh['primitives']) == 1, mesh['name']+' has more than one primitive')
        p, q = mesh['primitives'][0], fresh['primitives'][0]
        refuse(set(p['attributes']) == set(q['attributes']) and p['material'] == q['material'], mesh['name']+' changed its layout')
        for i, j in [*((p['attributes'][k], q['attributes'][k]) for k in p['attributes']), (p['indices'], q['indices'])]:
            a, b = old['accessors'][i], new['accessors'][j]
            refuse(users[a['bufferView']] == {mesh['name']} and not a.get('byteOffset') and not b.get('byteOffset'), 'a shared buffer view')
            refuse('byteStride' not in new['bufferViews'][b['bufferView']], 'an interleaved buffer view')
            blob = view(new, nb, b['bufferView'])
            refuse(len(blob) == b['count']*SIZE[b['componentType']]*WIDTH[b['type']], 'an accessor longer than its view')
            blobs[a['bufferView']] = blob
            keep = a['bufferView']; a.clear(); a.update(b); a['bufferView'] = keep
        mesh.pop('extras', None)
        if fresh.get('extras'):
            mesh['extras'] = fresh['extras']
            if str(fresh['extras'].get('pattern', '')).startswith('cut_worn'):
                worn_normals(old, blobs, mesh)
        done.append(mesh['name'])
    refuse(len(done) == len(pieces), f'wanted {pieces}, found {done}')
    mine, theirs = (d['scenes'][0]['extras']['chicago4d_human'] for d in (old, own[0]))
    for k in RECORD:
        if k in theirs:
            mine[k] = theirs[k]
    out = bytearray()
    for v, blob in zip(old['bufferViews'], blobs):
        out += b'\0'*(-len(out) & 3); v['byteOffset'] = len(out); v['byteLength'] = len(blob); out += blob
    out += b'\0'*(-len(out) & 3); old['buffers'][0]['byteLength'] = len(out)
    text = json.dumps(old, separators=(',', ':'), ensure_ascii=False).encode(); text += b' '*(-len(text) & 3)
    with open(out_path, 'wb') as f:
        f.write(struct.pack('<4sIII4s', b'glTF', 2, 28+len(text)+len(out), len(text), b'JSON')+text+struct.pack('<I4s', len(out), b'BIN\0')+out)
    return done


if __name__ == '__main__':
    if len(sys.argv) < 5:
        raise SystemExit(__doc__)
    print('grafted', ', '.join(graft(*sys.argv[1:4], sys.argv[4:])))
