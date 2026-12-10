#!/usr/bin/env python3
"""The interior material library and its albedo gate (T-4063).

    python3 tools/interior_materials.py             build assets/textures/interiors_cc0/: the
                                                    KTX2 array textures and the trim sheet
    python3 tools/interior_materials.py --check     the gate: every live material's base colour
                                                    inside its calibrated albedo range, the
                                                    library well formed, the KTX2s what the
                                                    manifest records
    python3 tools/interior_materials.py --measure FILE --material ID
                                                    hold any base colour map to one material's
                                                    range (exit 1 when it is refused)
    python3 tools/interior_materials.py --generate  write the masters of every material whose
                                                    source is `procedural` (T-4115), painted by
                                                    tools/interior_procedural.py from the recipe
                                                    and seed its source names
    python3 tools/interior_materials.py --derive DIR
                                                    write the masters of every material whose
                                                    source names a `treat`, from the 1K CC0
                                                    originals downloaded into DIR (kept out of
                                                    the repository), into
                                                    assets/textures/interiors_cc0/masters/

THE LIBRARY is `interiors/materials/library.json`: the seven surfaces a room is finished in
(pine boards, lime plaster, wallpaper grounds, grained wood, brick, cast iron and glass), the
CC0 photo-scan each one's maps come from, and the albedo range its base colour must meet. A
material is `live` when its maps are on disk and `pending`, with the reason, until a CC0
photo-scan of it is brought in. Brick and cast iron are live from the Poly Haven and
ambientCG sets the 1871 photographic library already carries (T-3951), read where they stand
in assets/textures/photo_1871_cc0/ and not copied. Pine boards, lime plaster, wallpaper
ground and grained wood are live from Poly Haven sets derived here into masters/ (each
licence read on its asset page, 2026-12-08). Glass is pending: no CC0 scan of window glass
has been found.

T-4115 made window glass live and added the materials the dressing kit (T-4074) names: no CC0
scan the repository uses or records fits them, so each is painted by a recipe in
tools/interior_procedural.py (source `procedural`: the generator, its recipe, its seed and its
bump, original project output on the terms of assets/textures/camp_1812_pbr/), and --generate
writes its masters. Materials fall in two GROUPS, each its own set of arrays: `room`, the
surfaces the page draws (the seven, and linen for the window dressing that `classes` maps the
assembler's `textile` to), at `array`'s sizes; `dressing`, the dressing kit's materials, which
nothing draws yet, at `dressing_array`'s smaller sizes. The trim sheet holds the room group.

A NEW photo-scan comes in the way tools/photo_1871_textures.py brings its own: the 1K JPG
originals are downloaded outside the repository (DIR/polyhaven/<asset>_{diff,nor_gl,rough}_1k.jpg
with the <asset>.info.json the Poly Haven API returned, or DIR/ambientcg/<asset>_1K-JPG_*.jpg),
and --derive writes a master per map into masters/<material>/ at 1024 px (roughness 512),
after the colour treatment its source names (`treat`: desat, gain, flatten, the arithmetic of
photo_1871_textures.py treat()), with a material.json recording the asset page, its authors,
the SHA-256 of every original read and of every master written. A material whose page has not
been read to confirm its licence stays pending with the chosen asset as its `candidate`;
--derive reads only `source`, so nothing is written for a candidate.

THE GATE measures what a renderer would read: each sRGB code value decoded to linear light,
weighted to Rec. 709 luminance, averaged over every texel (as tools/ktx2_sheets.py's
mean_linear_luma). The mean must lie in the material's range, and the 0.5th and 99.5th
percentile texels inside its class's band (a dielectric's base colour no darker than 30 and
no brighter than 240 sRGB), so a map cannot pass on its mean with unphysical texels. A map
the gate refuses is never encoded: the build runs the gate first.

THE OUTPUT, written with the KTX-Software 4.3.2 `ktx` and the codecs of
tools/ktx2_sheets.py (colour ETC1S; normals UASTC with RDO and Zstandard; roughness, a grey
scalar, ETC1S at the data setting), every sheet bottom row first with a full mip chain
generated with WRAP sampling (ktx2_sheets.py, ROWS):

    interiors_basecolor_array.ktx2   2D array, one layer per live material, in library order
    interiors_normal_array.ktx2      the same layers' OpenGL (+Y) normals
    interiors_roughness_array.ktx2   the same layers' roughness
    interiors_trim_basecolor.ktx2    the trim sheet: one horizontal band per material that
    interiors_trim_normal.ktx2       tiles along U; a pending material's band is flat
    interiors_trim_roughness.ktx2    neutral grey until its maps arrive
    manifest.json                    the layer order, each band's v range, every measured
                                     albedo and the sha256 of every master and output

The sheets are not published yet: no renderer loads them until the interior room renderer
does, and tools/publish.sh does not read this directory.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import ktx2_sheets as K  # noqa: E402  (the repository's KTX tool, codecs and header reader)

LIBRARY = ROOT / 'interiors' / 'materials' / 'library.json'
OUT = ROOT / 'assets' / 'textures' / 'interiors_cc0'
#: The ticket's seven surfaces. A library that loses one is refused.
REQUIRED = ('pine_boards', 'lime_plaster', 'wallpaper_ground', 'grained_wood', 'brick', 'cast_iron', 'glass')
SOURCE_SITES = {'polyhaven': 'https://polyhaven.com/a/', 'ambientcg': 'https://ambientcg.com/view?id='}
#: T-4115: a material painted in the repository, on the camp_1812_pbr library's terms.
PROCEDURAL = 'procedural'
PROCEDURAL_GENERATOR = 'tools/interior_procedural.py'
PROCEDURAL_LICENSE = 'Project-permissive, CC0-equivalent (original procedural output)'
GROUPS = ('room', 'dressing')
DRESSING_KIT = ROOT / 'interiors' / 'furniture' / 'dressing-kit.json'
TAILS = (0.5, 99.5)
#: The flat fill of a pending band: neutral grey, a flat normal, a matte roughness.
PLACEHOLDER = {'basecolor': (128, 128, 128), 'normal_gl': (128, 128, 255), 'roughness': (204, 204, 204)}
MAPS = ('basecolor', 'normal_gl', 'roughness')
ARRAY_FILES = {m: f'interiors_{m.split("_")[0]}_array.ktx2' for m in MAPS}
#: T-4115: the dressing group's arrays, the same maps at its own sizes.
DRESSING_FILES = {m: f'interiors_dressing_{m.split("_")[0]}_array.ktx2' for m in MAPS}
GROUP_FILES = {'room': ARRAY_FILES, 'dressing': DRESSING_FILES}
TRIM_FILES = {m: f'interiors_trim_{m.split("_")[0]}.ktx2' for m in MAPS}
OUTPUTS = tuple(ARRAY_FILES.values()) + tuple(DRESSING_FILES.values()) + tuple(TRIM_FILES.values())
#: Masters derived here from downloaded originals (--derive), one directory per material.
MASTERS_DIR = 'masters'
MASTER_PX = {'basecolor': 1024, 'normal_gl': 1024, 'roughness': 512}
#: A dressing material's masters are painted at its arrays' sizes (it is small in a room).
DRESSING_MASTER_PX = {'basecolor': 512, 'normal_gl': 256, 'roughness': 256}
JPEG_QUALITY = {'basecolor': 86, 'normal_gl': 90, 'roughness': 88}  # as photo_1871_textures.py

LUT = np.array([K.srgb_to_linear(v) for v in range(256)], dtype=np.float64)
REC709 = np.array([0.2126, 0.7152, 0.0722])


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def load(path: Path = LIBRARY) -> dict:
    return json.loads(path.read_text())


def srgb_band(lib: dict, cls: str) -> tuple[float, float]:
    """A class's band in linear light, from the sRGB code values the charts give."""
    lo, hi = lib['bands'][cls]['srgb']
    return float(LUT[lo]), float(LUT[hi])


