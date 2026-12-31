#!/usr/bin/env python3
"""Lengthen a polished piece along x without stretching its ends (T-4578).

  python3 tools/ai3d_pilot/stretch_glb.py in.glb out.glb LENGTH_M [KEEP_M]

Image-to-3D gives a long piece (a bath) the proportions of its picture, which can come out
short. This moves the piece's two ends apart to LENGTH_M and stretches only the middle: the
outer KEEP_M (default 0.19) at each end keeps its shape (a tap, a moulded end, a foot).
Positions only; the texture rides along. The piece's height and depth do not change.
"""
import json, struct, sys
src, dst, length = sys.argv[1], sys.argv[2], float(sys.argv[3])
keep = float(sys.argv[4]) if len(sys.argv) > 4 else 0.19
b = bytearray(open(src, 'rb').read())
n = struct.unpack_from('<I', b, 12)[0]
j = json.loads(bytes(b[20:20 + n]))
bin0 = 20 + n + 8
done = set()
for mesh in j['meshes']:
    for prim in mesh['primitives']:
        ai = prim['attributes']['POSITION']
        if ai in done: continue
        done.add(ai)
        a = j['accessors'][ai]; v = j['bufferViews'][a['bufferView']]
        if a['componentType'] != 5126: raise SystemExit('positions are not float32')
        stride = v.get('byteStride', 12); off = bin0 + v.get('byteOffset', 0) + a.get('byteOffset', 0)
        x0, x1 = a['min'][0], a['max'][0]; c = (x0 + x1) / 2; half = (x1 - x0) / 2
        mid = half - keep
        if mid <= 0: raise SystemExit('KEEP_M leaves no middle to stretch')
        s = (length / 2 - keep) / mid
        for i in range(a['count']):
            x = struct.unpack_from('<f', b, off + i * stride)[0] - c
            ax = abs(x); nx = ax * s if ax <= mid else mid * s + (ax - mid)
            struct.pack_into('<f', b, off + i * stride, c + (nx if x >= 0 else -nx))
        a['min'][0], a['max'][0] = c - length / 2, c + length / 2
js = json.dumps(j, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
out = bytearray(b[:12]) + struct.pack('<I', len(js)) + b'JSON' + js + b[20 + n:]
struct.pack_into('<I', out, 8, len(out))
open(dst, 'wb').write(out)
print(f'{dst}: {x1 - x0:.3f} m -> {length:.3f} m, middle stretched x{s:.2f}')
