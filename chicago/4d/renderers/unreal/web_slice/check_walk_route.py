#!/usr/bin/env python3
"""Check a named walk route against the geometry the packaged slice app collides with (T-3908).

    python3 check_walk_route.py --slice-dir ~/Chicago4D/web-slices/1904-spawn \
        --route routes/glessner_door_to_stable.1904.txt [--source <chicago/4d>] [--json out.json]
    python3 check_walk_route.py --route <file> --print-inline      # for -ChicagoWalkPoints=

The app's walker (Source/Chicago4D/ChicagoWalker.cpp) is a capsule 0.34 m in radius and 1.92 m
tall that steps up at most 0.40 m. It is stopped by the layers import_web_slice.py calls WALKABLE
and by the full-detail building masters import_masters.py places; every other layer is drawn
without collision. This reads those same files, slides the capsule along each leg of the route
in small steps, and reports for every leg: the floor it stands on, the highest step up and down,
and the first wall, if any, that stands in the way. Drawn things without collision that the walker
would pass through (a tree, a lamp post) are listed too; they do not stop the route. It says whether a route is worth walking;
the packaged walk (-ChicagoWalkRoute) is the proof. Needs numpy only.
"""
import argparse
import json
import math
from pathlib import Path
import re
import struct
import sys

import numpy as np

import slice_rules

HERE = Path(__file__).resolve().parent
RADIUS, HEIGHT, STEP = 0.34, 1.92, 0.40      # ChicagoWalker.cpp, metres
FOOT = 0.10                                  # half a foot-width: gaps narrower than 0.2 m hold the walker
FLOOR_COS = 0.71                             # CharacterMovement's default walkable floor, 44.8 degrees
DTYPE = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32, 5120: np.int8, 5122: np.int16}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def walkable_layers():
    """The importer's own list, read from its source so the two cannot disagree."""
    text = (HERE / 'import_web_slice.py').read_text()
    return set(re.findall(r"'([^']+)'", re.search(r'WALKABLE = \{([^}]*)\}', text).group(1)))


def read_route(path):
    """[(name, e, n, pause_s, face)] from `name, east_m, north_m[, pause_s[, face_deg]]`; # starts a comment."""
    out = []
    for i, line in enumerate(Path(path).read_text().splitlines(), 1):
        line = line.split('#', 1)[0].strip()
        if not line:
            continue
        f = [x.strip() for x in line.split(',')]
        if len(f) not in (3, 4, 5) or not f[0]:
            raise ValueError(f'{path}:{i}: want "name, east_m, north_m[, pause_s[, face_deg]]"')
        out.append((f[0], float(f[1]), float(f[2]), float(f[3]) if len(f) > 3 else 0.0, float(f[4]) if len(f) > 4 else None))
    if len(out) < 2:
        raise ValueError(f'{path}: a route needs at least two waypoints')
    return out


def inline(path):
    """The route as one -ChicagoWalkPoints= value: the packaged app is sandboxed and reads no file of ours."""
    out = []
    for line in Path(path).read_text().splitlines():
        line = line.strip()
        body = line.split('#', 1)[0].strip()
        if body:
            out.append(body)
        elif re.match(r'#\s*(pace|measure):', line):
            out.append(line)
    text = ';'.join(out)
    if '"' in text:
        raise ValueError(f'{path}: a quote cannot be passed on the command line')
    return text


def fixed_fps(path):
    """`# fps: 120` walks a route at that fixed step, whatever the Mac can draw: some faults need a rate."""
    m = re.search(r'^#\s*fps:\s*(\d+)\s*$', Path(path).read_text(), re.M)
    return int(m.group(1)) if m else None


def anchor_problems(route, source, year, tolerance=0.05):
    """A waypoint named for an anchor in data/scenes/<year>.json stands where the anchor stands.

    A walk through a whole year is named year-1835 and keeps to the same scene as 1835's slice."""
    scene = json.loads((Path(source) / 'data/scenes' / f'{year.removeprefix("year-")}.json').read_text())
    anchors = {a['id']: (a['local_e'], a['local_n'], a.get('yaw_deg')) for a in scene['anchors']}
    bad, named = [], 0
    for name, e, n, _, face in route:
        at = anchors.get(name.split(':', 1)[0])
        if at:
            named += 1
            if math.dist(at[:2], (e, n)) > tolerance:
                bad.append(f'{name} is at {e}, {n}; the scene has the anchor at {at[0]}, {at[1]}')
            if face is not None and face != at[2]:
                bad.append(f'{name} faces {face}; the scene has the anchor facing {at[2]}')
    return bad, named


