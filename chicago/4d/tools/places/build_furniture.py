#!/usr/bin/env python3
"""Build the reusable Places furniture kit from the approved scan and authored parts.

Run from chicago/4d:
    python3 tools/places/build_furniture.py /path/to/Wine_Store_MatterPak.zip
    python3 tools/places/build_furniture.py /path/to/Wine_Store_MatterPak.zip --check
"""

import argparse
import json
import math
from pathlib import Path
from shutil import copyfile
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from PIL import Image, ImageEnhance

from cleanup_recipe import crop_corners, crop_uv, load_recipe
from import_matterpak import asset_path, digest_file, pack_buffers, restore_scan_images, write_glb

LIBRARY = Path(__file__).resolve().parents[2] / "places" / "furniture"
ATLAS_WIDTH = 512
PADDING = 4
PALETTE = {
    "base": (73, 56, 42),
    "brass": (142, 112, 70),
    "diffuser": (249, 220, 161),
    "linen": (225, 196, 150),
    "binding": (181, 150, 104),
}


def authored_swatch(name):
    """Bake the warm lamp's surface tone and fine linen weave into an original tile."""
    width, height = 96, 96
    color = PALETTE[name]
    pixels = []
    for y in range(height):
        for x in range(width):
            if name == "linen":
                # A soft bright center suggests the light inside the shade.
                glow = 0.91 + 0.11 * math.sin(math.pi * (y + 0.5) / height)
                grain = 2.2 * math.sin(x * math.pi * 0.59) * math.cos(y * math.pi * 0.67)
            else:
                glow = 0.91 + 0.14 * math.cos((x / width - 0.25) * math.tau)
                grain = 1.4 * math.sin(x * math.pi * 0.4)
            pixels.append(tuple(max(0, min(255, round(channel * glow + grain))) for channel in color))
    image = Image.new("RGB", (width, height))
    image.putdata(pixels)
    return image, ((0, 1), (1, 1), (1, 0), (0, 0))


def photo_swatch(archive, members, texture, saturation):
    with archive.open(members[texture["material"]]) as raw, Image.open(raw) as photo:
        points = [(u * photo.width, (1 - v) * photo.height) for u, v in crop_corners(texture)]
        x, y = zip(*points)
        left = max(0, math.floor(min(x)) - 5)
        right = min(photo.width, math.ceil(max(x)) + 5)
        top = max(0, math.floor(min(y)) - 5)
        bottom = min(photo.height, math.ceil(max(y)) + 5)
        tile = photo.crop((left, top, right, bottom)).convert("RGB")
    tile.thumbnail((384, 384), Image.Resampling.LANCZOS)
    if saturation != 1:
        tile = ImageEnhance.Color(tile).enhance(saturation)
    return tile, tuple(((u - left) / (right - left), (v - top) / (bottom - top)) for u, v in points)


def pad_tile(atlas, tile, x, y):
    """Extend edge pixels into each tile's mipmap margin."""
    w, h = tile.size
    atlas.paste(tile, (x, y))
    for sx, dx in ((0, x - PADDING), (w - 1, x + w)):
        side = tile.crop((sx, 0, sx + 1, h)).resize((PADDING, h), Image.Resampling.NEAREST)
        atlas.paste(side, (dx, y))
    for sy, dy in ((0, y - PADDING), (h - 1, y + h)):
        edge = atlas.crop((x - PADDING, y + sy, x + w + PADDING, y + sy + 1))
        atlas.paste(edge.resize((edge.width, PADDING), Image.Resampling.NEAREST), (x - PADDING, dy))


def build_atlas(parts, name, archive, members, target):
    tiles = {}
    order = []
    for part in parts:
        if "finish" in part:
            key = part["finish"]
            if key not in tiles:
                tiles[key] = authored_swatch(key)
        else:
            texture = part["texture"]
            saturation = part.get("saturation", 1)
            key = (texture["material"], crop_corners(texture), saturation)
            if key not in tiles:
                tiles[key] = photo_swatch(archive, members, texture, saturation)
        order.append(key)

    positions, x, y, row, width = {}, 0, 0, 0, 0
    for key in sorted(tiles, key=lambda value: (-tiles[value][0].height, -tiles[value][0].width)):
        tile, _ = tiles[key]
        advance = tile.width + 2 * PADDING
        if x + advance > ATLAS_WIDTH:
            x, y, row = 0, y + row, 0
        positions[key] = (x + PADDING, y + PADDING)
        x += advance
        width, row = max(width, x), max(row, tile.height + 2 * PADDING)
    atlas = Image.new("RGB", (1 << (width - 1).bit_length(), 1 << (y + row - 1).bit_length()))
    if atlas.height > 1024:
        raise ValueError(f"Furniture atlas for {name} exceeds the mobile texture budget")
    for key, (tile, _) in tiles.items():
        pad_tile(atlas, tile, *positions[key])
    atlas.save(target / (name + ".jpg"), format="JPEG", quality=93, subsampling=0)

    result = []
    for part, key in zip(parts, order):
        tile, corners = tiles[key]
        x, y = positions[key]
        mapped = [[(x + u * tile.width) / atlas.width, 1 - (y + v * tile.height) / atlas.height]
                  for u, v in corners]
        geometry = {field: value for field, value in part.items()
                    if field not in {"finish", "texture", "textureSlot", "saturation"}}
        geometry["texture"] = {
            "material": name, "corners": mapped, "plane": part.get("texture", {}).get("plane", "around"),
        }
        result.append(geometry)
    return result


