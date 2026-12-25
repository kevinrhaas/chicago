#!/usr/bin/env python3
"""Give a polished piece smooth normals, and optionally trim it (T-4588).

  python3 tools/ai3d_pilot/polish_normals.py in.glb out.glb [--crease 50] [--cut-above Y --cap] [--height H]

A polished piece (polish.sh) carries positions and texture coordinates only, so the page's loader
shades it flat: every triangle shows, worst on plain glazed things (a water closet, a pitcher).
This writes a NORMAL per vertex: the area-weighted mean of the faces round the vertex's POSITION
(texture seams split vertices, so faces are gathered by place, not by index) that lie within
--crease degrees of the vertex's own faces, so real edges stay sharp.

  --cut-above Y     removes everything above height Y (metres, the piece as it stands): what a
                    drawing set on a top (a pitcher on a washstand) that the room sets itself
  --cap             with --cut-above: the top's own up-facing faces within 1 cm under Y are replaced
                    by one flat slab in the colour of the top's front corner
  --height H        rescales the result to stand H metres tall

One mesh, one primitive, no compression, as polish.sh writes them. Images are kept byte for byte.
"""
import json, struct, sys
import numpy as np

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def read(path):
    b = open(path, 'rb').read()
    assert b[:4] == b'glTF'
    jl = struct.unpack('<I', b[12:16])[0]
    j = json.loads(b[20:20 + jl])
    o = 20 + jl
    bl = struct.unpack('<I', b[o:o + 4])[0]
    return j, b[o + 8:o + 8 + bl]


def accessor(j, bin_, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]
    n = NC[a['type']]; dt = np.dtype(CT[a['componentType']])
    off = v.get('byteOffset', 0) + a.get('byteOffset', 0); stride = v.get('byteStride') or dt.itemsize * n
    raw = np.frombuffer(bin_, np.uint8, count=(a['count'] - 1) * stride + dt.itemsize * n, offset=off)
    out = np.lib.stride_tricks.as_strided(raw, (a['count'], dt.itemsize * n), (stride, 1)).copy().view(dt).reshape(a['count'], n)
    return out


