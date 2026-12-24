"""T-4483. Review small rear buildings without modifying the 1871 reconstruction."""
import argparse
import hashlib
import json
from math import cos, radians, sin
from pathlib import Path
import sys

from PIL import Image, ImageDraw
from shapely.affinity import translate
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

ROOT = Path.cwd()
DATA = ROOT / 'data'
TRACES = DATA / 'traces/sanborn_1868_9'
sys.path.insert(0, str(ROOT / 'generators'))
import sanborn_draw_1871 as sd

# Crops refer to the full-res JPG, in (left, top, right, bottom) scan pixels.
CROPS = {
    0: (6690, 2700, 7936, 5250),
    15: (1160, 1930, 2280, 2520),
    14: (2410, 200, 3200, 695),
    6: (425, 740, 1590, 1570),
}
KEY_SHA = '457084619597693b9f69f8fbab0eb4905f372e048ea083147987be3a44666cfe'


def load(path):
    return json.loads(path.read_bytes())


def crops(directory, outcomes):
    """Verify the four original scans. Save both clean and numbered excerpts outside the tree."""
    from urllib.request import urlopen
    pins = load(TRACES / 'inputs.json')
    directory.mkdir(parents=True, exist_ok=True)
    for number, crop in CROPS.items():
        pin = (pins['sheets'][number - 1] if number else pins['index'])['pin']
        scan = directory / f'{number}-full.jpg'
        if not scan.exists():
            with urlopen(pin['image_service'] + '/full/full/0/default.jpg', timeout=90) as response:
                scan.write_bytes(response.read())
        sha = KEY_SHA
        if number:
            sheet = load(TRACES / f'tracings/sheet_{number:02}.json')
            sha = sheet['rendering']['rendered_sha256']
        assert hashlib.sha256(scan.read_bytes()).hexdigest() == sha, scan
        with Image.open(scan) as raw:
            assert list(raw.size) == pin['full_px']
            if number == 14:
                # Named uses outside the Clark sample show what a shed label looks like.
                raw.crop((656, 3760, 1336, 4190)).save(directory / '14-shed.jpg', quality=95, optimize=True)
            fragment = raw.crop(crop)
        fragment.save(directory / f'{number}-clean.jpg', quality=95)
        if number:
            draw = ImageDraw.Draw(fragment)
            for t in sheet['buildings']:
                code = outcomes.get(t['id'], [None])[0]
                if code not in (21, 22):
                    continue
                scale = sheet['rendering']['to_fit_px']
                pts = [(round(x/scale) - crop[0], round(y/scale) - crop[1]) for x, y in t['pixel_polygon']]
                x, y = Polygon(pts).centroid.coords[0]
                if not (0 <= x < fragment.width and 0 <= y < fragment.height):
                    continue
                draw.polygon(pts, outline='#c81020' if code == 21 else '#1643ac', width=2)
                draw.text((x - 10, y + 3), t['id'][-4:], fill='black', stroke_fill='white', stroke_width=2)
            fragment.save(directory / f'{number}-marked.jpg', quality=95)


def lot_features(lots, centres):
    """Only test nearby fences, service routes and the three primary outbuilding kinds."""
    dimensions = {'privy': (1.25, 1.35), 'woodshed': (3.0, 2.0), 'coalshed': (2.2, 1.8)}
    items = {lots['item_kinds'][name]: name for name in dimensions}
    paths = {lots['ground_kinds'][name]: name for name in ['alley', 'worn']}
    for lid, e, n, bearing, *_, fences, furniture, ground in lots['lots']:
        if all(abs(e - x) > 100 or abs(n - y) > 100 for x, y in centres):
            continue
        c, s = cos(radians(bearing)), sin(radians(bearing))

        def pos(x, y):
            return e + (c*x + s*y)/10, n + (c*y - s*x)/10

        def rect(x, y, w, d, yaw=0):
            east, north = pos(x, y)
            return sd.footprint(dict(e=east, n=north, width_m=w, depth_m=d,
                                     bearing_deg=bearing + 15*yaw))

        for _, x1, y1, x2, y2 in zip(*[iter(fences)]*5):
            yield 'fence', lid, LineString([pos(x1, y1), pos(x2, y2)])
        for kind, x, y, yaw, _ in zip(*[iter(furniture)]*5):
            if kind in items:
                name = items[kind]
                yield name, lid, rect(x, y, *dimensions[name], yaw)
        for kind, x, y, w, d in zip(*[iter(ground)]*5):
            if kind in paths:
                yield paths[kind], lid, rect(x, y, w/10, d/10)


# Each list is one map feature. A convex hull joins the cells inside an X for screening only.
# A hull is an approximate obstruction envelope, not an editable historical footprint.
SAMPLE = {
    15: [(608, 609, 610, 611), (613,), (614,), (615,), (624,), (625,), (626,), (627,)],
    14: [(25,), (82,), (83,), (99,), (101,), (104,), (106,), (112,), (113,), (115,)],
    6: [(89,), (100,), (102,), (108,), (111,)] + [tuple(range(i, i+4)) for i in (247, 251, 255, 259)],
}


def id_of(sheet, n):
    return f's{sheet}_t{n:04}'