def prototype_parts(piece, review):
    prototype = piece.get("prototype")
    if not prototype:
        return piece["parts"], [1, 1, 1]
    edit = next(e for e in review["objects"] if e["id"] == prototype)
    placement = edit["placement"]
    textures = placement.get("textures", {})
    swatches = piece.get("swatches", {})
    adjustments = piece.get("adjustParts", {})
    omitted = set(piece.get("omitParts", []))
    parts = []
    for index, part in enumerate(review["archetypes"][edit["archetype"]]["parts"]):
        if index in omitted:
            continue
        slot = part.get("textureSlot")
        texture = textures.get(slot, part["texture"])
        swatch = swatches.get(slot, {})
        if "window" in swatch:
            x0, y0, x1, y1 = swatch["window"]
            corners = crop_corners(texture)
            window = ((x0, y0), (x1, y0), (x1, y1), (x0, y1))
            texture = {"material": texture["material"], "plane": texture["plane"],
                       "corners": [crop_uv(u, v, corners) for u, v in window]}
        parts.append({**part, **adjustments.get(str(index), {}), "texture": texture,
                      "saturation": swatch.get("saturation", 1)})
    return parts, placement.get("scale", [1, 1, 1])


def build_library(archive_path, recipe_path, target, blender):
    recipe = json.loads(recipe_path.read_text(encoding="utf-8"))
    source = json.loads((recipe_path.parent / recipe["source"]).read_text(encoding="utf-8"))["source"]
    if recipe["version"] != 1 or digest_file(archive_path) != source["sha256"]:
        raise ValueError("Furniture needs the approved MatterPak with the SHA-256 recorded in the place manifest")
    review = load_recipe(recipe_path.parent / recipe["review"], source["sha256"])
    pieces = recipe["pieces"]
    work = target / "work"
    work.mkdir()
    prepared = []
    with ZipFile(archive_path) as archive:
        members = {}
        for entry in archive.infolist():
            path = asset_path(entry.filename)
            if path.suffix.lower() in (".jpg", ".jpeg", ".png") and "__MACOSX" not in path.parts:
                if path.name in members:
                    raise ValueError(f"Duplicate texture name in the source scan: {path.name}")
                members[path.name] = entry
        for piece in pieces:
            ident = piece["id"]
            parts, scale = prototype_parts(piece, review)
            prepared.append({
                "id": ident, "parts": build_atlas(parts, ident, archive, members, work),
                "yaw": piece.get("yaw", 0), "scale": scale,
                **({"size": piece["size"]} if "size" in piece else {}),
            })
    (work / "parts.json").write_text(json.dumps(prepared), encoding="utf-8")
    worker = Path(__file__).with_name("blender_furniture.py")
    subprocess.run([blender, "--background", "--factory-startup", "--disable-autoexec", "--threads", "1",
                    "--python-exit-code", "1", "--python", str(worker), "--", str(work)], check=True)

    sizes = json.loads((work / "sizes.json").read_text(encoding="utf-8"))
    entries = []
    for piece in pieces:
        ident = piece["id"]
        filename = ident + ".glb"
        atlas = work / (ident + ".jpg")
        model, chunks, images, found = restore_scan_images(work / filename, {atlas})
        if found != 1 or len(images) != 1 or len(model.get("materials", [])) != 1:
            raise ValueError(f"{ident} should have exactly one embedded capture material")
        glb = target / filename
        write_glb(glb, model, pack_buffers(model, chunks))
        width, depth, height = sizes[ident]
        provenance = {"type": "original-design", "credit": "Chicago 4D", "note": piece["note"]}
        if "prototype" in piece:
            provenance.update(type="matterpak-derived", credit=source["credit"], url=source["url"],
                              sourceSha256=source["sha256"], license=source["license"],
                              prototype=piece["prototype"])
        entries.append({
            **{key: piece[key] for key in ("id", "name", "category", "description")},
            "model": filename, "footprint": [width, depth], "height": height,
            "bytes": glb.stat().st_size, "sha256": digest_file(glb), "provenance": provenance,
            "thumbnail": ident + ".webp",
        })
    (target / "catalog.json").write_text(json.dumps({"version": 1, "pieces": entries},
                                                   ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return [entry["model"] for entry in entries] + ["catalog.json"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--recipe", type=Path, default=LIBRARY / "recipe.json",
                        help="Furniture recipe with paths to the matching place manifest and reviewed objects")
    parser.add_argument("--output", type=Path, help="Catalog and model directory, defaulting to the recipe directory")
    parser.add_argument("--blender", default="blender")
    parser.add_argument("--check", action="store_true", help="Regenerate and compare the published furniture files")
    args = parser.parse_args()
    output = args.output or args.recipe.parent
    with TemporaryDirectory(prefix="places-furniture-") as temp:
        target = Path(temp)
        files = build_library(args.archive, args.recipe, target, args.blender)
        if args.check:
            stale = [name for name in files if not (output / name).is_file()
                     or digest_file(output / name) != digest_file(target / name)]
            if stale:
                parser.exit(1, "Furniture outputs differ: " + ", ".join(stale) + "\n")
            print("Places furniture matches the reproducible build")
        else:
            output.mkdir(parents=True, exist_ok=True)
            for name in files:
                copyfile(target / name, output / name)
            print(f"Built {len(files) - 1} furniture models in {output}")


if __name__ == "__main__":
    main()
