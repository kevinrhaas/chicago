#!/usr/bin/env python3
"""Convert a MatterPak into a Places package using a local Blender process."""

import argparse
import hashlib
import io
import json
import re
import shlex
import shutil
import stat
import struct
import subprocess
import tempfile
import sys
import zipfile
from pathlib import Path, PurePosixPath
from concurrent.futures import ThreadPoolExecutor

from PIL import Image
from cleanup_recipe import load_recipe

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from ktx2_glb import ETC1S, encode, colour_images, ktx_binary  # noqa: E402


def asset_path(name):
    path = PurePosixPath(name)
    if path.is_absolute() or ".." in path.parts or "\\" in name or ":" in name or not path.parts:
        raise ValueError(f"Unsafe MatterPak path {name!r}")
    return path


def resolve_member(base, name, members):
    path = base / asset_path(name)
    if path not in members:
        raise ValueError(f"Missing MatterPak dependency {path}")
    return path


def unpack_mesh(archive, target):
    """Read only the OBJ and the material files it references, excluding scan extras."""
    with zipfile.ZipFile(archive) as bundle:
        members = {}
        for entry in bundle.infolist():
            path = asset_path(entry.filename)
            if (entry.is_dir() or "__MACOSX" in path.parts
                    or any(part.startswith(".") for part in path.parts)):
                continue
            if stat.S_ISLNK(entry.external_attr >> 16):
                raise ValueError(f"Unexpected symbolic link in MatterPak: {path}")
            if path in members:
                raise ValueError(f"Duplicate MatterPak member: {path}")
            members[path] = entry

        objs = [path for path in members if path.suffix.lower() == ".obj"]
        if len(objs) != 1:
            raise ValueError("The MatterPak must contain one OBJ mesh")
        obj = objs[0]
        mtls = set()
        with io.TextIOWrapper(bundle.open(members[obj]), encoding="utf-8-sig") as mesh:
            for line in mesh:
                fields = line.strip().split(maxsplit=1)
                if fields and fields[0] == "mtllib" and len(fields) == 2:
                    filename = fields[1].strip('"')
                    if obj.parent / asset_path(filename) in members:
                        mtls.add(resolve_member(obj.parent, filename, members))
                    else:
                        mtls.update(resolve_member(obj.parent, name, members) for name in shlex.split(filename))
        if not mtls:
            raise ValueError("The MatterPak OBJ has no material library")

        images, diffuse = set(), set()
        for mtl in mtls:
            with io.TextIOWrapper(bundle.open(members[mtl]), encoding="utf-8-sig") as library:
                for line in library:
                    parts = line.strip().split(maxsplit=1)
                    if len(parts) != 2:
                        continue
                    key, value = parts
                    if not (key.lower().startswith("map_") or key.lower() in ("bump", "disp", "decal", "refl")):
                        continue
                    fields = shlex.split(value, comments=True)
                    if not fields:
                        raise ValueError(f"Empty texture reference in {mtl}")
                    # MatterPak uses paths directly, occasionally with a material map option first.
                    filename = fields[-1] if fields[0].startswith("-") else " ".join(fields)
                    image = resolve_member(mtl.parent, filename, members)
                    if image.suffix.lower() not in (".jpg", ".jpeg", ".png"):
                        raise ValueError(f"Unsupported texture format: {image}")
                    images.add(image)
                    if key.lower() == "map_kd":
                        diffuse.add(image)
        if not diffuse:
            raise ValueError("The MatterPak material library contains no color textures")

        for name in sorted({obj, *mtls, *images}):
            file = target.joinpath(*name.parts)
            file.parent.mkdir(parents=True, exist_ok=True)
            with bundle.open(members[name]) as source, file.open("wb") as dest:
                shutil.copyfileobj(source, dest)
        return target.joinpath(*obj.parts), {target.joinpath(*image.parts) for image in diffuse}


def digest_bytes(data):
    return hashlib.sha256(data).hexdigest()