def accessor(gltf, blob, idx):
    a = gltf['accessors'][idx]
    v = gltf['bufferViews'][a['bufferView']]
    n = WIDTH[a['type']]
    dt = np.dtype(DTYPE[a['componentType']])
    start = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    stride = v.get('byteStride') or dt.itemsize * n
    if stride == dt.itemsize * n:
        arr = np.frombuffer(blob, dt, a['count'] * n, start).reshape(-1, n)
    else:
        raw = np.frombuffer(blob, np.uint8, stride * (a['count'] - 1) + dt.itemsize * n, start)
        arr = np.lib.stride_tricks.as_strided(raw, (a['count'], dt.itemsize * n), (stride, 1)).copy().view(dt).reshape(-1, n)
    if a.get('normalized'):
        arr = np.maximum(arr / np.iinfo(dt).max, -1.0)
    return arr


def node_matrix(node):
    if 'matrix' in node:
        return np.array(node['matrix'], float).reshape(4, 4).T
    m = np.eye(4)
    if 'rotation' in node:
        x, y, z, w = node['rotation']
        m[:3, :3] = [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                     [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]
    m[:3, :3] = m[:3, :3] * np.array(node.get('scale', [1, 1, 1]), float)
    m[:3, 3] = node.get('translation', [0, 0, 0])
    return m


def materials(path):
    data = Path(path).read_bytes()
    return [m.get('name', '') for m in json.loads(data[20:20 + struct.unpack_from('<I', data, 12)[0]]).get('materials', [])]


def triangles(path, place, box, only=None):
    """World triangles (n,3,3) as (east, south, up), keeping those whose bounds meet box. Plants in it are
    left out, as import_masters.py leaves them out of what is solid; `only` takes one material instead."""
    data = Path(path).read_bytes()
    n = struct.unpack_from('<I', data, 12)[0]
    gltf = json.loads(data[20:20 + n])
    blob = memoryview(data)[28 + n:]
    out = []

    def visit(i, parent):
        node = gltf['nodes'][i]
        m = parent @ node_matrix(node)
        if 'mesh' in node:
            for p in gltf['meshes'][node['mesh']]['primitives']:
                name = gltf['materials'][p['material']].get('name', '') if 'material' in p else ''
                if p.get('mode', 4) != 4 or (slice_rules.is_soft(name) if only is None else name != only):
                    continue
                v = accessor(gltf, blob, p['attributes']['POSITION']).astype(float)
                with np.errstate(all='ignore'):   # numpy on Apple's BLAS warns on clean products
                    v = v @ m[:3, :3].T + m[:3, 3]
                if not np.isfinite(v).all():
                    raise ValueError(f'{path}: a position is not a number')
                idx = accessor(gltf, blob, p['indices']).ravel() if 'indices' in p else np.arange(len(v))
                t = v[idx.astype(np.int64)].reshape(-1, 3, 3)[:, :, [0, 2, 1]]
                lo, hi = t.min(1), t.max(1)
                keep = (hi[:, 0] >= box[0]) & (lo[:, 0] <= box[1]) & (hi[:, 1] >= box[2]) & (lo[:, 1] <= box[3])
                out.append(t[keep])
        for c in node.get('children', []):
            visit(c, m)

    for r in gltf['scenes'][gltf.get('scene', 0)]['nodes']:
        visit(r, place)
    return np.concatenate(out) if out else np.zeros((0, 3, 3))


def floors(tri, nz, x, y):
    """(height, walkable, index) of every triangle over the point (x, y)."""
    a, b, c = tri[:, 0], tri[:, 1], tri[:, 2]
    d = (b[:, 1] - c[:, 1]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 1] - c[:, 1])
    with np.errstate(divide='ignore', invalid='ignore'):
        u = ((b[:, 1] - c[:, 1]) * (x - c[:, 0]) + (c[:, 0] - b[:, 0]) * (y - c[:, 1])) / d
        v = ((c[:, 1] - a[:, 1]) * (x - c[:, 0]) + (a[:, 0] - c[:, 0]) * (y - c[:, 1])) / d
        hit = np.isfinite(u) & (u >= -1e-9) & (v >= -1e-9) & (u + v <= 1 + 1e-9)
    i = np.nonzero(hit)[0]
    z = u[i] * a[i, 2] + v[i] * b[i, 2] + (1 - u[i] - v[i]) * c[i, 2]
    return z, nz[i] >= FLOOR_COS, i


