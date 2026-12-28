#!/usr/bin/env python3
"""
Write the runtime library sheets as KTX2 (Basis Universal), next to their sources.

    python3 tools/ktx2_sheets.py            # convert every sheet below
    python3 tools/ktx2_sheets.py --check    # the gate: every sheet's .ktx2 present, a KTX2,
                                            # its web map's size, a full mip chain; no orphans
    python3 tools/ktx2_sheets.py --list     # what it would write
    python3 tools/ktx2_sheets.py --rows     # decode each sheet and say which row it starts
                                            # on (needs `ktx`, so not in check.sh; T-2593)
    python3 tools/ktx2_sheets.py --only walls/   # only the sheets under one directory
    python3 tools/ktx2_sheets.py --self-test # the pinned fetch waits out a 504 (T-3501)

WHY (T-2551, split to T-2582): a WebP/PNG/JPEG sheet is decoded on the CPU and uploaded as
uncompressed RGBA8, four bytes a texel plus a third for mips. A Basis Universal KTX2 is
transcoded in a worker to the GPU's own block format (ASTC/ETC2 on phones, BC7/BC1 on
desktop), half a byte to a byte a texel, uploaded with no decode and kept compressed in GPU
memory. The renderer half is `renderers/web/js/ktx2.js`.

THE CODECS (the ticket's rule): basecolour is colour, and ETC1S (BasisLZ) is small and
good enough for it; normal and ORM maps are data, where ETC1S's shared endpoints smear the
vectors, so they are UASTC with RDO and Zstandard supercompression. Every sheet carries a
full mip chain generated with WRAP sampling, because every one of these tiles.

THE SOURCE is the lossless master PNG the library generator wrote, resampled to the web
derivative's size where the two differ, so the KTX2 is never a re-encode of a lossy JPEG.

THE TOOL is KTX-Software 4.3.2, the same release `.github/workflows/chicago-4d-bake.yml`
installs (approved by the owner 2026-08-14, docs/RENDERING.md §8 decision 5). It is fetched
from the Khronos release, verified against the sha256 below, and unpacked with `dpkg -x`
into a cache — no sudo, nothing installed system-wide. A `ktx` already on PATH reporting
v4.3.2 is used as it stands.

THE DROP-IN SHEETS (roof-relief, street-grid, ground-strip; T-2582) are their master
re-encoded. THE DERIVED SHEETS are maps the renderer used to compute from decoded pixels,
which a compressed texture cannot feed, so the KTX2 is the derived map itself, computed
here from the masters by the same recipe as the page's packer. T-2583 owns them, in
pieces: the wall relief's `orl` and its normal are T-2588 (`wall_sheets` below); the
frontage timber is T-2589 (`frontage_sheets` below); the signboard grain (T-2590) is a
derived WebP tile written by `tools/web_textures.py`, since signage paints it into an atlas
canvas and never uploads it.

ROWS (T-2588). three uploads a KTX2 with its first row at v = 0, and it cannot flip a
compressed texture; an image texture goes up `flipY`, its top row at v = 1. So a KTX2
written straight from a PNG is the image mirrored along v — measured in Chromium on a
two-band test sheet, the band at the top of the PNG came back at the bottom. The derived
wall sheets are therefore written BOTTOM ROW FIRST (`rows='bottom'`), which puts every
texel where the flipY'd WebP beside it puts it, as `relief-pack.js` does for the
DataTexture it replaces. Since T-2593 EVERY sheet is written bottom row first, the
drop-ins included: T-2582 shipped them top first, so on the KTX2 path the roofs' shingle
relief, the 1904 streets and the shore's muck and sand lay mirrored along v against their WebPs (the roof
band read 29-30 dB between `?ktx2=0` and KTX2 where the walls read 50-51), and a mirrored
`normal_gl` is lit from the wrong side along v as well.

A DERIVED SHEET CARRIES A STATEMENT (`<id>_orl.json`): the mean roughness the shader
divides by, which the page used to sum from the pixels it no longer reads, and the sha256
of each master it was packed from, so `--check` refuses a sheet whose master moved.

WHAT A RENDERER READ FROM PIXELS IS DERIVED HERE (T-2590). The ground strip's sand used
to stay an image because `ground-strip.js` drew it into a canvas for one number, its mean
linear Rec. 709 luminance, which normalises the sand's grain in the shader. That number
is now written beside the sheet as `<id>_basecolor.luma.json` (LUMA below), from the
lossless master, and the sheet ships as KTX2 like the muck. `--check` recomputes it and
refuses a sidecar that has drifted from its master, so the two cannot disagree silently.

THE FRONTAGE TIMBER (T-2589). `frontage.js` binds the board face's `normal_gl` and `orm`
and a GRAIN map: each texel's linear luminance over the basecolor's mean, pulled toward 1
by GRAIN_STRENGTH and stored under GRAIN_HEADROOM, grey in RGB. It used to be packed on the
CPU at every boot (relief-pack.js `packGrain`); `grain_master` writes the same map here
from the lossless basecolor, reading both constants out of frontage.js so the two can
never drift. The normal is the wall's own sheet (one file, both layers bind it); the orm
and the grain are written bottom row first like the wall's, and are ETC1S at the colour
setting: measured on these maps, the grey grain reads 45.5 dB against its master and the
ORM 37.7/39.3 dB (AO/roughness), at 89 KB and 56 KB where UASTC wrote 388 KB and 374 KB.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
ASSETS = ROOT / 'assets' / 'textures'

KTX_VERSION = '4.3.2'
KTX_DEB = f'KTX-Software-{KTX_VERSION}-Linux-x86_64.deb'
KTX_URL = f'https://github.com/KhronosGroup/KTX-Software/releases/download/v{KTX_VERSION}/{KTX_DEB}'
KTX_SHA256 = 'fa0670f157b77bc67e2da00fb4825a2df69a1a0ed12058626c9852dd23b90f07'
CACHE = Path(os.environ.get('KTX_CACHE') or Path.home() / '.cache' / 'chicago-4d' / f'ktx-{KTX_VERSION}')

# Colour: ETC1S. Data: UASTC level 2, RDO over a 32 KB dictionary, Zstandard 18.
# Measured on the shingle ORM (T-2582): ETC1S reads 28-32 dB per channel against the
# master, UASTC 41 dB and up; the 32 KB dictionary is 3 % smaller than the default 4 KB
# and no worse, and raising the RDO lambda past 1 saved under 1 % for 2-3 dB lost.
ETC1S = ['--encode', 'basis-lz', '--clevel', '2', '--qlevel', '160']
UASTC = ['--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-d', '32768', '--zstd', '18']
# The wall's packed `orl` is the one data map on ETC1S, at its top quality (T-2588). It
# carries no vector — AO, a roughness and a luminance ratio, each read as a scalar — so
# the shared endpoints that smear a normal cost it only amplitude. Measured against the
# packed master, per channel R/G/B: clapboard 37.6/40.6/37.9 dB, hewn log 36.8/36.7/35.5
# dB, about 1.5 % of full scale RMS, against 47/52/46 and 45/52/44 on UASTC. UASTC would
# ship 1.193 MB for the pair where ETC1S ships 0.253 MB, and every 1835 visit fetches them
# (docs/SITE-BUDGET.md § 4c): on UASTC the walls cost the boot +0.556 MB over the six
# WebPs they replace, against 0.142 MB of room; on ETC1S they save it 0.385 MB.
ETC1S_DATA = ['--encode', 'basis-lz', '--clevel', '4', '--qlevel', '255']


# Sheets another generator writes with this file's `ktx` and codecs (see check()).
OTHER_WRITERS = tuple(ASSETS / 'trees' / f'{m}.ktx2' for m in ('leaf_atlas', 'bark_basecolor', 'bark_normal'))
# The interior material library's arrays and trim sheet (T-4063), written by
# tools/interior_materials.py with this file's `ktx` and codecs; its --check holds them.
INTERIOR_SHEETS = tuple(ASSETS / 'interiors_cc0' / f'interiors_{n}.ktx2' for n in (
    'basecolor_array', 'normal_array', 'roughness_array', 'trim_basecolor', 'trim_normal', 'trim_roughness',
    # T-4115: the dressing group's arrays
    'dressing_basecolor_array', 'dressing_normal_array', 'dressing_roughness_array'))
OTHER_WRITERS += INTERIOR_SHEETS

# wall-relief.js SUBSTRATES (T-2588): the normal as it stands, and the packed `orl`.
# roof-relief.js's shingle (T-3041) takes the same pair by the same recipe: its riven
# shingles each carry their own tone, which only an albedo ratio can show.
WALL_SUBSTRATES = ('walls/clapboard_board_face', 'walls/hewn_log_face', 'roofs/wood_shingles_weathered',
                   'masonry/chicago_clay_brick_lime_mortar', 'masonry/cat_and_clay_chimney')


def wall_sheets():
    """(directory, id, map, web file, rows) for the wall relief's two maps a substrate.

    `web` is the `.webp` the canvas path loads in its place, which fixes the size."""
    out = []
    for d in WALL_SUBSTRATES:
        sid = d.split('/')[-1]
        here = ASSETS / 'chicago_1835_pbr' / d
        out.append((here, sid, 'normal_gl', f'{sid}_normal_gl.webp', 'bottom'))
        out.append((here, sid, 'orl', f'{sid}_orm.webp', 'bottom'))
    return out


# frontage.js (T-2589): the board face's orm, and the grain derived from its basecolor,
# which is sized against the basecolor's WebP. Its normal is the wall's sheet above.
FRONTAGE_FACE = 'clapboard_board_face'
FRONTAGE_ETC1S = {(FRONTAGE_FACE, 'orm'), (FRONTAGE_FACE, 'grain')}
FRONTAGE_JS = ROOT / 'renderers' / 'web' / 'js' / 'frontage.js'


def frontage_sheets():
    """(directory, id, map, web file, rows) for the frontage timber's own two maps."""
    d = ASSETS / 'chicago_1835_pbr' / 'walls' / FRONTAGE_FACE
    return [(d, FRONTAGE_FACE, 'orm', f'{FRONTAGE_FACE}_orm.webp', 'bottom'),
            (d, FRONTAGE_FACE, 'grain', f'{FRONTAGE_FACE}_basecolor.webp', 'bottom')]