def replay_fit(city, selected):
    """The slow path reruns the production block assignment and fit without emitting the city."""
    import city_1871_emit as emitter
    model = emitter.City(load(emitter.PLAN))

    def land(e, n):
        return model.town((e, n)) and model.field_height(e, n) >= emitter.GRADE - .01

    d = sd.Draw(city['buildings'], [], city['walk_surfaces'], city['walk_decks'], land=land,
                blocked=None, district=None, pick=None, census_kits=None, lattice=(emitter.ANCHOR, emitter.ANGLE))
    d.blocks()
    d.fit()
    result = {}
    for k, (t, _) in enumerate(d.T):
        if t['id'] in selected:
            assert d.group(k) in d.fitted and k not in d.off_block
            result[t['id']] = d.shift[d.group(k)]
    return result


def check(refit):
    city = load(DATA / 'context/1871.json')
    lots = load(DATA / 'lots/1871.json')
    assert city['target_date'] == lots['target_date'] == '1871-10-08'
    drawn = load(TRACES / 'drawn_1871.json')
    assert 'under 40 m2' in drawn['reasons'][21] and 'town keeps' in drawn['reasons'][22]
    counts = {c: sum(a == c for a, _ in drawn['outcomes'].values()) for c in (21, 22)}
    print('City outcomes', counts)
    assert counts == {21: 5626, 22: 917}, counts
    # Sheet 14 control for the distinction between a named shed and an accessory cell.
    control = {x['id']: x for x in load(TRACES / 'tracings/sheet_14.json')['buildings']}
    assert control['s14_t0955']['use_label'] == 'Open Shed'
    assert any(b.get('sanborn') == 's14_t0955' for b in city['buildings'])
    for key, label in [('s14_t0946', 'Run'), ('s14_t0804', 'Steam Box')]:
        assert control[key]['lettering'] == label and drawn['outcomes'][key][0] == 21
    selected = {id_of(s, n) for s, groups in SAMPLE.items() for group in groups for n in group}
    traces = {t['id']: t for t in load(TRACES / 'tracings.json')['buildings'] if t['id'] in selected}
    assert selected == set(traces)
    assert len(selected) == 42 and selected == set(SHIFTS)
    shifts = {k: SHIFTS[k] for k in selected}
    if refit:
        actual = replay_fit(city, selected)
        assert actual == shifts, actual
    tests = {}
    for sheet, groups in SAMPLE.items():
        for group in groups:
            parts = [id_of(sheet, n) for n in group]
            codes = {drawn['outcomes'][k][0] for k in parts}
            assert codes == ({22} if parts[0] in ('s15_t0624', 's14_t0099') else {21})
            polys = [translate(Polygon(traces[k]['polygon_local_en_m']).buffer(0), *shifts[k]) for k in parts]
            if len(parts) > 1:
                assert all(traces[k]['construction'] == 'frame' for k in parts)
                assert [traces[k]['storeys'] for k in parts if traces[k]['storeys']] == [2]
            name = parts[0] if len(parts) == 1 else parts[0] + '-' + str(group[-1])
            tests[name] = polys[0] if len(parts) == 1 else unary_union(polys).convex_hull

    centres = [p.centroid.coords[0] for p in tests.values()]
    features = list(lot_features(lots, centres))
    features.extend(('building', b['id'], sd.footprint(b)) for b in city['buildings']
                    if any(abs(b['e']-x) < 200 and abs(b['n']-y) < 200 for x, y in centres))
    bounds = unary_union(list(tests.values())).bounds
    ways = sd.Ways(city['walk_surfaces'], city['walk_decks'], bounds)
    index = STRtree([q for _, _, q in features])
    assert len(tests) == 27
    clear = set()
    for label, p in tests.items():
        near = [features[i] for i in sorted(index.query(p, predicate='intersects'))]
        hits = []
        way_area = p.intersection(unary_union(ways.near(p))).area
        if way_area > .05:
            hits.append(f"way {way_area:.1f}")
        for kind, lid, q in near:
            area = p.intersection(q).area
            if kind == 'fence':
                if p.intersection(q).length > .05:
                    hits.append(kind)
            elif area > .05:
                hits.append(f'{kind} {area:.1f}' + (' ' + lid if kind == 'building' else ''))
        if not hits:
            clear.add(label)
        print(f'{label} {p.centroid.x:.1f} {p.centroid.y:.1f} {p.area:.1f} |', ', '.join(hits) or 'no hit')
    # Revisit the survey notes if a yard obstruction appears or disappears.
    clark = {id_of(14, n): storeys for n, storeys in ((82, None), (83, None), (104, 1), (113, 3), (115, 1))}
    assert clear == set(clark), clear
    for key, storeys in clark.items():
        row = control[key]
        assert row['construction'] == 'frame' and row['storeys'] == storeys, row
        assert not row['use_label'] and not row['lettering'], row


# Block fits, in metres east and north. The two sides of Centre Place fit separately.
SHIFTS = {
    **{id_of(15, n): (0, 0) for g in SAMPLE[15] for n in g},
    **{id_of(14, n): (1, 0) for g in SAMPLE[14] for n in g},
    **{id_of(6, n): (-3, -3) for n in (89, 100, 102, 108, 111)},
    **{id_of(6, n): (-1, -5) for n in range(247, 263)},
}

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--refit', action='store_true', help='Recompute the block translations. This takes several minutes.')
    parser.add_argument('--scans', type=Path, help='Download, verify and crop original scans into a scratch directory.')
    args = parser.parse_args()
    if args.scans:
        crops(args.scans, load(TRACES / 'drawn_1871.json')['outcomes'])
    else:
        check(args.refit)
