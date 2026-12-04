#!/usr/bin/env python3
"""Exercise the local Places workflow with a synthetic textured MatterPak.

Run from Chicago 4D with python3 -B tools/places/test_prepare_place.py.
Requires Blender, Pillow and Node. The fixture and all packages are temporary.
"""

import hashlib
import json
import math
import shlex
import subprocess
import sys
import tempfile
from pathlib import Path

from test_cleanup_review_bake import glb, make_fixture, photographed_surface, tagged

PREPARE = Path(__file__).with_name("prepare_place.py").resolve()


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path, data):
    path.write_text(json.dumps(data), encoding="utf-8")
    return path


def blender_wrapper(path, before=""):
    path.write_text('#!/bin/sh\n' + before + 'exec blender --threads 2 "$@"\n', encoding="utf-8")
    path.chmod(0o755)
    return path


def check_empty_room(package, reviewed_path, source):
    reviewed = read_json(reviewed_path)
    record = read_json(package / "place.json")
    assert record["source"] == source and not record.get("objects")
    assert "cleanupReview" not in record
    assert (package / "reviewed-recipe.json").read_bytes() == reviewed_path.read_bytes()
    plan = read_json(package / "cleanup-plan.json")
    assert plan["sourceSha256"] == source["sha256"]
    assert plan["recipeSha256"] == hashlib.sha256(reviewed_path.read_bytes()).hexdigest()
    assert plan["decisions"] == dict.fromkeys(("kept", "refined", "removed"), "remove")
    assert "moves" not in plan and "rotations" not in plan

    applied = read_json(package / "cleanup-recipe.json")
    assert {edit["action"] for edit in applied["objects"]} == {"remove"}
    assert applied["route"] == reviewed["route"] and applied["surfaceGroups"] == reviewed["surfaceGroups"]
    for name in ("place-original.glb", record["model"], record["mobileModel"]):
        model, _ = glb(package / name)
        assert not tagged(model)
        assert set(tagged(model, "placeSurface")) == {patch["id"] for patch in reviewed["surfaces"]}
        shell = {node["name"] for node in model["nodes"]
                 if "mesh" in node and "placeSurface" not in node.get("extras", {})}
        assert shell == {"floor-west", "floor-east"}
    return plan, applied