def sheets():
    """(directory, id, map, web file, rows) for every sheet the renderer loads by URL."""
    # Bottom row first, like every derived sheet: see ROWS in the header (T-2593).
    return [(*t, 'bottom') for t in drop_in_sheets()] + wall_sheets() + frontage_sheets()


def drop_in_sheets():
    """(directory, id, map, web file) for every drop-in sheet the renderer loads by URL."""
    out = []
    # roof-relief.js COVERINGS: normal_gl + orm, each beside a `.webp`. The shingle is a
    # wall-style pair since T-3041 (WALL_SUBSTRATES above).
    for d in ('roofs/roof_boards_weathered',):
        sid = d.split('/')[-1]
        for m in ('normal_gl', 'orm'):
            out.append((ASSETS / 'chicago_1835_pbr' / d, sid, m, f'{sid}_{m}.webp'))
    # ground-strip.js SUBSTRATES: basecolour only. The sand's mean luma, which the strip
    # once read from its pixels, comes from its LUMA sidecar (T-2590).
    for sid in ('wet_prairie_muck', 'lake_michigan_dune_sand'):
        out.append((ASSETS / 'chicago_1835_pbr' / 'ground' / sid, sid, 'basecolor', f'{sid}_basecolor.png'))
    # street-grid.js: every material any street_surfaces file names, its `web` maps.
    seen = set()
    for f in sorted((ROOT / 'data' / 'street_surfaces').glob('*.json')):
        for m in (json.loads(f.read_text()).get('materials') or {}).values():
            if m['texture'] in seen:
                continue
            seen.add(m['texture'])
            d = ASSETS / 'prairie_1904_pbr' / m['texture']
            sheet = json.loads((d / 'material.json').read_text())
            for k in ('basecolor', 'normal_gl', 'orm'):
                out.append((d, sheet['id'], k, sheet['web'][k]))
    # The same library's yard grounds (T-3488), which no street names: publish.sh ships
    # every material of the library with its three KTX2s, so each carries them too.
    lib = ASSETS / 'prairie_1904_pbr'
    for sheet in json.loads((lib / 'manifest.json').read_text())['materials']:
        if sheet['group'] != 'yard' or sheet['id'] in {p.name for p in map(Path, seen)}:
            continue
        d = lib / sheet['group'] / sheet['id']
        for k in ('basecolor', 'normal_gl', 'orm'):
            out.append((d, sheet['id'], k, sheet['web'][k]))
    # camp-surfaces.js CAMP_COVERINGS (T-3342): the 1812 camp's three coverings, their `web` maps.
    # T-3401: and the haystacks' three hay sheets (HAY_COVERINGS).
    for sid in ('cattail_mat', 'elm_bark', 'bough_thatch', 'hay_stack', 'hay_weathered', 'hay_cut'):
        d = ASSETS / 'camp_1812_pbr' / sid
        sheet = json.loads((d / 'material.json').read_text())
        for k in ('basecolor', 'normal_gl', 'orm'):
            out.append((d, sheet['id'], k, sheet['web'][k]))
    # yard.js's woodpiles (T-3474): one atlas of six wood cells, its `web` maps.
    d = ASSETS / 'yard_wood_pbr' / 'woodpile_atlas'
    sheet = json.loads((d / 'material.json').read_text())
    for k in ('basecolor', 'normal_gl', 'orm'):
        out.append((d, sheet['id'], k, sheet['web'][k]))
    return out


