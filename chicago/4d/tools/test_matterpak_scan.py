#!/usr/bin/env python3
"""The MatterPak preflight keeps stable source evidence for the review wizard."""

import importlib.util
import json
import sys
import tempfile
from pathlib import Path


MODULE = Path(__file__).with_name("places") / "scan_matterpak.py"
sys.path.insert(0, str(MODULE.parent))
spec = importlib.util.spec_from_file_location("scan_matterpak", MODULE)
scan = importlib.util.module_from_spec(spec)
spec.loader.exec_module(scan)
from cleanup_recipe import load_recipe


OBJ = """\
v 0 0 0
v 1 0 0
v 1 1 0
v 0 1 0
v 0 0 2
g floor_chunk
usemtl color_001
f 1 2 3 4
g captured_shape
usemtl color_002
f 1 2 5
"""


with tempfile.TemporaryDirectory(prefix="matterpak-scan-test-") as temporary:
    obj = Path(temporary) / "mesh.obj"
    obj.write_text(OBJ)
    first = scan.scan_obj(obj)
    second = scan.scan_obj(obj)

assert first == second
assert first["vertices"] == 5
assert first["triangles"] == 3
assert [item["id"] for item in first["groups"]] == ["floor_chunk", "captured_shape"]
assert first["groups"][0]["faceStart"] == 0
assert first["groups"][0]["faces"] == 2
assert first["groups"][1]["faceStart"] == 2
assert first["groups"][1]["materials"] == ["color_002"]
assert first["groups"][1]["bounds"] == {"min": [0.0, 0.0, 0.0], "max": [1.0, 0.0, 2.0]}
assert len(first["groups"][1]["sha256"]) == 64
assert json.loads(json.dumps(first)) == first

wine_store = MODULE.parents[2] / "places/packages/wine-store/cleanup-recipe.json"
recipe = load_recipe(wine_store)
load_recipe(wine_store, recipe["sourceSha256"])
try:
    load_recipe(wine_store, "0" * 64)
except ValueError as error:
    assert "sourceSha256" in str(error)
else:
    raise AssertionError("A cleanup recipe must reject a different MatterPak")
print("MatterPak scan inventory and source-bound cleanup recipe passed")
