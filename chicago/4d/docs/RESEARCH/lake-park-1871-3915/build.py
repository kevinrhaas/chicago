"""T-3915: Lake Park as the period pictures show it. Writes its grounds and its fence into
data/landmarks/research.json (an authored file; this script is the record of how they were laid).

Run from chicago/4d:  python3 docs/RESEARCH/lake-park-1871-3915/build.py [--write]
"""
import json, math, sys, hashlib
from pathlib import Path

ROOT = Path('.')
RES = ROOT / 'data/landmarks/research.json'
CTX = json.loads((ROOT / 'data/context/1871.json').read_text())

TICKET = 'T-3915'
LIBERTY = 'L-1871-lake-park-3915'


def phase(t):
    return int(hashlib.sha1(t.encode()).hexdigest()[:8], 16) / 0xFFFFFFFF


# Michigan Avenue's east walk (the park side), north to south, as the context draws it
walks = [w for w in CTX['walk_surfaces'] if w['id'].startswith('michigan_avenue') and w['id'].endswith('walk_-1')
         and -2200 < min(w['a'][1], w['b'][1]) and max(w['a'][1], w['b'][1]) < -250]
WALK_W = walks[0]['width_m']
pts = {}
for w in walks:
    for p in (w['a'], w['b']):
        pts[round(p[1], 0)] = p
walk_line = sorted(pts.values(), key=lambda p: -p[1])


def walk_e(n):
    """the walk's centre at n"""
    for a, b in zip(walk_line, walk_line[1:]):
        if b[1] <= n <= a[1]:
            t = (n - a[1]) / (b[1] - a[1]) if b[1] != a[1] else 0
            return a[0] + (b[0] - a[0]) * t
    raise ValueError(n)


def edge_e(n):          # the walk's outer (east) edge
    return walk_e(n) + WALK_W / 2


# the lagoon's west edge on the 1870 plan, as T-3871 read it for the fill (Mitchell 1870)
LAGOON = [(1173.2, -417.5), (1174.38, -660.68), (1180.03, -997.08), (1193.78, -1325.28), (1207.34, -1612.46),
          (1232.73, -1817.57), (1257.55, -1899.62), (1266.14, -1993.97), (1282.62, -2034.99), (1300.0, -2140.0)]


def lagoon_e(n):
    for a, b in zip(LAGOON, LAGOON[1:]):
        if b[1] <= n <= a[1]:
            t = (n - a[1]) / (b[1] - a[1])
            return a[0] + (b[0] - a[0]) * t
    return LAGOON[0][0] if n > LAGOON[0][1] else LAGOON[-1][0]


N_TOP = -416.0          # the ball grounds' south fence (white_stockings_ball_grounds_1871, its origin at N -414)
N_SOUTH = -2136.0       # the park's south fence, on Twelfth Street's north walk line
BAND_M = 9.0            # the made ground at the basin's edge, between the old grass and the water
GATES = [-520.2, -662.6, -804.0, -945.5, -1086.8, -1229.2, -1372.1, -1513.8, -1656.3, -1798.8, -1941.4]
GATE_W = 4.0


def stations(n0, n1, step):
    k = max(1, round(abs(n1 - n0) / step))
    return [n0 + (n1 - n0) * i / k for i in range(k + 1)]


def r1(v):
    return round(v, 1)


# ------------------------------------------------------------------ grounds
ns = [N_TOP] + sorted({round(p[1], 1) for p in walk_line + LAGOON if N_SOUTH < p[1] < N_TOP}, reverse=True) + [N_SOUTH]
lawn_w = [(r1(edge_e(n) - 0.3), r1(n)) for n in ns]
lawn_e = [(r1(lagoon_e(n) - BAND_M), r1(n)) for n in ns]
lawn = lawn_w + lawn_e[::-1]
band_in = lawn_e
band_out = [(r1(lagoon_e(n) - 0.6), r1(n)) for n in ns]
band = band_in + band_out[::-1]
# the basin filled north of the 1870 plan's lagoon end (T-3888: filled north of local N -440): from the
# strip's edge to the breakwater's west foot, Washington Street's line to the water
north_fill = [(r1(lagoon_e(N_TOP) - BAND_M), N_TOP), (1274.0, N_TOP), (1274.5, -446.0), (r1(lagoon_e(-446.0) - BAND_M), -446.0)]

paths = []
for g in GATES:
    e0 = edge_e(g) - 0.5
    e1 = lagoon_e(g) - BAND_M - 2.0
    paths.append([(r1(e0), r1(g + 1.6)), (r1(e1), r1(g + 1.6)), (r1(e1), r1(g - 1.6)), (r1(e0), r1(g - 1.6))])
