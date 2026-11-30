#!/usr/bin/env python3
"""Say WHERE the 1871 city stopped reproducing, not only that it did (T-3896).

`generators/city_1871_emit.py --check` names the outputs that differ and stops. On
2026-11-30 the gate's runners said bridges.glb differed while every sandbox, on
Python 3.11, 3.12 and 3.13, under several hash seeds and both libm paths, rebuilt it
byte for byte. A file name is not enough to find that. This runs the same recipe and,
for each GLB that differs, names the meshes whose vertices or indices differ and the
first vertex that moved, so the gate's own log says which piece of which bridge it is.

The gate runs it only after the emitter's check has failed; it always exits 1 then.
Standalone it exits 0 when everything reproduces.
"""
from __future__ import annotations

import json
import struct
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "generators"))
import city_1871_emit as recipe  # noqa: E402


def parts(blob: bytes):
    n = struct.unpack("<I", blob[12:16])[0]
    doc = json.loads(blob[20:20 + n])
    bin_at = 20 + n + 8
    return doc, blob[bin_at:]


def accessor(doc, binary, i):
    a = doc["accessors"][i]
    v = doc["bufferViews"][a["bufferView"]]
    start = v.get("byteOffset", 0) + a.get("byteOffset", 0)
    comps = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
    fmt = {5126: "f", 5125: "I", 5123: "H"}[a["componentType"]]
    size = struct.calcsize(fmt)
    flat = struct.unpack("<" + str(a["count"] * comps) + fmt, binary[start:start + a["count"] * comps * size])
    return [flat[k:k + comps] for k in range(0, len(flat), comps)]


def meshes(blob):
    doc, binary = parts(blob)
    out = {}
    for node in doc.get("nodes", []):
        if "mesh" not in node:
            continue
        m = doc["meshes"][node["mesh"]]
        prims = []
        for p in m["primitives"]:
            prims.append({k: accessor(doc, binary, i) for k, i in [*p["attributes"].items(), ("INDICES", p["indices"])] if i is not None})
        out[node.get("name", f"node{len(out)}")] = prims
    return doc, out


def explain_glb(name, old, new, limit=12):
    od, om = meshes(old)
    nd, nm = meshes(new)
    lines = []
    for k in ("asset", "materials", "extras"):
        if od.get(k) != nd.get(k):
            lines.append(f"  {k}: committed {json.dumps(od.get(k))[:160]} / rebuilt {json.dumps(nd.get(k))[:160]}")
    for gone in sorted(set(om) - set(nm)):
        lines.append(f"  mesh only in the committed file: {gone}")
    for new_only in sorted(set(nm) - set(om)):
        lines.append(f"  mesh only in the rebuilt file: {new_only}")
    shown = 0
    for key in sorted(set(om) & set(nm)):
        a, b = om[key], nm[key]
        if a == b:
            continue
        shown += 1
        if shown > limit:
            continue
        for pi, (pa, pb) in enumerate(zip(a, b)):
            for attr in sorted(set(pa) | set(pb)):
                xa, xb = pa.get(attr, []), pb.get(attr, [])
                if xa == xb:
                    continue
                first = next((j for j, (u, v) in enumerate(zip(xa, xb)) if u != v), min(len(xa), len(xb)))
                where = f"#{first} committed {xa[first] if first < len(xa) else '-'} rebuilt {xb[first] if first < len(xb) else '-'}"
                lines.append(f"  {key} primitive {pi} {attr}: {len(xa)} vs {len(xb)} items; first differs at {where}")
    if shown > limit:
        lines.append(f"  … and {shown - limit} more meshes differ")
    print(f"{name}: {shown} meshes differ")
    for line in lines:
        print(line)


def main():
    outputs, _stats = recipe.generate()
    different = 0
    for p, content in outputs.items():
        rel = str(p.relative_to(ROOT))
        old = p.read_bytes() if p.exists() else b""
        if old == content:
            continue
        different += 1
        if p.suffix == ".glb" and old:
            explain_glb(rel, old, content)
        else:
            print(f"{rel}: committed {len(old)} bytes, rebuilt {len(content)} bytes")
            if p.suffix == ".json" and old:
                try:
                    a, b = json.loads(old), json.loads(content)
                    if isinstance(a, dict) and isinstance(b, dict):
                        for k in sorted(set(a) | set(b)):
                            if a.get(k) != b.get(k):
                                print(f"  key {k}: committed {json.dumps(a.get(k))[:200]} / rebuilt {json.dumps(b.get(k))[:200]}")
                except ValueError:
                    pass
    print(f"explain_1871_emit: {different} of {len(outputs)} outputs differ ({sys.version.split()[0]})")
    return 1 if different else 0


if __name__ == "__main__":
    raise SystemExit(main())
