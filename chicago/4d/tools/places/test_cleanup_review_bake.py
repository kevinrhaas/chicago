"""Scratch Blender smoke for the Places build-side cleanup replay.

Copy this blob to a scratch Python file and run it with the Chicago 4D
repository root as its first argument. Uses installed Blender and Pillow.
"""
import hashlib
import io
import json
import struct
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

from PIL import Image


def glb(path):
    data = path.read_bytes()
    size, kind = struct.unpack_from("<I4s", data, 12)
    assert kind == b"JSON"
    return json.loads(data[20:20 + size]), data[28 + size:]


def buffer(model, data, view):
    info = model["bufferViews"][view]
    start = info.get("byteOffset", 0)
    return data[start:start + info["byteLength"]]


def tagged(model):
    return {node["extras"]["placeObject"]: node for node in model["nodes"]
            if "placeObject" in node.get("extras", {})}


def geometry(model, data, node):
    primitives = model["meshes"][node["mesh"]]["primitives"]
    assert len(primitives) == 1 and not ({"scale", "rotation", "matrix"} & node.keys()), node
    attributes = primitives[0]["attributes"]

    def vectors(attribute, width, translation):
        accessor = model["accessors"][attributes[attribute]]
        assert accessor["componentType"] == 5126 and accessor.get("byteOffset", 0) == 0
        values = struct.iter_unpack("<" + "f" * width, buffer(model, data, accessor["bufferView"]))
        return sorted(set(tuple(round(a + b, 5) for a, b in zip(vec, translation)) for vec in values))

    return vectors("POSITION", 3, node.get("translation", [0, 0, 0])), vectors("TEXCOORD_0", 2, [0, 0])


def make_fixture(archive):
    photos = {"floor": (155, 140, 90), "kept": (180, 15, 20), "refined": (40, 160, 15),
              "removed": (15, 30, 180), "capture": (220, 70, 150)}
    coords = {"kept": (1.1, 2.4, .55), "refined": (2.3, 3.9, .66),
              "removed": (4.75, 3.2, .82), "capture": (5.25, 1.2, 1.45)}
    source = ["mtllib image.mtl", "vt .07 .11", "vt .91 .12", "vt .85 .92", "vt .13 .83"]
    library = []

    def surface(name, material, e, n, z, width, depth, first):
        points = [(e, n, z), (e + width, n, z), (e + width, n + depth, z), (e, n + depth, z)]
        source.extend([f"o {name}", f"usemtl {material}", *[f"v {x} {y} {z}" for x, y, z in points],
                       "f " + " ".join(f"{first + i}/{i + 1}" for i in range(4))])

    surface("floor-west", "floor", 0, 0, 0, 3, 6, 1)
    surface("floor-east", "floor", 3, 0, 0, 3, 6, 5)
    for i, (name, point) in enumerate(coords.items()):
        surface(name, name, *point, .40, .45, 9 + i * 4)
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED) as bundle:
        for name, rgb in photos.items():
            image = Image.new("RGB", (150, 150), rgb)
            pixels = io.BytesIO()
            image.save(pixels, format="JPEG")
            bundle.writestr(f"{name}.jpg", pixels.getvalue())
            library.extend([f"newmtl {name}", "Kd 1 1 1", f"map_Kd {name}.jpg", ""])
        bundle.writestr("fixture.obj", "\n".join(source) + "\n")
        bundle.writestr("image.mtl", "\n".join(library))

    pin = {"version": 1, "sourceSha256": hashlib.sha256(archive.read_bytes()).hexdigest()}
    edits = []
    for name, (e, n, z) in coords.items():
        region = {"min": [e - .01, n - .01, z - .01], "max": [e + .42, n + .47, z + .01]}
        edit = {"id": name, "action": "remove" if name == "capture" else "replace",
                "note": "Reviewed source faces", "regions": [region]}
        if name != "capture":
            texture = {"material": name, "min": [.12, .14], "max": [.86, .90], "plane": "xy"}
            edit.update(parts=[{"shape": "box", "center": [e + .33, n + .31, z - .19],
                                "size": [.25, .28, .32], "texture": texture}],
                        offset=[.31, .22, 0], catalog={"name": name, "description": f"The {name} sample."})
        edits.append(edit)
    patch = {"id": "permanent-floor-patch", "center": [2.4, 2.35, .015], "size": [.45, .40], "plane": "xy",
             "textures": [{"material": "floor", "min": [.17, .19], "max": [.89, .87]}]}
    reviewed = {**pin, "objects": edits, "surfaces": [patch], "route": [{"name": "Entry", "at": [2.0, 1.6]}],
                "navigation": {"cell": .10, "radius": .24, "dynamicObjects": True}}
    choices = {**pin, "decisions": {"kept": "keep", "removed": "remove", "refined": "refine"}}
    return reviewed, choices


