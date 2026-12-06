"""CPU review of the original GLB. The stable face order is node, primitive, triangle."""

from pathlib import Path
import copy
import hashlib
import json
import re
import sys
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from import_matterpak import read_glb, write_glb

TYPES = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}
WIDTH = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
MAX_FACES = 200000
MAX_REVIEW = 12000


def array(model, raw, i):
    a = model["accessors"][i]
    v = model["bufferViews"][a["bufferView"]]
    if v["buffer"] or "sparse" in a:
        raise ValueError("Unsupported external or sparse data")
    t, w = np.dtype(TYPES[a["componentType"]]), WIDTH[a["type"]]
    return np.ndarray(
        (a["count"], w),
        t,
        raw,
        offset=v.get("byteOffset", 0) + a.get("byteOffset", 0),
        strides=(v.get("byteStride", w * t.itemsize), t.itemsize),
    )


def matrices(model):
    worlds = {}

    def visit(i, parent):
        if i in worlds:
            raise ValueError("Ambiguous node hierarchy")
        n = model["nodes"][i]
        if "matrix" in n:
            m = np.array(n["matrix"]).reshape(4, 4).T
        else:
            x, y, z, w = n.get("rotation", [0, 0, 0, 1])
            m = np.eye(4)
            m[:3, :3] = np.array(
                [
                    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
                ]
            ) @ np.diag(n.get("scale", [1, 1, 1]))
            m[:3, 3] = n.get("translation", [0, 0, 0])
        worlds[i] = parent @ m
        for child in n.get("children", []):
            visit(child, worlds[i])

    for i in model["scenes"][model.get("scene", 0)]["nodes"]:
        visit(i, np.eye(4))
    return worlds


def inspect(model, raw, sha):
    unsupported = {"EXT_meshopt_compression", "KHR_draco_mesh_compression", "KHR_mesh_quantization"}
    if unsupported.intersection(model.get("extensionsUsed", [])):
        raise ValueError("Review requires the uncompressed textured import")
    if model.get("skins") or model.get("animations"):
        raise ValueError("Animated reviews are unsupported")
    verts, parents, faces, roots, spans = {}, [], [], [], []

    def find(i):
        while parents[i] != i:
            parents[i] = parents[parents[i]]
            i = parents[i]
        return i

    for ni, world in sorted(matrices(model).items()):
        node = model["nodes"][ni]
        if "mesh" not in node:
            continue
        for pi, p in enumerate(model["meshes"][node["mesh"]]["primitives"]):
            if p.get("mode", 4) != 4 or "extensions" in p or "targets" in p or "skin" in node:
                raise ValueError("Unsupported compressed, animated or non-triangle topology")
            pos = array(model, raw, p["attributes"]["POSITION"])
            indices = array(model, raw, p["indices"]).ravel() if "indices" in p else np.arange(len(pos))
            if len(indices) % 3 or len(faces) + len(indices) // 3 > MAX_FACES:
                raise ValueError("Review triangle limit")
            points = pos @ world[:3, :3].T + world[:3, 3]
            if not np.isfinite(points).all():
                raise ValueError("Nonfinite position")
            start = len(faces)
            for tri in indices.reshape(-1, 3):
                corners = []
                for point in points[tri]:
                    key = tuple(point.round(6))
                    if key not in verts:
                        verts[key] = len(parents)
                        parents.append(len(parents))
                    corners.append(verts[key])
                root = find(corners[0])
                for i in corners[1:]:
                    parents[find(i)] = root
                roots.append(root)
                faces.append(points[tri])
            spans.append([ni, pi, start, len(faces)])
    if not faces:
        raise ValueError("Empty scan")
    coords = np.array(faces)
    floor, ceiling = coords[:, :, 1].min(), coords[:, :, 1].max()
    groups = {}
    for i, root in enumerate(roots):
        groups.setdefault(find(root), []).append(i)
    candidates = []
    count = 0
    for ids in groups.values():
        pts = coords[ids].reshape(-1, 3)
        low, high = pts.min(axis=0), pts.max(axis=0)
        size = high - low
        if (
            low[1] <= floor + 0.025
            or high[1] >= ceiling - 0.025
            or max(size) > 2.1
            or (max(size) > 0.75 and min(size) < 0.035)
        ):
            continue
        if len(ids) > 1500 or count + len(ids) > MAX_REVIEW or len(candidates) >= 128:
            continue
        candidates.append(
            {"id": "component-" + str(ids[0]), "faces": ids, "bounds": [low.tolist(), high.tolist()]}
        )
        count += len(ids)
    return {
        "schema": 1,
        "source": sha,
        "triangles": len(faces),
        "components": len(groups),
        "candidates": candidates,
        "protectedFaces": len(faces) - count,
        "primitives": spans,
    }