def smooth_normals(P, F, crease_deg):
    tri = P[F]; fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])   # length = 2 * area
    unit = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-20)
    # a vertex's own normal: its own faces
    own = np.zeros_like(P); np.add.at(own, F.ravel(), np.repeat(fn, 3, axis=0))
    own /= np.maximum(np.linalg.norm(own, axis=1, keepdims=True), 1e-20)
    # the faces round a place: vertices welded by position
    key = np.round(P / 1e-5).astype(np.int64)
    _, place = np.unique(key, axis=0, return_inverse=True); place = place.ravel()
    order = np.argsort(place[F.ravel()], kind='stable'); pf = place[F.ravel()][order]; faces = (np.arange(F.size) // 3)[order]
    start = np.searchsorted(pf, np.arange(place.max() + 2))
    cosc = np.cos(np.radians(crease_deg)); N = np.empty_like(P)
    for v in range(len(P)):
        fs = faces[start[place[v]]:start[place[v] + 1]]
        keep = fs[unit[fs] @ own[v] > cosc]
        n = fn[keep].sum(0) if len(keep) else own[v]
        l = np.linalg.norm(n); N[v] = n / l if l > 1e-20 else own[v]
    return N.astype(np.float32)


def main():
    a = sys.argv[1:]; src, dst = a[0], a[1]
    opt = lambda k, d=None: (a[a.index(k) + 1] if k in a else d)
    j, bin_ = read(src)
    assert len(j['meshes']) == 1 and len(j['meshes'][0]['primitives']) == 1, 'one mesh, one primitive'
    prim = j['meshes'][0]['primitives'][0]
    P = accessor(j, bin_, prim['attributes']['POSITION']).astype(np.float64)
    T = accessor(j, bin_, prim['attributes']['TEXCOORD_0']).astype(np.float32)
    F = accessor(j, bin_, prim['indices']).astype(np.int64).reshape(-1, 3)
    # the node's own transform, baked (polish.sh leaves none, but a scale or a turn would be lost otherwise)
    nodes = [n for n in j['nodes'] if 'mesh' in n]
    assert len(nodes) == 1 and not any(k in nodes[0] for k in ('matrix', 'rotation', 'scale', 'translation')), 'a transformed node'
    y0 = P[:, 1].min(); H = P[:, 1].max() - y0

    def faces_where(mask):
        nonlocal F
        F = F[mask]

    tri = P[F]; fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    unit = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-20)
    cut = opt('--cut-above')
    if cut is not None:
        Y = y0 + float(cut); tri = P[F]
        above = tri[:, :, 1].max(1) > Y + 1e-4
        n_cut = int(above.sum()); faces_where(~above)
        if '--cap' in a:
            tri = P[F]; fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
            unit = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-20)
            top = (unit[:, 1] > 0.9) & (tri[:, :, 1].min(1) > Y - 0.01)
            c = tri[top].reshape(-1, 3)
            x0, x1, z0, z1 = c[:, 0].min(), c[:, 0].max(), c[:, 2].min(), c[:, 2].max(); yt = c[:, 1].max()
            # the top's colour: the texel under the top face nearest the front left corner
            cen = tri[top].mean(1); k = np.argmin(np.hypot(cen[:, 0] - (x0 + 0.08 * (x1 - x0)), cen[:, 2] - (z1 - 0.12 * (z1 - z0))))
            uv = T[F[top][k]].mean(0)
            faces_where(~top)
            n = len(P)
            P = np.vstack([P, [[x0, yt, z0], [x1, yt, z0], [x1, yt, z1], [x0, yt, z1]]])
            T = np.vstack([T, np.tile(uv, (4, 1))]).astype(np.float32)
            F = np.vstack([F, [[n, n + 2, n + 1], [n, n + 3, n + 2]]])   # up-facing (+y), counter-clockwise from above
            print(f'cut {n_cut} faces above {float(cut):.3f} m, top replaced by a slab at {yt - y0:.3f} m')
    # drop vertices no face uses, stand it on the floor, rescale
    used = np.unique(F); remap = -np.ones(len(P), np.int64); remap[used] = np.arange(len(used))
    P, T, F = P[used], T[used], remap[F]
    P[:, 1] -= P[:, 1].min()
    h = opt('--height')
    if h is not None: P *= float(h) / P[:, 1].max()
    P = P.astype(np.float32)
    N = smooth_normals(P.astype(np.float64), F, float(opt('--crease', 50)))
    idx = F.astype(np.uint32 if len(P) > 65535 else np.uint16).ravel()

    # rebuild the binary: the images' views byte for byte, the mesh's four views new
    geo_acc = {prim['attributes']['POSITION'], prim['attributes']['TEXCOORD_0'], prim['indices']}
    if 'NORMAL' in prim['attributes']: geo_acc.add(prim['attributes']['NORMAL'])
    geo_views = {j['accessors'][i]['bufferView'] for i in geo_acc}
    out = bytearray(); views = []
    def push(data, target=None):
        while len(out) % 4: out.append(0)
        v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data)}
        if target: v['target'] = target
        out.extend(data); views.append(v); return len(views) - 1
    vmap = {}
    for i, v in enumerate(j['bufferViews']):
        if i in geo_views: continue
        o = v.get('byteOffset', 0); vmap[i] = push(bin_[o:o + v['byteLength']])
    for im in j.get('images', []):
        if 'bufferView' in im: im['bufferView'] = vmap[im['bufferView']]
    assert all(a_['bufferView'] in geo_views for k, a_ in enumerate(j['accessors']) if k in geo_acc)
    assert all(k in geo_acc for k in range(len(j['accessors']))), 'accessors beyond the mesh'
    acc = []
    def add(arr, type_, ct, target, minmax=False):
        a_ = {'bufferView': push(arr.tobytes(), target), 'componentType': ct, 'count': len(arr) if type_ != 'SCALAR' else arr.size, 'type': type_}
        if minmax: a_['min'] = arr.min(0).tolist(); a_['max'] = arr.max(0).tolist()
        acc.append(a_); return len(acc) - 1
    prim['attributes'] = {'POSITION': add(P, 'VEC3', 5126, 34962, True), 'NORMAL': add(N, 'VEC3', 5126, 34962), 'TEXCOORD_0': add(T, 'VEC2', 5126, 34962)}
    prim['indices'] = add(idx, 'SCALAR', 5125 if idx.dtype == np.uint32 else 5123, 34963)
    j['accessors'] = acc; j['bufferViews'] = views
    while len(out) % 4: out.append(0)
    j['buffers'] = [{'byteLength': len(out)}]
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    total = 12 + 8 + len(js) + 8 + len(out)
    with open(dst, 'wb') as f:
        f.write(b'glTF' + struct.pack('<II', 2, total) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(out)) + b'BIN\x00' + bytes(out))
    print(f'{dst}: {len(P)} vertices, {len(F)} triangles, {total} bytes, {P[:, 1].max():.3f} m tall')


main()
