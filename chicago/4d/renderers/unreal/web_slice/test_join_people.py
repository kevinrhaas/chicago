#!/usr/bin/env python3
"""Hold the joined dresses (join_people.py) to what the engine needs of them. No engine is needed.

    /usr/bin/python3 test_join_people.py --export <dir with LIFE.json>

It joins every dress of the export into a folder that is thrown away and compares each joined vertex with the piece it
came from: its garment's number, and the colour it shows when nobody gives it another one. Then it moves each dress and looks
for what comes out through the garment over it, and for skin where everybody has cloth.
"""
import argparse
import sys
import tempfile
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import join_people  # noqa: E402
import life_bundle as lb  # noqa: E402
from join_people import ASSETS, Glb, join, layer, linear, sources, srgb, surface_of  # noqa: E402
from life_read import played  # noqa: E402

p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
p.add_argument('--export', type=Path, required=True)
p.add_argument('--uncut', action='store_true', help='leave under every garment what lies there: the two checks for that must then fail')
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


PIXEL_M, MOMENTS, TORN_CM2 = .006, (0, .13, .27, .41), 12
STRIDE, BARE_CM2 = (.08, .24, .4, .48, .64, .72, .8, .96), 12


def under_face(x, y, shape):
    """The pixels of a picture that a face lies over, and the shares of its three corners in each."""
    (xa, xb, xc), (ya, yb, yc) = x, y
    d = (yb - yc) * (xa - xc) + (xc - xb) * (ya - yc)
    gx, gy = np.meshgrid(np.arange(max(0, np.ceil(min(x))), min(shape[1] - 1, np.floor(max(x))) + 1, dtype=int), np.arange(max(0, np.ceil(min(y))), min(shape[0] - 1, np.floor(max(y))) + 1, dtype=int))
    if abs(d) < 1e-9 or not gx.size:
        return np.zeros(0, int), np.zeros(0, int), np.zeros((0, 3))
    u, v = ((yb - yc) * (gx - xc) + (xc - xb) * (gy - yc)) / d, ((yc - ya) * (gx - xc) + (xa - xc) * (gy - yc)) / d
    on = (u >= 0) & (v >= 0) & (u + v <= 1)
    return gy[on], gx[on], np.stack([u, v, 1 - u - v], 2)[on]