def stand(tri, nz, x, y, z):
    """(height, index) of the floor the walker stands on at (x, y), coming from height z; None if none.

    A point falls through the 3 cm between two planks, which the walker's round foot does not. So
    where the floor under the axis is gone or drops, the floor a foot's width around it counts too.
    """
    best = None
    for dx, dy in ((0, 0), *((FOOT * math.cos(k * math.pi / 4), FOOT * math.sin(k * math.pi / 4)) for k in range(8))):
        fz, walk, fi = floors(tri, nz, x + dx, y + dy)
        can = walk & (fz <= (z + STEP if z is not None else 1e9))
        if can.any():
            k = int(np.argmax(np.where(can, fz, -1e9)))
            if best is None or fz[k] > best[0]:
                best = (float(fz[k]), int(fi[k]))
        if (dx, dy) == (0, 0) and best and (z is None or best[0] > z - 0.05):
            break
    return best


def clip(poly, z, keep_above):
    out = []
    for i, p in enumerate(poly):
        q = poly[(i + 1) % len(poly)]
        pin, qin = (p[2] >= z, q[2] >= z) if keep_above else (p[2] <= z, q[2] <= z)
        if pin:
            out.append(p)
        if pin != qin:
            t = (z - p[2]) / (q[2] - p[2])
            out.append(p + t * (q - p))
    return out


def plan_distance(poly, x, y):
    """Distance in plan from a point to a polygon (0 inside)."""
    p = np.array([x, y])
    pts = [q[:2] for q in poly]
    best, sign, inside = 1e9, 0, len(pts) >= 3
    for i, a in enumerate(pts):
        b = pts[(i + 1) % len(pts)]
        ab, ap = b - a, p - a
        L = ab @ ab
        t = 0 if L < 1e-18 else min(1, max(0, (ap @ ab) / L))
        best = min(best, float(np.linalg.norm(ap - t * ab)))
        cr = ab[0] * ap[1] - ab[1] * ap[0]
        if abs(cr) > 1e-12:
            if sign and (cr > 0) != (sign > 0):
                inside = False
            sign = cr
    return 0.0 if inside and sign else best


def blocker(tri, x, y, z0, z1):
    """Nearest (distance, index) of a triangle inside the capsule's body between z0 and z1."""
    lo, hi = tri.min(1), tri.max(1)
    near = np.nonzero((hi[:, 2] > z0) & (lo[:, 2] < z1) & (hi[:, 0] > x - RADIUS) & (lo[:, 0] < x + RADIUS)
                      & (hi[:, 1] > y - RADIUS) & (lo[:, 1] < y + RADIUS))[0]
    best = (RADIUS, None)
    for i in near:
        poly = clip(clip(list(tri[i]), z0, True), z1, False)
        if poly:
            d = plan_distance(poly, x, y)
            if d < best[0]:
                best = (d, int(i))
    return best


def check(route, tri, names, start_z=None, step=0.1):
    """Walk the route. -> (ok, legs)"""
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    ln = np.linalg.norm(n, axis=1)
    nz = np.abs(n[:, 2]) / np.maximum(ln, 1e-12)
    lo, hi = tri.min(1), tri.max(1)
    legs, ok, z = [], True, start_z
    for (n0, e0, k0, *_), (n1, e1, k1, *_) in zip(route, route[1:]):
        length = math.hypot(e1 - e0, k1 - k0)
        x0, x1, y0, y1 = min(e0, e1) - 1, max(e0, e1) + 1, min(-k0, -k1) - 1, max(-k0, -k1) + 1
        sel = np.nonzero((hi[:, 0] >= x0) & (lo[:, 0] <= x1) & (hi[:, 1] >= y0) & (lo[:, 1] <= y1))[0]
        T, NZ = tri[sel], nz[sel]
        leg = {'from': n0, 'to': n1, 'length_m': round(length, 2), 'ok': True, 'max_step_up_m': 0.0,
               'max_step_down_m': 0.0, 'min_clearance_m': RADIUS, 'floor_layers': [], 'path': []}
        under = {}
        count = max(1, int(math.ceil(length / step)))
        for s in range(count + 1):
            f = s / count
            x, y = e0 + f * (e1 - e0), -(k0 + f * (k1 - k0))
            floor = stand(T, NZ, x, y, z)
            if floor is None:
                leg.update(ok=False, stopped_at=[round(x, 2), round(-y, 2)], after_m=round(f * length, 1),
                           why='no floor within a step')
                break
            nzv, on = floor
            if z is not None:
                leg['max_step_up_m'] = max(leg['max_step_up_m'], round(nzv - z, 3))
                leg['max_step_down_m'] = max(leg['max_step_down_m'], round(z - nzv, 3))
            z = nzv
            leg['path'].append((x, y, z))
            under[names[sel[on]]] = under.get(names[sel[on]], 0) + 1
            d, hit = blocker(T, x, y, z + STEP, z + HEIGHT)
            if hit is not None:
                leg['min_clearance_m'] = min(leg['min_clearance_m'], round(d, 3))
                leg.update(ok=False, stopped_at=[round(x, 2), round(-y, 2)], after_m=round(f * length, 1),
                           floor_m=round(z, 2), why=f'{names[sel[hit]]} stands {d:.2f} m from the walker\'s axis',
                           blocker_z=[round(float(T[hit][:, 2].min()), 2), round(float(T[hit][:, 2].max()), 2)])
                break
        leg['floor_layers'] = sorted(under, key=under.get, reverse=True)
        leg['floor_end_m'] = None if z is None else round(z, 3)
        legs.append(leg)
        if not leg['ok']:
            ok = False
            break
    return ok, legs


