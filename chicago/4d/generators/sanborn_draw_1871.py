"""T-4183: the 1871 town drawn to the traced 1868-9 Sanborn sheets.

The owner, 2026-12-13 (decision card "File which Sanborn tickets into the 1871 band?": "All
three"), and on this ticket: "As complete this I assume you will shift and alter some of the
existing structures, just make sure you don't start needing to shift things to block roads or
rails or walkways etc ... Unless it's more sensible to move the street but I think that would
be rare."

data/traces/sanborn_1868_9/tracings.json holds every outline the 26 registered sheets draw
(T-4182), each projected with its sheet's fit, good to 3-16 m. The town's streets (drawn on
today's centrelines, modern_clip.json) win wherever the two disagree, so each outline
is first fitted to its own block:

  1. BLOCKS. The ground the drawn streets, walks and crossings leave, on a 1 m grid, split into
     its connected pieces, water taken out. A block is one piece.
  2. FIT. Each outline belongs to the block most of it falls on (or, if it lies wholly on a way,
     the nearest within 6 m). A block's outlines are moved together, by the whole-metre shift of
     at most SHIFT_MAX_M that puts most of them on the block (the least shift among equals). A
     block whose outlines still fall less than FIT_MIN of their area on it after the shift is not
     fitted: its sheet and its streets disagree by more than a shift explains.
     A block's shift stays within PRIOR_M of its sheet's correction where it lies: a block whose
     best shift is plain keeps it, any other takes the median of the plain blocks of its sheet
     within FIELD_REACH_M where they agree, else its sheet's (T-4422: a sheet that draws its
     cross streets narrower, as sheet 9 does, leaves each block row a different distance off).
     T-4422: a block a shift leaves short of FIT_MIN is judged again with its front rows pushed
     back off the ways they overhang (where the sheet's block runs longer than the drawn one).
     It is fitted when the outlines that land at least half on it are FIT_MIN on it, no more than
     ROW_LOST_MAX of its outlines land off it (those are not drawn), and its rows leave no more
     than FRONT_LOSS_MAX of the street edge the town builds bare.
  3. CLIP. A fitted outline is cut off every way it still reaches, and drawn as a rectangle:
     facing its nearest street, the outline's own extent there where it fills that rectangle,
     its largest inscribed rectangle where it does not (an L, a notched back).

Then, in each fitted block, every generated building is matched to the outline it overlaps
most, and:

  * drawn to it: storeys and brick or frame from the sheet where they are legible (T-4113's
    kit-form search), and the outline's footprint where it differs by more than LOT_TOL_M;
  * a second building the town drew on one outline is taken off (the sheet draws one);
  * a building on a lot inside the sheet's survey with no outline near is taken off (the sheet
    draws the lot empty);
  * an outline the town drew nothing on is added, as the kit form its construction, storeys,
    size and printed use call for, when it is ADD_MIN_M2 or larger (smaller ones are the yard's
    sheds and privies, which data/lots/1871.json draws on every lot).

Nothing is moved, widened or added onto a way: a new footprint that would reach a carriageway,
walk, crossing, deck or quay by more than GRACE_M, come near a track, stand on a bridge's
approach, a slip, a dock, a lumber yard, a park, water or another building keeps the old form
(a redraw) or is not drawn (an add), each counted with its reason. Buildings a tool or test names
by id (PINNED) are never redrawn or taken off. In a block that is not fitted, only the storeys and
brick or frame of a building whose centre an outline covers are drawn from the sheet.

Every outline's outcome is written to data/traces/sanborn_1868_9/drawn_1871.json. The survey is
1868-9: what it gives the 1871 town is inferred, never attested.
"""
from __future__ import annotations

import collections
import hashlib
import json
import math
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
from shapely import contains_xy
from shapely.affinity import translate
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[1]
TRACINGS = ROOT / "data/traces/sanborn_1868_9/tracings.json"
DRAWN = ROOT / "data/traces/sanborn_1868_9/drawn_1871.json"

RES = 1.0            # the block grid, metres a cell
SHIFT_MAX_M = 25     # the most a block's outlines move: the fits' residuals reach 16 m, and the downtown
                     # streets are Mitchell's 1870 lines (16-19 m RMS against today's, T-4085)
PRIOR_M = 7          # a group's shift stays this near its sheet's correction field there
SHIFT_SLACK = .03    # of a block's outline area: shifts this close to the best count as equal
# T-4183: the smallest footprint the generated rooms of every kit plan in (interiors/lib: a
# street door and a stair hall beside a room, a legal flight; measured over the drawn town)
ROOMY_W, ROOMY_W_TALL, ROOMY_D, ROOMY_D_HALF = 4.8, 6.5, 8.5, 12.0
ROOMY_D_KIT = {"warehouse": 17.0, "factory": 17.0}   # a works' dog-leg stair hall
ROOMY_W_GARRET = {"villa_hip": 7.2}  # T-4422: a hipped villa's half storey: its gable windows need a room behind
ROOMY_D_FOUR = 10.5  # four storeys and more: a dog-leg's three flights need a landing at each end
# T-4183: the largest footprint a kit building is drawn at (the town's largest before the sheets,
# 23.6 by 39 m): a phone holds one walkable interior of it under its building ceiling
# (tools/test_interiors_tier_cost*.mjs); a larger outline is a block of several fronts or a works
BIG_W, BIG_D = 24.0, 40.0
# T-4183: tools/check_city_1871.py holds two buildings apart on the town's lattice axes (each one's
# extent along u and v): neither may lap the other by more than 25 mm on both. A drawn building
# that laps a neighbour by up to TRIM_M is cut back to the shared wall; more, and it gives way.
LAP_M = .015
TRIM_M = 1.5


def too_big(rec):
    return rec["width_m"] > BIG_W or rec["depth_m"] > BIG_D
PUSH_MAX_M = 10.0    # the most a front row is pushed back off a way it overhangs
FIELD_REACH_M = 160  # T-4422: the plain groups that set a group's correction lie this near it
SPREAD_M = 6.0       # a sheet's plain groups agree on its correction when this near their median
FIT_MIN = .9         # share of a block's outline area on the block, after its shift, for a fit
ROW_LOST_MAX = .25   # T-4422: the most of a block's outlines that may land off it once its rows are pushed
FRONT_LOSS_MAX = .15 # T-4422: the most of a block's built street edge its pushed rows may leave bare
FRONT_NEAR_M = 3.0   # a street edge this near a footprint is built
KEEP_MIN = .5        # share of an outline left once cut off the ways, for it to be drawn
LOT_TOL_M = 2.0      # a footprint within this of its outline (width, depth, centre) keeps its form
TURN_TOL_DEG = 8.0
ADD_MIN_M2 = 40.0    # smaller outlines are the yard's outbuildings (data/lots/1871.json)
IRREGULAR_MIN = .6   # an irregular outline is added as its main block only where that is this much of it
FILL_RECT = .8       # an outline filling this much of its facing rectangle is drawn as that rectangle
GRACE_M = .15        # tools/check_1871_buildings_off_ways.py
MATCH_MIN = .3       # a building and an outline are one where they overlap this much of the smaller
SURVEY_CLOSE_M = 25  # the sheet's survey: its outlines' ground, gaps narrower than twice this closed
EMPTY_CLEAR_M = 3.0  # a building with no outline this near, inside the survey, stands on an empty lot

