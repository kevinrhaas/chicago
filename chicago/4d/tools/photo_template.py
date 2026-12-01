#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Fit six local reference views and bake a portable face for the character creator.

python3 tools/photo_template.py --reference reference.json --model face_landmarker.task --out me.chicagoface.json
python3 tools/photo_template.py --reference reference.json --dry-run
python3 tools/photo_template.py --export-person PERSON --out reviewed.chicagoface.json

The output carries bounded derivatives and fitted values, never the raw source
photographs. No resident, research record, global kit or published asset is changed.
Use --serve with --model to open the local intake page. The hosted app imports the
finished file; it does not run the Python fitter on a visitor's computer.
"""
from __future__ import annotations

import argparse
import base64
import copy
import hashlib
import io
import importlib.util
import json
import math
import os
from pathlib import Path
import re
import sys
import tempfile

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / 'assets/humans/web'
FORMAT = 'chicago4d_photo_template_v1'
MAX_PACKAGE_BYTES = 8 * 1024 * 1024
MAX_INPUT_BYTES = 64 * 1024 * 1024
MAX_INPUT_PIXELS = 32 * 1024 * 1024
TIERS = {'full': 1024, 'balanced': 512, 'light': 256}
VIEW_NAMES = ('front', 'left45', 'left', 'right45', 'right', 'back')
BASE_BODY = {'male': 'glessner_john_j_1904', 'female': 'glessner_frances_m_1904'}
RIGHTS = ('own_photos', 'cleared', 'public_domain', 'no_known_restrictions')
BUILD_KEYS = ('weight', 'muscle', 'belly', 'neck_width', 'double_chin')
HEX = re.compile(r'^[0-9a-f]{64}$')
LIMITS = [
    'A fitted face is a reconstruction, not a perfect or independently verified likeness.',
    'Generated unseen angles and colouring are reconstruction, not new historical evidence.',
    'Automatic fitting uses frontal landmarks; profile depth needs reference review.',
    'The reference hairstyle is a projected approximation on the existing head and skeleton.',
]


class TemplateError(ValueError):
    """An invalid input leaves existing records and a previous output untouched."""


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read_json(path):
    def unique(pairs):
        out = {}
        for key, value in pairs:
            if key in out:
                raise TemplateError(f'duplicate JSON field: {key}')
            out[key] = value
        return out
    try:
        return json.loads(Path(path).read_text(), object_pairs_hook=unique,
                          parse_constant=lambda value: (_ for _ in ()).throw(TemplateError(f'non-finite JSON: {value}')))
    except (OSError, json.JSONDecodeError) as exc:
        raise TemplateError(f'cannot read JSON {path}: {exc}') from exc


def text(value, field, limit=500):
    if not isinstance(value, str) or not value.strip() or len(value) > limit or '\x00' in value:
        raise TemplateError(f'{field}: supply 1–{limit} characters')
    return value.strip()


def source_metadata(source):
    if not isinstance(source, dict) or source.get('rights') not in RIGHTS:
        raise TemplateError('source.rights must explicitly authorize texture reuse: ' + ', '.join(RIGHTS))
    rights = source['rights']
    sid = text(source.get('source_id'), 'source.source_id', 120)
    citation = text(source.get('citation'), 'source.citation', 4000)
    url = source.get('url', '')
    if not isinstance(url, str) or len(url) > 2048 or (url and not url.startswith('https://')):
        raise TemplateError('source.url must be an https URL or empty for private own photos')
    if rights != 'own_photos':
        if not re.fullmatch(r'[A-Za-z0-9_-]{1,120}', sid):
            raise TemplateError('historical source_id must name an existing source record')
        path = ROOT / 'data/sources' / f'{sid}.json'
        if not path.is_file():
            raise TemplateError(f'historical source record does not exist: {sid}')
        record = read_json(path)
        if record.get('rights_status') not in RIGHTS[1:] or record.get('asset_use') != 'texture':
            raise TemplateError(f'{sid}: the committed source does not authorize texture reuse')
        if rights != record['rights_status']:
            raise TemplateError(f'{sid}: rights differ from its committed source record')
        # The source's own citation/address remain authoritative.
        citation = text(record.get('citation'), 'source citation', 4000)
        url = text(record.get('url'), 'source URL', 2048)
        if not url.startswith('https://'):
            raise TemplateError(f'{sid}: the committed source has no https address')
    return {'source_id': sid, 'citation': citation, 'url': url, 'rights': rights, 'grade': 'reconstructed'}


def read_image(path):
    path = Path(path)
    try:
        data = path.read_bytes()
        if not data or len(data) > MAX_INPUT_BYTES:
            raise TemplateError(f'{path.name}: image bytes exceed the local intake limit')
        with Image.open(io.BytesIO(data)) as image:
            w, h = image.size
            if image.format not in ('JPEG', 'PNG', 'WEBP') or min(w, h) < 256 or w * h > MAX_INPUT_PIXELS or max(w, h) > 16384:
                raise TemplateError(f'{path.name}: use JPEG/PNG/WebP, at least 256px per edge and at most 32 megapixels')
            if getattr(image, 'n_frames', 1) != 1:
                raise TemplateError(f'{path.name}: animated input is not a reference view')
            image = ImageOps.exif_transpose(image).convert('RGB')
            return image.copy(), digest(data)
    except (OSError, Image.DecompressionBombError) as exc:
        raise TemplateError(f'{path.name}: cannot read image: {exc}') from exc


def crop_rectangle(value, size, field):
    if (not isinstance(value, list) or len(value) != 4
            or not all(type(n) is int for n in value)):
        raise TemplateError(f'{field}: crop_px is four integer coordinates after EXIF orientation')
    x0, y0, x1, y1 = value
    if not (0 <= x0 < x1 <= size[0] and 0 <= y0 < y1 <= size[1]) or min(x1 - x0, y1 - y0) < 128:
        raise TemplateError(f'{field}: crop lies outside the image or is smaller than 128px')
    return list(value)


def read_reference(path):
    """Validate source and every original/crop before doing any fitting or writes."""
    path = Path(path).resolve()
    if path.stat().st_size > 256 * 1024:
        raise TemplateError('reference JSON is larger than 256 KiB')
    spec = read_json(path)
    if not isinstance(spec, dict):
        raise TemplateError('reference must be a JSON object')
    label = text(spec.get('label'), 'label', 100)
    sex, age = spec.get('sex'), spec.get('reference_age')
    if sex not in BASE_BODY or type(age) not in (int, float) or not math.isfinite(age) or not 18 <= age <= 110:
        raise TemplateError('sex must name male/female body calibration and reference_age must be 18–110')
    source = source_metadata(spec.get('source'))
    entries = spec.get('views')
    if (not isinstance(entries, list) or len(entries) != 6 or any(not isinstance(v, dict) for v in entries)
            or {v.get('view') for v in entries} != set(VIEW_NAMES)):
        raise TemplateError('supply each of the six named views exactly once: ' + ', '.join(VIEW_NAMES))
    entries = {v['view']: v for v in entries}
    images, originals, provenance, boundaries = {}, {}, [], {}
    for name in VIEW_NAMES:
        view = entries[name]
        filename = view.get('file')
        if not isinstance(filename, str) or not filename or '\x00' in filename:
            raise TemplateError(f'{name}: file must name a local original image')
        file = (path.parent / filename).resolve()
        if file not in originals:
            originals[file] = read_image(file)
        image, sha = originals[file]
        crop = crop_rectangle(view.get('crop_px', [0, 0, image.width, image.height]), image.size, name)
        kind = view.get('kind')
        lineage = view.get('derived_from', [])
        if kind not in ('observed', 'reconstructed') or not isinstance(lineage, list) or len(lineage) > 12 or not all(isinstance(v, str) and HEX.fullmatch(v) for v in lineage):
            raise TemplateError(f'{name}: state kind observed/reconstructed and SHA-256 derived_from lineage')
        if kind == 'reconstructed' and not lineage:
            raise TemplateError(f'{name}: a reconstructed view needs at least one source-image hash in derived_from')
        if view.get('sha256') and view['sha256'] != sha:
            raise TemplateError(f'{name}: original file differs from its declared SHA-256')
        images[name] = image.crop(crop)
        boundary = view.get('clothing_below_px')
        if boundary is not None:
            if type(boundary) not in (int, float) or not math.isfinite(boundary) or not crop[1] <= boundary < crop[3]:
                raise TemplateError(f'{name}: clothing_below_px must lie within its source crop')
            boundaries[name] = boundary - crop[1]
        provenance.append({'view': name, 'sha256': sha, 'size_px': list(image.size), 'crop_px': crop,
                           'kind': kind, 'derived_from': list(lineage)})
    mouth = spec.get('mouth', 'shut')
    if mouth not in ('shut', 'open'):
        raise TemplateError('mouth must be shut or open (the front reference expression)')
    background = spec.get('background', 'pale_studio')
    if background not in ('pale_studio', 'white'):
        raise TemplateError('background must be pale_studio or white; prepare plain, softly lit reference views')
    if 'beard' in spec and type(spec['beard']) is not bool:
        raise TemplateError('beard must be true or false')
    return {'label': label, 'sex': sex, 'reference_age': age, 'base_body': BASE_BODY[sex],
            'provenance': {**source, 'views': provenance}, 'images': images,
            'mouth': mouth, 'beard': spec.get('beard', False), 'background': background,
            'clothing_boundaries': boundaries}


def pack_sheet(reference, cell=1024):
    """Letterbox each view; labels/margins were excluded by explicit source crops."""
    sheet = Image.new('RGB', (cell * 3, cell * 2), 'white')
    views = []
    for i, name in enumerate(VIEW_NAMES):
        source = reference['images'][name]
        # Enlarging a small original invents no detail and makes the baker's
        # per-view hair/colour work much more expensive. Keep native pixels.
        image = source.copy() if max(source.size) <= cell else ImageOps.contain(source, (cell, cell), Image.Resampling.LANCZOS)
        x, y = i % 3 * cell, i // 3 * cell
        left, top = (cell - image.width) // 2, (cell - image.height) // 2
        x, y = x + left, y + top
        sheet.paste(image, (x, y))
        # White packing margins are not part of a photograph. In particular,
        # do not let them become the pale-studio background detector's edges.
        view = {'name': name, 'crop_px': [x, y, x + image.width, y + image.height]}
        if name in ('left45', 'left', 'right45', 'right'):
            view['turn_deg'] = {'left45': -45, 'left': -90, 'right45': 45, 'right': 90}[name]
        if name == 'front' and reference['mouth'] == 'open':
            view.update(camera='upper_face', mouth='open')
        if name in reference.get('clothing_boundaries', {}):
            # The metadata boundary is in that original crop, not the labelled
            # sheet or the unused packing margin.
            view['clothing_below_px'] = y + reference['clothing_boundaries'][name] * image.height / source.height
        views.append(view)
    return sheet, views


def scale_skin(skin, sizes):
    """Scale pixel locations, never metres, UVs, colours or expression deltas."""
    out = copy.deepcopy(skin)
    old_w, old_h = out['size_px']
    new_w, new_h = sizes[out['map']]
    sx, sy = new_w / old_w, new_h / old_h
    pair = lambda p: [p[0] * sx, p[1] * sy]
    rect = lambda p: [p[0] * sx, p[1] * sy, p[2] * sx, p[3] * sy]
    out['size_px'] = [new_w, new_h]
    for r in out['rects']:
        r['px'] = rect(r['px'])
    out['mask']['px'] = pair(out['mask']['px'])
    if out.get('grow'):
        out['grow']['normal_px'] = pair(out['grow']['normal_px'])
        # Imported photographs reuse the existing head at each LOD. No extra
        # tessellation mask is admitted by this package format's first version.
        out['grow'].pop('fine', None)
    if out.get('eyes'):
        if abs(sx - sy) > 1e-9:
            raise TemplateError('the skin atlas must keep a uniform scale for its iris patches')
        out['eyes']['px'] = pair(out['eyes']['px'])
        out['eyes']['size'] *= sx
    if out.get('front'):
        front = out['front']
        old_fw, old_fh = front['size_px']
        fw, fh = sizes[front['map']]
        fx, fy = fw / old_fw, fh / old_fh
        for k in ('colour_px', 'shown_px', 'kind_px'):
            p = front[k]
            front[k] = [p[0] * fx, p[1] * fy, p[2] * fx, p[3] * fy]
        front['size_px'] = [fw, fh]
    return out


def image_bytes(image):
    output = io.BytesIO()
    image.convert('RGB').save(output, format='PNG', compress_level=6)
    return output.getvalue()


def derivatives(skin, images):
    skins, files, payload = {}, {}, {}
    for tier, edge in TIERS.items():
        sizes = {}
        for key, image in images.items():
            scale = min(1, edge / max(image.size))
            size = tuple(max(1, round(v * scale)) for v in image.size)
            cooked = image if size == image.size else image.resize(size, Image.Resampling.LANCZOS)
            data = image_bytes(cooked)
            fid = f'{key}-{tier}'
            sizes[key] = list(size)
            files[fid] = {'mime': 'image/png', 'size_px': list(size), 'sha256': digest(data)}
            payload[fid] = base64.b64encode(data).decode('ascii')
        scaled = scale_skin(skin, sizes)
        scaled['map'] += '-' + tier
        if scaled.get('front'):
            scaled['front']['map'] += '-' + tier
        skins[tier] = scaled
    return skins, files, payload


def make_package(*, label, sex, age, source, values, skin, images, quality, build=None):
    if len(images) > 2 or set(images) - {'skin', 'front'} or 'skin' not in images:
        raise TemplateError('package images must be the skin atlas and optional front image')
    if not values or len(values) > 96:
        raise TemplateError('a package needs fitted face values')
    header = read_json(WEB / 'hm08_variation_kit.json')
    allowed = {a['id'] for a in header['axes'] if not a.get('drive') and a.get('scope') == 'face' and a.get('sex', sex) == sex}
    allowed.update(('head_shape', 'head_shape.option', 'forehead_height'))
    for key, value in values.items():
        if key not in allowed or type(value) not in (int, float) or not math.isfinite(value):
            raise TemplateError('face values must be finite named morph coefficients')
        if key == 'head_shape.option':
            if int(value) != value or not 0 <= value <= 6:
                raise TemplateError('head_shape.option is outside the shared kit')
        elif not -1 <= value <= 1:
            raise TemplateError(f'{key}: fitted morph is outside [-1, 1]')
    if build is not None and (not isinstance(build, dict) or set(build) - set(BUILD_KEYS)
                              or any(type(v) not in (int, float) or not math.isfinite(v) or not -1 <= v <= 1 for v in build.values())):
        raise TemplateError('reviewed build calibration is limited to five existing [-1, 1] coefficients')
    skins, file_meta, payload = derivatives(skin, images)
    manifest = {'version': 1, 'label': label, 'sex': sex, 'base_body': BASE_BODY[sex], 'reference_age': age,
                'provenance': source, 'face': {'values': values, **({'build': build} if build else {})},
                'skins': skins, 'files': file_meta, 'quality': quality}
    manifest_text = json.dumps(manifest, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
    package = {'format': FORMAT, 'manifest': manifest_text, 'sha256': digest(manifest_text.encode('utf-8')), 'files': payload}
    encoded = json.dumps(package, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode('utf-8') + b'\n'
    if len(encoded) > MAX_PACKAGE_BYTES:
        raise TemplateError(f'package is {len(encoded)} bytes; maximum is {MAX_PACKAGE_BYTES}')
    return package, encoded


def export_person(person):
    """Repackage an existing reviewed fit; never pretend this export is a new fit."""
    if not re.fullmatch(r'[a-zA-Z0-9_-]{1,160}', person):
        raise TemplateError('invalid person ID')
    found = []
    for suffix in ('', '_1835', '_1871'):
        registry = read_json(WEB / f'hm08_variation_persons{suffix}.json')
        if person in registry['persons']:
            found.append(registry['persons'][person])
    # A scene's table also carries exact copies of its main-table rows (T-3873).
    # Replication does not add a person/year binding; a differing row still does.
    if not found or any(replica != found[0] for replica in found[1:]):
        raise TemplateError('export requires one exact reviewed person/year binding')
    row = found[0]
    portrait = read_json(ROOT / f'data/humans/variation/portraits/{person}.json')
    record = read_json(ROOT / f'data/humans/variation/skins/{person}.json')
    fit = read_json(ROOT / f'data/humans/variation/fits/{person}.json')
    source = read_json(ROOT / f'data/sources/{record["source"]}.json')
    if (row.get('face', {}).get('values') != fit.get('values')
            or record.get('fit_values_sha256') != digest(json.dumps(fit['values'], sort_keys=True).encode())):
        raise TemplateError('reviewed skin and compiled face no longer share the same fit')
    if not row.get('skin') or str(record.get('scene')) != str(row.get('scene')) or record.get('person_id') != person:
        raise TemplateError('reviewed skin does not match the exact person/year')
    provenance = source_metadata({'source_id': record['source'], 'citation': source.get('citation'),
                                  'url': source.get('url', ''), 'rights': source.get('rights_status')})
    # Export knows the existing derivative, not the unpublished original upload.
    # Conservatively retain reconstructed lineage to the recorded source sheet.
    provenance['views'] = [{'view': v['name'], 'sha256': record['sheet']['sha256'], 'size_px': record['sheet']['size_px'],
                            'crop_px': v['crop_px'], 'kind': 'reconstructed', 'derived_from': [record['sheet']['sha256']]}
                           for v in record['views']]
    keep = ('size_px', 'rects', 'mask', 'tint', 'gain', 'grow', 'lid', 'teeth', 'eyes')
    skin = {k: copy.deepcopy(row['skin'][k]) for k in keep if k in row['skin']}
    skin['map'] = 'skin'
    image = WEB / row['skin']['map']
    if digest(image.read_bytes()) != record['texture']['sha256']:
        raise TemplateError('reviewed skin texture hash differs')
    images = {'skin': Image.open(image).convert('RGB')}
    if row['skin'].get('front'):
        skin['front'] = {k: copy.deepcopy(v) for k, v in row['skin']['front'].items() if k != 'map'}
        skin['front']['map'] = 'front'
        file = WEB / row['skin']['front']['map']
        if digest(file.read_bytes()) != record['texture']['front']['sha256']:
            raise TemplateError('reviewed front texture hash differs')
        images['front'] = Image.open(file).convert('RGB')
    if row['skin'].get('smile'):
        skin['smile'] = {k: copy.deepcopy(row['skin']['smile'][k]) for k in ('vertices', 'delta')}
    sex = portrait['sex']
    build = {k: v for k, v in (portrait.get('likeness', {}).get('build') or {}).items() if k in BUILD_KEYS}
    compiled_build = {k: v for k, v in (row.get('looks', {}).get('build') or {}).items() if k in BUILD_KEYS}
    if build != compiled_build:
        raise TemplateError('reviewed portrait and compiled row have different head/body build calibration')
    quality = {'fit_mode': 'reviewed_export', 'profile_fitted': bool(portrait.get('fit_views')),
               'exported_person_id': person, 'exported_scene': str(row['scene']),
               'limits': ['This exports a previously reviewed mapping; it does not perform a new fit.', *LIMITS[:2], LIMITS[3]]}
    if not quality['profile_fitted']:
        quality['limits'].append(LIMITS[2])
    if build:
        quality['limits'].append('The original reviewed build calibration is retained because it also shaped the fitted head.')
    return make_package(label=f'Reviewed face: {person}'[:100], sex=sex, age=portrait['age_at_picture_years'],
                        source=provenance, values=copy.deepcopy(fit['values']), skin=skin, images=images, quality=quality, build=build)


def portable_skin(tone, grown, baker):
    """The renderer's compiled layout, built without texture_block's file writes."""
    skin = {'map': 'skin', 'size_px': list(baker.TEXTURE_PX),
            'rects': [{'uv': list(r['uv']), 'px': list(r['px'])} for r in baker.RECTS],
            'mask': copy.deepcopy(baker.MASK), 'tint': [round(float(a / max(b, 1e-4)), 4) for a, b in zip(tone[0], tone[1])],
            'gain': 1, 'grow': {'reach_m': round(grown['max_m'], 4), 'from_m': [round(float(x), 4) for x in grown['mid']],
                               'axis_m': baker.GROW_AXIS_M, 'normal_px': list(baker.SHAPE_PX)}}
    if grown.get('lids'):
        skin['lid'] = grown['lids']['rest']
    if grown.get('eyes'):
        skin['eyes'] = {'px': list(baker.EYES['px']), 'size': baker.EYES['size'],
                        'white_srgb': [round(float(c), 3) for c in grown['eyes']['white']]}
    skin['front'] = {'map': 'front', **baker.front_layout(),
                     **{k: [round(float(c), 5) for c in grown['front'][k]] for k in ('u', 'v', 'toward')}}
    if grown.get('teeth'):
        skin['teeth'] = {'grid': list(baker.TEETH['grid']), 'bone': 'head',
                         'at_m': [[round(float(c), 5) for c in q] for q in grown['teeth']['at']],
                         'uv': [[round(float(c), 5) for c in q] for q in grown['teeth']['uv']]}
    if grown.get('smile'):
        skin['smile'] = {'vertices': [int(i) for i in grown['smile']['vertices']],
                         'delta': [int(c) for c in grown['smile']['moves'].ravel()]}
    return skin


def detector_crops(size, name):
    """Bounded same-view retries, all at the detector's normal confidence.

    A true profile can leave most of its detector frame as rear hair. Cropping
    that margin gives the detector the same face at a useful scale; it does not
    substitute a view of the other side or generate unobserved source pixels.
    """
    w, h = size
    crops = [[0, 0, w, h]]
    if name == 'right':
        crops.append([round(w * .25), round(h * .1), w, round(h * .9)])
    elif name == 'left':
        crops.append([0, round(h * .1), round(w * .75), round(h * .9)])
    crops.append([round(w * .1), round(h * .05), round(w * .9), round(h * .9)])
    return crops


def original_points(landmarks, crop, sheet_origin):
    x0, y0, x1, y1 = crop
    ox, oy = sheet_origin
    points = [[round(ox + x0 + float(p.x) * (x1 - x0), 1),
               round(oy + y0 + float(p.y) * (y1 - y0), 1)] for p in landmarks]
    if len(points) != 478 or any(not math.isfinite(v) for p in points for v in p):
        raise TemplateError('the detector did not return 478 finite facial landmarks')
    return points


def detect_views(rec, sheet_path, model):
    import mediapipe as mp
    from mediapipe.tasks import python as mpt
    from mediapipe.tasks.python import vision
    import numpy as np

    options = vision.FaceLandmarkerOptions(base_options=mpt.BaseOptions(model_asset_path=str(model)), num_faces=2)
    reads = []
    with Image.open(sheet_path) as source:
        sheet = source.convert('RGB')
    with vision.FaceLandmarker.create_from_options(options) as detector:
        for view in rec['views']:
            if view['name'] == 'back':
                continue
            sx, sy, ex, ey = view['crop_px']
            image = sheet.crop((sx, sy, ex, ey))
            for attempt, crop in enumerate(detector_crops(image.size, view['name'])):
                cut = image.crop(crop)
                # Match the named-portrait detector's double-size read. The
                # inverse below uses original crop pixels, never these pixels.
                big = cut.resize((cut.width * 2, cut.height * 2), Image.Resampling.LANCZOS)
                found = detector.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(np.asarray(big))))
                if len(found.face_landmarks) > 1:
                    raise TemplateError(f'{view["name"]}: more than one face; provide one person in this view')
                if not found.face_landmarks:
                    continue
                view['points_px'] = original_points(found.face_landmarks[0], crop, (sx, sy))
                reads.append({'view': view['name'], 'method': 'full_view' if attempt == 0 else 'same_view_crop',
                              'crop_px': crop, 'input_size_px': [big.width, big.height]})
                break
            else:
                raise TemplateError(f'{view["name"]}: no face found after bounded same-view reads; review this crop or supply a clearer reference')
    rec['detector_views'] = reads


def check_front_expression(points, mouth):
    width = math.dist(points[61], points[291])
    gap = math.dist(points[13], points[14])
    if not width > 0:
        raise TemplateError('the front view has no measurable mouth width')
    if mouth != 'open' and gap / width > .06:
        raise TemplateError('The front reference has an open mouth. Choose the open-smile expression or supply a neutral, gently closed-mouth front; teeth must not be baked onto resting lips.')


def fit_reference(reference, model, *, detector=None):
    """The same fitter/baker as named people, with all private records in memory."""
    import numpy as np
    import bake_likeness_skin as B
    import fit_portrait_face as F
    import photo_reference_fit as fast_fit

    sheet, views = pack_sheet(reference)
    person = 'private_photo_template'
    rec = {'person_id': person, 'views': views, 'lid_skin': True, 'grow': {'max_cm': 8},
           'source': reference['provenance']['source_id'], 'grade': 'reconstructed', 'background': reference['background']}
    if reference['beard']:
        rec['grow'].update(beard=True, beard_cm=3)
    with tempfile.TemporaryDirectory(prefix='chicago-photo-template-') as folder:
        path = Path(folder) / 'views.png'
        sheet.save(path)
        (detector or detect_views)(rec, path, model)
    front = next(v for v in rec['views'] if v['name'] == 'front')
    x0, y0, _, _ = front['crop_px']
    points = [[x - x0, y - y0] for x, y in front['points_px']]
    check_front_expression(points, reference['mouth'])
    table = read_json(F.MP_TABLE)['bodies'][reference['base_body']]['points']
    axes = read_json(F.PORTRAITS / ('pa1904_grey_w_l.json' if reference['sex'] == 'male' else 'pa1904_grey_mrs_w_l.json'))['axes']
    marks = [{'landmark': name, 'x': points[i][0], 'y': points[i][1], 'sigma_px': 3.5}
             for name, i in (('pupil_r', 468), ('pupil_l', 473))]
    marks += [{'landmark': f'mp_{i}', 'x': x, 'y': y,
               'sigma_px': 9 if (reference['mouth'] == 'open' or reference['beard']) and y > points[2][1] else 3.5}
              for i, (x, y) in enumerate(points) if f'mp_{i}' in table]
    portrait = {'base_body': reference['base_body'], 'sex': reference['sex'], 'age_at_picture_years': reference['reference_age'],
                'axes': axes, 'marks': marks, 'outline_yaw_deg': 0, 'grade': 'reconstructed'}
    print('Fitting frontal landmarks to the shared head…', flush=True)
    fit = fast_fit.fit(person, portrait)
    print(f'Baking six views (front landmark RMS {fit["rms_px"]} px)…', flush=True)
    head = B.fitted_head(person, portrait=portrait, fit=fit)
    try:
        tex, soft, tone, cameras, grown = B.bake(rec, np.asarray(sheet).astype(np.float32) / 255, head)
    except (ValueError, IndexError) as exc:
        raise TemplateError('The six views could not be aligned for baking; review the crop, plain background and head/neck coverage. ' + str(exc)) from exc
    atlas = B.compose(tex, soft, grown)
    layer = grown['front']['image'].copy()
    layer[:, B.FRONT['px']:] = B.linear_to_srgb(layer[:, B.FRONT['px']:])
    front_image = Image.fromarray((np.clip(layer, 0, 1) * 255 + .5).astype(np.uint8))
    skin = portable_skin(tone, grown, B)
    quality = {'fit_mode': 'new_frontal_fit', 'profile_fitted': False, 'front_rms_px': fit['rms_px'], 'limits': LIMITS.copy(),
               **({'detector_views': rec['detector_views']} if rec.get('detector_views') else {})}
    result = make_package(label=reference['label'], sex=reference['sex'], age=reference['reference_age'],
                          source=reference['provenance'], values=fit['values'], skin=skin,
                          images={'skin': atlas, 'front': front_image}, quality=quality)
    return result, {'fit': fit, 'cameras': cameras, 'landmarks': {v['name']: v.get('points_px') for v in rec['views']}}


def write_output(path, data, *, overwrite=False):
    path = Path(path)
    if path.exists() and not overwrite:
        raise TemplateError(f'{path}: already exists; use --overwrite to replace this output file')
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix='.' + path.name, delete=False) as output:
        temporary = Path(output.name)
        try:
            output.write(data)
            output.flush()
            os.fsync(output.fileno())
        except BaseException:
            temporary.unlink(missing_ok=True)
            raise
    try:
        if overwrite:
            os.replace(temporary, path)
        else:
            # link is an atomic no-replace commit; another process cannot win
            # after the earlier exists check and have its output overwritten.
            os.link(temporary, path)
            temporary.unlink()
    except BaseException:
        temporary.unlink(missing_ok=True)
        raise


def output_preflight(path, overwrite):
    path = Path(path).resolve()
    try:
        first = path.relative_to(ROOT).parts[0]
    except ValueError:
        first = None
    if first in {'assets', 'data', 'tools', 'renderers', 'generators', 'docs'}:
        raise TemplateError('put private output in work/ or outside the source tree; historical/project records are never an output target')
    if path.exists() and not overwrite:
        raise TemplateError(f'{path}: already exists; use --overwrite to replace this output file')


def dependencies(model):
    return {'python': {name: importlib.util.find_spec(name) is not None for name in ('PIL', 'numpy', 'scipy', 'mediapipe')},
            'landmark_model_exists': bool(model and Path(model).is_file()),
            'processing': 'Local Python fitting and baking; the hosted browser imports the finished package.'}


def require_processing(model):
    state = dependencies(model)
    missing = [name for name, installed in state['python'].items() if not installed]
    if missing:
        raise TemplateError('missing local processing dependencies: ' + ', '.join(missing) + '; see docs/PHOTO-FACES.md')
    if not state['landmark_model_exists']:
        raise TemplateError('new fitting requires an existing --model face_landmarker.task')


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('--reference', type=Path, help='local JSON naming six originals or sheet crops and provenance')
    mode.add_argument('--export-person', help='export a committed reviewed mapping; no new fit is claimed')
    mode.add_argument('--serve', action='store_true', help='serve the local file intake page on 127.0.0.1')
    parser.add_argument('--model', type=Path, help='existing official face_landmarker.task; required for new fitting')
    parser.add_argument('--out', type=Path, help='finished .chicagoface.json file')
    parser.add_argument('--dry-run', action='store_true', help='validate inputs and source; write no files and do not fit')
    parser.add_argument('--overwrite', action='store_true', help='replace only the named output file after a successful fit')
    parser.add_argument('--review', type=Path, help='optional local fit/camera/landmark JSON, kept outside the portable file')
    parser.add_argument('--port', type=int, default=0, help='local intake port (0 chooses an unused port)')
    args = parser.parse_args(argv)
    try:
        if args.serve:
            require_processing(args.model)
            from photo_template_server import serve
            serve(args.model, port=args.port)
            return 0
        if not args.dry_run:
            if not args.out:
                raise TemplateError('--out names the portable .chicagoface.json output')
            output_preflight(args.out, args.overwrite)
            if args.review:
                output_preflight(args.review, args.overwrite)
                if args.review.resolve() == args.out.resolve():
                    raise TemplateError('--review and --out must be different files')
        if args.export_person:
            package, encoded = export_person(args.export_person)
            review = None
        else:
            reference = read_reference(args.reference)
            if args.dry_run:
                print(json.dumps({**{k: v for k, v in reference.items() if k != 'images'},
                                  'dependencies': dependencies(args.model)}, ensure_ascii=False, indent=2))
                print('INPUT VALIDATION PASS — no fitting, assets or output files changed')
                return 0
            require_processing(args.model)
            (package, encoded), review = fit_reference(reference, args.model)
        if args.dry_run:
            print(f'EXPORT VALIDATION PASS — {len(encoded)} portable bytes; no output files changed')
            return 0
        write_output(args.out, encoded, overwrite=args.overwrite)
        if args.review and review is not None:
            write_output(args.review, json.dumps(review, ensure_ascii=False, allow_nan=False).encode() + b'\n', overwrite=args.overwrite)
        print(f'FITTED PACKAGE READY {args.out} — {len(encoded)} bytes; ID {package["sha256"]}')
        print('Import in Settings → your character → Face. This package stays on this device until explicitly shared.')
        return 0
    except (TemplateError, FileNotFoundError, KeyError, OSError, ImportError) as exc:
        print(f'PHOTO TEMPLATE REFUSED: {exc}', file=sys.stderr)
        return 2


if __name__ == '__main__':
    raise SystemExit(main())
