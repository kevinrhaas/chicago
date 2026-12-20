"""T-3985: the 1871 city's parks and squares as the sources show them.

Writes
  data/context/1871/parks_1871.json   each park's ground on its block (the emitter keeps buildings and the
                                       lattice off it, and closes the streets it interrupted), and its trees
  data/landmarks/research.json         each park's grounds (grass, walks, drives, ponds, bridges) and fences

Run from chicago/4d:  python3 docs/RESEARCH/parks-1871-3985/build.py [--write]
then generators/city_1871_emit.py and its regeneration chain, tools/build_landmarks.py and
tools/lay_1871_street_furniture.py.

Every polygon is in the 1871 scene's local metres (east, north). Where a park's place is read off
the 1871 streets (its block between the street walks) the reading is given beside it. The Jefferson
Park pond and walks are traced from The Land Owner's view of January 1871; Lincoln Park's lakes and
drives from the 1870 plan (registered on five street corners, residuals 1 to 15 m). The rest of
each layout, the trees' spots and the fences' details are this project's (L-1871-parks-3985).
"""
import json, math, sys, hashlib
from pathlib import Path

ROOT = Path('.')
RES = ROOT / 'data/landmarks/research.json'
OUT = ROOT / 'data/context/1871/parks_1871.json'
TREES = ROOT / 'data/context/1871/parks_1871_trees.json'   # apart, so the trees never stale the city's emit

TICKET = 'T-3985'
LIBERTY = 'L-1871-parks-3985'


def phase(t):
    return int(hashlib.sha1(t.encode()).hexdigest()[:8], 16) / 0xFFFFFFFF


def r1(v):
    return round(v, 1)


def rp(poly):
    return [[r1(x), r1(y)] for x, y in poly]


def inside(p, poly):
    x, y = p
    c = False
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            c = not c
        j = i
    return c


def seg_dist(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = dx * dx + dy * dy
    t = 0 if not L else max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L))
    return math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)


def poly_dist(p, poly, closed=True):
    pts = list(poly) + ([poly[0]] if closed else [])
    return min(seg_dist(p, a, b) for a, b in zip(pts, pts[1:]))


def stroke(line, w):
    """A polyline widened to w metres: one quad per leg, so each leg is a simple convex polygon."""
    out = []
    for a, b in zip(line, line[1:]):
        L = math.dist(a, b)
        if L < 0.05:
            continue
        nx, ny = -(b[1] - a[1]) / L * w / 2, (b[0] - a[0]) / L * w / 2
        ex, ey = (b[0] - a[0]) / L * w / 4, (b[1] - a[1]) / L * w / 4   # legs overlap at their joints
        out.append([(a[0] + nx - ex, a[1] + ny - ey), (b[0] + nx + ex, b[1] + ny + ey),
                    (b[0] - nx + ex, b[1] - ny + ey), (a[0] - nx - ex, a[1] - ny - ey)])
    return out


def ring(c, r, k=28, rx=None, ry=None, rot=0.0):
    rx, ry = rx or r, ry or r
    cs, sn = math.cos(rot), math.sin(rot)
    return [(c[0] + rx * math.cos(2 * math.pi * i / k) * cs - ry * math.sin(2 * math.pi * i / k) * sn,
             c[1] + rx * math.cos(2 * math.pi * i / k) * sn + ry * math.sin(2 * math.pi * i / k) * cs) for i in range(k)]


def inset(poly, d):
    """A convex polygon moved in by d metres (counter-clockwise or clockwise alike)."""
    n = len(poly)
    area = sum(poly[i][0] * poly[i - 1][1] - poly[i - 1][0] * poly[i][1] for i in range(n))
    sgn = 1 if area > 0 else -1        # the inward normal's side
    lines = []
    for i in range(n):
        a, b = poly[i], poly[(i + 1) % n]
        L = math.dist(a, b)
        nx, ny = sgn * (b[1] - a[1]) / L, -sgn * (b[0] - a[0]) / L
        lines.append(((a[0] + nx * d, a[1] + ny * d), (b[0] + nx * d, b[1] + ny * d)))
    out = []
    for i in range(n):
        (p1, p2), (p3, p4) = lines[i - 1], lines[i]
        den = (p1[0] - p2[0]) * (p3[1] - p4[1]) - (p1[1] - p2[1]) * (p3[0] - p4[0])
        t = ((p1[0] - p3[0]) * (p3[1] - p4[1]) - (p1[1] - p3[1]) * (p3[0] - p4[0])) / den
        out.append((p1[0] + t * (p2[0] - p1[0]), p1[1] + t * (p2[1] - p1[1])))
    return out


def centroid(poly):
    return (sum(p[0] for p in poly) / len(poly), sum(p[1] for p in poly) / len(poly))


def scatter(key, poly, count, spacing, keep_out, edge=2.5, clusters=None, young=0.3, tries=20000, taken=()):
    """count tree spots in poly, `edge` in from its edge, `spacing` apart, clear of keep_out
    [(polygon, metres)], optionally gathered about cluster centres [(e, n, radius)]."""
    x0, x1 = min(p[0] for p in poly), max(p[0] for p in poly)
    y0, y1 = min(p[1] for p in poly), max(p[1] for p in poly)
    placed, k = [], 0
    while len(placed) < count and k < tries:
        kk = f'{key}#{k}'
        k += 1
        if clusters:
            c = clusters[int(phase('c' + kk) * len(clusters)) % len(clusters)]
            a, r = phase('a' + kk) * 2 * math.pi, c[2] * math.sqrt(phase('r' + kk))
            p = (c[0] + r * math.cos(a), c[1] + r * math.sin(a))
        else:
            p = (x0 + (x1 - x0) * phase('x' + kk), y0 + (y1 - y0) * phase('y' + kk))
        if not inside(p, poly) or poly_dist(p, poly) < edge:
            continue
        if any(inside(p, q) or poly_dist(p, q) < m for q, m in keep_out):
            continue
        if any(math.dist(p, q[:2]) < spacing for q in list(placed) + list(taken)):
            continue
        placed.append((p[0], p[1], 'young' if phase('yg' + kk) < young else 'mature'))
    return placed


# ------------------------------------------------------------------ sources
S = {
    'strangers_1866': {"id": "chicago_strangers_guide_1866_parks",
                       "locator": "'The Parks': Dearborn, Union, Jefferson, Vernon, Washington and Lincoln parks, their bounds and state"},
    'tribune_1868': {"id": "chicago_tribune_1868_12_06_parks",
                     "locator": "'Our Parks' (6 December 1868): each city park's size, state and the season's work"},
    'nr_cpd': {"id": "nr_chicago_park_district_mps_1990",
               "locator": "section F II, 'Chicago's Early Parks 1839-1869'"},
    'nr_wsq': {"id": "nr_washington_square_1991",
               "locator": "section 7: the city's improvements of 1869, a few trees, diagonal walks, limestone coping and a board fence"},
    'land_owner_1871': {"id": "land_owner_1871_01_jefferson_park",
                        "locator": "'Jefferson Park, Chicago — as it is being transformed', the whole view"},
    'lincoln_plan_1870': {"id": "lincoln_park_plan_1870",
                          "locator": "'Plan of Lincoln Park, 1870', scale 500 ft to one inch, Webster Avenue to North Avenue"},
    'edwards_1871': {"id": "edwards_chicago_directory_1871",
                     "locator": "list of public parks: Jefferson Park's keeper; Vernon Park 'bet. Lytle and Sibley, Macalaster and Gilpin pl.'"},
    'mitchell': {"id": "mitchell_1870_chicago_map", "locator": "the parks printed on the sheet"},
    'cpd_wicker': {"id": "chicago_park_district_wicker_park_history",
                   "locator": "'History': the Wickers' gift of a four-acre triangle in 1870, fenced to keep cows out"},
}

# ------------------------------------------------------------------ the parks
PARKS = []
GROUNDS = []
FENCES = []