# Buildings named by id in a tool, test, jaunt, the fire record or the street walls' named
# buildings (grep of tools/, docs/, renderers/, interiors/ and the hand-kept data, 2026-12-18):
# they keep their footprints and are never taken off.
PINNED = frozenset((
    'context1871_core_0000_000_s_02', 'context1871_core_0046_014_s_10', 'context1871_core_0051_004_n_15',
    'context1871_core_0051_012_s_04', 'context1871_core_0052_017_n_r16', 'context1871_core_0058_000_n_07',
    'context1871_core_0064_018_n_04', 'context1871_core_0070_003_s_07', 'context1871_core_0071_013_s_05',
    'context1871_core_0071_016_n_02', 'context1871_core_0074_030_s_r04', 'context1871_core_0074_036_n_r03',
    'context1871_core_0088_000_n_03', 'context1871_core_0088_000_n_06', 'context1871_core_0088_001_n_01',
    'context1871_core_0097_012_n_04', 'context1871_core_0100_001_n_r03', 'context1871_core_0108_006_n_r02',
    'context1871_core_0108_006_n_r03', 'context1871_core_0108_006_n_r04', 'context1871_core_0116_003_s_r00',
    'context1871_core_0125_001_s_02', 'context1871_core_0165_010_s_r04', 'context1871_core_0176_035_s_r09',
    'context1871_core_0184_017_s_01', 'context1871_core_0193_010_n_08', 'context1871_core_0193_037_s_r00',
    'context1871_core_0193_037_s_r01', 'context1871_core_0193_037_s_r02', 'context1871_core_0220_000_n_04',
    'context1871_core_0228_003_s_r01', 'context1871_core_0236_004_n_r03', 'context1871_core_0240_008_n_03',
    'context1871_core_0249_008_s_07', 'context1871_wabash_0209_089'))

# The printed uses the town draws as works (a shed, shop or mill, by its construction and size).
WORKS_WORDS = ("mill", "factory", "foundry", "works", "shop", "carp", "blacksmith", "smith", "cooper",
               "distill", "storage", "store house", "storehouse", "shed", "freight", "ice house",
               "smoke house", "lumber", "dye", "brewery", "malt", "tannery", "packing", "oven",
               "warehouse", "ware house", "boiler", "machine", "planing", "sash", "marble", "paint")
STABLE_WORDS = ("stable", "livery", "barn", "coach house", "carriage house")
# Uses the town draws as named structures or not at all; an outline printed with one is listed.
INSTITUTION_WORDS = ("church", "school", "hotel", "depot", "elevator", "engine house", "hall",
                     "hospital", "asylum", "theatre", "theater", "court", "market", "chapel", "convent",
                     "college", "seminary", "gas", "round house", "roundhouse", "passenger")


def ring_area(ring):
    return abs(sum(ring[j][0]*ring[i][1]-ring[i][0]*ring[j][1] for i, j in zip(range(len(ring)), [len(ring)-1]+list(range(len(ring)-1)))))/2


def footprint(b):
    r = -math.radians(b["bearing_deg"])
    c, s = math.cos(r), math.sin(r)
    w, d = b["width_m"]/2, b["depth_m"]/2
    return Polygon([(b["e"]+c*x+s*z, b["n"]+s*x-c*z) for x, z in ((-w, -d), (w, -d), (w, d), (-w, d))])


def h01(key):
    return int(hashlib.sha256(key.encode()).hexdigest()[:8], 16) / 2**32


def max_rect(grid):
    """The largest all-true axis-aligned rectangle of a boolean grid: (area, r0, r1, c0, c1), rows
    r0..r1-1 and columns c0..c1-1 (the histogram method)."""
    rows, cols = grid.shape
    heights = np.zeros(cols, int)
    best = (0, 0, 0, 0, 0)
    for r in range(rows):
        heights = np.where(grid[r], heights + 1, 0)
        stack = []
        for c in range(cols + 1):
            h = heights[c] if c < cols else 0
            start = c
            while stack and stack[-1][1] >= h:
                s, sh = stack.pop()
                a = sh * (c - s)
                if a > best[0]:
                    best = (a, r - sh + 1, r + 1, s, c)
                start = s
            stack.append((start, h))
    return best


def norm_use(label):
    u = (label or "").strip().lower().replace("'", "").replace(".", "")
    return u


def use_slug(label):
    """The interiors' use names (interiors/lib/sanborn.mjs USES) for the printed uses they plan."""
    u = norm_use(label)
    if not u:
        return None
    for words, slug in ((("stable", "livery", "barn"), "stable"), (("bakery",), "bakery"), (("billiard",), "billiard_hall"),
                        (("marble",), "marble_works"), (("pork", "packing"), "pork_packing"), (("carp",), "carpenter_shop"),
                        (("cabinet",), "cabinet_shop")):
        if any(w in u for w in words):
            return slug
    return u.replace(" ", "_")


PROPER = r"[A-Z][a-z]+(?:\.)?"
NAME_RES = (
    re.compile(r"(?:[A-Z]\.\s*)*(" + PROPER + r")(?:\s*(?:,|&)\s*(?:[A-Z]\.\s*)*(?:" + PROPER + r"|Co\.?|Son|Bro))*'s\b"),   # Singer's, Munn & Scott's
    re.compile(r"(?:[A-Z]\.\s*)*(" + PROPER + r")(?:\s*,\s*" + PROPER + r")*\s*&\s*Co\b"),                                # Coates & Co.
    re.compile(r"(" + PROPER + r")\s+(?:House|Block|Hall|Mills|Works)\b"),                                                   # Flanders Block
)


def firm_name(lettering):
    """The name a sheet prints on a building (a firm's, a hotel's, a block's), or None: the part
    of its lettering that names one ("Singer's Distillery", "Coates & Co.", "Flanders Block"),
    never a bare use ("Dye Ho.", "Engine House") or its notes on the walls."""
    for part in (lettering or "").split(";"):
        part = re.split(r"[(:]", part)[0].strip(" .")
        part = re.sub(r"^[\d½ .]+", "", part).strip()
        if not part or "party walls" in part or part.startswith(("X ", "...")):
            continue
        for rx in NAME_RES:
            m = rx.search(part)
            if m and m.group(1).rstrip(".").lower() not in GENERIC_WORDS and m.start() <= 3:
                return part[:60]
    return None


GENERIC_WORDS = {"house", "ho", "block", "hall", "mill", "mills", "works", "elevator", "engine", "dye", "store", "freight",
                 "depot", "passenger", "station", "police", "church", "school", "smoke", "ware", "iron", "brass", "oil",
                 "planing", "boiler", "machine", "wood", "steam", "co", "son", "bro", "bros", "the", "and", "of", "for",
                 "brick", "stone", "frame", "stable", "shed", "shop", "factory", "flour", "lumber", "storage", "kiln",
                 "wagon", "carriage", "car", "wag", "black", "smith", "blacksmith", "carpenter", "coal", "marine",
                 "hospital", "malt", "spout", "sky", "light", "shutters", "built", "force", "pump", "hose", "basement",
                 "michigan", "c", "german", "english", "jewish", "methodist", "lutheran", "presb", "union", "old", "new",
                 "st", "erie", "historical", "society", "mission", "theatre", "cotton", "batting", "vinegar", "pickle",
                 "copper", "excelsior", "steam", "laundry", "cigar", "box", "file", "shot", "tower", "nail", "printing",
                 "ink", "spoke", "hub", "star", "crescent", "rope", "moulding", "millstone", "turning", "forge",
                 "wind", "winds", "gent", "gents", "ladies", "mach", "dining", "blow", "corroding", "curing", "packing",
                 "render", "linseed", "raised", "hoist", "ice", "ham", "off", "pork", "oil", "malt", "sausage", "kiln", "illinois", "rail", "road"}