# The sheets whose mean linear luma a renderer needs and can no longer read from a
# compressed texture: ground-strip.js's sand (`uSandLuma`, T-2590).
LUMA = (ASSETS / 'chicago_1835_pbr' / 'ground' / 'lake_michigan_dune_sand', 'lake_michigan_dune_sand')


def srgb_to_linear(u8: int) -> float:
    v = u8 / 255
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def mean_linear_luma(png: Path) -> float:
    """Mean linear Rec. 709 luminance over every texel of the master, exactly: the mean is
    linear in each channel, so it is read from the channel histograms, with no sampling."""
    im = Image.open(png).convert('RGB')
    n = im.size[0] * im.size[1]
    lut = [srgb_to_linear(v) for v in range(256)]
    hist = im.histogram()
    return sum(w * sum(c * lut[v] for v, c in enumerate(hist[256 * k:256 * (k + 1)]))
               for k, w in enumerate((0.2126, 0.7152, 0.0722))) / n


def luma_sidecar(d: Path, sid: str):
    return d / f'{sid}_basecolor.luma.json'


def luma_record(d: Path, sid: str) -> dict:
    src = d / f'{sid}_basecolor.png'
    return {'mean_linear_luma': round(mean_linear_luma(src), 6),
            'from': src.name,
            'method': 'mean linear Rec. 709 luminance over every texel of the lossless master '
                      '(tools/ktx2_sheets.py, T-2590); ground-strip.js divides the sand\'s sampled '
                      'luma by it to normalise the grain'}


