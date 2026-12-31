"""Find the street pieces that only repeat a street already there.

At a crossing the web fades one paving into the other with a see-through strip laid on the
road. glTF carries no such fade, so the strip arrives solid, in the same plane as the road
under it: a hard-edged patch that flickers. This finds those strips by geometry, so
dress_slice.py can leave them out: a carriageway mesh whose area other carriageways already
cover at the same height. The road under each is whole.

    python3 seams.py <slice dir>      writes <slice dir>/seams.json
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np

CELL = 0.5         # m
COVERED = 0.95     # share of a strip that lies on other paving
SAME = 0.02        # m: closer than this is the same surface


def read_meshes(glb):
    """[(material name, positions Nx3, triangles Mx3)] of a GLB, in mesh order, first primitive each."""
    data = Path(glb).read_bytes()
    n = struct.unpack('<I', data[12:16])[0]
    j = json.loads(data[20:20 + n])
    blob = data[20 + n + 8:]
    types = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}

    def accessor(i):
        a = j['accessors'][i]
        v = j['bufferViews'][a['bufferView']]
        width = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        dt = np.dtype(types[a['componentType']])
        start = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = v.get('byteStride') or dt.itemsize * width
        raw = np.frombuffer(blob, np.uint8, count=stride * (a['count'] - 1) + dt.itemsize * width, offset=start)
        rows = np.lib.stride_tricks.as_strided(raw, (a['count'], dt.itemsize * width), (stride, 1))
        return np.frombuffer(rows.tobytes(), dt).reshape(a['count'], width)

    out = []
    for m in j['meshes']:
        p = m['primitives'][0]
        pos = accessor(p['attributes']['POSITION']).astype(np.float64)
        tri = accessor(p['indices']).reshape(-1, 3).astype(np.int64) if 'indices' in p else np.arange(len(pos)).reshape(-1, 3)
        name = j['materials'][p['material']].get('name', '') if 'material' in p else ''
        out.append((name, pos, tri))
    return out


def raster(pos, tri, cell=CELL):
    """{(ix, iz): height} at the cell centres a mesh covers, seen from above."""
    cells = {}
    p = pos[tri]
    lo = np.floor(p[:, :, [0, 2]].min(1) / cell).astype(int)
    hi = np.ceil(p[:, :, [0, 2]].max(1) / cell).astype(int)
    for t, (a, b) in enumerate(zip(lo, hi)):
        gx, gz = np.meshgrid(np.arange(a[0], b[0] + 1), np.arange(a[1], b[1] + 1), indexing='ij')
        x, z = (gx + 0.5) * cell, (gz + 0.5) * cell
        (x0, y0, z0), (x1, y1, z1), (x2, y2, z2) = p[t]
        d = (z1 - z2) * (x0 - x2) + (x2 - x1) * (z0 - z2)
        if abs(d) < 1e-9:
            continue
        u = ((z1 - z2) * (x - x2) + (x2 - x1) * (z - z2)) / d
        v = ((z2 - z0) * (x - x2) + (x0 - x2) * (z - z2)) / d
        inside = (u >= 0) & (v >= 0) & (u + v <= 1)
        for ix, iz, h in zip(gx[inside], gz[inside], (u * y0 + v * y1 + (1 - u - v) * y2)[inside]):
            cells[(int(ix), int(iz))] = max(h, cells.get((int(ix), int(iz)), -1e9))
    return cells


def find_seams(meshes, cell=CELL):
    """Indices of the carriageway meshes other carriageways already cover, smallest first.

    A strip that is dropped no longer counts as cover, so two strips on each other never
    both go.
    """
    grids = {i: raster(p, t, cell) for i, (name, p, t) in enumerate(meshes) if 'carriageway' in name}
    out = []
    for i in sorted(grids, key=lambda k: len(grids[k])):
        mine = grids[i]
        if not mine:
            continue
        others = [g for k, g in grids.items() if k != i and k not in [s['mesh'] for s in out]]
        hit = sum(1 for c, h in mine.items() if any(c in g and abs(g[c] - h) < SAME for g in others))
        if hit / len(mine) >= COVERED:
            out.append({'mesh': i, 'material': meshes[i][0], 'area_m2': round(len(mine) * cell * cell, 1),
                        'covered': round(hit / len(mine), 3)})
    return sorted(out, key=lambda s: s['mesh'])


def write(slice_dir):
    slice_dir = Path(slice_dir)
    glb = slice_dir / 'street-grid.glb'
    seams = find_seams(read_meshes(glb)) if glb.exists() else []
    (slice_dir / 'seams.json').write_text(json.dumps({'street-grid': seams}, indent=2) + '\n')
    return seams


if __name__ == '__main__':
    print(json.dumps(write(sys.argv[1]), indent=1))