# the walk along the water, inside the made ground
prom_ns = [N_TOP - 6] + [n for n in ns if N_SOUTH + 6 < n < N_TOP - 6] + [N_SOUTH + 6]
prom = [(r1(lagoon_e(n) - BAND_M - 3.6), r1(n)) for n in prom_ns] + [(r1(lagoon_e(n) - BAND_M - 0.4), r1(n)) for n in prom_ns][::-1]

SRC_PICTURES = [
    {"id": "loc_whitefield_1863_michigan_terrace",
     "locator": "Lake Park before the terrace: grass from the avenue's walk to the basin, a low fence and a row of young trees along the walk, boats on the basin"},
    {"id": "jevne_almini_1866_chicago_illustrated",
     "locator": "plate 'Michigan Avenue from Park Row' (February 1866): the whole park from its south end, a broad grass common with men drilling on it, rail fences along the avenue and the walks, the basin's shallow edge and the railway's trestle beyond"},
    {"id": "loc_stereo_1s47908_carbutt_view_from_breakwater",
     "locator": "No. 146: from the breakwater across the basin and the trestle to the park's line of trees on Michigan Avenue"},
    {"id": "loc_stereo_1s47903_carbutt_park_row",
     "locator": "No. 133: the park's south end at Park Row, bare graded ground behind a heavy board fence"},
]

grounds = [
    {
        "id": "lake_park_lawn_1871",
        "name": "Lake Park",
        "years": ["1871"],
        "kind": "park_grass",
        "polys": [{"kind": "park_grass", "pts": [list(p) for p in lawn], "feather": 3.0,
                   "seams": list(range(len(lawn_w) - 1, len(lawn) - 1))}]
                 + [{"kind": "park_path", "pts": [list(p) for p in q]} for q in paths]
                 + [{"kind": "park_path", "pts": [list(p) for p in prom]}],
        "where": "east of Michigan Avenue from the ball grounds to Twelfth Street, the avenue's walk to the made ground at the basin",
        "surface": "the park's grass, kept short, with trodden paths from the avenue's gates to a walk along the basin",
        "says": "Lake Park as the pictures of 1863 to 1870 show it: an open grass common between Michigan Avenue and the basin, fenced along the avenue with a row of shade trees inside the fence, crossed by trodden paths.",
        "grade": "documented", "position_grade": "documented", "surface_grade": "inferred",
        "placed_by": "Michigan Avenue's east walk on the 1870 plan to nine metres short of the lagoon's west edge; the paths from the cross streets' ends, their lines this project's",
        "sources": SRC_PICTURES + [{"id": "mitchell_1870_chicago_map", "locator": "LAKE PARK printed on the strip, the lagoon beyond it"}],
        "note": "The pictures show grass, the fence and the trees; the paths' lines and widths are reconstructed.",
        "ticket": TICKET, "liberty": LIBERTY,
    },
    {
        "id": "lake_park_fill_1871",
        "name": "Lake Park, the made ground",
        "years": ["1871"],
        "kind": "fill",
        "polys": [{"kind": "fill", "pts": [list(p) for p in band], "feather": 2.5,
                   "seams": list(range(0, len(band_in) - 1))},
                  {"kind": "fill", "pts": [list(p) for p in north_fill], "feather": 6.0}],
        "where": "the park's edge on the basin, Washington Street to Twelfth, and the basin filled south of the ball grounds",
        "surface": "raw filled earth, part graded",
        "says": "The ground made by filling the basin: about fourteen acres in the four years to March 1871, a portion still being graded. Drawn as raw fill along the water's edge and over the filled north end, not over the old park.",
        "grade": "documented", "position_grade": "inferred", "surface_grade": "inferred",
        "placed_by": "a band nine metres wide along the lagoon's west edge on the 1870 plan, and the basin north of local N -446 m (filled by 1871, T-3888) to the breakwater's foot",
        "sources": [
            {"id": "colbert_chamberlin_1871_great_conflagration",
             "locator": "p. 140: 'During the four years ending with March, 1871, about fourteen acres had been filled in with earth ... a portion in grading'"},
            {"id": "mitchell_1870_chicago_map", "locator": "LAKE PARK printed on the strip, the lagoon beyond it"},
        ],
        "note": "Where the fill lay is not mapped: a band at the water and the north end are this project's reading.",
        "ticket": TICKET, "liberty": LIBERTY,
    },
]

KINDS = {
    "park_grass": {"hex": "#5f7040", "jitter": 0.13, "draw": False,
                   "what": "a park's grass: the terrain's own sward, so nothing is laid over it"},
    "park_path": {"hex": "#8e7b5c", "jitter": 0.1, "layer": 1, "what": "a path trodden across a park's grass"},
}

# ------------------------------------------------------------------ fence
POST_STEP = 2.44         # eight feet, a board fence's panel
POST = (0.16, 1.15, 0.16)
BOARDS = ((0.42, 0.2), (0.86, 0.2))   # (height of the board's centre, its width)
BOARD_T = 0.05
MAT = "frame_white"