# T-3501. The release asset is served from github.com, which answers a 504 now and then:
# PR #1873's content build (run 42469167608) failed three times on 2026-11-08, 09:57,
# 10:06 and 10:21Z, each on a 504 for this .deb, once in the workflow's install step
# (which warns and goes on) and again here, where a single urlopen FATALed on the first
# textured mesh with nothing wrong in the diff. So a transient answer (a 5xx, 408, 429,
# a dropped connection, a timeout) is retried with a widening wait, about seven minutes
# in all; any other 4xx is the URL being wrong and fails at once, and so does a file
# whose sha256 is not the pin. The download lands in a `.part` beside the cache and is
# renamed only once it hashes right, so a half-written .deb can never be mistaken for
# a cached one. The workflow keeps the verified .deb in actions/cache at KTX_CACHE, the
# same directory as here, so a build normally never reaches github.com for it at all.
FETCH_WAITS = (5, 15, 30, 60, 120, 240)  # seconds before each retry, after the first try
FETCH_TIMEOUT = 120                      # seconds of silence a single try may sit through


def transient(e: BaseException) -> bool:
    """Is this failure one a later try can get past?"""
    if isinstance(e, urllib.error.HTTPError):
        return e.code >= 500 or e.code in (408, 429)
    return isinstance(e, (urllib.error.URLError, TimeoutError, ConnectionError, OSError))


def fetch_pinned(url: str, dest: Path, sha256: str, waits=FETCH_WAITS, timeout=FETCH_TIMEOUT,
                 sleep=time.sleep) -> None:
    """Download `url` to `dest` and verify it against `sha256`, retrying transient failures."""
    part = dest.with_name(dest.name + '.part')
    for n, wait in enumerate((0, *waits), 1):
        if wait:
            print(f'  retrying in {wait} s (try {n} of {len(waits) + 1})', file=sys.stderr)
            sleep(wait)
        try:
            with urllib.request.urlopen(url, timeout=timeout) as r, open(part, 'wb') as w:
                shutil.copyfileobj(r, w)
        except Exception as e:  # noqa: BLE001 - sorted by transient() below
            part.unlink(missing_ok=True)
            if not transient(e) or n == len(waits) + 1:
                sys.exit(f'{dest.name}: could not fetch {url} after {n} tr{"y" if n == 1 else "ies"}: {e}')
            print(f'  {url}: {e}', file=sys.stderr)
            continue
        got = hashlib.sha256(part.read_bytes()).hexdigest()
        if got != sha256:
            part.unlink()
            sys.exit(f'{dest.name}: sha256 {got} is not the pinned {sha256}')
        part.replace(dest)
        return


def ktx_binary():
    """A runnable `ktx` 4.3.2 and the environment to run it in."""
    on_path = shutil.which('ktx')
    if on_path:
        r = subprocess.run([on_path, '--version'], capture_output=True, text=True)
        if f'v{KTX_VERSION}' in (r.stdout + r.stderr):
            return on_path, dict(os.environ)
    exe = CACHE / 'usr' / 'bin' / 'ktx'
    if not exe.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        deb = CACHE / KTX_DEB
        if not deb.exists():
            print(f'fetching {KTX_URL}', file=sys.stderr)
            fetch_pinned(KTX_URL, deb, KTX_SHA256)
        got = hashlib.sha256(deb.read_bytes()).hexdigest()
        if got != KTX_SHA256:
            deb.unlink()
            sys.exit(f'{KTX_DEB}: sha256 {got} is not the pinned {KTX_SHA256}')
        subprocess.run(['dpkg', '-x', str(deb), str(CACHE)], check=True)
    env = dict(os.environ)
    env['LD_LIBRARY_PATH'] = f"{CACHE / 'usr' / 'lib'}:{env.get('LD_LIBRARY_PATH', '')}"
    return str(exe), env