class Ways:
    """The drawn carriageways, walks, crossings, decks and quays, as polygons."""

    def __init__(self, walk_surfaces, walk_decks, window):
        x0, y0, x1, y1 = window
        self.polys, self.kinds, self.dirs = [], [], []
        for w in walk_surfaces:
            a, b = w["a"], w["b"]
            if w["width_m"] <= 0 or a == b:
                continue
            if max(a[0], b[0]) < x0 - 50 or min(a[0], b[0]) > x1 + 50 or max(a[1], b[1]) < y0 - 50 or min(a[1], b[1]) > y1 + 50:
                continue
            self.polys.append(LineString([a, b]).buffer(w["width_m"]/2, cap_style="flat"))
            self.kinds.append(w["kind"])
            L = math.dist(a, b)
            self.dirs.append(((b[0]-a[0])/L, (b[1]-a[1])/L))
        for d in walk_decks:
            if len(d.get("pts") or []) >= 3:
                self.polys.append(Polygon(d["pts"]).buffer(0))
                self.kinds.append(d.get("kind", "deck"))
                self.dirs.append(None)
        self.tree = STRtree(self.polys)

    def near(self, geom, pad=0.):
        return [self.polys[j] for j in self.tree.query(geom.buffer(pad) if pad else geom, predicate="intersects")]

    def reaches(self, geom):
        core = geom.buffer(-GRACE_M)
        return (not core.is_empty) and len(self.tree.query(core, predicate="intersects")) > 0

    def facing(self, geom):
        """The nearest walk or carriageway's direction and the point on it nearest geom."""
        best = None
        for j in self.tree.query(geom.buffer(40), predicate="intersects"):
            if self.kinds[j] not in ("walk", "road") or self.dirs[j] is None:
                continue
            d = self.polys[j].distance(geom)
            if best is None or d < best[0]:
                best = (d, j)
        if best is None:
            return None
        j = best[1]
        return self.dirs[j], self.polys[j]


def rect_record(cx, cy, u, v_back, width, depth):
    """A building record's placement: centre, front facing -v_back (towards the street)."""
    fe, fn = -v_back[0], -v_back[1]
    bearing = math.degrees(math.atan2(fe, fn))
    return {"e": round(cx, 2), "n": round(cy, 2), "width_m": round(width, 2), "depth_m": round(depth, 2),
            "bearing_deg": round(bearing, 2)}


def roomy(rec, storeys=None, eave=None, kit=None):
    """rec grown to the smallest footprint the generated rooms plan in (ROOMY_*), its front line
    kept: the width about its middle, the depth back into the lot; (rec, grown)."""
    w_min = ROOMY_W_TALL if (storeys or 0) >= 5 or (eave or 0) >= 16 else ROOMY_W
    if storeys and storeys != int(storeys):
        w_min = max(w_min, ROOMY_W_GARRET.get(kit, 0))
    d_min = ROOMY_D_KIT.get(kit, ROOMY_D_HALF if storeys and storeys >= 2.5 and storeys != int(storeys) else ROOMY_D)
    if (storeys or 0) >= 4:
        d_min = max(d_min, ROOMY_D_FOUR)
    w, d = max(rec["width_m"], w_min), max(rec["depth_m"], d_min)
    if w == rec["width_m"] and d == rec["depth_m"]:
        return rec, False
    b = math.radians(rec["bearing_deg"])
    back = (d - rec["depth_m"]) / 2
    return dict(rec, e=round(rec["e"] - math.sin(b) * back, 2), n=round(rec["n"] - math.cos(b) * back, 2),
                width_m=round(w, 2), depth_m=round(d, 2)), True


def frame_of(poly, ways):
    """(u, v_back): the street's direction and the way from the street into the block, or the
    outline's own sides where it stands askew to its street."""
    mrr = poly.minimum_rotated_rectangle
    pts = list(mrr.exterior.coords)[:4]
    e0 = (pts[1][0]-pts[0][0], pts[1][1]-pts[0][1])
    L = math.hypot(*e0) or 1
    own = (e0[0]/L, e0[1]/L)
    f = ways.facing(poly)
    c = poly.centroid
    if f is None:
        u = own
        v = (-u[1], u[0])
        return u, v
    sd, spoly = f
    # snap to the street unless the outline is clearly askew to it
    ang = math.degrees(math.atan2(own[1], own[0]) - math.atan2(sd[1], sd[0])) % 90
    u = sd if min(ang, 90 - ang) <= 12 else own
    # the side towards the street: of the two normals, the one pointing away from the street is back
    q = spoly.centroid
    p = spoly.exterior.interpolate(spoly.exterior.project(c))
    to_street = (p.x - c.x, p.y - c.y) if math.dist((p.x, p.y), (c.x, c.y)) > 1e-6 else (q.x - c.x, q.y - c.y)
    candidates = [(-u[1], u[0]), (u[1], -u[0]), u, (-u[0], -u[1])]
    # the front is the side whose outward normal points most towards the street
    front = max(candidates, key=lambda n: n[0]*to_street[0] + n[1]*to_street[1])
    v_back = (-front[0], -front[1])
    u = (-v_back[1], v_back[0])
    return u, v_back


def rect_for(poly, ways, inscribe=False):
    """The rectangle a fitted, clipped outline is drawn as, and whether it is its inscribed one
    (the largest rectangle inside it: where it fills its facing rectangle poorly, or is asked for)."""
    u, v = frame_of(poly, ways)
    c = poly.centroid
    xy = np.array(poly.exterior.coords)
    pu = (xy[:, 0]-c.x)*u[0] + (xy[:, 1]-c.y)*u[1]
    pv = (xy[:, 0]-c.x)*v[0] + (xy[:, 1]-c.y)*v[1]
    u0, u1, v0, v1 = pu.min(), pu.max(), pv.min(), pv.max()
    area = poly.area
    if (u1-u0)*(v1-v0) <= 0:
        return None
    inscribed = False
    if inscribe or area / ((u1-u0)*(v1-v0)) < FILL_RECT:
        step = .5
        us = np.arange(u0 + step/2, u1, step)
        vs = np.arange(v0 + step/2, v1, step)
        if len(us) and len(vs):
            U, V = np.meshgrid(us, vs)
            X = c.x + U*u[0] + V*v[0]
            Y = c.y + U*u[1] + V*v[1]
            g = contains_xy(poly, X, Y)
            a, r0, r1, c0, c1 = max_rect(g)
            if a * step * step >= .25 * area:
                v0, v1 = vs[r0] - step/2, vs[r1-1] + step/2
                u0, u1 = us[c0] - step/2, us[c1-1] + step/2
                inscribed = True
    cu, cv = (u0+u1)/2, (v0+v1)/2
    cx, cy = c.x + cu*u[0] + cv*v[0], c.y + cu*u[1] + cv*v[1]
    return rect_record(cx, cy, u, v, u1-u0, v1-v0), inscribed


