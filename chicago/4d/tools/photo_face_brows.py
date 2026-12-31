#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""T-4302 (H16): where each photographic face's own eyebrows lie on its sheet.

    python3 tools/photo_face_brows.py            write brows.json beside each library's review.json
    python3 tools/photo_face_brows.py --check    exit 1 if a brows.json is not of its library's sheets

WHY. A photographic face carries its eyebrows in its picture (tools/photo_face_library.py leaves
them untouched), at 240 px across the whole face: about eight pixels to a brow. Close up that is
a soft painted strip. renderers/web/js/human-hair.js grows fine hairs over it (photoBrowPiece),
and they have to root on THIS face's brow, thick or thin, straight or arched, or the face wears
two brows. Every face is warped to one mesh, so the brows of all of them fall in one small zone
of the sheet; this reads, face by face, the band of that zone the brow covers.

WHAT IS KEPT, per face: 44 bytes, base64. Three of the brow's colour (linear, 0..255), one of
how strongly it stands out of the skin (its `ink`, 0..255), then twenty for each brow: at twenty
places along it, the band's two edges across the zone, sixteenths of its width, a nibble each
(0xF0: no brow there). tools/photo_face_runtime.mjs carries the 60 characters to runtime.json.

The reading: the skin's own tone is the picture closed over the brow's width (a grey closing),
so a lid's fold or a shaded socket is skin, not brow; the brow is what is darker than that. It
is followed along from its strongest place, so a wrinkle or a lash beside it is not taken up.

