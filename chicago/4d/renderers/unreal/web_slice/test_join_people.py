#!/usr/bin/env python3
"""Hold the joined dresses (join_people.py) to what the engine needs of them. No engine is needed.

    /usr/bin/python3 test_join_people.py --export <dir with LIFE.json>

It joins every dress of the export into a folder that is thrown away and compares each joined vertex with the piece it
came from: its garment's number, and the colour it shows when nobody gives it another one.
"""
import argparse
import sys
import tempfile
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import life_bundle as lb  # noqa: E402
from join_people import ASSETS, Glb, join, linear, sources, srgb, surface_of  # noqa: E402

p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
p.add_argument('--export', type=Path, required=True)
a = p.parse_args()
bad = []


def check(what, ok, more=''):
    print(('ok    ' if ok else 'FAIL  ') + what + (f'  ({more})' if more else ''), flush=True)
    bad.extend([] if ok else [what])


def shown(g, prim, uv='TEXCOORD_0'):
    """The colour of each corner as the file shows it: picture x factor, as the eye's own 0 to 255. None where it is cut away."""
    m = g.j['materials'][prim['material']]
    pbr, n = m['pbrMetallicRoughness'], len(g.real(prim['attributes']['POSITION']))
    factor = np.array(pbr.get('baseColorFactor', [1, 1, 1, 1])[:3])
    if 'baseColorTexture' not in pbr:
        return np.full((n, 3), srgb(factor) * 255), np.ones(n, bool)
    im = np.asarray(g.picture(pbr['baseColorTexture']['index']).convert('RGBA'), float) / 255
    at, (h, w) = g.real(prim['attributes'][uv]), im.shape[:2]
    px = im[np.clip((at[:, 1] * h).astype(int), 0, h - 1), np.clip((at[:, 0] * w).astype(int), 0, w - 1)]
    return srgb(linear(px[:, :3]) * factor) * 255, px[:, 3] > .5


m = lb.verify(a.export)
with tempfile.TemporaryDirectory() as tmp:
    for name, dress in sorted(m['dresses'].items()):
        said = join(a.export / dress['file'], tmp, ASSETS)
        owned = [g for q in m['people'] if q['dress'] == name for g in q['looks']['colours']]
        check(f'{name}: every garment somebody has in a colour of their own has a number', set(owned) <= set(said['garments']), f"{len(said['garments'])} numbers")
        wrong, far, count = [], [], 0
        files = sources(a.export / dress['file'], ASSETS)[2]
        for level, row in enumerate(said['levels']):
            joined, was = Glb(Path(tmp) / row['file']), Glb(files[level])
            for prim in joined.j['meshes'][0]['primitives']:
                surface = joined.j['materials'][prim['material']]['name']
                mine = joined.real(prim['attributes']['TEXCOORD_1'])
                ids = np.round(mine[:, 0] * 16 - .5).astype(int)
                if abs(mine[:, 0] * 16 - .5 - ids).max() > 1e-4:
                    wrong.append(f'level {level} {surface}: a number that is none')
                want = []
                for node in was.j['nodes']:
                    for part in was.j['meshes'][node['mesh']]['primitives'] if 'mesh' in node else ():
                        material = was.j['materials'][part['material']]['name']
                        if surface_of(material) == surface:
                            n = len(was.real(part['attributes']['POSITION']))
                            want.append(np.full(n, said['garments'].index(material) + 1 if material in said['garments'] else 0))
                want = np.concatenate(want)
                if len(want) != len(ids) or (want != ids).any():
                    wrong.append(f'level {level} {surface}: {len(want)} corners, {len(ids)} joined')
                count += len(ids)
            if not level:      # the farther levels wear the dress's own colours (join_people.py), not their files'
                old = [(surface_of(was.j['materials'][q['material']]['name']), *shown(was, q)) for nd in was.j['nodes'] if 'mesh' in nd for q in was.j['meshes'][nd['mesh']]['primitives']]
                for prim in joined.j['meshes'][0]['primitives']:
                    surface = joined.j['materials'][prim['material']]['name']
                    rows = [(c, k) for s, c, k in old if s == surface]
                    c, k = np.concatenate([r[0] for r in rows]), np.concatenate([r[1] for r in rows])
                    now = shown(joined, prim)[0]
                    far.append((surface, float(abs(now - c)[k].mean())))
        check(f'{name}: every corner of its three levels says whose it is', not wrong, '; '.join(wrong[:3]) or f'{count} corners')
        check(f'{name}: and without other colours it shows its own', max(d for _, d in far) < 1.5, ', '.join(f'{s} {d:.2f}' for s, d in far) + ' of 255 off on average')
print(f'{len(bad)} failed' if bad else 'all passed')
sys.exit(bool(bad))