# ---- Dearborn Park: Randolph to Washington, Michigan Avenue to Dearborn Place; an iron railing,
# trodden across corner to corner; replanted after the Sanitary Fair building (1865), barren by 1872.
dp = [(1050.0, -267.6), (1105.4, -267.6), (1108.6, -385.3), (1050.0, -385.3)]
dp_paths = [[(1051.5, -269.0), (1107.0, -384.0)], [(1104.5, -269.0), (1051.5, -384.0)]]
dp_trees = [(e, n, 'young') for e, n, _ in scatter('dearborn', dp, 8, 14.0, [(q, 2.5) for L in dp_paths for q in stroke(L, 1.6)], edge=3.5)]
PARKS.append({
    "id": "dearborn_park", "name": "Dearborn Park", "polygon": rp(dp),
    "placed_by": "between Michigan Avenue's west walk, Dearborn Place's east walk and the walks of Randolph and Washington streets as the 1871 streets draw them",
    "state": "an iron railing round an unkept lawn, trodden across",
    "sources": [S['strangers_1866'], S['tribune_1868'], S['nr_cpd']],
    "says": "Chicago's first park, given by the United States: an oblong of about an acre and a half from Randolph to Washington Street, "
            "between Michigan Avenue and Dearborn Place, inclosed by an iron railing. Its lawn and trees were smothered by the "
            "Sanitary Fair building of 1865; replanted after, it was 'admirably adapted for cutting cross lots' in 1868 and stayed barren until 1872.",
    "trees": [[r1(e), r1(n), k] for e, n, k in dp_trees],
    "tree_note": "The 1866 guide says the park was replanted after the Sanitary Fair; the 1990 nomination that it stayed barren. "
                 "A few young trees are set about its edges; how many and where are this project's.",
})
GROUNDS.append({"park": "dearborn_park", "polys":
                [{"kind": "park_grass", "pts": rp(dp)}] +
                [{"kind": "park_path", "pts": rp(q)} for L in dp_paths for q in stroke(L, 1.6)],
                "surface": "a thin lawn, trodden bare corner to corner"})
IRON = {"post_m": 1.25, "post": [0.06, 1.1], "boards": [[0.18, 0.05], [0.98, 0.05]], "board_t": 0.04, "mat": "iron_dark"}
gap = 1.2   # the corner gates
FENCES += [
    ("dearborn_park", "north", "Randolph Street", [[(1051.0 + gap, -268.2), (1104.8 - gap, -268.2)]], IRON),
    ("dearborn_park", "south", "Washington Street", [[(1051.0 + gap, -384.7), (1107.9 - gap, -384.7)]], IRON),
    ("dearborn_park", "west", "Dearborn Place", [[(1050.6, -268.6 - gap), (1050.6, -384.1 + gap)]], IRON),
    ("dearborn_park", "east", "Michigan Avenue", [[(1104.8, -268.6 - gap), (1108.0, -384.1 + gap)]], IRON),
]

# ---- Washington Square ('Washington Park'): Clark to Dearborn, Washington Place to Lafayette Place.
# 1869: a few trees, two diagonal concrete walks crossing at the centre, a simple board fence.
ws = [(573.7, 1340.5), (672.0, 1340.5), (672.0, 1437.0), (573.7, 1437.0)]
ws_walks = [[(574.5, 1341.3), (671.2, 1436.2)], [(671.2, 1341.3), (574.5, 1436.2)]]
ws_walk_polys = [q for L in ws_walks for q in stroke(L, 2.4)]
ws_trees = scatter('washington_square', ws, 22, 11.0, [(q, 3.2) for q in ws_walk_polys], edge=3.0, young=0.35)
PARKS.append({
    "id": "washington_square", "name": "Washington Square", "polygon": rp(ws),
    "placed_by": "between the walks of Clark and Dearborn streets and of White and Whiting streets (Washington and Lafayette places) as the 1871 streets draw them",
    "state": "fenced, a few trees, two diagonal concrete walks",
    "sources": [S['strangers_1866'], S['tribune_1868'], S['nr_wsq'], S['nr_cpd']],
    "says": "A square of two acres and a half between North Clark and North Dearborn streets, 'with no improvements beyond a fence, "
            "a few trees and foot walks', the walks laid with concrete in 1868-69 from corner to corner, crossing at the centre.",
    "trees": [[r1(e), r1(n), k] for e, n, k in ws_trees],
    "tree_note": "'A number of shade trees of tolerable size' (1866) and 'a few trees' (1868-69); each tree's spot is this project's.",
})
GROUNDS.append({"park": "washington_square", "polys":
                [{"kind": "park_grass", "pts": rp(ws)}] + [{"kind": "concrete_walk", "pts": rp(q)} for q in ws_walk_polys],
                "surface": "grass, two concrete walks corner to corner"})
BOARD = {"post_m": 2.44, "post": [0.14, 1.2], "boards": [[0.35, 0.18], [0.95, 0.18]], "board_t": 0.05, "mat": "frame_white"}
g2 = 2.2
FENCES += [
    ("washington_square", "south", "Washington Place", [[(574.2 + g2, 1341.0), (671.5 - g2, 1341.0)]], BOARD),
    ("washington_square", "north", "Lafayette Place", [[(574.2 + g2, 1436.5), (671.5 - g2, 1436.5)]], BOARD),
    ("washington_square", "west", "North Clark Street", [[(574.2, 1341.0 + g2), (574.2, 1436.5 - g2)]], BOARD),
    ("washington_square", "east", "North Dearborn Street", [[(671.5, 1341.0 + g2), (671.5, 1436.5 - g2)]], BOARD),
]

# ---- Jefferson Park: Monroe to Adams, Throop (Rucker) to Loomis; the pond and walks of The Land
# Owner's view, January 1871, traced on the block. The map's reading of the park lay 60-90 m west.
jp = [(-1967.2, -797.5), (-1784.3, -797.5), (-1784.3, -689.9), (-1967.2, -689.5)]


def jp_xy(cx, cy):
    return (-1967.2 + (cx - 16) / 1048 * 182.9, -689.7 - (cy - 22) / 631 * 107.8)


