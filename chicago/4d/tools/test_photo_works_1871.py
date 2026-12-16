#!/usr/bin/env python3
"""T-4388. Read the delivered 1871 industrial meshes, including the narrow variants."""
import json
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / 'data/context/1871'
kit = json.loads((ROOT / 'kit.json').read_bytes())
glb = (ROOT / 'kit.glb').read_bytes()
end = 20 + struct.unpack_from('<I', glb, 12)[0]
doc = json.loads(glb[20:end])
nodes = {n['name']: n for n in doc['nodes']}


def points(t, tier):
    mesh = doc['meshes'][nodes[t['nodes'][tier]]['mesh']]
    prim, = mesh['primitives']
    assert doc['accessors'][prim['indices']]['count'] == 3 * t['triangles'][tier]
    pos = doc['accessors'][prim['attributes']['POSITION']]
    view = doc['bufferViews'][pos['bufferView']]
    start = end + 8 + view.get('byteOffset', 0) + pos.get('byteOffset', 0)
    assert pos['componentType'] == 5126 and pos['type'] == 'VEC3'
    return [struct.unpack_from('<fff', glb, start + i*view.get('byteStride', 12)) for i in range(pos['count'])]


def check(t):
    w, d, h = t['width_m'], t['depth_m'], t['eave_m']
    bays = t['front_bays']
    assert t['triangles']['near'] < 500
    # Four walls, a closed roof and (on factories only) the distant stack.
    assert t['triangles']['far'] == 18 + (10 if t.get('factory') else 0)
    for tier in ['far', 'near']:
        vertices = points(t, tier)
        # Both party walls must rise to the same line even as the tier changes.
        for x in [-w/2, w/2]:
            ends = [z for a, y, z in vertices if abs(a-x) < .001 and abs(y-(h+.69)) < .001]
            assert min(ends) == -d/2 and max(ends) == d/2, t['name']
    # Each loading opening stays clear between the feet of the brick strips.
    feet = {round(x, 3) for x, y, z in vertices if abs(y-.30) < .001 and abs(z+d/2+.15) < .001}
    assert len(feet) == (bays+1)*2
    pitch = w / bays
    for i in range(bays):
        axis = -w/2 + pitch * (i + .5)
        assert all(abs(x-axis) > .35*pitch for x in feet)
    # Every sill lies directly under its own beam, even with an even bay count.
    for side in [-1, 1]:
        edges = [(x,y) for x,y,z in vertices if abs(z*side-d/2-.34) < .001]
        if t.get('factory') and side == -1:
            assert not edges
            continue
        xs, ys = zip(*edges)
        assert len(set(ys)) == 2 * (t['storeys']-1)
        beam = [x for x, y, z in vertices if z*side > d/2+1]
        assert abs(min(xs)+max(xs)-min(beam)-max(beam)) < .001
    print(t['name'], t['triangles'])


for template in kit['templates']:
    if template['id'] in ('factory', 'warehouse'):
        check(template)
        for variant in template['variants']:
            check(variant)