def ghosts(legs, slice_dir, box):
    """Layers drawn without collision that the walker would pass through: [(layer, from, to, e, n)]."""
    # The web's own light copies of the buildings are hidden in the level; the masters stand for them.
    skip = walkable_layers() | {'structures'}
    out = []
    for f in sorted(Path(slice_dir).glob('*.glb')):
        if f.stem in skip:
            continue
        t = triangles(f, np.eye(4), box)
        for leg in legs:
            for x, y, z in leg['path']:
                if len(t) and blocker(t, x, y, z + STEP, z + HEIGHT)[1] is not None:
                    out.append((f.stem, leg['from'], leg['to'], round(x, 1), round(-y, 1)))
                    break
    return out


def load(slice_dir, source, box):
    tris, names = [], []

    def add(t, name):
        if len(t):
            tris.append(t)
            names.extend([name] * len(t))

    for layer in sorted(walkable_layers()):
        f = Path(slice_dir) / f'{layer}.glb'
        if f.exists():
            add(triangles(f, np.eye(4), box), layer)
    missing = []
    for e in json.loads((Path(slice_dir) / 'structures.json').read_text())['structures']:
        m = np.array(e['matrix'], float).reshape(4, 4).T
        f = Path(source) / 'assets' / e['asset']
        if not f.exists():
            missing.append(e['asset'])
        elif math.hypot(m[0, 3] - (box[0] + box[1]) / 2, m[2, 3] - (box[2] + box[3]) / 2) < 150:
            # Unreal places the master by position and yaw only (import_masters.py), as the web does.
            add(triangles(f, m, box), e['id'])
    return np.concatenate(tris), names, missing


def first_hit(tri, a, b):
    """Distance in metres from a to the first triangle on the way to b, or None."""
    d = b - a
    e1, e2, s = tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0], a - tri[:, 0]
    h, q = np.cross(d, e2), np.cross(s, e1)
    with np.errstate(all='ignore'):
        f = 1 / np.einsum('ij,ij->i', e1, h)
        u, v, t = f * np.einsum('ij,ij->i', s, h), f * (q @ d), f * np.einsum('ij,ij->i', e2, q)
        t = t[np.isfinite(t) & (u >= 0) & (v >= 0) & (u + v <= 1) & (t >= 0) & (t <= 1)]
    return float(t.min() * np.linalg.norm(d)) if len(t) else None


RAY_BEFORE, RAY_AFTER = 0.10, 0.40       # a ray meets its blade or leaf after this far, and goes on this far


def plant_rays(slice_dir, source, each=8):
    """Lines through blades of grass and leaves: [(name, from, to, metres to what is solid behind, or None)].

    A mesh's per-section collision switch can be lost when the mesh is rebuilt, and nothing would say so.
    The packaged app traces these lines (-ChicagoTraces=): one that stops at the plant shows it is solid.
    """
    out, whole = [], (-math.inf, math.inf, -math.inf, math.inf)
    for e in json.loads((Path(slice_dir) / 'structures.json').read_text())['structures']:
        f = Path(source) / 'assets' / e['asset']
        soft = [m for m in materials(f) if slice_rules.is_soft(m)] if f.exists() else []
        if not soft:
            continue
        m = np.array(e['matrix'], float).reshape(4, 4).T
        grown = {name: triangles(f, m, whole, name) for name in soft}
        every = np.concatenate(list(grown.values()))
        lo, hi = every.min((0, 1))[:2] - 1, every.max((0, 1))[:2] + 1
        solid, _, _ = load(slice_dir, source, (lo[0], hi[0], lo[1], hi[1]))      # the house next door too
        low, high = solid.min(1), solid.max(1)
        for name, plants in grown.items():
            got = 0
            for t in plants[np.linspace(0, len(plants) - 1, min(len(plants), each * 6)).astype(int)] if len(plants) else ():
                c, n = t.mean(0), np.cross(t[1] - t[0], t[2] - t[0])
                n = n / max(np.linalg.norm(n), 1e-12) * (1 if n[2] >= 0 else -1)
                d = n + [0, 0, 1.0]                   # from above, so that a blade's ray goes on to the ground
                d /= np.linalg.norm(d)
                a, b = np.round(c + d * RAY_BEFORE, 4), np.round(c - d * RAY_AFTER, 4)
                behind = first_hit(solid[((high >= np.minimum(a, b)) & (low <= np.maximum(a, b))).all(1)], a, b)
                if behind is not None and behind < RAY_BEFORE + 0.012:
                    continue                          # stopped before the plant or just behind it: it would tell nothing
                out.append((f"{e['id']} {name}", a, b, behind))
                got += 1
                if got == each:
                    break
    return out