def smoke(root):
    archive = root / "cedar-room-scan.zip"
    reviewed, choices = make_fixture(archive)
    base = write_json(root / "base-recipe.json", reviewed)
    refined = reviewed["objects"][1]
    new_catalog = {**refined["catalog"], "name": "Cedar display table"}
    fragment = write_json(root / "catalog-fragment.json", {
        "version": 1, "sourceSha256": reviewed["sourceSha256"],
        "dropObjects": [refined["id"]], "objects": [{**refined, "catalog": new_catalog}],
    })
    output = root / "places"
    wrapper = blender_wrapper(root / "blender-small")
    rights = {
        "credit": "Synthetic Places fixture",
        "url": "https://example.invalid/cedar-room",
        "license": "The test generates its geometry and color textures.",
    }

    def run(slug, *options, blender=wrapper, error=None):
        completed = subprocess.run([
            sys.executable, "-B", str(PREPARE), str(archive),
            "--output", str(output), "--slug", slug, "--title", "Cedar Room",
            "--blender", str(blender), "--skip-ktx2", "--mobile-texture-size", "128",
            "--credit", rights["credit"], "--source-url", rights["url"], "--license", rights["license"],
            *map(str, options),
        ], capture_output=True, text=True)
        transcript = completed.stdout + completed.stderr
        if error is None:
            assert completed.returncode == 0, transcript
        else:
            assert completed.returncode != 0 and error in transcript, transcript
        return output / slug

    draft = run("cedar-room", "--recipe", base, "--fragment", fragment, "--spawn", 2, 1.6, 270)
    record = read_json(draft / "place.json")
    inventory = read_json(draft / "scan-report.json")
    assert inventory["source"] == {"archive": archive.name, "sha256": reviewed["sourceSha256"]}
    assert inventory["review"]["status"] == "unreviewed"
    assert inventory["mesh"]["triangles"] == 12 and inventory["mesh"]["colorTextures"] == 5
    assert record["source"] == {"type": "matterpak", **inventory["source"], **rights}
    assert record["spawn"] == {"local_e": 2, "local_n": 1.6, "yaw_deg": 270}
    assert set(record["cleanupReview"]["objects"]) == {"kept", "refined", "removed"}
    assert record["cleanupReview"]["stops"] == reviewed["route"]
    assert (draft / "place-review.glb").is_file()
    assert (draft / "place-original.glb").is_file()
    assert not list(draft.glob("*.zip"))

    prepared_recipe = draft / "cleanup-recipe.json"
    composed = read_json(prepared_recipe)
    assert next(edit["catalog"] for edit in composed["objects"] if edit["id"] == "refined") == new_catalog
    choices["recipeSha256"] = record["cleanup"]["sha256"]
    plan = write_json(root / "plan.json", choices)
    tidied = run("cedar-room-tidied", "--recipe", prepared_recipe, "--plan", plan)
    assert (tidied / "reviewed-recipe.json").read_bytes() == prepared_recipe.read_bytes()
    wrong = run("wrong-recipe", "--recipe", base, "--plan", plan, error="exact cleanup recipe")
    assert not wrong.exists()
    final = read_json(tidied / "place.json")
    assert final["source"] == record["source"]
    assert set(final["spawn"]) == {"local_e", "local_n", "yaw_deg"}
    assert {entry["id"] for entry in final["objects"]} == {"kept", "refined"}
    assert {edit["id"]: edit["action"] for edit in read_json(tidied / "cleanup-recipe.json")["objects"]} == {
        "kept": "keep", "refined": "replace", "removed": "remove", "capture": "remove",
    }
    assert read_json(tidied / "reviewed-recipe.json") == composed
    assert read_json(tidied / "cleanup-plan.json") == choices

    # A reviewed recipe can already include kept or repaired furniture.
    mixed = {**composed, "objects": [], "route": [*composed["route"], {"name": "Rear room", "at": [5, 5]}]}
    for edit in composed["objects"]:
        if edit["id"] in ("kept", "removed"):
            edit = {key: value for key, value in edit.items() if key != "parts"}
            if edit["id"] == "kept":
                edit["action"] = "keep"
            else:
                edit.update(action="repair", smooth={"passes": 1, "limit": .02})
        mixed["objects"].append(edit)
    mixed_path = write_json(root / "mixed-recipe.json", mixed)
    plain_room = run("cedar-room-empty", "--recipe", mixed_path, "--empty")
    plain_plan, plain_recipe = check_empty_room(plain_room, mixed_path, record["source"])
    assert "surfaceEdits" not in plain_plan and plain_recipe["surfaces"] == mixed["surfaces"]

    # A v1 viewer plan without a recipe pin still loads. The output pins its exact reviewed recipe.
    finish_plan = write_json(root / "finish-plan.json", {
        "version": 1, "sourceSha256": mixed["sourceSha256"], "decisions": {"refined": "refine"},
        "moves": {"refined": [-.42, .26]}, "rotations": {"kept": 90},
        "surfaceEdits": choices["surfaceEdits"],
    })
    finished_room = run("cedar-room-empty-finished", "--recipe", mixed_path, "--empty", "--plan", finish_plan)
    used_plan, _ = check_empty_room(finished_room, mixed_path, record["source"])
    assert used_plan["surfaceEdits"] == choices["surfaceEdits"]
    patch, donor = mixed["surfaces"]
    model, data = glb(finished_room / "place-original.glb")
    surfaces = tagged(model, "placeSurface")
    material, pixels = photographed_surface(model, data, surfaces[patch["id"]])
    _, donor_pixels = photographed_surface(model, data, surfaces[donor["id"]])
    assert pixels == donor_pixels
    tint = material["pbrMetallicRoughness"]["baseColorFactor"]
    assert all(math.isclose(value, expected, abs_tol=1e-6)
               for value, expected in zip(tint, [.2158605, .05126946, 1, 1], strict=True))
    assert not run("empty-wrong-recipe", "--recipe", mixed_path, "--empty", "--plan", plan,
                   error="exact cleanup recipe").exists()
    assert not run("empty-no-recipe", "--empty", error="--empty need --recipe").exists()

    unreachable = write_json(root / "unreachable-recipe.json", {
        **mixed, "route": [*mixed["route"], {"name": "Off scan", "at": [7, 7]}],
    })
    assert not run("empty-unreachable", "--recipe", unreachable, "--empty",
                   error="Cleanup route cannot reach Off scan").exists()

    bad_plan = write_json(root / "wrong-source.json", {**choices, "sourceSha256": "0" * 64})
    missing = run("wrong-source", "--recipe", base, "--plan", bad_plan, error="exact reviewed MatterPak")
    assert not missing.exists()
    run("cedar-room", error="Output already exists")
    assert read_json(draft / "place.json") == record
    run("../escape", error="--slug must contain lowercase letters")
    assert not (root / "escape").exists()

    dangling = output / "dangling"
    dangling.symlink_to(root / "absent", target_is_directory=True)
    run("dangling", error="Output already exists")
    assert dangling.is_symlink() and not (root / "absent").exists()

    raced = output / "late-arrival"
    racing_blender = blender_wrapper(root / "blender-race", f"mkdir {shlex.quote(str(raced))} || exit 1\n")
    run(raced.name, blender=racing_blender, error="Output already exists")
    assert raced.is_dir() and not list(raced.iterdir())
    assert not list(output.glob(".prepare-place-*"))

    print("Verified source inventory, portable review, plan replay, empty rooms, and output collisions")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="prepare-place-test-") as temporary:
        smoke(Path(temporary))