def validate(plan, proposal):
    if (
        plan.get("schema") != 1
        or plan.get("source") != proposal["source"]
        or plan.get("approved") is not True
    ):
        raise ValueError("Approve the current source and plan")
    allowed = {i for c in proposal["candidates"] for i in c["faces"]}
    objects = plan.get("objects")
    if not isinstance(objects, list) or not 1 <= len(objects) <= 24:
        raise ValueError("Choose one to 24 pieces")
    parts, seen = {}, set()
    for obj in objects:
        key, label, ids = obj["id"], obj["label"], obj["faces"]
        if not isinstance(key, str) or not re.fullmatch(r"piece-[a-z0-9-]{1,56}", key) or key in parts:
            raise ValueError("Invalid piece identifier")
        if not isinstance(label, str) or not 1 <= len(label.strip()) <= 80:
            raise ValueError("Name each piece")
        if not isinstance(ids, list) or not 1 <= len(ids) <= MAX_REVIEW or any(type(i) != int for i in ids):
            raise ValueError("Select source faces")
        sel = set(ids)
        if len(sel) != len(ids) or not sel <= allowed or seen & sel:
            raise ValueError("Protected, unknown or overlapping faces")
        parts[key] = sel
        seen.update(sel)
    return parts, seen


def derivative(model, raw, spans, include, path, attribution):
    result = {
        k: copy.deepcopy(model[k])
        for k in (
            "asset",
            "scene",
            "scenes",
            "nodes",
            "materials",
            "textures",
            "samplers",
            "images",
            "extensionsUsed",
            "extensionsRequired",
        )
        if k in model
    }
    result.update(accessors=[], bufferViews=[], meshes=[])
    result["asset"].setdefault("extras", {}).update(attribution)
    output = bytearray()

    def view(data):
        output.extend(b"\x00" * (-len(output) % 4))
        offset = len(output)
        output.extend(data)
        result["bufferViews"].append({"buffer": 0, "byteOffset": offset, "byteLength": len(data)})
        return len(result["bufferViews"]) - 1

    def acc(data, source):
        new = {k: source[k] for k in ("componentType", "type", "normalized") if k in source}
        values = np.ascontiguousarray(data, dtype=TYPES[new["componentType"]])
        new.update(
            bufferView=view(values.tobytes()),
            count=len(values),
            min=values.min(axis=0).reshape(-1).tolist(),
            max=values.max(axis=0).reshape(-1).tolist(),
        )
        result["accessors"].append(new)
        return len(result["accessors"]) - 1

    for image in result.get("images", []):
        if "bufferView" not in image:
            raise ValueError("Only embedded source textures are supported")
        v = model["bufferViews"][image["bufferView"]]
        start = v.get("byteOffset", 0)
        image["bufferView"] = view(raw[start : start + v["byteLength"]])
    for node in result["nodes"]:
        node.pop("mesh", None)
    for ni, pi, first, stop in spans:
        keep = [i - first for i in range(first, stop) if include(i)]
        if not keep:
            continue
        mesh = model["meshes"][model["nodes"][ni]["mesh"]]
        p = mesh["primitives"][pi]
        pos = array(model, raw, p["attributes"]["POSITION"])
        ix = array(model, raw, p["indices"]).ravel() if "indices" in p else np.arange(len(pos))
        selected = ix.reshape(-1, 3)[keep].ravel()
        wanted, remap = np.unique(selected, return_inverse=True)
        new = {
            "attributes": {},
            "indices": acc(remap.reshape(-1, 1), {"componentType": 5125, "type": "SCALAR"}),
        }
        if "material" in p:
            new["material"] = p["material"]
        for semantic, i in p["attributes"].items():
            new["attributes"][semantic] = acc(array(model, raw, i)[wanted], model["accessors"][i])
        node = result["nodes"][ni]
        if "mesh" not in node:
            node["mesh"] = len(result["meshes"])
            result["meshes"].append({"name": mesh.get("name", "Scan"), "primitives": []})
        result["meshes"][node["mesh"]]["primitives"].append(new)
    if not result["meshes"]:
        raise ValueError("A derivative would be empty")
    result["buffers"] = [{"byteLength": len(output)}]
    write_glb(path, result, output)


def run():
    source = Path("source.glb")
    model, raw = read_glb(source)
    sha = hashlib.sha256(source.read_bytes()).hexdigest()
    proposal = inspect(model, raw, sha)
    if not Path("plan.json").exists():
        Path("proposal.json").write_text(json.dumps(proposal, separators=(",", ":")))
        return
    plan = json.loads(Path("plan.json").read_text())
    meta = json.loads(Path("metadata.json").read_text())
    parts, assigned = validate(plan, proposal)
    meta = {k: meta[k] for k in ("archiveSha256", "credit", "license")} | {"sourceSha256": sha}
    spans = proposal["primitives"]
    derivative(model, raw, spans, lambda i: i not in assigned, Path("shell.glb"), meta | {"role": "shell"})
    total = Path("shell.glb").stat().st_size
    for obj in plan["objects"]:
        key = obj["id"]
        file = Path(key + ".glb")
        derivative(
            model,
            raw,
            spans,
            parts[key].__contains__,
            file,
            meta | {"role": "piece", "id": key, "label": obj["label"]},
        )
        total += file.stat().st_size
        if total > 64 << 20:
            raise ValueError("Private derivative byte budget exceeded")
    receipt = {
        "schema": 1,
        "source": sha,
        "shellFaces": proposal["triangles"] - len(assigned),
        "objects": [
            {"id": o["id"], "label": o["label"], "faces": len(o["faces"])} for o in plan["objects"]
        ],
    }
    Path("receipt.json").write_text(json.dumps(receipt))