def group_of(m: dict) -> str:
    """A material's group: `room` unless it says `dressing`."""
    return m.get('group') or 'room'


def kit_names(kit: dict) -> set[str]:
    """Every material the dressing kit names: its pieces' own, their further ones, and its wants."""
    out = set(kit.get('materials_wanted') or {})
    for p in kit.get('pieces') or []:
        if p.get('material'):
            out.add(p['material'])
        out.update(p.get('also') or [])
        out.update(p.get('wants') or [])
    return out


def measure(image) -> dict:
    """Linear-light statistics of a base colour map (a path or a PIL image)."""
    im = image if isinstance(image, Image.Image) else Image.open(image)
    lin = LUT[np.asarray(im.convert('RGB'))]
    y = lin @ REC709
    lo, hi = np.percentile(y, TAILS)
    return {'mean_linear_rgb': [round(float(v), 6) for v in lin.reshape(-1, 3).mean(axis=0)],
            'mean_linear_luma': round(float(y.mean()), 6),
            'p0_5_linear_luma': round(float(lo), 6),
            'p99_5_linear_luma': round(float(hi), 6)}


def refusals(material: dict, stats: dict, lib: dict) -> list[str]:
    """Why the gate refuses this base colour, or nothing. Each reason is one sentence."""
    out = []
    mid = material['id']
    a, b = material['albedo']['mean_linear_luma']
    m = stats['mean_linear_luma']
    if not a <= m <= b:
        out.append(f"{mid} base colour: mean linear luminance {m:.4f} is {'below' if m < a else 'above'} "
                   f"its calibrated range {a:.2f}-{b:.2f}")
    lo, hi = srgb_band(lib, material['class'])
    if stats['p0_5_linear_luma'] < lo:
        out.append(f"{mid} base colour: its darkest 0.5 % of texels reach {stats['p0_5_linear_luma']:.4f}, "
                   f"under the {material['class']} floor {lo:.4f} ({lib['bands'][material['class']]['srgb'][0]} sRGB)")
    if stats['p99_5_linear_luma'] > hi:
        out.append(f"{mid} base colour: its brightest 0.5 % of texels reach {stats['p99_5_linear_luma']:.4f}, "
                   f"over the {material['class']} ceiling {hi:.4f} ({lib['bands'][material['class']]['srgb'][1]} sRGB)")
    return out