def smoke(tools, proof):
    archive = proof / "fixture.zip"
    reviewed, choices = make_fixture(archive)
    authored, plan, applied = [proof / name for name in ("reviewed.json", "choices.json", "applied.json")]
    authored.write_text(json.dumps(reviewed))
    plan.write_text(json.dumps(choices))
    wrapper = proof / "blender-small"
    wrapper.write_text('#!/bin/sh\nexec blender --threads 2 "$@"\n')
    wrapper.chmod(0o755)

    def run(script, *args):
        subprocess.run([sys.executable, "-B", str(tools / script), *map(str, args)], check=True)

    run("cleanup_recipe.py", "--matterpak", archive, "--base", authored, "--choices", plan, "--output", applied)
    delta = json.loads(applied.read_text())
    assert json.loads(authored.read_text()) == reviewed and delta["surfaces"] == reviewed["surfaces"]
    assert delta["objects"][2]["action"] == "remove" and "catalog" not in delta["objects"][2]
    assert delta["objects"][0]["action"] == "keep" and "offset" not in delta["objects"][0]
    assert delta["objects"][1] == reviewed["objects"][1] and delta["objects"][3:] == reviewed["objects"][3:]

    def build(recipe, out, *args):
        run("import_matterpak.py", archive, "--output", out, "--slug", "fixture", "--title", "Review Fixture",
            "--spawn", 2.0, 1.6, 270, "--skip-ktx2", "--mobile-texture-size", 128,
            "--blender", wrapper, "--recipe", recipe, *args)

    preview, out = proof / "preview", proof / "applied"
    build(authored, preview, "--review-model")
    build(applied, out)
    before = json.loads((preview / "place.json").read_text())
    after = json.loads((out / "place.json").read_text())
    assert before["cleanupReview"] == {"model": "place-review.glb", "objects": ["kept", "refined", "removed"],
                                      "stops": reviewed["route"]}
    assert before["originalTextures"] == 4 and after["originalTextures"] == 3
    assert "cleanupReview" not in after and "retiredSourceTextures" not in after
    assert not (out / "place-review.glb").exists()
    assert [entry["id"] for entry in after["objects"]] == ["kept", "refined"]
    raw, raw_data = glb(preview / "place-review.glb")
    final, final_data = glb(out / "place-original.glb")
    refined, refined_data = glb(preview / "place-original.glb")
    shell = [node for node in raw["nodes"] if node.get("extras", {}).get("placeScanShell") is True]
    assert len(shell) == 1 and len(raw["nodes"]) == 4 and "placeObject" not in shell[0]["extras"]
    primitives = raw["meshes"][shell[0]["mesh"]]["primitives"]
    assert sum(raw["accessors"][primitive["indices"]]["count"] for primitive in primitives) == 12
    assert "placeScanShell" not in str(final["nodes"]) and "permanent-floor-patch" in str(final["nodes"])
    assert "permanent-floor-patch" not in str(raw["nodes"])
    assert not any("capture" in node["name"] for node in raw["nodes"])
    originals, retained, authored_nodes = tagged(raw), tagged(final), tagged(refined)
    assert set(originals) == {"kept", "refined", "removed"} and set(retained) == {"kept", "refined"}
    kept_geometry = geometry(raw, raw_data, originals["kept"])
    assert kept_geometry == geometry(final, final_data, retained["kept"])
    assert kept_geometry != geometry(refined, refined_data, authored_nodes["kept"])
    assert kept_geometry[1] == [(.07, .89), (.13, .17), (.85, .08), (.91, .88)]
    assert geometry(final, final_data, retained["refined"]) == geometry(refined, refined_data, authored_nodes["refined"])
    assert all("KHR_materials_unlit" in material.get("extensions", {}) for material in raw["materials"])
    assert len(raw["images"]) == 4 and all("capture" not in image["name"] for image in raw["images"])
    for image in raw["images"]:
        with Image.open(io.BytesIO(buffer(raw, raw_data, image["bufferView"]))) as decoded:
            assert max(decoded.size) == 128
    print("Verified original shell, tagged UV/positions, removed captures, unchanged refinements, removed atlas and fixed infill")


if __name__ == "__main__":
    root = Path(sys.argv[1]).resolve()
    with tempfile.TemporaryDirectory(prefix="places-replay-smoke-") as tmp:
        smoke(root / "chicago/4d/tools/places", Path(tmp))