JP_LAKES = json.loads((Path(__file__).parent / 'jefferson_pond.json').read_text())['pieces']
JP_WALKS = {
    'A': [(15, 20), (150, 35), (320, 18), (495, 15), (620, 25), (780, 30), (950, 25), (1060, 20)],
    'B': [(15, 20), (30, 150), (20, 300), (40, 450), (25, 560), (15, 650)],
    'C': [(15, 650), (200, 610), (380, 630), (500, 655), (700, 640), (850, 600), (1000, 640), (1065, 650)],
    'D': [(1060, 20), (1050, 150), (1030, 300), (1060, 450), (1040, 560), (1065, 650)],
    'E': [(15, 20), (120, 80), (230, 120), (300, 150), (330, 190)],
    'F': [(495, 15), (510, 60), (500, 130), (470, 200), (460, 240), (500, 255)],
    'G': [(530, 250), (620, 230), (760, 215), (900, 200), (1000, 170), (1050, 150)],
    'H': [(640, 420), (720, 400), (820, 380), (960, 350), (1030, 300)],
    'I': [(15, 450), (100, 480), (200, 470), (330, 430), (380, 400)],
    'K': [(560, 560), (700, 540), (800, 560), (900, 600), (1000, 640)],
    'L': [(70, 250), (110, 180), (200, 170), (300, 200), (330, 300), (310, 400), (250, 450), (120, 450), (60, 380), (70, 250)],
}
jp_walks = [[jp_xy(*p) for p in L] for L in JP_WALKS.values()]
# clip the perimeter walks to the block
jp_walks = [[(min(max(e, -1965.6), -1785.9), min(max(n, -795.9), -691.3)) for e, n in L] for L in jp_walks]
jp_walk_polys = [q for L in jp_walks for q in stroke(L, 2.0)]
# the bridges where the walks cross between the pond's pieces (the view's rustic bridges)
jp_bridges = [[(-1906.0, -726.0), (-1899.0, -728.6)], [(-1903.0, -753.5), (-1896.0, -754.5)], [(-1855.5, -757.0), (-1851.5, -762.5)]]
jp_bridge_polys = [q for L in jp_bridges for q in stroke(L, 2.6)]
jp_keep = [(q, 4.5) for q in JP_LAKES] + [(q, 2.2) for q in jp_walk_polys]
jp_trees = scatter('jefferson_park', jp, 56, 9.0, jp_keep, edge=3.0, young=0.7)
PARKS.append({
    "id": "jefferson_park", "name": "Jefferson Park", "polygon": rp(jp), "replaces": "jefferson_park",
    "placed_by": "between the walks of Monroe and Adams streets and of Throop (then Rucker) and Loomis streets as the 1871 streets "
                 "draw them; the map's reading (plan.json jefferson_park) lay 60 to 90 m west of the block the guides name",
    "state": "being laid out: a winding pond with rustic bridges, walks and young trees",
    "sources": [S['strangers_1866'], S['tribune_1868'], S['land_owner_1871'], S['edwards_1871']],
    "says": "A single square of five and a half acres between Monroe and Adams, Throop and Loomis streets, 'simply a breathing space' "
            "in 1868; The Land Owner of January 1871 drew it 'as it is being transformed', with a winding pond crossed by rustic bridges "
            "and walks about it, and Edwards' directory of 1871 names its keeper.",
    "trees": [[r1(e), r1(n), k] for e, n, k in jp_trees],
    "tree_note": "The Land Owner's view shows the park thick with trees; how many stood by October 1871 and where is this project's, "
                 "most of them drawn young, as newly planted.",
})
GROUNDS.append({"park": "jefferson_park", "polys":
                [{"kind": "park_grass", "pts": rp(jp)}]
                + [{"kind": "park_path", "pts": rp(q)} for q in jp_walk_polys]
                + [{"kind": "pond", "pts": rp(q)} for q in JP_LAKES]
                + [{"kind": "bridge", "pts": rp(q)} for q in jp_bridge_polys],
                "surface": "grass, gravel walks, a winding pond and its rustic bridges"})

# ---- Union Park: the pentagon of Lake Street, Bryan Place, Ogden (Southwestern) Avenue, Warren
# Avenue and Reuben Street; drives and walks, a pond of three partly formed circles at its centre,
# iron bridges over it and a rustic bridge to an island at its north end (1868, 1990 nomination).
up = [(-2379.5, -148.9), (-2283.0, -148.9), (-2105.0, -272.0), (-2260.4, -455.0), (-2379.5, -455.0)]
uc = centroid(up)
lobes = [(uc[0] + 13 * math.cos(math.radians(a)), uc[1] + 13 * math.sin(math.radians(a))) for a in (90, 210, 330)]
LOBE_R = 15.0


def in_pond(p):
    return any(math.dist(p, c) < LOBE_R for c in lobes)


pond = []
for i in range(48):
    a = 2 * math.pi * i / 48
    t = 0.0
    while in_pond((uc[0] + (t + 0.25) * math.cos(a), uc[1] + (t + 0.25) * math.sin(a))):
        t += 0.25
    pond.append((uc[0] + t * math.cos(a), uc[1] + t * math.sin(a)))
island = ring((lobes[0][0], lobes[0][1] + 3.0), 4.5, k=16)


def span(a, b):
    """the part of a..b over the pond"""
    pts = [(a[0] + (b[0] - a[0]) * i / 200, a[1] + (b[1] - a[1]) * i / 200) for i in range(201)]
    wet = [p for p in pts if in_pond(p)]
    return [wet[0], wet[-1]] if wet else None


up_drive_ring = inset(up, 22.0)
up_drive = [q for q in stroke(up_drive_ring + [up_drive_ring[0]], 6.0)]
# the drive's gates: Lake Street (north) and Ogden Avenue at Washington Street (south-east)
nm = ((up[0][0] + up[1][0]) / 2, up[0][1]); dn = ((up_drive_ring[0][0] + up_drive_ring[1][0]) / 2, (up_drive_ring[0][1] + up_drive_ring[1][1]) / 2)
cd = ((up[2][0] + up[3][0]) / 2, (up[2][1] + up[3][1]) / 2); cdi = ((up_drive_ring[2][0] + up_drive_ring[3][0]) / 2, (up_drive_ring[2][1] + up_drive_ring[3][1]) / 2)
up_drive += stroke([(nm[0], nm[1] + 1.0), dn], 6.0) + stroke([cd, cdi], 6.0)
up_walk_ring = inset(up, 4.0)
pond_r = max(math.dist(uc, q) for q in pond)
round_pond = ring(uc, pond_r + 5.0, k=36)


def mid(a, b, t=0.5):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def toward(a, c, d):
    """the point d metres from c on the way to a"""
    L = math.dist(a, c)
    return (c[0] + (a[0] - c[0]) * d / L, c[1] + (a[1] - c[1]) * d / L)


# the perimeter walk, a walk round the pond, walks in from the corners and the sides' middles, and
# the two walks over the pond on its iron bridges (west to east, and north to south between the lobes)
up_walks = [up_walk_ring + [up_walk_ring[0]], round_pond + [round_pond[0]]]
for q in (up_walk_ring[0], up_walk_ring[2], up_walk_ring[3], mid(up_walk_ring[4], up_walk_ring[0]), mid(up_walk_ring[3], up_walk_ring[4])):
    up_walks.append([q, toward(q, uc, pond_r + 5.0)])
we = (uc[0] - pond_r - 5.0, uc[1] + 1.5), (uc[0] + pond_r + 5.0, uc[1] + 1.5)
ns_ = (uc[0] + 0.5, uc[1] - pond_r - 5.0), (uc[0] + 0.5, uc[1] + 1.5)
up_walks += [[we[0], we[1]], [ns_[0], ns_[1]]]


def dry_runs(L, wet, step=1.0):
    """the runs of a polyline off the water"""
    pts = []
    for a, b in zip(L, L[1:]):
        k = max(1, int(math.dist(a, b) / step))
        pts += [mid(a, b, i / k) for i in range(k)]
    pts.append(L[-1])
    runs, cur = [], []
    for q in pts:
        if wet(q):
            if len(cur) > 1:
                runs.append(cur)
            cur = []
        else:
            cur.append(q)
    if len(cur) > 1:
        runs.append(cur)
    # thin each run back to its turning points
    out = []
    for r in runs:
        keep = [r[0]] + [q for i, q in enumerate(r[1:-1], 1) if abs((r[i][0] - r[i - 1][0]) * (r[i + 1][1] - r[i][1]) - (r[i][1] - r[i - 1][1]) * (r[i + 1][0] - r[i][0])) > 1e-3] + [r[-1]]
        out.append(keep)
    return out


up_walk_polys = [q for L in up_walks for r in dry_runs(L, in_pond) for q in stroke(r, 2.4)]
bridges = [span(*we), span(*ns_)]
up_bridge_polys = []
for b in bridges:
    (x0, y0), (x1, y1) = b
    L = math.dist(b[0], b[1]) or 1
    ux, uy = (x1 - x0) / L, (y1 - y0) / L
    up_bridge_polys += stroke([(x0 - ux * 1.5, y0 - uy * 1.5), (x1 + ux * 1.5, y1 + uy * 1.5)], 2.8)
