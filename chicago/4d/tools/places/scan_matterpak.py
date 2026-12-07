#!/usr/bin/env python3
"""Inventory a MatterPak mesh before Blender merges its source scan chunks.

MatterPak OBJ groups are capture chunks, not semantic objects.  This report keeps
their stable names, bounds, face ranges and materials so a review UI can propose
object splits. Use --fragments to also flag isolated pieces for visual review.
"""

import argparse
import hashlib
import json
import re
import subprocess
import tempfile
from pathlib import Path
from zipfile import BadZipFile

from cleanup_recipe import document_bytes, load_recipe
from import_matterpak import unpack_mesh


def _vertex_index(field, count):
    value = int(field.split("/", 1)[0])
    if value == 0:
        raise ValueError("OBJ vertex indices start at one")
    index = value - 1 if value > 0 else count + value
    if not 0 <= index < count:
        raise ValueError(f"OBJ vertex index {value} is out of range")
    return index


def _bounds(points):
    return {
        "min": [round(min(point[axis] for point in points), 6) for axis in range(3)],
        "max": [round(max(point[axis] for point in points), 6) for axis in range(3)],
    }


def scan_obj(path, *, fragments=False):
    """Return stable source evidence; no semantic labels are inferred here."""
    vertices = []
    groups = []
    source_faces = [] if fragments else None
    current = None
    material = None
    face_index = 0

    def group(name):
        nonlocal current
        current = {
            "id": name,
            "faceStart": face_index,
            "faces": 0,
            "materials": set(),
            "vertices": set(),
        }
        groups.append(current)

    with path.open(encoding="utf-8-sig") as source:
        for number, raw in enumerate(source, 1):
            fields = raw.strip().split()
            if not fields or fields[0] == "#":
                continue
            if fields[0] == "v" and len(fields) >= 4:
                vertices.append(tuple(float(value) for value in fields[1:4]))
            elif fields[0] == "g":
                if len(fields) != 2 or not re.fullmatch(r"[A-Za-z0-9_.-]+", fields[1]):
                    raise ValueError(f"Unsupported OBJ group on line {number}")
                group(fields[1])
            elif fields[0] == "usemtl":
                material = " ".join(fields[1:])
            elif fields[0] == "f":
                if current is None:
                    group("ungrouped")
                indices = tuple(_vertex_index(field, len(vertices)) for field in fields[1:])
                if len(set(indices)) < 3:
                    raise ValueError(f"Degenerate OBJ face on line {number}")
                if source_faces is not None:
                    source_faces.append((indices, number, current["id"], material))
                current["vertices"].update(indices)
                current["faces"] += len(fields) - 3  # polygon fan triangles
                if material:
                    current["materials"].add(material)
                face_index += len(fields) - 3

    if not vertices or not face_index:
        raise ValueError("MatterPak OBJ has no mesh geometry")
    seen = set()
    report = []
    for item in groups:
        if item["id"] in seen:
            raise ValueError(f"Duplicate OBJ group {item['id']}")
        seen.add(item["id"])
        if not item["faces"]:
            continue
        points = [vertices[index] for index in item.pop("vertices")]
        item["materials"] = sorted(item["materials"])
        item["bounds"] = _bounds(points)
        identity = json.dumps({key: item[key] for key in ("id", "faceStart", "faces", "bounds", "materials")},
                              sort_keys=True, separators=(",", ":")).encode()
        item["sha256"] = hashlib.sha256(identity).hexdigest()
        report.append(item)
    mesh = {
        "vertices": len(vertices),
        "triangles": face_index,
        "bounds": _bounds(vertices),
        "groups": report,
    }
    if source_faces is not None:
        try:
            from matterpak_fragments import fragment_review
        except ModuleNotFoundError as error:
            if error.name != "numpy":
                raise
            raise ValueError("Fragment review requires NumPy") from error
        mesh["fragmentReview"] = fragment_review(vertices, source_faces)
    return mesh


def review_remaining_shell(obj, recipe, source_sha, temporary, blender):
    saved_recipe = temporary / "reviewed-recipe.json"
    data = document_bytes(recipe)
    saved_recipe.write_bytes(data)
    load_recipe(saved_recipe, source_sha)
    report = temporary / "fragment-review.json"
    worker = Path(__file__).with_name("matterpak_fragments.py")
    command = [blender, "--background", "--factory-startup", "--disable-autoexec",
               "--python-exit-code", "1", "--python", str(worker), "--",
               str(obj), str(saved_recipe), str(report)]
    with (temporary / "fragment-review.log").open("w+") as log:
        result = subprocess.run(command, stdout=log, stderr=subprocess.STDOUT)
        if result.returncode:
            log.seek(0)
            raise ValueError("Blender fragment review failed:\n" + "\n".join(log.read().splitlines()[-20:]))
    return {**json.loads(report.read_text()), "recipeSha256": hashlib.sha256(data).hexdigest()}


def scan_matterpak(archive, *, fragments=False, recipe=None, blender="blender"):
    if recipe is not None and not fragments:
        raise ValueError("A cleanup recipe requires fragment review")
    archive = archive.resolve(strict=True)
    with tempfile.TemporaryDirectory(prefix="matterpak-scan-") as temporary, archive.open("rb") as source:
        source_sha = hashlib.file_digest(source, "sha256").hexdigest()
        source.seek(0)
        obj, textures = unpack_mesh(source, Path(temporary))
        mesh = scan_obj(obj, fragments=fragments and recipe is None)
        if recipe is not None:
            mesh["fragmentReview"] = review_remaining_shell(obj, recipe, source_sha, Path(temporary), blender)
        if fragments:
            source.seek(0)
            if hashlib.file_digest(source, "sha256").hexdigest() != source_sha:
                raise ValueError("MatterPak archive changed during fragment review")
            mesh["fragmentReview"]["obj"] = obj.relative_to(temporary).as_posix()
    return {
        "version": 1,
        "source": {"archive": archive.name, "sha256": source_sha},
        "mesh": {**mesh, "colorTextures": len(textures)},
        "review": {
            "status": "unreviewed",
            "note": "Source groups are capture chunks; confirm semantic objects before cleanup.",
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("matterpak", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--fragments", action="store_true",
                        help="Flag measured detached mesh fragments for visual review (requires NumPy)")
    parser.add_argument("--recipe", type=Path,
                        help="With --fragments, review the source shell after these approved object cuts")
    parser.add_argument("--blender", default="blender", help="Blender executable for review after cuts")
    args = parser.parse_args()
    try:
        report = scan_matterpak(args.matterpak, fragments=args.fragments, recipe=args.recipe, blender=args.blender)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    except (OSError, ValueError, BadZipFile) as error:
        parser.exit(1, f"MatterPak scan failed: {error}\n")
    if args.fragments:
        print(f"{len(report['mesh']['fragmentReview']['candidates'])} detached fragment candidates")
    print(f"{len(report['mesh']['groups'])} source groups; review required: {args.output}")


if __name__ == "__main__":
    main()