def sized(d: Path, sid: str, m: str, web: str) -> Image.Image:
    """The lossless master at the web derivative's size, as 8-bit RGB."""
    web_im = Image.open(d / web)
    src = d / f'{sid}_{m}.png'
    im = Image.open(src if src.exists() else d / web).convert('RGB')
    if im.size != web_im.size:
        im = im.resize(web_im.size, Image.LANCZOS)
    return im


# sRGB code value -> linear, the table relief-pack.js builds.
SRGB_LINEAR = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
               for c in (i / 255 for i in range(256))]


def pack_orl(d: Path, sid: str, web: str):
    """relief-pack.js `packOrl`, from the masters: R = AO, G = roughness (the orm's own),
    B = 0.5 * L / mean(L), L the basecolor's linear luminance. Returns the image (canvas
    order, top row first) and the mean roughness over 0..1, as `packOrl` returns it."""
    orm = sized(d, sid, 'orm', web)
    col = sized(d, sid, 'basecolor', web)
    lin = SRGB_LINEAR
    px = col.tobytes()
    lum = [0.2126 * lin[px[i]] + 0.7152 * lin[px[i + 1]] + 0.0722 * lin[px[i + 2]]
           for i in range(0, len(px), 3)]
    mean = max(sum(lum) / len(lum), 1e-6)
    ratio = Image.new('L', col.size)
    ratio.putdata([max(0, min(255, round(255 * min(1.0, 0.5 * v / mean)))) for v in lum])
    r, g, _ = orm.split()
    rough = sum(g.tobytes()) / (g.size[0] * g.size[1]) / 255
    return Image.merge('RGB', (r, g, ratio)), max(rough, 1e-3)


def frontage_constant(name: str) -> float:
    """GRAIN_STRENGTH or GRAIN_HEADROOM, read from frontage.js, the one place it is set."""
    hit = re.search(rf'^const {name} = ([0-9.]+);', FRONTAGE_JS.read_text(), re.M)
    if not hit:
        sys.exit(f'{FRONTAGE_JS.relative_to(ROOT)}: no `const {name} = <number>;` to read')
    return float(hit.group(1))


def grain_master(base: Image.Image) -> Image.Image:
    """relief-pack.js `packGrain`, texel for texel, in image row order (T-2589)."""
    strength, headroom = frontage_constant('GRAIN_STRENGTH'), frontage_constant('GRAIN_HEADROOM')
    lin = SRGB_LINEAR
    px = base.convert('RGB').tobytes()
    lum = [0.2126 * lin[px[i]] + 0.7152 * lin[px[i + 1]] + 0.0722 * lin[px[i + 2]]
           for i in range(0, len(px), 3)]
    mean = sum(lum) / len(lum)
    # JS Math.round, which rounds a half up where Python's round() goes to even.
    grey = [max(0, min(255, int((255 * (1 + strength * (v / mean - 1))) / headroom + 0.5))) for v in lum]
    im = Image.new('L', base.size)
    im.putdata(grey)
    return im.convert('RGB')


# These two packed maps show enough unresolved surface variation to warrant
# adjusting their roughness. Their WebP fallback and level zero stay as authored.
PREFILTER_ORL = {'wood_shingles_weathered', 'chicago_clay_brick_lime_mortar'}


def filtered_mips(normal, levels):
    """Add the normal variance lost within each mip footprint to roughness.

    Filament tools/roughness-prefilter (Karis, 2018, Normal map filtering using
    vMF, part 3). Pool the original unit vectors without re-normalizing the
    intermediate averages. Only G changes, measured against the original mip
    each time, never against the previous correction.
    """
    import numpy as np
    n = np.asarray(normal, dtype=np.float64) / 127.5 - 1.
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    for image in levels:
        w, h = image.size
        if n.shape[:2] != (2 * h, 2 * w):
            raise ValueError('expected square power-of-two ORL and normal maps at the same resolution')
        n = n.reshape(h, 2, w, 2, 3).mean(axis=(1, 3))
        r = np.clip(np.linalg.norm(n, axis=2), 1e-8, 1.)
        # Twice the vMF variance, capped at 0.2 squared as in Filament.
        extra = np.minimum(0.5 * (1. - r*r) / (r * (3. - r*r)), 0.04)
        rgb = np.array(image.convert('RGB'))
        rough = rgb[:, :, 1] / 255.
        rgb[:, :, 1] = np.rint(255. * np.minimum(1., np.sqrt(rough*rough + extra)))
        yield Image.fromarray(rgb)