def bare(near, g):
    """Square centimetres of skin that somebody sees between knee and hip of a walker, from the worst of twelve sides. Everybody in the town has cloth there.
    `torn` cannot tell: it asks for skin just before a cloth that looks the same way, and between the legs no cloth does."""
    skin = near.j['skins'][0]
    names = [near.j['nodes'][k]['name'] for k in skin['joints']]
    inverse = near.real(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    arm = np.array([any(x in b for x in ('arm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky', 'clavicle')) for b in names])
    knee, hip = (np.linalg.inv(inverse[next(k for k, b in enumerate(names) if what in b)])[1, 3] for what in ('calf', 'pelvis'))
    faces, worst = [], (0, '')
    for prim in g.j['meshes'][0]['primitives']:
        at, i = prim['attributes'], g.raw(prim['indices'])[0].reshape(-1, 3).astype(int)
        j, w = g.raw(at['JOINTS_0'])[0].astype(int), g.real(at['WEIGHTS_0'])
        i = i[(w * arm[j]).sum(1)[i].max(1) <= .3]
        faces.append((g.real(at['POSITION'])[i], j[i], w[i], np.full(len(i), g.j['materials'][prim['material']]['name'] == 'skin')))
    v, j, w, is_skin = (np.concatenate(x) for x in zip(*faces))
    moves = played(near, f"{near.j['nodes'][-1]['name']}_walk")[1]
    for share in STRIDE:
        bone = np.einsum('kab,kbc->kac', moves[int(share * (len(moves) - 1))][skin['joints']], inverse)
        m_ = np.einsum('fck,fckab->fcab', w, bone[j])
        at = np.einsum('fcab,fcb->fca', m_[..., :3, :3], v) + m_[..., :3, 3]
        at, whose = (x[(at[..., 1].max(1) > knee - .1) & (at[..., 1].min(1) < hip + .1)] for x in (at, is_skin))
        for side in range(0, 360, 30):
            turn = np.radians(side)
            x = at[..., 0] * np.cos(turn) - at[..., 2] * np.sin(turn)
            x, y, z = (x - x.mean()) / PIXEL_M + 150, (at[..., 1] - knee + .05) / PIXEL_M, at[..., 0] * np.sin(turn) + at[..., 2] * np.cos(turn)
            deep, seen_skin = np.full((int((hip - knee + .1) / PIXEL_M), 300), -9.), np.zeros((int((hip - knee + .1) / PIXEL_M), 300), bool)
            for f in range(len(x)):
                row, column, part = under_face(x[f], y[f], deep.shape)
                h = part @ z[f]
                first = h > deep[row, column]
                deep[row[first], column[first]], seen_skin[row[first], column[first]] = h[first], whose[f]
            worst = max(worst, (round(float(seen_skin.sum() * (PIXEL_M * 100) ** 2), 1), f'walk at {share}, {side} degrees round'))
    return worst


def torn(near, g, pieces):
    """Walking and talking, from the front and from behind: how much of a piece stands out through a garment worn over it, as square centimetres of the worst picture.
    Arms and hands are left out, which may well be before a skirt, and bands, which a bodice's hem lies over. `near` is the dress's first file, which has the movements."""
    skin = near.j['skins'][0]
    names = [near.j['nodes'][k]['name'] for k in skin['joints']]
    inverse = near.real(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
    arm = np.array([any(x in b for x in ('arm', 'hand', 'thumb', 'index', 'middle', 'ring', 'pinky', 'clavicle')) for b in names])
    axis = np.linalg.inv(inverse[names.index('pelvis')])[:3, 3] * [1, 0, 1]
    corners, worst = [], (0, '')
    for prim in g.j['meshes'][0]['primitives']:
        at, i = prim['attributes'], g.raw(prim['indices'])[0].reshape(-1, 3).astype(int)
        if (surface := g.j['materials'][prim['material']]['name']) == 'hair':
            continue
        whose = np.repeat(np.arange(len(pieces[surface])), [k for _, k in pieces[surface]])[i[:, 0]]
        high = g.real(at['POSITION'])[i][..., 1]
        number = np.array([layer(x) if (whose == k).any() and np.ptp(high[whose == k]) >= join_people.BAND_M else None for k, (x, _) in enumerate(pieces[surface])], float)[whose]
        j, w = g.raw(at['JOINTS_0'])[0].astype(int), g.real(at['WEIGHTS_0'])
        number[(w * arm[j]).sum(1)[i].max(1) > .3] = np.nan
        # Some pieces have their normals turned inwards (join_people.py, joined).
        v_, n_ = g.real(at['POSITION'])[i], g.real(at['NORMAL'])[i]
        for k in set(whose):
            mine = whose == k
            outwards = ((v_[mine] - axis) * n_[mine])[..., [0, 2]].sum()
            n_[mine] *= 1 if outwards > 0 else -1
        keep = ~np.isnan(number)
        corners.append((v_[keep], n_[keep], j[i[keep]], w[i[keep]], number[keep]))
    v, n, j, w, number = (np.concatenate(x) for x in zip(*corners))
    for clip in ('walk', 'talk'):
        moves = played(near, f"{near.j['nodes'][-1]['name']}_{clip}")[1]
        for share in MOMENTS:
            bone = np.einsum('kab,kbc->kac', moves[int(share * (len(moves) - 1))][skin['joints']], inverse)
            m_ = np.einsum('fck,fckab->fcab', w, bone[j])
            at = np.einsum('fcab,fcb->fca', m_[..., :3, :3], v) + m_[..., :3, 3]
            way = np.einsum('fcab,fcb->fa', m_[..., :3, :3], n)
            for side in (1, -1):
                # The nearest face of each layer that looks this way, pixel by pixel.
                x, y, z = at[..., 0] * side / PIXEL_M + 200, at[..., 1] / PIXEL_M + 10, at[..., 2] * side
                deep = {k: np.full((400, 400), -9.) for k in sorted(set(number))}
                for f in np.flatnonzero(way[:, 2] * side > .3 * np.linalg.norm(way, axis=1)):
                    row, column, part = under_face(x[f], y[f], (400, 400))
                    layer_, h = deep[number[f]], part @ z[f]
                    layer_[row, column] = np.maximum(layer_[row, column], h)
                out = np.zeros((400, 400), bool)
                for k in deep:
                    for over in (q for q in deep if q > k):
                        out |= (deep[k] > deep[over] + .001) & (deep[k] < deep[over] + .05)
                worst = max(worst, (round(float(out.sum() * (PIXEL_M * 100) ** 2), 1), f"{clip} at {share}, {'front' if side > 0 else 'back'}"))
    return worst


if a.uncut:
    join_people.cut_under = join_people.hang = lambda parts: None
m = lb.verify(a.export)
with tempfile.TemporaryDirectory() as tmp:
    for name, dress in sorted(m['dresses'].items()):
        said = join(a.export / dress['file'], tmp, ASSETS)
        owned = [g for q in m['people'] if q['dress'] == name for g in q['looks']['colours']]
        check(f'{name}: every garment somebody has in a colour of their own has a number', set(owned) <= set(said['garments']), f"{len(said['garments'])} numbers")
        wrong, far, count, kept = [], [], 0, {}
        files = sources(a.export / dress['file'], ASSETS)[2]
        for level, row in enumerate(said['levels']):
            joined, was = Glb(Path(tmp) / row['file']), Glb(files[level])
            for prim in joined.j['meshes'][0]['primitives']:
                surface = joined.j['materials'][prim['material']]['name']
                mine = joined.real(prim['attributes']['TEXCOORD_1'])
                ids = np.round(mine[:, 0] * 16 - .5).astype(int)
                if abs(mine[:, 0] * 16 - .5 - ids).max() > 1e-4:
                    wrong.append(f'level {level} {surface}: a number that is none')
                # A piece keeps its corners in their order, and has those after them that its faces were split at.
                want = [(material, len(was.real(part['attributes']['POSITION']))) for node in was.j['nodes'] if 'mesh' in node for part in was.j['meshes'][node['mesh']]['primitives']
                        if surface_of(material := was.j['materials'][part['material']]['name']) == surface]
                have = row['pieces'][surface]
                whose = np.repeat([said['garments'].index(x) + 1 if x in said['garments'] else 0 for x, _ in have], [k for _, k in have])
                if [x for x, _ in want] != [x for x, _ in have] or any(k < least for (_, k), (_, least) in zip(have, want)) or len(whose) != len(ids) or (whose != ids).any():
                    wrong.append(f'level {level} {surface}: {sum(k for _, k in want)} corners, {len(ids)} joined')
                if not level:
                    kept[surface] = np.concatenate([np.arange(k) < least for (_, k), (_, least) in zip(have, want)])
                count += len(ids)
            if not level:      # the farther levels wear the dress's own colours (join_people.py), not their files'
                old = [(surface_of(was.j['materials'][q['material']]['name']), *shown(was, q)) for nd in was.j['nodes'] if 'mesh' in nd for q in was.j['meshes'][nd['mesh']]['primitives']]
                for prim in joined.j['meshes'][0]['primitives']:
                    surface = joined.j['materials'][prim['material']]['name']
                    rows = [(c, k) for s, c, k in old if s == surface]
                    c, k = np.concatenate([r[0] for r in rows]), np.concatenate([r[1] for r in rows])
                    now = shown(joined, prim)[0][kept[surface]]
                    far.append((surface, float(abs(now - c)[k].mean())))
        vest = [i + 1 for i, g in enumerate(said['garments']) if 'waistcoat' in g]
        if vest and not any('coat' in g.replace('waistcoat', '') for g in said['garments']):
            over = [over_the_shoulder(Glb(Path(tmp) / row['file']), vest[0], [i + 1 for i, g in enumerate(said['garments']) if 'shirt' in g or 'braces' in g]) for row in said['levels']]
            check(f'{name}: its waistcoat runs unbroken over both shoulders at all three levels', all(wide >= STRAP_M and poke <= .05 for row in over for wide, poke in row.values()), f'metres at its narrowest, and the share the shirt or the skin stands out of, level by level: {over}')
        out = [torn(Glb(Path(tmp) / said['levels'][0]['file']), Glb(Path(tmp) / row['file']), row['pieces']) for row in said['levels']]
        check(f'{name}: nothing comes out through the garment over it, walking or talking', max(out)[0] <= TORN_CM2, f'square centimetres of the worst picture, level by level: {out}')
        out = [bare(Glb(Path(tmp) / said['levels'][0]['file']), Glb(Path(tmp) / row['file'])) for row in said['levels']]
        check(f'{name}: and no skin shows between knee and hip, from any side', max(out)[0] <= BARE_CM2, f'square centimetres of the worst picture, level by level: {out}')
        check(f'{name}: every corner of its three levels says whose it is', not wrong, '; '.join(wrong[:3]) or f'{count} corners')
        check(f'{name}: and without other colours it shows its own', max(d for _, d in far) < 1.5, ', '.join(f'{s} {d:.2f}' for s, d in far) + ' of 255 off on average')
print(f'{len(bad)} failed' if bad else 'all passed')
sys.exit(bool(bad))
