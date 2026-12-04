"""Exercise fragment review before and after approved cuts (requires NumPy and Blender)."""

import hashlib
import io
import json
import tempfile
import zipfile
from pathlib import Path

from PIL import Image

from scan_matterpak import scan_matterpak


OBJ = """\
mtllib room.mtl
g floor
usemtl structure
v 0 0 0
v 6 0 0
v 6 6 0
v 0 6 0
f 1 2 3 4
g wall
usemtl wall
v 0 0 0
v 0 6 0
v 0 6 3
v 0 0 3
f 5 6 7 8
g ceiling
usemtl structure
v 0 0 3
v 0 6 3
v 6 6 3
v 6 0 3
f 9 10 11 12
g contact
usemtl trim
v 0.04 2.0 1.1
v 0.08 2.0 1.1
v 0.04 2.2 1.12
f 13 14 15
g near_ceiling
usemtl shade
v 4 4 2.79
v 4.2 4 2.79
v 4 4.2 2.82
f 16 17 18
g fragment
usemtl debris
v 2 2 1.2
v 2.2 2 1.2
v 2.2 2.15 1.24
f -3 -2 -1
g broad_panel
usemtl structure
v 4 1 1.3
v 5.2 1 1.3
v 4 2 1.3
f 22 23 24
"""


AFTER_CUT = """\
g bridge
usemtl connector
v 6 6 0
v 4.5 4.7 1.12
v 4.75 4.7 1.14
f -3 -2 -1
g remainder
usemtl offcut
v 4.57 4.85 1.22
f -3 -2 -1
"""


def make_archive(archive, obj):
    material = "\n".join(f"newmtl {name}\nmap_Kd room.jpg" for name in
                         ("structure", "wall", "trim", "shade", "debris", "connector", "offcut"))
    image = io.BytesIO()
    Image.new("RGB", (2, 2), (80, 120, 50)).save(image, format="JPEG")
    with zipfile.ZipFile(archive, "w") as bundle:
        bundle.writestr("capture/room.obj", obj)
        bundle.writestr("capture/room.mtl", material)
        bundle.writestr("capture/room.jpg", image.getvalue())
    return hashlib.sha256(archive.read_bytes()).hexdigest()


def test_fragment_review():
    with tempfile.TemporaryDirectory(prefix="matterpak-fragment-review-") as temporary:
        archive = Path(temporary) / "fixture.zip"
        pin = make_archive(archive, OBJ)
        plain = scan_matterpak(archive)
        first = scan_matterpak(archive, fragments=True)
        assert first == scan_matterpak(archive, fragments=True)
        review = first["mesh"].pop("fragmentReview")
        assert first == plain and plain["source"]["sha256"] == pin
        assert hashlib.sha256(archive.read_bytes()).hexdigest() == pin
        assert review["obj"] == "capture/room.obj" and review["status"] == "unreviewed"
        assert review["components"] == 5  # The floor, wall and ceiling share seam positions.
        item, = review["candidates"]
        source_line = OBJ.splitlines().index("f -3 -2 -1") + 1
        assert item == {
            "id": f"fragment-{source_line}",
            "bounds": {"min": [2.0, 2.0, 1.2], "max": [2.2, 2.15, 1.24]},
            "faceCount": 1,
            "triangles": 1,
            "objLines": [source_line],
            "groups": ["fragment"],
            "materials": ["debris"],
            "floorClearanceM": 1.2,
            "ceilingClearanceM": 1.76,
            "suggestedRegion": {"min": [1.998, 1.998, 1.198], "max": [2.202, 2.152, 1.242], "materials": ["debris"]},
        }


def test_shell_after_cuts(blender="blender"):
    with tempfile.TemporaryDirectory(prefix="matterpak-shell-review-") as temporary:
        root = Path(temporary)
        archive = root / "fixture.zip"
        pin = make_archive(archive, OBJ + AFTER_CUT)
        recipe_path = root / "reviewed.json"
        recipe = {
            "version": 1,
            "sourceSha256": pin,
            "objects": [
                {"id": "fixture-bridge", "action": "remove", "note": "Confirmed fixture artifact bridge",
                 "regions": [{"min": [4.5, 4.6, 0], "max": [6.1, 6.1, 1.3], "materials": ["connector"]}],
                 "faceCount": [1, 1]},
                {"id": "preserved-detail", "action": "keep", "note": "Confirmed fixture detail to retain",
                 "regions": [{"min": [1.9, 1.9, 1.1], "max": [2.3, 2.3, 1.3], "materials": ["debris"]}],
                 "faceCount": [1, 1]},
            ],
        }
        recipe_path.write_text(json.dumps(recipe))
        raw = scan_matterpak(archive, fragments=True)["mesh"]["fragmentReview"]
        assert all("offcut" not in candidate["materials"] for candidate in raw["candidates"])
        report = scan_matterpak(archive, fragments=True, recipe=recipe_path, blender=blender)
        review = report["mesh"]["fragmentReview"]
        assert report["source"]["sha256"] == pin
        assert review["recipeSha256"] == hashlib.sha256(recipe_path.read_bytes()).hexdigest()
        assert review["sourceFaces"] == 9 and review["remainingFaces"] == 8 and review["protectedFaces"] == 1
        item, = review["candidates"]
        assert item["materials"] == ["offcut"] and item["faceCount"] == 1
        assert sum(map(len, item["sourcePolygons"].values())) == 1
        assert item["regionMatchesSourcePolygons"]
        recipe["objects"].append({
            "id": item["id"], "action": "remove", "note": "Visually confirmed offcut in test fixture",
            "regions": [item["suggestedRegion"]], "faceCount": [item["faceCount"]] * 2,
        })
        recipe_path.write_text(json.dumps(recipe))
        confirmed = scan_matterpak(archive, fragments=True, recipe=recipe_path, blender=blender)["mesh"]["fragmentReview"]
        assert confirmed["remainingFaces"] == 7 and confirmed["candidates"] == []
        assert hashlib.sha256(archive.read_bytes()).hexdigest() == pin


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--blender", default="blender")
    args = parser.parse_args()
    test_fragment_review()
    test_shell_after_cuts(args.blender)
    print("Verified source-pinned detached fragment evidence before and after approved cuts")
