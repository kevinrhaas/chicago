#!/usr/bin/env python3
"""Procedural maps for the interior material library (T-4115).

    python3 tools/interior_procedural.py ID [--out DIR]   preview one material's three maps

The interior material library (interiors/materials/library.json, T-4063) takes its surfaces
from CC0 photo-scans. The window glass and the dressing kit's materials (T-4074: wool, cotton,
linen, coir, rush, painted canvas, sacking, printed paper, brass, earthenware, porcelain,
leather, tinplate, willow, straw, slate, a mirror's silvered plate, bottle glass, foliage) have
no CC0 scan the repository already uses or records, and no large pack is brought in for them, so
each is painted here instead, by a recipe of its own: deterministic numpy, seeded per material,
no third-party photograph or image embedded, sampled or traced (the terms of
assets/textures/camp_1812_pbr/, whose generator is the precedent). tools/interior_materials.py
--generate writes the masters these recipes paint; its --check holds them to their albedo
ranges like any scan.

Every map tiles: each noise is band-limited white noise filtered in the frequency domain of
the tile itself, and every weave, stripe and course repeats a whole number of times across it.
The recipes give each material's look, not evidence of 1871: every one is `reconstructed`.

A recipe answers three fields at the master's base-colour size: the base colour in LINEAR
light (H x W x 3), a height (H x W, in units of the tile, which tools/interior_materials.py
turns into an OpenGL +Y normal) and a roughness (H x W, 0 to 1).
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
from PIL import Image

#: The generator's own version: a change to any recipe's arithmetic is a new version.
VERSION = 1


# ---------------------------------------------------------------- tileable fields


def band_noise(px: int, rng: np.random.Generator, lo: float, hi: float, aniso: tuple[float, float] = (1.0, 1.0)) -> np.ndarray:
    """Periodic noise whose features repeat lo..hi times across the tile (zero mean, unit sd).

    `aniso` stretches the frequencies along (u, v): (1, 0.1) gives streaks running along v."""
    f = np.fft.fftfreq(px) * px
    fu, fv = np.meshgrid(f, f)
    r = np.hypot(fu * aniso[0], fv * aniso[1])
    mask = (r >= lo) & (r <= hi)
    spec = np.fft.fft2(rng.standard_normal((px, px))) * mask
    a = np.real(np.fft.ifft2(spec))
    s = a.std()
    return (a - a.mean()) / (s if s > 0 else 1.0)


def coords(px: int) -> tuple[np.ndarray, np.ndarray]:
    """u across and v up the tile, 0..1, the first image row the top of the tile."""
    t = (np.arange(px) + 0.5) / px
    u, v = np.meshgrid(t, 1.0 - t)
    return u, v


def weave(px: int, nu: int, nv: int, rng: np.random.Generator, twill: int = 1, gap: float = 0.15,
          slub: float = 0.15) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """A woven cloth: (height, which thread is on top (1 warp, 0 weft), slub variation).

    nu warp threads across the tile (running along v), nv weft threads up it (along u); a plain
    weave with twill=1, a 2/2 twill with twill=2. Each thread is a rounded ridge; `gap` darkens
    the open space between threads; slubs thicken threads along their length."""
    u, v = coords(px)
    cu, cv = u * nu, v * nv
    iu, iv = np.floor(cu).astype(int), np.floor(cv).astype(int)
    fu, fv = cu - iu, cv - iv
    warp_top = ((iu + iv) % (2 * twill)) < twill
    # each thread's own thickness along its run (a slub), drawn per thread index
    tw = rng.normal(0, slub, nu)[iu] + slub * band_noise(px, rng, 2, 24, (1.0, 0.15)) * 0.5
    tf = rng.normal(0, slub, nv)[iv] + slub * band_noise(px, rng, 2, 24, (0.15, 1.0)) * 0.5
    ridge_w = np.cos(np.pi * (fu - 0.5)) ** 0.6 * (1 + tw)
    ridge_f = np.cos(np.pi * (fv - 0.5)) ** 0.6 * (1 + tf)
    # the thread on top crests; under it the crossing thread dips
    h = np.where(warp_top, 0.6 + 0.4 * ridge_w * (0.75 + 0.25 * np.sin(np.pi * fv)),
                 0.6 + 0.4 * ridge_f * (0.75 + 0.25 * np.sin(np.pi * fu)))
    edge = np.minimum(np.where(warp_top, ridge_w, ridge_f), 1.0)
    h = h - gap * (1 - edge) ** 3
    return h, warp_top.astype(float), np.where(warp_top, tw, tf)


def lift(rgb, k: np.ndarray) -> np.ndarray:
    """A linear colour modulated texel by texel: rgb x (1 + k), never negative."""
    return np.clip(np.asarray(rgb, float)[None, None, :] * (1.0 + k)[..., None], 0.0, None)


def mix(a, b, t: np.ndarray) -> np.ndarray:
    a, b = np.broadcast_to(np.asarray(a, float), t.shape + (3,)), np.broadcast_to(np.asarray(b, float), t.shape + (3,))
    return a * (1 - t[..., None]) + b * t[..., None]


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def cells(px: int, n: int, rng: np.random.Generator) -> tuple[np.ndarray, np.ndarray]:
    """Periodic Worley cells: (distance to the nearest seed in cell units, the seed's index)."""
    seeds = rng.random((n, 2))
    u, v = coords(px)
    best = np.full((px, px), np.inf)
    idx = np.zeros((px, px), int)
    for i, (su, sv) in enumerate(seeds):
        du = np.abs(u - su); du = np.minimum(du, 1 - du)
        dv = np.abs(v - sv); dv = np.minimum(dv, 1 - dv)
        d = np.hypot(du, dv)
        near = d < best
        best = np.where(near, d, best)
        idx = np.where(near, i, idx)
    return best * np.sqrt(n), idx


# ---------------------------------------------------------------- recipes
# Each returns (base colour linear H x W x 3, height H x W, roughness H x W).


def r_glass(px, rng):
    # crown and cylinder glass of the period: a faint green tint, long gentle waves drawn into the
    # sheet as it was flattened, and the odd seed (a small bubble); cleaner at the middle of a pane
    u, v = coords(px)
    waves = band_noise(px, rng, 1, 6, (0.25, 1.0)) * 1.0 + band_noise(px, rng, 6, 18, (0.3, 1.0)) * 0.25
    seeds_d, _ = cells(px, 40, rng)
    seed = np.exp(-(seeds_d / 0.035) ** 2)
    h = 0.6 * waves / 6 + 0.15 * seed
    film = band_noise(px, rng, 2, 10)
    base = lift([0.74, 0.82, 0.77], 0.015 * film - 0.02 * seed)
    rough = np.clip(0.05 + 0.02 * smooth(film, 0.6, 1.6) + 0.04 * seed, 0, 1)
    return base, h, rough


def r_linen(px, rng):
    # unbleached holland: a close plain weave of flax with its slubs, buff
    h, top, sl = weave(px, 160, 160, rng, gap=0.25, slub=0.18)
    tone = 0.10 * sl + 0.035 * band_noise(px, rng, 2, 12)
    base = lift([0.55, 0.47, 0.33], tone + 0.12 * (h - 0.8))
    rough = np.clip(0.82 + 0.06 * (1 - h), 0, 1)
    return base, h * 0.15, rough


def r_cotton_muslin(px, rng):
    h, top, sl = weave(px, 180, 170, rng, gap=0.45, slub=0.08)
    base = lift([0.72, 0.70, 0.64], 0.06 * sl + 0.10 * (h - 0.8) + 0.02 * band_noise(px, rng, 2, 10))
    rough = np.clip(0.86 + 0.05 * (1 - h), 0, 1)
    return base, h * 0.10, rough


def r_wool_ingrain(px, rng):
    # ingrain (Kidderminster) carpet: a flat two-ply weave in a geometric repeat, madder red,
    # green and buff, worn a little dull
    u, v = coords(px)
    a, b = (u * 2) % 1.0, (v * 2) % 1.0
    diamond = np.abs(a - 0.5) + np.abs(b - 0.5)
    ring = (np.abs(diamond - 0.33) < 0.06)
    centre = diamond < 0.12
    border = (np.minimum(np.minimum(a, 1 - a), np.minimum(b, 1 - b)) < 0.045)
    red, green, buff = [0.24, 0.035, 0.03], [0.05, 0.09, 0.045], [0.34, 0.24, 0.12]
    col = np.broadcast_to(np.asarray(red), (px, px, 3)).copy()
    col = np.where((ring | border)[..., None], np.asarray(green), col)
    col = np.where(centre[..., None], np.asarray(buff), col)
    h, top, sl = weave(px, 240, 240, rng, gap=0.3, slub=0.12)
    k = 0.15 * (h - 0.8) + 0.07 * sl + 0.08 * band_noise(px, rng, 3, 30)
    base = col * np.clip(1 + k, 0, None)[..., None]
    rough = np.clip(0.9 + 0.05 * (1 - h), 0, 1)
    return base, h * 0.12, rough


def r_wool_blanket(px, rng):
    # a coarse grey-brown blanket in a 2/2 twill, fulled and fuzzy
    h, top, sl = weave(px, 110, 110, rng, twill=2, gap=0.2, slub=0.2)
    fuzz = band_noise(px, rng, 30, 180)
    base = lift([0.20, 0.16, 0.12], 0.12 * sl + 0.10 * (h - 0.8) + 0.06 * fuzz + 0.05 * band_noise(px, rng, 1, 5))
    rough = np.clip(0.93 + 0.03 * fuzz, 0, 1)
    return base, h * 0.10 + 0.01 * fuzz, rough


def r_wool_broadcloth(px, rng):
    # coat cloth: a dark navy wool fulled until its weave is felted over, a fine nap
    nap = band_noise(px, rng, 40, 220)
    base = lift([0.034, 0.036, 0.052], 0.08 * nap + 0.06 * band_noise(px, rng, 2, 12))
    h = 0.02 * nap
    rough = np.clip(0.85 + 0.04 * nap, 0, 1)
    return base, h, rough


def r_cotton_rag(px, rng):
    # a rag carpet: weft of torn cotton strips in faded colours, beaten close on a plain warp
    u, v = coords(px)
    nrows = 48
    row = np.floor(v * nrows).astype(int)
    palette = np.array([[0.30, 0.10, 0.07], [0.10, 0.13, 0.22], [0.36, 0.30, 0.18], [0.12, 0.18, 0.10],
                        [0.40, 0.36, 0.30], [0.22, 0.12, 0.16], [0.08, 0.08, 0.09]])
    pick = rng.integers(0, len(palette), nrows)
    # strips change colour in runs, as a rag ball is wound
    for i in range(1, nrows):
        if rng.random() < 0.55:
            pick[i] = pick[i - 1]
    col = palette[pick][row]
    h, top, sl = weave(px, 64, nrows, rng, gap=0.35, slub=0.3)
    k = 0.2 * (h - 0.8) + 0.12 * sl + 0.1 * band_noise(px, rng, 20, 120, (1.0, 0.3))
    base = col * np.clip(1 + k, 0, None)[..., None]
    rough = np.clip(0.9 + 0.04 * (1 - h), 0, 1)
    return base, h * 0.2, rough


def r_coir(px, rng):
    # a coir door mat: stiff coconut fibre in close tufts, brown, scuffed paler where trodden
    tufts = band_noise(px, rng, 30, 60)
    fibre = band_noise(px, rng, 60, 200, (1.0, 0.25)) + band_noise(px, rng, 60, 200, (0.25, 1.0))
    h = 0.5 + 0.25 * tufts + 0.15 * fibre
    base = lift([0.21, 0.12, 0.055], np.clip(0.12 * fibre + 0.10 * tufts + 0.06 * band_noise(px, rng, 1, 4), -0.6, None))
    rough = np.clip(0.95 - 0.02 * fibre, 0, 1)
    return base, h * 0.25, rough


def r_rush(px, rng):
    # rush matting: plaited strips of dried rush about 25 mm wide, laid on the bias
    u, v = coords(px)
    n = 24
    a, b = (u + v) * n, (u - v) * n
    ia, ib = np.floor(a).astype(int), np.floor(b).astype(int)
    over = (ia + ib) % 2 == 0
    fa, fb = a - ia, b - ib
    ridge = np.where(over, np.sin(np.pi * fa), np.sin(np.pi * fb)) ** 0.5
    stalks = np.where(over, band_noise(px, rng, 40, 160, (0.2, 1.0)), band_noise(px, rng, 40, 160, (1.0, 0.2)))
    h = 0.5 + 0.4 * ridge + 0.05 * stalks
    base = lift([0.33, 0.30, 0.15], 0.25 * (ridge - 0.7) + 0.1 * stalks + 0.08 * band_noise(px, rng, 2, 10))
    rough = np.clip(0.78 + 0.08 * (1 - ridge), 0, 1)
    return base, h * 0.2, rough


def r_painted_canvas(px, rng):
    # a painted floorcloth: canvas laid in oil colour in a squared pattern, varnished, worn
    u, v = coords(px)
    n = 4
    iu, iv = np.floor(u * n).astype(int), np.floor(v * n).astype(int)
    fu, fv = u * n - iu, v * n - iv
    square = (iu + iv) % 2 == 0
    diamond = np.abs(fu - 0.5) + np.abs(fv - 0.5) < 0.3
    ochre, umber, green = [0.42, 0.28, 0.10], [0.10, 0.06, 0.035], [0.10, 0.14, 0.08]
    col = np.where(square[..., None], np.asarray(ochre), np.asarray(umber))
    col = np.where((diamond & ~square)[..., None], np.asarray(green), col)
    cloth, _, _ = weave(px, 200, 200, rng, gap=0.1, slub=0.05)
    wear = smooth(band_noise(px, rng, 2, 14), 1.0, 2.2)
    base = col * np.clip(1 + 0.05 * (cloth - 0.8) + 0.06 * band_noise(px, rng, 4, 30), 0, None)[..., None]
    base = base * (1 - 0.35 * wear[..., None]) + np.asarray([0.30, 0.26, 0.20]) * (0.35 * wear[..., None])
    rough = np.clip(0.35 + 0.35 * wear + 0.05 * band_noise(px, rng, 20, 80), 0, 1)
    return base, cloth * 0.03, rough


def r_hemp_sacking(px, rng):
    # gunny sacking: a coarse open plain weave of hemp or jute, hairy, its gaps dark
    h, top, sl = weave(px, 90, 80, rng, gap=0.7, slub=0.3)
    hair = band_noise(px, rng, 60, 240)
    base = lift([0.36, 0.26, 0.14], 0.25 * (h - 0.8) + 0.12 * sl + 0.07 * hair)
    rough = np.clip(0.93 + 0.03 * hair, 0, 1)
    return base, h * 0.25, rough


def r_paper_print(px, rng):
    # printed paper as it is seen across a room: a toned rag-paper ground with columns of type
    # (dashes, never letters) and a ruled engraving block; foxed a little
    u, v = coords(px)
    lines = 40
    lv = v * lines
    il = np.floor(lv).astype(int)
    fl = lv - il
    words = band_noise(px, rng, 60, 160, (1.0, 0.0001)) > -0.2
    word_row = np.roll(words, 0, axis=0)
    line_ink = (fl > 0.3) & (fl < 0.7) & word_row & (np.abs((u * 2) % 1.0 - 0.5) < 0.44)
    block = (u > 0.08) & (u < 0.46) & (v > 0.12) & (v < 0.45)
    hatch = block & (np.sin(2 * np.pi * (u * 160 + v * 40)) > 0.3)
    ink = (line_ink & ~block) | hatch
    fox = smooth(band_noise(px, rng, 3, 20), 1.6, 2.6)
    ground = lift([0.62, 0.56, 0.43], 0.04 * band_noise(px, rng, 2, 30) - 0.25 * fox)
    base = np.where(ink[..., None], np.asarray([0.035, 0.032, 0.03]), ground)
    rough = np.clip(0.8 - 0.1 * ink + 0.03 * band_noise(px, rng, 20, 80), 0, 1)
    return base, 0.01 * band_noise(px, rng, 30, 120), rough


def r_brass(px, rng):
    # brass: a yellow metal, polished where it is handled and dulled with tarnish elsewhere
    tarnish = smooth(band_noise(px, rng, 1, 8), -0.2, 1.4)
    scratch = band_noise(px, rng, 80, 300, (1.0, 0.05))
    base = lift([0.80, 0.62, 0.30], -0.30 * tarnish + 0.03 * scratch)
    rough = np.clip(0.22 + 0.25 * tarnish + 0.05 * scratch, 0, 1)
    return base, 0.004 * scratch, rough


def r_earthenware(px, rng):
    # cream-coloured earthenware (yellow ware), its glaze crazed and its body speckled
    edges = band_noise(px, rng, 20, 60)
    crack = np.abs(edges) < 0.05
    speck = band_noise(px, rng, 150, 300) > 2.6
    base = lift([0.62, 0.49, 0.29], 0.04 * band_noise(px, rng, 2, 12) - 0.12 * crack - 0.4 * speck)
    rough = np.clip(0.14 + 0.04 * band_noise(px, rng, 4, 20) + 0.2 * crack, 0, 1)
    return base, 0.01 * band_noise(px, rng, 2, 10) - 0.01 * crack, rough


def r_porcelain(px, rng):
    # white glazed porcelain or ironstone: smooth, faintly blue-white, a little uneven in the glaze
    base = lift([0.77, 0.78, 0.78], 0.02 * band_noise(px, rng, 2, 12))
    rough = np.clip(0.08 + 0.02 * band_noise(px, rng, 4, 24), 0, 1)
    return base, 0.006 * band_noise(px, rng, 2, 10), rough


def r_leather(px, rng):
    # brown harness or binding leather: a pebbled grain, darker in its creases, worn paler at edges
    d, _ = cells(px, 900, rng)
    grain = 1 - np.minimum(d, 1)
    base = lift([0.12, 0.062, 0.032], 0.2 * (grain - 0.5) + 0.15 * band_noise(px, rng, 1, 6))
    rough = np.clip(0.55 - 0.15 * grain + 0.05 * band_noise(px, rng, 4, 20), 0, 1)
    return base, 0.08 * grain, rough


def r_tinplate(px, rng):
    # tinplate: sheet iron dipped in tin, bright grey with its spangle and the scratches of use
    d, idx = cells(px, 160, rng)
    spangle = (idx % 5) / 4.0 - 0.5
    scratch = band_noise(px, rng, 80, 300, (1.0, 0.04))
    base = lift([0.62, 0.62, 0.60], 0.06 * spangle + 0.03 * scratch - 0.1 * smooth(band_noise(px, rng, 1, 6), 1.0, 2.4))
    rough = np.clip(0.28 + 0.08 * spangle + 0.06 * scratch, 0, 1)
    return base, 0.003 * scratch, rough


def r_willow(px, rng):
    # a willow basket: peeled rods woven over and under stakes, buff
    u, v = coords(px)
    stakes, rows = 16, 24
    cu, cv = u * stakes, v * rows
    iu, iv = np.floor(cu).astype(int), np.floor(cv).astype(int)
    fu, fv = cu - iu, cv - iv
    over = (iu + iv) % 2 == 0
    rod = np.sin(np.pi * fv) ** 0.5
    bend = np.where(over, 1.0, 0.75) * rod
    h = 0.4 + 0.6 * bend * (0.85 + 0.15 * np.cos(np.pi * (fu - 0.5)))
    rods = band_noise(px, rng, 40, 200, (1.0, 0.1))
    base = lift([0.40, 0.29, 0.15], 0.35 * (h - 0.8) + 0.08 * rods + 0.06 * band_noise(px, rng, 2, 10))
    rough = np.clip(0.7 + 0.1 * (1 - h), 0, 1)
    return base, h * 0.3, rough


def r_straw(px, rng):
    # straw and broom corn: stalks laid along their length, golden, some green and some grey
    stalks = band_noise(px, rng, 60, 260, (1.0, 0.04))
    clumps = band_noise(px, rng, 3, 20, (1.0, 0.2))
    base = lift([0.50, 0.40, 0.17], 0.18 * stalks + 0.12 * clumps)
    rough = np.clip(0.75 - 0.05 * stalks, 0, 1)
    return base, 0.5 + 0.3 * stalks * 0.25, rough


def r_slate(px, rng):
    # a writing slate: the dark grey face of a split and smoothed slate, its fine grain and
    # the faint grey of old writing rubbed out
    grain = band_noise(px, rng, 60, 300, (1.0, 0.3))
    ghost = smooth(band_noise(px, rng, 6, 30), 0.8, 2.0)
    base = lift([0.046, 0.049, 0.054], 0.05 * grain + 0.35 * ghost)
    rough = np.clip(0.6 + 0.05 * grain - 0.1 * ghost, 0, 1)
    return base, 0.004 * grain, rough


def r_mirror_glass(px, rng):
    # a looking glass's plate as its silvering shows: bright, with a little foxing at random
    fox = smooth(band_noise(px, rng, 4, 30), 1.8, 3.0)
    base = lift([0.90, 0.90, 0.88], -0.25 * fox)
    rough = np.clip(0.03 + 0.2 * fox, 0, 1)
    return base, 0.002 * band_noise(px, rng, 1, 6), rough


def r_bottle_glass(px, rng):
    # green bottle glass: blown thick, its tint deep, its surface rippled from the mould
    ripple = band_noise(px, rng, 2, 12, (0.3, 1.0))
    base = lift([0.10, 0.22, 0.08], 0.08 * ripple)
    rough = np.clip(0.05 + 0.02 * band_noise(px, rng, 4, 24), 0, 1)
    return base, 0.08 * ripple, rough


def r_foliage(px, rng):
    # a potted plant's leaves seen together: overlapping leaf shapes, darker where they shade
    d, idx = cells(px, 70, rng)
    leaf = 1 - np.minimum(d, 1)
    shade = (idx % 7) / 6.0
    vein = band_noise(px, rng, 60, 200)
    base = mix([0.03, 0.065, 0.02], [0.09, 0.15, 0.04], np.clip(0.5 * shade + 0.5 * leaf, 0, 1))
    base = base * np.clip(1 + 0.05 * vein, 0, None)[..., None]
    rough = np.clip(0.5 + 0.1 * (1 - leaf), 0, 1)
    return base, 0.3 * leaf, rough


RECIPES = {
    'glass': r_glass, 'linen': r_linen, 'cotton_muslin': r_cotton_muslin, 'wool_ingrain': r_wool_ingrain,
    'wool_blanket': r_wool_blanket, 'wool_broadcloth': r_wool_broadcloth, 'cotton_rag': r_cotton_rag,
    'coir': r_coir, 'rush': r_rush, 'painted_canvas': r_painted_canvas, 'hemp_sacking': r_hemp_sacking,
    'paper_print': r_paper_print, 'brass': r_brass, 'earthenware': r_earthenware, 'porcelain': r_porcelain,
    'leather': r_leather, 'tinplate': r_tinplate, 'willow': r_willow, 'straw': r_straw, 'slate': r_slate,
    'mirror_glass': r_mirror_glass, 'bottle_glass': r_bottle_glass, 'foliage': r_foliage,
}


# ---------------------------------------------------------------- maps


def linear_to_srgb8(lin: np.ndarray) -> np.ndarray:
    lin = np.clip(lin, 0.0, 1.0)
    s = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - 0.055)
    return np.clip(np.rint(s * 255), 0, 255).astype(np.uint8)


