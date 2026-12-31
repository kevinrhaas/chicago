"""What a generated 1871 building stands on beyond its walls: its porch or stoop, its front steps and
its back steps, as generators/city_context_emit.py entrance() draws them, on the ground in local metres.

The owner, 2026-12-25, riding the North Clark Street horse car: "breaking through porches too". The
city's emitter and tools/check_1871_lines_clear.py both hold these parts off a track, not only the walls.
"""
from __future__ import annotations

import json
import math
from functools import lru_cache
from pathlib import Path

RECIPE = Path(__file__).resolve().parents[1] / "data/context/1871/kit-recipe.json"
# city_context_emit.py LANDING: the principal floor over the ground, which sets the count of steps
LANDING = {"brick_rowhouse": 1.36, "brick_mansard": 1.19, "villa_hip": 1.02, "brick_cottage": .51,
           "timber_cottage": .34, "timber_house": .51, "timber_hip": .34}
PORCHED = ("timber_house", "timber_hip", "timber_cottage")
RISER_M, TREAD_M = .17, .30
PORCH_M, STOOP_M, BACK_LANDING_M = 1.9, 1.1, .9


@lru_cache(maxsize=1)
def _templates():
    return {t["id"]: t for t in json.loads(RECIPE.read_text())["templates"]}


def box(b, x0, x1, z0, z1):
    """Four corners of a box of the building's own frame: x to its right, z from its front (-) back."""
    r = -math.radians(b["bearing_deg"])
    c, s = math.cos(r), math.sin(r)
    return [(b["e"] + c * x + s * z, b["n"] + s * x - c * z) for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))]


def pitched(b):
    t = _templates().get(b.get("kit"))
    return bool(t) and t["roof"] != "flat"


def entrance_boxes(b):
    """[porch or stoop, front steps, back steps]; none for a shop, a warehouse or a works, whose
    doors are at the ground."""
    t = _templates().get(b.get("kit"))
    if not t or t.get("shop") or t.get("warehouse") or t.get("factory"):
        return []
    w, d = b["width_m"], b["depth_m"]
    sx, sz = w / t["width_m"], d / t["depth_m"]     # the kit's form is stretched to the lot
    steps = max(2, round(LANDING.get(t["id"], .34) / RISER_M)) - 1
    porch = t["id"] in PORCHED
    land = PORCH_M if porch else STOOP_M
    stair = 1.5 if t["id"] in ("brick_rowhouse", "brick_mansard", "villa_hip") else 1.3
    half = (min(t["width_m"] * .62, 5.2) / 2 + .18 if porch else stair / 2 + .3) * sx
    roof = land + (.18 if porch else 0)
    x = (.5 - (t["front_bays"] // 2 + .5) / t["front_bays"]) * w
    return [box(b, -half, half, -d / 2 - roof * sz, -d / 2),
            box(b, -stair / 2 * sx, stair / 2 * sx, -d / 2 - (land + TREAD_M * steps) * sz, -d / 2),
            box(b, x - .55 * sx, x + .55 * sx, d / 2, d / 2 + (BACK_LANDING_M + TREAD_M * steps) * sz)]
