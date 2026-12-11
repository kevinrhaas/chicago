#!/usr/bin/env python3
"""A street view of one 1871 context building, drawn from the kit as the town places it (T-4102).

The town draws each building as its kit template's near mesh scaled to the building's own
width, eave and depth (city-context.js `place`); a template's size variants are chosen as
interiors/lib/exterior.mjs `formOf` chooses them. This rasterises that scaled mesh with the
kit's own facade atlas, from a viewer standing on the walk across the street, so a change to
generators/city_context_emit.py can be shown before and after. It is a review picture, not
the renderer: no shadows, no detail ring, plain sun-and-sky light.

    python3 tools/kit_street_view.py KIT_JSON BUILDING_ID OUT.png [--width 560] [--variant NAME]
"""
from __future__ import annotations

import argparse
import io
import json
import math
import struct
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]


def read_glb(path):
    data = Path(path).read_bytes()
    n = struct.unpack_from("<I", data, 12)[0]
    doc = json.loads(data[20:20 + n])
    off = 20 + n
    blen = struct.unpack_from("<I", data, off)[0]
    return doc, data[off + 8:off + 8 + blen]


def accessor(doc, blob, i):
    a = doc["accessors"][i]
    v = doc["bufferViews"][a["bufferView"]]
    width = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[a["type"]]
    kind = {5126: np.float32, 5125: np.uint32}[a["componentType"]]
    arr = np.frombuffer(blob, kind, a["count"] * width, v.get("byteOffset", 0) + a.get("byteOffset", 0))
    return arr.reshape(-1, width) if width > 1 else arr


def id_share(bid):
    """interiors/lib/exterior.mjs idShare: where a building's id falls in [0, 1) (T-4102)."""
    if not isinstance(bid, str):
        return 1.0
    h = 0x811C9DC5
    for ch in "share:" + bid:
        h = ((h ^ ord(ch)) * 0x01000193) & 0xFFFFFFFF
    return h / 4294967296


def form_of(t, b, variant=None):
    """interiors/lib/exterior.mjs formOf: the first variant whose `when` the building meets.
    `variant` forces one ("" for the kit itself), to draw a building both ways."""
    if variant is not None:
        return next((v for v in t.get("variants", []) if v.get("variant") == variant), t)
    for v in t.get("variants", []):
        w = v.get("when", {})
        if all((id_share(b.get("id")) < x) if k == "share_by_id" else (b.get("sheet_storeys") == x) if k == "sheet_storeys" else b[{"eave_below_m": "eave_m", "width_below_m": "width_m"}[k]] < x for k, x in w.items()):
            return v
    return t


