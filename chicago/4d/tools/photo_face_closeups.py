#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""photo_face_closeups.py — T-4296 (People H10): a close-up tile for every photo face.

    python3 tools/photo_face_closeups.py                  bake all three libraries' close-up tiles
    python3 tools/photo_face_closeups.py --library pilot  bake one (pilot, children, historical)
    python3 tools/photo_face_closeups.py --jobs 4         bake on several cores
    python3 tools/photo_face_closeups.py --report         print the texel measurement, write nothing

WHY. A library face is baked once onto a 256 px tile (240 px inside its padding) that covers a
quarter of the body's map each way, and sixteen tiles share a 1024 px page
(tools/photo_face_library.py). Measured on the hm08 head, that tile lays about 760 texels along
a metre of eyelid or lip, while the source portraits hold 950 to 1,400 pixels along the same
metre: the tile, not the photograph, was what a visitor standing in front of somebody ran out
of first. An eye was 23 texels wide.

WHAT THIS WRITES. Beside each library's review.json, `closeups/<face id>.webp`: the same face
through the same texture path (the pinned landmarks and texture controls of recipe.json, the
same albedo, softening and blend functions, imported from photo_face_library.py and not
copied), baked at 496 px inside the same 8 px padding. One 512 px picture per face, about
1.4 MB on the GPU with its mip levels, fetched only for a head near enough to need it
(renderers/web/js/photo-face-closeups.js). And `closeups.json`: what the walk reads (the tile
size, each face's file and bytes) and the measurement of each face (below).

It adds no pixels that the source does not have. Every face records how many source pixels
and how many tile texels lie along each central feature (both eyes, the span between them, the
nose, the mouth, eye to mouth), so `usable_px_per_m` is the smaller of the two at the weakest
feature, before and after, and `limited_by` says which one binds now. Nearly every face is now
limited by its source photograph: that is the honest ceiling of these portraits and it is
written into the file, not hidden by a larger tile.

NOT A REBUILD OF THE LIBRARIES. The 256 px pages, the crowd sheet, the fits and every person's
face are untouched: this reads recipe.json and review.json and writes only closeups/ and
closeups.json. A face must not change tone as its close-up arrives, so each close-up keeps
its page tile's own broad colour and adds only what is finer than about a centimetre
(`match_page`). Brought down to the page's size it is then compared with that tile
(`page_drift`, mean absolute difference of 8-bit values), and the manifest pins the recipe
and the full pages it was matched to: a rebuilt library is a stale close-up set, and
tools/test_photo_face_closeups.mjs says so. A WebP encoder is not
byte-stable across libwebp versions, so the gate checks the recorded hashes and never
re-encodes.
"""
import argparse
import hashlib
import io
import json
import math
import pathlib
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import fit_portrait_face as F  # noqa: E402
import face_library as L  # noqa: E402
import photo_face_library as P  # noqa: E402

ROOT = P.ROOT
FORMAT = 'chicago4d_photo_face_closeups_v1'
LIBRARIES = ('pilot', 'children', 'historical')
FACES = ROOT / 'assets/humans/web/photo_faces'
TILE = 512
INNER = TILE - 2 * P.PAD
PAGE_INNER = P.TILE - 2 * P.PAD
# WebP quality. Measured on nine faces from the three libraries: 84 keeps 42 dB or better against
# the bake and is about 60 % the size of 90, which put the published site over its size budget.
QUALITY = 84
# Blur, in close-up pixels, that splits a face into the broad tone it keeps from its page tile and
# the fine detail the larger bake adds (match_page): about a centimetre on the head.
MATCH_SIGMA = 10
# Central features, as pairs of MediaPipe landmarks whose hm08 vertices the correspondence
# table names for both calibrated bodies.
FEATURES = {'left_eye': (33, 133), 'right_eye': (362, 263), 'eye_span': (33, 263), 'nose': (98, 327),
            'mouth': (61, 291), 'left_eye_to_mouth': (33, 61), 'right_eye_to_mouth': (263, 291)}
# The 1.5 m acceptance views: CSS viewport, and the drawing-buffer ratio in force
# (renderers/web/js/sharpness.js: a phone starts at 1, a desktop at 1.5 of its own ratio, High is 2).
H_FOV_DEG = 76  # renderers/web/js/main.js, held horizontally; the vertical follows, clamped 55..94
VIEWS = (('phone 390x780, Low sharpness', 390, 780, 1), ('phone 390x780, High sharpness', 390, 780, 2),
         ('desktop 1280x800', 1280, 800, 1), ('desktop 1920x1080', 1920, 1080, 1),
         ('laptop 1728x1000 at 2x, Medium sharpness', 1728, 1000, 1.5), ('laptop 1728x1000 at 2x, High sharpness', 1728, 1000, 2),
         ('4K desktop 2560x1440 at 1.5x', 2560, 1440, 1.5))
DISTANCE_M = 1.5


def digest(path):
    return hashlib.sha256(pathlib.Path(path).read_bytes()).hexdigest()


def pages_digest(review):
    """One hash over the library's full face pages: a rebuilt library is a stale close-up set."""
    return hashlib.sha256(''.join(p['textures']['full']['sha256'] for p in review['pages']).encode()).hexdigest()


def screen_px_per_m(width, height, ratio, distance=DISTANCE_M):
    """Drawing-buffer pixels along one metre facing the camera at `distance`."""
    v = 2 * math.atan(math.tan(math.radians(H_FOV_DEG) / 2) / (width / height))
    v = min(math.radians(94), max(math.radians(55), v))
    return height * ratio / (2 * distance * math.tan(v / 2))


def feature_geometry():
    """Per sex and feature: its length on the reference head (m) and across the page tile (texels)."""
    header, refs, _ = F.load_kit()
    blob = (F.KIT_JSON.parent / header['bin']).read_bytes()
    uvs = np.frombuffer(blob, dtype='<u2', count=header['vertex_count'] * 2,
                        offset=header['uvs']['offset']).reshape(-1, 2) / 65535
    index = F.kit_index()
    box = np.array(L.box_uv(json.loads(L.RECORD.read_text())))
    bodies = json.loads(F.MP_TABLE.read_text())['bodies']
    out = {}
    for sex, body in P.BASE.items():
        at = {int(k[3:]): index[v['vertex']] for k, v in bodies[body]['points'].items()}
        out[sex] = {}
        for name, (a, b) in FEATURES.items():
            va, vb = at[a], at[b]
            metres = float(np.linalg.norm(refs[va] - refs[vb]))
            texels = float(np.linalg.norm((uvs[va] - uvs[vb]) / (box[2:] - box[:2]))) * PAGE_INNER
            out[sex][name] = (metres, texels)
    return out


def measure(points, geometry):
    """Source pixels and tile texels per metre at each central feature; the weakest decides."""
    p = np.asarray(points, dtype=float)
    rows = {}
    for name, (a, b) in FEATURES.items():
        metres, texels = geometry[name]
        source = float(np.linalg.norm(p[a] - p[b])) / metres
        rows[name] = (source, texels / metres, texels * INNER / PAGE_INNER / metres)
    source = min(r[0] for r in rows.values())
    before = min(min(r[0], r[1]) for r in rows.values())
    after = min(min(r[0], r[2]) for r in rows.values())
    weakest = min(rows, key=lambda k: min(rows[k][0], rows[k][2]))
    return {'source_px_per_m': round(source), 'page_px_per_m': round(before), 'usable_px_per_m': round(after),
            'limited_by': 'source' if rows[weakest][0] <= rows[weakest][2] else 'tile'}


def texture_inputs(e):
    """The photograph and controls prepare_face hands bake_face, from the pinned recipe entry."""
    im = P.read_photo(ROOT / e['photo'], e.get('crop_px'))
    points = e['landmarks']
    historical = e.get('historical', {})
    controls = historical.get('texture_controls', e.get('texture_controls'))
    if historical.get('monochrome'):
        controls = {**(controls or {}), 'monochrome_lips': True,
                    'facial_hair': (controls or {}).get('facial_hair', historical.get('before_facial_hair', ()))}
        if controls.get('facial_hair_polygon'):
            controls.update(face_gain_basis=historical['before_photo_gain_basis'], hair_rgb=historical['before_hair_rgb'])
    texture_points = P.texture_landmarks(points, controls, im.size)
    if e.get('historical'):
        import historical_photo_shape as H
        skin = H.texture_photo(im, e, texture_points)
    else:
        skin = P.reference_albedo(im, texture_points)
    if e.get('population') == 'child' and e.get('synthetic') is True:
        skin, _ = P.soften_fictional_child_skin(skin, points, e['age'])
    elif not historical and (e.get('synthetic') or P.source_record(e['source']).get('synthetic')):
        skin, _ = P.soften_fictional_adult_skin(skin, texture_points, controls)
    return im, skin, texture_points, controls, historical


def match_page(tile, page):
    """The close-up, brought to its page tile's own broad tone.

    The same texture path run at twice the size does not land on exactly the same broad colour
    (its smoothing is measured in pixels), and a face must not change tone as its close-up
    arrives. So everything broader than about a centimetre on the face is the page tile's, and
    only what is finer comes from the larger bake: the padding is laid again from the result.
    """
    pad = P.PAD
    inner = tile[pad:-pad, pad:-pad].astype(np.float32)
    small = Image.fromarray(page[pad:-pad, pad:-pad]).resize((INNER, INNER), Image.Resampling.BICUBIC)
    low = lambda a: gaussian_filter(a, sigma=(MATCH_SIGMA, MATCH_SIGMA, 0), mode='nearest')
    out = np.clip(np.rint(inner + low(np.asarray(small, dtype=np.float32)) - low(inner)), 0, 255).astype(np.uint8)
    return np.pad(out, ((pad, pad), (pad, pad), (0, 0)), mode='edge')


def bake(task):
    e, base_body, page = task
    im, skin, texture_points, controls, historical = texture_inputs(e)
    tile, _, _ = P.bake_face(skin, texture_points, e['sex'], size=INNER, body=base_body, texture_controls=controls,
                             source_photo=im, hair_out={}, coherent_skin=not historical.get('monochrome'))
    assert tile.shape == (TILE, TILE, 3), tile.shape
    tile = match_page(tile, page)
    data = io.BytesIO()
    Image.fromarray(tile).save(data, 'WEBP', quality=QUALITY, method=6)
    return e['id'], data.getvalue(), tile


def page_tile(library, face, pages={}):
    """The 256 px tile the walk already shows for this face, off its full page."""
    key = (library, face['page'])
    if key not in pages:
        pages.clear()
        pages[key] = Image.open(FACES / library / f"page_{face['page']:02d}_face_full.jpg").convert('RGB')
    cols = math.ceil(math.sqrt(min(P.PAGE_FACES, face['count_on_page'])))
    x, y = (face['page_index'] % cols) * P.TILE, (face['page_index'] // cols) * P.TILE
    return np.asarray(pages[key].crop((x, y, x + P.TILE, y + P.TILE)), dtype=np.uint8)


def page_drift(tile, page):
    """How far the close-up, brought down to the page tile's size, stands from that tile (mean level)."""
    pad = P.PAD
    small = Image.fromarray(tile[pad:-pad, pad:-pad]).resize((PAGE_INNER, PAGE_INNER), Image.Resampling.BOX)
    return float(np.abs(np.asarray(small, dtype=float) - page[pad:-pad, pad:-pad].astype(float)).mean())


def build(library, jobs=1, report=False):
    out = FACES / library
    recipe = json.loads((out / 'recipe.json').read_text())
    review = json.loads((out / 'review.json').read_text())
    entries = {e['id']: e for e in recipe['faces']}
    geometry = feature_geometry()
    faces = []
    for f in review['faces']:
        page = review['pages'][f['page']]
        faces.append({**f, 'count_on_page': page['count']})
    measures = {f['id']: measure(entries[f['id']]['landmarks'], geometry[f['sex']]) for f in faces}
    if report:
        return measures, faces
    (out / 'closeups').mkdir(exist_ok=True)
    # A portrait with no more pixels along its weakest feature than the page tile already has
    # texels gains nothing from a larger tile. It is marked, not padded out with a bigger file.
    page_texels = round(min(t / m for sex in geometry.values() for m, t in sex.values()))
    worth = [f for f in faces if measures[f['id']]['source_px_per_m'] > page_texels]
    tasks = [(entries[f['id']], f['base_body'], page_tile(library, f)) for f in worth]
    pool = ProcessPoolExecutor(max_workers=jobs) if jobs > 1 else None
    baked, kept = {}, set()
    try:
        results = pool.map(bake, tasks, chunksize=4) if pool else map(bake, tasks)
        for f, (face_id, data, tile) in zip(worth, results):
            assert face_id == f['id']
            name = f'closeups/{face_id}.webp'
            (out / name).write_bytes(data)
            kept.add(f'{face_id}.webp')
            # The close-up must be the page's own face, only finer: brought down to the page's
            # size it differs from the shipped tile by fine detail and a JPEG, no more.
            drift = page_drift(tile, page_tile(library, f))
            baked[face_id] = {'file': name, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest(), 'page_drift': round(drift, 2)}
            print(f"{library} {len(baked)}/{len(worth)} {face_id}: {len(data)} bytes, usable {measures[face_id]['page_px_per_m']}"
                  f" -> {measures[face_id]['usable_px_per_m']} px/m ({measures[face_id]['limited_by']}), drift {drift:.2f}", flush=True)
    finally:
        if pool:
            pool.shutdown(cancel_futures=True)
    rows = [{'id': f['id'], **measures[f['id']], **(baked.get(f['id']) or {'insufficient_source': True})} for f in faces]
    for stale in (out / 'closeups').iterdir():
        if stale.name not in kept:
            stale.unlink()
    head = {'format': FORMAT, 'ticket': 'T-4296', 'generated_by': 'tools/photo_face_closeups.py',
            'tile_px': TILE, 'padding_px': P.PAD, 'gpu_bytes_rgba8_mipmaps': math.ceil(TILE * TILE * 4 * 4 / 3),
            'page_texels_per_m': page_texels,
            'recipe_sha256': digest(out / 'recipe.json'),
            'pages_sha256': pages_digest(review),
            'limits': ['A close-up holds no more than its source portrait: usable_px_per_m is the smaller of the '
                       'source pixels and the tile texels along the weakest central feature, on the reference adult head.',
                       'Unpictured forehead and face-edge skin is the reconstructed body skin, as on the page tile.',
                       'A face marked insufficient_source has no close-up: its portrait holds no more along its weakest '
                       'central feature than the 256 px page tile already does.',
                       'One 512 px picture per face is resident only while a head is near enough to need it.']}
    text = json.dumps(head)[:-1] + ',"faces":[\n' + ',\n'.join(json.dumps(r) for r in rows) + '\n]}\n'
    (out / 'closeups.json').write_text(text)
    return measures, faces


def print_report(all_measures):
    rows = [m for measures in all_measures.values() for m in measures.values()]
    print(f'\n{len(rows)} faces. Usable pixels per metre at the weakest central feature (median, least):')
    for key, label in (('source_px_per_m', 'source portrait'), ('page_px_per_m', '256 px page tile (before)'),
                       ('usable_px_per_m', '512 px close-up (after)')):
        values = sorted(m[key] for m in rows)
        print(f'  {label:28s} {values[len(values) // 2]:5d} {values[0]:5d}')
    print(f"  limited by the source now: {sum(m['limited_by'] == 'source' for m in rows)} of {len(rows)}")
    print(f'\nAt {DISTANCE_M} m, faces with at least one usable source texel per drawn pixel (of {len(rows)}):')
    print(f"  {'view':44s} {'px/m':>6s} {'before':>7s} {'after':>7s}")
    for label, w, h, ratio in VIEWS:
        need = screen_px_per_m(w, h, ratio)
        before = sum(m['page_px_per_m'] >= need for m in rows)
        after = sum(m['usable_px_per_m'] >= need for m in rows)
        print(f'  {label:44s} {need:6.0f} {before:7d} {after:7d}')


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--library', choices=LIBRARIES, action='append')
    ap.add_argument('--jobs', type=int, default=1)
    ap.add_argument('--report', action='store_true', help='measure and print; write nothing')
    args = ap.parse_args()
    if not 1 <= args.jobs <= 8:
        ap.error('--jobs must be between 1 and 8')
    measures = {}
    for library in args.library or LIBRARIES:
        measures[library], _ = build(library, args.jobs, args.report)
    print_report(measures)


if __name__ == '__main__':
    main()
