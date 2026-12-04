#!/usr/bin/env python3
"""Prepare a MatterPak inventory and Places package for local review.

Start with a source archive to inventory its mesh and walk the scan. Add a
reviewed cleanup recipe and any source-bound fragments to compare the original
objects with their replacements. Pass a viewer plan to bake the selected
decisions into a new package and keep the recipe and plan for later replay.
Use --empty to bake the room with all cataloged objects removed.
"""

import argparse
import hashlib
import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from zipfile import BadZipFile

from cleanup_recipe import (
    MAX_RECIPE_BYTES, apply_choices, compose_recipe, document_bytes, load_recipe,
    read_document, review_object_ids, unique_choice_keys,
)
from scan_matterpak import scan_matterpak

TOOLS = Path(__file__).resolve().parent
PLACE_SCHEMA = TOOLS.parent.parent / "renderers" / "web" / "js" / "places.js"

VALIDATE_PACKAGE = """
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [schema, manifest, slug, sha] = process.argv.slice(1);
const { placeRecord } = await import(pathToFileURL(schema));
const record = placeRecord(JSON.parse(readFileSync(manifest, 'utf8')), slug);
if (record.source.sha256 !== sha) throw new Error('Package and inventory source hashes differ');
"""


def write_json(path, data, *, max_bytes=None):
    encoded = (json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    if max_bytes is not None and len(encoded) > max_bytes:
        raise ValueError(f"{path.name} exceeds {max_bytes} bytes")
    path.write_bytes(encoded)


def mark_repository_assets(package):
    manifest = package / "place.json"
    record = json.loads(manifest.read_text(encoding="utf-8"))
    models = [record["mobileModel"]]
    if not record.get("desktopParts"):
        models.append(record["model"])
    review = record.get("cleanupReview")
    if review and not review.get("parts"):
        models.append(review["model"])

    integrity = {}
    for name in dict.fromkeys(models):
        model = package / name
        with model.open("rb") as stream:
            integrity[name] = {"bytes": model.stat().st_size, "sha256": hashlib.file_digest(stream, "sha256").hexdigest()}
    record.update(assetDelivery="repository", modelIntegrity=integrity)
    write_json(manifest, record)


def require_new(path):
    try:
        path.lstat()
    except FileNotFoundError:
        return
    raise FileExistsError(f"Output already exists: {path}")


def empty_room_plan(reviewed, reviewed_sha, authored_plan):
    plan = {
        "version": reviewed["version"],
        "sourceSha256": reviewed["sourceSha256"],
        "recipeSha256": reviewed_sha,
        "decisions": {edit["id"]: "remove" for edit in reviewed["objects"] if "catalog" in edit},
    }
    if "surfaceEdits" in authored_plan:
        plan["surfaceEdits"] = authored_plan["surfaceEdits"]
    return plan


def prepare(args):
    original = args.matterpak.resolve(strict=True)
    target = args.output.absolute() / args.slug
    require_new(target)
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".prepare-place-", dir=target.parent) as temporary:
        work = Path(temporary)
        # Every stage reads the same bytes, including when the original path is replaced.
        source = work / "source"
        source.mkdir()
        archive = source / original.name
        shutil.copyfile(original, archive)
        inventory = scan_matterpak(archive)
        source_sha = inventory["source"]["sha256"]

        package = work / "package"
        command = [
            sys.executable, "-B", str(TOOLS / "import_matterpak.py"), str(archive),
            "--output", str(package), f"--slug={args.slug}", f"--title={args.title}",
        ]
        for name in ("credit", "source_url", "license", "blender", "ktx_quality", "mobile_texture_size",
                     "furniture_catalog"):
            value = getattr(args, name)
            if value is not None:
                command.append(f"--{name.replace('_', '-')}={value}")
        for name in ("skip_ktx2", "split_desktop", "meshopt", "keep_blend"):
            if getattr(args, name):
                command.append("--" + name.replace("_", "-"))
        if args.spawn is not None:
            command += ["--spawn", *map(str, args.spawn)]

        if args.recipe:
            reviewed_path = work / "reviewed-recipe.json"
            if args.fragment:
                reviewed = compose_recipe(args.recipe, args.fragment, source_sha)
                write_json(reviewed_path, reviewed, max_bytes=MAX_RECIPE_BYTES)
            else:
                reviewed_path.write_bytes(document_bytes(args.recipe))
                reviewed = load_recipe(reviewed_path, source_sha)
            recipe_path = reviewed_path
            if args.plan or args.empty:
                reviewed_sha = hashlib.sha256(document_bytes(reviewed_path)).hexdigest()
                plan = {}
                if args.plan:
                    plan = read_document(args.plan, object_pairs_hook=unique_choice_keys)
                    recipe = apply_choices(reviewed, plan, recipe_sha256=reviewed_sha)
                if args.empty:
                    plan = empty_room_plan(reviewed, reviewed_sha, plan)
                    recipe = apply_choices(reviewed, plan, recipe_sha256=reviewed_sha)
                recipe_path = work / "baked-recipe.json"
                write_json(recipe_path, recipe, max_bytes=MAX_RECIPE_BYTES)
            elif review_object_ids(reviewed):
                command.append("--review-model")
            command += ["--recipe", str(recipe_path)]

        subprocess.run(command, check=True)
        if args.repository_assets:
            mark_repository_assets(package)
        subprocess.run([
            "node", "--input-type=module", "-e", VALIDATE_PACKAGE,
            str(PLACE_SCHEMA), str(package / "place.json"), args.slug, source_sha,
        ], check=True)
        write_json(package / "scan-report.json", inventory)
        if args.plan or args.empty:
            shutil.copyfile(reviewed_path, package / "reviewed-recipe.json")
            write_json(package / "cleanup-plan.json", plan, max_bytes=MAX_RECIPE_BYTES)

        # A competing run can complete while Blender is working. Its package is nonempty.
        require_new(target)
        package.rename(target)
    return target


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("matterpak", type=Path, help="Source MatterPak ZIP")
    parser.add_argument("--output", type=Path, required=True, help="Parent directory for the new package")
    parser.add_argument("--slug", required=True, help="Package directory and Places route name")
    parser.add_argument("--title", required=True, help="Display title in Places")
    parser.add_argument("--recipe", type=Path, help="Reviewed cleanup recipe for this archive")
    parser.add_argument("--fragment", type=Path, action="append", default=[],
                        help="Source-bound recipe fragment to compose in order (repeatable)")
    parser.add_argument("--plan", type=Path, help="Exported viewer decisions to apply to the reviewed recipe")
    parser.add_argument("--furniture-catalog", type=Path,
                        help="Catalog JSON and sibling furniture models (defaults to the shared Places library)")
    parser.add_argument("--empty", action="store_true",
                        help="Bake the room without cataloged objects and keep surface finishes from --plan")
    parser.add_argument("--spawn", nargs=3, type=float, metavar=("EAST", "NORTH", "BEARING"),
                        help="Entry coordinates in local metres and bearing in degrees (automatic if omitted)")
    parser.add_argument("--credit", help="Source credit (defaults to Matterport)")
    parser.add_argument("--source-url", help="Original source URL")
    parser.add_argument("--license", help="Documented reuse license or permission")
    parser.add_argument("--blender", help="Blender executable (defaults to blender)")
    parser.add_argument("--mobile-texture-size", type=int, help="Mobile texture size cap in pixels (default 512)")
    parser.add_argument("--ktx-quality", type=int, help="Optional desktop KTX2 color quality from 1 to 255")
    parser.add_argument("--skip-ktx2", action="store_true", help="Use JPEG web models without the KTX2 encoder")
    parser.add_argument("--split-desktop", action="store_true", help="Split large desktop and review GLBs into upload pieces")
    parser.add_argument("--repository-assets", action="store_true",
                        help="Record model integrity for revision-pinned repository delivery")
    parser.add_argument("--meshopt", action="store_true", help="Compress browser geometry with glTF Transform")
    parser.add_argument("--keep-blend", action="store_true", help="Also save the editable Blender scene")
    args = parser.parse_args()
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", args.slug):
        parser.error("--slug must contain lowercase letters or numbers separated by hyphens")
    if (args.fragment or args.plan or args.empty) and not args.recipe:
        parser.error("--fragment, --plan and --empty need --recipe")
    if args.spawn is not None and not all(map(math.isfinite, args.spawn)):
        parser.error("--spawn requires three finite values")
    try:
        package = prepare(args)
    except subprocess.CalledProcessError as error:
        parser.exit(1, f"Places preparation stopped at a failed stage (exit {error.returncode}).\n")
    except (OSError, ValueError, BadZipFile) as error:
        parser.exit(1, f"Could not prepare Places package: {error}\n")
    print(f"Prepared {package / 'place.json'} and {package / 'scan-report.json'}")


if __name__ == "__main__":
    main()