# the rustic bridge from the north shore out to the island
north_shore = (lobes[0][0], lobes[0][1] + LOBE_R)
up_bridge_polys += stroke([(north_shore[0], north_shore[1] + 1.5), (north_shore[0], max(p[1] for p in island) - 1.0)], 2.0)
up_walks.append([(north_shore[0], north_shore[1] + 1.0), (north_shore[0], uc[1] + pond_r + 5.0)])
up_walk_polys += stroke(up_walks[-1], 2.0)
up_keep = [(pond, 3.0)] + [(q, 2.5) for q in up_drive] + [(q, 1.8) for q in up_walk_polys]
clusters = []
for i in range(16):
    p = (uc[0] + (phase(f'ucx{i}') - 0.5) * 250, uc[1] + (phase(f'ucy{i}') - 0.5) * 280)
    if inside(p, up):
        clusters.append((p[0], p[1], 16.0))
up_trees = scatter('union_park', up, 120, 6.5, up_keep, edge=3.0, clusters=clusters, young=0.25, tries=40000)
up_trees += scatter('union_park_free', up, 24, 12.0, up_keep, edge=3.0, young=0.3, taken=up_trees)
PARKS.append({
    "id": "union_park", "name": "Union Park", "polygon": rp(up), "replaces": "union_park", "cut_streets": True,
    "placed_by": "the pentagon of Lake Street, Bryan Place, Ogden (Southwestern) Avenue, Warren Avenue and Reuben Street as the 1871 "
                 "streets draw them, inside their walks; the lattice's street stubs inside it are closed",
    "state": "improved 1865-68: drives, walks, a pond of three circles with iron bridges and a rustic bridge to an island, seats",
    "sources": [S['strangers_1866'], S['tribune_1868'], S['nr_cpd'], S['mitchell']],
    "says": "About fourteen acres of flat prairie in the West Division, an irregular pentagon. In 1868 'the carriage drives and walks "
            "have been finished; the miniature lake filled with water and sloped; two iron and two rustic bridges erected for carriages "
            "and pedestrians; a number of seats supplied, and the ground seeded anew'; at its centre a pond 'in the shape of three "
            "partly formed circles', and at its north end a rustic bridge out to a diminutive island.",
    "trees": [[r1(e), r1(n), k] for e, n, k in up_trees],
    "tree_note": "Grass plots 'studded with trees', deciduous and evergreen (the 1870 Board report). The clumps and each tree's spot are "
                 "this project's; all are drawn as the street trees' elm.",
})
GROUNDS.append({"park": "union_park", "polys":
                [{"kind": "park_grass", "pts": rp(up)}]
                + [{"kind": "drive", "pts": rp(q)} for q in up_drive]
                + [{"kind": "park_path", "pts": rp(q)} for q in up_walk_polys]
                + [{"kind": "pond", "pts": rp(pond)}, {"kind": "island", "pts": rp(island)}]
                + [{"kind": "bridge", "pts": rp(q)} for q in up_bridge_polys],
                "surface": "grass, a gravel carriage drive round it, walks, the three-circle pond, its island and bridges"})

# ---- Vernon Park: 300 by 600 feet west of Rucker (Throop) Street across Polk Street, vacant.
vp = [(-1956.0, -1679.0), (-1773.5, -1679.0), (-1773.5, -1588.0), (-1956.0, -1588.0)]
vp_path = stroke([(-1955.5, -1633.4), (-1774.0, -1633.4)], 2.2)
PARKS.append({
    "id": "vernon_park", "name": "Vernon Park", "polygon": rp(vp), "cut_streets": True,
    "placed_by": "between the walks of Loomis and Throop (Rucker) streets as the 1871 streets draw them, 300 feet across Polk Street's line",
    "state": "vacant public ground, Polk Street closed across it",
    "sources": [S['strangers_1866'], S['tribune_1868'], S['edwards_1871'], S['nr_cpd']],
    "says": "'An oblong piece of ground about 300 feet wide by 600 feet long ... just west of Rucker street', which 'interrupts the "
            "continuity of Polk street' (1866); 'another vacant piece of public property' of about an acre and a quarter, 'more a public "
            "square than a park' (1868).",
    "trees": [],
    "tree_note": "Vacant ground: no trees are drawn.",
})
GROUNDS.append({"park": "vernon_park", "polys": [{"kind": "park_grass", "pts": rp(vp)}] + [{"kind": "park_path", "pts": rp(q)} for q in vp_path],
                "surface": "rough grass, a path trodden along Polk Street's line"})

# ---- Wicker Park: the triangle the Wickers gave the city in 1870.
wk = [(-3213.7, 2310.0), (-3060.0, 2310.0), (-3213.7, 2470.0)]
wk_path = stroke([(-3212.0, 2376.0), (-3150.0, 2376.0)], 2.0)
PARKS.append({
    "id": "wicker_park", "name": "Wicker Park", "polygon": rp(wk), "cut_streets": True,
    "placed_by": "the modern park's triangle (OpenStreetMap) set against the reconstructed lattice; the lattice street across it is closed",
    "state": "a four-acre triangle given to the city in 1870, unimproved",
    "sources": [S['cpd_wicker'], S['nr_cpd']],
    "says": "In 1870, laying out their subdivision, Charles G. and Joel H. Wicker gave the city a four-acre triangle for a park. "
            "Its fence and artificial lake came later; it is drawn as the new, open ground.",
    "trees": [],
    "tree_note": "Unimproved in 1871: no trees are drawn.",
})
GROUNDS.append({"park": "wicker_park", "polys": [{"kind": "park_grass", "pts": rp(wk)}] + [{"kind": "park_path", "pts": rp(q)} for q in wk_path],
                "surface": "prairie grass, a trodden path across"})

# ---- T-4169 (owner, 2026-12-12, the leftovers of T-3985): the Douglas neighbourhood's parks south of
# the 1870 map's frame. Groveland and Woodland Parks were the two residential parks Douglas's 1855 plat
# laid out across Cottage Grove Avenue from the University, each an oval green inside a carriage loop
# with the houses round it; the loops still stand (today's East Groveland Park and East Woodland Park,
# OpenStreetMap ways 151464419 and 167540514). Andreas (vol. 2, pp. 105-106) bounds the Douglas tomb's
# grounds 'On the north, two hundred and sixty feet, Woodland Park'. The scene has no Cottage Grove
# Avenue south of Thirty-first Street: its University stands on the reconstructed grid's street
# (T-3888), some 125-165 m east of the real avenue, so the two parks are set across that street from
# it, each green's west end as far from the street as the real green's is from the avenue, with their
# real sizes and their real north-south places (the tomb, set at its real place, keeps Woodland Park on
# its north as Andreas has it).
TICKET_4169, LIBERTY_4169 = 'T-4169', 'L-1871-outskirts-4169'
S['eoc_douglas'] = {"id": "encyclopedia_of_chicago_douglas",
                    "locator": "after the Civil War 'wealthy citizens ... lived in Groveland Park and Woodland Park'"}
S['andreas_tomb'] = {"id": "andreas_1885_v2",
                     "locator": "pp. 105-106: the tomb's grounds bounded 'On the north, two hundred and sixty feet, Woodland Park'"}
S['osm'] = {"id": "osm_streets_2026", "locator": "the loops of East Groveland Park and East Woodland Park round their greens today"}
S['cpd_ellis'] = {"id": "chicago_park_district_ellis_park_history",
                  "locator": "'History': Samuel Ellis's 1855 gift of a wedge-shaped parcel, about three acres, improved only in 1906"}


def oval_park(pid, name, c, rx, ry, trees_n, says, placed_by, extra_sources):
    green = ring(c, 0, 40, rx=rx - 7.0, ry=ry - 7.0)
    outer = ring(c, 0, 40, rx=rx, ry=ry)
    loop = ring(c, 0, 40, rx=rx - 3.5, ry=ry - 3.5)
    drive = stroke(loop + [loop[0]], 5.0)
    oaks = scatter(pid, green, trees_n, 9.0, [], edge=3.0, young=0.15)
    PARKS.append({
        "id": pid, "name": name, "polygon": rp(outer),
        "placed_by": placed_by, "state": "a private green inside a gravelled carriage loop, its houses round it, an oak grove kept on it",
        "sources": [S['eoc_douglas'], S['osm']] + extra_sources, "says": says,
        "trees": [[r1(e), r1(n), k] for e, n, k in oaks],
        "tree_note": "The Douglas estate was called Oakenwald for its oaks, and the greens were laid out in that grove; "
                     "how many trees stood on the green in 1871, and where, are this project's.",
        "ticket": TICKET_4169, "liberty": LIBERTY_4169,
    })
    GROUNDS.append({"park": pid, "polys": [{"kind": "park_grass", "pts": rp(green)}] + [{"kind": "drive", "pts": rp(q)} for q in drive],
                    "surface": "a lawn under oaks inside a gravelled carriage loop"})


