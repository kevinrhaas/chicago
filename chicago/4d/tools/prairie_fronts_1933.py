"""1933 walkable entrances. Read stone treads in the uncompressed canonical GLB.

Build-time only. Local u,v east and north turn with the sidecar. The 1904
principal floor can be higher than the outside landing at the vestibule.
"""
import json
from pathlib import Path
import struct


def _tops(file):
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
                if not .08 < h < 3.5 or abs(pos[3*j+1]-h) > .0001 or abs(pos[3*k+1]-h) > .0001:
                    continue
                x = [pos[3*n] for n in (i, j, k)]
                y = [-pos[3*n+2] for n in (i, j, k)]
                if max(x)-min(x) >= .13 and max(y)-min(y) >= .13:
                    found.add(tuple(round(z, 3) for z in (min(x), min(y), max(x), max(y), h)))
    return sorted(found)


def front(sidecar, assets=None):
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
    tops = _tops(Path(assets) / sidecar['asset'])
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
