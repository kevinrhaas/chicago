#!/usr/bin/env python3
"""Portable 1871 context forms and original facade maps, without Blender.

python3 generators/city_context_emit.py          # writes kit.glb + kit.json
python3 generators/city_context_emit.py --check  # reproduce and compare every byte

Inputs are the adjacent explicit recipe and this generator. The shared GLB has
one textured material and two meshes per family: individual facade bays nearby,
four walls carrying the same facade atlas at a distance. Neither tier is an
identified historic building. All vertices carry reconstructed confidence.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
from pathlib import Path
import random
import struct
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageStat

ROOT = Path(__file__).resolve().parent.parent
FOLDER = ROOT / "data/context/1871"
RECIPE = FOLDER / "kit-recipe.json"
sys.path.insert(0, str(ROOT / "tools"))
from compile_scene import cite  # shared source names, URLs, evidence ladder and limits


def digest(data):
    return hashlib.sha256(data).hexdigest()


def canonical(value):
    return (json.dumps(value, indent=2, ensure_ascii=False) + "\n").encode()


def png(image):
    stream = io.BytesIO()
    image.save(stream, "PNG", optimize=False, compress_level=9)
    return stream.getvalue()


def italianate_window(d, h, p, tile, family, rect):
    """T-3686: a tall two-over-two sash under a segmental stone hood and on a sill.

    The pre-fire views (Carbutt's Lake Street and Clark Street rows) show this
    window on almost every brick and stone front; the hood and sill are the
    K09 hood block's and K06 sill's proportions at the cell's scale.
    """
    a, b, c, e = rect
    stone = (204, 194, 168) if family == "brick" else (190, 181, 156)
    shade = (88, 80, 66)
    rise = max(3, (c - a) // 6)
    # Segmental head of the opening: glass under the arc, wall above it.
    d.rectangle((a - 3, b - 1, c + 3, e + 2), fill=(70, 62, 50))
    d.pieslice((a - 3, b - rise, c + 3, b + rise), 180, 360, fill=(70, 62, 50))
    d.rectangle((a, b, c, e), fill=(38, 44, 44))
    d.pieslice((a, b - rise + 2, c, b + rise + 2), 180, 360, fill=(38, 44, 44))
    sash = (226, 220, 204)
    mid = (b + e) // 2
    for x in (a, (a + c) // 2, c):
        d.line((x, b - rise // 2, x, e), fill=sash, width=2)
    d.line((a, mid, c, mid), fill=sash, width=3)
    d.line((a, e, c, e), fill=sash, width=2)
    d.rectangle((a + 3, b + 2, (a + c) // 2 - 2, mid - 3), fill=(62, 74, 76))
    # The hood: an arched band of dressed stone with a keystone, 0.12 m proud.
    d.arc((a - 9, b - rise - 7, c + 9, b + rise + 3), 180, 360, fill=stone, width=6)
    d.rectangle((a - 9, b - 1, a - 3, b + 3), fill=stone)
    d.rectangle((c + 3, b - 1, c + 9, b + 3), fill=stone)
    k = (a + c) // 2
    d.rectangle((k - 4, b - rise - 8, k + 4, b - rise + 2), fill=stone)
    d.line((a - 8, b + 4, c + 8, b + 4), fill=shade, width=1)
    h.arc((a - 9, b - rise - 7, c + 9, b + rise + 3), 180, 360, fill=168, width=6)
    # The sill, projecting with its shadow beneath.
    d.rectangle((a - 7, e + 2, c + 7, e + 6), fill=stone)
    d.line((a - 6, e + 7, c + 6, e + 7), fill=shade, width=2)
    h.rectangle((a - 7, e + 2, c + 7, e + 6), fill=160)
    h.rectangle((a, b, c, e), fill=72)
    p.rectangle((a, b, c, e), fill=(202, 82, 0))


def italianate_shop(d, h, p, tile, rand):
    """T-3686: one bay of a cast-iron shop front, as the stereographs show it:
    painted iron pilasters, a plate-glass light over a panelled bulkhead, and a
    sign band with lettering above. The lettering here is only a texture of
    strokes at this distance; the detail ring carries the painted signboards."""
    iron = (196, 190, 174)
    d.rectangle((0, 0, tile, tile), fill=iron)
    band = (0, round(tile * .03), tile, round(tile * .19))
    d.rectangle(band, fill=(46, 52, 44))
    x = 10
    while x < tile - 14:
        w = rand.randint(4, 9)
        d.rectangle((x, band[1] + 6, x + w, band[3] - 6), fill=(214, 198, 150))
        x += w + rand.randint(3, 6)
    d.line((0, band[3] + 1, tile, band[3] + 1), fill=(120, 112, 96), width=3)
    g0, g1 = round(tile * .24), round(tile * .82)
    d.rectangle((9, g0, tile - 10, g1), fill=(36, 42, 43))
    d.rectangle((13, g0 + 4, tile // 2 - 6, (g0 + g1) // 2), fill=(58, 70, 72))
    d.line((tile // 2, g0, tile // 2, g1), fill=iron, width=3)
    d.rectangle((9, g1 + 2, tile - 10, tile - 3), fill=(176, 168, 150))
    for q in (16, tile // 2 + 6):
        d.rectangle((q, g1 + 6, q + tile // 2 - 26, tile - 8), outline=(140, 132, 116))
    for q in (0, tile - 9):
        d.rectangle((q, g0 - 4, q + 8, tile), fill=(206, 200, 184))
        d.line((q + 4, g0, q + 4, tile - 4), fill=(150, 144, 130), width=1)
    h.rectangle((9, g0, tile - 10, g1), fill=70)
    h.rectangle((band[0], band[1], band[2], band[3]), fill=140)
    p.rectangle((9, g0, tile - 10, g1), fill=(210, 60, 0))


# ---------------------------------------------------------------------------
# T-3947-fronts (the owner, 2026-12-01: "usually buildings have a different first floor and
# the windows and appearance are different"). Every generic form now has a ground storey of
# its use and upper storeys that are not all alike, read from the pre-fire views: Carbutt's
# "Lake street, East from Clark" (a tall shop storey under awnings, iron and glass between
# piers; hooded windows above; a smaller top storey under a bracketed cornice), his State
# and Clark Street cards (round-headed windows on the marble fronts), and the river and
# bridge cards (warehouse walls with loading doors one above another and hoist beams).
# Every proportion is reconstructed (L-1871-ground-storeys).
#: the atlas's columns, one family to a row (city-context.js shifts whole rows by facade)
KINDS = ("wall", "window", "door", "shop", "loading", "trim", "window2", "hoist")


def storey_bands(t):
    """Relative storey heights, ground first: a tall shop storey, a taller first floor, a
    shorter top floor; a warehouse's loading storey a little taller than its lofts."""
    n = t["storeys"]
    if n == 1:
        return [1.0]
    if t.get("shop"):
        return [1.32, 1.0] if n == 2 else [1.32, 1.12] + [1.0] * (n - 3) + [.94]
    if t.get("warehouse") or t.get("factory"):
        return [1.18] + [1.0] * (n - 1)
    if t["material"] in ("brick", "stone"):
        return [1.08] + [1.0] * (n - 1)
    return [1.0] * n


# T-4102: a house's principal floor stands at its stoop's or porch's landing (K07's sizes,
# T-2303: risers about 0.17 m, a raised masonry house's floor 0.8-1.8 m up). The walls'
# storeys run from the landing to the eave, over a stone foundation from the ground to the
# landing, so the front door opens off the landing and the back door off its own steps.
# A frame house with a hipped roof keeps a porch of two risers: at its lowest eaves (5.3 m)
# a third would leave its storeys under 2.5 m. Shops, warehouses and works stand at grade.
LANDING = {"brick_rowhouse": 1.36, "brick_mansard": 1.19, "villa_hip": 1.02, "brick_cottage": .51,
           "timber_cottage": .34, "timber_house": .51, "timber_hip": .34}


def landing(t):
    """The principal floor's height over the ground, template metres (0 at grade)."""
    if t.get("shop") or t.get("warehouse") or t.get("factory"):
        return 0.0
    return LANDING.get(t["id"], .34)


def storey_levels(t, h=None):
    """The floor levels, ground storey first, up to the eave: from the landing, by the bands."""
    h = t["eave_m"] if h is None else h
    base = landing(t) * h / t["eave_m"]
    bands = storey_bands(t)
    out = [base]
    for b in bands:
        out.append(out[-1] + (h - base) * b / sum(bands))
    return out


# T-4102: a walked door's leaf in its atlas cell (fractions of the cell from its top): the
# opening's frame stands from FRAME_TOP, the leaf from LEAF_TOP under a fanlight. Where the
# storey is too short for the leaf to reach the door's head (DOOR_HEAD_M, as
# interiors/lib/exterior.mjs SIZE has it), the bay's face shows the cell from lower down,
# no lower than the frame's top, so a low cottage or stable keeps a door a person can walk
# through; the head the face then draws is door_head().
DOOR_CELL = {"door": {"frame_top": .24 - 4 / 128, "leaf_top": .24 + 1 / 8},
             "loading": {"frame_top": .22 - 4 / 128, "leaf_top": .22 + 1 / 8}}
DOOR_HEAD_M = {"door": 2.45, "loading": 2.6}


def door_crop(kind, storey):
    """How far down the cell a walked door bay's face starts (0 = the whole cell)."""
    c = DOOR_CELL[kind]
    return max(0.0, min(c["frame_top"], 1 - storey * (1 - c["leaf_top"]) / DOOR_HEAD_M[kind]))


def door_head(kind, storey):
    """The head of the leaf a walked door bay draws, template metres over its storey's floor,
    capped at the door's own head (exterior.mjs `drawnHead`)."""
    c = DOOR_CELL[kind]
    return min(DOOR_HEAD_M[kind], storey * (1 - c["leaf_top"]) / (1 - c["frame_top"]))


def forms(recipe):
    """Every template and its size variants (T-4102), each a complete template record."""
    for t in recipe["templates"]:
        yield t
        for v in t.get("variants", []):
            yield variant_form(t, v)


def variant_form(t, v):
    """A size variant: the template drawn at another reference size, with its own bays or
    storeys where its size needs them. The town draws a building with the first variant whose
    `when` bounds it is under (city-context.js, interiors/lib/exterior.mjs formOf)."""
    out = {k: x for k, x in t.items() if k != "variants"}
    out.update(v)
    return out


def form_key(t):
    return t["id"] + (f".{t['variant']}" if t.get("variant") else "")


def bay_kind(t, side, floor, bay, cols):
    """The atlas cell one bay of one storey wears. side: 0 front, 1 back, 2/3 the flanks."""
    fam, mid = t["material"], cols // 2
    shop, ware, works = bool(t.get("shop")), bool(t.get("warehouse")), bool(t.get("factory"))
    trade = shop or ware or works
    n = t["storeys"]
    if side == 0:
        if floor == 0:
            if shop:
                return "door" if bay == mid else "shop"
            if ware:
                return "loading" if (bay - mid) % 2 == 0 else "window"
            if works:
                return "loading" if bay == mid else "door" if bay in (1, cols - 2) else "window"
            return "door" if bay == mid else "window2"
        if ware and bay == mid:
            return "hoist"
        if works:
            return "window"
        if fam == "timber" or fam == "weathered":
            return "window2"
        if fam == "stone":
            return "window2" if floor % 2 == 1 or floor == n - 1 else "window"
        return "window2" if floor == 1 else "window"
    if side == 1:
        if trade:
            if floor == 0:
                return "loading" if (bay - mid) % 2 == 0 else "window"
            return "hoist" if bay == mid and fam != "weathered" else "window"
        if floor == 0 and bay == mid:
            return "door"
    return "window2" if fam == "timber" else "window"


def front_cell(d, h, p, dt, family, kind, rand):
    """Draw the second window form or the hoist door on a clear 128 px layer; return the
    opening's rect (for the soot washes) or None.

    window2: brick, a flat stone lintel under a corniced hood on two consoles; stone, a
    round-headed sash under a moulded hood and keystone; frame, a six-over-six sash between
    louvred shutters; boards, a small four-light sash.
    hoist: a loft's loading door, two boarded leaves to the floor line, the storey's own
    loading door in a warehouse's hoist column.
    """
    stone = (204, 194, 168) if family == "brick" else (190, 181, 156)
    shade = (88, 80, 66)
    glass, pane = (38, 44, 44), (62, 74, 76)
    sash = (226, 220, 204)
    if kind == "hoist":
        a, b, c, e = [round(v * dt) for v in (.25, .16, .75, 1.0)]
        frame = stone if family in ("brick", "stone") else (232, 228, 216) if family == "timber" else (150, 136, 108)
        d.rectangle((a - 5, b - 5, c + 5, e), fill=frame)
        if family in ("brick", "stone"):
            d.rectangle((a - 8, b - 12, c + 8, b - 3), fill=stone)          # a stone lintel
            h.rectangle((a - 8, b - 12, c + 8, b - 3), fill=168)
        d.rectangle((a, b, c, e - 4), fill=(92, 70, 46))
        mid = (a + c) // 2
        for x0, x1 in ((a + 1, mid - 1), (mid + 1, c - 1)):
            for q in range(x0 + 5, x1, 7):
                d.line((q, b + 2, q, e - 6), fill=(70, 53, 35), width=1)
            d.line((x0 + 2, e - 8, x1 - 2, b + 4), fill=(122, 96, 64), width=3)   # the ledged and braced leaf
            for y in (b + 10, e - 14):
                d.line((x0 + 2, y, x1 - 2, y), fill=(36, 34, 32), width=2)        # strap hinges
        d.line((mid, b, mid, e - 4), fill=(46, 36, 26), width=2)
        d.rectangle((a - 7, e - 5, c + 7, e - 1), fill=stone if family in ("brick", "stone") else frame)
        h.rectangle((a, b, c, e - 4), fill=96)
        p.rectangle((a, b, c, e - 4), fill=(232, 223, 0))
        return (a, b, c, e)
    if family == "brick":
        a, b, c, e = [round(v * dt) for v in (.30, .26, .70, .80)]
        d.rectangle((a - 4, b - 2, c + 4, e + 3), fill=(73, 65, 53))
        d.rectangle((a, b, c, e), fill=glass)
        mid = (b + e) // 2
        for x in (a, (a + c) // 2, c):
            d.line((x, b, x, e), fill=sash, width=2)
        d.line((a, mid, c, mid), fill=sash, width=3)
        d.rectangle((a + 3, b + 2, (a + c) // 2 - 2, mid - 3), fill=pane)
        # The hood: a cornice on a frieze over the lintel, carried on two scrolled consoles.
        d.rectangle((a - 12, b - 22, c + 12, b - 17), fill=stone)
        d.rectangle((a - 9, b - 17, c + 9, b - 3), fill=stone)
        d.line((a - 12, b - 16, c + 12, b - 16), fill=shade, width=2)
        for x in (a - 9, c + 3):
            d.rectangle((x, b - 3, x + 6, b + 9), fill=stone)
            d.line((x, b + 9, x + 6, b + 9), fill=shade, width=1)
        h.rectangle((a - 12, b - 22, c + 12, b - 3), fill=176)
        d.rectangle((a - 7, e + 2, c + 7, e + 6), fill=stone)
        d.line((a - 6, e + 7, c + 6, e + 7), fill=shade, width=2)
        h.rectangle((a - 7, e + 2, c + 7, e + 6), fill=160)
        h.rectangle((a, b, c, e), fill=72)
        p.rectangle((a, b, c, e), fill=(202, 82, 0))
        return (a, b, c, e)
    if family == "stone":
        a, b, c, e = [round(v * dt) for v in (.31, .30, .69, .80)]
        r = (c - a) // 2
        d.rectangle((a - 4, b, c + 4, e + 3), fill=(73, 65, 53))
        d.pieslice((a - 4, b - r - 4, c + 4, b + r + 4), 180, 360, fill=(73, 65, 53))
        d.rectangle((a, b, c, e), fill=glass)
        d.pieslice((a, b - r, c, b + r), 180, 360, fill=glass)
        mid = (b + e) // 2
        for x in (a, (a + c) // 2, c):
            d.line((x, b - (r if x == (a + c) // 2 else 0), x, e), fill=sash, width=2)
        d.line((a, mid, c, mid), fill=sash, width=3)
        d.line((a, b, c, b), fill=sash, width=2)
        d.rectangle((a + 3, b + 2, (a + c) // 2 - 2, mid - 3), fill=pane)
        d.arc((a - 10, b - r - 10, c + 10, b + r + 10), 180, 360, fill=stone, width=6)
        h.arc((a - 10, b - r - 10, c + 10, b + r + 10), 180, 360, fill=170, width=6)
        k = (a + c) // 2
        d.rectangle((k - 4, b - r - 11, k + 4, b - r + 1), fill=stone)
        for x in (a - 10, c + 4):
            d.rectangle((x, b - 2, x + 6, b + 3), fill=stone)                  # the imposts
        d.rectangle((a - 7, e + 2, c + 7, e + 6), fill=stone)
        d.line((a - 6, e + 7, c + 6, e + 7), fill=shade, width=2)
        h.rectangle((a - 7, e + 2, c + 7, e + 6), fill=160)
        h.rectangle((a, b - r, c, e), fill=72)
        p.rectangle((a, b - r, c, e), fill=(202, 82, 0))
        return (a, b, c, e)
    if family == "timber":
        a, b, c, e = [round(v * dt) for v in (.34, .22, .66, .78)]
        frame = (241, 238, 228)
        d.rectangle((a - 4, b - 10, c + 4, e + 4), fill=frame)          # casing and its cap board
        d.rectangle((a - 6, b - 13, c + 6, b - 8), fill=frame)
        d.rectangle((a, b, c, e), fill=glass)
        for k in range(1, 3):
            x = a + (c - a) * k // 3
            d.line((x, b, x, e), fill=frame, width=2)
        for k in range(1, 4):
            y = b + (e - b) * k // 4
            d.line((a, y, c, y), fill=frame, width=2 if k != 2 else 3)
        d.rectangle((a + 2, b + 2, a + (c - a) // 3 - 2, b + (e - b) // 4 - 2), fill=pane)
        green = (58, 82, 60) if rand.random() < .7 else (92, 64, 48)
        for x0 in (a - 19, c + 5):
            d.rectangle((x0, b - 1, x0 + 14, e + 1), fill=green)
            for y in range(b + 3, e - 1, 4):
                d.line((x0 + 2, y, x0 + 12, y), fill=tuple(max(0, v - 18) for v in green), width=1)
            h.rectangle((x0, b - 1, x0 + 14, e + 1), fill=150)
        d.line((a - 6, e + 4, c + 6, e + 4), fill=(206, 198, 180), width=3)
        h.rectangle((a, b, c, e), fill=72)
        p.rectangle((a, b, c, e), fill=(202, 82, 0))
        return None
    a, b, c, e = [round(v * dt) for v in (.34, .32, .66, .64)]
    d.rectangle((a - 4, b - 4, c + 4, e + 4), fill=(150, 136, 108))
    d.rectangle((a, b, c, e), fill=glass)
    d.line(((a + c) // 2, b, (a + c) // 2, e), fill=(150, 136, 108), width=2)
    d.line((a, (b + e) // 2, c, (b + e) // 2), fill=(150, 136, 108), width=2)
    d.rectangle((c + 5, b - 3, c + 20, e + 3), fill=(96, 84, 64))             # a board shutter, open
    h.rectangle((a, b, c, e), fill=72)
    p.rectangle((a, b, c, e), fill=(202, 82, 0))
    return None


def loading_board(d, h, dt, family, rand):
    """A painted name board over a loading door: dark ground, pale letters (strokes only;
    no firm is named). The commission houses' boards in the 1860s river and street views."""
    x0, y0, x1, y1 = round(dt * .08), round(dt * .03), round(dt * .92), round(dt * .155)
    ground = ((44, 50, 42), (60, 40, 34), (230, 224, 206), (36, 40, 52))[rand.randrange(4)]
    ink = (226, 214, 170) if sum(ground) < 400 else (52, 44, 36)
    d.rectangle((x0, y0, x1, y1), fill=ground)
    d.rectangle((x0, y0, x1, y1), outline=(26, 24, 20))
    x = x0 + 7
    while x < x1 - 10:
        w = rand.randint(3, 7)
        d.rectangle((x, y0 + 4, x + w, y1 - 4), fill=ink)
        x += w + rand.randint(2, 5)
    h.rectangle((x0, y0, x1, y1), fill=150)


# ---------------------------------------------------------------------------
# T-3951: the atlas's walls and roofs are photographed (assets/textures/photo_1871_cc0, CC0
# scans made by tools/photo_1871_textures.py) instead of drawn. One cell is one bay of one
# storey (about 2.8 x 3.2 m) or one roof plane; each family's photograph is laid at a whole
# number of its own tiles across and up the cell, so neighbouring bays and storeys meet
# without a seam, and normalised to the family's old mean colour so each building's tint
# (city-context.js, city-fronts.js) still gives it its brick, stone or paint.
PHOTO = ROOT / "assets/textures/photo_1871_cc0"
#: the cell size the openings and frames are drawn at (their pixel sizes were set for it)
DRAW_TILE = 128
#: family -> (library material, tiles across a cell, tiles up a cell, cell mean sRGB)
WALL_PHOTO = {"brick": ("brick_common", 2, 2, (164, 126, 102)),
              "timber": ("clapboard_painted", 3, 4, (216, 211, 198)),
              "stone": ("limestone_ashlar", 1, 1, (185, 177, 155)),
              "weathered": ("boards_weathered", 2, 1, (116, 107, 88))}
#: the families' trim cell: dressed stone for masonry, painted or bare boards for frame
TRIM_PHOTO = {"brick": ("limestone_ashlar", 2, 2), "stone": ("limestone_ashlar", 2, 2),
              "timber": ("clapboard_painted", 3, 4), "weathered": ("boards_weathered", 2, 1)}
#: roof cells: a gable plane is about 12.7 m along the eave by 4.6 m up the slope
ROOF_PHOTO = {"slate": ("slate", 10, 4, (65, 70, 68)), "shingle": ("shingle_wood", 4, 1.5, (101, 93, 75)),
              "dark": ("tar_gravel", 1, 1, (62, 59, 51))}


def photo_maps(name):
    """A library material's base colour, OpenGL normal and roughness, as PIL images."""
    d = PHOTO / name
    return (Image.open(d / f"{name}_basecolor.jpg").convert("RGB"),
            Image.open(d / f"{name}_normal_gl.jpg").convert("RGB"),
            Image.open(d / f"{name}_roughness.jpg").convert("L"))


def photo_cell(name, across, up, tile, mean=None, gain=1.0):
    """(colour, normal, roughness) for one atlas cell: the photograph tiled `across` x `up`
    times (fractions allowed where nothing neighbours the cell, as on a roof), resampled to the
    cell, its colour normalised to `mean` (sRGB) and scaled by `gain`."""
    out = []
    for k, im in enumerate(photo_maps(name)):
        w, h = im.size
        nx, ny = math.ceil(across), math.ceil(up)
        big = Image.new(im.mode, (w * nx, h * ny))
        for i in range(nx):
            for j in range(ny):
                big.paste(im, (i * w, j * h))
        big = big.crop((0, 0, round(w * across), round(h * up))).resize((tile, tile), Image.Resampling.LANCZOS)
        out.append(big)
    color = out[0]
    if mean is not None:
        own = ImageStat.Stat(color).mean
        scale = [gain * t / max(1.0, o) for t, o in zip(mean, own)]
        color = Image.merge("RGB", [band.point(lambda v, s=s: min(255, round(v * s))) for band, s in zip(color.split(), scale)])
    return color, out[1], out[2]


def weather(cell, family, kind, rand, rect=None):
    """Soot and wash on a masonry cell, dirt on a frame one (T-3951): Chicago's soft-coal smoke
    darkened stone and brick under sills, cornices and string courses in the 1860s photographs;
    rain washed it down in streaks from each sill's ends. Multiplicative, so the tint survives."""
    t = cell.size[0]
    if family not in ("brick", "stone", "timber"):
        return cell
    import numpy as np
    a = np.asarray(cell, dtype=np.float32)
    y = np.arange(t, dtype=np.float32)[:, None] / t
    k = np.ones((t, t), dtype=np.float32)
    if family in ("brick", "stone"):
        k *= 1 - (0.09 if kind != "wall" else 0.04) * np.clip(1 - y / 0.22, 0, 1) ** 2   # soot under the sill or course above
        k *= 1 - 0.06 * np.clip((y - 0.82) / 0.18, 0, 1)          # splash at the course below
        if rect is not None:
            a0, b0, c0, e0 = rect
            for x0 in (a0 - 7, c0 + 3):                           # wash from the sill's ends
                w = rand.randint(4, 7)
                x1 = max(0, min(t, x0)); x2 = max(0, min(t, x0 + w))
                if x2 > x1:
                    fall = np.clip(1 - (y[e0:, 0] - e0 / t) / (0.55 + 0.3 * rand.random()), 0, 1)
                    k[e0:, x1:x2] *= (1 - (0.16 if family == "stone" else 0.11) * fall)[:, None]
    else:
        k *= 1 - 0.07 * np.clip((y - 0.85) / 0.15, 0, 1)          # splash on the lowest boards
    a = a * k[..., None]
    return Image.fromarray(np.clip(np.rint(a), 0, 255).astype(np.uint8), "RGB")


def door_leaf(d, h, rect):
    """T-4627: a four-panel door leaf drawn into `rect` (x0, y0, x1, y1) of the 128 px drawing
    cell: `d` the colour layer, `h` the relief. Stiles and rails stand proud; the panels are sunk,
    lit along their lower and right mouldings and shaded along the upper and left; the knob and
    its keyhole plate sit on the right-hand stile at the lock rail."""
    x0, y0, x1, y1 = rect
    w, t = x1 - x0, y1 - y0
    stile = max(4, round(w * .12))
    mid = (x0 + x1) // 2
    lock = y0 + round(t * .52)                  # the lock rail's middle, about a metre up a 2.1 m leaf
    rail = max(4, round(t * .07))
    wood, sunk = (86, 72, 54), (64, 53, 40)
    lit, shade = (122, 103, 76), (44, 37, 29)
    d.rectangle((x0, y0, x1, y1), fill=wood)
    h.rectangle((x0, y0, x1, y1), fill=118)
    panels = []
    for xa, xb in ((x0 + stile, mid - 2), (mid + 3, x1 - stile)):
        panels.append((xa, y0 + rail, xb, lock - rail // 2 - 1))
        panels.append((xa, lock + rail // 2 + 2, xb, y1 - rail - 2))
    for xa, ya, xb, yb in panels:
        d.rectangle((xa, ya, xb, yb), fill=sunk)
        h.rectangle((xa, ya, xb, yb), fill=84)
        d.line((xa, ya, xb, ya), fill=shade, width=1); d.line((xa, ya, xa, yb), fill=shade, width=1)
        d.line((xa, yb, xb, yb), fill=lit, width=1); d.line((xb, ya, xb, yb), fill=lit, width=1)
        # the panel's raised field inside its moulding
        if xb - xa > 8 and yb - ya > 8:
            d.rectangle((xa + 3, ya + 3, xb - 3, yb - 3), fill=(72, 60, 45))
            h.rectangle((xa + 3, ya + 3, xb - 3, yb - 3), fill=98)
    kx = x1 - stile // 2 - 1
    d.rectangle((kx - 1, lock - 1, kx + 1, lock + 6), fill=(92, 78, 50))     # the keyhole plate
    d.ellipse((kx - 2, lock - 5, kx + 2, lock - 1), fill=(188, 160, 92))     # the knob, brass
    d.point((kx, lock + 3), fill=(30, 26, 22))
    h.ellipse((kx - 2, lock - 5, kx + 2, lock - 1), fill=170)
    # the sill's worn kick at the foot
    d.line((x0, y1 - 1, x1, y1 - 1), fill=shade, width=2)


def make_atlas(recipe):
    """8x8 cells: material rows; wall, window, door, shop, loading and trim cells.

    The openings are original procedural drawings; the walls and roofs under them are CC0
    photo-scans (T-3951, PHOTO). Neither is evidence of any 1871 building.
    Margins repeat the cell edge so mip filtering cannot borrow another facade.
    """
    size = recipe["texture_size"]
    tile = size // 8
    color = Image.new("RGB", (size, size), (125, 119, 106))
    height = Image.new("L", (size, size), 128)
    orm = Image.new("RGB", (size, size), (255, 235, 0))
    # T-3951: the photographs' own normal and roughness, where a cell's surface is photographed
    pnormal = Image.new("RGB", (size, size), (128, 128, 255))
    prough = Image.new("L", (size, size), 235)
    pmask = Image.new("L", (size, size), 0)
    walls = {f: photo_cell(m, ax, up, tile, mean) for f, (m, ax, up, mean) in WALL_PHOTO.items()}
    # a brick front's trim is cream stone (its sills, belts and coping), the rest their own wall a shade lighter
    trims = {f: photo_cell(m, ax, up, tile, tuple(min(255, int(c * 1.10)) for c in WALL_PHOTO["stone" if f == "brick" else f][3]))
             for f, (m, ax, up) in TRIM_PHOTO.items()}
    # T-3683: frame walls are painted weatherboard, pale enough for each
    # house's own paint (city-context.js) to tint; the old buff was a near
    # match for the stone row and read as stone at any distance.
    # T-3686: the masonry rows are tinted per building in city-context.js
    # (red, brown or salmon brick; cream "Athens marble", buff Joliet stone or
    # painted brick), so the stone cell is a pale cream (the Lemont stone, K02,
    # textures/prairie_1904_stone/limestone_lemont, as it read new and washed in
    # the pre-fire views) and brick is laid in pale lime mortar as the 1835
    # library's brick is. The detail ring's walls are those textures; kit.json
    # fronts.materials[].match carries the tint that makes them meet these rows.
    families = {"brick": (160, 108, 84), "timber": (228, 223, 209),
                "stone": (192, 184, 162), "weathered": (123, 113, 94)}
    slots = {}
    rand = random.Random(18711008)
    for row, (family, base) in enumerate(families.items()):
        for col, kind in enumerate(KINDS):
            x0, y0 = col * tile, row * tile
            # T-3951: the openings, frames, hoods and shop fronts are drawn as before at the
            # 128 px cell they were designed for, on a clear layer, then laid over the cell's
            # photograph (brick, stone, painted or bare boards) at the atlas's own size.
            dt = DRAW_TILE
            im = Image.new("RGBA", (dt, dt), (0, 0, 0, 0))
            relief = Image.new("L", (dt, dt), 128)
            surface = Image.new("RGB", (dt, dt), (250, 237, 0))
            d, h, p = ImageDraw.Draw(im), ImageDraw.Draw(relief), ImageDraw.Draw(surface)
            photo = walls[family] if kind != "trim" else trims[family]
            sill = None
            if kind in ("window2", "hoist"):
                # T-3947-fronts: the second window form and the hoist door (front_cells.py).
                sill = front_cell(d, h, p, dt, family, kind, rand)
                sill = tuple(round(v * tile / dt) for v in sill) if sill else None
            elif kind in ("window", "door", "shop", "loading"):
                rect = {"window": (.29, .20, .71, .78), "door": (.29, .24, .71, 1.0),
                        "shop": (.12, .20, .88, .91), "loading": (.15, .22, .85, 1.0)}[kind]
                a, b, c, e = [round(v * dt) for v in rect]
                sill = tuple(round(v * tile / dt) for v in (a, b, c, e)) if kind == "window" else None
                frame = (192, 178, 146) if family in ("brick", "stone") else (241, 238, 228) if family == "timber" else (208, 197, 165)
                d.rectangle((a - 4, b - 4, c + 4, e + 3), fill=(73, 65, 53))
                d.rectangle((a - 2, b - 3, c + 3, e + 1), fill=frame)
                d.rectangle((a, b, c, e), fill=(40, 48, 46))
                h.rectangle((a - 4, b - 4, c + 4, e + 3), fill=151)
                h.rectangle((a, b, c, e), fill=72)
                p.rectangle((a, b, c, e), fill=(202, 82, 0))
                if kind in ("door", "loading"):
                    # T-4102: the leaf under a fanlight an eighth of the cell high (DOOR_CELL)
                    d.rectangle((a + 2, b + dt // 8, c - 2, e), fill=(78, 66, 50))
                    if kind == "door":
                        # T-4627: the owner's walk (2026-12-24, finding 71-10) found the doors "flat
                        # panels": the leaf was one brown slab under three pale lines. A four-panel
                        # door as the 1835 library's K07 leaf is (stiles, a lock rail, two tall
                        # panels over two short, each sunk in its moulding), with a brass knob and
                        # a keyhole plate on the lock stile. The pattern is the period's stock door;
                        # no one door is its source (L-1871-working-streets-4627).
                        door_leaf(d, h, (a + 2, b + dt // 8, c - 2, e))
                    else:
                        for q in (a + 6, (a + c) // 2, c - 6):
                            d.line((q, b + dt // 8, q, e), fill=(110, 91, 66), width=2)
                    p.rectangle((a, b + dt // 8, c, e), fill=(232, 223, 0))
                    if kind == "loading":
                        # T-3947-fronts: the commission house's name board over its loading door.
                        loading_board(d, h, dt, family, rand)
                elif kind == "shop" and family in ("brick", "stone"):
                    italianate_shop(d, h, p, dt, rand)
                elif kind == "window" and family in ("brick", "stone"):
                    italianate_window(d, h, p, dt, family, (a, b, c, e))
                else:
                    if kind != "shop":
                        # A shop's upper lights stay as dark as its lower: the walk's glass
                        # (city-weather-1871.js) furnishes and polishes only a dark pane, and this
                        # paler sash stood over a frame shop's window as a flat blue board.
                        d.rectangle((a + 2, b + 2, c - 2, (b + e) // 2), fill=(65, 78, 78))
                    d.line(((a + c) // 2, b, (a + c) // 2, e), fill=frame, width=2)
                    d.line((a, (b + e) // 2, c, (b + e) // 2), fill=frame, width=2)
                    if kind == "shop":
                        d.rectangle((a - 3, b - 12, c + 3, b - 5), fill=(66, 60, 48))
                    d.line((a - 5, e + 3, c + 5, e + 3), fill=(206, 190, 155), width=3)
            layer = im.resize((tile, tile), Image.Resampling.BICUBIC)
            alpha = layer.getchannel("A")
            cell = photo[0].copy()
            cell.paste(layer.convert("RGB"), (0, 0), alpha)
            # where the drawing covers the photograph, the photograph's relief and roughness go
            keep = alpha.point(lambda v: 255 - v)
            cell = weather(cell, family, kind, rand, sill)
            # Reserve a four-pixel gutter in each UV rectangle, replicated outward.
            color.paste(cell, (x0, y0))
            height.paste(relief.resize((tile, tile), Image.Resampling.BICUBIC), (x0, y0))
            orm.paste(surface.resize((tile, tile), Image.Resampling.NEAREST), (x0, y0))
            pnormal.paste(photo[1], (x0, y0)); prough.paste(photo[2], (x0, y0)); pmask.paste(keep, (x0, y0))
            slots[f"{family}_{kind}"] = (col, row)
    # Slate, wood shingles and an opaque dark roof/iron surface use dedicated cells.
    # T-3951: slate, wood shingles and tar-and-gravel, photographed (ROOF_PHOTO).
    for col, name in enumerate(("slate", "shingle", "dark")):
        x0, y0 = col * tile, 4 * tile
        m, ax, up, mean = ROOF_PHOTO[name]
        c_, n_, r_ = photo_cell(m, ax, up, tile, mean)
        color.paste(c_, (x0, y0)); pnormal.paste(n_, (x0, y0)); prough.paste(r_, (x0, y0))
        pmask.paste(255, (x0, y0, x0 + tile, y0 + tile))
        slots[name] = (col, 4)
    # Far silhouettes retain the actual number of storeys/bays in a single
    # textured face. They never turn a five-storey block into one giant window.
    free = [(x, y) for y in range(8) for x in range(8) if (x, y) not in slots.values()]
    # T-3947-fronts: each far composite is a quarter cell (half the size each way), so the
    # family rows have room for their second window and hoist door; and it composes the
    # template's own storeys (its shop or loading ground storey, its taller first floor).
    quarter = None
    half = tile // 2
    for t in forms(recipe):
        for face, bays in (("front", t["front_bays"]), ("side", t["side_bays"])):
            if quarter is None or quarter[2] == 4:
                quarter = [*free.pop(0), 0]
            col, row, q = quarter
            ox, oy = col * tile + (q % 2) * half, row * tile + (q // 2) * half
            bands = storey_bands(t)
            grid = [[bay_kind(t, 0 if face == "front" else 2, floor, bay, bays) for bay in range(bays)]
                    for floor in range(t["storeys"])]
            for atlas in (color, height, orm, pnormal, prough, pmask):
                composite = Image.new(atlas.mode, (tile*bays, round(tile*sum(bands)/bands[-1])))
                y = composite.size[1]
                for floor in range(t["storeys"]):
                    fh = round(tile * bands[floor] / bands[-1])
                    y -= fh
                    for bay in range(bays):
                        source_col, source_row = slots[f"{t['material']}_{grid[floor][bay]}"]
                        source = atlas.crop((source_col*tile,source_row*tile,(source_col+1)*tile,(source_row+1)*tile))
                        composite.paste(source.resize((tile, fh), Image.Resampling.BILINEAR),(bay*tile,y))
                atlas.paste(composite.resize((half,half),Image.Resampling.LANCZOS),(ox,oy))
            slots[f"{form_key(t)}_far_{face}"]=(col,row,q)
            quarter[2] += 1
    for name, base in (("bark",(89,69,46)),("foliage_green",(83,103,55)),("foliage_ochre",(127,116,62))):
        col,row=free.pop(0); x0,y0=col*tile,row*tile
        d=ImageDraw.Draw(color)
        d.rectangle((x0,y0,x0+tile-1,y0+tile-1),fill=base)
        for _ in range(450):
            x,y=rand.randrange(tile),rand.randrange(tile)
            tone=tuple(max(0,min(255,c+rand.randint(-12,12))) for c in base)
            if name=="bark": d.line((x0+x,y0+y,x0+x,min(y0+tile-1,y0+y+12)),fill=tone)
            else: d.ellipse((x0+x,y0+y,min(x0+tile-1,x0+x+3),min(y0+tile-1,y0+y+3)),fill=tone)
        slots[name]=(col,row)
    # Height-derived normal of the drawn openings and frames, joined (whiteout) to the
    # photographs' own normals where the photograph shows (T-3951).
    import numpy as np
    hh = np.asarray(height.filter(ImageFilter.GaussianBlur(.55 * size / 1024)), dtype=np.float64)
    gx = np.zeros_like(hh); gy = np.zeros_like(hh)
    gx[:, 1:-1] = (hh[:, 2:] - hh[:, :-2]) / 90 * (1024 / size)
    gy[1:-1, :] = (hh[2:, :] - hh[:-2, :]) / 90 * (1024 / size)
    mask = np.asarray(pmask, dtype=np.float64)[..., None] / 255
    pn = np.asarray(pnormal, dtype=np.float64) / 127.5 - 1
    pn = pn * mask + np.array([0.0, 0.0, 1.0]) * (1 - mask)
    hx, hy = -gx, gy
    nx_, ny_, nz_ = pn[..., 0] + hx, pn[..., 1] + hy, pn[..., 2]
    inv = 1 / np.sqrt(nx_ * nx_ + ny_ * ny_ + nz_ * nz_)
    normal = Image.fromarray(np.clip(np.rint(127.5 * (np.stack([nx_, ny_, nz_], -1) * inv[..., None] + 1)), 0, 255).astype(np.uint8), "RGB")
    o = np.asarray(orm, dtype=np.float64)
    rough = np.asarray(prough, dtype=np.float64) * 0.85 + 30
    o[..., 1] = o[..., 1] * (1 - mask[..., 0]) + rough * mask[..., 0]
    orm = Image.fromarray(np.clip(np.rint(o), 0, 255).astype(np.uint8), "RGB").resize((size // 2, size // 2), Image.Resampling.LANCZOS)
    return [jpeg(color, 88), jpeg(normal, 90), jpeg(orm, 88)], slots


# ---------------------------------------------------------------------------
# T-3686: the detail ring's materials. Walls wear the project's own libraries:
# the 1835 town's brick and white-lead clapboard (textures/chicago_1835_pbr)
# and the 1904 kit's Lemont limestone (textures/prairie_1904_stone, K02), the
# local "Athens marble" of the pre-fire fronts. Painted brick is the 1835 brick
# under a coat of paint. The parts atlas holds the shop glass, doors, sash,
# cast iron, cornice, trim, signboards and awning canvas the renderer builds
# each front from (renderers/web/js/city-fronts.js).
# T-3951: the detail ring's walls are photographed now (assets/textures/photo_1871_cc0, CC0
# scans): pressed red brick, dressed Athens-limestone ashlar and painted clapboard, each at
# its scan's stated size, so a course of brick is a course of brick beside the walker.
FRONT_WALLS = {
    "brick": ("assets/textures/photo_1871_cc0/brick_pressed/brick_pressed", 1.0),
    "stone": ("assets/textures/photo_1871_cc0/limestone_ashlar/limestone_ashlar", 3.0),
    "clapboard": ("assets/textures/photo_1871_cc0/clapboard_painted/clapboard_painted", 0.8),
}
FRONT_TRIM = "assets/textures/prairie_1904_stone/dressed_trim/dressed_trim_basecolor.png"
# Generic trade words, never a firm's name: no individual sign survives to letter.
# The trades come from signs legible in pre-fire views of Lake and Clark
# streets (CAPS & FURS, LITHOGRAPHY, TELEGRAPH, BOOK BINDER, JOB PRINTING)
# and the commonest trades of the business directories.
SIGN_WORDS = ["DRY GOODS", "CAPS & FURS", "BOOTS & SHOES", "HARDWARE", "CLOTHING", "DRUGS",
              "BOOK BINDER", "JEWELRY", "GROCERIES", "CROCKERY", "LITHOGRAPHY", "JOB PRINTING",
              "TELEGRAPH", "MILLINERY", "SADDLERY", "TEAS"]
# A plain stroke alphabet on a 4 x 6 grid (no font file, so the bytes are the
# same on every machine): each glyph is polylines of (x, y) grid points.
GLYPHS = {
    "A": [[(0,6),(0,2),(2,0),(4,2),(4,6)],[(0,3),(4,3)]], "B": [[(0,0),(0,6),(3,6),(4,5),(4,4),(3,3),(0,3)],[(0,0),(3,0),(4,1),(4,2),(3,3)]],
    "C": [[(4,0),(1,0),(0,1),(0,5),(1,6),(4,6)]], "D": [[(0,0),(0,6),(3,6),(4,5),(4,1),(3,0),(0,0)]],
    "E": [[(4,0),(0,0),(0,6),(4,6)],[(0,3),(3,3)]], "F": [[(4,0),(0,0),(0,6)],[(0,3),(3,3)]],
    "G": [[(4,1),(3,0),(1,0),(0,1),(0,5),(1,6),(4,6),(4,3),(2,3)]], "H": [[(0,0),(0,6)],[(4,0),(4,6)],[(0,3),(4,3)]],
    "I": [[(1,0),(3,0)],[(2,0),(2,6)],[(1,6),(3,6)]], "J": [[(4,0),(4,5),(3,6),(1,6),(0,5)]],
    "K": [[(0,0),(0,6)],[(4,0),(0,3),(4,6)]], "L": [[(0,0),(0,6),(4,6)]],
    "M": [[(0,6),(0,0),(2,3),(4,0),(4,6)]], "N": [[(0,6),(0,0),(4,6),(4,0)]],
    "O": [[(1,0),(3,0),(4,1),(4,5),(3,6),(1,6),(0,5),(0,1),(1,0)]], "P": [[(0,6),(0,0),(3,0),(4,1),(4,2),(3,3),(0,3)]],
    "R": [[(0,6),(0,0),(3,0),(4,1),(4,2),(3,3),(0,3)],[(2,3),(4,6)]], "S": [[(4,1),(3,0),(1,0),(0,1),(0,2),(4,4),(4,5),(3,6),(1,6),(0,5)]],
    "T": [[(0,0),(4,0)],[(2,0),(2,6)]], "U": [[(0,0),(0,5),(1,6),(3,6),(4,5),(4,0)]],
    "W": [[(0,0),(1,6),(2,3),(3,6),(4,0)]], "Y": [[(0,0),(2,3),(4,0)],[(2,3),(2,6)]],
    "&": [[(4,6),(1,2),(1,1),(2,0),(3,1),(3,2),(0,4),(0,5),(1,6),(2,6),(4,4)]],
}


def letter(d, text, box, ink, weight):
    """Centre `text` in `box` in the stroke alphabet."""
    x0, y0, x1, y1 = box
    height = (y1 - y0) * .62
    unit = height / 6
    advance = unit * 5.6
    width = sum(advance if ch != " " else unit * 3.2 for ch in text) - unit * 1.6
    scale = min(1., (x1 - x0) * .9 / width)
    unit *= scale; advance *= scale; height *= scale; width *= scale
    x = (x0 + x1) / 2 - width / 2
    y = (y0 + y1) / 2 - height / 2
    for ch in text:
        if ch == " ":
            x += unit * 3.2
            continue
        for line in GLYPHS[ch]:
            d.line([(x + px * unit, y + py * unit) for px, py in line], fill=ink, width=max(2, round(weight * scale)), joint="curve")
        x += advance


def wall_maps(stem, size=512, painted=False):
    base = Image.open(ROOT / f"{stem}_basecolor.jpg").convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    normal = Image.open(ROOT / f"{stem}_normal_gl.jpg").convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    if painted:
        # Paint over brick: the bond and its joints still show, in one pale coat
        # the building's own colour tints (city-context.js PAINTED tones).
        grey = base.convert("L")
        base = Image.merge("RGB", [grey.point(lambda v: min(255, 150 + v // 2))] * 3)
    return base, normal


def make_fronts():
    """The four wall maps and the 4 x 4 parts atlas (256 px cells), as JPEG."""
    maps = {}
    for name, (stem, span) in FRONT_WALLS.items():
        base, normal = wall_maps(stem)
        maps[name] = (base, normal, span)
    base, normal = wall_maps(FRONT_WALLS["brick"][0], painted=True)
    maps["painted"] = (base, normal, FRONT_WALLS["brick"][1])
    cell = 256
    atlas = Image.new("RGB", (cell * 4, cell * 4), (128, 128, 128))
    d = ImageDraw.Draw(atlas)
    rand = random.Random(18711871)
    cells = {}
    def at(name, col, row):
        cells[name] = [col, row]
        return col * cell, row * cell
    # Plate glass over a panelled bulkhead, between thin iron mullions.
    x, y = at("shop_glass", 0, 0)
    d.rectangle((x, y, x + cell - 1, y + cell - 1), fill=(198, 192, 178))
    d.rectangle((x + 6, y + 6, x + cell - 7, y + 196), fill=(30, 36, 38))
    for i in range(14):
        g = 44 + i * 3
        d.line((x + 10 + i * 9, y + 10, x + 10 + i * 9 + 60, y + 190), fill=(g, g + 8, g + 10), width=4)
    d.rectangle((x + 6, y + 6, x + cell - 7, y + 40), fill=(44, 52, 54))
    d.line((x + 6, y + 42, x + cell - 7, y + 42), fill=(198, 192, 178), width=4)
    d.line((x + cell // 2, y + 6, x + cell // 2, y + 196), fill=(198, 192, 178), width=4)
    d.rectangle((x + 6, y + 202, x + cell - 7, y + cell - 7), fill=(176, 168, 150))
    for q in (x + 14, x + cell // 2 + 6):
        d.rectangle((q, y + 210, q + cell // 2 - 26, y + cell - 14), outline=(130, 122, 108), width=3)
    # A recessed shop door: glazed double leaves, a transom light above.
    x, y = at("shop_door", 1, 0)
    d.rectangle((x, y, x + cell - 1, y + cell - 1), fill=(60, 48, 36))
    d.rectangle((x + 16, y + 10, x + cell - 17, y + 52), fill=(36, 44, 46))
    d.line((x + 16, y + 56, x + cell - 17, y + 56), fill=(150, 130, 100), width=6)
    for q in (x + 16, x + cell // 2 + 4):
        d.rectangle((q, y + 64, q + cell // 2 - 20, y + cell - 4), fill=(84, 64, 44))
        d.rectangle((q + 10, y + 74, q + cell // 2 - 30, y + 170), fill=(40, 48, 50))
        d.rectangle((q + 12, y + 186, q + cell // 2 - 32, y + cell - 18), outline=(110, 86, 60), width=3)
    # Two-over-two sash in its frame (K06 proportions: stiles 1/12, meeting rail).
    x, y = at("sash", 2, 0)
    d.rectangle((x, y, x + cell - 1, y + cell - 1), fill=(226, 220, 204))
    for py in (y + 10, y + cell // 2 + 6):
        for px in (x + 14, x + cell // 2 + 4):
            d.rectangle((px, py, px + cell // 2 - 18, py + cell // 2 - 22), fill=(34, 42, 44))
            d.line((px + 6, py + 6, px + 40, py + 70), fill=(70, 84, 88), width=6)
    # A panelled house door with a transom light (K07 leaf: rails, stiles, panels).
    x, y = at("house_door", 3, 0)
    d.rectangle((x, y, x + cell - 1, y + cell - 1), fill=(92, 62, 42))
    d.rectangle((x + 12, y + 8, x + cell - 13, y + 46), fill=(36, 44, 46))
    d.line((x + 12, y + 52, x + cell - 13, y + 52), fill=(214, 206, 186), width=8)
    for py in (y + 64, y + 160):
        for px in (x + 30, x + cell // 2 + 10):
            d.rectangle((px, py, px + cell // 2 - 40, py + 84), outline=(64, 42, 28), width=5)
    # Cast iron painted stone colour: a fluted pilaster face (tinted per building).
    x, y = at("iron", 0, 1)
    d.rectangle((x, y, x + cell - 1, y + cell - 1), fill=(214, 208, 194))
    for q in range(x + 16, x + cell - 10, 28):
        d.rectangle((q, y, q + 9, y + cell - 1), fill=(174, 168, 154))
    # Cornice and frieze stock: pressed metal or wood, painted (tinted).
    x, y = at("cornice", 1, 1)
    d.rectangle((x, y, x + cell - 1, y + cell - 1), fill=(222, 216, 200))
    for q in range(y + 20, y + cell, 46):
        d.line((x, q, x + cell - 1, q), fill=(170, 164, 150), width=5)
    # Dressed stone trim from the 1904 K02 library.
    x, y = at("trim", 2, 1)
    trim = Image.open(ROOT / FRONT_TRIM).convert("RGB").resize((cell, cell), Image.Resampling.LANCZOS)
    atlas.paste(trim, (x, y))
    # Iron, tar and shadow.
    x, y = at("dark", 3, 1)
    d.rectangle((x, y, x + cell - 1, y + cell - 1), fill=(48, 50, 46))
    # Painted signboards: four boards to a cell, the trade lettered on each.
    boards = []
    for i, word in enumerate(SIGN_WORDS):
        x, y = (i // 4) * cell, 2 * cell + (i % 4) * (cell // 4)
        board = [(30, 36, 30), (226, 214, 176)] if i % 3 else [(214, 204, 168), (34, 30, 24)]
        if i % 5 == 4:
            board = [(92, 30, 26), (232, 214, 150)]
        d.rectangle((x, y, x + cell - 1, y + cell // 4 - 1), fill=board[0])
        d.rectangle((x + 4, y + 4, x + cell - 5, y + cell // 4 - 5), outline=board[1], width=2)
        letter(d, word, (x + 10, y + 6, x + cell - 10, y + cell // 4 - 6), board[1], 5)
        boards.append([x / (4 * cell), y / (4 * cell), (x + cell) / (4 * cell), (y + cell // 4) / (4 * cell)])
    # Awning canvas, striped and plain (tinted).
    x, y = at("awning", 0, 3)
    for q in range(0, cell // 2, 16):
        d.rectangle((x, y + q, x + cell - 1, y + q + 7), fill=(232, 224, 200))
        d.rectangle((x, y + q + 8, x + cell - 1, y + q + 15), fill=(150, 72, 52))
    for i in range(cell // 2, cell):
        d.line((x, y + i, x + cell - 1, y + i), fill=(228, 218, 190) if (i // 3) % 7 else (210, 200, 172))
    # Painted boards: porch floors, fences, steps (tinted).
    x, y = at("boards", 1, 3)
    for q in range(0, cell, 16):
        v = rand.randint(-8, 8)
        d.rectangle((x, y + q, x + cell - 1, y + q + 14), fill=(220 + v, 214 + v, 198 + v))
        d.line((x, y + q + 15, x + cell - 1, y + q + 15), fill=(150, 144, 130))
    # Stone flags for a walk or a step, and a shadowed recess.
    x, y = at("flags", 2, 3)
    d.rectangle((x, y, x + cell - 1, y + cell - 1), fill=(150, 146, 134))
    for q in range(0, cell, 64):
        for r in range(0, cell, 48):
            v = rand.randint(-12, 12)
            d.rectangle((x + r + 2, y + q + 2, x + r + 46, y + q + 62), fill=(168 + v, 162 + v, 148 + v))
    x, y = at("recess", 3, 3)
    d.rectangle((x, y, x + cell - 1, y + cell - 1), fill=(26, 24, 22))
    return maps, atlas, cells, boards


def jpeg(image, quality=86):
    stream = io.BytesIO()
    image.save(stream, "JPEG", quality=quality, optimize=False, progressive=False, subsampling=2)
    return stream.getvalue()


class Mesh:
    def __init__(self, slots):
        self.p, self.n, self.uv, self.idx = [], [], [], []
        self.slots = slots

    def face(self, points, tile, centre=None, inward=False, crop=0.0):
        """`crop` (T-4102): the face shows its cell from that fraction of the way down."""
        a, b, c = points[:3]
        u, v = [b[i] - a[i] for i in range(3)], [c[i] - a[i] for i in range(3)]
        normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
        length = math.sqrt(sum(t * t for t in normal))
        if length < 1e-9:
            return
        normal = [t / length for t in normal]
        reversed_face = False
        if centre is not None:
            mid = [sum(p[k] for p in points) / len(points) for k in range(3)]
            # T-3947-fronts: `inward` faces the centre: the underside of an eave or a soffit.
            if (sum(normal[k] * (mid[k] - centre[k]) for k in range(3)) < 0) != inward:
                points = list(reversed(points))
                normal = [-t for t in normal]
                reversed_face = True
        slot = self.slots[tile]
        col, row = slot[:2]
        gutter = .015
        if len(slot) == 3:
            # T-3947-fronts: a quarter cell (the far forms' composites): quadrant slot[2] of the cell.
            q = slot[2]
            cu, cv = col + (q % 2) * .5, row + (q // 2) * .5
            u0, v0, u1, v1 = (cu + gutter) / 8, (cv + gutter) / 8, (cu + .5 - gutter) / 8, (cv + .5 - gutter) / 8
        else:
            u0, v0, u1, v1 = (col + gutter) / 8, (row + gutter) / 8, (col + 1 - gutter) / 8, (row + 1 - gutter) / 8
        if crop:
            v0 += (v1 - v0) * crop
        coords = [(u0, v1), (u1, v1), (u1, v0), (u0, v0)]
        if len(points) == 3:
            coords = [(u0, v1), (u1, v1), ((u0 + u1) / 2, v0)]
        if reversed_face: coords = list(reversed(coords))
        base = len(self.p)
        for p, uv in zip(points, coords):
            self.p.append(p); self.n.append(normal); self.uv.append(uv)
        for i in range(1, len(points) - 1):
            self.idx.extend((base, base + i, base + i + 1))

    def box(self, x0, x1, y0, y1, z0, z1, tile, top=None, bottom=False, back=True, cap=True):
        """Four sides and a top; `bottom` adds the underside (a soffit, a sill's or a bracket's
        underside, seen from the walk below: T-3947-fronts); `back=False` leaves out the +Z
        face where it stands against a wall."""
        centre = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]
        for k, pts in enumerate(([(x0,y0,z0),(x1,y0,z0),(x1,y1,z0),(x0,y1,z0)],
                    [(x1,y0,z1),(x0,y0,z1),(x0,y1,z1),(x1,y1,z1)],
                    [(x0,y0,z1),(x0,y0,z0),(x0,y1,z0),(x0,y1,z1)],
                    [(x1,y0,z0),(x1,y0,z1),(x1,y1,z1),(x1,y1,z0)])):
            if k == 1 and not back:
                continue
            self.face(pts, tile, centre)
        if cap:
            self.face([(x0,y1,z0),(x1,y1,z0),(x1,y1,z1),(x0,y1,z1)], top or tile, centre)
        if bottom:
            self.face([(x0,y0,z0),(x1,y0,z0),(x1,y0,z1),(x0,y0,z1)], bottom if isinstance(bottom, str) else tile, centre)


def bracket(m, x, y0, y1, zf, out_top, out_bottom, half, tile):
    """T-3947-fronts: a scrolled cornice bracket as a tapered block: deep under the soffit,
    shallow at its foot, against the wall at z = zf (front -Z)."""
    zt, zb = zf - out_top, zf - out_bottom
    centre = (x, (y0 + y1) / 2, zf - out_bottom / 2)
    m.face([(x - half, y0, zb), (x + half, y0, zb), (x + half, y1, zt), (x - half, y1, zt)], tile, centre)
    for s in (-1, 1):
        xs = x + s * half
        m.face([(xs, y0, zf), (xs, y0, zb), (xs, y1, zt), (xs, y1, zf)], tile, centre)
    m.face([(x - half, y0, zf), (x + half, y0, zf), (x + half, y0, zb), (x - half, y0, zb)], tile, centre)


def cornice(m, t, w, d, h, fam, far, bays, ring=False):
    """T-3947-fronts: the front's crowning cornice as it reads from the walk below (the owner,
    2026-12-01: brackets floating under a thin rail, no cornice body). K10's parts (T-2316):
    a frieze band, scrolled brackets on the bays under a projecting corona with its soffit,
    and a moulded crown; every face that can be seen from below has its underside. The
    sides and back keep a plain coping. Reconstructed (L-1871-ground-storeys)."""
    # A frame store's is a boxed wooden cornice, painted with the house (the owner, 2026-12-01,
    # on the Kinzie Street frame stores: brown brackets under a detached rail).
    trim = f"{fam}_trim"
    zf = -d/2
    if far:
        m.box(-w/2-.12, w/2+.12, h-.1, h+.55, zf-.45, zf+.4, trim, "dark", bottom=True)
        return
    if ring:
        # Inside a detail ring city-fronts.js builds the front's own cornice over this one: the
        # stand-in keeps a corona and frieze that stay inside that cornice's envelope (its crown
        # from h - 0.12 to h + 0.22, 0.78 m out; its frieze 0.16 m out), so nothing pokes through.
        # The instance is scaled in depth by up to 2.2 (building depth over template depth), so
        # the corona projects 0.3 m here: at most 0.66 m once scaled.
        m.box(-w/2-.02, w/2+.02, h-.5, h-.1, zf-.03, zf+.3, trim, "dark", bottom=True, back=False)
        m.box(-w/2-.1, w/2+.1, h-.1, h+.2, zf-.3, zf+.4, trim, "dark", bottom=True, back=False)
        m.box(-w/2, w/2, h-.1, h+.18, zf+.4, d/2+.04, trim, "dark", bottom=True)
        m.box(-w/2+.28, w/2-.28, h+.13, h+.16, zf+.5, d/2-.28, "dark")
        return
    m.box(-w/2-.03, w/2+.03, h-.2, h+.42, zf-.06, zf+.3, trim, "dark", bottom=True)        # frieze
    m.box(-w/2-.2, w/2+.2, h+.42, h+.62, zf-.58, zf+.4, trim, trim, bottom=True, back=False)   # corona and soffit
    m.box(-w/2-.25, w/2+.25, h+.62, h+.74, zf-.66, zf+.4, trim, "dark", bottom=True, back=False)   # crown moulding
    n = bays
    for i in range(n + 1):
        x = -w/2 + .16 + (w - .32) * i / n
        bracket(m, x, h-.16, h+.42, zf-.06, .5, .14, .065, trim)
    m.box(-w/2, w/2, h-.1, h+.18, zf+.4, d/2+.04, trim, "dark", bottom=True)               # side and back coping
    m.box(-w/2+.28, w/2-.28, h+.13, h+.16, zf+.5, d/2-.28, "dark")


def hoist_beam(m, side, x, w, d, h, fam, top):
    """T-3947-fronts: a timber hoist beam over a hoist column's loading doors, with its block,
    on the front (side 0) or the back (side 1); `top` is the underside of the coping."""
    s = -1 if side == 0 else 1
    z0 = s * d/2
    z1 = z0 + s * 1.15
    y0, y1 = top - .34, top - .08
    m.box(x-.13, x+.13, y0, y1, min(z0, z1), max(z0, z1), "weathered_trim", "weathered_trim", bottom=True)
    zb = z0 + s * .98
    m.box(x-.09, x+.09, y0 - .38, y0, zb - .09, zb + .09, "dark", "dark", bottom="dark")


#: T-4102: the front gable window of a cottage of one and a half storeys (`gable_window`):
#: half its width, its face's foot and head over the eave, and how far it stands proud of the
#: gable, template metres (interiors/lib/exterior.mjs GABLE_WINDOW holds the same).
GABLE_WINDOW = {"half_w": .65, "y": (.35, 2.05), "out_m": .03}


#: The signboard fascia at the head of a one-storey shop's storefront: its foot and head below the
#: eave, template metres (renderers/web/js/city-signs-1871.js ONE_STOREY_FASCIA_M hangs the shop's
#: board on it).
ONE_STOREY_FASCIA = {"foot_m": .8, "head_m": .2}


# T-4388. Whitefield's Rush Street sheet, especially the masonry block at
# lower right, and Carbutt 188, behind the ships. The pilaster strips and
# raised ends belong to a type, not an identification of any of these lots.
WORKS_VIEWS = {"aic_198675_carbutt_river_from_rush_street_bridge",
               "loc_pga_08309_whitefield_rush_street_bridge_1861"}


def works_front(m, t, levels):
    """Give the brick works a raised roof edge and deep bays at the loading front."""
    w, d, h = t["width_m"], t["depth_m"], t["eave_m"]
    bays = t["front_bays"]
    bay = w / bays
    # The end walls rise above the low roof. The same silhouette on both
    # tiers keeps the skyline in place as a block changes distance.
    for x in (-w / 2 + .15, w / 2 - .15):
        m.box(x-.15, x+.15, h+.18, h+.69, -d/2, d/2, "brick_wall", "stone_trim")

    # Vertical brickwork catches the light along each pier. Keep the
    # entrance leaves clear (the broadest take .70 of their bay) and
    # stop under the existing corbel table. No new materials or draws.
    for i in range(bays + 1):
        x = -w / 2 + i * bay
        left = max(-w/2, x - .22)
        right = min(w/2, x + .22)
        m.box(left, right, .30, h-.50, -d/2-.15, -d/2, "brick_wall", back=False, cap=False)
        m.box(left, right, h-.78, h-.50, -d/2-.25, -d/2-.15,
              "brick_trim", bottom=True, back=False)
    # A projecting sill at each loft door, below the original hoist beam.
    # bay_kind counts from opposite ends on the two elevations.
    x = -w/2 + (bays//2 + .5) * bay
    for side, sign in ((0, -1), (1, 1)):
        for floor in range(1, t["storeys"]):
            if bay_kind(t, side, floor, bays//2, bays) != "hoist":
                continue
            cx, y = -sign * x, levels[floor]
            z0, z1 = sorted((sign*d/2, sign*(d/2+.34)))
            m.box(cx-.32*bay, cx+.32*bay, y-.16, y, z0, z1, "stone_trim", bottom=True)


def build_mesh(t, slots, far=False, ring=False):
    m = Mesh(slots)
    w, d, h, rise = (t[k] for k in ("width_m", "depth_m", "eave_m", "rise_m"))
    fam, roof = t["material"], t["roof"]
    # Facade subdivisions carry a standard glazed bay without stretching a
    # whole floor across a wall. Far tier shares the silhouette and a broad bay.
    # T-3947-fronts: storeys of their own heights (storey_bands) and each bay's cell by its
    # storey and its side (bay_kind): a shop or loading ground storey, varied upper windows,
    # a loading-door and hoist column at the back of every shop, warehouse and works.
    levels = storey_levels(t)
    base = levels[0]
    sides = [((-w/2,-d/2),(w/2,-d/2), t["front_bays"], True),
             ((w/2,d/2),(-w/2,d/2), t["front_bays"], False),
             ((-w/2,d/2),(-w/2,-d/2), t["side_bays"], False),
             ((w/2,-d/2),(w/2,d/2), t["side_bays"], False)]
    shopdoor = None
    hoists = set()
    works = roof == "flat" and (t.get("warehouse") or t.get("factory"))
    for side_index, (a, b, bays, front) in enumerate(sides):
        rows, cols = (1, 1) if far else (t["storeys"], bays)
        for floor in range(rows):
            for bay in range(cols):
                p = [a[k] + (b[k] - a[k]) * bay / cols for k in range(2)]
                q = [a[k] + (b[k] - a[k]) * (bay + 1) / cols for k in range(2)]
                y0, y1 = (0, h) if far else (levels[floor], levels[floor + 1])
                if far and works:
                    y1 += .69 if side_index >= 2 else .18
                kind = bay_kind(t, side_index, floor, bay, cols)
                # T-4102: a walked door shows its leaf to the door's head where the storey allows
                crop = door_crop(kind, y1 - y0) if not far and floor == 0 and kind in DOOR_CELL and not t.get("shop") else 0.0
                if kind == "hoist":
                    hoists.add(side_index)
                texture = f"{form_key(t)}_far_{'front' if side_index < 2 else 'side'}" if far else f"{fam}_{kind}"
                if not far and not ring and front and floor == 0 and kind == "door" and t.get("shop"):
                    # The shop door stands in a recessed entry under the storefront's cornice.
                    shopdoor = (p[0], q[0])
                    continue
                if not far and not ring and front and floor == 0 and kind == "shop":
                    # The shop's glass stands 0.15 m in, between the pilasters (below).
                    m.face([(p[0],y0,p[1]+.15),(q[0],y0,q[1]+.15),(q[0],y1,q[1]+.15),(p[0],y1,p[1]+.15)], texture, (0,h/2,0))
                    continue
                m.face([(p[0],y0,p[1]),(q[0],y0,q[1]),(q[0],y1,q[1]),(p[0],y1,p[1])], texture, (0,h/2,0), crop=crop)
    over = .23 if far else .34
    x0, x1, z0, z1 = -w/2-over, w/2+over, -d/2-over, d/2+over
    roof_tile = "shingle" if fam in ("timber", "weathered") else "slate"
    trim = "brick_trim" if fam in ("timber", "weathered") else f"{fam}_trim"
    coping = h - .1
    if roof == "flat" and (t.get("shop") or t["id"] == "brick_rowhouse"):
        cornice(m, t, w, d, h, fam, far, t["front_bays"], ring)
    elif far and works:
        # At distance the side walls themselves form the parapets. Fold the
        # narrow coping into the inside face, closing both ends with triangles.
        # Ten roof triangles instead of three overlapping boxes (32).
        low, high = h+.18, h+.69
        half, z = w/2-.30, d/2
        m.face([(-half,low,-z),(-half,low,z),(half,low,z),(half,low,-z)], "dark", (0,h,0))
        for sign in (-1, 1):
            outer, inner = sign*w/2, sign*half
            m.face([(outer,high,-z),(outer,high,z),(inner,low,z),(inner,low,-z)],
                   "stone_trim", (0,h,0), inward=True)
            for end in (-z, z):
                m.face([(outer,high,end),(outer,low,end),(inner,low,end)], "brick_wall", (0,h,0))
    elif roof == "flat":
        # A warehouse's or works' brick corbel table under a stone coping, with its underside.
        if not far:
            m.box(-w/2-.02, w/2+.02, h-.5, h-.2, -d/2-.14, d/2+.14, f"{fam}_wall", f"{fam}_wall", bottom=True)
        m.box(-w/2-.2, w/2+.2, h-.2, h+.18, -d/2-.2, d/2+.2, f"{fam}_trim", "dark", bottom=True)
        coping = h - .5
        if works:
            works_front(m, t, levels)
        if not far:
            m.box(-w/2+.28,w/2-.28,h+.18,h+.21,-d/2+.28,d/2-.28,"dark")
    elif roof == "gable":
        m.face([(x0,h,z0),(x0,h,z1),(0,h+rise,z1),(0,h+rise,z0)], roof_tile, (0,h,0))
        m.face([(x1,h,z1),(x1,h,z0),(0,h+rise,z0),(0,h+rise,z1)], roof_tile, (0,h,0))
        m.face([(-w/2,h,-d/2),(w/2,h,-d/2),(0,h+rise,-d/2)], f"{fam}_wall", (0,h,0))
        m.face([(w/2,h,d/2),(-w/2,h,d/2),(0,h+rise,d/2)], f"{fam}_wall", (0,h,0))
        if not far:
            # T-3947-fronts: the eaves' and verges' undersides, boarded, seen from the walk.
            m.face([(x0,h,z0),(x0,h,z1),(0,h+rise,z1),(0,h+rise,z0)], f"{fam}_trim", (0,h,0), inward=True)
            m.face([(x1,h,z1),(x1,h,z0),(0,h+rise,z0),(0,h+rise,z1)], f"{fam}_trim", (0,h,0), inward=True)
            if t.get("gable_window"):
                # T-4102: a cottage of one and a half storeys lights its half storey by a window
                # in the front gable (Commission on Chicago Landmarks, Claremont Cottage District
                # report, pp. 17-18), drawn as a dormer's face is, with a sill and a plain cap
                # (interiors/lib/exterior.mjs gableWindows).
                gx, (gy0, gy1), gz = GABLE_WINDOW["half_w"], GABLE_WINDOW["y"], -d/2 - GABLE_WINDOW["out_m"]
                m.face([(-gx,h+gy0,gz),(gx,h+gy0,gz),(gx,h+gy1,gz),(-gx,h+gy1,gz)], f"{fam}_window", (0,h,0))
                m.box(-gx-.1, gx+.1, h+gy0-.08, h+gy0, -d/2-.12, -d/2, trim, trim, bottom=True, back=False)
                m.box(-gx-.08, gx+.08, h+gy1, h+gy1+.08, -d/2-.1, -d/2, trim, trim, bottom=True, back=False)
    elif roof == "hip":
        r0, r1 = z0 + min(w/2, d/2), z1 - min(w/2, d/2)
        planes = ([(x0,h,z0),(x1,h,z0),(0,h+rise,r0)], [(x1,h,z1),(x0,h,z1),(0,h+rise,r1)],
                  [(x0,h,z1),(x0,h,z0),(0,h+rise,r0),(0,h+rise,r1)], [(x1,h,z0),(x1,h,z1),(0,h+rise,r1),(0,h+rise,r0)])
        for pl in planes:
            m.face(pl, roof_tile, (0,h,0))
        if not far:
            for pl in planes:
                m.face(pl, f"{fam}_trim", (0,h,0), inward=True)
    elif roof == "mansard":
        inset = min(1.3,w*.2)
        bottom=[(x0,h,z0),(x1,h,z0),(x1,h,z1),(x0,h,z1)]
        top=[(x0+inset,h+rise,z0+inset),(x1-inset,h+rise,z0+inset),(x1-inset,h+rise,z1-inset),(x0+inset,h+rise,z1-inset)]
        for i in range(4): m.face([bottom[i],bottom[(i+1)%4],top[(i+1)%4],top[i]],roof_tile,(0,h,0))
        m.face(top,"dark",(0,h,0))
        if not far:
            # its cornice at the slope's foot, with the soffit under it
            m.box(x0-.06, x1+.06, h-.3, h, z0-.06, z1+.06, trim, "dark", bottom=True)
            for x in (-w*.25,w*.25):
                m.box(x-.55,x+.55,h+.45,h+1.9,z0+.12,z0+.85,f"{fam}_window", "slate")
    if not far:
        # A stone plinth and cornice are physical silhouette/shadow lines.
        m.box(-w/2-.04,w/2+.04,0,.30,-d/2-.04,d/2+.04,f"{fam}_trim")
        if base > .30:
            # T-4102: the foundation wall from the plinth to the principal floor, dressed stone
            m.box(-w/2-.02,w/2+.02,.30,base,-d/2-.02,d/2+.02,"stone_trim")
        cw=.7 if not t.get("factory") else 1.4
        cx, cz=w*.29,d*.19
        ch=h+rise*.7+(1.2 if not t.get("factory") else 11)
        m.box(cx-cw/2,cx+cw/2,h-.1,ch,cz-cw/2,cz+cw/2,"brick_wall","dark")
        m.box(cx-cw*.62,cx+cw*.62,ch-.17,ch+.02,cz-cw*.62,cz+cw*.62,"brick_trim","dark",bottom=True)
        if t.get("shop") and ring:
            # In a detail ring city-fronts.js draws the storefront, its cornice and its fascia
            # sign 0.3 m out; a stand-in cornice, scaled in depth by up to 2.2, would cover them,
            # so the stand-in keeps only its step.
            m.box(-w/2,w/2,0,.16,-d/2-.42,-d/2,"stone_trim",back=False)
        elif t.get("shop"):
            # T-3947-fronts: the storefront. Cast-iron (or, on a frame store, boarded) pilasters
            # at the bays, its own cornice over the glass, and the door in a recessed entry.
            yg = levels[1]
            one = t["storeys"] == 1
            foot = yg - ONE_STOREY_FASCIA["foot_m"] if one else yg - .4
            bw = w / t["front_bays"]
            for i in range(t["front_bays"] + 1):
                x = -w/2 + bw * i
                m.box(max(-w/2, x-.17), min(w/2, x+.17), .3, foot, -d/2-.02, -d/2+.15, trim, trim, back=False, cap=False)
            if one:
                # Kevin, 2026-12-25 (A. L. Katz, 255 Lake: "this building here looks pretty bogus"):
                # a shop of one storey is its storefront, so its glass and door run up to the eave.
                # It was cut off at half the wall, which left a rail across the glass, a door a
                # metre high and, over it, the door bay open to the street behind. The storefront's
                # head is a flat signboard fascia under the front's own cornice.
                head = yg - ONE_STOREY_FASCIA["head_m"]
                m.box(-w/2, w/2, foot, head, -d/2-.04, -d/2+.15, trim, "dark", bottom=True, back=False)
                m.box(-w/2-.02, w/2+.02, foot-.06, foot, -d/2-.12, -d/2+.15, trim, trim, bottom=True, back=False)
                if roof != "flat":
                    # under a gable, which has no cornice of its own, the fascia keeps a small one
                    m.box(-w/2-.04, w/2+.04, head, yg, -d/2-.22, -d/2+.15, trim, "dark", bottom=True, back=False)
            else:
                m.box(-w/2-.04, w/2+.04, yg-.42, yg-.1, -d/2-.24, -d/2+.15, trim, "dark", bottom=True, back=False)
                m.box(-w/2-.06, w/2+.06, yg-.1, yg, -d/2-.28, -d/2, trim, "dark", bottom=True, back=False)
            if shopdoor:
                xa, xb = sorted(shopdoor)
                xa, xb = xa + .17, xb - .17
                zr, yt = -d/2 + .55, yg - .4
                c = ((xa + xb) / 2, yt / 2, zr + 5)
                m.face([(xa,0,zr),(xb,0,zr),(xb,yt,zr),(xa,yt,zr)], f"{fam}_door", c)
                m.face([(xa,0,-d/2),(xa,0,zr),(xa,yt,zr),(xa,yt,-d/2)], trim, ((xa+xb)/2, yt/2, (zr-d/2)/2), inward=True)
                m.face([(xb,0,zr),(xb,0,-d/2),(xb,yt,-d/2),(xb,yt,zr)], trim, ((xa+xb)/2, yt/2, (zr-d/2)/2), inward=True)
                m.face([(xa,yt,-d/2),(xb,yt,-d/2),(xb,yt,zr),(xa,yt,zr)], trim, ((xa+xb)/2, 0, (zr-d/2)/2), inward=True)
                m.face([(xa,.005,-d/2),(xb,.005,-d/2),(xb,.005,zr),(xa,.005,zr)], "stone_trim", ((xa+xb)/2, 3, (zr-d/2)/2), inward=True)
            # A stone step at the shop door, on the walk side of the front.
            m.box(-w/2,w/2,0,.16,-d/2-.42,-d/2,"stone_trim",back=False)
        if fam in ("brick", "stone") and not ring and (t.get("shop") or t.get("warehouse") or t["id"] == "brick_rowhouse"):
            # T-3947-fronts: string courses at the upper floors, front only (sill and belt).
            for k in range(2, t["storeys"]):
                y = levels[k]
                m.box(-w/2, w/2, y-.08, y+.1, -d/2-.09, -d/2, f"{fam}_trim", f"{fam}_trim", bottom=True, back=False)
        for side in sorted(hoists):
            bw = w / t["front_bays"]
            x = (-w/2 + (t["front_bays"] // 2 + .5) * bw) * (1 if side == 0 else -1)
            hoist_beam(m, side, x, w, d, h, fam, coping)
        entrance(m, t, w, d, h, fam)
    elif t.get("factory"):
        # Factory stacks are skyline forms, retained in the distant tier.
        cx,cz=w*.29,d*.19
        m.box(cx-.7,cx+.7,h-.1,h+rise*.7+11,cz-.7,cz+.7,"brick_wall","dark")
    return m


def entrance(m, t, w, d, h, fam):
    """T-3686: every house has its way in: steps to the door, a stoop or a porch.

    Sizes are K07's (T-2303): risers about 0.17 m (n = round(floor / 0.17)),
    treads 0.30 m, a principal floor 0.8-1.8 m up for a raised masonry house,
    and a timber porch of a boarded deck, square posts and a flat roof. The
    1835 frame houses' plain plank steps stand at a frame cottage's door.
    """
    if t.get("shop") or t.get("warehouse") or t.get("factory"):
        return
    floor = landing(t)
    risers = max(2, round(floor/.17)); rise = floor/risers
    stair_w = 1.5 if t["id"] in ("brick_rowhouse", "brick_mansard", "villa_hip") else 1.3
    trim = "stone_trim" if fam in ("brick", "stone") else f"{fam}_trim"
    # T-4627: the owner's walk (2026-12-24, finding 71-09) found a frame house's steps "untextured
    # grey": they wore the wall's own painted trim. A frame house's steps and porch floor are
    # plank, left bare to the weather and trodden grey (the kit's weathered boards); the posts
    # and the porch's cornice keep their paint.
    plank = "weathered_trim" if fam == "timber" else trim
    porch = t["id"] in ("timber_house", "timber_hip", "timber_cottage")
    land = 1.9 if porch else 1.1
    if porch:
        pw = min(w*.62, 5.2)
        m.box(-pw/2,pw/2,0,floor,-d/2-land,-d/2,plank)
        for x in (-pw/2+.2, pw/2-.2):
            m.box(x-.08,x+.08,floor,floor+2.5,-d/2-land+.12,-d/2-land+.28,f"{fam}_trim")
        m.box(-pw/2-.18,pw/2+.18,floor+2.5,floor+2.66,-d/2-land-.18,-d/2,"dark")
    else:
        m.box(-stair_w/2-.3,stair_w/2+.3,0,floor,-d/2-land,-d/2,plank)
    # Equal risers down to grade, each a tread wider than the one above.
    for i in range(1, risers):
        top = floor - i*rise
        m.box(-stair_w/2,stair_w/2,0,top,-d/2-land-.3*i,-d/2-land-.3*(i-1),plank)
    # T-4102: the back door opens off the principal floor too, onto plain steps to the yard:
    # a landing 0.9 m deep and the same risers, 1.1 m wide, on the back wall's middle bay.
    bw = w / t["front_bays"]
    x = -(-w/2 + (t["front_bays"] // 2 + .5) * bw)
    steps = plank
    m.box(x-.55,x+.55,0,floor,d/2,d/2+.9,steps)
    for i in range(1, risers):
        top = floor - i*rise
        m.box(x-.55,x+.55,0,top,d/2+.9+.3*(i-1),d/2+.9+.3*i,steps)


# Integrate after Mesh and before glb(). These generic early-autumn silhouettes
# are reconstructed context, not identified species, measured trees or phenology.
# Atlas tile names needed: bark, foliage_green, foliage_ochre.

def build_tree_mesh(t, slots, far=False):
    """Original portable deciduous tree: 96 near / 28 far triangles.

    t: id, form ('round'|'oval'|'spreading'), height_m, crown_r_m,
    trunk_r_m. All numbers are metres. Base at (0,0,0), +Y up.
    Every face will receive the shared kit's reconstructed _CONFIDENCE=1.
    """
    m = Mesh(slots)
    height = float(t["height_m"])
    radius = float(t["crown_r_m"])
    trunk = float(t.get("trunk_r_m", .22))
    form = t.get("form", "round")

    def cross(a, b):
        return (a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0])

    def unit(a):
        d = math.sqrt(sum(v*v for v in a)) or 1
        return tuple(v/d for v in a)

    def branch(a, b, r0, r1, sides):
        axis = unit(tuple(b[k]-a[k] for k in range(3)))
        ref = (1,0,0) if abs(axis[0]) < .9 else (0,0,1)
        u = unit(cross(axis, ref))
        v = cross(axis, u)
        rings = []
        for centre, r in ((a,r0),(b,r1)):
            rings.append([tuple(centre[k]+r*(u[k]*math.cos(i*2*math.pi/sides)+v[k]*math.sin(i*2*math.pi/sides)) for k in range(3)) for i in range(sides)])
        centre = tuple((a[k]+b[k])/2 for k in range(3))
        for i in range(sides):
            j=(i+1)%sides
            m.face([rings[0][i],rings[0][j],rings[1][j],rings[1][i]], "bark", centre)

    # Twenty triangles, no transparency, no hidden interior or leaf-card sorting.
    # Axis-normalising the icosahedron puts extrema exactly at centre +/- radii.
    phi=(1+math.sqrt(5))/2
    vertices=[(-1,phi,0),(1,phi,0),(-1,-phi,0),(1,-phi,0),
              (0,-1,phi),(0,1,phi),(0,-1,-phi),(0,1,-phi),
              (phi,0,-1),(phi,0,1),(-phi,0,-1),(-phi,0,1)]
    faces=[(0,11,5),(0,5,1),(0,1,7),(0,7,10),(0,10,11),
           (1,5,9),(5,11,4),(11,10,2),(10,7,6),(7,1,8),
           (3,9,4),(3,4,2),(3,2,6),(3,6,8),(3,8,9),
           (4,9,5),(2,4,11),(6,2,10),(8,6,7),(9,8,1)]

    def crown(centre, radii, index):
        points=[tuple(centre[k]+p[k]*radii[k]/phi for k in range(3)) for p in vertices]
        for face_index, face in enumerate(faces):
            # Sparse ochre is a reconstructed early-autumn variation, not a
            # species identification or an assertion about 8 October's weather.
            tile="foliage_ochre" if (face_index+index*3)%11 == 0 else "foliage_green"
            first=len(m.p)
            m.face([points[k] for k in face], tile, centre)
            # Smooth crown normals retain the low-cost portable silhouette
            # without making every triangular lobe a separate flat plane.
            for i in range(first,len(m.p)):
                n=tuple((m.p[i][k]-centre[k])/(radii[k]*radii[k]) for k in range(3))
                m.n[i]=unit(n)

    if form == "oval":
        centre=(0,.64*height,0); radii=(.82*radius,.36*height,.78*radius)
        lobes=[((-.35*radius,.52*height,.10*radius),(.65*radius,.23*height,.68*radius)),
               ((.35*radius,.57*height,-.10*radius),(.65*radius,.26*height,.68*radius))]
    elif form == "spreading":
        centre=(0,.72*height,0); radii=(radius,.28*height,.82*radius)
        lobes=[((-.39*radius,.60*height,.18*radius),(.61*radius,.23*height,.72*radius)),
               ((.39*radius,.62*height,-.18*radius),(.61*radius,.24*height,.72*radius))]
    else:
        centre=(0,.67*height,0); radii=(radius,.33*height,.88*radius)
        lobes=[((-.35*radius,.55*height,.16*radius),(.65*radius,.25*height,.70*radius)),
               ((.35*radius,.59*height,-.16*radius),(.65*radius,.27*height,.70*radius))]

    branch((0,0,0),(0,.65*height,0),trunk,trunk*.42,4 if far else 6)
    crown(centre,radii,0)
    if not far:
        for index,(position,extent) in enumerate(lobes,1):
            crown(position,extent,index)
        for end in ((-.48*radius,.57*height,.10*radius),
                    (.48*radius,.61*height,-.10*radius),
                    (.08*radius,.68*height,.46*radius)):
            branch((0,.29*height,0),end,trunk*.55,trunk*.12,4)
    return m



def glb(recipe):
    maps, slots = make_atlas(recipe)
    blob = bytearray(); views=[]; accessors=[]; meshes=[]; nodes=[]
    def view(data, target=None):
        while len(blob)%4: blob.append(0)
        off=len(blob); blob.extend(data)
        entry={"buffer":0,"byteOffset":off,"byteLength":len(data)}
        if target: entry["target"]=target
        views.append(entry); return len(views)-1
    def accessor(values, width, kind="f", bounds=False):
        flat=[v for row in values for v in row] if width>1 else values
        packed=struct.pack("<"+kind*len(flat),*flat)
        item={"bufferView":view(packed,34963 if kind=="I" else 34962),"componentType":5125 if kind=="I" else 5126,"count":len(values),"type":{1:"SCALAR",2:"VEC2",3:"VEC3"}[width]}
        if bounds:
            item["min"]=[min(row[k] for row in values) for k in range(width)]
            item["max"]=[max(row[k] for row in values) for k in range(width)]
        accessors.append(item); return len(accessors)-1
    stats=[]; vegetation=[]
    def emit(t):
        record={k:v for k,v in t.items() if k!="variants"}; record["nodes"]={}; record["triangles"]={}
        is_tree="form" in t
        if is_tree:
            record.update(width_m=2*t["crown_r_m"],depth_m=2*t["crown_r_m"],eave_m=t["height_m"],vegetation=True)
        key=t["id"] if is_tree else form_key(t)
        # T-3947-fronts: a shop form's `ring` node is its stand-in inside a detail ring.
        for tier in ("near","far")+(("ring",) if t.get("shop") else ()):
            m=build_tree_mesh(t,slots,tier=="far") if is_tree else build_mesh(t,slots,tier=="far",tier=="ring")
            attrs={"POSITION":accessor(m.p,3,bounds=True),"NORMAL":accessor(m.n,3),"TEXCOORD_0":accessor(m.uv,2),"_CONFIDENCE":accessor([1.0]*len(m.p),1)}
            meshes.append({"name":f"{key}__{tier}","primitives":[{"attributes":attrs,"indices":accessor(m.idx,1,"I"),"material":0}]})
            nodes.append({"name":f"{key}__{tier}","mesh":len(meshes)-1,"extras":{"context_template":t["id"],**({"variant":t["variant"]} if t.get("variant") else {}),"tier":tier,"confidence":"reconstructed","scene_year":1871}})
            record["nodes"][tier]=nodes[-1]["name"]; record["triangles"][tier]=len(m.idx)//3
        return record
    for t in recipe["templates"]+recipe.get("vegetation",[]):
        record=emit(t)
        # T-4102: a template's size variants, each with its own nodes, ride in its record.
        if t.get("variants"):
            record["variants"]=[emit(variant_form(t,v)) for v in t["variants"]]
        (vegetation if "form" in t else stats).append(record)
    images=[{"bufferView":view(data),"mimeType":"image/jpeg","name":name} for data,name in zip(maps,("facade_basecolor","facade_normal","facade_orm"))]
    textures=[{"sampler":0,"source":i} for i in range(3)]
    materials=[{"name":"city_context_1871_atlas","pbrMetallicRoughness":{"baseColorTexture":{"index":0},"metallicRoughnessTexture":{"index":2},"metallicFactor":0,"roughnessFactor":1},"normalTexture":{"index":1,"scale":.8},"occlusionTexture":{"index":2,"strength":.28}}]
    # T-3686: the detail ring's wall and parts materials ride in the kit as one
    # small node, so they load with it and share its provenance stamp.
    walls,parts,cells,boards=make_fronts()
    def texture(image,name,sampler):
        images.append({"bufferView":view(jpeg(image)),"mimeType":"image/jpeg","name":name})
        textures.append({"sampler":sampler,"source":len(images)-1}); return len(textures)-1
    fronts={"materials":{},"cells":cells,"boards":boards,"atlas_cells":4}
    atlas=Image.open(io.BytesIO(maps[0])).convert("RGB")
    def mean(image):
        return ImageStat.Stat(image.resize((64,64),Image.Resampling.BOX)).mean
    linear=lambda c:((c/255+.055)/1.055)**2.4
    rows={"brick":0,"stone":2,"painted":2,"clapboard":1}
    primitives=[]
    for name,(base,normal,span) in walls.items():
        materials.append({"name":f"fronts_{name}","pbrMetallicRoughness":{"baseColorTexture":{"index":texture(base,f"fronts_{name}_basecolor",1)},"metallicFactor":0,"roughnessFactor":.92},"normalTexture":{"index":texture(normal,f"fronts_{name}_normal",1),"scale":.8}})
        cell=atlas.size[0]//8
        target=mean(atlas.crop((0,rows[name]*cell,cell,rows[name]*cell+cell)));own=mean(base)
        fronts["materials"][name]={"material":materials[-1]["name"],"span_m":span,"atlas_row":rows[name],"match":[round(linear(a)/linear(b),3) for a,b in zip(target,own)]}
    materials.append({"name":"fronts_parts","pbrMetallicRoughness":{"baseColorTexture":{"index":texture(parts,"fronts_parts_basecolor",0)},"metallicFactor":0,"roughnessFactor":.8}})
    fronts["materials"]["parts"]={"material":"fronts_parts"}
    for index in range(1,len(materials)):
        tri=[[0,0,0],[.01,0,0],[0,.01,0]]
        primitives.append({"attributes":{"POSITION":accessor(tri,3,bounds=True),"NORMAL":accessor([[0,0,1]]*3,3),"TEXCOORD_0":accessor([[0,0],[1,0],[0,1]],2),"_CONFIDENCE":accessor([1.0]*3,1)},"indices":accessor([0,1,2],1,"I"),"material":index})
    meshes.append({"name":"fronts__materials","primitives":primitives})
    nodes.append({"name":"fronts__materials","mesh":len(meshes)-1,"extras":{"context_template":"fronts","tier":"detail","confidence":"reconstructed","scene_year":1871}})
    fronts["node"]="fronts__materials"
    document={"asset":{"version":"2.0","generator":"city_context_emit.py","extras":{"confidence":"reconstructed","source_limit":recipe["source_limit"],"license":recipe["license"]}},"scene":0,"scenes":[{"nodes":list(range(len(nodes)))}],"nodes":nodes,"meshes":meshes,"materials":materials,"textures":textures,"samplers":[{"magFilter":9729,"minFilter":9987,"wrapS":33071,"wrapT":33071},{"magFilter":9729,"minFilter":9987,"wrapS":10497,"wrapT":10497}],"images":images,"accessors":accessors,"bufferViews":views,"buffers":[{"byteLength":len(blob)}]}
    encoded=json.dumps(document,separators=(",",":"),ensure_ascii=False).encode()
    encoded+=b" "*((-len(encoded))%4); blob.extend(b"\0"*((-len(blob))%4))
    output=struct.pack("<III",0x46546c67,2,12+8+len(encoded)+8+len(blob))+struct.pack("<II",len(encoded),0x4e4f534a)+encoded+struct.pack("<II",len(blob),0x004e4942)+blob
    return output,stats,vegetation,fronts


def main():
    ap=argparse.ArgumentParser(description=__doc__); ap.add_argument("--check",action="store_true"); args=ap.parse_args()
    recipe=json.loads(RECIPE.read_text())
    records = {}
    citation_ids = sorted(set(recipe.get("citation_sources", recipe["sources"])) | set(recipe["sources"]) | WORKS_VIEWS)
    for source_id in citation_ids:
        source=ROOT/"data/sources"/f"{source_id}.json"
        if not source.exists():
            raise SystemExit(f"Unregistered source: {source_id}")
        record=json.loads(source.read_text())
        records[source_id] = record
        if record.get("rights_status") in ("restricted","check_required"):
            raise SystemExit(f"Source not cleared for generated geometry: {source_id}")
    input_files = [RECIPE, Path(__file__), ROOT/"tools/compile_scene.py", ROOT/"tools/tiers.py", ROOT/"data/source.schema.json"] + [ROOT/"data/sources"/f"{sid}.json" for sid in citation_ids] + [ROOT/f"{stem}_{map}.jpg" for stem,_ in FRONT_WALLS.values() for map in ("basecolor","normal_gl")] + [ROOT/FRONT_TRIM] + sorted(p for p in PHOTO.glob("*/*.jpg") if p.parent.name != "detail")
    input_hash = digest(canonical({p.relative_to(ROOT).as_posix(): digest(p.read_bytes()) for p in input_files}))
    data,templates,vegetation,fronts=glb(recipe)
    definition={"schema":"chicago-city-context-kit-v1","generated_by":"generators/city_context_emit.py","recipe":"context/1871/kit-recipe.json","glb":"context/1871/kit.glb","confidence":"reconstructed","sources":recipe["sources"],"source_limit":recipe["source_limit"],"license":recipe["license"],"coordinates":recipe["coordinates"],"input_sha256":input_hash,"citations":cite(citation_ids,records),"asset_sha256":digest(data),"asset_bytes":len(data),"templates":templates,"vegetation":vegetation,"vegetation_note":recipe.get("vegetation_note"),"fronts":fronts}
    outputs={FOLDER/"kit.glb":data,FOLDER/"kit.json":canonical(definition)}
    for path,contents in outputs.items():
        if args.check:
            if not path.exists() or path.read_bytes()!=contents: raise SystemExit(f"Stale generated context kit: {path.relative_to(ROOT)}")
        else: path.write_bytes(contents)
    print(f"1871 context kit: {len(templates)} forms, {len(data):,} bytes; deterministic {'check passed' if args.check else 'build complete'}")


if __name__ == "__main__":
    main()
