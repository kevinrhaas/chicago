"""Where a structure meets the ground: the feet, the height it stands at, and the contact error (T-1473).

Pure Python, no `unreal` and no Blender. `import_scene.py` stands the town with `stand()`;
`verify_scene.py` (terrain traces in the level) and `tools/check_unreal_ground_contact.py`
(the committed heightfield) hold the result to `contact()`. The two halves read different
things on purpose: `stand()` reads the mesh's feet, `contact()` the record's footprint and
doors, so the check is not the placement formula said twice.

The frame is the GLB's own: metres, x east, y up, z south, y = 0 at the base of the walls
(docs/GLB-CONTRACT.md). A bearing turns it clockwise seen from above, as the web's
`bearingToYaw` does and as a positive Unreal yaw does in the (x, z, y) * 100 import frame.
"""
import array
import json
import math
import struct

#: renderers/web/js/building-feet.js, the same three numbers.
FOOT_Y = 0.05
FOOT_STEP_M = 1.0
FOOT_CELL_M = 0.5

#: How each archetype meets the ground. One height offset does not fit them all, and a new
#: archetype is refused until somebody says which of these it is.
#:   feet   stands at the lowest ground under its feet and its origin, as buildings.js
#:          `groundUnder` does: walls, stockade pickets, tents and wagons.
#:   water  y = 0 is the design water surface, so it stands at 0 and reads no ground.
STANDS_ON = {
    'log_dwelling': 'feet', 'outbuilding': 'feet', 'frame_dwelling': 'feet',
    'frame_storefront': 'feet', 'frame_tavern': 'feet', 'fort_structure': 'feet',
    'palisade': 'feet', 'camp': 'feet',
    'bridge_timber': 'water', 'pier_crib': 'water',
}

#: Contact limits, metres. A wall line wholly below grade by more than WALL_M is sunk, and one
#: standing clear of the ground by more than WALL_M shows daylight. DOOR_M is AGENTS.md
#: rule 11's bar of about a foot: the ground at a door this far over its base buries it.
WALL_M = 0.05
DOOR_M = 0.30
WALL_STEP_M = 0.5

#: What is past a limit in the web renderer too, at the same height, with the ceiling it is held
#: to. An entry is a known fault, not a pass: `failures()` refuses one the scene no longer needs.
KNOWN = {
    ('fort_dearborn_palisade', 'sunk'): (1.25, 'one rigid 53 m stockade, bedded at the few north-west '
                                         'bastion pickets that overhang the mound; needs each picket set '
                                         'in its own ground, in the shared generator'),
    ('green_tree_tavern', 'sunk'): (0.20, 'bedded at its low boarding range, which stands outside the '
                                    'footprint polygon'),
    ('recon_1835_core_c2_046', 'door'): (0.58, 'ground_contact: approach_not_modelled (T-3605)'),
    ('recon_1835_core_c3_034', 'door'): (0.58, 'ground_contact: approach_not_modelled (T-3605)'),
    ('recon_1835_core_c3_045', 'door'): (0.66, 'ground_contact: approach_not_modelled (T-3605)'),
    ('fort_dearborn_wash_house', 'door'): (0.47, 'ground_contact declared on the record'),
    ('beaubien_barn', 'door'): (0.36, 'ground_contact declared on the record'),
    ('chappel_infant_school', 'door'): (0.35, 'door on the uphill side of 0.30 m of relief'),
}

# Faults of the drawn ground alone. The page and this rule stand a building on the heightfield
# (bilinear between its cells); the ground that is drawn is two flat triangles a cell, up to a few
# centimetres away on a bank. Only the check that traces the drawn ground sees these.
KNOWN_DRAWN = {
    ('chappel_infant_school', 'sunk'): (0.08, 'the drawn triangle on its bank is 0.054 m over the '
                                              'heightfield; the same in the web'),
}

_FLOAT, _U32, _U16 = 5126, 5125, 5123
_CODE = {_FLOAT: ('f', 4), _U32: ('I', 4), _U16: ('H', 2)}
_ITEM = {5120: 1, 5121: 1, 5122: 2, _U16: 2, _U32: 4, _FLOAT: 4}
_WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def _read_glb(path):
    raw = path.read_bytes()
    magic, _, _ = struct.unpack_from('<4sII', raw, 0)
    if magic != b'glTF':
        raise ValueError(f'{path.name} is not a GLB')
    size, _ = struct.unpack_from('<II', raw, 12)
    doc = json.loads(raw[20:20 + size])
    return doc, raw, 20 + size + 8