def digest_file(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def read_glb(path):
    with path.open("rb") as stream:
        magic, version, length = struct.unpack("<4sII", stream.read(12))
        if magic != b"glTF" or version != 2 or length != path.stat().st_size:
            raise ValueError("Blender returned an invalid GLB")
        size, name = struct.unpack("<I4s", stream.read(8))
        if name != b"JSON":
            raise ValueError("Missing GLB JSON")
        model = json.loads(stream.read(size))
        size, name = struct.unpack("<I4s", stream.read(8))
        if name != b"BIN\x00":
            raise ValueError("Missing GLB binary chunk")
        return model, stream.read(size)


def write_glb(path, model, binary):
    json_bytes = json.dumps(model, separators=(",", ":"), ensure_ascii=False).encode()
    json_bytes += b" " * (-len(json_bytes) % 4)
    binary = bytes(binary) + b"\x00" * (-len(binary) % 4)
    with path.open("wb") as stream:
        stream.write(struct.pack("<4sII", b"glTF", 2, 28 + len(json_bytes) + len(binary)))
        stream.write(struct.pack("<I4s", len(json_bytes), b"JSON"))
        stream.write(json_bytes)
        stream.write(struct.pack("<I4s", len(binary), b"BIN\x00"))
        stream.write(binary)


def prepare_models(raw, output, source_textures, mobile_size, *, ktx2, ktx_quality):
    """Keep the original color images and avoid double lighting baked textures."""
    model, binary = read_glb(raw)
    views = model["bufferViews"]

    def view_bytes(view):
        start = view.get("byteOffset", 0)
        return binary[start:start + view["byteLength"]]

    originals = {digest_file(path): path for path in source_textures}
    names = {path.stem: path for path in source_textures}
    if len(names) != len(source_textures):
        raise ValueError("Color textures must have distinct names for GLB export")

    images_by_view = {image["bufferView"]: image for image in model["images"]}
    for image in images_by_view.values():
        # Blender can retain a source path alongside the embedded image.
        # The glTF image has exactly one source, and the archive is portable.
        image.pop("uri", None)
    restored = {}
    matched = set()
    for index, image in images_by_view.items():
        data = view_bytes(views[index])
        original = originals.get(digest_bytes(data)) or names.get(Path(image.get("name", "")).stem)
        if original:
            restored[index] = original.read_bytes()
            image["mimeType"] = "image/png" if original.suffix.lower() == ".png" else "image/jpeg"
            matched.add(original)
    if absent := source_textures - matched:
        raise ValueError(f"Could not identify {len(absent)} original color textures in the GLB")

    model.setdefault("extensionsUsed", []).append("KHR_materials_unlit")
    for material in model["materials"]:
        material.setdefault("extensions", {})["KHR_materials_unlit"] = {}

    def repack():
        packed = bytearray()
        for index, view in enumerate(views):
            packed.extend(b"\x00" * (-len(packed) % 4))
            view["byteOffset"] = len(packed)
            view["byteLength"] = len(chunks[index])
            packed.extend(chunks[index])
        model["buffers"][0]["byteLength"] = len(packed)
        return packed

    # Take the slices before rewriting the offsets. Texture bytes are replaced only
    # after the exporter has made the UV and material links.
    chunks = [restored.get(i) or view_bytes(view) for i, view in enumerate(views)]
    write_glb(output / "place-original.glb", model, repack())
    desktop_chunks = chunks.copy()
    for index, image in images_by_view.items():
        with Image.open(io.BytesIO(chunks[index])) as pixels:
            if max(pixels.size) <= mobile_size:
                continue
            pixels.thumbnail((mobile_size, mobile_size), Image.Resampling.LANCZOS)
            encoded = io.BytesIO()
            # Preserve alpha in optional PNG textures.
            if "A" in pixels.getbands():
                pixels.save(encoded, "PNG")
                image["mimeType"] = "image/png"
            else:
                pixels.convert("RGB").save(encoded, "JPEG", quality=90)
                image["mimeType"] = "image/jpeg"
            chunks[index] = encoded.getvalue()
    write_glb(output / "place-mobile.glb", model, repack())
    if ktx2:
        exe, env = ktx_binary()
        colour = colour_images(model)
        settings = list(ETC1S)
        if ktx_quality is not None:
            settings[settings.index("--qlevel") + 1] = str(ktx_quality)
        with tempfile.TemporaryDirectory(prefix="place-ktx-", dir=raw.parent) as tmp:
            tmp = Path(tmp)
            def compress(item):
                i, image = item
                slot = image["bufferView"]
                return slot, encode(exe, env, desktop_chunks[slot], i in colour, 2048, tmp, i, etc1s=settings)

            with ThreadPoolExecutor(max_workers=3) as pool:
                for slot, packed in pool.map(compress, enumerate(model["images"])):
                    chunks[slot] = packed
                    images_by_view[slot]["mimeType"] = "image/ktx2"
        for texture in model["textures"]:
            texture.setdefault("extensions", {})["KHR_texture_basisu"] = {"source": texture.pop("source")}
        model["extensionsUsed"].append("KHR_texture_basisu")
        model.setdefault("extensionsRequired", []).append("KHR_texture_basisu")
        write_glb(output / "place.glb", model, repack())
    else:
        # Keep the portable master distinct from the file picked by the viewer.
        shutil.copyfile(output / "place-mobile.glb", output / "place.glb")
    return len(matched)


def split_desktop(model):
    """Store a desktop GLB in upload-sized pieces with an identity for the complete file."""
    part_size = 9 * 1024 * 1024
    count = (model.stat().st_size + part_size - 1) // part_size
    if count < 2:
        return None
    identity = {"count": count, "bytes": model.stat().st_size, "sha256": digest_file(model)}
    with model.open("rb") as source:
        for index in range(count):
            model.with_name(f"{model.name}.part-{index:02d}").write_bytes(source.read(part_size))
    model.unlink()
    return identity


def verify_catalog(model_path, catalog):
    model, _ = read_glb(model_path)
    nodes = [node.get("extras", {}).get("placeObject") for node in model["nodes"] if "mesh" in node]
    for entry in catalog:
        if nodes.count(entry["id"]) != 1:
            raise ValueError(f"{model_path.name} does not have one mesh for {entry['id']}")


def convert(args):
    archive = args.matterpak.resolve(strict=True)
    source_sha = digest_file(archive)
    if args.recipe:
        load_recipe(args.recipe, source_sha)
    target = args.output.resolve()
    if target.exists():
        raise ValueError(f"Output already exists: {target}")
    target.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix=".places-", dir=target.parent) as temporary:
        temporary = Path(temporary)
        staged = temporary / "place"
        staged.mkdir()
        scratch = temporary / "input"
        obj, source_textures = unpack_mesh(archive, scratch)
        raw = temporary / "raw.glb"
        navigation = temporary / "navigation.json"
        worker = Path(__file__).with_name("blender_import.py")
        cmd = [
            args.blender, "--background", "--factory-startup", "--disable-autoexec",
            "--python-exit-code", "1", "--python", str(worker), "--",
            str(obj), str(raw), str(navigation),
        ]
        if args.keep_blend:
            cmd += ["--blend", str(staged / "place.blend")]
        if args.spawn:
            cmd += ["--spawn", *(str(value) for value in args.spawn)]
        if args.recipe:
            saved_recipe = staged / "cleanup-recipe.json"
            shutil.copyfile(args.recipe, saved_recipe)
            load_recipe(saved_recipe, source_sha)
            cmd += ["--recipe", str(saved_recipe)]
        with (temporary / "blender.log").open("w+") as log:
            result = subprocess.run(cmd, stdout=log, stderr=subprocess.STDOUT, text=True)
            log.seek(0)
            lines = log.read().splitlines()
            if result.returncode:
                raise ValueError("Blender conversion failed:\n" + "\n".join(lines[-20:]))
            for line in lines:
                if line.startswith(("MatterPak mesh:", "Place cleanup ")):
                    print(line)
        texture_count = prepare_models(
            raw, staged, source_textures, args.mobile_texture_size,
            ktx2=not args.skip_ktx2, ktx_quality=args.ktx_quality,
        )
        if args.meshopt:
            for name in ("place.glb", "place-mobile.glb"):
                compact = temporary / name
                subprocess.run(
                    ["npx", "--yes", "--package", "@gltf-transform/cli@4.5.0", "gltf-transform",
                     "meshopt", str(staged / name), str(compact),
                     "--level", "high", "--quantize-position", "16"],
                    check=True,
                )
                compact.replace(staged / name)
        walking = json.loads(navigation.read_text())
        if catalog := walking.get("objects"):
            for name in ("place-original.glb", "place.glb", "place-mobile.glb"):
                verify_catalog(staged / name, catalog)
        record = {
            "version": 1,
            "slug": args.slug,
            "title": args.title,
            "model": "place.glb",
            "mobileModel": "place-mobile.glb",
            "browserCompression": None if args.skip_ktx2 else "ktx2",
            "geometryCompression": "meshopt" if args.meshopt else None,
            "ktxQuality": args.ktx_quality if not args.skip_ktx2 else None,
            "source": {"type": "matterpak", "archive": archive.name, "sha256": source_sha,
                       "credit": args.credit, "url": args.source_url, "license": args.license},
            "originalTextures": texture_count,
            "mobileTextureSize": args.mobile_texture_size,
            **walking,
        }
        if args.recipe:
            record["cleanup"] = {"version": 1, "sha256": digest_file(saved_recipe)}
        if args.split_desktop:
            parts = split_desktop(staged / record["model"])
            if parts:
                record["desktopParts"] = parts
        (staged / "place.json").write_text(json.dumps(record, ensure_ascii=False, separators=(",", ":")) + "\n")
        staged.rename(target)
    print(f"{args.title}: {texture_count} byte-for-byte original color textures, "
          f"{walking['walk']['columns']} × {walking['walk']['rows']} walking grid")
    print(target / "place.json")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("matterpak", type=Path)
    parser.add_argument("--output", type=Path, required=True, help="New directory for the place package")
    parser.add_argument("--slug", required=True)
    parser.add_argument("--title", required=True)
    parser.add_argument("--credit", default="Matterport")
    parser.add_argument("--source-url")
    parser.add_argument("--license", help="Documented reuse license or permission for public delivery")
    parser.add_argument("--split-desktop", action="store_true", help="Store the desktop model in 9 MiB upload pieces")
    parser.add_argument("--meshopt", action="store_true", help="Compress web geometry with the pinned glTF Transform CLI")
    parser.add_argument("--ktx-quality", type=int, choices=range(1, 256), metavar="1–255",
                        help="Override the Chicago 4D KTX2 color quality")
    parser.add_argument("--skip-ktx2", action="store_true", help="Use the smaller JPEG web model on all devices")
    parser.add_argument("--keep-blend", action="store_true", help="Also save the editable Blender scene")
    parser.add_argument("--recipe", type=Path, help="Replay a reviewed cleanup recipe matched to the source archive")
    parser.add_argument("--blender", default="blender")
    parser.add_argument("--mobile-texture-size", type=int, default=512)
    parser.add_argument("--spawn", nargs=3, type=float, metavar=("EAST", "NORTH", "BEARING"))
    args = parser.parse_args()
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", args.slug):
        parser.error("--slug must contain lowercase letters or numbers separated by hyphens")
    if not args.title.strip() or not args.credit.strip() or args.mobile_texture_size < 128:
        parser.error("Supply a title, a credit, and a mobile texture size of at least 128 pixels")
    try:
        convert(args)
    except (OSError, ValueError, subprocess.CalledProcessError, zipfile.BadZipFile) as error:
        parser.exit(1, f"MatterPak import failed: {error}\n")


if __name__ == "__main__":
    main()