class Draw:
    def __init__(self, buildings, trees, walk_surfaces, walk_decks, *, land, blocked, district, pick, census_kits, pinned=(), lattice):
        self.buildings, self.trees = buildings, trees
        # (anchor, angle): the town's lattice frame, where its overlap rule measures extents
        self.lattice = lattice
        self.pinned = PINNED | frozenset(pinned)
        self.land, self.blocked, self.district, self.pick = land, blocked, district, pick
        self.kits = census_kits
        doc = json.loads(TRACINGS.read_text())
        self.T = []
        for t in doc["buildings"]:
            P = Polygon(t["polygon_local_en_m"]).buffer(0)
            if P.geom_type == "MultiPolygon":
                P = max(P.geoms, key=lambda g: g.area)
            if P.is_empty or P.area < .5:
                continue
            self.T.append((t, P))
        xs = [P.bounds for _, P in self.T]
        self.window = (min(b[0] for b in xs) - 60, min(b[1] for b in xs) - 60, max(b[2] for b in xs) + 60, max(b[3] for b in xs) + 60)
        self.ways = Ways(walk_surfaces, walk_decks, self.window)
        self.outcome = {}
        self.census = collections.Counter()
        self.grown = set()      # building indices whose redrawn rectangle was grown to ROOMY_*
        self.trimmed = set()    # building indices whose redrawn rectangle was cut back to a neighbour

    # -- the town's overlap rule ---------------------------------------------------------------
    def box(self, r):
        """(u, v, extent along u, extent along v): r on the town's lattice axes."""
        (ae, an), a = self.lattice
        c, s = math.cos(a), math.sin(a)
        x, y = r["e"] - ae, r["n"] - an
        w, d = r["width_m"], r["depth_m"]
        turn = (r["bearing_deg"] + math.degrees(a)) % 180     # as the emitter's extents()
        if abs(turn - 90) < 1:
            return c*x + s*y, -s*x + c*y, d, w
        if turn < 1 or turn > 179:
            return c*x + s*y, -s*x + c*y, w, d
        ct, st = abs(math.cos(math.radians(turn))), abs(math.sin(math.radians(turn)))
        return c*x + s*y, -s*x + c*y, w*ct + d*st, w*st + d*ct

    def laps(self, r, o):
        """(lap along u, lap along v) of two records; they overlap where both exceed LAP_M."""
        u, v, w, d = self.box(r)
        ou, ov, ow, od = self.box(o)
        return (w + ow)/2 - abs(u - ou), (d + od)/2 - abs(v - ov)

    def clash(self, r, o):
        lu, lv = self.laps(r, o)
        return lu > LAP_M and lv > LAP_M

    def hull(self, r):
        """r's extent box on the lattice axes, as a polygon (to find its neighbours)."""
        (ae, an), a = self.lattice
        c, s = math.cos(a), math.sin(a)
        u, v, w, d = self.box(r)
        return Polygon([(ae + c*(u + du) - s*(v + dv), an + s*(u + du) + c*(v + dv))
                        for du, dv in ((-w/2, -d/2), (w/2, -d/2), (w/2, d/2), (-w/2, d/2))])

    def trim(self, r, others, storeys=None, eave=None, kit=None):
        """r cut back from each record in others it laps, away from it, by at most TRIM_M each and
        never under the smallest footprint its rooms plan in; None where it cannot be."""
        (ae, an), a = self.lattice
        axes = ((math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a)))
        r = dict(r)
        for _ in range(6):
            hits = [o for o in others if self.clash(r, o)]
            if not hits:
                return r
            o = hits[0]
            lu, lv = self.laps(r, o)
            k = 0 if lu <= lv else 1
            lap = (lu, lv)[k]
            if lap > TRIM_M:
                return None
            pr, po = self.box(r)[k], self.box(o)[k]
            sign = 1 if pr >= po else -1
            ax = axes[k]
            br = math.radians(r["bearing_deg"])
            dirs = {"width_m": (math.cos(br), -math.sin(br)), "depth_m": (math.sin(br), math.cos(br))}
            dim = max(dirs, key=lambda m: abs(ax[0]*dirs[m][0] + ax[1]*dirs[m][1]))
            comp = ax[0]*dirs[dim][0] + ax[1]*dirs[dim][1]
            cut = (lap + .01) / abs(comp)
            shift = sign * (lap + .01) / 2 / comp
            r[dim] = round(r[dim] - cut, 2)
            r["e"] = round(r["e"] + shift * dirs[dim][0], 2)
            r["n"] = round(r["n"] + shift * dirs[dim][1], 2)
            if roomy(r, storeys, eave, kit)[1]:
                return None
        return None if any(self.clash(r, o) for o in others) else r

    # -- 1. blocks -----------------------------------------------------------------------------
    def blocks(self):
        x0, y0, x1, y1 = self.window
        W, H = int(math.ceil((x1-x0)/RES)), int(math.ceil((y1-y0)/RES))
        img = Image.new("L", (W, H), 255)
        dr = ImageDraw.Draw(img)
        def px(p):
            return ((p[0]-x0)/RES, (y1-p[1])/RES)
        for g in self.ways.polys:
            for part in getattr(g, "geoms", [g]):
                dr.polygon([px(p) for p in part.exterior.coords], fill=0)
        free = np.array(img) > 0
        # water and the scene's edge, on a 4 m lattice
        st = 4
        ys = y1 - (np.arange(0, H, st) + .5) * RES
        xs = x0 + (np.arange(0, W, st) + .5) * RES
        dry = self.land(xs, ys) if getattr(self.land, "grid", False) else np.array([[self.land(x, y) for x in xs] for y in ys], bool)
        dry = np.repeat(np.repeat(dry, st, 0), st, 1)[:H, :W]
        free &= dry
        self.free = free
        self.labels, self.nblocks = ndimage.label(free)
        self.grid = (x0, y1, W, H)

    def cell(self, X, Y):
        x0, y1, W, H = self.grid
        i = np.floor((y1 - Y) / RES).astype(int)
        j = np.floor((X - x0) / RES).astype(int)
        ok = (i >= 0) & (i < H) & (j >= 0) & (j < W)
        out = np.zeros(X.shape, int)
        out[ok] = self.labels[i[ok], j[ok]]
        return out

    def samples(self, P):
        bx0, by0, bx1, by1 = P.bounds
        X, Y = np.meshgrid(np.arange(math.floor(bx0)+.5, bx1, 1.), np.arange(math.floor(by0)+.5, by1, 1.))
        m = contains_xy(P, X, Y)
        if not m.any():
            c = P.representative_point()
            return np.array([c.x]), np.array([c.y])
        return X[m], Y[m]

    # -- 2. fit --------------------------------------------------------------------------------
    def fit(self):
        """Each block's outlines, sheet by sheet, moved together onto the block."""
        self.pts = [self.samples(P) for _, P in self.T]
        sheet = [t["sheet"] for t, _ in self.T]
        own = []
        for k, (t, P) in enumerate(self.T):
            lab = self.cell(*self.pts[k])
            lab = lab[lab > 0]
            if not len(lab):
                lab = self.cell(*self.samples(P.buffer(6)))
                lab = lab[lab > 0]
            own.append(int(np.bincount(lab).argmax()) if len(lab) else 0)
        R = SHIFT_MAX_M
        shifts = np.array([(dx, dy) for dx in range(-R, R+1) for dy in range(-R, R+1) if dx*dx+dy*dy <= R*R])
        mag = np.hypot(shifts[:, 0], shifts[:, 1])
        reach = []
        for k, (t, P) in enumerate(self.T):
            lab = self.cell(*self.samples(P.buffer(R)))
            reach.append(sorted(set(int(v) for v in lab[lab > 0])))
        def scores(ks, L):
            X = np.concatenate([self.pts[k][0] for k in ks])
            Y = np.concatenate([self.pts[k][1] for k in ks])
            return np.array([int((self.cell(X+dx, Y+dy) == L).sum()) for dx, dy in shifts]), len(X)
        prior = {}
        for rnd in range(3):
            groups = collections.defaultdict(list)
            for k, L in enumerate(own):
                if L:
                    groups[L, sheet[k]].append(k)
            sc = {g: scores(ks, g[0]) for g, ks in groups.items()}
            # 1. the groups whose best shift is plain: nearly all on the block, and no other shift
            #    10 m or more away nearly as good (a row straddling a street lands on either side)
            plain = {}
            for g, (S, n) in sc.items():
                j = int(S.argmax())
                far = np.hypot(*(shifts - shifts[j]).T) >= 10
                if S[j] >= .9 * n and not (far & (S >= S[j] - .05 * n)).any():
                    plain[g] = shifts[j]
            # 2. each sheet's correction: the median of its plain groups' shifts where they agree
            #    (within SPREAD_M of it, by their median distance); none where they do not, and
            #    then each group stands on its own
            field = {}
            for sh in sorted(set(sheet)):
                gs = [g for g in plain if g[1] == sh]
                if not gs:
                    continue
                V = np.array([plain[g] for g in gs], float)
                m = np.median(V, 0)
                if np.median(np.hypot(*(V - m).T)) <= SPREAD_M:
                    field[sh] = m
            self.field = {sh: [round(float(v), 1) for v in m] for sh, m in field.items()}
            # T-4422: the correction is taken where the group lies. A sheet that draws its streets
            # narrower than they are (sheet 9) leaves each block row a different distance off, so
            # a plain group keeps its own shift, and any other follows the plain groups of its
            # sheet within FIELD_REACH_M where they agree, else the sheet's median.
            cen = {g: (float(np.mean(np.concatenate([self.pts[k][0] for k in ks]))),
                       float(np.mean(np.concatenate([self.pts[k][1] for k in ks]))))
                   for g, ks in groups.items()}
            def at(g):
                if g in plain:
                    return plain[g]
                near = [plain[h] for h in plain if h[1] == g[1] and math.dist(cen[h], cen[g]) <= FIELD_REACH_M]
                if near:
                    V = np.array(near, float)
                    m = np.median(V, 0)
                    if np.median(np.hypot(*(V - m).T)) <= SPREAD_M:
                        return m
                return field.get(g[1])
            # 3. every group's shift: the best within PRIOR_M of its sheet's correction there,
            #    the one nearest that correction among near-equals
            self.shift, self.quality = {}, {}
            for g, (S, n) in sc.items():
                p = at(g)
                if p is None:
                    p = np.zeros(2)
                    d = np.hypot(*(shifts - p).T)
                    ok = d <= R
                else:
                    d = np.hypot(*(shifts - p).T)
                    ok = d <= PRIOR_M
                top = S[ok].max()
                cand = np.where(ok & (S >= top - SHIFT_SLACK * n))[0]
                j = int(cand[np.argmin(d[cand])])
                self.shift[g] = (int(shifts[j][0]), int(shifts[j][1]))
                self.quality[g] = S[j] / n
            # 4. an outline straddling a street belongs to the block it lands on once moved with
            #    the block's other outlines of its sheet
            again = list(own)
            for k in range(len(self.T)):
                X, Y = self.pts[k]
                best = None
                for L in reach[k]:
                    g = (L, sheet[k])
                    if g not in self.shift:
                        continue
                    dx, dy = self.shift[g]
                    f = float((self.cell(X+dx, Y+dy) == L).mean())
                    if best is None or f > best[0] + 1e-9:
                        best = (f, L)
                if best and best[0] > 0:
                    again[k] = best[1]
            if again == own:
                break
            own = again
        self.own = own
        self.sheet_of = sheet
        self.fitted = {g for g, q in self.quality.items() if q >= FIT_MIN}
        # 5. T-4422: a block the shift leaves short of FIT_MIN is judged again with its front rows
        #    pushed back off the ways they overhang (clip's push): where the sheet's block runs
        #    longer than the drawn one, its rows end on the street. It is fitted when the outlines
        #    that land at least half on the block are FIT_MIN on it, and no more than ROW_LOST_MAX
        #    of its outlines land off it. Those are not drawn: the street stays where it is drawn.
        self.off_block, self.row_fitted, self.bare_fronts = set(), set(), set()
        members = collections.defaultdict(list)
        for k, L in enumerate(own):
            if L:
                members[L, sheet[k]].append(k)
        for g, ks in sorted(members.items()):
            if g in self.fitted:
                continue
            dx, dy = self.shift[g]
            on = tot = 0
            lost = []
            for k in ks:
                X, Y = self.samples(self.push(translate(self.T[k][1], dx, dy), g[0]))
                m = self.cell(X, Y) == g[0]
                if m.mean() < .5:
                    lost.append(k)
                else:
                    on, tot = on + int(m.sum()), tot + len(X)
            if not (tot and on >= FIT_MIN * tot and len(lost) <= ROW_LOST_MAX * len(ks)):
                continue
            # and only where the rows that land keep the block's street faces built about as far
            # as the town draws them: a sheet whose rows fall a whole row off the drawn streets
            # (Monroe to Van Buren, sheet 14) would leave its fronts bare
            kept = [self.push(translate(self.T[k][1], dx, dy), g[0]) for k in ks if k not in lost]
            town = [footprint(b) for b in self.buildings if self.cell(np.array([b["e"]]), np.array([b["n"]]))[0] == g[0]]
            if self.frontage(g[0], [Q for Q in kept if Q.area >= ADD_MIN_M2]) < self.frontage(g[0], town) - FRONT_LOSS_MAX:
                self.bare_fronts.add(g)
                continue
            self.row_fitted.add(g)
            self.off_block.update(lost)
        self.fitted |= self.row_fitted
        self.fitted_blocks = {g[0] for g in self.fitted}

    def frontage(self, L, polys):
        """The share of block L's edge along the ways that has a footprint within FRONT_NEAR_M."""
        ii, jj = np.nonzero(self.labels == L)
        x0, y1, W, H = self.grid
        pad = int(FRONT_NEAR_M) + 2
        i0, i1, j0, j1 = max(ii.min() - pad, 0), min(ii.max() + pad + 1, H), max(jj.min() - pad, 0), min(jj.max() + pad + 1, W)
        lab = self.labels[i0:i1, j0:j1]
        img = Image.new("L", (j1 - j0, i1 - i0), 0)
        dr = ImageDraw.Draw(img)
        for P in polys:
            for part in getattr(P, "geoms", [P]):
                dr.polygon([((p[0] - x0) / RES - j0, (y1 - p[1]) / RES - i0) for p in part.exterior.coords], fill=1)
        built = ndimage.binary_dilation(np.array(img) > 0, iterations=int(FRONT_NEAR_M / RES))
        mine = lab == L
        edge = mine & ndimage.binary_dilation((lab == 0) & ~mine)
        return float((edge & built).sum()) / max(1, int(edge.sum()))

    def group(self, k):
        return (self.own[k], self.sheet_of[k])

    # -- 3. clip -------------------------------------------------------------------------------
    def clip(self):
        self.drawn = {}     # tracing index -> (clipped polygon, rect record, inscribed)
        self.moved = {}     # tracing index -> shifted polygon (every assigned outline)
        for k, (t, P) in enumerate(self.T):
            L = self.own[k]
            g = self.group(k)
            if not L:
                self.outcome[t["id"]] = ("on no block: the outline lies on the drawn ways with no block within 6 m", None)
                continue
            dx, dy = self.shift[g]
            Q = translate(P, dx, dy)
            if k in self.off_block:
                self.outcome[t["id"]] = ("not drawn: its row lands off its block once the block is fitted (the sheet's block "
                                         "runs longer than the drawn one, and the street is kept)", None)
                self.census["not added: its row lands off its block once fitted"] += 1
                continue
            self.moved[k] = Q
            if g not in self.fitted:
                continue
            Q = self.push(Q, L)
            self.moved[k] = Q
            near = self.ways.near(Q, 1)
            C = Q.difference(unary_union(near).buffer(.05)) if near else Q
            if C.geom_type != "Polygon":
                parts = [g for g in getattr(C, "geoms", []) if g.geom_type == "Polygon"]
                C = max(parts, key=lambda g: g.area) if parts else Polygon()
            if C.is_empty or C.area < KEEP_MIN * Q.area:
                self.drawn[k] = None
                continue
            r = rect_for(C, self.ways)
            self.drawn[k] = (C, r[0], r[1]) if r else None

    def push(self, Q, L):
        """An outline that still reaches a way once its block is fitted (a front row where the
        sheet's block is longer than the town's) is pushed back onto its block, square to the way
        it overhangs, at most PUSH_MAX_M; the part a push cannot clear is cut off after."""
        for _ in range(3):
            hits = [(Q.intersection(w).area, w, j) for j, w in zip(self.ways.tree.query(Q, predicate="intersects"),
                                                                     self.ways.near(Q))]
            hits = [h for h in hits if h[0] > .03 * Q.area]
            if not hits:
                return Q
            a, w, _ = max(hits, key=lambda h: h[0])
            # the way's long axis, from its rectangle; push along its normal, away from it
            mrr = w.minimum_rotated_rectangle
            pts = list(mrr.exterior.coords)[:4]
            e1 = (pts[1][0]-pts[0][0], pts[1][1]-pts[0][1]); e2 = (pts[2][0]-pts[1][0], pts[2][1]-pts[1][1])
            ax = e1 if math.hypot(*e1) >= math.hypot(*e2) else e2
            L_ = math.hypot(*ax) or 1
            nrm = (-ax[1]/L_, ax[0]/L_)
            c, wc = Q.centroid, w.centroid
            if (c.x-wc.x)*nrm[0] + (c.y-wc.y)*nrm[1] < 0:
                nrm = (-nrm[0], -nrm[1])
            moved = None
            for step in np.arange(.5, PUSH_MAX_M + .01, .5):
                R = translate(Q, nrm[0]*step, nrm[1]*step)
                if R.intersection(w).area <= .01 * Q.area:
                    moved = R
                    break
            if moved is None:
                return Q
            X, Y = self.samples(moved)
            if (self.cell(X, Y) == L).mean() < .5:
                return Q
            Q = moved
        return Q

    # -- the kit form a new building is drawn with ---------------------------------------------
    def new_kit(self, t, area, on_front, district):
        use = norm_use(t.get("use_label"))
        brick = t["construction"] == "brick"
        st = t["storeys"]
        if any(w in use for w in STABLE_WORDS):
            return "stable", st or 1
        works = any(w in use for w in WORKS_WORDS)
        if works:
            if brick:
                return ("factory" if area >= 900 else "warehouse"), st or 3
            return ("industrial_shed" if area >= 250 else "stable"), st or 1
        business = district in ("central_business", "river_industry", "mixed_neighborhood")
        if brick:
            s = st or (3 if business else 2)
            if area >= 700 and s >= 2:
                return "warehouse", s
            if s >= 3 and (business or on_front):
                return f"commercial_{min(6, int(round(s)))}" if s >= 3 else "commercial_2", s
            if s <= 1.5:
                return ("commercial_2" if business and on_front else "brick_cottage"), s
            if business and on_front:
                return ("commercial_3" if s >= 3 else "commercial_2"), s
            return ("brick_rowhouse" if s >= 2 else "brick_cottage"), s
        s = st or (1 if area < 60 else 2)
        if area >= 400:
            return "industrial_shed", s
        if area < ADD_MIN_M2 * 1.25 and not on_front:
            return "stable", s
        if business and on_front:
            return "frame_shop", s
        return ("timber_cottage" if s <= 1.5 else "timber_house"), s

    def run(self, apply_reading):
        """Draw the town to the fitted outlines. apply_reading(b, storeys, construction, tid) redraws b's
        form for a legible reading (T-4113) and returns the census key, or None where it agreed."""
        self.blocks()
        self.fit()
        self.clip()
        B = self.buildings
        x0, y0, x1, y1 = self.window
        idx = [i for i, b in enumerate(B) if x0 <= b["e"] <= x1 and y0 <= b["n"] <= y1]
        fp = {i: footprint(B[i]) for i in idx}
        # the sheet's survey: each sheet's outlines, gaps narrower than 2 * SURVEY_CLOSE_M closed
        by_sheet = collections.defaultdict(list)
        for k, Q in self.moved.items():
            by_sheet[self.T[k][0]["sheet"]].append(Q)
        survey = unary_union([unary_union(v).buffer(SURVEY_CLOSE_M).buffer(-SURVEY_CLOSE_M) for v in by_sheet.values()])
        moved_keys = list(self.moved)
        mtree = STRtree([self.moved[k] for k in moved_keys])
        # -- match each building to the outline it overlaps most --------------------------
        match = {}
        for i in idx:
            b, p = B[i], fp[i]
            best = None
            for j in mtree.query(p, predicate="intersects"):
                k = moved_keys[j]
                Q = self.moved[k]
                a = p.intersection(Q).area
                share = a / max(1e-6, min(p.area, Q.area))
                centre = Q.contains(p.centroid)
                if share >= MATCH_MIN or centre:
                    key = (centre, a)
                    if best is None or key > best[0]:
                        best = (key, k)
            if best:
                match[i] = best[1]
        by_outline = collections.defaultdict(list)
        for i, k in match.items():
            by_outline[k].append(i)
        gone = set()
        seconds = set()
        changed = {}
        reasons = self.census
        def fitted(k):
            return self.group(k) in self.fitted
        def read(b, t):
            # a building named by id elsewhere (a test, a story, a jaunt) keeps the kit and height
            # it is named at; the sheet's form is drawn only where it changes neither
            before = dict(b)
            key = apply_reading(b, t["storeys"], t["construction"], t["id"])
            if b["id"] in self.pinned and (b["kit"] != before["kit"] or b.get("eave_m") != before.get("eave_m")):
                b.clear()
                b.update(before)
                return "kept as the town draws it: named by id elsewhere"
            return key
        # -- storeys and construction; footprints in fitted blocks -------------------------
        for k, members in by_outline.items():
            t = self.T[k][0]
            members.sort(key=lambda i: (B[i]["id"] in self.pinned, fp[i].intersection(self.moved[k]).area), reverse=True)
            keeper = members[0]
            b = B[keeper]
            if t["storeys"] is not None and t["construction"] is not None:
                key = read(b, t)
                reasons["form: " + (key or "agreed already")] += 1
            else:
                reasons["form: " + ("no storeys legible on the sheet" if t["storeys"] is None else "no construction legible on the sheet")] += 1
                b["sanborn"] = t["id"]
            if not fitted(k):
                self.outcome[t["id"]] = ("storeys and construction only: its block's outlines and streets disagree by more than its sheet's correction explains", b["id"])
                continue
            d = self.drawn.get(k)
            clean = d is not None and not d[2]
            # a second building the town drew on one clean outline is taken off; on an irregular
            # one (its walls may close round several buildings) each keeps its footprint and takes
            # the sheet's storeys and construction
            for i in members[1:]:
                if B[i]["id"] in self.pinned:
                    reasons["kept: a second building on one outline, named by id elsewhere"] += 1
                elif clean:
                    seconds.add(i)   # taken off only if the outline's building is drawn over it
                    continue
                else:
                    reasons["kept: a second building on one irregular outline"] += 1
                if t["storeys"] is not None and t["construction"] is not None:
                    key = read(B[i], t)
                    reasons["form: " + (key or "agreed already")] += 1
                else:
                    B[i]["sanborn"] = t["id"]
            if d is None:
                self.outcome[t["id"]] = ("drawn (storeys/construction): the outline is mostly on a way once fitted, its footprint kept", b["id"])
                continue
            C, rec, inscribed = d
            rec, grown = roomy(rec, t["storeys"], b.get("eave_m"), b["kit"])
            if grown:
                self.grown.add(keeper)
            if not clean:
                self.outcome[t["id"]] = ("drawn (storeys/construction): an irregular outline (its walls may close round several buildings), the town's footprint kept", b["id"])
                reasons["footprint kept: irregular outline"] += 1
                continue
            if b["id"] in self.pinned:
                self.outcome[t["id"]] = ("drawn (storeys/construction): the building is named by id elsewhere, its footprint kept", b["id"])
                reasons["footprint kept: named by id elsewhere"] += 1
                continue
            dw, dd = abs(rec["width_m"] - b["width_m"]), abs(rec["depth_m"] - b["depth_m"])
            dc = math.dist((rec["e"], rec["n"]), (b["e"], b["n"]))
            dturn = abs((rec["bearing_deg"] - b["bearing_deg"] + 180) % 360 - 180)
            dturn = min(dturn, abs(dturn - 180))
            if max(dw, dd, dc) <= LOT_TOL_M and dturn <= TURN_TOL_DEG:
                self.outcome[t["id"]] = ("drawn: footprint within the lot's tolerance", b["id"])
                reasons["footprint within tolerance"] += 1
                continue
            changed[keeper] = (k, rec, inscribed)
        # -- lots the sheet draws otherwise ------------------------------------------------
        contested = set(seconds)
        # a generated building no outline matches, inside a sheet's survey in a fitted block, is
        # a lot the sheet draws empty (no outline within EMPTY_CLEAR_M) or with another building
        for i in idx:
            if i in match or i in gone or i in contested or B[i]["id"] in self.pinned:
                continue
            p = fp[i]
            if not survey.contains(p):
                continue
            c = p.centroid
            L = int(self.cell(np.array([c.x]), np.array([c.y]))[0])
            if L not in self.fitted_blocks:
                continue
            near = len(mtree.query(p.buffer(EMPTY_CLEAR_M), predicate="intersects"))
            if near:
                contested.add(i)     # taken off only if a building from the sheet is drawn over it
                continue
            gone.add(i)
            reasons["taken off: the sheet draws the lot empty"] += 1
        # -- redraw footprints, never onto a way or another building -----------------------
        standing = [i for i in idx if i not in gone and i not in contested]
        # every redraw is judged against where the others end up: a redraw that cannot stand keeps
        # its old footprint, and the rest are judged again against it, until none changes
        cand = {}
        cand_rec = {}
        def judge(i, rec):
            if too_big(rec):
                return "footprint kept: the outline is larger than a kit building is drawn (24 by 40 m)"
            nb = dict(B[i], **rec)
            poly = footprint(nb)
            if self.ways.reaches(poly):
                return "footprint kept: the outline's rectangle would reach a way"
            if self.blocked(nb):
                return "footprint kept: the outline's rectangle would stand on a track, approach, slip, dock, park or water"
            return poly
        for i, (k, rec, inscribed) in list(changed.items()):
            cand[i] = judge(i, rec)
            cand_rec[i] = rec
        def final(i):
            c = cand.get(i)
            return c if isinstance(c, Polygon) else fp[i]
        def final_rec(i):
            return cand_rec[i] if isinstance(cand.get(i), Polygon) else B[i]
        while True:
            live = [i for i in standing]
            # trims only shrink a footprint, so this round's index finds every neighbour
            ltree = STRtree([self.hull(final_rec(i)) for i in live])
            flips = []
            for i in sorted(cand, key=lambda i: B[i]["id"]):
                if not isinstance(cand[i], Polygon):
                    continue
                near = [live[j] for j in ltree.query(self.hull(cand_rec[i]), predicate="intersects") if live[j] != i]
                hits = [final_rec(j) for j in near if self.clash(cand_rec[i], final_rec(j))]
                if not hits:
                    continue
                k = changed[i][0]
                cut = self.trim(cand_rec[i], hits, self.T[k][0]["storeys"], B[i].get("eave_m"), B[i]["kit"])
                if cut is not None and not any(self.clash(cut, final_rec(j)) for j in near):
                    cand_rec[i], cand[i] = cut, judge(i, cut)
                    self.trimmed.add(i)
                    continue        # cut back, or kept where the cut one cannot stand
                flips.append(i)
            if not flips:
                break
            # the smaller outline gives way first, one round at a time: to the largest rectangle
            # inside its outline, then to its old footprint
            flips.sort(key=lambda i: (cand[i].area, B[i]["id"]))
            for i in flips[:max(1, len(flips) // 4)]:
                k, rec, inscribed = changed[i]
                if not inscribed:
                    r = rect_for(self.drawn[k][0], self.ways, inscribe=True)
                    if r and r[1]:
                        rr, g = roomy(r[0], self.T[k][0]["storeys"], B[i].get("eave_m"), B[i]["kit"])
                        (self.grown.add if g else self.grown.discard)(i)
                        changed[i] = (k, rr, True)
                        cand[i] = judge(i, rr)
                        cand_rec[i] = rr
                        self.trimmed.discard(i)
                        continue
                cand[i] = "footprint kept: the outline's rectangle would stand in another building"
        placed = {}
        for i, (k, rec, inscribed) in sorted(changed.items(), key=lambda x: B[x[0]]["id"]):
            t = self.T[k][0]
            b = B[i]
            rec = cand_rec[i]
            if isinstance(cand[i], Polygon) and abs(cand[i].area - rec["width_m"] * rec["depth_m"]) > .05 * cand[i].area:
                raise ValueError(f"T-4183: {b['id']}'s judged footprint is not its rectangle")
            if not isinstance(cand[i], Polygon):
                why = cand[i]
                reasons[why] += 1
                self.outcome[t["id"]] = ("drawn (storeys/construction): " + why.split(": ", 1)[1], b["id"])
                continue
            b.update(rec)
            placed[i] = cand[i]
            if i in self.grown:
                reasons["footprint grown to the smallest its rooms plan in (4.8 by 8.5 m)"] += 1
            if i in self.trimmed:
                reasons["footprint cut back to a neighbour's wall (at most 1.5 m)"] += 1
            reasons["footprint redrawn to the outline" + (" (its main block)" if inscribed else "")] += 1
            self.outcome[t["id"]] = ("drawn: footprint redrawn to the outline" + (" (its main block)" if inscribed else ""), b["id"])
        fp.update(placed)
        stree = STRtree([self.hull(B[i]) for i in standing])
        extra_recs = collections.defaultdict(list)   # the added buildings, by 50 m cell
        def cells(poly):
            x0, y0, x1, y1 = poly.bounds
            return [(i, j) for i in range(int(x0 // 50), int(x1 // 50) + 1) for j in range(int(y0 // 50), int(y1 // 50) + 1)]
        def neighbours(rec):
            h = self.hull(rec)
            seen = {}
            for c in cells(h):
                for q in extra_recs[c]:
                    seen[id(q)] = q
            return [B[standing[j]] for j in stree.query(h, predicate="intersects")] + list(seen.values())
        def hits(rec):
            return [o for o in neighbours(rec) if self.clash(rec, o)]
        def settle(rec, storeys, eave=None, kit=None):
            """rec where it laps no building, cut back to their walls where it can be; None where not."""
            h = hits(rec)
            if not h:
                return rec, False
            cut = self.trim(rec, h, storeys, eave, kit)
            if cut is None or hits(cut):
                return None, False
            return cut, True
        # -- add what the sheet draws and the town lacks -----------------------------------
        new = []
        order = sorted((k for k in self.drawn if k not in by_outline), key=lambda k: (-self.T[k][1].area, self.T[k][0]["id"]))
        for k in order:
            t = self.T[k][0]
            d = self.drawn[k]
            if d is None:
                self.outcome[t["id"]] = ("not drawn: the outline is mostly on a way once fitted", None)
                reasons["not added: mostly on a way once fitted"] += 1
                continue
            C, rec, inscribed = d
            area = rec["width_m"] * rec["depth_m"]
            use = norm_use(t.get("use_label"))
            if inscribed and area < IRREGULAR_MIN * C.area and C.area >= ADD_MIN_M2:
                self.outcome[t["id"]] = ("not drawn: an irregular outline with no clear main block (its walls may close round several buildings)", None)
                reasons["not added: irregular outline"] += 1
                continue
            if C.area < ADD_MIN_M2:
                self.outcome[t["id"]] = ("not drawn: an outbuilding under 40 m2; the lot's sheds and privies are data/lots/1871.json's", None)
                reasons["not added: outbuilding under 40 m2"] += 1
                continue
            if use and any(w in use for w in INSTITUTION_WORDS):
                self.outcome[t["id"]] = (f"not drawn: printed '{t['use_label']}', a use the town draws as a named structure or not at all", None)
                reasons["not added: an institution by its printed use"] += 1
                continue
            if t["structures_1871"]:
                self.outcome[t["id"]] = ("not drawn: a named 1871 structure stands on it (" + ", ".join(t["structures_1871"][:3]) + ")", None)
                reasons["not added: a named structure stands on it"] += 1
                continue
            if t["construction"] is None:
                self.outcome[t["id"]] = ("not drawn: no construction legible on the sheet", None)
                reasons["not added: no construction legible"] += 1
                continue
            rec, grown = roomy(rec, t["storeys"])
            if too_big(rec):
                self.outcome[t["id"]] = ("not drawn: larger than a kit building is drawn (24 by 40 m); a block of several fronts or a works", None)
                reasons["not added: larger than a kit building is drawn (24 by 40 m)"] += 1
                continue
            poly = footprint(rec)
            district = self.district(rec["e"], rec["n"])
            near_walk = any(self.ways.kinds[j] == "walk" for j in self.ways.tree.query(poly.buffer(1.0), predicate="intersects"))
            kit, storeys = self.new_kit(t, area, near_walk, district)
            nid = "context1871_sanborn_" + t["id"]
            nb = {"id": nid, **rec, "kit": kit, "eave_m": 0., "tone": int(h01(nid) * 12), "district": district, "base_m": 3.2}
            why = None
            cut = False
            if self.ways.reaches(poly):
                why = "not added: its rectangle would reach a way"
            elif self.blocked(nb):
                why = "not added: it would stand on a track, approach, slip, dock, park or water"
            else:
                got, cut = settle(rec, t["storeys"])
                if got is not None:
                    rec, poly = got, footprint(got)
                    nb.update(rec)
                else:
                    why = "not added: it would stand in a building the town keeps"
                    if not inscribed:
                        r = rect_for(C, self.ways, inscribe=True)
                        if r and r[1]:
                            rr, g = roomy(r[0], t["storeys"])
                            p2 = footprint(rr)
                            if not self.ways.reaches(p2) and not self.blocked(dict(nb, **rr)):
                                got, cut = settle(rr, t["storeys"])
                                if got is not None:
                                    rec, inscribed, poly, why, grown = got, True, footprint(got), None, g
                                    nb.update(rec)
            if why:
                reasons[why] += 1
                self.outcome[t["id"]] = ("not drawn: " + why.split(": ", 1)[1], None)
                continue
            got = self.pick(nb, storeys if t["storeys"] is not None else None, t["construction"])
            if got is None:
                reasons["not added: no kit form draws it"] += 1
                self.outcome[t["id"]] = ("not drawn: no kit form draws its storeys and construction", None)
                continue
            nb = got
            if nb["kit"] in ROOMY_D_KIT:
                rr, g = roomy(nb, t["storeys"], nb["eave_m"], nb["kit"])
                if g:
                    p2 = footprint(rr)
                    if hits(rr) or self.ways.reaches(p2) or self.blocked(rr):
                        reasons["not added: too shallow for its works' stair and no room behind it"] += 1
                        self.outcome[t["id"]] = ("not drawn: too shallow for a works' stair hall, and growing it would reach a way or a building", None)
                        continue
                    nb, poly, grown = rr, p2, True
            nb["sanborn"] = t["id"]
            if nb.pop("half_storey_on_sheet", False):
                reasons["added at the whole storeys below the sheet's half storey (no kit form draws it)"] += 1
            new.append(nb)
            for c in cells(self.hull(nb)):
                extra_recs[c].append(nb)
            if cut:
                reasons["added, cut back to a neighbour's wall (at most 1.5 m)"] += 1
            if grown:
                reasons["added, grown to the smallest its rooms plan in (4.8 by 8.5 m)"] += 1
            reasons["added" + (" (its main block)" if inscribed else "")] += 1
            self.kits[nb["kit"]] += 1
            self.outcome[t["id"]] = ("drawn: added" + (" (its main block)" if inscribed else ""), nid)
        # a generic building no outline matches gives way to a building drawn from the sheet
        drawn_recs = [B[i] for i in placed] + new
        dtree = STRtree([self.hull(r) for r in drawn_recs]) if drawn_recs else None
        for i in sorted(contested):
            over = dtree is not None and any(self.clash(B[i], drawn_recs[j]) for j in dtree.query(self.hull(B[i]), predicate="intersects"))
            if over:
                gone.add(i)
                reasons["taken off: a second building on one outline" if i in seconds else "taken off: the sheet draws another building on the lot"] += 1
            else:
                reasons["kept: a second building on one outline, its outline's building not drawn over it" if i in seconds else "kept: no outline matches it and nothing from the sheet is drawn over it"] += 1
        for k, (t, P) in enumerate(self.T):
            if t["id"] not in self.outcome:
                if k in by_outline:
                    self.outcome[t["id"]] = ("drawn", B[by_outline[k][0]]["id"])
                elif self.own[k] and self.group(k) not in self.fitted:
                    self.outcome[t["id"]] = ("not drawn: its block's outlines and streets disagree by more than its sheet's correction explains", None)
                    reasons["not added: block not fitted"] += 1
                else:
                    self.outcome[t["id"]] = ("not drawn", None)
        # T-4422: a hipped villa whose front stays narrower than its garret's rooms need (ROOMY_W_GARRET:
        # the town's footprint kept) is drawn at the whole storeys below the sheet's half storey
        traced = {t["id"]: t for t, _ in self.T}
        for i, b in enumerate(B):
            s, w = b.get("sheet_storeys"), ROOMY_W_GARRET.get(b["kit"])
            if i in gone or not s or s == int(s) or not w or b["width_m"] >= w or b["id"] in self.pinned:
                continue
            t = traced[b["sanborn"]]
            apply_reading(b, math.floor(s), t["construction"], t["id"])
            b.pop("sheet_storeys", None)
            reasons["form: drawn at the whole storeys below the sheet's half storey (a hipped villa's garret needs a 7.2 m front)"] += 1
        self.removed = [B[i]["id"] for i in sorted(gone)]
        kept = [b for i, b in enumerate(B) if i not in gone]
        out = kept + new
        # the name the sheet prints on a building it draws (a firm, a hotel, a block), for the
        # card and for tools/check_1871_sanborn_names.py to set against Edwards 1871
        lettering = {t["id"]: t["lettering"] for t, _ in self.T if t["lettering"]}
        for b in out:
            name = firm_name(lettering.get(b.get("sanborn"), ""))
            if name:
                b["sanborn_name"] = name
                reasons["a name printed on the sheet"] += 1
        # the trees a new or redrawn footprint stands on
        polys = [footprint(b) for b in new] + [placed[i] for i in placed]
        ptree = STRtree([p.buffer(1) for p in polys]) if polys else None
        trees = self.trees
        if ptree is not None:
            from shapely.geometry import Point
            trees = [tr for tr in trees if not len(ptree.query(Point(tr["e"], tr["n"]), predicate="intersects"))]
        return out, trees, new

    def report(self):
        fits = {"block_sheet_groups": len(self.shift), "fitted": len(self.fitted),
                "fitted_with_rows_pushed": len(self.row_fitted), "outlines_off_their_block": len(self.off_block),
                "not_fitted_fronts_left_bare": len(self.bare_fronts),
                "outlines_in_fitted_groups": sum(1 for k in range(len(self.T)) if self.own[k] and self.group(k) in self.fitted),
                "shift_m_median": float(np.median([math.hypot(*self.shift[g]) for g in self.fitted])) if self.fitted else 0.,
                "shift_m_max": float(max([math.hypot(*self.shift[g]) for g in self.fitted], default=0.)),
                "sheet_corrections_m": {str(k): v for k, v in sorted(self.field.items())}}
        reasons = sorted({o[0] for o in self.outcome.values()})
        code = {r: i for i, r in enumerate(reasons)}
        doc = {"kind": "sanborn_1868_9_drawn_1871", "ticket": "T-4183", "generated_by": "generators/city_1871_emit.py (generators/sanborn_draw_1871.py)",
               "source_id": "sanborn_1868_9_chicago_insurance_map", "describes": "1868-1869", "scene": "1871", "grade": "inferred",
               "note": ("What the 1871 town draws of each traced outline (tracings.json): outcomes[id] = [reason index, the 1871 "
                        "building's id or null]. Each block's outlines were moved together onto the block its drawn streets and "
                        "walks leave (at most 20 m) before any footprint was drawn; the streets were not moved."),
               "fit": fits, "taken_off": self.removed, "reasons": reasons,
               "outcomes": {tid: [code[o[0]], o[1]] for tid, o in sorted(self.outcome.items())}}
        return doc