def rays_argument(rays):
    return '-ChicagoTraces=' + ';'.join(','.join(f'{v:.4f}' for p in (a, b) for v in (p[0], -p[1], p[2])) for _, a, b, _ in rays)


def solid_plants(rays, text):
    """What the app's log says of those lines: [] when every one passed its plant."""
    said = {int(i): float(cm) / 100 for i, cm in re.findall(r'CHICAGO_TRACE (\d+) cm=(\S+)', text)}
    out = []
    for i, (name, _, _, behind) in enumerate(rays):
        got = said.get(i)
        if got is None:
            out.append(f'{name}: line {i} was not traced')
        elif abs(got - (-0.01 if behind is None else behind)) > 0.005:
            out.append(f'{name}: line {i} stops after {got * 100:.1f} cm, '
                       + ('nothing solid is there' if behind is None else f'the solid behind it is at {behind * 100:.1f} cm')
                       + (' (the plant itself is at 10 cm: it is solid)' if abs(got - RAY_BEFORE) < 0.005 else ''))
    return out


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--slice-dir', type=Path)
    p.add_argument('--route', type=Path, required=True)
    p.add_argument('--source', type=Path, default=HERE.parents[2], help='chicago/4d, whose assets/gltf holds the masters')
    p.add_argument('--json', type=Path)
    p.add_argument('--print-inline', action='store_true', help='print the route for -ChicagoWalkPoints= and stop')
    a = p.parse_args()
    if not a.slice_dir and not a.print_inline:
        p.error('--slice-dir is needed to check a route')
    route = read_route(a.route)
    if a.print_inline:
        print(inline(a.route))
        return
    stamp = json.loads((a.slice_dir.expanduser() / 'export.json').read_text())
    bad, named = anchor_problems(route, a.source, stamp['year'])
    # The walk starts where the app does, at the web camera, and reaches the first waypoint on foot.
    route.insert(0, ('start', stamp['pose']['walker']['e'], stamp['pose']['walker']['n'], 0.0))
    e = [r[1] for r in route]
    n = [r[2] for r in route]
    box = (min(e) - 2, max(e) + 2, -max(n) - 2, -min(n) + 2)
    tri, names, missing = load(a.slice_dir.expanduser(), a.source, box)
    ok, legs = check(route, tri, names)
    through = ghosts(legs, a.slice_dir.expanduser(), box)
    for g in legs:
        del g['path']
    total = sum(math.dist(p[1:3], q[1:3]) for p, q in zip(route, route[1:]))
    for g in legs:
        print(('ok   ' if g['ok'] else 'STOP ') + f"{g['from']} -> {g['to']}: {g['length_m']} m, up {g['max_step_up_m']}, "
              f"down {g['max_step_down_m']}, on {'/'.join(g['floor_layers'][:3])}"
              + ('' if g['ok'] else f"; {g['why']} at {g['stopped_at']} after {g['after_m']} m {g.get('blocker_z', '')}"))
    for m in missing:
        print('MISSING master ' + m)
    for b in bad:
        print('ANCHOR ' + b)
    for g in through:
        print('THROUGH drawn %s, which has no collision, between %s and %s at %s, %s' % g)
    good = ok and not missing and not bad
    print(f"{'ROUTE CLEAR' if good else 'ROUTE NOT CLEAR'}: {total:.1f} m, {len(tri)} triangles read near it, "
          f"{named} waypoints held to the scene's anchors")
    if a.json:
        a.json.write_text(json.dumps({'ok': good, 'anchors': bad, 'through_drawn_layers': through, 'length_m': round(total, 2), 'legs': legs, 'missing': missing}, indent=2) + '\n')
    sys.exit(0 if good else 1)


if __name__ == '__main__':
    main()