def normal_from_height(h: np.ndarray, strength: float) -> np.ndarray:
    """An OpenGL (+Y up the tile) tangent-space normal from a periodic height, as RGB8: the
    slope is the height's change from one texel to the next times `strength`."""
    # periodic central differences; rows run down the tile, so up the tile is minus a row
    du = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5
    dv = (np.roll(h, 1, axis=0) - np.roll(h, -1, axis=0)) * 0.5
    n = np.stack([-du * strength, -dv * strength, np.ones_like(h)], axis=-1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return np.clip(np.rint((n * 0.5 + 0.5) * 255), 0, 255).astype(np.uint8)


def paint(mid: str, seed: int, px: dict, strength: float) -> dict:
    """The three maps of one recipe as PIL images at the given sizes (base colour, normal, roughness)."""
    if mid not in RECIPES:
        raise KeyError(f'no recipe {mid!r}; one of {", ".join(sorted(RECIPES))}')
    rng = np.random.default_rng(seed)
    n = px['basecolor']
    base, h, rough = RECIPES[mid](n, rng)
    out = {'basecolor': Image.fromarray(linear_to_srgb8(base), 'RGB'),
           'normal_gl': Image.fromarray(normal_from_height(np.asarray(h, float), strength), 'RGB'),
           'roughness': Image.fromarray(np.clip(np.rint(np.asarray(rough) * 255), 0, 255).astype(np.uint8), 'L')}
    for k, im in out.items():
        if im.size != (px[k], px[k]):
            out[k] = im.resize((px[k], px[k]), Image.Resampling.LANCZOS)
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('id')
    ap.add_argument('--seed', type=int, default=4115)
    ap.add_argument('--px', type=int, default=512)
    ap.add_argument('--strength', type=float, default=1.0)
    ap.add_argument('--out', type=Path, default=Path('/tmp'))
    a = ap.parse_args()
    maps = paint(a.id, a.seed, {'basecolor': a.px, 'normal_gl': a.px, 'roughness': a.px}, a.strength)
    for k, im in maps.items():
        p = a.out / f'{a.id}_{k}.png'
        im.save(p)
        print(p)


if __name__ == '__main__':
    sys.exit(main())
