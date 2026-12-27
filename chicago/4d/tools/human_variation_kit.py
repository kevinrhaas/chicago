#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""T-3412: one shared kit of body and face deltas from pinned CC0 MakeHuman targets.

Every drawn person shares one hm08 body, so before this they shared one face. The axes in
data/humans/variation/axes.json name MakeHuman's own graphical targets (nose length, jaw,
weight, macro age...). This tool carries each target's per-vertex deltas from MakeHuman's
source pose onto the engineering T-pose every web body is bound in, and writes them, sparse
and quantised, over the 14,517 UV-split body vertices of prepared.json:

    assets/humans/web/hm08_variation_kit.bin    reference positions + every axis half
    assets/humans/web/hm08_variation_kit.json   the table of contents the renderer reads

The renderer (renderers/web/js/human-variation.js) maps any LOD's body, garments, hair and
eyes onto those reference vertices at load and adds a person's seeded weights of each axis.

Carrying a delta to the T-pose. prepare() bends the arms and legs of the source pose by a
blend of rigid bone rotations, then scales to metres. The per-vertex linear part of that map
is recovered here as the similarity transform (rotation and scale) that best takes each
source vertex's two-ring neighbourhood onto the same neighbourhood in prepared.json, so a
delta on a straightened arm turns with the arm. No MakeHuman program logic is used.

    python3 tools/human_variation_kit.py            # write the kit
    python3 tools/human_variation_kit.py --check    # rebuild in memory, compare bytes
    python3 tools/human_variation_kit.py --vendor DIR   # copy the targets from a MakeHuman
                                                        # checkout at the pinned commit
