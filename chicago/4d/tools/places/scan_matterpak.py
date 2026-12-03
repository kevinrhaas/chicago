#!/usr/bin/env python3
"""Inventory a MatterPak mesh before Blender merges its source scan chunks.

MatterPak OBJ groups are capture chunks, not semantic objects.  This report keeps
their stable names, bounds, face ranges and materials so a review UI can propose
object splits without pretending that a chunk is already a chair or a person.
"""

import argparse
import hashlib
import json
import re
import tempfile
from pathlib import Path

from import_matterpak import digest_file, unpack_mesh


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


def scan_obj(path):
    """Return stable source evidence; no semantic labels are inferred here."""
    vertices = []
    groups = []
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
                indices = {_vertex_index(field, len(vertices)) for field in fields[1:]}
                if len(indices) < 3:
                    raise ValueError(f"Degenerate OBJ face on line {number}")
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
    return {
        "vertices": len(vertices),
        "triangles": face_index,
        "bounds": _bounds(vertices),
        "groups": report,
    }


def scan_matterpak(archive):
    archive = archive.resolve(strict=True)
    with tempfile.TemporaryDirectory(prefix="matterpak-scan-") as temporary:
        obj, textures = unpack_mesh(archive, Path(temporary))
        mesh = scan_obj(obj)
    return {
        "version": 1,
        "source": {"archive": archive.name, "sha256": digest_file(archive)},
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
    args = parser.parse_args()
    try:
        report = scan_matterpak(args.matterpak)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    except (OSError, ValueError) as error:
        parser.exit(1, f"MatterPak scan failed: {error}\n")
    print(f"{len(report['mesh']['groups'])} source groups; review required: {args.output}")


if __name__ == "__main__":
    main()