oval_park("groveland_park", "Groveland Park", (2413.0, -5910.0), 89.0, 28.0, 34,
          "One of the two private residential parks Stephen A. Douglas's 1855 plat laid out on his Oakenwald land across "
          "Cottage Grove Avenue from the University: an oval green in a carriage loop, the houses facing it; after the war "
          "'wealthy citizens ... lived in Groveland Park and Woodland Park'.",
          "across the scene's street from the University's grounds, as the real green lay across Cottage Grove Avenue from the University, "
          "its size and its north-south place those of today's loop (East Groveland Park)", [])
oval_park("woodland_park", "Woodland Park", (2395.0, -6058.0), 70.0, 24.0, 22,
          "The second of Douglas's two residential parks, south of Groveland Park: an oval green in a carriage loop. Andreas "
          "bounds the Douglas tomb's grounds 'On the north, two hundred and sixty feet, Woodland Park'.",
          "across the scene's street from the University's grounds, north of the Douglas tomb as Andreas bounds it, its size "
          "and its north-south place those of today's loop (East Woodland Park)", [S['andreas_tomb']])

# ---- Ellis Park: Samuel Ellis's 1855 gift to the city, a wedge of about three acres, left
# unimproved until 1906. It lay at Cottage Grove Avenue and Thirty-seventh Street, inside the south
# end of today's (enlarged, 1962) park; the scene's grid street stands on the real avenue's line
# here, so the wedge is set on that street's west side, its point to the north.
el = [(2305.5, -6418.0), (2306.5, -6534.0), (2178.0, -6534.0)]
el_path = stroke([(2300.0, -6532.0), (2262.0, -6480.0), (2296.0, -6430.0)], 1.8)
PARKS.append({
    "id": "ellis_park", "name": "Ellis Park", "polygon": rp(el),
    "placed_by": "on the west side of the scene's grid street where it runs on Cottage Grove Avenue's line, its base on the grid's street "
                 "at Thirty-seventh Street and its point to the north; the wedge's bounds in 1871 are this project's",
    "state": "a wedge of public ground given in 1855, unimproved",
    "sources": [S['cpd_ellis'], S['osm']],
    "says": "In 1855 Samuel Ellis, subdividing his land between Thirty-first and Thirty-ninth Streets, gave the city a wedge-shaped "
            "parcel of about three acres for a park. Nothing was done to it until the Special Park Commission reclaimed it in 1906.",
    "trees": [],
    "tree_note": "Unimproved in 1871: no trees are drawn.",
    "ticket": TICKET_4169, "liberty": LIBERTY_4169,
})
GROUNDS.append({"park": "ellis_park", "polys": [{"kind": "park_grass", "pts": rp(el)}] + [{"kind": "park_path", "pts": rp(q)} for q in el_path],
                "surface": "rough grass, a path trodden across"})

# ---- The Douglas tomb's ground: the State's plot round the tomb, which Andreas bounds by Woodland Park
# on the north and Douglas Avenue (Thirty-fifth Street) on the south. No house stood on it; in the scene
# it runs from the street's walk north to Woodland Park's loop, between the grid street the parks face
# and the shore side, and its trodden path runs from the street to the door on the tomb's west face.
tg = [(2330.0, -6131.0), (2465.0, -6131.0), (2465.0, -6084.5), (2330.0, -6084.5)]
tg_path = stroke([(2366.0, -6131.0), (2384.0, -6106.0), (2394.5, -6099.0)], 2.0)   # to the sepulchre's door, on its west face
PARKS.append({
    "id": "douglas_tomb_ground", "name": "The Douglas tomb's ground", "polygon": rp(tg),
    "placed_by": "round the tomb, from the scene's street at Thirty-fifth Street north to Woodland Park; its east and west "
                 "ends and its size, smaller than Andreas's 402 by 300 feet, are this project's",
    "state": "the State's ground round the unfinished tomb, open grass",
    "sources": [S['andreas_tomb'], {"id": "andreas_1885_v2", "locator": "pp. 105-106: 'on the south, four hundred and two feet, Douglas Avenue (or Thirty-fifth Street)'"}],
    "says": "The ground the State bought round Stephen A. Douglas's grave, where his tomb was begun in 1866; in 1871 only its base "
            "and sepulchre stood, the column and statue raised in 1878-81.",
    "trees": [],
    "tree_note": "No tree is drawn on the tomb's ground; what grew there in 1871 is not recorded.",
    "ticket": TICKET_4169, "liberty": LIBERTY_4169,
})
GROUNDS.append({"park": "douglas_tomb_ground", "polys": [{"kind": "park_grass", "pts": rp(tg)}] + [{"kind": "park_path", "pts": rp(q)} for q in tg_path],
                "surface": "open grass round the tomb, a path trodden from the street to its door"})

# ---- Lincoln Park: the 1870 plan's lakes and drives, Webster Avenue to the Milliman tract, on the
# map's outline; north of Webster the ground added in 1869 is open.
# plan px (x, y, 1) -> local (e, n): least squares on Clark at Wisconsin, Centre and Sophia, Franklin at Wisconsin, Wells at North
LP_AFF = [[1.83271, 0.16575], [-0.02831, -1.81892], [-1088.137, 3940.468]]


def lp(x, y):
    return (LP_AFF[0][0] * x + LP_AFF[1][0] * y + LP_AFF[2][0], LP_AFF[0][1] * x + LP_AFF[1][1] * y + LP_AFF[2][1])


LP = [(116.85, 4262.0), (499.72, 4262.13), (638.19, 3392.44), (243.1, 3392.3)]
lp_lakes = [
    [lp(*p) for p in [(797, 150), (803, 140), (812, 134), (822, 132), (832, 136), (836, 146), (834, 156), (840, 166), (848, 168), (852, 158),
                      (854, 146), (860, 142), (864, 150), (862, 162), (856, 174), (852, 186), (848, 196), (842, 204), (834, 206), (826, 210),
                      (818, 212), (810, 208), (805, 198), (800, 188), (796, 176), (795, 162)]],
    [lp(*p) for p in [(802, 240), (812, 236), (822, 240), (830, 236), (842, 232), (852, 234), (860, 240), (866, 248), (870, 258), (868, 268),
                      (862, 276), (856, 282), (850, 290), (842, 292), (834, 290), (826, 292), (818, 290), (810, 284), (806, 274), (802, 262),
                      (800, 250)]],
    [lp(*p) for p in [(790, 95), (800, 88), (812, 86), (824, 90), (828, 100), (826, 112), (818, 120), (808, 124), (798, 122), (790, 112), (788, 102)]],
]
LP_DRIVES = [
    [(700, 58), (760, 55), (820, 52), (878, 52)],                                     # along Webster Avenue
    [(878, 52), (905, 80), (915, 110), (925, 150), (935, 185), (940, 220), (945, 260), (948, 300), (945, 330), (930, 350)],   # the shore drive
    [(700, 58), (698, 120), (700, 190), (705, 250), (712, 300), (735, 330)],          # along Clark Street
    [(735, 330), (790, 330), (850, 335), (930, 350)],                                  # across the south end
    [(705, 160), (745, 175), (770, 195), (800, 218), (830, 222), (870, 218), (905, 205), (935, 185)],   # between the lakes
    [(760, 55), (765, 100), (775, 135), (790, 165)],
]
LP_WALKS = [
    [(795, 128), (790, 150), (788, 175), (795, 200), (805, 214)],
    [(866, 140), (874, 165), (870, 195), (862, 214)],
    [(798, 228), (796, 255), (800, 280), (815, 296), (840, 298), (866, 290), (878, 265), (875, 238)],
    [(740, 80), (735, 110), (745, 140), (742, 200), (735, 250), (745, 300)],
    [(880, 90), (885, 130), (895, 170)],
    [(880, 240), (895, 270), (900, 300), (880, 330)],
]
lp_drives = [[lp(*p) for p in L] for L in LP_DRIVES]
lp_walks = [[lp(*p) for p in L] for L in LP_WALKS]


