"""Floors that face down are turned up in a copy, so that a walker stands on them (T-3910).

Two-sided collision makes a street or a deck solid whichever way it is wound, but the engine's
walker reads the direction of the face it stands on: on one that faces down it slides, falling,
and never lands. ../Scripts/ground_contact.py `floors_up` turns such faces, and only under a
material that draws both sides, because a face under a one-sided one is a true underside. This
says which parts of a tiles export that rule is for. Pure Python: run_tiles.py makes the copies
before the editor starts, and neither the export nor a committed master is touched.
"""
import json
import struct
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'Scripts'))
import ground_contact  # noqa: E402

#: Baked onto the ground from above, so their own material is not in the export. The web draws
#: the streets on both sides (streets.js); its yards and worked bank have true undersides.
BOTH_SIDES = {'streets'}


def _split(raw):
    size = struct.unpack_from('<I', raw, 12)[0]
    return json.loads(raw[20:20 + size]), raw[20 + size:]


def _join(doc, rest):
    head = json.dumps(doc, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    return struct.pack('<4sII', b'glTF', 2, 20 + len(head) + len(rest)) + struct.pack('<I4s', len(head), b'JSON') + head + rest


def tile_copy(path, out, two_sided):
    """A tile's meshes with the floors of `two_sided` ({mesh name}) turned; how many faces were.
    Every other mesh, and every material's name, stays as it was."""
    doc, rest = _split(path.read_bytes())
    names = [m['name'] for m in doc['materials']]
    prims = [(m['name'] in two_sided, p) for m in doc['meshes'] for p in m['primitives']]
    was = [p['material'] for _, p in prims]
    doc['materials'] = [{'name': 'one'}, {'name': 'both', 'doubleSided': True}]
    for both, p in prims:
        p['material'] = int(both)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(_join(doc, rest))
    raw, turned = ground_contact.floors_up(out)
    if not turned:
        out.unlink()
        return 0
    doc, rest = _split(raw)
    doc['materials'] = _split(path.read_bytes())[0]['materials']
    assert [m['name'] for m in doc['materials']] == names
    for p, m in zip((p for mesh in doc['meshes'] for p in mesh['primitives']), was):
        p['material'] = m
    out.write_bytes(_join(doc, rest))
    return turned


def _one(job):
    unit, path, out, two_sided = job
    if two_sided is None:            # a building master says itself which of its materials draw both sides
        raw, turned = ground_contact.floors_up(path)
        if turned:
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_bytes(raw)
    else:
        turned = tile_copy(path, out, two_sided)
    # A face the web itself draws dark is not this step's; one more than that is.
    return unit, str(out), turned, ground_contact.dark_floors(out) - ground_contact.dark_floors(path) if turned else 0


def turn(m, export, source, masters, units, walkable, into):
    """{unit: {'file', 'turned', 'dark'}} for the units that have a floor to turn."""
    sides, jobs = {}, []

    def both(name):
        if name not in sides:
            p = export / f'materials/{name}.glb'
            sides[name] = p.is_file() and any(x.get('doubleSided') for x in _split(p.read_bytes())[0].get('materials', []))
        return sides[name]
    for u in units:
        if u in masters:
            jobs.append((u, source / masters[u], into / u / Path(masters[u]).name, None))
        elif u.startswith('tiles/'):
            path = export / u / 'tile.glb'
            floors = {r['name'] for r in m['tiles'][u[6:]]['meshes'] if r['layer'] in BOTH_SIDES or (r['layer'] in walkable and both(r['material']))}
            if floors and path.is_file():
                jobs.append((u, path, into / u / 'tile.glb', floors))
    with ProcessPoolExecutor(max_workers=4) as pool:
        return {u: {'file': f, 'turned': n, 'dark': d} for u, f, n, d in pool.map(_one, jobs, chunksize=8) if n}


def self_test():
    """A two-sided floor wound face down beside a wall whose corners it shares, and the same
    floor under a one-sided material: the first is turned and lit, the wall and the second stay."""
    import tempfile
    pos = [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, -1, 0, 1, -1, 0]
    nrm = [0, -1, 0] * 4 + [0, 0, -1] * 2
    data = struct.pack('<18f', *pos) + struct.pack('<18f', *nrm) + struct.pack('<12I', 0, 1, 2, 0, 2, 3, 0, 4, 1, 1, 4, 5)
    acc = [{'bufferView': i, 'componentType': 5126, 'count': 6, 'type': 'VEC3'} for i in (0, 1)] + [{'bufferView': 2, 'componentType': 5125, 'count': 12, 'type': 'SCALAR'}]
    part = {'attributes': {'POSITION': 0, 'NORMAL': 1}, 'indices': 2}
    doc = {'asset': {'version': '2.0'}, 'buffers': [{'byteLength': len(data)}], 'accessors': acc,
           'bufferViews': [{'buffer': 0, 'byteOffset': o, 'byteLength': n} for o, n in ((0, 72), (72, 72), (144, 48))],
           'materials': [{'name': 'a', 'doubleSided': True}, {'name': 'b'}],
           'meshes': [{'name': 'deck', 'primitives': [{**part, 'attributes': dict(part['attributes']), 'material': 0}]},
                      {'name': 'under', 'primitives': [{**part, 'attributes': dict(part['attributes']), 'material': 1}]}], 'nodes': [{'mesh': 0}, {'mesh': 1}]}

    def faces(raw):
        d, rest = _split(raw)
        base, out = len(raw) - len(rest) + 8, []
        for m in d['meshes']:
            p = m['primitives'][0]
            v, n, i = (ground_contact._accessor(d, raw, base, k, w) for k, w in ((p['attributes']['POSITION'], 3), (p['attributes']['NORMAL'], 3), (p['indices'], 1)))
            out.append([([tuple(v[3 * k:3 * k + 3]) for k in i[t:t + 3]], [n[3 * k + 1] for k in i[t:t + 3]]) for t in range(0, len(i), 3)])
        return out
    with tempfile.TemporaryDirectory() as d:
        a = Path(d) / 'a.glb'
        a.write_bytes(_join(doc, struct.pack('<I4s', len(data), b'BIN\0') + data))
        raw, turned = ground_contact.floors_up(a)
        was, now = faces(a.read_bytes()), faces(raw)
        assert turned == 2, turned
        assert all(sorted(p) == sorted(q) and p != q and min(n) > 0 for (p, _), (q, n) in zip(was[0][:2], now[0][:2])), 'the floor is turned and lit'
        assert now[0][2:] == was[0][2:] and now[1] == was[1], 'the wall and the one-sided floor stay'
        b = Path(d) / 'b.glb'
        b.write_bytes(raw)
        assert ground_contact.floors_up(b)[1] == 0, 'a second time there is nothing to turn'
        assert tile_copy(a, Path(d) / 'c/tile.glb', {'under'}) == 2 and tile_copy(a, Path(d) / 'd/tile.glb', set()) == 0
        assert [m['name'] for m in _split((Path(d) / 'c/tile.glb').read_bytes())[0]['materials']] == ['a', 'b']
    print('tile_floors self-test: a shared corner, a true underside and a second pass hold')


if __name__ == '__main__':
    self_test()
