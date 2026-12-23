"""Stage the catalog models referenced by a portable Places plan."""

import hashlib
import json
import re
import shutil
import struct
import subprocess
from pathlib import Path
from sys import float_info

from cleanup_recipe import identifier, read_document, unique_choice_keys, words


def embedded_glb(path, size):
    with path.open("rb") as source:
        header = source.read(20)
        if len(header) != 20:
            raise ValueError(f"{path.name} is not a GLB")
        magic, version, length, json_size, chunk = struct.unpack("<4sIII4s", header)
        if (magic != b"glTF" or version != 2 or length != size
                or chunk != b"JSON" or not 0 < json_size < size - len(header)):
            raise ValueError(f"{path.name} is not a GLB")
        document = json.loads(source.read(json_size))
    if not isinstance(document, dict):
        raise ValueError(f"{path.name} is not a GLB")
    buffers = document.get("buffers", [])
    images = document.get("images", [])
    if (not isinstance(buffers, list) or len(buffers) != 1
            or not isinstance(buffers[0], dict) or "uri" in buffers[0]
            or not isinstance(images, list)
            or any(not isinstance(image, dict) or "uri" in image or "bufferView" not in image for image in images)):
        raise ValueError(f"{path.name} must embed its geometry and textures")
    if document.get("animations") or document.get("skins"):
        raise ValueError(f"{path.name} must be a static furniture model")


def stage_furniture(catalog_path, placements, directory):
    catalog_path = catalog_path.resolve(strict=True)
    catalog = read_document(catalog_path, object_pairs_hook=unique_choice_keys)
    if (not isinstance(catalog, dict) or type(catalog.get("version")) is not int
            or catalog["version"] != 1 or not isinstance(catalog.get("pieces"), list)
            or not catalog["pieces"]):
        raise ValueError("Invalid Places furniture catalog")

    def dimension(value):
        return type(value) in (int, float) and 0 < value <= float_info.max

    # Only the built-in catalog can reference models outside its folder.
    root = Path(__file__).resolve().parents[2]
    period = {}
    if (catalog_path == root / "places/furniture/catalog.json"
            and any(p["catalogId"].startswith("period-") for p in placements)):
        for piece in json.loads(subprocess.check_output(["node", Path(__file__).with_name("period_furniture.mjs")])):
            period[piece["id"]] = root / "interiors/furniture/generated" / piece["provenance"]["file"]
            catalog["pieces"].append(piece)

    pieces = {}
    for piece in catalog["pieces"]:
        if not isinstance(piece, dict):
            raise ValueError("Invalid Places furniture piece")
        ident = piece.get("id")
        identifier(ident, "furniture catalog")
        model = piece.get("model")
        size = piece.get("bytes")
        digest = piece.get("sha256")
        footprint = piece.get("footprint")
        if (ident in pieces or not isinstance(model, str) or not model.endswith(".glb")
                or not isinstance(footprint, list) or len(footprint) != 2
                or not all(dimension(value) for value in [*footprint, piece.get("height")])
                or type(size) is not int or not 20 <= size <= 0xffffffff
                or not isinstance(digest, str) or not re.fullmatch(r"[0-9a-f]{64}", digest)
                or not isinstance(piece.get("provenance"), dict)):
            raise ValueError(f"Invalid Places furniture piece {ident}")
        identifier(model[:-4], ident)
        for key, limit in (("name", 80), ("description", 550), ("category", 80)):
            words(piece.get(key), ident, limit)
        pieces[ident] = piece

    directory.mkdir()
    models = {}
    result = []
    for placement in placements:
        ident = placement["catalogId"]
        if ident not in pieces:
            raise ValueError(f"Unknown Places furniture piece {ident}")
        piece = pieces[ident]
        if ident not in models:
            source = period.get(ident, catalog_path.parent / piece["model"]).resolve(strict=True)
            valid = (source.is_relative_to(root / "interiors/furniture/generated") if ident in period
                     else source.parent == catalog_path.parent)
            if not valid or source.stat().st_size != piece["bytes"]:
                raise ValueError(f"{ident} model path or byte count does not match its catalog")
            model = directory / f"{ident}.glb"
            shutil.copyfile(source, model)
            with model.open("rb") as stream:
                digest = hashlib.file_digest(stream, "sha256").hexdigest()
            if digest != piece["sha256"]:
                raise ValueError(f"{ident} model SHA-256 does not match its catalog")
            embedded_glb(model, piece["bytes"])
            models[ident] = str(model)
        result.append({**placement, "piece": {**piece, "model": models[ident]}})
    return result
