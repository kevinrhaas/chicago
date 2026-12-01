#!/usr/bin/env python3
"""Find faces of one landmark_1871 record that lie in (or within `--gap` of) the same plane,
facing the same way, and overlap: the pairs a depth buffer cannot part, which flicker as a
walker moves (Kevin 2026-12-01, the ball ground's gates, signs and fence).

    python3 docs/RESEARCH/ball-ground-1871-3888/coplanar.py [STRUCTURE_ID] [--gap 0.015]
"""
import argparse
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "generators"))
from archetypes import landmark_1871, landmark_1871_params  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("sid", nargs="?", default="white_stockings_ball_grounds_1871")
ap.add_argument("--gap", type=float, default=0.015)
a = ap.parse_args()
rec = json.loads((ROOT / "data/structures" / f"{a.sid}.json").read_text())
m = landmark_1871.build(landmark_1871_params.from_phase(rec["phases"][0], rec))

tris = []
for name, pr in m.prims.items():
    for i in range(0, len(pr.idx), 3):
        p = [pr.pos[pr.idx[i + k]] for k in range(3)]
        tris.append((name, p, pr.nrm[pr.idx[i]]))


def basis(n):
    t = (1.0, 0.0, 0.0) if abs(n[0]) < 0.9 else (0.0, 1.0, 0.0)
    u = landmark_1871._unit(landmark_1871._cross(n, t))
    return u, landmark_1871._cross(n, u)


def overlap(A, B):
    """Two triangles in one plane overlap with area (separating axis test, strict)."""
    for P in (A, B):
        for i in range(3):
            e = (P[(i + 1) % 3][0] - P[i][0], P[(i + 1) % 3][1] - P[i][1])
            ax = (-e[1], e[0])
            pa = [q[0] * ax[0] + q[1] * ax[1] for q in A]
            pb = [q[0] * ax[0] + q[1] * ax[1] for q in B]
            if max(pa) <= min(pb) + 1e-4 or max(pb) <= min(pa) + 1e-4:
                return False
    return True


buckets = {}
for k, (name, p, n) in enumerate(tris):
    key = tuple(round(c, 2) for c in n)
    d = landmark_1871._dot(n, p[0])
    buckets.setdefault(key, []).append((d, k))
hits = {}
for key, lst in buckets.items():
    lst.sort()
    n = key
    u, v = basis(landmark_1871._unit(n))
    for i, (d, k) in enumerate(lst):
        j = i + 1
        while j < len(lst) and lst[j][0] - d <= a.gap:
            k2 = lst[j][1]
            j += 1
            if k2 == k:
                continue
            A = [(landmark_1871._dot(q, u), landmark_1871._dot(q, v)) for q in tris[k][1]]
            B = [(landmark_1871._dot(q, u), landmark_1871._dot(q, v)) for q in tris[k2][1]]
            if overlap(A, B):
                c = [round(sum(q[i] for q in tris[k][1]) / 3, 2) for i in range(3)]
                tag = (tris[k][0], tris[k2][0], key, round(lst[j - 1][0] - d, 3))
                hits.setdefault(tag, []).append(c)
for (m1, m2, n, gap), cs in sorted(hits.items(), key=lambda x: -len(x[1])):
    print(f"{len(cs):5d}  {m1:12s} vs {m2:12s} normal {n} gap {gap}  e.g. {cs[0]}")
print(len(hits), "kinds of clash")