def render(kit_json, building, out, width=560, variant=None):
    kit = json.loads(Path(kit_json).read_text())
    doc, blob = read_glb(Path(kit_json).with_name("kit.glb"))
    t = form_of(next(x for x in kit["templates"] if x["id"] == building["kit"]), building, variant)
    node = next(n for n in doc["nodes"] if n["name"] == t["nodes"]["near"])
    prim = doc["meshes"][node["mesh"]]["primitives"][0]
    P = accessor(doc, blob, prim["attributes"]["POSITION"]).astype(np.float64)
    N = accessor(doc, blob, prim["attributes"]["NORMAL"]).astype(np.float64)
    UV = accessor(doc, blob, prim["attributes"]["TEXCOORD_0"]).astype(np.float64)
    idx = accessor(doc, blob, prim["indices"]).reshape(-1, 3)
    img = doc["images"][0]
    view = doc["bufferViews"][img["bufferView"]]
    atlas = np.asarray(Image.open(io.BytesIO(blob[view["byteOffset"]:view["byteOffset"] + view["byteLength"]])).convert("RGB"), np.float64) / 255
    s = np.array([building["width_m"] / t["width_m"], building["eave_m"] / t["eave_m"], building["depth_m"] / t["depth_m"]])
    P = P * s
    N = N / s
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    w, d, h = building["width_m"], building["depth_m"], building["eave_m"]
    # the viewer on the walk across the street, a little to one side, eyes at 1.6 m, far enough
    # back to take in the front and its roof
    top = h * (1 + t["rise_m"] / t["eave_m"])
    back = max(9.0, 1.15 * max(w, top * 1.45))
    eye = np.array([-0.3 * w - 0.25 * back, 1.6, -d / 2 - back])
    look = np.array([0.0, top * 0.46, -d / 2])
    fwd = look - eye; fwd /= np.linalg.norm(fwd)
    right = np.cross(fwd, [0, 1, 0]); right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    W, H = width * 2, round(width * 2 * 0.75)
    f = (W / 2) / math.tan(math.radians(26))
    sun = np.array([-0.45, 0.8, -0.4]); sun /= np.linalg.norm(sun)
    # sky and ground
    col = np.zeros((H, W, 3))
    ys = np.arange(H)[:, None]
    horizon = H / 2 + f * (np.dot(fwd, [0, 1, 0]) / max(1e-6, math.sqrt(1 - np.dot(fwd, [0, 1, 0]) ** 2)))
    col[:] = np.where((ys < horizon)[..., None], np.array([0.72, 0.78, 0.84]), np.array([0.47, 0.43, 0.37]))
    zbuf = np.full((H, W), np.inf)

    def project(p):
        q = p - eye
        z = q @ fwd
        return np.stack([W / 2 + f * (q @ right) / z, H / 2 - f * (q @ up) / z], -1), z

    a, b, c = (P[idx[:, k]] for k in range(3))
    pa, za = project(a); pb, zb = project(b); pc, zc = project(c)
    for k in range(len(idx)):
        if min(za[k], zb[k], zc[k]) < 0.3:
            continue
        x0 = max(0, int(min(pa[k, 0], pb[k, 0], pc[k, 0]))); x1 = min(W - 1, int(max(pa[k, 0], pb[k, 0], pc[k, 0])) + 1)
        y0 = max(0, int(min(pa[k, 1], pb[k, 1], pc[k, 1]))); y1 = min(H - 1, int(max(pa[k, 1], pb[k, 1], pc[k, 1])) + 1)
        if x0 > x1 or y0 > y1:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        (ax_, ay_), (bx_, by_), (cx_, cy_) = pa[k], pb[k], pc[k]
        den = (by_ - cy_) * (ax_ - cx_) + (cx_ - bx_) * (ay_ - cy_)
        if abs(den) < 1e-9:
            continue
        l1 = ((by_ - cy_) * (X - cx_) + (cx_ - bx_) * (Y - cy_)) / den
        l2 = ((cy_ - ay_) * (X - cx_) + (ax_ - cx_) * (Y - cy_)) / den
        l3 = 1 - l1 - l2
        m = (l1 >= 0) & (l2 >= 0) & (l3 >= 0)
        if not m.any():
            continue
        iz = l1 / za[k] + l2 / zb[k] + l3 / zc[k]
        z = 1 / iz
        sub = zbuf[y0:y1 + 1, x0:x1 + 1]
        m &= z < sub
        if not m.any():
            continue
        i0, i1, i2 = idx[k]
        u = (l1 * UV[i0, 0] / za[k] + l2 * UV[i1, 0] / zb[k] + l3 * UV[i2, 0] / zc[k]) * z
        v = (l1 * UV[i0, 1] / za[k] + l2 * UV[i1, 1] / zb[k] + l3 * UV[i2, 1] / zc[k]) * z
        tx = np.clip((u * atlas.shape[1]).astype(int), 0, atlas.shape[1] - 1)
        ty = np.clip((v * atlas.shape[0]).astype(int), 0, atlas.shape[0] - 1)
        n = N[i0]
        if np.dot(n, eye - a[k]) < 0:
            n = -n
        light = 0.42 + 0.58 * max(0.0, float(np.dot(n, sun)))
        sub[m] = z[m]
        col[y0:y1 + 1, x0:x1 + 1][m] = atlas[ty[m], tx[m]] * light
    im = Image.fromarray(np.clip(col * 255, 0, 255).astype(np.uint8)).resize((W // 2, H // 2), Image.Resampling.LANCZOS)
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    im.save(out, optimize=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("kit_json"); ap.add_argument("building"); ap.add_argument("out")
    ap.add_argument("--width", type=int, default=560)
    ap.add_argument("--variant", default=None, help='draw it with this variant of its kit ("" for the kit itself)')
    args = ap.parse_args()
    town = json.loads((ROOT / "data/context/1871.json").read_text())["buildings"]
    b = next(x for x in town if x["id"] == args.building)
    render(args.kit_json, b, args.out, args.width, args.variant)
    print(f"{args.out}: {b['id']} ({b['kit']}, {b['width_m']} x {b['depth_m']} m, eave {b['eave_m']} m)")


if __name__ == "__main__":
    main()