def orl_levels(exe, env, base, normal, tmp):
    """Use ktx's exact wrap filter for the starting mip chain, before ETC1S."""
    folder = tmp / (base.stem + '_levels')
    raw = folder.with_suffix('.ktx2')
    subprocess.run([exe, 'create', '--format', 'R8G8B8_UNORM', '--assign-oetf', 'linear',
                    '--generate-mipmap', '--mipmap-wrap', 'wrap', str(base), str(raw)], check=True, env=env)
    subprocess.run([exe, 'extract', '--all', str(raw), str(folder)], check=True, env=env)
    mips = [folder / f'output_level{i}.png' for i in range(1, normal.width.bit_length())]
    for path, image in zip(mips, filtered_mips(normal, (Image.open(p) for p in mips))):
        image.save(path)
    return [base, *mips]


def masters_of(d: Path, sid: str, m: str):
    """The master PNGs a sheet is made from, for its statement's hashes."""
    names = ('orm', 'basecolor') if m == 'orl' else (m,)
    if m == 'orl' and sid in PREFILTER_ORL:
        names += ('normal_gl',)
    return [d / f'{sid}_{n}.png' for n in names]


def statement(d: Path, sid: str, m: str, mean_rough: float, size) -> dict:
    return {
        'sheet': f'{sid}_{m}.ktx2',
        'what': 'the wall (or shingle roof) relief\'s packed map: R = AO, G = roughness, B = 0.5 * L / mean(L) '
                '(relief-pack.js packOrl), written bottom row first (tools/ktx2_sheets.py)'
                + (' with normal variance in G from mip 1' if sid in PREFILTER_ORL else ''),
        'px': list(size),
        'mean_roughness': round(mean_rough, 6),
        'masters': {f.name: hashlib.sha256(f.read_bytes()).hexdigest() for f in masters_of(d, sid, m)},
    }


def master(d: Path, sid: str, m: str, web: str, rows: str, tmp: Path) -> Path:
    """The image to encode, as an 8-bit RGB PNG, in the row order the sheet ships."""
    if m == 'orl':
        im, mean_rough = pack_orl(d, sid, web)
        (d / f'{sid}_orl.json').write_text(
            json.dumps(statement(d, sid, m, mean_rough, im.size), indent=2) + '\n')
    elif m == 'grain':
        im = grain_master(sized(d, sid, 'basecolor', web))
    else:
        im = sized(d, sid, m, web)
    if rows == 'bottom':
        im = im.transpose(Image.FLIP_TOP_BOTTOM)
    p = tmp / f'{sid}_{m}.png'
    im.save(p)
    return p


def convert(exe, env, d, sid, m, web, rows, tmp):
    out = d / f'{sid}_{m}.ktx2'
    colour = m == 'basecolor'
    base = master(d, sid, m, web, rows, tmp)
    inputs, mip_flags = [base], ['--generate-mipmap', '--mipmap-wrap', 'wrap']
    if m == 'orl' and sid in PREFILTER_ORL:
        normal = sized(d, sid, 'normal_gl', f'{sid}_normal_gl.webp')
        if rows == 'bottom':
            normal = normal.transpose(Image.FLIP_TOP_BOTTOM)
        inputs = orl_levels(exe, env, base, normal, tmp)
        mip_flags = ['--levels', str(len(inputs))]
    args = [exe, 'create',
            '--format', 'R8G8B8_SRGB' if colour else 'R8G8B8_UNORM',
            '--assign-oetf', 'srgb' if colour else 'linear',
            *mip_flags,
            *(ETC1S if colour or (sid, m) in FRONTAGE_ETC1S else ETC1S_DATA if m == 'orl' else UASTC),
            *map(str, inputs), str(out)]
    subprocess.run(args, check=True, env=env)
    return out


KTX2_MAGIC = bytes([0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A])