def library_faults(lib: dict, root: Path = ROOT) -> list[str]:
    """What is wrong with the library itself, before any map is measured."""
    bad = []
    mats = lib.get('materials') or []
    ids = [m.get('id') for m in mats]
    for r in REQUIRED:
        if r not in ids:
            bad.append(f'library: the ticket\'s material {r} is missing')
    if len(set(ids)) != len(ids):
        bad.append('library: a material id is listed twice')
    refs = lib.get('references') or {}
    for cls, band in (lib.get('bands') or {}).items():
        lo, hi = band.get('srgb') or (None, None)
        if not (isinstance(lo, int) and isinstance(hi, int) and 0 <= lo < hi <= 255):
            bad.append(f'library: band {cls} is not two sRGB code values, low then high')
        for r in band.get('references') or []:
            if r not in refs:
                bad.append(f'library: band {cls} cites {r}, which `references` does not hold')
    for m in mats:
        mid = m.get('id')
        cls = m.get('class')
        if cls not in (lib.get('bands') or {}):
            bad.append(f'{mid}: class {cls!r} has no band')
            continue
        rng = (m.get('albedo') or {}).get('mean_linear_luma')
        if not (isinstance(rng, list) and len(rng) == 2 and all(isinstance(v, (int, float)) for v in rng)):
            bad.append(f'{mid}: no albedo range (mean_linear_luma, two numbers)')
            continue
        lo, hi = srgb_band(lib, cls)
        if not (lo <= rng[0] < rng[1] <= hi):
            bad.append(f'{mid}: albedo range {rng[0]}-{rng[1]} is not inside the {cls} band {lo:.4f}-{hi:.4f}')
        cites = m['albedo'].get('references') or []
        if not cites:
            bad.append(f'{mid}: its albedo range cites no reference')
        for r in cites:
            if r not in refs:
                bad.append(f'{mid}: cites {r}, which `references` does not hold')
        if not str(m['albedo'].get('basis') or '').strip():
            bad.append(f'{mid}: its albedo range gives no basis')
        status = m.get('status')
        if group_of(m) not in GROUPS:
            bad.append(f'{mid}: group {m.get("group")!r} is neither room nor dressing')
        cand = m.get('candidate')
        if cand is not None:
            pre = SOURCE_SITES.get(cand.get('site'))
            if not pre or cand.get('url') != pre + str(cand.get('asset')):
                bad.append(f'{mid}: its candidate is not a Poly Haven or ambientCG asset page')
            if not isinstance(cand.get('license_read'), bool):
                bad.append(f'{mid}: its candidate does not say whether its licence was read on its page')
            if status == 'live':
                bad.append(f'{mid}: live, yet it still names a candidate; its source is the asset')
        if status == 'pending':
            if not str(m.get('pending') or '').strip():
                bad.append(f'{mid}: pending, with no reason given')
            if m.get('maps'):
                bad.append(f'{mid}: pending, yet it names maps; make it live')
        elif status == 'live':
            src = m.get('source') or {}
            if src.get('site') == PROCEDURAL:
                bad += procedural_faults(m)
            else:
                if src.get('license') != 'CC0 1.0':
                    bad.append(f'{mid}: its source is not CC0 1.0')
                pre = SOURCE_SITES.get(src.get('site'))
                if not pre or src.get('url') != pre + str(src.get('asset')):
                    bad.append(f'{mid}: its source is not a Poly Haven or ambientCG asset page')
            for k in MAPS:
                p = (m.get('maps') or {}).get(k)
                if not p:
                    bad.append(f'{mid}: live, with no {k} map')
                elif not (root / p).is_file():
                    bad.append(f'{mid}: {p} is not on disk')
            if not (isinstance(m.get('tile_m'), list) and len(m['tile_m']) == 2):
                bad.append(f'{mid}: live, with no tile_m')
            own = [p for p in (m.get('maps') or {}).values() if master_owned(p)]
            if own and src.get('site') != PROCEDURAL and not isinstance(src.get('treat'), dict):
                bad.append(f'{mid}: its maps are masters derived here, yet its source names no treat')
        else:
            bad.append(f'{mid}: status {status!r} is neither live nor pending')
    trim = lib.get('trim_sheet') or {}
    bands = trim.get('bands') or []
    if sum(b.get('px', 0) for b in bands) != trim.get('px'):
        bad.append(f"trim sheet: the bands' heights do not sum to {trim.get('px')} px")
    named = [b.get('material') for b in bands]
    # T-4115: the trim sheet holds the ticket's seven; a dressing material is never on it
    if sorted(n for n in named if n in REQUIRED) != sorted(REQUIRED) or len(set(named)) != len(named):
        bad.append('trim sheet: the bands do not name every one of the seven surfaces exactly once')
    by_id = {m.get('id'): m for m in mats}
    for n in named:
        if n not in by_id or group_of(by_id[n]) != 'room':
            bad.append(f'trim sheet: band {n} is not a room material of the library')
    # T-4115: a material class the assembler draws under another name is a live room material
    for cls, mid in (lib.get('classes') or {}).items():
        if cls == 'doc':
            continue
        m = by_id.get(mid)
        if not m or m.get('status') != 'live' or group_of(m) != 'room':
            bad.append(f'classes: {cls} is drawn as {mid}, which is not a live room material')
    # T-4115: every material the dressing kit names is in the library, live or pending with its reason
    kit_p = root / 'interiors' / 'furniture' / 'dressing-kit.json'
    if kit_p.is_file():
        for n in sorted(kit_names(json.loads(kit_p.read_text()))):
            if n not in by_id:
                bad.append(f'dressing kit: it names {n}, which the library does not hold')
    for b in bands:
        # halved for the 512 px normal and roughness sheets, and kept to whole 4x4 blocks
        if b.get('px', 0) % 8:
            bad.append(f"trim sheet: band {b.get('material')} is {b.get('px')} px, not a multiple of 8")
    return bad


