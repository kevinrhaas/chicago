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


STRAP_M, FINE_M = .02, .003


def over_the_shoulder(g, number, shirts):
    """A waistcoat looked at from inside each shoulder outwards, from the back over the top to the breast: how wide its cloth is where it is narrowest, metres,
    and nought where it breaks off; and the share of it that the linen, the braces or the skin stands out of. {side: (width, share)}"""
    names = [g.j['nodes'][k]['name'] for k in g.j['skins'][0]['joints']]
    bind = np.linalg.inv(g.real(g.j['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1))[:, :3, 3]
    vest, under, out = [], [], {}
    for prim in g.j['meshes'][0]['primitives']:
        v, i = g.real(prim['attributes']['POSITION']), g.raw(prim['indices'])[0].reshape(-1, 3).astype(int)
        whose = np.round(g.real(prim['attributes']['TEXCOORD_1'])[:, 0] * 16 - .5).astype(int)[i[:, 0]]
        vest.append(v[i[whose == number]])
        under.append(v[i[np.isin(whose, shirts) | (g.j['materials'][prim['material']]['name'] == 'skin')]])
    vest, under = np.concatenate(vest), np.concatenate(under)

    def seen(tris, at, to, most):
        """How far out the last of these triangles is met by each ray, in the plane across the body at each x: 0 where none is."""
        far = np.zeros(len(at))
        for k, (o, d, m_) in enumerate(zip(at, to, most)):
            t = tris[(tris[:, :, 0].min(1) <= o[0]) & (tris[:, :, 0].max(1) >= o[0])]
            e1, e2 = t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]
            p_ = np.cross(d, e2)
            det = (e1 * p_).sum(1)
            t, e1, e2, p_, det = (x[abs(det) > 1e-12] for x in (t, e1, e2, p_, det))
            s_ = o - t[:, 0]
            u_ = (s_ * p_).sum(1) / det
            q_ = np.cross(s_, e1)
            w_, h_ = (q_ @ d) / det, (e2 * q_).sum(1) / det
            h_ = h_[(u_ >= -1e-6) & (w_ >= -1e-6) & (u_ + w_ <= 1 + 1e-6) & (h_ > 0) & (h_ < m_)]
            far[k] = h_.max() if h_.size else 0
        return far
    spine = bind[names.index('neck_01')]
    for side in 'lr':
        joint = bind[names.index(f'upperarm_{side}')]
        across = np.arange(.35, .8, FINE_M / abs(joint[0] - spine[0]))        # the neck's side is at .41 of the way to the joint, the seam's end at .625 (human-trim.js, VEST_CUT)
        about = vest[(abs(vest[:, :, 0] - (spine[0] + (joint[0] - spine[0]) * .55)) < .03).all(1)]
        middle, row, poke, count = about[:, :, 2].mean(), [], 0, 0
        for angle in np.radians(np.arange(40, 171, 3)):       # 0 is straight ahead, 90 the top, 180 straight behind
            at = np.stack([spine[0] + (joint[0] - spine[0]) * across, np.full(len(across), joint[1] - .08), np.full(len(across), middle)], 1)
            to = np.broadcast_to((0, np.sin(angle), np.cos(angle)), at.shape)
            cloth = seen(vest, at, to, np.full(len(at), .3))
            on = cloth > .05
            row.append(on)
            count += on.sum()
            poke += (seen(under, at[on], to[on], cloth[on] + .03) > cloth[on] + .004).sum()
        row = np.array(row)
        # What is over one angle and over the next is one strap: a break leaves nothing in common.
        out[side] = round(float((row[1:] & row[:-1]).sum(1).min()) * FINE_M, 3), round(float(poke) / max(1, float(count)), 3)
    return out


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
        vest = [i + 1 for i, g in enumerate(said['garments']) if 'waistcoat' in g]
        if vest and not any('coat' in g.replace('waistcoat', '') for g in said['garments']):
            over = [over_the_shoulder(Glb(Path(tmp) / row['file']), vest[0], [i + 1 for i, g in enumerate(said['garments']) if 'shirt' in g or 'braces' in g]) for row in said['levels']]
            check(f'{name}: its waistcoat runs unbroken over both shoulders at all three levels', all(wide >= STRAP_M and poke <= .05 for row in over for wide, poke in row.values()), f'metres at its narrowest, and the share the shirt or the skin stands out of, level by level: {over}')
        check(f'{name}: every corner of its three levels says whose it is', not wrong, '; '.join(wrong[:3]) or f'{count} corners')
        check(f'{name}: and without other colours it shows its own', max(d for _, d in far) < 1.5, ', '.join(f'{s} {d:.2f}' for s, d in far) + ' of 255 off on average')
print(f'{len(bad)} failed' if bad else 'all passed')
sys.exit(bool(bad))