"""
import argparse, functools, hashlib, json, pathlib, sys

import numpy as np

import face_library
import finery_words  # T-3553: a dress's own words drawn as its cloth

ROOT = pathlib.Path(__file__).resolve().parents[1]
MH = ROOT / 'assets/authored/humans/makehuman_hm08'
AXES = ROOT / 'data/humans/variation/axes.json'
MANIFEST = MH / 'SOURCE-variation.json'
OUT_BIN = ROOT / 'assets/humans/web/hm08_variation_kit.bin'
OUT_JSON = ROOT / 'assets/humans/web/hm08_variation_kit.json'
PERSONS = ROOT / 'assets/humans/web/hm08_variation_persons.json'  # beside the kit: humans.js reads both from its asset base
# T-3556: a scene whose townspeople are thousands keeps their rows in a table of its own, which only
# that scene fetches (humans.js SCENE_PERSONS): everyone drawn only from its inside file.
# T-3873: and that table carries the scene's other people too (copies of their rows in PERSONS), so
# the scene fetches it ALONE. PERSONS is 1812's and 1904's people (0.26 MB on the wire) and an 1835
# or 1871 visitor draws none of them, yet every 1835 first visit downloaded it whole at boot.
SCENE_PERSONS = {'1835': ROOT / 'assets/humans/web/hm08_variation_persons_1835.json',
                 # T-3690: the 1871 city's carded people (tools/town_people_1871.py).
                 '1871': ROOT / 'assets/humans/web/hm08_variation_persons_1871.json'}
FITS = ROOT / 'data/humans/variation/fits'
TRACES = ROOT / 'data/humans/variation/traces'   # T-3553
LOOKS = ROOT / 'data/humans/variation/looks'   # T-3491: complexion, hair, eyes, stature
SKINS = ROOT / 'data/humans/variation/skins'   # T-3553: a stand-in's pictures baked as the fitted face's own skin
WEB = ROOT / 'assets/humans/web'
DRESS = ROOT / 'data/humans/variation'   # T-3506/T-3522: dress_1812_*.json, each person's own dress, hat and hair
RESIDENTS = {'1812': ROOT / 'data/residents_1812', '1835': ROOT / 'data/residents', '1871': ROOT / 'data/residents_1871',
             '1904': ROOT / 'data/residents_1904'}
COMMIT = 'a8bc2d54ff0ac92e78ff71431b1023eda42bf482'
RAW = f'https://raw.githubusercontent.com/makehumancommunity/makehuman/{COMMIT}/makehuman/data/targets/'
REF_UNIT_M = 1e-4      # reference positions: int16 tenths of a millimetre (|x| < 3.2 m)
DELTA_UNIT_M = 1e-5    # deltas: int16 hundredths of a millimetre (|d| < 0.32 m)
DROP_M = 2e-5          # a vertex an axis moves less than 0.02 mm is left out of that half


def target_files(axes):
    files = []
    for a in axes['axes']:
        for k in ('pos', 'neg', 'young', 'old'):
            files += a.get(k, [])
        for o in a.get('options', []):
            files += o
    # T-3553: the expression units a smile is fitted with (tools/bake_likeness_skin.py); pinned
    # with the axes' targets, not built into the kit.
    files += (axes.get('expressions') or {}).get('units', [])
    return sorted(set(files))


def vendor(src_dir, axes):
    """Copy each target named by axes.json from a MakeHuman checkout and record its pin."""
    src = pathlib.Path(src_dir) / 'makehuman/data/targets'
    base = json.loads((MH / 'SOURCE.json').read_text())
    pinned = {r['path']: r for r in base['files']}
    rows = []
    for rel in target_files(axes):
        path = f'makehuman/data/targets/{rel}'
        data = (src / rel).read_bytes()
        if 'explicitly released as CC0' not in data.decode():
            raise SystemExit(f'{rel}: no CC0 header')
        if path in pinned:
            if pinned[path]['sha256'] != hashlib.sha256(data).hexdigest():
                raise SystemExit(f'{rel}: differs from the copy SOURCE.json already pins')
        else:
            dest = MH / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
        rows.append({'path': path, 'sha256': hashlib.sha256(data).hexdigest(), 'bytes': len(data),
                     'url': RAW + rel})
    MANIFEST.write_text(json.dumps({
        'repository': 'https://github.com/makehumancommunity/makehuman', 'commit': COMMIT,
        'asset_license': 'CC0-1.0', 'code_copied': False, 'ticket': 'T-3412',
        'notes': ['Graphical target files only, each carrying its own CC0 header; read by tools/human_variation_kit.py',
                  'Files SOURCE.json already pins (the macro age targets) are listed here again, unchanged, so one manifest names every input of the kit'],
        'files': rows}, indent=1) + '\n')
    print(f'vendored {len(rows)} targets into {MH.relative_to(ROOT)}')


def read_obj(path):
    verts, faces = [], []
    group = ''
    for line in path.read_text().splitlines():
        f = line.split()
        if not f:
            continue
        if f[0] == 'v':
            verts.append([float(x) for x in f[1:4]])
        elif f[0] == 'g':
            group = f[1]
        elif f[0] == 'f' and group == 'body':
            faces.append([int(x.split('/')[0]) - 1 for x in f[1:]])
    return np.array(verts), faces


def read_target(path, n):
    d = np.zeros((n, 3))
    for line in path.read_text().splitlines():
        if not line.strip() or line.lstrip().startswith('#'):
            continue
        i, x, y, z = line.split()
        d[int(i)] = (float(x), float(y), float(z))
    return d


def local_frames(src, posed_by_source, faces):
    """Per source vertex: the similarity (s, R) taking its 2-ring in the source pose to the T-pose."""
    used = sorted(posed_by_source)
    ring = {v: set() for v in used}
    for f in faces:
        for a in f:
            ring[a].update(f)
    two = {v: set().union(*(ring[u] for u in ring[v])) - {v} for v in used}
    width = max(len(s) for s in two.values())
    idx = np.array(used)
    nb = np.full((len(used), width), -1)
    for k, v in enumerate(used):
        row = sorted(two[v]); nb[k, :len(row)] = row
    P = np.zeros((len(src), 3))
    for v, p in posed_by_source.items():
        P[v] = p
    mask = (nb >= 0)[..., None]
    A = (src[np.where(nb >= 0, nb, 0)] - src[idx][:, None]) * mask
    B = (P[np.where(nb >= 0, nb, 0)] - P[idx][:, None]) * mask
    H = np.einsum('kni,knj->kij', A, B)
    U, S, Vt = np.linalg.svd(H)
    D = np.ones((len(used), 3)); D[:, 2] = np.sign(np.linalg.det(np.einsum('kji,klj->kil', Vt, U)))
    R = np.einsum('kji,kj,klj->kil', Vt, D, U)      # R = V diag(D) U^T
    s = (S * D).sum(1) / (A * A).sum((1, 2))
    frames = {}
    for k, v in enumerate(used):
        frames[v] = (s[k], R[k])
    return frames


def target_deltas():
    """How a pinned target moves the kit's vertices: a function of a list of target files giving
    their summed delta (metres, the engineering T-pose, the kit's vertex order), with the kit's
    own positions and the prepared mesh they came from. The kit is built with it, and
    tools/bake_likeness_skin.py reads the expression units through it (T-3553)."""
    manifest = json.loads(MANIFEST.read_text())
    pins = {r['path']: r for r in manifest['files']}
    src, faces = read_obj(MH / 'makehuman/data/3dobjs/base.obj')
    prepared = json.loads((MH / 'prepared.json').read_text())['meshes'][0]
    positions = np.array(prepared['positions_m'])
    source_of = np.array(prepared['source_vertex_indices'])
    posed = {int(v): positions[k] for k, v in enumerate(source_of)}
    frames = local_frames(src, posed, faces)
    # prepare() scales uniformly; only its rotations blend, so one scale serves every vertex
    # (a 2-ring's own fit wanders +-10 % where the bend shears it).
    S = np.full(len(source_of), float(np.median([s for s, _ in frames.values()])))
    R = np.array([frames[int(v)][1] for v in source_of])

    cache = {}

    def delta(files):
        total = np.zeros((len(src), 3))
        for rel in files:
            path = f'makehuman/data/targets/{rel}'
            if path not in pins:
                raise SystemExit(f'{rel}: not pinned in {MANIFEST.name}; run --vendor')
            if path not in cache:
                data = (MH / path).read_bytes()
                if hashlib.sha256(data).hexdigest() != pins[path]['sha256']:
                    raise SystemExit(f'{rel}: checksum differs from its pin')
                cache[path] = read_target(MH / path, len(src))
            total += cache[path]
        # into the T-pose, metres, over the UV-split vertices
        return S[:, None] * np.einsum('kij,kj->ki', R, total[source_of])

    return delta, positions, prepared


def build():
    axes = json.loads(AXES.read_text())
    delta, positions, prepared = target_deltas()
    chunks, offset = [], 0

    def put(arr):
        nonlocal offset
        b = arr.tobytes(); start = offset
        chunks.append(b); offset += len(b)
        return start

    ref = np.round(positions / REF_UNIT_M).astype('<i2')
    if np.abs(positions / REF_UNIT_M).max() >= 32767:
        raise SystemExit('reference positions overflow int16')
    # Texture coordinates in glTF's convention (v down), as every web export carries them: a
    # LOD's body vertex is matched to the kit by its UV, which survives the exporter's vertex
    # reordering and the simplifier (positions alone confuse lips and eyelids).
    uvs = np.array(prepared['uvs'])
    uvq = np.round(np.stack([uvs[:, 0], 1 - uvs[:, 1]], 1) * 65535).astype('<u2')
    toc = {'refs': {'offset': put(ref), 'count': len(positions)}, 'uvs': {'offset': put(uvq), 'count': len(uvs)}}

    def half(d):
        n = np.linalg.norm(d, axis=1)
        keep = np.nonzero(n >= DROP_M)[0]
        q = np.round(d[keep] / DELTA_UNIT_M)
        if np.abs(q).max(initial=0) >= 32767:
            raise SystemExit('a delta overflows int16')
        return {'count': int(len(keep)), 'index': put(keep.astype('<u2')), 'delta': put(q.astype('<i2')),
                'max_m': round(float(n.max(initial=0)), 5)}

    out_axes = []
    for a in axes['axes']:
        row = {k: a[k] for k in ('id', 'scope', 'spread', 'drive', 'sex', 'draw_as', 'rest') if k in a}
        row['kind'] = a.get('kind', 'signed')
        if row['kind'] == 'one_of':
            row['options'] = [half(delta(o)) for o in a['options']]
        elif row['kind'] == 'age_macro':
            # old minus young, the three upstream categories equally
            row['pos'] = half((delta(a['old']) - delta(a['young'])) / len(a['old']))
        else:
            row['pos'] = half(delta(a['pos']))
            if 'neg' in a:
                row['neg'] = half(delta(a['neg']))
        out_axes.append(row)
    blob = b''.join(chunks)
    header = {
        'format': 'chicago4d_human_variation_kit_v1', 'ticket': 'T-3412', 'liberty': axes['liberty'],
        'license': 'CC0-1.0', 'generated_by': 'tools/human_variation_kit.py',
        'basis': 'Deltas of pinned CC0 MakeHuman hm08 graphical targets carried onto the engineering T-pose of prepared.json; quantised and sparse. A depiction ingredient, not a measurement of any person.',
        'vertex_count': len(positions), 'ref_unit_m': REF_UNIT_M, 'delta_unit_m': DELTA_UNIT_M,
        'bin': OUT_BIN.name, 'bin_bytes': len(blob), 'bin_sha256': hashlib.sha256(blob).hexdigest(),
        'axes_sha256': hashlib.sha256(AXES.read_bytes()).hexdigest(),
        'manifest_sha256': hashlib.sha256(MANIFEST.read_bytes()).hexdigest(),
        'limit': axes['limit'], 'height': axes['height'], 'age': {k: v for k, v in axes['age'].items() if k != 'basis'},
        'assets': {k: {kk: vv for kk, vv in v.items() if kk != 'basis'} for k, v in axes['assets'].items()},
        **toc, 'axes': out_axes,
    }
    # T-3553: the library of faces for people with no pictures of their own (tools/face_library.py).
    faces = face_library.kit_block()
    if faces:
        header['faces'] = faces
    return blob, (json.dumps(header, indent=1) + '\n').encode()


def drawn_people():
    """Every person a figure is drawn for: standing instances and driven loops."""
    out = {}
    for path in sorted((ROOT / 'data/humans/instances').glob('*/hi_*.json')):
        inst = json.loads(path.read_text())
        if inst.get('person_id'):
            d = out.setdefault(inst['person_id'], {'scene': str(inst['scene']), 'drawn_as': []})
            d['drawn_as'].append(path.relative_to(ROOT).as_posix())
            d.setdefault('scenes', set()).add(str(inst['scene']))
            d.setdefault('bodies', []).append((inst.get('appearance') or {}).get('asset_id'))
    loops = json.loads((ROOT / 'data/transport/driven/loops.json').read_text())
    for row in loops.get('rows', []):
        if row.get('person_id'):
            d = out.setdefault(row['person_id'], {'scene': str(row['scene']), 'drawn_as': []})
            d['drawn_as'].append(f"data/transport/driven/loops.json#{row['id']}")
            d.setdefault('scenes', set()).add(str(row['scene']))
            d.setdefault('bodies', []).append(row.get('driver_asset'))
    # Carded people drawn only when asked for at their door (T-3500): their figure is built
    # then, from the same row as anyone's.
    for scene in RESIDENTS:
        inside = ROOT / f'data/humans/inside_{scene}.json'
        for row in json.loads(inside.read_text()).get('people', []) if inside.exists() else []:
            d = out.setdefault(row['person'], {'scene': scene, 'drawn_as': []})
            d['drawn_as'].append(f"data/humans/inside_{scene}.json#{row['person']}")
            d.setdefault('scenes', set()).add(scene)
            d.setdefault('bodies', []).append(row.get('asset_id'))
    # T-1407: the hands aboard the 1835 vessels and on the harbour piers, who keep no house.
    fleet = json.loads((ROOT / 'data/boats/vessels_1835.json').read_text())
    for place in fleet['vessels'] + fleet['works']:
        for hand in place.get('hands') or []:
            d = out.setdefault(hand['person'], {'scene': '1835', 'drawn_as': []})
            d['drawn_as'].append(f"data/boats/vessels_1835.json#{hand['person']}")
            d.setdefault('scenes', set()).add('1835')
            d.setdefault('bodies', []).append(hand['asset_id'])
    for path in sorted(FITS.glob('*.json')) if FITS.exists() else []:
        fit = json.loads(path.read_text())
        # A fitted face is carried for the person whether or not a figure draws them yet.
        out.setdefault(fit['person_id'], {'scene': str(fit['scene']), 'drawn_as': []})
    # Former residents keep their researched appearance on the card, without an actor
    # in a year in which they no longer lived here.
    prairie = ROOT / 'data/humans/prairie_1904.json'
    if prairie.exists():
        for row in json.loads(prairie.read_text())['people']:
            if row.get('asset_id'):
                out.setdefault(row['person'], {'scene': '1904', 'drawn_as': []})
    return out


_ROWS, _HOUSEHOLDS = {}, {}


def person_record(pid, scene):
    if scene not in _ROWS:
        people = json.loads((ROOT / f'data/sidecars/{scene}/people.json').read_text())
        _ROWS[scene] = {r['id']: r for r in (people['people'] if isinstance(people, dict) else people)}
    row = _ROWS[scene].get(pid)
    if row is None:
        raise SystemExit(f'{pid}: not in data/sidecars/{scene}/people.json')
    key = (scene, row['file'])
    if key not in _HOUSEHOLDS:
        _HOUSEHOLDS[key] = json.loads((RESIDENTS[scene] / row['file']).read_text())
    return next(p for p in _HOUSEHOLDS[key]['persons'] if p['id'] == pid), row['file']


_LOOK_SETS = None


def look_sets():
    """T-3556: looks written a set to a file (data/humans/variation/looks_<scene>_*.json, the 1835
    town's), each row with the set's own basis where it gives none."""
    global _LOOK_SETS
    if _LOOK_SETS is None:
        _LOOK_SETS = {}
        for f in sorted(DRESS.glob('looks_[0-9][0-9][0-9][0-9]_*.json')):
            doc = json.loads(f.read_text())
            for pid, rec in doc['persons'].items():
                if pid in _LOOK_SETS:
                    raise SystemExit(f'{pid} has looks in two files ({f.name} and another)')
                _LOOK_SETS[pid] = (rec, f, doc.get('basis'))
    return _LOOK_SETS


_DRESSES = None


def dresses():
    global _DRESSES
    if _DRESSES is None:
        # T-3522: every dress file of the scene (the camps T-3506, the townspeople T-3522, and any
        # later one), sorted; a person dressed by two files is refused, not silently overlaid.
        _DRESSES = {}
        for f in sorted(DRESS.glob('dress_[0-9][0-9][0-9][0-9]_*.json')):
            for pid, rec in json.loads(f.read_text())['persons'].items():
                if pid in _DRESSES:
                    raise SystemExit(f'{pid} is dressed by two files ({f.name} and another dress file)')
                _DRESSES[pid] = rec
    return _DRESSES


@functools.lru_cache(maxsize=None)
def kit_assets():
    return json.loads(AXES.read_text())['assets']


@functools.lru_cache(maxsize=None)
def library():
    return face_library.kit_block() or {}


def skin_of(bodies, sex):
    """T-3553: the body whose skin a person drawn on bodies of more than one skin wears on all of them.

    Kevin, 2026-11-15, of the three 1904 coachmen, each drawn on the box of his carriage and at
    his own door on another body of a lighter skin: one skin on both bodies. It is the skin most
    bodies of the person's sex wear, which the face library reads the person's tone from
    (tools/face_library.py person_tone), where one of their bodies wears it; else their first
    body's. None for a person drawn on one skin, or on a body the library does not know.
    human-variation.js brings each other body's skin to it (libraryFace `even`).
    """
    lib = library()
    known = [b for b in dict.fromkeys(bodies) if b and b in lib.get('bodies', {})]
    if len({tuple(lib['bodies'][b]['gain']) for b in known}) < 2:
        return None
    tone = (lib.get('person_tone_rgb') or {}).get('male' if sex == 'male' else 'female')
    return next((b for b in known if lib['bodies'][b]['tone_rgb'] == tone), known[0])


def photo_pool(person, scene):
    """An artistic reference pool, NEVER a new claim about a person's ancestry.

    Read the existing compiled community and explicit card facts. Unknown
    individuals take the scene's existing European-majority town reconstruction;
    the 1812 camps keep their recorded Indigenous context. No name or photograph
    is inspected. Portraits and the visitor's own choices override this field.
    """
    row = _ROWS[scene][person['id']]
    community = row.get('community') or person.get('community')
    if community in ('free_black', 'black', 'african_american'):
        return 'black'
    if community in ('native', 'potawatomi', 'ottawa', 'ojibwe', 'metis'):
        return 'native_metis'
    if community in ('chinese', 'east_asian'):
        return 'east_asian'
    for fact in person.get('card_facts', []):
        if fact.get('label') not in ('Community', 'People'):
            continue
        value = str(fact.get('value', '')).casefold()
        if value == 'black chicagoan':
            return 'black'
        if any(word in value for word in ('potawatomi', 'ottawa', 'odawa', 'ojibwe', 'miami', 'métis', 'metis')):
            return 'native_metis'
        if value in ('chinese', 'chinese american', 'east asian'):
            return 'east_asian'
    return 'native_metis' if scene == '1812' and row.get('division') == 'camp' else 'european'


def persons():
    """Age and sex of each drawn person as their own record states them, and any fitted face."""
    out = {}
    for pid, drawn in sorted(drawn_people().items()):
        person, file = person_record(pid, drawn['scene'])
        year = int(drawn['scene'])
        rec = {'scene': drawn['scene'], 'record': f"{RESIDENTS[drawn['scene']].relative_to(ROOT).as_posix()}/{file}", 'drawn_as': drawn['drawn_as'],
               'photo_pool': photo_pool(person, drawn['scene'])}
        born = person.get('born') or {}
        band = person.get('age_band') or {}
        if str(born.get('value', ''))[:4].isdigit():
            b = int(str(born['value'])[:4])
            # The scene is 1 July; a birthday later in the year is not yet reached. A year
            # alone is read as the middle of it.
            rec['age'] = {'years': year - b - (1 if str(born['value'])[5:7] > '06' else 0) if len(str(born['value'])) >= 7 else year - b,
                          'grade': born.get('confidence', 'inferred'), 'sources': born.get('sources', []),
                          'basis': f"born {born['value']} (the person's record)"}
        elif isinstance(band.get('low'), int) and isinstance(band.get('high'), int):
            rec['age'] = {'band': [band['low'], band['high']], 'grade': band.get('tier', band.get('confidence', 'reconstructed')),
                          'basis': f"age band {band['value']} (the person's record); the year inside it is seeded"}
        if person.get('sex') in ('male', 'female'):
            rec['sex'] = person['sex']
        fit = FITS / f'{pid}.json'
        if fit.exists():
            f = json.loads(fit.read_text())
            rec['face'] = {k: f[k] for k in ('grade', 'sources', 'basis', 'values', 'liberty', 'not_modelled', 'card') if f.get(k) is not None}
            rec['face']['fit'] = fit.relative_to(ROOT).as_posix()
            # T-3553: the face traced onto its portrait beyond the axes (tools/trace_portrait_face.py),
            # only on the fit it was traced on.
            trace = TRACES / f'{pid}.json'
            if trace.exists():
                t = json.loads(trace.read_text())
                if t['fit_sha256'] != hashlib.sha256(fit.read_text().encode()).hexdigest():
                    raise SystemExit(f'{trace.relative_to(ROOT)} was traced on another fit: run tools/trace_portrait_face.py again')
                if t['unit_m'] != 1e-5:
                    raise SystemExit(f'{trace.relative_to(ROOT)}: unit_m must be the kit delta unit')
                rec['face']['trace'] = {'file': trace.relative_to(ROOT).as_posix(), 'vertices': t['vertices'], 'delta': t['delta']}
        # T-3553: their own skin sheet (tools/bake_likeness_skin.py), on the fit it was baked on.
        skin = SKINS / f'{pid}.json'
        if skin.exists():
            k = json.loads(skin.read_text())
            t = k.get('texture')
            if not t or 'face' not in rec:
                raise SystemExit(f'{skin.relative_to(ROOT)}: no texture baked, or no fitted face to wear it: run tools/bake_likeness_skin.py')
            if k['fit_values_sha256'] != hashlib.sha256(json.dumps(rec['face']['values'], sort_keys=True).encode()).hexdigest():
                raise SystemExit(f'{skin.relative_to(ROOT)} was baked on another fit: run tools/bake_likeness_skin.py again')
            rec['skin'] = {'map': (ROOT / t['file']).relative_to(WEB).as_posix(), 'size_px': t['size_px'],
                           'rects': [{'uv': r['uv'], 'px': r['px']} for r in t['rects']], 'mask': t['mask'],
                           'tint': t['tint'], 'gain': k.get('gain', 1),
                           'grade': k['grade'], 'sources': [k['source']], 'liberty': k.get('liberty'),
                           'record': skin.relative_to(ROOT).as_posix()}
            if k.get('spectacles'):
                rec['skin']['spectacles'] = k['spectacles']
            g = t.get('grow') or {}
            if g.get('reach_m', 0) > 0:
                # ...and how far its hair stands out from the fitted skin (the sheet's mask says where).
                # `axis_m`: the upright line it stands out from; `fine`: the cells of the sheet it stands
                # out in, where the near levels draw the skin finer (renderers/web/js/human-fine.js).
                rec['skin']['grow'] = {'reach_m': g['reach_m'], 'from_m': g['from_m'], 'normal_px': g['normal_px'],
                                       **{k: g[k] for k in ('axis_m', 'fine') if g.get(k)}}
            if (t.get('lids') or {}).get('rest', 0) > 0:
                rec['skin']['lid'] = t['lids']['rest']   # ...and how far its lids rest shut, as its front picture's do
            if t.get('teeth'):
                # ...and the teeth behind the lips: a strip of points, each where it stands (metres)
                # and where on the body's map its colour is (renderers/web/js/human-mouth.js).
                rec['skin']['teeth'] = {k: t['teeth'][k] for k in ('grid', 'bone', 'at_m', 'uv')}
            if t.get('smile'):
                # ...and the smile its front picture shows (tools/bake_likeness_skin.py fit_smile): the
                # kit's vertices it moves and each one's move, in the kit's delta unit. The face rests
                # as fitted and moves into it (renderers/web/js/human-variation.js), only as baked.
                smile = ROOT / t['smile']['file']
                if hashlib.sha256(smile.read_bytes()).hexdigest() != t['smile']['sha256']:
                    raise SystemExit(f'{smile.relative_to(ROOT)} is not the smile {skin.relative_to(ROOT)} was baked with: run tools/bake_likeness_skin.py again')
                sm = json.loads(smile.read_text())
                if sm['unit_m'] != DELTA_UNIT_M:
                    raise SystemExit(f'{smile.relative_to(ROOT)}: unit_m must be the kit delta unit')
                rec['skin']['smile'] = {'file': smile.relative_to(ROOT).as_posix(), 'vertices': sm['vertices'], 'delta': sm['delta']}
            if t.get('front'):
                # ...and its front picture as a picture, which the renderer shows from the front where
                # the sheet took another picture (renderers/web/js/human-skin.js FRONT_VIEW).
                front = ROOT / t['front']['file']
                if hashlib.sha256(front.read_bytes()).hexdigest() != t['front']['sha256']:
                    raise SystemExit(f'{front.relative_to(ROOT)} is not the front picture {skin.relative_to(ROOT)} was baked with: run tools/bake_likeness_skin.py again')
                rec['skin']['front'] = {'map': front.relative_to(WEB).as_posix(), **{k: t['front'][k] for k in ('size_px', 'colour_px', 'shown_px', 'kind_px', 'u', 'v', 'toward')}}
            if t.get('eyes'):
                # ...and its own irises (two squares of the sheet) and the colour of its eyes' whites.
                rec['skin']['eyes'] = {'px': t['eyes']['px'], 'size': t['eyes']['size'], 'white_srgb': t['eyes']['white_srgb']}
        looks = LOOKS / f'{pid}.json'
        in_set = None if looks.exists() else look_sets().get(pid)
        if looks.exists() or in_set:
            lk = json.loads(looks.read_text()) if not in_set else in_set[0]
            if in_set:
                looks = in_set[1]
            # `drawn_age` (T-3553): a stand-in drawn at the age its pictures show. It was written by
            # tools/prairie_people.py and read by human-variation.js but left out here, so the two
            # Greys were drawn at 64 and 54, not the 50 and 45 their faces were fitted at.
            rec['looks'] = {k: lk[k] for k in ('complexion', 'hair', 'eyes', 'stature', 'height_scale', 'build', 'heritage', 'basis',
                                               'reference', 'grade', 'liberty', 'drawn_age') if lk.get(k) is not None}
            rec['looks']['heritage'] = {'origin': lk['heritage']['origin']}
            rec['looks']['file'] = looks.relative_to(ROOT).as_posix()
            if in_set and own_table(drawn) and in_set[2] and rec['looks'].get('basis') in (None, in_set[2]):
                # The set's one basis, said once at the head of the scene's table (humans.js).
                rec['looks'].pop('basis', None)
            elif in_set and in_set[2] and not rec['looks'].get('basis'):
                rec['looks']['basis'] = in_set[2]
        dress = dresses().get(pid)
        if dress:
            # T-3506: their own cloth colours and pieces worn, and their hair's tie and colour.
            rec['dress'] = {k: dress[k] for k in ('colours', 'hide', 'pieces', 'hat', 'worn', 'garrison', 'collar', 'finery', 'seasons') if dress.get(k)}
            # T-3553: a record's own words drawn as its cloth: a calico's figure, a check, a
            # stripe (tools/finery_words.py), where the dress file did not set its finery itself.
            if not rec['dress'].get('finery'):
                words = finery_words.finery_from_worn(pid, dress)
                if words:
                    rec['dress']['finery'] = words
                    # T-3856: a season that recolours a worded cloth (a check shirt turned red
                    # flannel) reads its own words, or the October cloth's ground would win.
                    seasons = rec['dress'].get('seasons') or {}
                    if any('finery' not in v for v in seasons.values()):
                        rec['dress']['seasons'] = {name: v if 'finery' in v else {
                            **v, 'finery': finery_words.finery_from_worn(pid, {**dress, **v}) or {}}
                            for name, v in seasons.items()}
            rec['dress']['grade'] = 'reconstructed'
            # T-3522: a townsperson's handkerchief round the head is their dress's, not their hair's.
            if isinstance(dress.get('headcloth'), list):
                rec['dress']['headcloth'] = dress['headcloth']
            hair = dress.get('hair') or {}
            if hair.get('tail_cm'):
                rec['dress']['tail_cm'] = hair['tail_cm']
            if hair.get('headcloth'):
                rec['dress']['headcloth'] = hair['headcloth']['rgb']
            if rec.get('looks', {}).get('hair'):
                rec['looks']['hair'] = {**rec['looks']['hair'], **{k: hair[k] for k in ('cut', 'drawn') if hair.get(k)}}
        # The sex the app draws them as: their record's, else their first body's (a body the kit
        # does not list is a man's, as human-variation.js takes it).
        bodies = drawn.get('bodies', [])
        sex = rec.get('sex') or (kit_assets().get(bodies[0], {}).get('sex', 'male') if bodies else 'male')
        skin = skin_of(bodies, sex)
        if skin:
            rec['skin_of'] = skin
        if own_table(drawn):
            # Their row in the scene's own table: the age's basis is the record's band, said
            # once there; where they are drawn is that scene's inside file.
            rec.pop('drawn_as', None)
            rec.get('age', {}).pop('basis', None)
        out[pid] = rec
    return out


def own_table(drawn):
    """Whether a person's row goes to their scene's own table (SCENE_PERSONS)."""
    return drawn['scene'] in SCENE_PERSONS and bool(drawn['drawn_as']) and all(
        d.startswith(f"data/humans/inside_{drawn['scene']}.json#") for d in drawn['drawn_as'])


def persons_text(out, head, extra=None):
    lines = [f' {json.dumps(k)}: {json.dumps(v, separators=(",", ":"), ensure_ascii=False)}' for k, v in out.items()]
    text = json.dumps({**head, **(extra or {})}, indent=1, ensure_ascii=False)[:-2] + ',\n "persons": {\n' + ',\n'.join(lines) + '\n }\n}\n'
    json.loads(text)
    return text.encode()


def persons_tables():
    """{path: bytes}: the persons table, and each SCENE_PERSONS scene's own."""
    drawn = drawn_people()
    out = persons()
    # T-3553: one person a line, each compact. With every woman's season dresses the indented
    # file grew past 3.8 MB of whitespace the renderer fetches and a phone parses; a line a
    # person keeps a diff readable person by person at 2.6 MB.
    head = {'format': 'chicago4d_human_variation_persons_v1', 'ticket': 'T-3412',
            'generated_by': 'tools/human_variation_kit.py',
            '_doc': 'Each drawn person\'s age (from their own record: a birth date, else an age band), any face fitted to a picture of them, any skin sheet baked on that face (T-3553), any looks (complexion, hair, eyes, stature; T-3491), their dress (T-3506, T-3553), and for a person drawn on bodies of more than one skin the body whose skin they wear on all of them (`skin_of`, T-3553). photo_pool is a reconstructed artistic reference group from existing community/card facts; unknown town residents take the existing European-majority reconstruction, never an ancestry claim. Personal portraits and unrestricted visitor choices override it. One person a line. renderers/web/js/human-variation.js seeds everything else from the person id. Regenerate; never edit by hand.'}
    tables = {PERSONS: persons_text({k: v for k, v in out.items() if not own_table(drawn[k])}, head)}
    # T-3873: a row whose figure is drawn in an own-table scene must say that scene, or the scene,
    # fetching its own table alone, would draw that person with no row at all. Today no person id
    # is drawn in two years; refuse the day one is, rather than lose their face and looks quietly.
    for pid, d in drawn.items():
        elsewhere = sorted(s for s in SCENE_PERSONS if s != d['scene'] and s in d.get('scenes', ()))
        if elsewhere:
            raise SystemExit(f'{pid}: drawn in {", ".join(elsewhere)} but filed under {d["scene"]}; '
                             f'that scene fetches only its own table (T-3873), so give the person one id a year')
    for scene, path in SCENE_PERSONS.items():
        own = {k: v for k, v in out.items() if own_table(drawn[k]) and drawn[k]['scene'] == scene}
        bases = {lk[2] for pid, lk in look_sets().items() if pid in own and lk[2]}
        # T-3873: then the scene's other people, row for row as PERSONS carries them (their looks keep
        # their own basis, so `looks_basis` never fills them), and the scene needs no other table.
        rows = {**own, **{k: v for k, v in out.items() if not own_table(drawn[k]) and drawn[k]['scene'] == scene}}
        tables[path] = persons_text(rows, {**head, 'scene': scene, '_doc': head['_doc'] + f' This is the {scene} scene\'s own table, the only persons table that scene fetches (renderers/web/js/humans.js SCENE_PERSONS): its townspeople drawn only from data/humans/inside_{scene}.json, then every other person drawn in {scene}, whose rows the main table carries too (T-3873). A townsperson\'s age is their record\'s band; `looks_basis` is every townsperson\'s looks basis.'},
                                    {'looks_basis': ' '.join(sorted(bases))} if bases else None)
    return tables


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--vendor', metavar='MAKEHUMAN_CHECKOUT')
    args = ap.parse_args()
    if args.vendor:
        vendor(args.vendor, json.loads(AXES.read_text()))
        return 0
    blob, header = build()
    tables = persons_tables()
    if args.check:
        bad = [p.relative_to(ROOT) for p, b in ((OUT_BIN, blob), (OUT_JSON, header), *tables.items()) if not p.exists() or p.read_bytes() != b]
        if bad:
            print('FAIL human variation kit is stale:', *bad, '— run python3 tools/human_variation_kit.py')
            return 1
        print(f'ok human variation kit reproduces ({len(blob)} bytes, {len(json.loads(header)["axes"])} axes)')
        return 0
    OUT_BIN.write_bytes(blob)
    OUT_JSON.write_bytes(header)
    for path, b in tables.items():
        path.write_bytes(b)
    print(f'wrote {OUT_BIN.relative_to(ROOT)} ({len(blob)} bytes) and {OUT_JSON.name}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
