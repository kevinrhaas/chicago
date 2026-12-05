"""Run a single checked import inside the CPU service's private scratch directory."""
import json
import os
import resource
import shutil
import sys
import tempfile
from pathlib import Path

# Children (including Blender) inherit the affinity, limits and empty credential environment.
os.sched_setaffinity(0, sorted(os.sched_getaffinity(0))[:2])
for kind, limit in ((resource.RLIMIT_CPU, 90), (resource.RLIMIT_AS, 4 << 30),
                    (resource.RLIMIT_FSIZE, 64 << 20), (resource.RLIMIT_CORE, 0)):
    resource.setrlimit(kind, (limit, limit))

from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from import_matterpak import digest_file, main as convert, unpack_mesh
from scan_matterpak import scan_obj

if sys.argv[1:] == ["--check"]:
    sys.exit(0 if shutil.which("blender") else "Blender is required.")

if sys.argv[1:] == ["--separate"]:
    from separation import run
    run()
    sys.exit(0)

archive = Path("source.zip")
with tempfile.TemporaryDirectory() as folder:
    obj, textures = unpack_mesh(archive, Path(folder))
    pixels = 0
    for texture in textures:
        with Image.open(texture) as picture:
            pixels += picture.width * picture.height
            if picture.format not in ("PNG", "JPEG") or pixels > 32_000_000:
                sys.exit("Use JPEG or PNG textures totalling 32 megapixels or less.")
            picture.load()
    mesh = scan_obj(obj, fragments=True)
fragments = mesh["fragmentReview"]["candidates"]
if len(mesh["groups"]) + len(fragments) > 1024:
    sys.exit("Choose a smaller scan with fewer capture chunks or fragments.")
inventory = {"sha256": digest_file(archive), "triangles": mesh["triangles"],
             "textures": len(textures), "groups": len(mesh["groups"]),
             "candidates": [{k: item[k] for k in ("id", "bounds", "triangles")} for item in fragments]}
Path("inventory.json").write_text(json.dumps(inventory, allow_nan=False))
print("converting", flush=True)
meta = json.loads(Path("metadata.json").read_text())
sys.argv = ["import_matterpak", str(archive), "--slug", "private-place", "--title", meta["title"],
            "--credit", meta["credit"], "--license", meta["license"], "--output", "package", "--skip-ktx2"]
convert()