def procedural_faults(m: dict) -> list[str]:
    """What is wrong with a material painted here (T-4115)."""
    import interior_procedural as P
    mid, src, bad = m.get('id'), m.get('source') or {}, []
    if src.get('generator') != PROCEDURAL_GENERATOR:
        bad.append(f'{mid}: painted, but its source does not name {PROCEDURAL_GENERATOR}')
    if src.get('recipe') not in P.RECIPES:
        bad.append(f"{mid}: painted by recipe {src.get('recipe')!r}, which {PROCEDURAL_GENERATOR} does not hold")
    if src.get('license') != PROCEDURAL_LICENSE:
        bad.append(f'{mid}: painted, but its licence is not {PROCEDURAL_LICENSE!r}')
    if not isinstance(src.get('seed'), int) or not isinstance(src.get('bump'), (int, float)):
        bad.append(f'{mid}: painted, with no seed or bump')
    if not str(src.get('why') or '').strip():
        bad.append(f'{mid}: painted, without saying why no CC0 scan was used')
    return bad


def master_px(m: dict) -> dict:
    return DRESSING_MASTER_PX if group_of(m) == 'dressing' else MASTER_PX


def master_owned(path: str) -> bool:
    """Whether a map path is one of the masters --derive writes."""
    return path.startswith(f'assets/textures/interiors_cc0/{MASTERS_DIR}/')


def live(lib: dict) -> list[dict]:
    return [m for m in lib['materials'] if m['status'] == 'live']


def gate(lib: dict, root: Path = ROOT) -> tuple[list[str], dict]:
    """The albedo gate over every live material: (refusals, measurements)."""
    bad, measured = [], {}
    for m in live(lib):
        p = root / m['maps']['basecolor']
        if not p.is_file():
            continue  # library_faults says so
        stats = measure(p)
        measured[m['id']] = stats
        bad += refusals(m, stats, lib)
    return bad, measured


# ---------------------------------------------------------------- derive


def treat(base: Image.Image, spec: dict) -> Image.Image:
    """The colour treatment of tools/photo_1871_textures.py treat(), the same arithmetic.

    desat 0 keeps the photograph's colour and 1 makes it grey; flatten pulls every texel
    toward the map's mean colour (chips, knots and grain read as a finish, not a wreck);
    gain multiplies the result. Copied rather than imported, so --check needs no scipy."""
    a = np.asarray(base.convert('RGB'), dtype=np.float32)
    grey = a @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    k = float(spec.get('desat', 0.0))
    a = a * (1 - k) + grey[..., None] * k
    if spec.get('flatten'):
        mean = a.reshape(-1, 3).mean(axis=0)
        a = mean + (a - mean) * (1 - float(spec['flatten']))
    a = a * float(spec.get('gain', 1.0))
    return Image.fromarray(np.clip(np.rint(a), 0, 255).astype(np.uint8), 'RGB')


def jpeg(image: Image.Image, quality: int) -> bytes:
    import io
    buf = io.BytesIO()
    image.save(buf, 'JPEG', quality=quality, optimize=True, progressive=False,
               subsampling=2 if image.mode == 'RGB' else 0)
    return buf.getvalue()