def _accessor(doc, raw, base, index, width):
    a = doc['accessors'][index]
    view = doc['bufferViews'][a['bufferView']]
    code, item = _CODE[a['componentType']]
    if view.get('byteStride') not in (None, item * width):
        raise ValueError('interleaved GLB accessors are not read here')
    start = base + view.get('byteOffset', 0) + a.get('byteOffset', 0)
    out = array.array(code)
    out.frombytes(raw[start:start + a['count'] * width * item])
    return out


def read_mesh(path):
    """`(primitives, box)`: [(positions, indices)] and the bounds, read off a committed master.

    The masters are one node with no transform and no packed attributes; anything else is
    refused, because a transform this did not apply would be a wrong foot, silently.
    """
    doc, raw, base = _read_glb(path)
    nodes = [n for n in doc['nodes'] if 'mesh' in n]
    if len(nodes) != 1 or any(k in nodes[0] for k in ('translation', 'rotation', 'scale', 'matrix')):
        raise ValueError(f'{path.name}: expected one untransformed mesh node')
    prims, lo, hi = [], [math.inf] * 3, [-math.inf] * 3
    for prim in doc['meshes'][nodes[0]['mesh']]['primitives']:
        pi = prim['attributes']['POSITION']
        pos = _accessor(doc, raw, base, pi, 3)
        idx = (_accessor(doc, raw, base, prim['indices'], 1) if 'indices' in prim
               else range(len(pos) // 3))
        prims.append((pos, idx))
        for axis in range(3):
            lo[axis] = min(lo[axis], doc['accessors'][pi]['min'][axis])
            hi[axis] = max(hi[axis], doc['accessors'][pi]['max'][axis])
    return prims, (lo, hi)


#: A floor steeper than this holds nobody (the engine's own 0.71 is the cosine of 45 degrees).
FLOOR_COS = 0.7


def floors_up(path):
    """The GLB with every floor that faces down turned to face up, and how many faces were turned.

    Bridges, piers, the fort's parade and many a porch are wound face down. Their materials draw
    both sides, and two-sided collision makes them solid, but the engine's walker reads the
    direction of the face it stands on: on one that faces down it slides, falling, and never
    lands. Turning a face swaps two of its corners and turns its normals up. A corner it shares
    with a face that stays keeps its normal for that face, and the turned face gets a copy of the
    corner with the normal turned: without it the floor is drawn black. Parts share their lists,
    so a changed part gets lists of its own at the end of the file; the shape is as it was.
    A face under a one-sided material is a true underside, as below a plank walk, and is left.
    """
    doc, raw, base = _read_glb(path)
    data, turned = bytearray(raw[base:base + struct.unpack_from('<I', raw, base - 8)[0]]), 0

    def append(like, chunk, **own):
        data.extend(b'\0' * (-len(data) % 4))
        doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(data), 'byteLength': len(chunk)})
        data.extend(chunk)
        old = doc['accessors'][like]
        doc['accessors'].append({**{k: old[k] for k in ('componentType', 'count', 'type')},
                                 'bufferView': len(doc['bufferViews']) - 1, **own})
        return len(doc['accessors']) - 1

    def with_copies(index, corners):
        """The accessor with a copy of each of these corners after its own."""
        old = doc['accessors'][index]
        view = doc['bufferViews'][old['bufferView']]
        size = _ITEM[old['componentType']] * _WIDTH[old['type']]
        start = base + view.get('byteOffset', 0) + old.get('byteOffset', 0)
        step = view.get('byteStride') or size
        chunk = b''.join(raw[start + step * i:start + step * i + size] for i in (*range(old['count']), *corners))
        kept = {k: old[k] for k in ('normalized', 'min', 'max') if k in old}
        return append(index, chunk, count=old['count'] + len(corners), **kept)

    for prim in (p for mesh in doc['meshes'] for p in mesh['primitives']):
        if not doc['materials'][prim['material']].get('doubleSided'):
            continue
        pos = _accessor(doc, raw, base, prim['attributes']['POSITION'], 3)
        idx = _accessor(doc, raw, base, prim['indices'], 1)
        down, up, flipped = set(), set(), []
        for t in range(0, len(idx) - 2, 3):
            a, b, c = (pos[3 * i:3 * i + 3] for i in idx[t:t + 3])
            u, v = [b[k] - a[k] for k in range(3)], [c[k] - a[k] for k in range(3)]
            n = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
            size = math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2)
            if n[1] < -FLOOR_COS * size:
                down.update(idx[t:t + 3])
                idx[t + 1], idx[t + 2] = idx[t + 2], idx[t + 1]
                flipped.append(t)
                turned += 1
            elif size > 1e-9:  # a face of no area shows nothing, and must not keep a corner's normal
                up.update(idx[t:t + 3])
        if not down:
            continue
        if 'NORMAL' in prim['attributes']:
            nrm = _accessor(doc, raw, base, prim['attributes']['NORMAL'], 3)
            for i in down - up:
                if nrm[3 * i + 1] <= 0:  # one that points up already lights the turned face
                    for k in range(3 * i, 3 * i + 3):
                        nrm[k] = -nrm[k]
            count = len(nrm) // 3
            copies = {i: count + n for n, i in enumerate(sorted(i for i in down & up if nrm[3 * i + 1] < 0))}
            if copies:
                if count + len(copies) > 0xffff and idx.typecode == 'H':
                    idx = array.array('I', idx)
                for t in flipped:
                    for k in range(t, t + 3):
                        idx[k] = copies.get(idx[k], idx[k])
                nrm.extend([-v for i in copies for v in nrm[3 * i:3 * i + 3]])
                for name in [n for n in prim['attributes'] if n != 'NORMAL']:
                    prim['attributes'][name] = with_copies(prim['attributes'][name], copies)
            prim['attributes']['NORMAL'] = append(prim['attributes']['NORMAL'], nrm.tobytes(), count=len(nrm) // 3)
        prim['indices'] = append(prim['indices'], idx.tobytes(), componentType=_U32 if idx.typecode == 'I' else _U16)
    if not turned:
        return raw, 0
    data.extend(b'\0' * (-len(data) % 4))
    doc['buffers'][0]['byteLength'] = len(data)
    head = json.dumps(doc, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    return (struct.pack('<4sII', b'glTF', 2, 28 + len(head) + len(data))
            + struct.pack('<I4s', len(head), b'JSON') + head
            + struct.pack('<I4s', len(data), b'BIN\0') + bytes(data)), turned


def dark_floors(path):
    """Faces that point up whose stored normals point down: they would be drawn black."""
    doc, raw, base = _read_glb(path)
    dark = 0
    for prim in (p for mesh in doc['meshes'] for p in mesh['primitives'] if 'NORMAL' in p['attributes']):
        pos, nrm = (_accessor(doc, raw, base, prim['attributes'][k], 3) for k in ('POSITION', 'NORMAL'))
        idx = _accessor(doc, raw, base, prim['indices'], 1)
        for t in range(0, len(idx) - 2, 3):
            a, b, c = (pos[3 * i:3 * i + 3] for i in idx[t:t + 3])
            u, v = [b[k] - a[k] for k in range(3)], [c[k] - a[k] for k in range(3)]
            n = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
            size = math.sqrt(n[0] ** 2 + n[1] ** 2 + n[2] ** 2)
            dark += size > 1e-9 and n[1] > FLOOR_COS * size and min(nrm[3 * i + 1] for i in idx[t:t + 3]) < 0
    return dark


def feet_of(prims):
    """The wall feet as [(x, z)]: every triangle edge on y = 0, sampled (building-feet.js)."""
    feet = {}

    def put(x, z):
        # Math.round, which halves upward, so a cell is the browser's cell
        feet.setdefault((math.floor(x / FOOT_CELL_M + 0.5), math.floor(z / FOOT_CELL_M + 0.5)), (x, z))

    for pos, idx in prims:
        down = [abs(y) <= FOOT_Y for y in pos[1::3]]
        if not any(down):
            continue

        def edge(a, b):
            ax, az, bx, bz = pos[3 * a], pos[3 * a + 2], pos[3 * b], pos[3 * b + 2]
            n = max(1, math.ceil(math.hypot(bx - ax, bz - az) / FOOT_STEP_M))
            for s in range(n + 1):
                put(ax + (bx - ax) * s / n, az + (bz - az) * s / n)

        for t in range(0, len(idx) - 2, 3):
            a, b, c = idx[t], idx[t + 1], idx[t + 2]
            if down[a] and down[b]:
                edge(a, b)
            if down[b] and down[c]:
                edge(b, c)
            if down[c] and down[a]:
                edge(c, a)
    return list(feet.values())


def to_enu(e, n, rotation_deg, x, z):
    """A point of the structure's frame in local ENU metres."""
    a = math.radians(rotation_deg)
    c, s = math.cos(a), math.sin(a)
    return e + x * c - z * s, n - x * s - z * c


def box_grid(box, steps=4):
    """The 5 x 5 grid over the bounding box: the old rule, and the web's for a mesh with no feet."""
    (x0, _, z0), (x1, _, z1) = box
    return [(x0 + (x1 - x0) * i / steps, z0 + (z1 - z0) * j / steps)
            for i in range(steps + 1) for j in range(steps + 1)]


def stand(archetype, placement, feet, box, height):
    """The height (m) a structure's y = 0 stands at. `height(e, n)` is the ground."""
    rule = STANDS_ON.get(archetype)
    if rule is None:
        raise ValueError(f'no ground rule for archetype {archetype!r}: add it to STANDS_ON')
    if (rule == 'water') != (placement.get('vertical_anchor') == 'water'):
        raise ValueError(f'{archetype} stands on {rule} but its record is anchored to '
                         f'{placement.get("vertical_anchor")!r}')
    if placement.get('underpinning'):
        raise ValueError('an underpinned sill needs the stone underpinning.js builds; not drawn here')
    if rule == 'water':
        return 0.0
    e, n, turn = placement['local_e'], placement['local_n'], placement.get('rotation_deg') or 0.0
    return min([height(e, n)] + [height(*to_enu(e, n, turn, x, z)) for x, z in feet or box_grid(box)])


def wall_points(sidecar, feet):
    """Local ENU points along the walls: the record's own footprint, every WALL_STEP_M. A camp's
    polygon is the plot it stands in, not a wall, so a camp is read at its feet."""
    p = sidecar['placement']
    e, n, turn = p['local_e'], p['local_n'], p.get('rotation_deg') or 0.0
    ring = [(u, -v) for u, v in (sidecar.get('footprint') or {}).get('polygon') or []]
    if sidecar['archetype'] == 'camp' or len(ring) < 3:
        return [to_enu(e, n, turn, x, z) for x, z in feet]
    out = []
    for i, (ax, az) in enumerate(ring):
        bx, bz = ring[(i + 1) % len(ring)]
        k = max(1, math.ceil(math.hypot(bx - ax, bz - az) / WALL_STEP_M))
        out += [to_enu(e, n, turn, ax + (bx - ax) * j / k, az + (bz - az) * j / k) for j in range(k)]
    return out


def door_points(door):
    """The ground a visitor steps from: on the sill line and one pace out from it."""
    e, n = door['at_local_enu_m']
    a = math.radians(door['bearing_deg'])
    return [(e + math.sin(a) * d, n + math.cos(a) * d) for d in (0.0, 0.6)]


def contact(base, walls, doors, height):
    """Metres of contact error for a structure whose y = 0 stands at `base`.

    sunk    how far the LOWEST ground along the walls is over the base: every wall is buried
    gap     how far the base hangs over the lowest ground along the walls: a floating corner
    buried  the highest ground along the walls over the base: the uphill bedding (reported)
    door    the highest ground at any door over the base: a buried threshold
    """
    g = [height(*q) for q in walls]
    d = [height(*q) for door in doors for q in door_points(door)]
    return {'sunk': min(g) - base, 'gap': base - min(g), 'buried': max(g) - base,
            'door': max(d) - base if d else None}


def failures(rows, drawn=False):
    """`rows` is {id: contact()}: what is past a limit and not a known fault, and stale entries."""
    out = []
    for sid, row in rows.items():
        for kind, limit in (('sunk', WALL_M), ('gap', WALL_M), ('door', DOOR_M)):
            value = row[kind]
            if value is None or value <= limit:
                if (sid, kind) in KNOWN:
                    out.append(f'{sid}: {kind} is within {limit} m now; drop it from KNOWN')
                continue
            ceiling, why = KNOWN.get((sid, kind), (limit, None))
            if drawn:
                ceiling = max(ceiling, KNOWN_DRAWN.get((sid, kind), (0, None))[0])
            if value > ceiling:
                out.append(f'{sid}: {kind} {value:.2f} m, limit {ceiling:.2f} m')
    out += [f'{sid}: in KNOWN but not in the scene' for sid, _ in KNOWN if sid not in rows]
    return out


def has_materials(path):
    """Does any drawn primitive of the GLB name a material?"""
    return any('material' in prim for mesh in _read_glb(path)[0]['meshes'] for prim in mesh['primitives'])


def tops(prims, points):
    """Height of the highest triangle over each local (x, z), or None: what a deck should trace as."""
    out = [None] * len(points)
    for verts, index in prims:
        for k in range(0, len(index), 3):
            a, b, c = (verts[3*i:3*i+3] for i in index[k:k+3])
            d = (b[2]-c[2])*(a[0]-c[0]) + (c[0]-b[0])*(a[2]-c[2])
            if abs(d) < 1e-9:
                continue
            for j, (x, z) in enumerate(points):
                u = ((b[2]-c[2])*(x-c[0]) + (c[0]-b[0])*(z-c[2])) / d
                v = ((c[2]-a[2])*(x-c[0]) + (a[0]-c[0])*(z-c[2])) / d
                if min(u, v, 1-u-v) >= 0:
                    y = u*a[1] + v*b[1] + (1-u-v)*c[1]
                    if out[j] is None or y > out[j]:
                        out[j] = y
    return out


def load_doors(root):
    """structure id -> its doors, from the record tools/generate_entrances.py writes."""
    out = {}
    doc = json.loads((root / 'data/enclosures/town_entrance_aprons.json').read_text())
    for door in doc['entrances']:
        out.setdefault(door['structure_id'], []).append(door)
    return out
