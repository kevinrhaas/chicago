#!/usr/bin/env python3
"""Find the camera a photograph was taken with from points whose places are known.

  python3 tools/solve_city_camera.py points.json [--write view.json]

points.json: {"image_px": [w, h], "points": [{"name", "uvy": [u, v, y], "px": [x, y], "weight"?}],
  "free": ["focal", "rise", "shift", "roll"], "lines": [...], "start": {"eye": [u, v, y], "look": [u, v, y], "focal_px"?}}
(u, v) are plan metres in the building's frame and y is height; px is measured on the picture from its
top left. `rise` and `shift` let the optical centre leave the middle of the plate, as a view camera's
does. Prints each point's miss in pixels. Six well-spread points are the least worth trusting.
--write puts image_px, principal_px, focal_px, eye and basis_right_up_forward into the camera file
(its other keys are kept) for city_match_1893.mjs.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation


def basis(eye, look):
    f = np.subtract(look, eye).astype(float)
    f /= np.linalg.norm(f)
    r = np.array([f[1], -f[0], 0.])
    r /= np.linalg.norm(r)
    return np.array([r, np.cross(r, f), f])


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('points', type=Path)
    p.add_argument('--write', type=Path)
    a = p.parse_args()
    d = json.loads(a.points.read_text())
    w, h = d['image_px']
    free = d.get('free', ['focal'])
    world = np.array([q['uvy'] for q in d['points']], float)
    seen = np.array([q['px'] for q in d['points']], float)
    weight = np.array([q.get('weight', 1) for q in d['points']])[:, None]
    start = d['start']
    rest = basis(start['eye'], start['look'])
    focal0 = start.get('focal_px', max(w, h) * 1.1)

    def unpack(x):
        eye, turn = x[:3], x[3:6].copy()
        rows = Rotation.from_rotvec(turn).as_matrix() @ rest
        if 'roll' not in free:
            rows = basis([0, 0, 0], rows[2])
        focal = focal0 * np.exp(x[6]) if 'focal' in free else focal0
        centre = np.array([w / 2 + (x[7] * w if 'shift' in free else 0), h / 2 + (x[8] * h if 'rise' in free else 0)])
        return eye, rows, focal, centre

    def project(x):
        eye, rows, focal, centre = unpack(x)
        c = (world - eye) @ rows.T
        z = np.where(np.abs(c[:, 2]) < .05, .05, c[:, 2])
        return centre + focal * np.c_[c[:, 0] / z, -c[:, 1] / z]

    def miss(x):
        prior = np.r_[x[6] * 2, x[7:9] * 8]  # weak: an ordinary lens, a centre not far off
        return np.r_[((project(x) - seen) * weight).ravel(), prior]

    best = None
    for k in range(12):
        rng = np.random.default_rng(k)
        x0 = np.zeros(9)
        x0[:3] = np.array(start['eye'], float) + (rng.normal(0, 4, 3) * [1, 1, .2] if k else 0)
        x0[6] = rng.normal(0, .2) if k else 0
        r = least_squares(miss, x0, loss='soft_l1', f_scale=max(w, h) / 300, max_nfev=2000)
        if best is None or r.cost < best.cost:
            best = r
    eye, rows, focal, centre = unpack(best.x)
    off = np.linalg.norm(project(best.x) - seen, axis=1)
    for q, m, at in zip(d['points'], off, project(best.x)):
        print(f"{q['name'][:44]:44s} {m:7.1f} px   lands at {at.round(1).tolist()}")
    print(f'mean {off.mean():.1f} px, worst {off.max():.1f} px; eye {eye.round(2).tolist()}, focal {focal:.0f} px, centre {centre.round(0).tolist()}')
    if a.write:
        cam = json.loads(a.write.read_text()) if a.write.exists() else {}
        cam.update(image_px=[w, h], principal_px=centre.round(2).tolist(), focal_px=round(float(focal), 2),
                   eye=eye.round(3).tolist(), basis_right_up_forward=rows.round(6).tolist(),
                   fit={'points': len(off), 'mean_px': round(float(off.mean()), 1), 'worst_px': round(float(off.max()), 1)})
        a.write.write_text(json.dumps(cam, indent=2, ensure_ascii=False) + '\n')


if __name__ == '__main__':
    main()