def fence_line(n_from, n_to, off=0.35):
    """the fence's line along the walk's outer edge, n_from to n_to (north to south), through the walk's own bends"""
    mids = [p for p in walk_line if n_to < p[1] < n_from]
    return [(edge_e(n) + off, n) for n in [n_from] + [p[1] for p in mids] + [n_to]]


def south_lines():
    e_a = edge_e(N_SOUTH) + 0.35; e_b = lagoon_e(N_SOUTH) - 2.0
    gate_c = lagoon_e(N_SOUTH) - BAND_M - 2.0     # where the walk along the basin leaves the park
    return [[(e_a, N_SOUTH), (gate_c - GATE_W / 2, N_SOUTH)], [(gate_c + GATE_W / 2, N_SOUTH), (e_b, N_SOUTH)]]


def landmark(lid, name, where, lines, form_note):
    pad = POST[0] / 2
    x0 = min(p[0] for L in lines for p in L) - pad; x1 = max(p[0] for L in lines for p in L) + pad
    z0 = min(p[1] for L in lines for p in L) - pad; z1 = max(p[1] for L in lines for p in L) + pad
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    fences = [{"line": [[round(p[0] - cx, 2), round(p[1] - cz, 2)] for p in L], "post_m": POST_STEP,
               "post": [POST[0], POST[1]], "boards": [list(b) for b in BOARDS], "board_t": BOARD_T, "mat": MAT} for L in lines]
    return {
        "id": lid, "name": name, "kind": "massing", "kind_words": "A park's fence",
        "years": ["1871"], "ticket": TICKET, "liberty": LIBERTY,
        "at": {"local": [round(cx, 2), round(cz, 2)], "bearing": 0.0,
               "basis": "on the outer edge of Michigan Avenue's east walk as the 1870 plan's avenue is drawn, open where each cross street meets the avenue"},
        "where": where,
        "form": {"rail_fences": fences},
        "sources": SRC_PICTURES[:2] + [
            {"id": "loc_stereo_1s47903_carbutt_park_row", "locator": "No. 133: the park's heavy board fence at Park Row, posts and two broad boards, painted pale"}],
        "grade": "documented", "position_grade": "inferred", "form_grade": "inferred",
        "form_note": form_note,
    }


FORM_NOTE = ("Posts eight feet apart with two broad boards, painted pale, as Carbutt's Park Row view shows the park's fence; "
             "its height (about 3 ft 9 in) is read off the men in the 1866 print. The gates' places at the cross streets are this project's.")
GATE_NAMES = ["Madison Street", "Monroe Street", "Adams Street", "Jackson Street", "Van Buren Street", "Congress Street",
              "Harrison Street", "Hubbard Court", "Peck Court", "Eldridge Court", "Harmon Court"]
fence = []
bounds = [(N_TOP - 1.0, "the ball grounds")] + [(g, nm) for g, nm in zip(GATES, GATE_NAMES)] + [(N_SOUTH + 0.3, "Twelfth Street")]
for (a, an), (b, bn) in zip(bounds, bounds[1:]):
    a0 = a - (GATE_W / 2 if an != "the ball grounds" else 0.0)
    b0 = b + (GATE_W / 2 if bn != "Twelfth Street" else 0.0)
    key = an.lower().replace(" street", "").replace(" court", "").replace(" ", "_") if an != "the ball grounds" else "washington"
    fence.append(landmark(f"lake_park_fence_{key}_1871", f"Lake Park's fence, {an[0].upper() + an[1:]} to {bn}",
                          f"along the park side of Michigan Avenue's east walk, from {an} to {bn}", [fence_line(a0, b0)], FORM_NOTE))
fence.append(landmark("lake_park_fence_south_1871", "Lake Park's fence at its south end",
                      "across the park's south end at Twelfth Street, from the avenue's walk to the basin", south_lines(), FORM_NOTE))

if __name__ == '__main__':
    R = json.loads(RES.read_text())
    R['ground_kinds'].update(KINDS)
    ids = {g['id'] for g in grounds}
    out = []
    placed = False
    for g in R['grounds']:
        if g['id'] in ids:
            if not placed:
                out += grounds; placed = True
            continue
        out.append(g)
    if not placed:
        out += grounds
    R['grounds'] = out
    fids = {f['id'] for f in fence}
    R['landmarks'] = [L for L in R['landmarks'] if L['id'] not in fids] + fence
    print('lawn pts', len(lawn), 'paths', len(paths), 'fence lines', [len(f['form']['rail_fences']) for f in fence])
    if '--write' in sys.argv:
        RES.write_text(json.dumps(R, indent=1, ensure_ascii=True) + '\n')
        print('wrote', RES)
