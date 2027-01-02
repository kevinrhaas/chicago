#!/usr/bin/env python3
"""The ground people stand on, read from a tiles export for the tests, and whether both shoes of who stands have a floor.

    /usr/bin/python3 life_ground.py --export <dir with LIFE.json> --ground <export_tiles.mjs export> --source <chicago/4d>

Made without the exporter's code: the ground from the tiles' own files, the shoes from the dresses' own movements.
Exit: 0 when everybody who stands has a floor under both shoes, 1 when somebody has not.
"""
import argparse
import collections
import json
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import life_bundle as lb  # noqa: E402
from join_people import Glb  # noqa: E402
from life_read import played, still  # noqa: E402

WALKED = ('terrain', 'streets', 'yard_ground', 'frontage', 'working_bank', 'wharves', 'crossings')   # what people walk on
STEP_M = .05        # a shoe this far over or under what is drawn there has no floor


def surfaces(t, e, n):
    """The height of every one of these triangles that lies over or under (e, n)."""
    x, z = t[:, :, 0] - e, t[:, :, 2] + n
    near = (x.min(1) <= 1e-4) & (x.max(1) >= -1e-4) & (z.min(1) <= 1e-4) & (z.max(1) >= -1e-4)
    t, x, z = t[near], x[near], z[near]
    det = (z[:, 1] - z[:, 2]) * (x[:, 0] - x[:, 2]) + (x[:, 2] - x[:, 1]) * (z[:, 0] - z[:, 2])
    t, x, z, det = (v[abs(det) > 1e-9] for v in (t, x, z, det))
    u = ((z[:, 1] - z[:, 2]) * -x[:, 2] + (x[:, 2] - x[:, 1]) * -z[:, 2]) / det
    v = ((z[:, 2] - z[:, 0]) * -x[:, 2] + (x[:, 0] - x[:, 2]) * -z[:, 2]) / det
    on = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
    return [float(h) for h in (u * t[:, 0, 1] + v * t[:, 1, 1] + (1 - u - v) * t[:, 2, 1])[on]]


class Ground:
    def __init__(self, export: Path, source: Path):
        self.export, self.source, self.town = export, source, json.loads((export / 'MANIFEST.json').read_text())
        self.flat, self.models, self.rows = {}, {}, {}
        for key, tile in self.town['tiles'].items():
            file = export / f'tiles/{key}/tile.glb'
            if key == 'outer' or not file.is_file():
                continue
            g, parts = Glb(file), []
            for nd in g.j['nodes']:
                if 'mesh' in nd and nd['name'].split('__')[0] in WALKED and 'water' not in nd['name']:
                    at = np.array(nd.get('translation', (0, 0, 0)), float)
                    for pr in g.j['meshes'][nd['mesh']]['primitives']:
                        parts.append((g.real(pr['attributes']['POSITION']) + at)[g.raw(pr['indices'])[0].reshape(-1, 3).astype(int)])
            if parts:
                self.flat[key] = np.concatenate(parts) + np.array(tile['origin'], float)

    def about(self, low, high):
        """The walked ground's triangles that touch this box of [e, n]."""
        return np.concatenate([t[(t[:, :, 0].min(1) <= high[0]) & (t[:, :, 0].max(1) >= low[0]) & (t[:, :, 2].min(1) <= -low[1]) & (t[:, :, 2].max(1) >= -high[1])] for t in self.flat.values()])

    def structures(self, e, n, far=40):
        """The building models that stand near, as triangles: porches and steps are models of their own, placed in the tiles."""
        for key in sorted({f'e{math.floor((e + d) / 200)}_n{math.floor((n + c) / 200)}' for d in (-far, far) for c in (-far, far)} & set(self.flat)):
            if key not in self.rows:
                self.rows[key] = json.loads((self.export / f'tiles/{key}/instances.json').read_text())['structures']
            for i, s in enumerate(self.rows[key]):
                at = np.array(s['matrix'], float).reshape(4, 4).T
                at[:3, 3] += np.array(self.town['tiles'][key]['origin'], float) * (s.get('frame') != 'world')
                if math.dist((at[0, 3], -at[2, 3]), (e, n)) > far:
                    continue
                if (key, i) not in self.models:
                    g, parts = Glb(self.source / 'assets' / s['asset']), []
                    world = still(g)
                    for k, nd in enumerate(g.j['nodes']):
                        for pr in g.j['meshes'][nd['mesh']]['primitives'] if 'mesh' in nd else ():
                            v = g.real(pr['attributes']['POSITION'])
                            with np.errstate(all='ignore'):        # numpy's alarms on this Mac's own matrix library are false
                                parts.append((np.c_[v, np.ones(len(v))] @ (at @ world[k]).T)[:, :3][g.raw(pr['indices'])[0].reshape(-1, 3).astype(int)])
                    self.models[key, i] = np.concatenate(parts)
                yield self.models[key, i]

    def steps_at(self, e, n, y):
        """The surface nearest to y on the porches and steps of the buildings that stand near, or None."""
        return min((h for t in self.structures(e, n) for h in surfaces(t, e, n)), key=lambda h: abs(h - y), default=None)


