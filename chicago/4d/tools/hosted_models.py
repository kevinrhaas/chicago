"""Which files of the published mirror a deploy leaves out — T-4640.

A model listed in the mirror's data/hosted-assets.json (tools/hosted_assets.mjs writes it at
publish) is fetched from the media host, and both deploys remove it from the tree they
upload (write_year_packs.mjs, the bare form). The mirror keeps it, so every harness loads
it as before; the budget counts what a deploy uploads, so it asks here which files those
are. A file counts only when it IS the hosted object: listed, the listed size and the
listed SHA-256. Anything else is still a site file and is still counted.

    python3 tools/hosted_models.py            # print them
    python3 tools/hosted_models.py --self-test
"""
from __future__ import annotations

import hashlib
import json
import sys
import tempfile
from pathlib import Path

CATALOGUE = "data/hosted-assets.json"


def hosted_files(site: Path) -> dict[Path, int]:
    """Path -> bytes for every mirror file that is the media host's copy."""
    catalogue = site / CATALOGUE
    if not catalogue.is_file():
        return {}
    try:
        assets = json.loads(catalogue.read_text()).get("assets") or {}
    except (OSError, ValueError):
        return {}
    out: dict[Path, int] = {}
    for rel, entry in assets.items():
        path = site / rel
        if ".." in Path(rel).parts or not path.is_file() or not isinstance(entry, dict):
            continue
        size = path.stat().st_size
        if size == entry.get("bytes") and hashlib.sha256(path.read_bytes()).hexdigest() == entry.get("sha256"):
            out[path] = size
    return out


def self_test() -> int:
    fail = []
    with tempfile.TemporaryDirectory() as tmp:
        site = Path(tmp)
        (site / "data/gltf").mkdir(parents=True)
        body = b"glTF full model"
        (site / "data/gltf/a.glb").write_bytes(body)
        (site / "data/gltf/b.glb").write_bytes(b"glTF rebuilt since")
        if hosted_files(site):
            fail.append("a mirror with no catalogue hosts nothing")
        entry = {"sha256": hashlib.sha256(body).hexdigest(), "bytes": len(body)}
        (site / CATALOGUE).write_text(json.dumps({"schema": 1, "assets": {
            "data/gltf/a.glb": entry, "data/gltf/b.glb": entry, "data/gltf/gone.glb": entry}}))
        got = hosted_files(site)
        if list(got) != [site / "data/gltf/a.glb"] or got[site / "data/gltf/a.glb"] != len(body):
            fail.append("only a file that is the hosted object is left out of the budget")
    for f in fail:
        print(f"hosted_models self-test FAIL: {f}", file=sys.stderr)
    if not fail:
        print("hosted_models self-test: ok (only the hosted object leaves the budget)")
    return 1 if fail else 0


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        sys.exit(self_test())
    site = Path(__file__).resolve().parent.parent.parent.parent / "site" / "4d"
    for path, size in hosted_files(site).items():
        print(f"{size / 1048576:8.3f} MiB  {path.relative_to(site)}")