def originals(src: dict, d: Path) -> dict:
    """The three downloaded 1K originals of one source, by map."""
    a = src['asset']
    if src['site'] == 'polyhaven':
        p = d / 'polyhaven'
        return {'basecolor': p / f'{a}_diff_1k.jpg', 'normal_gl': p / f'{a}_nor_gl_1k.jpg',
                'roughness': p / f'{a}_rough_1k.jpg'}
    p = d / 'ambientcg'
    return {'basecolor': p / f'{a}_1K-JPG_Color.jpg', 'normal_gl': p / f'{a}_1K-JPG_NormalGL.jpg',
            'roughness': p / f'{a}_1K-JPG_Roughness.jpg'}


def master_record(m: dict, origs: dict, files: dict) -> dict:
    src = m['source']
    t = src['treat']
    return {
        'id': m['id'], 'library': 'interiors_cc0', 'ticket': 'T-4063', 'role': m['role'],
        'tile_m': m['tile_m'],
        'source': {k: src[k] for k in ('site', 'asset', 'url', 'license', 'name', 'authors', 'dimensions_mm')
                   if k in src} | {'originals_sha256': {p.name: sha(p.read_bytes()) for p in origs.values()}},
        'derived': {'basecolor': f"1K JPG diffuse, desaturated {t.get('desat', 0)}, gain {t.get('gain', 1)}"
                                 + (f", contrast flattened {t['flatten']}" if t.get('flatten') else '')
                                 + f", {MASTER_PX['basecolor']} px sRGB",
                    'normal_gl': f"1K JPG OpenGL normal (+Y), {MASTER_PX['normal_gl']} px linear",
                    'roughness': f"1K JPG roughness, {MASTER_PX['roughness']} px linear"},
        'maps': {k: {'file': Path(m['maps'][k]).name, 'bytes': len(v), 'sha256': sha(v)} for k, v in files.items()},
        'confidence': 'reconstructed',
        'note': 'A modern photo-scan used as a surface finish; it is evidence of nothing in 1871 Chicago.',
    }


def derive(originals_dir: Path, root: Path = ROOT) -> list[str]:
    """Write the masters of every material whose source names a treat. Returns their ids."""
    lib = load(root / 'interiors' / 'materials' / 'library.json')
    done = []
    for m in lib['materials']:
        src = m.get('source') or {}
        if not isinstance(src.get('treat'), dict):
            continue
        if src.get('license') != 'CC0 1.0':
            sys.exit(f"interior_materials: {m['id']}: its source is not CC0 1.0; nothing derived")
        origs = originals(src, originals_dir)
        missing = [p for p in origs.values() if not p.is_file()]
        if missing:
            sys.exit(f"interior_materials: {m['id']}: missing original {missing[0]}")
        for k in MAPS:
            if not master_owned(m['maps'][k]):
                sys.exit(f"interior_materials: {m['id']}: {m['maps'][k]} is not under "
                         f"assets/textures/interiors_cc0/{MASTERS_DIR}/")
        px = MASTER_PX
        ims = {'basecolor': treat(Image.open(origs['basecolor']), src['treat']),
               'normal_gl': Image.open(origs['normal_gl']).convert('RGB'),
               'roughness': Image.open(origs['roughness']).convert('L')}
        files = {k: jpeg(im if im.size == (px[k], px[k]) else im.resize((px[k], px[k]), Image.Resampling.LANCZOS),
                         JPEG_QUALITY[k]) for k, im in ims.items()}
        for k, data in files.items():
            p = root / m['maps'][k]
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(data)
        rec = master_record(m, origs, files)
        (root / m['maps']['basecolor']).parent.joinpath('material.json').write_text(json.dumps(rec, indent=2) + '\n')
        done.append(m['id'])
    return done


def procedural_record(m: dict, files: dict) -> dict:
    src, px = m['source'], master_px(m)
    import interior_procedural as P
    return {
        'id': m['id'], 'library': 'interiors_cc0', 'ticket': 'T-4115', 'role': m['role'],
        'tile_m': m['tile_m'], 'group': group_of(m),
        'source': {k: src[k] for k in ('site', 'generator', 'recipe', 'seed', 'bump', 'license') if k in src}
                  | {'generator_version': P.VERSION},
        'derived': {'basecolor': f"painted, {px['basecolor']} px sRGB", 'normal_gl': f"from the painted height, {px['normal_gl']} px linear",
                    'roughness': f"painted, {px['roughness']} px linear"},
        'maps': {k: {'file': Path(m['maps'][k]).name, 'bytes': len(v), 'sha256': sha(v)} for k, v in files.items()},
        'confidence': 'reconstructed',
        'note': 'Original procedural output: no photograph or image is embedded, sampled or traced. Its look is ours, not evidence of 1871.',
    }


