"""Verify a reviewed mesh hierarchy with a nonidentity parent in an independent loader."""

import hashlib
import json
import math
import os
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from import_matterpak import read_glb, write_glb


def verify(directory):
    target = directory / "transformed"
    target.mkdir()
    source, binary = read_glb(directory / "source.glb")
    scene = source["scenes"][source.get("scene", 0)]
    parent = {
        "name": "Fixture capture transform",
        "translation": [2.5, 0.75, -1.25],
        "rotation": [0, math.sin(0.3), 0, math.cos(0.3)],
        "scale": [0.9, 0.9, 0.9],
        "children": scene["nodes"],
    }
    scene["nodes"] = [len(source["nodes"])]
    source["nodes"].append(parent)
    write_glb(target / "source.glb", source, binary)
    plan = json.loads((directory / "approved.json").read_text())
    plan["source"] = hashlib.sha256((target / "source.glb").read_bytes()).hexdigest()
    (target / "plan.json").write_text(json.dumps(plan))
    metadata = {
        "credit": "Fixture authors",
        "license": "Original synthetic test fixture",
        "archiveSha256": (directory / "archive.sha256").read_text(),
    }
    (target / "metadata.json").write_text(json.dumps(metadata))
    env = dict(os.environ, OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1")
    subprocess.run(
        [sys.executable, "-B", HERE / "worker.py", "--separate"],
        cwd=target,
        env=env,
        check=True,
        timeout=120,
    )
    for name in ["shell", *(obj["id"] for obj in plan["objects"])]:
        model, _ = read_glb(target / (name + ".glb"))
        assert model["nodes"][-1] == parent
        assert model["materials"] == source["materials"]
        assert all(model["asset"]["extras"][k] == v for k, v in metadata.items())
    subprocess.run(
        [
            "blender",
            "-b",
            "-t",
            "2",
            "--disable-autoexec",
            "--python-exit-code",
            "1",
            "-P",
            HERE / "check_geometry_blender.py",
            "--",
            target,
            "--fixture",
        ],
        check=True,
        timeout=120,
    )
    print(
        "Rotation, scale, translation, source attribution and original materials survived separation.",
        flush=True,
    )


if __name__ == "__main__":
    verify(Path(sys.argv[1]))
