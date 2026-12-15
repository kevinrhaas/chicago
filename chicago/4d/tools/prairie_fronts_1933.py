"""1933 walkable entrances. Read stone treads in the uncompressed canonical GLB.

Build-time only. Local u,v east and north turn with the sidecar. The 1904
principal floor can be higher than the outside landing at the vestibule.
"""
import json
from pathlib import Path
import struct


def _tops(file, flags=None):
    with file.open('rb') as stream:
        stream.seek(12)
        size, _ = struct.unpack('<II', stream.read(8))
        doc = json.loads(stream.read(size))
        stream.read(8)
        data = stream.read()

    def values(i):
        a = doc['accessors'][i]
        view = doc['bufferViews'][a['bufferView']]
        count = a['count'] * (3 if a['type'] == 'VEC3' else 1)
        code = {5123: 'H', 5125: 'I', 5126: 'f'}[a['componentType']]
        return struct.unpack_from('<' + str(count) + code, data,
                                  view.get('byteOffset', 0) + a.get('byteOffset', 0))

    found = set()
    for mesh in doc['meshes']:
        for p in mesh['primitives']:
            if doc['materials'][p['material']]['name'] != 'stoop_stone':
                continue
            pos = values(p['attributes']['POSITION'])
            idx = iter(values(p['indices']))
            for i, j, k in zip(idx, idx, idx):
                h = pos[3*i+1]
                if flags is not None and .035 < h < .15:
                    # Yard flags can follow the crossfall. Keep their outer
                    # edges including the small tessellated triangles.
                    tri = [(pos[3*t], -pos[3*t+2], pos[3*t+1]) for t in (i, j, k)]
                    if all(abs(z-h) < .014 for _, _, z in tri):
                        outer = max(x for x, _, _ in tri)
                        side = sorted((y, z) for x, y, z in tri if outer-x < .001)
                        if len(side) == 2 and side[1][0]-side[0][0] > .005:
                            flags.append((outer, *side[0], *side[1]))
                if not .08 < h < 3.5 or abs(pos[3*j+1]-h) > .0001 or abs(pos[3*k+1]-h) > .0001:
                    continue
                x = [pos[3*n] for n in (i, j, k)]
                y = [-pos[3*n+2] for n in (i, j, k)]
                if max(x)-min(x) >= .13 and max(y)-min(y) >= .13:
                    found.add(tuple(round(z, 3) for z in (min(x), min(y), max(x), max(y), h)))
    return sorted(found)


def walk_end(points, wall, center):
    """Pick the streetward flag edge nearest the door, leaving out service paths."""
    if not points:
        return None
    edge = max(p[0] for p in points)
    if edge < wall + .3:
        return None
    spans = []
    # Rejoin adjacent stone edges before selecting the opening.
    for _, y, h, Y, H in sorted((p for p in points if edge-p[0] < .001), key=lambda p: p[1]):
        if not spans or y-spans[-1][1] > .005:
            spans.append([y, Y, min(h, H), max(h, H)])
        else:
            end = spans[-1]
            end[1:] = max(end[1], Y), min(end[2], h, H), max(end[3], h, H)
    candidates = [s for s in spans if .9 <= s[1]-s[0] <= 3.01]
    if not candidates:
        return None
    low, high, z, Z = min(candidates, key=lambda s: abs((s[0]+s[1])/2-center))
    return [round(v, 3) for v in (edge, low, high, (z+Z)/2)]


def front(sidecar, assets=None, flags=None):
    """Return local bounds, ground floor, stories, roof, verified flight, bays."""
    p = sidecar['footprint']['polygon']
    x, y = zip(*p)
    end = max(x)
    def val(key, fallback=None):
        return sidecar['attributes'].get(key, {}).get('value', fallback)
    result = [min(x), min(y), end, max(y), val('principal_floor_m', 0),
              val('stories', 2), val('roof_form', ''), None, val('front_bays')]
    if not result[4]:
        return result
    if not assets:
        assets = next(p/'assets' for p in Path(__file__).resolve().parents if (p/'assets/gltf').is_dir())
    tops = _tops(Path(assets) / sidecar['asset'], flags)
    if flags:
        # Require the front line in the entrance specification as well as
        # a physical flag. Don't use a plinth or the end of a side court.
        setback = val('entrance_kit', {}).get('k01.opening.door_leaf', {}).get('front_yard_m')
        flags[:] = [p for p in flags if setback and abs(p[0]-end-setback) < .005]
    for X, Y, U, V, h in tops:
        if abs(X-end) > .005 or V-Y < 1 or h < .2:
            continue
        for a, b, c, d, z in tops:
            if z > .19:
                continue
            n = round(h/z)
            if not 3 <= n <= 22 or abs(h/n-z) > .001:
                continue
            run = round(c-a, 3)
            if not .2 <= run <= .4 or abs(U+run*(n-1)-c) > .01:
                continue
            # A flared stair is traversable on its narrowest common strip.
            if all(any(abs(q-i*h/n) < .002 and u-.01 <= U+(n-i-.5)*run <= w+.01
                       and v <= Y+.01 and t >= V-.01 for u, v, w, t, q in tops)
                   for i in range(1, n)):
                result[7] = [Y, V, round(U-X, 3), run, n, h]
                return result
        # Dent's stairs run north parallel to the facade, into a square porch.
        if sidecar['id'] == 'dent_house_1823_prairie' and all(
                any(abs(q-.17*i) < .002 and abs(v-(Y-(10-i)*.3)) < .005
                    and abs(t-v-.3) < .005 and u <= X+.31 and w >= U-.01
                    for u, v, w, t, q in tops) for i in range(1, 10)):
            result[7] = [Y, V, round(U-X, 3), .3, 10, h, .3]
            return result
    return result