def clamp_in(L, poly, d=4.0):
    """pull points that fall outside the map's outline back inside it"""
    out = []
    c = centroid(poly)
    for p in L:
        q = p
        k = 0
        while (not inside(q, poly) or poly_dist(q, poly) < d) and k < 200:
            q = (q[0] + (c[0] - q[0]) * 0.01, q[1] + (c[1] - q[1]) * 0.01)
            k += 1
        out.append(q)
    return out


lp_drives = [clamp_in(L, LP, 6.0) for L in lp_drives]
lp_walks = [clamp_in(L, LP, 4.0) for L in lp_walks]
lp_drive_polys = [q for L in lp_drives for q in stroke(L, 7.0)]
lp_walk_polys = [q for L in lp_walks for q in stroke(L, 2.4)]
lp_walk_polys = [q for q in lp_walk_polys if not any(inside(centroid(q), k) for k in lp_lakes)]
webster_n = lp(790, 54)[1]
lp_improved = [p for p in LP]
lp_keep = [(q, 4.0) for q in lp_lakes] + [(q, 3.0) for q in lp_drive_polys] + [(q, 2.0) for q in lp_walk_polys]
lp_clusters = []
for i in range(40):
    p = lp(700 + phase(f'lcx{i}') * 245, 60 + phase(f'lcy{i}') * 290)
    if inside(p, LP):
        lp_clusters.append((p[0], p[1], 18.0))
lp_trees = scatter('lincoln_park', LP, 230, 7.0, lp_keep, edge=4.0, clusters=lp_clusters, young=0.45, tries=60000)
# north of Webster Avenue, ground added in 1869: a few trees standing free
north = [p for p in LP]
lp_trees += [t for t in scatter('lincoln_park_north', LP, 60, 22.0, lp_keep, edge=6.0, young=0.2, taken=lp_trees, tries=20000)
             if t[1] > webster_n + 10][:18]
PARKS.append({
    "id": "lincoln_park", "name": "Lincoln Park", "polygon": [[r1(x), r1(y)] for x, y in LP], "replaces": "lincoln_park",
    "placed_by": "the outline read off Mitchell's 1870 map (plan.json lincoln_park, kept); the lakes, drives and walks traced from the "
                 "1870 plan of the park, registered on five street corners of the 1871 streets",
    "state": "improved since 1865: drives, gravel walks, lakes, mounds and plantations; the ground north of Webster Avenue newly added",
    "sources": [S['lincoln_plan_1870'], S['strangers_1866'], S['tribune_1868'], S['nr_cpd'], S['mitchell']],
    "says": "Sixty acres on the lake shore north of the old City Cemetery, 'the only park in the city which presents any variety of "
            "surface'. By 1868 its drives and gravel walks were laid, small lakes dug and its ground planted; the plan of 1870 shows two "
            "lakes and a pond among looping drives and walks between Webster Avenue and the Milliman tract.",
    "trees": [[r1(e), r1(n), k] for e, n, k in lp_trees],
    "tree_note": "The 1870 plan draws the park thick with plantations; the 1868 report counts evergreens among them. The clumps follow "
                 "the plan's beds loosely; each tree's spot is this project's, and all are drawn as the street trees' elm.",
})
GROUNDS.append({"park": "lincoln_park", "polys":
                [{"kind": "park_grass", "pts": [[r1(x), r1(y)] for x, y in LP]}]
                + [{"kind": "drive", "pts": rp(q)} for q in lp_drive_polys]
                + [{"kind": "park_path", "pts": rp(q)} for q in lp_walk_polys]
                + [{"kind": "pond", "pts": rp(q)} for q in lp_lakes],
                "surface": "grass, gravel drives and walks, lakes"})

# ---- T-4194 (owner, 2026-12-14, the missing 1871 places): the old Catholic Cemetery, 'On North side,
# bet. Schiller and North av.' (Edwards 1871), Mitchell's CATHOLIC CEMETERY from Dearborn Street to the
# lake. Laid here as ground (it refuses the context city's lots, as a park does); a patch of its graves
# is a structure (docs/RESEARCH/markets-parks-1871-4194/build.py, catholic_cemetery_1871). Its edges: the
# east walk line of North Dearborn Street, the north walk line of Schiller Street, the shore (3 m in)
# and North Avenue's line, leaving out the Lake Hospital's ground at its north-east corner.
TICKET_4194, LIBERTY_4194 = 'T-4194', 'L-1871-markets-parks-4194'
S['edwards_cemeteries'] = {"id": "edwards_chicago_directory_1871",
                           "locator": "City and County Record, Cemeteries: 'CATHOLIC — On North side, bet. Schiller and North av. Office, 15 East Madison. T. D. Guinea, supt.'"}
S['mitchell_catholic'] = {"id": "mitchell_1870_chicago_map", "locator": "CATHOLIC CEMETERY lettered between Schiller Street and North Avenue, Dearborn Street to the lake"}
S['andreas_clarke'] = {"id": "andreas_1885_v2",
                       "locator": "the fire narrative: William H. Clarke's residence 'on Dearborn Street, fronting the Catholic Cemetery on the lake shore, and about two blocks south of the old Chicago Cemetery'"}
cc = [(678.6, 2346.3), (910.0, 2346.3), (851.0, 2655.0), (804.0, 2662.0), (804.0, 2699.5), (673.1, 2699.5), (675.9, 2519.7)]
cc_graves = [(686.0, 2462.0), (728.0, 2462.0), (728.0, 2526.0), (686.0, 2526.0)]   # catholic_cemetery_1871's patch
cc_path = stroke([(674.5, 2600.0), (760.0, 2600.0), (800.0, 2560.0)], 2.0)
cc_trees = scatter('catholic_cemetery', cc, 26, 16.0, [(cc_graves, 3.0)] + [(q, 2.0) for q in cc_path], edge=4.0, young=0.25)
PARKS.append({
    "id": "catholic_cemetery", "name": "The Catholic Cemetery", "polygon": rp(cc),
    "placed_by": "between North Dearborn Street's east walk, Schiller Street's north walk, the 1870 plan's shore and North Avenue's "
                 "line, the Lake Hospital's ground at the north-east corner left out",
    "state": "the old Catholic burial ground, burials stopped and the removals to Calvary begun, grass-grown behind a board fence",
    "sources": [S['edwards_cemeteries'], S['mitchell_catholic'], S['andreas_clarke']],
    "says": "The old Catholic Cemetery on the lake shore, between Schiller Street and North Avenue from Dearborn Street to the lake, "
            "south of the City Cemetery. Burials there had stopped and its dead were being moved to Calvary; houses on Dearborn "
            "Street faced it across the street.",
    "trees": [[r1(e), r1(n), k] for e, n, k in cc_trees],
    "tree_note": "No source read counts the cemetery's trees; a few are set about the ground, each spot this project's.",
    "ticket": TICKET_4194, "liberty": LIBERTY_4194,
    "fence_note": "A board fence along the cemetery's street fronts, posts eight feet apart with two boards, a gate where the path "
                  "goes in; no source read describes it, so it is this project's (L-1871-markets-parks-4194).",
})
GROUNDS.append({"park": "catholic_cemetery", "polys": [{"kind": "park_grass", "pts": rp(cc)}] + [{"kind": "park_path", "pts": rp(q)} for q in cc_path],
                "surface": "rough grass over the graves, a path trodden in from Dearborn Street"})