def check(todo):
    """What the renderer relies on, read from each file's header — no `ktx` needed."""
    bad = []
    want = {d / f'{sid}_{m}.ktx2': d / web for d, sid, m, web, _ in todo}
    # A derived sheet's statement: present, and naming the masters as they stand now.
    for d, sid, m, web, _ in todo:
        if m != 'orl':
            continue
        st = d / f'{sid}_orl.json'
        if not st.exists():
            bad.append(f'{st.relative_to(ROOT)}: missing — run python3 tools/ktx2_sheets.py')
            continue
        got = json.loads(st.read_text())
        now = {f.name: hashlib.sha256(f.read_bytes()).hexdigest() for f in masters_of(d, sid, m)}
        if got.get('masters') != now:
            bad.append(f'{st.relative_to(ROOT)}: packed from masters that have since changed — '
                       'run python3 tools/ktx2_sheets.py')
        if not (0 < float(got.get('mean_roughness') or 0) <= 1):
            bad.append(f'{st.relative_to(ROOT)}: no mean_roughness in 0..1')
    for out, web in want.items():
        rel = out.relative_to(ROOT)
        if not out.exists():
            bad.append(f'{rel}: missing — run python3 tools/ktx2_sheets.py')
            continue
        head = out.read_bytes()[:48]
        if head[:12] != KTX2_MAGIC:
            bad.append(f'{rel}: not a KTX2 file')
            continue
        w, h = int.from_bytes(head[20:24], 'little'), int.from_bytes(head[24:28], 'little')
        levels = int.from_bytes(head[40:44], 'little')
        if (w, h) != Image.open(web).size:
            bad.append(f'{rel}: {w}x{h}, but {web.name} is {Image.open(web).size[0]}x{Image.open(web).size[1]}')
        # ktx2.js drops the top level on the light tier, which needs one beneath it.
        if levels != max(w, h).bit_length():
            bad.append(f'{rel}: {levels} mip level(s), wanted the full chain of {max(w, h).bit_length()}')
    # The derived luma, recomputed from its master: a sidecar that drifted would mis-scale
    # the sand's grain with nothing to show for it.
    d, sid = LUMA
    side = luma_sidecar(d, sid)
    if not side.exists():
        bad.append(f'{side.relative_to(ROOT)}: missing — run python3 tools/ktx2_sheets.py')
    else:
        got, want_v = json.loads(side.read_text()).get('mean_linear_luma'), luma_record(d, sid)['mean_linear_luma']
        if got != want_v:
            bad.append(f'{side.relative_to(ROOT)}: mean_linear_luma {got}, but its master reads {want_v}')
    # The grown trees' atlases (T-2743) are written by tools/generate_tree_atlas.py
    # with this file's tool and codecs, from masters it paints in memory, so this
    # file holds them only to being there and being a KTX2.
    for f in OTHER_WRITERS:
        if not f.exists():
            tool = 'interior_materials.py' if f in INTERIOR_SHEETS else 'generate_tree_atlas.py'
            bad.append(f'{f.relative_to(ROOT)}: missing — run python3 tools/{tool}')
        elif f.read_bytes()[:12] != KTX2_MAGIC:
            bad.append(f'{f.relative_to(ROOT)}: not a KTX2')
    # An orphan ships a file nothing loads.
    for f in sorted(ASSETS.rglob('*.ktx2')):
        if f not in want and f not in OTHER_WRITERS:
            bad.append(f'{f.relative_to(ROOT)}: no sheet in tools/ktx2_sheets.py names it')
    for b in bad:
        print(f'BAD: {b}')
    if bad:
        sys.exit(1)
    print(f'ok   {len(want)} KTX2 sheet(s): present, their web map\'s size, full mip chains, no orphans;'
          f' {sid} luma sidecar matches its master')


def rows_check(todo):
    """Decode each sheet's top level and say which way up it is, against its master.

    The ROWS rule above cannot be read from a header, so this reads the texels: the
    decoded level against the sized master, and against the master flipped, and calls
    the sheet by the larger correlation. A re-encode drops nothing a tile's own
    symmetry cannot hide, so it is a reading, never a proof; it failed every drop-in
    T-2582 wrote and passes every sheet written since T-2593. A derived map (`orl`,
    `grain`) has no master image to read against, and `ktx extract` 4.3.2 refuses
    some ETC1S files outright; both are printed as unread, never as passed."""
    import numpy as np
    exe, env = ktx_binary()

    def corr(a, b):
        a, b = a - a.mean(), b - b.mean()
        return float((a * b).sum() / max(np.sqrt((a * a).sum() * (b * b).sum()), 1e-12))

    top = []
    with tempfile.TemporaryDirectory() as t:
        for d, sid, m, web, rows in todo:
            f = d / f'{sid}_{m}.ktx2'
            rel = f.relative_to(ROOT)
            if m in ('orl', 'grain'):
                print(f'unread  {rel}  (derived; no master image to read against)')
                continue
            png = Path(t) / f'{sid}_{m}.png'
            r = subprocess.run([exe, 'extract', '--level', '0', '--transcode', 'rgba8', str(f), str(png)],
                               env=env, capture_output=True)
            if r.returncode or not png.exists():
                print(f'unread  {rel}  (ktx extract exit {r.returncode})')
                continue
            got = np.asarray(Image.open(png).convert('RGB'), dtype=float)
            src = np.asarray(sized(d, sid, m, web).convert('RGB'), dtype=float)
            up, down = corr(got, src), corr(got, src[::-1])
            first = 'bottom' if down > up else 'top'
            print(f'{"ok  " if first == rows else "BAD "}    {rel}  {first} row first '
                  f'(r {up:.3f} as the master, {down:.3f} flipped; wanted {rows})')
            if first != rows:
                top.append(rel)
    if top:
        sys.exit(f'{len(top)} sheet(s) in the wrong row order — run python3 tools/ktx2_sheets.py')


