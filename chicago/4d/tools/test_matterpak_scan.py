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
from cleanup_recipe import apply_choices, compose_recipe, crop_corners, crop_uv, load_recipe, unique_choice_keys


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

with tempfile.TemporaryDirectory(prefix="matterpak-recipe-test-") as temporary:
    base = Path(temporary) / "base.json"
    zone = Path(temporary) / "zone.json"
    source = {"version": 1, "sourceSha256": "1" * 64}
    captured = {"id": "table", "action": "keep", "note": "Reviewed source faces",
                "regions": [{"min": [0, 0, 0], "max": [1, 1, 1]}]}
    initial = {**source, "objects": [captured]}
    base.write_text(json.dumps(initial))
    photo = {"material": "color_002", "corners": [[0.1, 0.2], [0.6, 0.3], [0.7, 0.9], [0.1, 0.7]],
             "swapAxes": True}
    part = {"shape": "cylinder", "center": [0, 0, 0], "size": [1, 1, 0.05],
            "texture": {**photo, "plane": "xy"}}
    fitted = {**captured, "action": "replace", "archetype": "round-table", "placement": {"at": [0, 0, 0.7]}}
    patch = {"id": "floor-patch", "center": [1, 0, 0], "size": [0.5, 0.5], "plane": "xy", "textures": [photo]}
    reviewed = {**source, "archetypes": {"round-table": {"parts": [part]}}, "objects": [fitted], "surfaces": [patch]}
    zone.write_text(json.dumps(reviewed))
    try:
        compose_recipe(base, [zone])
    except ValueError as error:
        assert "dropObjects" in str(error)
    else:
        raise AssertionError("A zone must explicitly supersede captured IDs")
    zone.write_text(json.dumps({**reviewed, "dropObjects": ["table"]}))
    merged = compose_recipe(base, [zone], source["sourceSha256"])
    assert merged["objects"] == [fitted] and merged["surfaces"] == [patch]
    assert json.loads(base.read_text()) == initial
    assert crop_uv(1, 0, crop_corners(photo)) == tuple(photo["corners"][3])
    zone.write_text(json.dumps({**reviewed, "sourceSha256": "2" * 64, "dropObjects": ["table"]}))
    try:
        compose_recipe(base, [zone])
    except ValueError as error:
        assert "sourceSha256" in str(error)
    else:
        raise AssertionError("Zone fragments must identify the same source archive")

    editable = {**fitted, "catalog": {"name": "Table", "description": "Reviewed table from the scan."},
                "offset": [0.4, -0.2, 0], "retain": captured["regions"]}
    artifact = {**captured, "id": "capture-artifact", "action": "remove"}
    authored = {**merged, "objects": [editable, artifact]}
    decisions = {**source, "decisions": {"table": "keep"}}
    kept = apply_choices(authored, decisions)
    assert kept["objects"][0] == {**captured, "catalog": editable["catalog"]}
    assert kept["objects"][1] == artifact and kept["surfaces"] == [patch]
    assert apply_choices(authored, {**source, "decisions": {"table": "refine"}}) == authored
    removed = apply_choices(authored, {**source, "decisions": {"table": "remove"}})
    assert removed["objects"][0] == {**captured, "action": "remove"} and removed["surfaces"] == [patch]
    donor = {**patch, "id": "donor-floor-patch", "textures": [{**photo, "material": "color_003"}],
             "repeat": [2, 3], "feather": .25, "tint": "#767676"}
    wall = {**patch, "id": "wall-patch", "plane": "xz"}
    furnished = {**authored, "surfaces": [patch, donor, wall]}
    plan = {
        **decisions, "moves": {"table": [.6, .2]},
        "surfaceEdits": {"donor-floor-patch": {"textureFrom": "floor-patch"},
                         "floor-patch": {"textureFrom": "donor-floor-patch", "tint": "#8040FF"}},
    }
    changed = apply_choices(furnished, plan)
    assert changed["objects"][0]["offset"] == [.6, .2, 0]
    moved_refinement = apply_choices(furnished, {**source, "decisions": {}, "moves": plan["moves"]})
    assert moved_refinement["objects"][0]["offset"] == [1, 0, 0]
    assert changed["surfaces"] == [
        {**patch, "textures": donor["textures"], "repeat": donor["repeat"], "feather": donor["feather"], "tint": "#8040ff"},
        {**patch, "id": donor["id"], "tint": donor["tint"]},
        wall,
    ]
    assert furnished["surfaces"] == [patch, donor, wall] and furnished["objects"][0] == editable
    for invalid in (
        {**decisions, "sourceSha256": "2" * 64},
        {**source, "decisions": {"table": "replace"}},
        {**source, "decisions": {"capture-artifact": "keep"}},
        {**source, "decisions": {"other": "keep"}},
        {**source, "decisions": {"table": "remove"}, "moves": plan["moves"]},
        {**source, "decisions": {}, "moves": {"capture-artifact": [0, 1]}},
        {**source, "decisions": {}, "moves": {"table": [10, 0]}},
        {**decisions, "moves": {"table": [True, 0]}},
        {**decisions, "moves": []},
        {**decisions, "surfaceEdits": {"floor-patch": {"textureFrom": "wall-patch"}}},
        {**decisions, "surfaceEdits": {"floor-patch": {"textureFrom": "other"}}},
        {**decisions, "surfaceEdits": {"other": {"tint": "#000000"}}},
        {**decisions, "surfaceEdits": {"floor-patch": {"tint": "#xyz"}}},
        {**decisions, "surfaceEdits": {"floor-patch": {}}},
    ):
        try:
            apply_choices(furnished, invalid)
        except ValueError:
            pass
        else:
            raise AssertionError(f"Expected rejection of invalid cleanup choices {invalid}")
    try:
        json.loads('{"table":"keep","table":"remove"}', object_pairs_hook=unique_choice_keys)
    except ValueError as error:
        assert "duplicate key" in str(error)
    else:
        raise AssertionError("A choices file must reject duplicate decisions")

print("MatterPak scan inventory, source-bound cleanup recipes, zone composition, and placement and surface choices passed")