def shoes(g, move) -> dict:
    """Where each shoe of a dress's file stands in one movement: {side: [[right, ahead], ...]}, its middle, heel and ball, metres."""
    out = {}
    world = played(g, move)[1][::15]
    for side in 'lr':
        got = []
        for nd in g.j['nodes']:
            if 'mesh' not in nd:
                continue
            sk = g.j['skins'][nd['skin']]
            bones = world[:, sk['joints']] @ g.real(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1)
            mine = np.array([g.j['nodes'][k]['name'] in (f'foot_{side}', f'ball_{side}') for k in sk['joints']])
            for pr in g.j['meshes'][nd['mesh']]['primitives']:
                v, j, w = g.real(pr['attributes']['POSITION']), g.raw(pr['attributes']['JOINTS_0'])[0].astype(int), g.real(pr['attributes']['WEIGHTS_0'])
                pick = mine[j[np.arange(len(j)), w.argmax(1)]] & (v[:, 1] < .04)
                if pick.any():
                    got.append(np.einsum('vk,tvkab,vb->tva', w[pick] / w[pick].sum(1, keepdims=True), bones[:, j[pick]], np.c_[v[pick], np.ones(pick.sum())])[..., :3].mean(0))
        sole = np.concatenate(got)          # the figure looks along +z, and its left is +x
        low, high = sole.min(0), sole.max(0)
        out[side] = [[-(low[0] + high[0]) / 2, low[2] + (high[2] - low[2]) * k] for k in (.5, .2, .75)]
    return out


def unfloored(m: dict, export: Path, ground: Ground) -> list[dict]:
    """Everybody who stands and has a shoe over or under what is drawn there: who, which shoe, and by how much at its middle, heel and ball."""
    feet, out = {}, []
    # Boards have gaps narrower than a shoe: what bears it is the highest thing under each part of it.
    part = ((0, 0), (.03, 0), (-.03, 0), (0, .03), (0, -.03))
    for q in m['people']:
        if q.get('path'):
            continue
        key = q['dress'], q['plays']
        if key not in feet:
            feet[key] = shoes(Glb(export / m['dresses'][q['dress']]['file']), q['plays'])
        (e, n, y), face, tall = q['place'], math.radians(q['heading_deg']), q['looks']['height']
        under = ground.about((e - .5, n - .5), (e + .5, n + .5))
        for side, spots in feet[key].items():
            off = []
            for right, ahead in spots:
                x = e + tall * (right * math.cos(face) + ahead * math.sin(face)), n + tall * (-right * math.sin(face) + ahead * math.cos(face))
                got = [h for d, c in part for h in surfaces(under, x[0] + d, x[1] + c) if abs(h - y) < 1.5]
                gap = max(got) - y if got else -9
                if abs(gap) > STEP_M and (h := ground.steps_at(*x, y)) is not None and abs(h - y) <= STEP_M:
                    gap = h - y
                off.append(round(gap, 3))
            if max(map(abs, off)) > STEP_M:
                out.append({'id': q['id'], 'shoe': side, 'off_m': off, 'moved': 'web_place' in q})
    return out


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for name in ('export', 'ground', 'source'):
        p.add_argument(f'--{name}', type=Path, required=True)
    a = p.parse_args()
    life = lb.verify(a.export)
    bad = unfloored(life, a.export, Ground(a.ground, a.source))
    who = collections.defaultdict(list)
    for b in bad:
        who[b['id']].append(b)
    for k, rows in sorted(who.items()):
        print(f"FAIL  {k}{' (moved for room)' if rows[0]['moved'] else ''}: " + '; '.join(f"{'left' if r['shoe'] == 'l' else 'right'} shoe {r['off_m']} m at its middle, heel and ball" for r in rows))
    print(f"{len(who)} of {sum(not q.get('path') for q in life['people'])} who stand have a shoe without a floor")
    sys.exit(bool(who))