--check does not read the brows again (a JPEG decodes a level differently from one library
build to the next, and a band's edge would move with it). It holds that brows.json names the
sheets it was read from by their bytes, and has a well-formed entry for every face.
"""
import argparse
import base64
import hashlib
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
LIBRARIES = ('assets/humans/web/photo_faces/pilot', 'assets/humans/web/photo_faces/children',
             'assets/humans/web/photo_faces/historical')
FORMAT = 'chicago4d_photo_face_brows_v1'
# The zone, in fractions of a face's tile (its sheet square less the padding): `across` runs
# from the forehead to the lid, `sides` are the two brows along the face's width. These, the
# counts and the face mask are human-hair.js PHOTO_BROWS's too (tools/test_photo_face_brows.mjs).
ZONE = {'across': [.292, .388], 'sides': [[.265, .49], [.51, .735]], 'places': 20, 'levels': 16}
FACE_MASK = {'centre': [0.859375, 0.515625], 'half': [0.125, 0.125]}
EMPTY = 0xF0
MAX_PX = 10       # a band is never wider than this of the tile's 240: past it, it has run into the lid


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read_brows(tile):
    """`tile`: (S, S, 3) sRGB 0..1, one face. Returns the face's 44 bytes."""
    import numpy as np
    from scipy.ndimage import gaussian_filter, grey_closing
    S = tile.shape[0]
    N, levels = ZONE['places'], ZONE['levels']
    rgb = np.where(tile <= .04045, tile / 12.92, ((tile + .055) / 1.055) ** 2.4)
    luma = gaussian_filter(rgb @ np.array([.2126, .7152, .0722]), .6 * S / 240)
    skin = gaussian_filter(grey_closing(luma, size=(round(5 * S / 240), round(15 * S / 240))), 1.2 * S / 240)
    ink = np.clip(1 - luma / np.maximum(skin, 1e-3), 0, 1)
    x0, x1 = round(ZONE['across'][0] * S), round(ZONE['across'][1] * S)
    W = x1 - x0
    out, peaks, colours = [], [], []
    for a, b in ZONE['sides']:
        ya, yb = round(a * S), round(b * S)
        z = ink[ya:yb, x0:x1]
        edges = np.linspace(0, yb - ya, N + 1).round().astype(int)
        P = np.stack([z[edges[k]:edges[k + 1]].mean(0) for k in range(N)])
        top = P[:, 1:W - 2].max(1)
        strong = float(np.median(np.sort(top)[N // 2:]))
        floor = max(.05, .4 * strong)
        lo, hi, pk = np.full(N, -1.), np.full(N, -1.), np.zeros(N)

        def band(k, near=None):
            p = P[k]
            if near is None:
                i = int(np.argmax(p[1:W - 2])) + 1
            else:
                s, e = max(1, round(near) - 4), min(W - 2, round(near) + 5)
                i = s + int(np.argmax(p[s:e]))
            if p[i] < floor:
                return False
            th, s, e = max(.03, .45 * p[i]), i, i
            while s > 0 and p[s - 1] > th and i - s < MAX_PX * S / 240 * .6:
                s -= 1
            while e < W - 1 and p[e + 1] > th and e - s + 1 < MAX_PX * S / 240:
                e += 1
            lo[k], hi[k], pk[k] = s, e + 1, p[i]
            return True

        keep = np.zeros(N, bool)
        seed = int(np.argmax(gaussian_filter(top, 1.5)))
        if strong >= .05 and band(seed):
            keep[seed] = True
            for step in (1, -1):
                k, c, miss = seed + step, (lo[seed] + hi[seed]) / 2, 0
                while 0 <= k < N and miss < 2:
                    if band(k, c):
                        keep[k], c, miss = True, (lo[k] + hi[k]) / 2, 0
                    else:
                        miss += 1
                    k += step
        idx = np.where(keep)[0]
        if len(idx) < 5:
            keep[:] = False
        else:
            for k in range(idx[0], idx[-1] + 1):     # one place missed between two kept: the band runs through it
                if not keep[k]:
                    s, e = max(j for j in idx if j < k), min(j for j in idx if j > k)
                    w = (k - s) / (e - s)
                    lo[k], hi[k], pk[k], keep[k] = lo[s] + (lo[e] - lo[s]) * w, hi[s] + (hi[e] - hi[s]) * w, floor, True
        side = []
        for k in range(N):
            if not keep[k]:
                side.append(EMPTY)
                continue
            s = int(np.clip(round(lo[k] / W * levels), 0, levels - 1))
            e = int(np.clip(round(hi[k] / W * levels) - 1, s, levels - 1))
            side.append(s << 4 | e)
        out.append(side)
        if keep.any():
            peaks.append(float(pk[keep].mean()))
            m = np.zeros(z.shape, bool)
            for k in np.where(keep)[0]:
                m[edges[k]:edges[k + 1], int(lo[k]):int(np.ceil(hi[k]))] = True
            m &= z > .5 * pk[keep].mean()
            if m.any():
                px = rgb[ya:yb, x0:x1][m]
                lum = px @ np.array([.2126, .7152, .0722])
                colours.append(px[lum <= np.median(lum)].mean(0))     # the hairs, not the skin between them
    strength = sum(peaks) / len(peaks) if peaks else 0
    colour = np.mean(colours, 0) if colours else np.zeros(3)
    head = [int(np.clip(round(float(v) * 255), 0, 255)) for v in colour] + [int(np.clip(round(strength * 255), 0, 255))]
    return bytes(head + out[0] + out[1])


def well_formed(text):
    try:
        raw = base64.b64decode(text, validate=True)
    except Exception:
        return False
    if len(raw) != 4 + 2 * ZONE['places']:
        return False
    return all(b == EMPTY or (b >> 4) <= (b & 15) for b in raw[4:])


def sheets_of(review, base):
    return {p['textures']['full']['file']: sha(base / p['textures']['full']['file']) for p in review['pages']}


def build(base):
    import numpy as np
    from PIL import Image
    review = json.loads((base / 'review.json').read_text())
    mask = review['face_mask']
    if mask['centre'] != FACE_MASK['centre'] or mask['half'] != FACE_MASK['half']:
        raise SystemExit(f'{base}: the face mask moved; the brows\' zone was measured on {FACE_MASK}')
    T, P = review['tile_px'], review['padding_px']
    pages, faces = {}, {}
    for f in review['faces']:
        page = review['pages'][f['page']]
        name = page['textures']['full']['file']
        if name not in pages:
            pages[name] = Image.open(base / name).convert('RGB')
        x, y = (f['page_index'] % page['cols']) * T, (f['page_index'] // page['cols']) * T
        tile = np.asarray(pages[name].crop((x + P, y + P, x + T - P, y + T - P)), dtype=float) / 255
        if f['id'] in faces:
            raise SystemExit(f'{base}: two faces named {f["id"]}')
        faces[f['id']] = base64.b64encode(read_brows(tile)).decode()
    head = {'format': FORMAT, 'zone': ZONE, 'face_mask': FACE_MASK, 'sheets_sha256': sheets_of(review, base)}
    return json.dumps(head)[:-1] + ',"faces":{\n' + ',\n'.join(f'{json.dumps(k)}:{json.dumps(v)}' for k, v in faces.items()) + '\n}}\n'


def check(base):
    file = base / 'brows.json'
    if not file.exists():
        return f'{base.name}: no brows.json; run python3 tools/photo_face_brows.py'
    held, review = json.loads(file.read_text()), json.loads((base / 'review.json').read_text())
    if held.get('format') != FORMAT or held.get('zone') != ZONE or held.get('face_mask') != FACE_MASK:
        return f'{base.name}: brows.json is of another zone or format'
    if held.get('sheets_sha256') != sheets_of(review, base):
        return f'{base.name}: brows.json was read from other sheets than the library now has; run python3 tools/photo_face_brows.py'
    ids = [f['id'] for f in review['faces']]
    if list(held['faces']) != ids:
        return f'{base.name}: brows.json does not list the library\'s faces, in its order'
    bad = [k for k, v in held['faces'].items() if not well_formed(v)]
    if bad:
        return f'{base.name}: malformed brows for {bad[:3]}'
    return None


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--check', action='store_true')
    args = ap.parse_args()
    bad = 0
    for lib in LIBRARIES:
        base = ROOT / lib
        if args.check:
            why = check(base)
            if why:
                print('STALE:', why, file=sys.stderr)
                bad += 1
            else:
                print(f'PASS: {lib}/brows.json is of its library\'s sheets, a well-formed entry for every face')
            continue
        text = build(base)
        (base / 'brows.json').write_text(text)
        faces = json.loads(text)['faces']
        bare = sum(1 for v in faces.values() if base64.b64decode(v)[4:] == bytes([EMPTY]) * 2 * ZONE['places'])
        print(f'wrote {lib}/brows.json ({len(text)} bytes, {len(faces)} faces, {bare} with no brow read)')
    sys.exit(1 if bad else 0)


if __name__ == '__main__':
    main()