g3 = 1.6
FENCES += [
    ("catholic_cemetery", "west", "North Dearborn Street",
     [[(678.3, 2347.0), (675.9, 2519.7), (674.7, 2598.4)], [(674.7, 2601.6), (673.4, 2698.8)]], BOARD),
    ("catholic_cemetery", "south", "Schiller Street", [[(678.9 + g3, 2346.6), (905.0, 2346.6)]], BOARD),
]

# ---- T-4194 round 4 (M4): Ogden's Grove, the German picnic grove on Clybourn Avenue. Edwards (1871) lists
# 'Rinderer Peter, Ogden's Grove Hall and saloon, 415 and 417 Clybourn av.'; the same keeper at 415 Clybourn
# in 1888 (Hollister); 'Ogden's Grove on Willow street' (1885, the Spies abstract); 'Clybourn u. Willow',
# 'Ecke Willow und Clybourn Aves.' (Abendpost, 1891-1903). The fire 'reached Wright's Grove and Ogden's
# Grove, where its progress was impeded by the dampness of the timber' (1871; Andreas). Laid on the north-
# east side of Clybourn Avenue south-east from Willow Street and Sheffield Avenue, back to Bissell Street, cut off
# 165 m down Clybourn: the corner is the sources', the side, the bounds and the size are this project's
# (L-1871-ogdens-grove-4194). The hall and saloon stand on its Clybourn front (ogdens_grove_hall_1871,
# docs/RESEARCH/markets-parks-1871-4194/build.py).
LIBERTY_OGDEN = 'L-1871-ogdens-grove-4194'
S['edwards_rinderer'] = {"id": "edwards_chicago_directory_1871",
                         "locator": "alphabetical list: 'Rinderer Peter, Ogden's Grove Hall and saloon, 415 and 417 Clybourn av.'"}
S['hollister_ogden'] = {"id": "hollister_1888_picnic_grounds_guide",
                        "locator": "'Ogden's Grove, 415 Clybourn Avenue ... P. Rinderer, at the Grove, should be seen for dates.'"}
S['spies_ogden'] = {"id": "spies_trial_abstract_1887_ogdens_grove",
                    "locator": "'a picnic at Ogden's Grove on Willow street, on the north side' (1885); 'the prairie, about Clybourn avenue, behind Ogden's Grove'"}
S['abendpost_ogden'] = {"id": "abendpost_1891_1903_ogdens_grove_notices",
                        "locator": "'OGDEN'S GROVE, Clybourn u. Willow' (1891); 'Ecke Willow und Clybourn Aves.' (1892); 'Clybourn Avenue und Willow Strasse' (1903)"}
S['tribune_ogden'] = {"id": "chicago_tribune_1875_1876_ogdens_grove",
                      "locator": "'Ogden's Grove on Clybourn avenue' (3 July 1876), reached 'west on North avenue'; 'Clybourn A. cars run to the Grove' (1 August 1875)"}
S['fire_ogden'] = {"id": "great_fire_leading_newspaper_accounts_1871",
                   "locator": "'till it reached Wright's grove, and Ogden's grove, where it did not progress so easily amid the wet timber'"}
S['andreas_ogden'] = {"id": "andreas_1885_v2",
                      "locator": "the fire narrative, North Division: 'until it reached Wright's Grove and Ogden's Grove, where its progress was impeded by the dampness of the timber'"}
# The block the drawn streets leave (each street's walk plus 0.3 m kept clear), from its Clybourn Avenue tip at
# Sheffield Avenue: Sheffield, Willow and Bissell, cut square across 165 m down Clybourn Avenue.
og = [(-1232.7, 2993.8), (-1232.8, 3000.2), (-1225.9, 3000.8), (-1146.5, 3001.7), (-1142.8, 2995.8), (-1138.4, 2990.6),
      (-1069.8, 2924.5), (-1114.6, 2878.6)]
og_hall = [(-1195.7, 2988.3), (-1203.1, 2995.6), (-1218.0, 2980.3), (-1210.5, 2973.1)]   # ogdens_grove_hall_1871's hall
og_saloon = [(-1209.4, 2989.1), (-1213.8, 2993.3), (-1222.3, 2984.6), (-1218.0, 2980.3)]  # and its saloon
OG_GATE = (-1205.58, 2967.39)                    # the gate in the Clybourn Avenue fence, 38 m down from the tip
og_path = stroke([OG_GATE, (-1194.4, 2978.8), (-1184.7, 2988.9)], 2.2)
og_trees = scatter('ogdens_grove', og, 92, 7.0, [(og_hall, 3.0), (og_saloon, 3.0)] + [(q, 1.5) for q in og_path],
                   edge=3.0, young=0.12)
PARKS.append({
    "id": "ogdens_grove", "name": "Ogden's Grove", "polygon": rp(og),
    "placed_by": "on the north-east side of Clybourn Avenue at Willow Street, the corner the directories and notices name, between "
                 "the walks of Clybourn Avenue, Sheffield Avenue, Willow Street and Bissell Street, cut off 165 m down Clybourn Avenue",
    "state": "a wooded picnic and beer grove, its hall and saloon on Clybourn Avenue, open on summer Sundays",
    "sources": [S['edwards_rinderer'], S['abendpost_ogden'], S['spies_ogden'], S['tribune_ogden'], S['hollister_ogden'],
                S['fire_ogden'], S['andreas_ogden']],
    "says": "Ogden's Grove, a German picnic and beer grove on Clybourn Avenue at Willow Street, kept by Peter Rinderer, with a hall and "
            "saloon on the avenue. Societies marched out to it for summer festivals. On the night of the fire its wet timber slowed "
            "the flames at the north edge, and the grove was not burned.",
    "trees": [[r1(e), r1(n), k] for e, n, k in og_trees],
    "tree_note": "The grove was wooded ('the wet timber', 1871); no source read counts or names its trees, so every tree's place is "
                 "this project's (L-1871-ogdens-grove-4194).",
    "ticket": TICKET_4194, "liberty": LIBERTY_OGDEN,
    "fence_note": "A board fence round the grove, posts eight feet apart with two boards, a gate on Clybourn Avenue; the grove charged "
                  "admission (1875), but no source read describes its fence, so the fence is this project's (L-1871-ogdens-grove-4194).",
})
GROUNDS.append({"park": "ogdens_grove", "polys": [{"kind": "park_grass", "pts": rp(og)}] + [{"kind": "park_path", "pts": rp(q)} for q in og_path],
                "surface": "grass under the trees, a path trodden in from the gate on Clybourn Avenue"})


def _along(a, b, t0, t1):
    """The piece of a-b from t0 to t1 metres along it."""
    L = math.dist(a, b)
    ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
    return [(a[0] + ux * t0, a[1] + uy * t0), (a[0] + ux * t1, a[1] + uy * t1)]


def _bearing(a, b):
    """The compass bearing from a to b, degrees clockwise from north."""
    return math.degrees(math.atan2(b[0] - a[0], b[1] - a[1])) % 360.0