def generate(root: Path = ROOT) -> list[str]:
    """Write the masters of every material painted here (T-4115). Returns their ids."""
    import interior_procedural as P
    lib = load(root / 'interiors' / 'materials' / 'library.json')
    done = []
    for m in lib['materials']:
        src = m.get('source') or {}
        if src.get('site') != PROCEDURAL:
            continue
        bad = procedural_faults(m) + [f"{m['id']}: {p} is not under assets/textures/interiors_cc0/{MASTERS_DIR}/"
                                      for p in m['maps'].values() if not master_owned(p)]
        if bad:
            sys.exit(f'interior_materials: {bad[0]}; nothing painted')
        maps = P.paint(src['recipe'], src['seed'], master_px(m), src['bump'])
        files = {k: jpeg(maps[k], JPEG_QUALITY[k]) for k in MAPS}
        for k, data in files.items():
            p = root / m['maps'][k]
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(data)
        (root / m['maps']['basecolor']).parent.joinpath('material.json').write_text(
            json.dumps(procedural_record(m, files), indent=2) + '\n')
        done.append(m['id'])
    return done


def master_faults(lib: dict, root: Path = ROOT) -> list[str]:
    """Every derived master is the bytes its material.json records."""
    bad = []
    for m in live(lib):
        own = {k: p for k, p in m['maps'].items() if master_owned(p)}
        if not own:
            continue
        rec_p = (root / own.get('basecolor', next(iter(own.values())))).parent / 'material.json'
        if not rec_p.is_file():
            bad.append(f"{m['id']}: {rec_p.relative_to(root)} is missing; run --{'generate' if m['source'].get('site') == PROCEDURAL else 'derive'}")
            continue
        rec = json.loads(rec_p.read_text())
        if m['source'].get('site') == PROCEDURAL:
            if (rec.get('source') or {}).get('recipe') != m['source'].get('recipe') or rec['source'].get('seed') != m['source'].get('seed'):
                bad.append(f"{m['id']}: {rec_p.relative_to(root)} names another recipe or seed; run --generate")
        elif rec.get('source', {}).get('url') != m['source']['url']:
            bad.append(f"{m['id']}: {rec_p.relative_to(root)} names another source")
        for k, p in own.items():
            want = (rec.get('maps') or {}).get(k) or {}
            if (root / p).is_file() and sha((root / p).read_bytes()) != want.get('sha256'):
                bad.append(f"{m['id']}: {p} is not the bytes its material.json records")
    return bad


# ---------------------------------------------------------------- build


def tile(path: Path, px: int, mode: str) -> Image.Image:
    im = Image.open(path).convert(mode)
    return im if im.size == (px, px) else im.resize((px, px), Image.Resampling.LANCZOS)


def map_image(m: dict, k: str, px: int, root: Path) -> Image.Image:
    return tile(root / m['maps'][k], px, 'RGB')


def trim_sheet(lib: dict, k: str, px: int, root: Path) -> tuple[Image.Image, list[dict]]:
    """One map of the trim sheet, and the bands' layout in v (0 at the bottom, as uploaded)."""
    trim = lib['trim_sheet']
    scale = px / trim['px']
    by_id = {m['id']: m for m in lib['materials']}
    sheet = Image.new('RGB', (px, px))
    y = 0
    layout = []
    for band in trim['bands']:
        h = int(band['px'] * scale)
        m = by_id[band['material']]
        if m['status'] == 'live':
            # A strip across the top of the seamless tile: it tiles along U as the tile does.
            strip = map_image(m, k, px, root).crop((0, 0, px, h))
        else:
            strip = Image.new('RGB', (px, h), PLACEHOLDER[k])
        sheet.paste(strip, (0, y))
        layout.append({'material': m['id'], 'use': band['use'],
                       'v': [round(1 - (y + h) / px, 6), round(1 - y / px, 6)],
                       'placeholder': m['status'] != 'live',
                       'strip_m': ([m['tile_m'][0], round(m['tile_m'][1] * band['px'] / trim['px'], 4)]
                                   if m['status'] == 'live' else None)})
        y += h
    return sheet, layout


def encode(exe, env, kind: str, pngs: list[Path], out: Path, layers: int | None):
    colour = kind == 'basecolor'
    codec = K.ETC1S if colour else K.UASTC if kind == 'normal_gl' else K.ETC1S_DATA
    args = [exe, 'create', '--format', 'R8G8B8_SRGB' if colour else 'R8G8B8_UNORM',
            '--assign-oetf', 'srgb' if colour else 'linear',
            *(['--layers', str(layers)] if layers else []),
            '--generate-mipmap', '--mipmap-wrap', 'wrap', *codec, *map(str, pngs), str(out)]
    subprocess.run(args, check=True, env=env)


def save_master(im: Image.Image, path: Path) -> Path:
    im.transpose(Image.Transpose.FLIP_TOP_BOTTOM).save(path)  # bottom row first (ktx2_sheets ROWS)
    return path


