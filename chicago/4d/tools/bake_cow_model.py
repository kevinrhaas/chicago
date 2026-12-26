#!/usr/bin/env python3
"""Bake the town's cow (T-4628) from its licensed model into the mesh the animals layer draws.

    python3 tools/bake_cow_model.py            write renderers/web/js/town-animals-cow-model.js
    python3 tools/bake_cow_model.py --check    rebuild in memory; fail if the written file differs
    python3 tools/bake_cow_model.py --plot DIR also write side/top/front pictures of the parts

WHY. The owner's walkthrough of 2026-12-24 (T-4628, item 71-41): the O'Learys' cows were "blobby
low-detail shapes". The 1871 animals (renderers/web/js/town-animals-1871.js) were lofted tubes
measured off a period engraving; a cow close to is a modelled animal's job.

THE MODEL. "Cow" by Josué Boisvert, CC BY 4.0, https://sketchfab.com/3d-models/
cow-99d333e3b4e4470a8d7d38436489c001 (retrieved through Objaverse), kept unmodified at
assets/authored/animals/cow_milch/cow-josueboisvert-original.glb (see ATTRIBUTION.md there). A
static mesh of a polled dairy cow, one skin of 2,451 points.

WHAT THIS DOES TO IT (the changes CC BY asks to be stated; also in ADAPTATION.md):
  * welds the UV seams, recomputes smooth normals, and scales the cow to the layer's frame: +z the
    nose, +y up, the ground at y 0, 2.45 m from nose to rump (Allen's short-horn milch cow, 1868);
  * gives every point the layer's rig attributes: its part (body, neck and head, each leg, tail),
    how far it follows its part's swing and how far it bends at the knee or hock, so the same
    vertex shader that walked the lofted cow walks this one, the skin stretching over shoulder and
    stifle instead of a tube turning inside the barrel;
  * drops the model's photographed hide (every cow would wear the same patches) and keeps only
    where it puts the dark and the pink: hooves, eyes, nostrils, muzzle, udder, as tones over the
    coat each animal is dealt;
  * makes the far body by clustering the same points on a 17 cm grid (the legs and tail on a finer one).
The short incurved horns of the 1868 plate, which this polled model lacks, are added by the layer.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import math
import struct
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "authored" / "animals" / "cow_milch" / "cow-josueboisvert-original.glb"
SRC_SHA = "5abb249d4637ec4c2f303572f1d7ccb53a2a335733633455673f6f57b51454a0"
OUT = ROOT / "renderers" / "web" / "js" / "town-animals-cow-model.js"

LENGTH_M = 2.45          # nose to rump, the layer's cow (SHAPES.cow.length)
RUMP_Z = -1.02           # where the rump stands in the layer's frame (the lofted cow's)
#: in the source's own units (the model is about 25.5 long): where the tail leaves the rump
TAIL_Z, TAIL_HALF_X = -11.9, 0.62
FAR_CELL_M = 0.17
TAIL_HANG = 0.2          # radians behind straight down that the tail hangs


# --------------------------------------------------------------------------- the GLB

def load(path: Path):
    b = path.read_bytes()
    _, _, total = struct.unpack("<III", b[:12])
    off, chunks = 12, []
    while off < total:
        ln, typ = struct.unpack("<I4s", b[off:off + 8])
        chunks.append((typ, b[off + 8:off + 8 + ln]))
        off += 8 + ln
    g, bin_ = json.loads(chunks[0][1]), chunks[1][1]

    def acc(i):
        a = g["accessors"][i]
        bv = g["bufferViews"][a["bufferView"]]
        n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
        dt = {5126: "<f4", 5125: "<u4", 5123: "<u2", 5121: "u1"}[a["componentType"]]
        o = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        stride = bv.get("byteStride") or np.dtype(dt).itemsize * n
        raw = np.frombuffer(bin_, dtype=np.uint8, count=(a["count"] - 1) * stride + np.dtype(dt).itemsize * n, offset=o)
        return np.stack([np.frombuffer(raw[k * stride:k * stride + np.dtype(dt).itemsize * n].tobytes(), dtype=dt)
                         for k in range(a["count"])]) if stride != np.dtype(dt).itemsize * n else \
            np.frombuffer(raw.tobytes(), dtype=dt).reshape(a["count"], n)

    def local(n):
        if "matrix" in n:
            return np.array(n["matrix"], dtype=float).reshape(4, 4).T
        m = np.eye(4)
        if "scale" in n:
            m = np.diag(list(n["scale"]) + [1.0]) @ m
        if "rotation" in n:
            x, y, z, w = n["rotation"]
            m = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 0],
                          [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 0],
                          [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), 0], [0, 0, 0, 1]]) @ m
        if "translation" in n:
            t = np.eye(4)
            t[:3, 3] = n["translation"]
            m = t @ m
        return m

    found = []

    def walk(i, m):
        n = g["nodes"][i]
        w = m @ local(n)
        if "mesh" in n:
            for pr in g["meshes"][n["mesh"]]["primitives"]:
                p = acc(pr["attributes"]["POSITION"]).astype(float)
                found.append(((np.c_[p, np.ones(len(p))] @ w.T)[:, :3], acc(pr["attributes"]["TEXCOORD_0"]).astype(float),
                              acc(pr["indices"]).reshape(-1, 3).astype(np.int64), pr.get("material")))
        for c in n.get("children", []):
            walk(c, w)

    for r in g["scenes"][g.get("scene", 0)]["nodes"]:
        walk(r, np.eye(4))
    if len(found) != 1:
        raise SystemExit(f"bake_cow_model: expected one mesh primitive, found {len(found)}")
    p, uv, idx, mat = found[0]
    tex = g["materials"][mat]["pbrMetallicRoughness"]["baseColorTexture"]["index"]
    bv = g["bufferViews"][g["images"][g["textures"][tex]["source"]]["bufferView"]]
    image = bin_[bv.get("byteOffset", 0):bv.get("byteOffset", 0) + bv["byteLength"]]
    return p, uv, idx, image


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


# --------------------------------------------------------------------------- the bake

def bake():
    if hashlib.sha256(SRC.read_bytes()).hexdigest() != SRC_SHA:
        raise SystemExit(f"bake_cow_model: {SRC.relative_to(ROOT)} is not the recorded source ({SRC_SHA})")
    p0, uv0, idx0, image = load(SRC)
    # weld the UV seams: one point where the source repeats a position
    key = np.round(p0 / 1e-4).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    p, uv = p0[first], uv0[first]
    tri = inv[idx0]
    tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    n = len(p)
    # the tail: from its tip up the mesh to where it leaves the rump
    nbr = [[] for _ in range(n)]
    for a, b, c in tri:
        nbr[a] += [b, c]
        nbr[b] += [a, c]
        nbr[c] += [a, b]
    tail = np.zeros(n, bool)
    ok = (np.abs(p[:, 0]) < TAIL_HALF_X) & (p[:, 2] < TAIL_Z)
    stack = [int(np.argmin(p[:, 2]))]
    while stack:
        v = stack.pop()
        if tail[v] or not ok[v]:
            continue
        tail[v] = True
        stack += nbr[v]
    # to the layer's frame, in metres
    body_z = p[~tail][:, 2]
    s = LENGTH_M / (body_z.max() - body_z.min())
    q = np.empty_like(p)
    q[:, 0] = (p[:, 0] - (p[:, 0].max() + p[:, 0].min()) / 2) * s
    q[:, 1] = (p[:, 1] - p[:, 1].min()) * s
    q[:, 2] = (p[:, 2] - body_z.min()) * s + RUMP_Z
    x, y, z = q[:, 0], q[:, 1], q[:, 2]

    part = np.zeros(n, np.int64)
    bend = np.zeros(n)     # the knee's or hock's fold, the neck's and tail's bend
    swing = np.ones(n)     # how far a point follows its part
    # -- legs: below the belly line, either side of the brisket and the udder
    front = (z > 0.02) & (z < 0.62) & (np.abs(x) > 0.075) & (y < 0.72)
    hind = (z < -0.52) & (np.abs(x) > 0.075) & (y < 0.80) & ~tail
    hips, knees = [], []
    for li, (sel, top, knee) in enumerate([(front & (x > 0), 0.66, 0.34), (front & (x < 0), 0.66, 0.34),
                                           (hind & (x > 0), 0.74, 0.42), (hind & (x < 0), 0.74, 0.42)]):
        low = sel & (y < 0.30)
        cx, cz = x[low].mean(), z[low].mean()
        # the leg proper: within reach of its own line (the stifle's skin fold is the body's)
        # (and the teats, a hand's breadth before the hocks, are the udder's)
        reach = 0.17 + 0.1 * np.clip((y - 0.3) / 0.4, 0, 1) if li < 2 else 0.11 + 0.25 * np.clip((y - 0.4) / 0.35, 0, 1)
        leg = sel & (np.hypot(x - cx, z - cz) < reach)
        part[leg] = 3 + li
        swing[leg] = 1.0 - smoothstep(top - 0.2, top + 0.04, y[leg])
        bend[leg] = 1.0 - smoothstep(knee - 0.07, knee + 0.07, y[leg])
        hips.append([round(float(cx), 3), round(top + 0.16, 3), round(float(z[leg & (y > top - 0.25)].mean()), 3), knee])
    # -- neck and head: forward of the shoulder, bending more toward the poll
    head = (z > 0.5) & (part == 0)
    part[head] = 1
    bend[head] = smoothstep(0.5, 1.02, z[head])
    # -- tail
    part[tail] = 7
    root = np.array([0.0, y[tail].max(), z[tail].max()])
    d = np.linalg.norm(q[tail] - root, axis=1)
    bend[tail] = np.clip(d / d.max(), 0, 1)
    # the tail hangs to the hock (Allen's plate) and not out behind, as the model carries it: it is
    # swung in under its root, so the cow keeps to the length the town laid for her
    # (tools/lay_1871_animals.py checks that footprint against every wall and fence)
    tip = q[tail][np.argmax(d)]
    out = math.atan2(root[2] - tip[2], root[1] - tip[1])
    turn = max(0.0, out - TAIL_HANG) * smoothstep(0.0, 0.3, bend[tail])
    ry, rz = q[tail, 1] - root[1], q[tail, 2] - root[2]
    q[tail, 1] = root[1] + ry * np.cos(turn) + rz * np.sin(turn)
    q[tail, 2] = root[2] + rz * np.cos(turn) - ry * np.sin(turn)

    # -- normals, area weighted
    fn = np.cross(q[tri[:, 1]] - q[tri[:, 0]], q[tri[:, 2]] - q[tri[:, 0]])
    nrm = np.zeros_like(q)
    for k in range(3):
        np.add.at(nrm, tri[:, k], fn)
    nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-12)

    # -- tones: where the model's own hide is dark (hooves, eyes, nostrils) or pink (udder, muzzle)
    import io
    from PIL import Image
    im = np.asarray(Image.open(io.BytesIO(image)).convert("RGB"), dtype=float) / 255.0
    h, w = im.shape[:2]
    px = im[np.clip((uv[:, 1] % 1.0 * h).astype(int), 0, h - 1), np.clip((uv[:, 0] % 1.0 * w).astype(int), 0, w - 1)]
    lum = px @ np.array([0.3, 0.59, 0.11])
    tone = np.zeros((n, 4))
    hoof = (part >= 3) & (part <= 6) & (y < 0.085)
    tone[hoof] = [0.11, 0.09, 0.08, 1.0]
    udder = (part == 0) & (np.abs(x) < 0.17) & (z < -0.28) & (z > -0.75) & (y < 0.6)
    pink = udder & (px[:, 0] - px[:, 2] > 0.12) & (lum > 0.35)
    tone[pink] = [0.86, 0.62, 0.56, 0.85]
    nose_z = z.max()
    muzzle = (part == 1) & (z > nose_z - 0.12)
    tone[muzzle] = np.c_[np.tile([0.36, 0.27, 0.25], (muzzle.sum(), 1)), 0.85 * smoothstep(nose_z - 0.12, nose_z - 0.05, z[muzzle])]
    switch = tail & (bend > 0.72)
    tone[switch] = [0.12, 0.1, 0.09, 0.7]
    dark = (part == 1) & (lum < 0.2) & (z > nose_z - 0.42) & (z < nose_z - 0.14) & (np.abs(x) > 0.05)
    eyes = []
    for side in (1, -1):
        e = dark & (x * side > 0)
        if e.sum():
            # the eye stands on the skin: the darkest points' middle, pushed out along their normal
            c = q[e].mean(axis=0) + nrm[e].mean(axis=0) * 0.004
            eyes.append([round(float(v), 4) for v in c])
    poll = q[(part == 1) & (z < nose_z - 0.36) & (z > nose_z - 0.5)]
    poll_y = float(poll[:, 1].max())
    poll_z = float(poll[poll[:, 1] > poll_y - 0.02][:, 2].mean())
    stats = {"points": int(n), "triangles": int(len(tri)), "scale": round(float(s), 6),
             "withers_m": round(float(y[(part == 0) & (z > 0.2) & (z < 0.6)].max()), 3),
             "width_m": round(float(x.max() - x.min()), 3), "tail_points": int(tail.sum()),
             "legs": [int((part == k).sum()) for k in (3, 4, 5, 6)], "head_points": int((part == 1).sum())}
    near = dict(pos=q, nrm=nrm, tri=tri, part=part, bend=bend, swing=swing, tone=tone)
    rig = {"neck": [0.0, round(float(np.percentile(y[(part == 1) & (z < 0.6)], 35)), 3), 0.5],
           "tailRoot": [round(float(v), 3) for v in root], "hips": hips,
           "eyes": eyes, "poll": [0.0, round(poll_y, 3), round(poll_z, 3)], "nose_z": round(float(nose_z), 3)}
    return near, far_of(near), rig, stats


def far_of(near):
    """The far body: the same points clustered on a FAR_CELL_M grid (legs and tail on a finer one)."""
    q, part = near["pos"], near["part"]
    cell = np.where(part[:, None] >= 3, FAR_CELL_M * 0.45, FAR_CELL_M)
    key = np.c_[np.floor(q / cell).astype(np.int64), part]
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    m = len(first)
    cnt = np.bincount(inv, minlength=m).astype(float)
    out = {}
    for k in ("pos", "nrm", "tone"):
        a = np.zeros((m, near[k].shape[1]))
        np.add.at(a, inv, near[k])
        out[k] = a / cnt[:, None]
    out["nrm"] /= np.maximum(np.linalg.norm(out["nrm"], axis=1, keepdims=True), 1e-12)
    for k in ("bend", "swing"):
        out[k] = np.bincount(inv, weights=near[k], minlength=m) / cnt
    out["part"] = part[first]
    tri = inv[near["tri"]]
    tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
    # one of each triangle, whichever way it was wound first
    _, keep = np.unique(np.sort(tri, axis=1), axis=0, return_index=True)
    out["tri"] = tri[np.sort(keep)]
    return out


# --------------------------------------------------------------------------- the module

def pack(level):
    q = level["pos"]
    lo, hi = q.min(axis=0), q.max(axis=0)
    pos = np.round((q - lo) / (hi - lo) * 65535).astype("<u2")
    nrm = np.clip(np.round(level["nrm"] * 127), -127, 127).astype("i1")
    rig = np.c_[level["part"], np.round(level["bend"] * 255), np.round(level["swing"] * 255)].astype("u1")
    tone = np.round(level["tone"] * 255).astype("u1")
    b64 = lambda a: base64.b64encode(a.tobytes()).decode()   # noqa: E731
    return {"points": int(len(q)), "triangles": int(len(level["tri"])), "min": [round(float(v), 5) for v in lo],
            "max": [round(float(v), 5) for v in hi], "position": b64(pos), "normal": b64(nrm), "rig": b64(rig),
            "tone": b64(tone), "index": b64(level["tri"].astype("<u2"))}


def module():
    near, far, rig, stats = bake()
    doc = {"source": {"title": "Cow", "author": "Josué Boisvert", "license": "CC-BY-4.0",
                      "url": "https://sketchfab.com/3d-models/cow-99d333e3b4e4470a8d7d38436489c001",
                      "file": str(SRC.relative_to(ROOT)), "sha256": SRC_SHA},
           "length_m": LENGTH_M, "rig": rig, "stats": stats, "near": pack(near), "far": pack(far)}
    text = ("// SPDX-License-Identifier: CC-BY-4.0\n"
            "// GENERATED by tools/bake_cow_model.py (T-4628) — do not edit; edit the tool and run it.\n"
            "// The town's cow: a derivative of \"Cow\" by Josué Boisvert, CC BY 4.0\n"
            "// (https://sketchfab.com/3d-models/cow-99d333e3b4e4470a8d7d38436489c001), welded, scaled to the\n"
            "// 1871 animals' frame and given their rig's parts and weights; its hide left out. The changes are\n"
            "// stated in assets/authored/animals/cow_milch/ADAPTATION.md.\n"
            f"export const COW_MODEL = Object.freeze({json.dumps(doc, indent=1, ensure_ascii=False)});\n")
    return text, (near, far, rig, stats)


def plot(level, out: Path, name: str):
    from PIL import Image, ImageDraw
    cols = {0: (150, 150, 150), 1: (40, 110, 220), 3: (220, 60, 40), 4: (240, 150, 30), 5: (40, 160, 70), 6: (150, 60, 190), 7: (20, 20, 20)}
    q, tri, part = level["pos"], level["tri"], level["part"]
    for a, b, tag in ((2, 1, "side"), (2, 0, "top"), (0, 1, "front")):
        A, B = q[:, a], q[:, b]
        sc = 420
        im = Image.new("RGB", (int(np.ptp(A) * sc) + 40, int(np.ptp(B) * sc) + 40), "white")
        d = ImageDraw.Draw(im)
        for t in tri:
            pts = [(20 + (A[i] - A.min()) * sc, im.size[1] - 20 - (B[i] - B.min()) * sc) for i in t]
            w = level["swing"][t].mean() if part[t[0]] in (3, 4, 5, 6) else level["bend"][t].mean() if part[t[0]] in (1, 7) else 1
            c = cols[int(part[t[0]])]
            d.polygon(pts, outline=tuple(int(255 - (255 - v) * (0.25 + 0.75 * w)) for v in c))
        for i in np.nonzero(level["tone"][:, 3] > 0.3)[0]:
            xx, yy = 20 + (A[i] - A.min()) * sc, im.size[1] - 20 - (B[i] - B.min()) * sc
            d.ellipse([xx - 2, yy - 2, xx + 2, yy + 2], fill=tuple(int(v * 255) for v in level["tone"][i, :3]))
        im.save(out / f"cow_{name}_{tag}.png")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--plot")
    a = ap.parse_args()
    text, (near, far, rig, stats) = module()
    if a.plot:
        plot(near, Path(a.plot), "near")
        plot(far, Path(a.plot), "far")
    if a.check:
        if not OUT.exists() or OUT.read_text() != text:
            raise SystemExit(f"bake_cow_model: {OUT.relative_to(ROOT)} is stale; run python3 tools/bake_cow_model.py")
        print("bake_cow_model: up to date")
        return
    OUT.write_text(text)
    print(f"bake_cow_model: wrote {OUT.relative_to(ROOT)} ({len(text)} bytes)")
    print(json.dumps({"stats": stats, "rig": rig, "far": {"points": len(far['pos']), "triangles": len(far['tri'])}}))


if __name__ == "__main__":
    main()