_cly = math.dist(og[0], og[7])
FENCES += [
    # Clybourn Avenue, from the tip at Sheffield Avenue: to the saloon, then from the hall to the gate and from the gate to
    # the grove's south-east end.
    ("ogdens_grove", "clybourn", "Clybourn Avenue",
     [_along(og[0], og[7], g3, 13.9), _along(og[0], og[7], 30.4, 36.4), _along(og[0], og[7], 39.4, _cly - g3)], BOARD,
     _bearing(og[0], og[7])),
    ("ogdens_grove", "sheffield", "Sheffield Avenue", [_along(og[0], og[1], g3, math.dist(og[0], og[1]) - g3)], BOARD,
     _bearing(og[0], og[1])),
    ("ogdens_grove", "willow", "Willow Street", [_along(og[1], og[3], g3, math.dist(og[1], og[3]) - g3)], BOARD,
     _bearing(og[1], og[3])),
    ("ogdens_grove", "bissell_corner", "Bissell Street", [_along(og[3], og[4], g3, math.dist(og[3], og[4]))], BOARD,
     _bearing(og[3], og[4])),
    ("ogdens_grove", "bissell_bend", "Bissell Street", [_along(og[4], og[5], 0.6, math.dist(og[4], og[5]))], BOARD,
     _bearing(og[4], og[5])),
    ("ogdens_grove", "bissell", "Bissell Street", [_along(og[5], og[6], 0.6, math.dist(og[5], og[6]) - g3)], BOARD,
     _bearing(og[5], og[6])),
    ("ogdens_grove", "southeast", "south-east", [_along(og[6], og[7], g3, math.dist(og[6], og[7]) - g3)], BOARD,
     _bearing(og[6], og[7])),
]

KINDS = {
    "drive": {"hex": "#958771", "jitter": 0.08, "layer": 1, "what": "a park's carriage drive, gravelled"},
    "concrete_walk": {"hex": "#a9a397", "jitter": 0.05, "layer": 1, "what": "a park walk laid with concrete"},
    "pond": {"hex": "#3c4a4a", "jitter": 0.04, "layer": 1, "what": "a park's pond: still water"},
    "island": {"hex": "#5c6c3f", "jitter": 0.12, "layer": 2, "what": "a grassed island in a park's pond"},
    "bridge": {"hex": "#6f5d48", "jitter": 0.06, "layer": 2, "what": "a footbridge's deck over a park's pond"},
}

NAMES = {p['id']: p['name'] for p in PARKS}
PK = {p['id']: p for p in PARKS}


def ground_record(g):
    p = next(x for x in PARKS if x['id'] == g['park'])
    return {
        "id": f"{g['park']}_ground_1871", "name": NAMES[g['park']], "years": ["1871"], "kind": "park_grass",
        "polys": g['polys'], "where": p['placed_by'], "surface": g['surface'], "says": p['says'],
        "grade": "documented", "position_grade": "inferred", "surface_grade": "reconstructed",
        "placed_by": p['placed_by'], "sources": p['sources'],
        "note": "The park's place and state are from the sources; the layout of its walks and drives is traced where a plan or view "
                "gives it (Jefferson Park, Lincoln Park) and otherwise this project's.",
        "ticket": p.get("ticket", TICKET), "liberty": p.get("liberty", LIBERTY),
    }


def fence_landmark(park, side, street, lines, spec, bearing=0.0):
    """`bearing` (T-4194, Ogden's Grove): a fence on a slanting street is set in a frame turned to run
    along it (z along the bearing, x across it, as tools/build_landmarks.py reads a landmark's parts), so
    its footprint is the fence's own strip and not the box round it, which would reach into the street."""
    pad = spec['post'][0] / 2
    t = math.radians(bearing)
    u, v = (math.sin(t), math.cos(t)), (math.cos(t), -math.sin(t))
    x0 = min(p[0] for L in lines for p in L) - pad; x1 = max(p[0] for L in lines for p in L) + pad
    z0 = min(p[1] for L in lines for p in L) - pad; z1 = max(p[1] for L in lines for p in L) + pad
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    if bearing:
        pts = [p for L in lines for p in L]
        cx, cz = (min(p[0] for p in pts) + max(p[0] for p in pts)) / 2, (min(p[1] for p in pts) + max(p[1] for p in pts)) / 2

    def own(p):
        de, dn = p[0] - cx, p[1] - cz
        return [round(de * v[0] + dn * v[1], 2), round(de * u[0] + dn * u[1], 2)]
    iron = spec['mat'] == 'iron_dark'
    return {
        "id": f"{park}_fence_{side}_1871", "name": f"{NAMES[park]}'s {'railing' if iron else 'fence'}, {street} side",
        "kind": "massing", "kind_words": "A park's iron railing" if iron else "A park's board fence",
        "years": ["1871"], "ticket": PK[park].get("ticket", TICKET), "liberty": PK[park].get("liberty", LIBERTY),
        "at": {"local": [round(cx, 2), round(cz, 2)], "bearing": round(bearing, 2),
               "basis": "on the park's edge inside the street's walk, open at the corners"},
        "where": f"along the {street} side of {NAMES[park]}",
        "form": {"rail_fences": [{"line": [own(p) for p in L], "post_m": spec['post_m'],
                                  "post": spec['post'], "boards": spec['boards'], "board_t": spec['board_t'], "mat": spec['mat']}
                                 for L in lines]},
        "sources": next(x for x in PARKS if x['id'] == park)['sources'],
        "grade": "documented", "position_grade": "inferred", "form_grade": "reconstructed",
        "form_note": PK[park].get("fence_note") or ("An iron railing, as the guides of 1866 and 1868 say; its posts, rails and height are this project's, the gates at the corners where the park was cut across."
                      if iron else "'A simple board fence' (1869); posts eight feet apart with two boards, painted pale like Lake Park's, the gates at the corners where the diagonal walks begin."),
    }


if __name__ == '__main__':
    fence_recs = [fence_landmark(*f) for f in FENCES]
    doc = {"kind": "parks_1871", "ticket": TICKET, "liberty": LIBERTY, "generated_by": "docs/RESEARCH/parks-1871-3985/build.py",
           "note": "Each park's ground on the 1871 streets. `polygon` keeps buildings and the lattice off it; `cut_streets` closes the "
                   "streets that ran through it (cut_polygon, set in 1.5 m from its edge so the streets along it keep their walks); "
                   "`replaces` names the map reading (plan.json parks) it takes the place of; `trees` are [e, n, kind], drawn by "
                   "tools/lay_1871_street_furniture.py with the park's card.",
           "parks": []}
    trees = {"kind": "parks_1871_trees", "ticket": TICKET, "liberty": LIBERTY, "generated_by": doc["generated_by"],
             "note": "Each park's trees [e, n, kind], drawn by tools/lay_1871_street_furniture.py (park_trees_1871) with the park's card.",
             "parks": [{"id": p["id"], "name": p["name"], "sources": p["sources"], "tree_note": p["tree_note"], "trees": p["trees"],
                        **({"liberty": p["liberty"]} if p.get("liberty") else {})} for p in PARKS]}
    for p in PARKS:
        rec = {k: v for k, v in p.items() if k not in ("trees", "tree_note", "fence_note")}
        if p.get('cut_streets'):
            rec['cut_polygon'] = rp(inset([tuple(q) for q in p['polygon']], 1.5))
        doc['parks'].append(rec)
    R = json.loads(RES.read_text())
    R['ground_kinds'].update(KINDS)
    grounds = [ground_record(g) for g in GROUNDS]

    def merge(have, recs):
        # T-4169: a record already in the file is rewritten where it stands and a new one is added at the
        # end, so a re-run moves nothing it does not change.
        byid = {r['id']: r for r in recs}
        out = [byid.pop(r['id'], r) for r in have]
        return out + [r for r in recs if r['id'] in byid]
    R['grounds'] = merge(R['grounds'], grounds)
    R['landmarks'] = merge(R['landmarks'], fence_recs)
    for p in doc['parks']:
        print(f"{p['id']:18} trees {len(next(t for t in trees['parks'] if t['id'] == p['id'])['trees']):4}  polys {len(next(g for g in grounds if g['id'].startswith(p['id']))['polys'])}")
    print('fences', len(fence_recs))
    if '--write' in sys.argv:
        OUT.write_text(json.dumps(doc, indent=1, ensure_ascii=True) + '\n')
        TREES.write_text(json.dumps(trees, indent=1, ensure_ascii=True) + '\n')
        RES.write_text(json.dumps(R, indent=1, ensure_ascii=False) + '\n')
        print('wrote', OUT, TREES, RES)
