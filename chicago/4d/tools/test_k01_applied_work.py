#!/usr/bin/env python3
"""T-4953: the applied pieces a K01 record lays off its own picture (k01_applied_work)."""
import json
import sys
from pathlib import Path
from types import SimpleNamespace

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "generators"))
import mesh_inputs                                                       # noqa: E402
from archetypes import k01_applied_work as W, k01_frontage_params as K   # noqa: E402

BOX = {"id": "a", "part": "p", "face": "front", "mat": "dress_stone", "boxes": [[0, 1, 0, 1, 0, 0.1]]}


def refused(**over):
    q = {k: v for k, v in {**BOX, **over}.items() if v is not None}
    try:
        W.resolve([q], depth=20.0, width=10.0)
    except W.ParamError:
        return True
    return False


def params(sid):
    rec = json.loads((ROOT / f"data/structures/{sid}.json").read_text())
    return K.from_phase(rec["phases"][0], rec)


assert W.resolve([BOX], depth=20.0, width=10.0)
for bad in ({"colour": "red"}, {"mat": "gold"}, {"boxes": None}, {"boxes": [[1, 0, 0, 1, 0, 1]]},
            {"prism": {"outline": [[0, 0], [1, 0], [1, 1]], "d": [0, 1]}}, {"boxes": [[0, 1, 0, 60, 0, 1]]},
            {"repeat": {"n": 60, "s_m": 1.0}}, {"repeat": {"n": 0, "s_m": 1.0}},
            {"boxes": None, "mesh": {"pts": [[0, 0, 0], [1, 0, 0], [0, 1, 0]], "faces": [[0, 1, 3]]}},
            {"boxes": None, "mat": None, "clear": [[1, 0, 0, 1, 0, 1]]},
            {"boxes": None, "fence": {"s": [0, 2], "y": [0, 0.3], "panel_m": 0.6, "band_m": 0.2}}):
    assert refused(**bad), bad

# a front's s runs north from its south corner; a north wall's runs back from the street
assert W.frame_of("front", 0.0, 20.0)[2] == (1.0, 0.0, 0.0)
O, R, N = W.frame_of({"from": [20, 10], "to": [0, 10]}, 0.0, 20.0)
assert R[0] == -1.0 and N[2] == -1.0

boxes, bars = W.fence_parts({"s": [0, 1.24], "y": [0.5, 1.12], "panel_m": 0.62, "band_m": 0.17})
assert len(boxes) == 3 + 3 and len(bars) == 2 * (2 + 4), "two panels: three posts, four arches, eight rings"

# a `clear` leaves out the kits' faces inside its box, with their points, and never the record's own
prim = lambda *tris: SimpleNamespace(pos=[p for t in tris for p in t], idx=list(range(3 * len(tris))),
                                     **{k: [0] * 3 * len(tris) for k in ("nrm", "uv", "conf", "tone")})
tri = lambda u, y=1.0: [(u, y, -5.0), (u + 0.1, y, -5.0), (u, y + 0.1, -5.0)]
slab = SimpleNamespace(prims={"brick": prim(tri(1.0), tri(1.0), tri(9.0))})
W._clear(slab, [[0, 2, 4, 6, 0, 3]], {"brick": (3, 6)})
left = slab.prims["brick"]
assert left.pos == tri(1.0) + tri(9.0) and left.idx == list(range(6)) and len(left.tone) == 6
assert W._newell([(0, 0, 0), (1, 0, 0), (1, 1, 0)]) == (0.0, 0.0, 1.0)

# the record's pieces are built, and only its mesh hashes the module that builds them
p = params("sherman_house_2100_prairie")
assert len(p.street_iron["applied"]) > 100
has = lambda q: any(k.endswith("k01_applied_work.py") for k in mesh_inputs._code_shas("k01_frontage", q))
assert has(p) and not has(params("armour_corwith_house_1945_prairie"))
print("ok: k01 applied work")
