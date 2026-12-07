"""Build temporary upload fixtures from the Places bake test's authored geometry."""
import sys
import zipfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from test_cleanup_review_bake import make_fixture

root = Path(sys.argv[1])
make_fixture(root / "base.zip")
with zipfile.ZipFile(root / "base.zip") as source:
    members = {name: source.read(name) for name in source.namelist()}
# Give the existing fragment reviewer a measured overhead surface.
members["fixture.obj"] += b"o ceiling\ng ceiling\nusemtl floor\nv 0 0 3\nv 0 6 3\nv 6 6 3\nv 6 0 3\nf 25/1 26/2 27/3 28/4\n"
# A wall shares floor vertices. This small protruding face is fused to that wall.
members["fixture.obj"] += b"o fixed-wall\nusemtl floor\nv 0 0 2.8\nv 0 6 2.8\nf 1/1 4/2 30/3 29/4\no fused-shelf\nv .3 .2 2.55\nv .3 .6 2.55\nf 29/1 31/2 32/3\n"
for filename, missing in (("cedar.zip", None), ("incomplete.zip", "floor.jpg")):
    with zipfile.ZipFile(root / filename, "w", zipfile.ZIP_DEFLATED) as bundle:
        for name, data in members.items():
            if name != missing:
                bundle.writestr(name, data)