def self_test():
    """fetch_pinned against a local server: 504s are waited out, a 404 and a wrong sha are not."""
    # A flat normal leaves the authored roughness intact. Opposed normals
    # reach the cap without accumulating across levels or changing R or B.
    flat = Image.new('RGB', (4, 4), (127, 127, 255))
    base = [Image.new('RGB', (n, n), (44, 128, 211)) for n in (2, 1)]
    assert list(filtered_mips(flat, base)) == base
    for y in range(4):
        for x in range(4):
            flat.putpixel((x, y), (255, 127, 128) if x % 2 else (0, 128, 127))
    for level in filtered_mips(flat, base):
        assert level.getextrema() == ((44, 44), (138, 138), (211, 211))
    print('  ok  normal variance changes only roughness and respects the cap at each mip')
    import http.server
    import threading
    body = b'not really a .deb, but pinned all the same\n'
    pin = hashlib.sha256(body).hexdigest()
    plan = {}  # path -> the statuses still to answer before the body

    class H(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            todo = plan.setdefault(self.path, [])
            code = todo.pop(0) if todo else 200
            if code == 'drop':
                self.connection.close()
                return
            self.send_response(code)
            self.end_headers()
            if code == 200:
                self.wfile.write(body)

        def log_message(self, *a):
            pass

    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{srv.server_address[1]}'
    slept, bad = [], 0

    def run(path, statuses, sha=pin, waits=(1, 2, 3)):
        plan[path] = list(statuses)
        slept.clear()
        with tempfile.TemporaryDirectory() as t:
            dest = Path(t) / 'k.deb'
            try:
                fetch_pinned(base + path, dest, sha, waits=waits, timeout=5, sleep=slept.append)
                ok = dest.read_bytes() == body
            except SystemExit:
                ok = False
            return ok, len(slept), dest.exists() or dest.with_name('k.deb.part').exists()

    cases = [
        ('two 504s, then the file: fetched on the third try', '/a', [504, 504], pin, (True, 2, True)),
        ('a 502, a 429 and a dropped connection are all waited out', '/b', [502, 429, 'drop'], pin,
         (True, 3, True)),
        ('a 404 is the URL being wrong: refused on the first try, no wait', '/c', [404], pin,
         (False, 0, False)),
        ('504 on every try: refused after the last wait, nothing left behind', '/d', [504] * 9, pin,
         (False, 3, False)),
        ('the file served but its sha256 is not the pin: refused, nothing kept', '/e', [], '0' * 64,
         (False, 0, False)),
    ]
    for name, path, statuses, sha, want in cases:
        got = run(path, statuses, sha)
        ok = got == want
        bad += not ok
        print(f'  {"ok  " if ok else "FAIL"} {name}' + ('' if ok else f'  (got {got}, wanted {want})'))
    srv.shutdown()
    if bad:
        sys.exit(f'ktx2_sheets --self-test: {bad} of {len(cases)} case(s) failed')
    print(f'ktx2_sheets --self-test: {len(cases)} of {len(cases)} cases held')


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--list', action='store_true')
    ap.add_argument('--rows', action='store_true')
    ap.add_argument('--only', help='convert only the sheets whose directory contains this')
    ap.add_argument('--self-test', action='store_true',
                    help="prove the pinned fetch's retry rules against a local server (T-3501)")
    a = ap.parse_args()
    if a.self_test:
        return self_test()
    todo = sheets()
    if a.check:
        return check(todo)
    if a.rows:
        return rows_check(todo)
    if a.list:
        for d, sid, m, web, rows in todo:
            print(f'{(d / f"{sid}_{m}.ktx2").relative_to(ROOT)}  <-  {web}  ({rows} row first)')
        print(f'{luma_sidecar(*LUMA).relative_to(ROOT)}  <-  {LUMA[1]}_basecolor.png (mean linear luma)')
        return
    exe, env = ktx_binary()
    with tempfile.TemporaryDirectory() as t:
        for d, sid, m, web, rows in todo:
            if a.only and a.only not in str(d):
                continue
            out = convert(exe, env, d, sid, m, web, rows, Path(t))
            w = (d / web).stat().st_size
            print(f'{str(out.relative_to(ROOT)):88s} {out.stat().st_size:>8,d} B  (web {w:,d} B)')
    side = luma_sidecar(*LUMA)
    rec = luma_record(*LUMA)
    side.write_text(json.dumps(rec, indent=2) + '\n')
    print(f'{str(side.relative_to(ROOT)):88s} mean linear luma {rec["mean_linear_luma"]}')


if __name__ == '__main__':
    main()