def array_px(lib: dict, k: str, group: str = 'room') -> int:
    return lib['array' if group == 'room' else 'dressing_array'][f'{k}_px']


def in_group(lib: dict, group: str) -> list[dict]:
    return [m for m in live(lib) if group_of(m) == group]


def build(root: Path = ROOT, out: Path = OUT) -> dict:
    lib = load(root / 'interiors' / 'materials' / 'library.json')
    bad = library_faults(lib, root)
    refused, measured = gate(lib, root)
    if bad or refused:
        for b in bad + refused:
            print(f'REFUSED: {b}', file=sys.stderr)
        sys.exit('interior_materials: nothing written; fix the library or the maps first')
    mats = live(lib)
    exe, env = K.ktx_binary()
    out.mkdir(parents=True, exist_ok=True)
    files = {}
    with tempfile.TemporaryDirectory() as td:
        tmp = Path(td)
        for group in GROUPS:
            ms = in_group(lib, group)
            if not ms:
                continue
            for k in MAPS:
                px = array_px(lib, k, group)
                pngs = [save_master(map_image(m, k, px, root), tmp / f"{m['id']}_{k}.png") for m in ms]
                name = GROUP_FILES[group][k]
                encode(exe, env, k, pngs, out / name, len(pngs))
                files[name] = {'px': px, 'layers': len(pngs)}
        layout = None
        for k in MAPS:
            px = lib['trim_sheet']['px' if k == 'basecolor' else 'normal_px' if k == 'normal_gl' else 'roughness_px']
            sheet, lay = trim_sheet(lib, k, px, root)
            layout = layout or lay
            encode(exe, env, k, [save_master(sheet, tmp / f'trim_{k}.png')], out / TRIM_FILES[k], None)
            files[TRIM_FILES[k]] = {'px': px, 'layers': 1}
    for name, rec in files.items():
        data = (out / name).read_bytes()
        rec.update(bytes=len(data), sha256=sha(data))
    manifest = record(lib, root, measured, files, layout)
    (out / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    total = sum(r['bytes'] for r in files.values())
    print(f"interior_materials: {len(mats)} live of {len(lib['materials'])} materials, "
          f"{len(files)} KTX2 files, {total:,} bytes, to {out.relative_to(root)}")
    return manifest


def record(lib: dict, root: Path, measured: dict, files: dict, layout: list) -> dict:
    mats = {}
    for m in lib['materials']:
        r = {'status': m['status'], 'group': group_of(m), 'class': m['class'],
             'albedo_range': m['albedo']['mean_linear_luma'], 'verified': m['albedo'].get('verified', False)}
        if m['status'] == 'live':
            src = m['source']
            r['source'] = src['url'] if src.get('site') != PROCEDURAL else f"{PROCEDURAL_GENERATOR} {src['recipe']} (seed {src['seed']})"
            r['tile_m'] = m['tile_m']
            r['measured'] = measured[m['id']]
            r['masters_sha256'] = {k: sha((root / m['maps'][k]).read_bytes()) for k in MAPS}
            # T-4115: the page's image fallback reads the masters (paths under assets/)
            r['maps'] = {k: m['maps'][k].removeprefix('assets/') for k in MAPS}
        else:
            r['pending'] = m['pending']
        mats[m['id']] = r
    return {'library': lib['library'], 'ticket': lib['ticket'],
            'library_sha256': sha((root / 'interiors' / 'materials' / 'library.json').read_bytes()),
            'layers': [m['id'] for m in in_group(lib, 'room')],
            'dressing_layers': [m['id'] for m in in_group(lib, 'dressing')],
            'classes': {k: v for k, v in (lib.get('classes') or {}).items() if k != 'doc'},
            'trim_sheet': layout, 'files': files, 'materials': mats}


# ---------------------------------------------------------------- check


def header(path: Path) -> dict:
    head = path.read_bytes()[:48]
    if head[:12] != K.KTX2_MAGIC:
        return {}
    u = lambda o: int.from_bytes(head[o:o + 4], 'little')  # noqa: E731
    return {'w': u(20), 'h': u(24), 'layers': u(32), 'levels': u(40)}


def output_faults(lib: dict, measured: dict, root: Path = ROOT, out: Path = OUT) -> list[str]:
    bad = []
    man_p = out / 'manifest.json'
    if not man_p.exists():
        return [f'{man_p.relative_to(root)}: missing; run python3 tools/interior_materials.py']
    man = json.loads(man_p.read_text())
    if man.get('library_sha256') != sha((root / 'interiors' / 'materials' / 'library.json').read_bytes()):
        bad.append('manifest.json: built from another library.json; run python3 tools/interior_materials.py')
    if man.get('layers') != [m['id'] for m in in_group(lib, 'room')]:
        bad.append(f"manifest.json: layers {man.get('layers')} are not the live room materials in library order")
    if man.get('dressing_layers') != [m['id'] for m in in_group(lib, 'dressing')]:
        bad.append(f"manifest.json: dressing_layers {man.get('dressing_layers')} are not the live dressing materials in library order")
    for m in live(lib):
        rec = (man.get('materials') or {}).get(m['id']) or {}
        now = {k: sha((root / m['maps'][k]).read_bytes()) for k in MAPS if (root / m['maps'][k]).is_file()}
        if rec.get('masters_sha256') != now:
            bad.append(f"{m['id']}: its maps have changed since the sheets were built; rebuild")
        if rec.get('maps') != {k: m['maps'][k].removeprefix('assets/') for k in MAPS}:
            bad.append(f"{m['id']}: manifest.json does not name its masters as the library does; rebuild")
        if rec.get('measured') != measured.get(m['id']):
            bad.append(f"{m['id']}: manifest.json records {rec.get('measured')}, the map measures {measured.get(m['id'])}")
    want = {**{f: len(in_group(lib, 'room')) for f in ARRAY_FILES.values()}, **{f: 1 for f in TRIM_FILES.values()}}
    if in_group(lib, 'dressing'):
        want |= {f: len(in_group(lib, 'dressing')) for f in DRESSING_FILES.values()}
    for name, layers in want.items():
        p = out / name
        rec = (man.get('files') or {}).get(name) or {}
        if not p.exists():
            bad.append(f'{p.relative_to(root)}: missing; run python3 tools/interior_materials.py')
            continue
        h = header(p)
        if not h:
            bad.append(f'{p.relative_to(root)}: not a KTX2 file')
            continue
        if (h['w'], h['h']) != (rec.get('px'), rec.get('px')):
            bad.append(f"{p.relative_to(root)}: {h['w']}x{h['h']}, the manifest says {rec.get('px')}")
        if h['layers'] != (layers if layers > 1 else 0) and not (layers == 1 and h['layers'] in (0, 1)):
            bad.append(f"{p.relative_to(root)}: {h['layers']} layer(s), wanted {layers}")
        if h['levels'] != max(h['w'], h['h']).bit_length():
            bad.append(f"{p.relative_to(root)}: {h['levels']} mip level(s), wanted the full chain")
        if sha(p.read_bytes()) != rec.get('sha256'):
            bad.append(f'{p.relative_to(root)}: not the bytes manifest.json records')
    for f in sorted(out.glob('*')):
        if f.name not in want and f.name not in ('manifest.json', MASTERS_DIR):
            bad.append(f'{f.relative_to(root)}: an orphan this tool does not write')
    named = {(root / p).resolve() for m in live(lib) for p in m['maps'].values() if master_owned(p)}
    named |= {p.parent / 'material.json' for p in named}
    for f in sorted((out / MASTERS_DIR).rglob('*')) if (out / MASTERS_DIR).is_dir() else []:
        if f.is_file() and f.resolve() not in named:
            bad.append(f'{f.relative_to(root)}: an orphan no live material names')
    return bad


def check(root: Path = ROOT, out: Path = OUT) -> int:
    lib = load(root / 'interiors' / 'materials' / 'library.json')
    bad = library_faults(lib, root)
    refused, measured = gate(lib, root)
    bad += refused + master_faults(lib, root)
    if not bad:
        bad += output_faults(lib, measured, root, out)
    for b in bad:
        print(f'REFUSED: {b}')
    for m in lib['materials']:
        a, b_ = m['albedo']['mean_linear_luma']
        got = measured.get(m['id'])
        print(f"  {m['id']:<17} {m['status']:<8} range {a:.2f}-{b_:.2f}"
              + (f"  measured {got['mean_linear_luma']:.4f}" if got else ''))
    print(f"interior_materials: {len(live(lib))} live, {len(lib['materials']) - len(live(lib))} pending; "
          f"{'FAIL' if bad else 'OK'}")
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--measure', metavar='FILE')
    ap.add_argument('--material', metavar='ID')
    ap.add_argument('--derive', metavar='DIR', type=Path)
    ap.add_argument('--generate', action='store_true')
    a = ap.parse_args()
    if a.generate:
        done = generate()
        print(f"interior_materials: painted the masters of {', '.join(done) or 'no material'}")
        return
    if a.derive:
        done = derive(a.derive)
        print(f"interior_materials: derived the masters of {', '.join(done) or 'no material'}")
        return
    if a.measure:
        lib = load()
        mat = next((m for m in lib['materials'] if m['id'] == a.material), None)
        if not mat:
            sys.exit(f'no material {a.material!r}; one of {", ".join(m["id"] for m in lib["materials"])}')
        stats = measure(a.measure)
        why = refusals(mat, stats, lib)
        print(json.dumps(stats))
        for w in why:
            print(f'REFUSED: {w}')
        sys.exit(1 if why else 0)
    if a.check:
        sys.exit(check())
    build()


if __name__ == '__main__':
    main()
