#!/usr/bin/env python3
"""Furnish the 1871 city's house lots: fences, front and back yards, outbuildings, gardens,
alleys and the rigs standing in the yards (T-3895).

    python3 tools/lay_1871_lots.py           # write data/lots/1871.json
    python3 tools/lay_1871_lots.py --check   # the committed file is what this writes
    python3 tools/lay_1871_lots.py --stats   # counts by district, class and kind

The owner, 2026-11-29: "in general i was looking around 1871 and i think that things like
alleys and front yards and fences and gardens and furniture all over the city is missing ...
make people's places look more accurate and diverse ... using parameterized options like fences
and gardens and carriages parked and everyting".

WHAT THE EVIDENCE SAYS, and what it does not.

  * Mountford's stereograph of the O'Leary cottages (LOC cph 3b04891, within weeks of the fire)
    shows a West Side worker's lot: frame cottages one behind another, a tall fence of upright
    boards between lots, a plank walk. Andreas (vol. 2, pp. 707-715) puts the O'Leary barn at
    the rear of the lot "on the north alley", with cows, a calf and a horse and wagon, behind a
    yard of about forty feet; the Board's report gives it as a small wooden barn. So a West
    Division block had its alley, its lots ran back to it, and a working family kept animals and
    a rig in a shed on it.
  * Ruger's 1868 bird's-eye view draws the residential blocks of all three divisions as rows of
    houses on the street with their back yards full of trees, garden ground and small
    outbuildings, and lanes down the middle of the blocks.
  * The view from the Court House cupola (c. 1858) shows the square's iron railing and, behind
    the stone and brick fronts, the backs: lean-tos, sheds, a wash on the line.
  * Colbert and Chamberlin (1871) count the city as overwhelmingly frame (pp. 146-147), and
    Edwards's 1871 directory gives the trades the households of data/residents_1871 follow.
  * Tribune, 30 October 1869 (the Thompson residence): a Prairie Avenue lot "175 ft to the
    alley", so the South Side's fine lots ran back to alleys too.

T-4007 (the owner, 2026-12-04: "Do we have a place to live for all 300k people in chicago?") adds the
homes behind the fronts and the glass: a rear cottage on a share of each district's lots equal to the
share of Edwards's 1871 residence entries printed "r. rear" there (2.98 % citywide), turned into lots by
the 1870 census's families per dwelling; shanties where the fire's accounts put them (the Sands; the
West Division between Jefferson Street and the river; south of Monroe Street); a few summer kitchens,
conservatories on mansion lots and the two Cottage Grove florists' greenhouses; and a privy behind
nearly every house (Rauch, 1873: 4,372 of 14,678 acres drained). L-1871-homes-4007.

T-4627 (the owner's walk, 2026-12-24, finding 71-07: "the inside of downtown blocks is mown lawn. No
yards, alleys, sheds or privies behind stores") carries the lots behind the business district's stores:
every store and business block in the district (the attached rows and the commercial forms the house
lots leave out) takes the ground behind it to the middle of its block, fenced in board, with what the
cupola view shows there and a store needs: a privy, a coal or wood shed, the ash box by the alley
gate, barrels and boxes at the back door, a plank way to the alley, a hand cart or a dray. No garden,
no wash line, no animals. The Sanborn sheets of 1868-9 bear the kind out: the tracings
(data/traces/sanborn_1868_9) hold 1,743 outlines under 40 m2 behind the business district's fronts,
which the town leaves to this layer (generators/sanborn_draw_1871.py, "an outbuilding under 40 m2").
Each store's pieces are still placed by rule, not at the traced outlines. These rows follow the house
lots in the file, so no house lot's row moves. L-1871-working-streets-4627.

No source puts a privy, a fence or a garden on any particular lot of 1871. Every lot's kit is
RECONSTRUCTED (docs/LIBERTIES.md L-1871-lots-3895): its kinds bounded by the pictures and
accounts above, its choices by the district, the house form (its means) and the households of
data/residents_1871 that live near it; a lot a household's door is found on takes that
household's own class, community and trade.

HOW A LOT IS CARVED, from data/context/1871.json alone. A house's frame is its own: x to its
right as the street sees it, y out of its front. Its front line is the walk's outer edge
(`yard_m` before the house). Its sides run halfway to the next building on the same face, or a
few metres out where none stands. Its back runs to the middle of the block, found as halfway
between its own front line and that of the house backing onto it, less half an alley; where no
house backs onto it, a lot of the period's 125 ft. No lot crosses another building, a named
structure, a landmark or a street; lots that overlap are trimmed. Everything placed in a lot is
held clear of every building, tree and other piece in it.

WHAT IT WRITES. One row a lot: its building, centre and bearing, its class and community, the
household on it if any, its distance to the nearest detail ring (where city-fronts.js builds its
own front fence), and three flat lists in the lot's frame, in decimetres: fences
[type (+16 on a front fence city-fronts.js fences itself in the rings), x0, y0, x1, y1],
items [kind, x, y, yaw/15, variant] and grounds [kind, x, y, w, l].
renderers/web/js/lots-1871.js draws them. Deterministic: every draw is a hash of the lot's id.
"""
from __future__ import annotations

import argparse
import collections
import hashlib
import json
import math
import sys
from pathlib import Path

import rear_yards_1871  # beside this file: the open ground behind the business blocks (T-4643)

ROOT = Path(__file__).resolve().parent.parent
CONTEXT = ROOT / "data" / "context" / "1871.json"
RINGS = ROOT / "data" / "context" / "1871" / "detail-rings.json"
TREES = ROOT / "data" / "street_trees" / "1871.json"     # T-3885's yard trees, when present
FRONT_FLAG = 16
LANDMARKS = ROOT / "data" / "landmarks" / "1871.json"
HOUSEHOLDS = ROOT / "data" / "residents_1871" / "households"
INSIDE = ROOT / "data" / "humans" / "inside_1871.json"
SCENE = ROOT / "data" / "scenes" / "1871.json"
SIDECARS = ROOT / "data" / "sidecars" / "1871"
SOURCES = ROOT / "data" / "sources"
OUT = ROOT / "data" / "lots" / "1871.json"
RIVER_FRONT = ROOT / "data" / "context" / "1871" / "river_front_1871.json"
WORK_SPOTS = RIVER_FRONT.with_name("river_work_spots.json")
PARKED = ROOT / "data" / "transport" / "parked" / "placements.json"      # every year's: too wide to digest whole
RAILWAY = ROOT / "data" / "railway" / "1871.json"                    # T-4117: no fence across a track
HORSE_RAILS = ROOT / "data" / "transport" / "horse_railways_1871.json"
RAIL_CLEAR_M = 2.6        # a steam track's half-width kept clear of fences: ties, ballast and the train's overhang
HORSE_RAIL_CLEAR_M = 1.4  # a horse-car track's half-width: the gauge and the car's overhang
ROAD_CORE_INSET_M = .4    # a fence may stand at a road's edge, never out in its carriageway
TICKET = "T-3895"
LIBERTY = "L-1871-lots-3895"
SOURCE_IDS = ["loc_cph_3b04891_oleary_cottage", "andreas_1885_v2", "chicago_board_police_fire_1871_report",
              "ruger_1868_chicago_panorama", "colbert_chamberlin_1871_great_conflagration",
              "edwards_chicago_directory_1871", "census_1870_us_vol1",
              "chicago_tribune_1869_10_30_thompson_residence", "rauch_1873_sewerage_report"]

HOUSE_KITS = {"timber_cottage", "timber_house", "timber_hip", "brick_cottage", "brick_rowhouse",
              "brick_mansard", "villa_hip"}
SHOP_KITS = {"frame_shop", "commercial_2"}
# T-4627: the business district's forms whose back lots store_rows() lays (with its attached rows).
STORE_KITS = {"frame_shop", "commercial_2", "commercial_3", "commercial_4", "commercial_5", "commercial_6"}
STORE_DISTRICT = "central_business"
# What stands behind a store, as shares of the store lots (replacing the class's BACK_SHARE).
STORE_SHARE = dict(privy=1.0, woodshed=.25, coalshed=.7, woodpile=.3, garden=0, clothes_line=0, pump=0,
                   rain_barrel=.5, coop=0, cowshed=0, pigpen=0, handcart=.3, ash_box=.85, bench=0)
# T-4643: the ground a lot's own piece stands on, across and along (metres), kept clear by rear_rows().
REAR_SIZE = {"privy": (1.25, 1.35), "woodshed": (3.0, 2.0), "coalshed": (2.2, 1.8), "woodpile": (2.4, .9),
             "coop": (1.8, 1.4), "cowshed": (3.6, 3.0), "pigpen": (3.0, 2.4), "pump": (.9, .9), "rain_barrel": (.6, .6),
             "clothes_line": (6.0, .3), "wagon": (1.8, 4.6), "dray": (1.7, 5.4), "buggy": (1.7, 4.4),
             "carriage": (1.9, 5.2), "handcart": (1.2, 2.0), "ash_box": (.9, .6), "barrels": (1.8, 1.4),
             "rear_cottage": (7.3, 5.5), "shanty": (4.9, 3.7), "summer_kitchen": (3.0, 3.2)}
LIBERTY_4643 = "L-1871-rear-yards-4643"
TICKET_4627 = "T-4627"
LIBERTY_4627 = "L-1871-working-streets-4627"
# T-4167 (W8): hedges before churches and institutions (the owner, 2026-12-09, T-4117: "Lots of
# things would have had greenery hedges along in front of buildings"; PR 2809 laid them on house
# lots only). Reconstructed, L-1871-institution-hedges-4167.
INSTITUTION_FUNCTIONS = {"church", "school", "college", "hospital", "asylum", "library_and_museum",
                         "schoolhouse_or_meeting_hall"}
INSTITUTION_NO_HEDGE = {"central_business", "river_industry"}
INSTITUTION_GAP_M = 1.3      # a front stands back from the walk at least this far before a hedge goes in
INSTITUTION_GAP_MAX_M = 14.0  # further than this from a walk, the front is not on that street
HEDGE_INSET_M = .5           # the hedge's line stands this far inside the walk's outer edge's line
INSTITUTION_GATE_M = 2.2     # the opening on a front's middle, the door's way
LOT_DEPTH_M = 38.1          # 125 ft, the period's common residential lot depth
ALLEY_HALF_M = 2.44         # half a 16 ft alley
SIDE_DEFAULT_M = 3.0        # where no neighbour stands, a lot runs this far past the house's side
SIDE_MAX_M = 6.0
MIN_BACK_M = 2.5            # less back yard than this and nothing is placed behind the house
FENCE_INSET_M = 0.15        # the front fence stands this far inside the walk's outer edge
GATE_W_M = 1.1
BACK_GATE_W_M = 2.6         # wide enough for a rig
CELL_M = 40.0
REACH_M = 70.0              # how far round a house its neighbours are looked for

# Fence types (the renderer's FENCE table carries the same codes).
FENCES = {
    "picket_white": 1, "picket_raw": 2, "post_rail": 3, "board_low": 4, "board_tall": 5,
    "board_tall_white": 6, "iron": 7, "hedge": 8, "lath": 9,
}
# Item kinds (the renderer's ITEM table carries the same codes).
ITEMS = {
    "privy": 1, "woodshed": 2, "coalshed": 3, "woodpile": 4, "coop": 5, "cowshed": 6, "pigpen": 7,
    "pump": 8, "rain_barrel": 9, "clothes_line": 10, "wagon": 11, "dray": 12, "buggy": 13,
    "carriage": 14, "handcart": 15, "shrub": 16, "ash_box": 17, "hitching_post": 18, "barrels": 19,
    "bench": 20,
    # T-4007: the dwellings and glass houses behind the street fronts.
    "rear_cottage": 21, "shanty": 22, "summer_kitchen": 23, "greenhouse": 24, "conservatory": 25,
    # T-4643: what stands behind the business blocks (tools/rear_yards_1871.py).
    "crates": 26, "cases": 27, "hogsheads": 28, "lumber": 29, "heap": 30, "hatch": 31, "platform": 32,
    "clutter": 33, "weeds": 34,
}
# Ground kinds.
GROUNDS = {"alley": 1, "walk_plank": 2, "walk_flag": 3, "garden": 4, "worn": 5, "run": 6, "flower_bed": 7,
           "stain_damp": 8, "stain_ash": 9, "stain_straw": 10}
CLASSES = ("genteel", "trade", "labour")
COMMUNITIES = ("American", "German", "Irish", "Scandinavian", "British", "Canadian", "Bohemian",
               "French", "Dutch", "Polish", "Black", "Other")

# The kinds the file catalogues, for the card: what each is, its grade and what bounds it.
KIND_NOTES = {
    "fence.picket_white": "A painted picket fence before the house, with a gate on the door's line; the 1835 dooryard's pales.",
    "fence.picket_raw": "An unpainted picket fence of sawn pales.",
    "fence.post_rail": "Posts and two or three rails, the fence of the city's outer streets and stock-keeping lots.",
    "fence.board_low": "A low fence of boards before a working family's cottage.",
    "fence.board_tall": "A tall fence of upright boards between and behind the lots, as Mountford's photograph of the O'Leary cottages shows.",
    "fence.board_tall_white": "The same board fence, whitewashed.",
    "fence.iron": "A cast-iron railing on a stone coping before a house of means, as the Court House square's railing in the cupola view.",
    "fence.hedge": "A clipped hedge along the front of a fine or comfortable lot, turning back along the front garden's sides to the house; and along the street fronts of a church, school, hospital or asylum that stands back from the walk, open on the door's way (outside the business centre).",
    "fence.lath": "A lath run for the hens.",
    "item.privy": "A privy at the back of the lot, by the alley where the vault was emptied.",
    "item.woodshed": "A lean-to woodshed along the side fence.",
    "item.coalshed": "A small closed shed for coal.",
    "item.woodpile": "Cordwood stacked against a fence or shed for the kitchen stove.",
    "item.coop": "A hen house with its run.",
    "item.cowshed": "A cow shed by the alley; the O'Learys kept five cows on their lot.",
    "item.pigpen": "A pig pen of boards, on the city's outer lots.",
    "item.pump": "A cistern pump on its platform near the back door.",
    "item.rain_barrel": "A rain barrel under the downspout.",
    "item.clothes_line": "Clothes posts and a line across the yard.",
    "item.wagon": "A light spring wagon standing in the yard, its shafts down.",
    "item.dray": "A teamster's dray standing in the yard.",
    "item.buggy": "A buggy standing by the stable or the back gate.",
    "item.carriage": "A family carriage standing by the carriage house.",
    "item.handcart": "A two-wheeled handcart.",
    "item.shrub": "A lilac or snowball bush in the yard.",
    "item.ash_box": "A box for ashes by the alley gate.",
    "item.hitching_post": "A hitching post at the front gate.",
    "item.barrels": "Barrels and boxes at a shop's back door.",
    "item.bench": "A garden bench.",
    "item.rear_cottage": ("A small frame house at the back of the lot, by the alley: a second family's home, the "
                          "'r. rear 179 Jackson' of Edwards's 1871 directory and the rear cottage of Mountford's "
                          "photograph of 137 DeKoven Street."),
    "item.shanty": ("A one-room board shanty with a stovepipe, where the period's accounts put them: the Sands on the "
                    "North Side's lake shore, the West Division between Jefferson Street and the river, and the "
                    "rookeries south of Monroe Street."),
    "item.summer_kitchen": "A small detached kitchen behind the house, for cooking and washing in the hot months.",
    "item.greenhouse": "A florist's glass house, its sashes on a low brick wall.",
    "item.conservatory": "A glass conservatory in the grounds of a fine house, like those the fire took from the North Side's great lots.",
    "ground.alley": "The alley down the middle of the block, a dirt lane.",
    "ground.walk_plank": "A plank walk from the gate to the door.",
    "ground.walk_flag": "A walk of stone flags from the gate to the steps.",
    "ground.garden": "A kitchen garden dug in beds and rows.",
    "ground.worn": "Ground worn bare about the back door, the shed and the pump.",
    "ground.run": "The hens' scratched-bare run.",
    "ground.flower_bed": "A bed of flowers cut in the front grass.",
    "item.crates": "Packing crates stacked behind a store.",
    "item.cases": "Emptied dry-goods cases, one on its side with its straw spilling out.",
    "item.hogsheads": "Hogsheads lying on skids.",
    "item.lumber": "Boards stacked on bearers.",
    "item.heap": "A heap of ashes or of coal against the wall.",
    "item.hatch": "The sloping doors of a cellar way.",
    "item.platform": "A plank loading platform at a back door, with its steps.",
    "item.clutter": "Broken things put out behind: a wheel, odd boards, a box.",
    "item.weeds": "Weeds at the foot of a wall or a fence, where nobody treads.",
    "ground.stain_damp": "Ground dark with slops, drips and old puddles.",
    "ground.stain_ash": "Ash, cinders and coal dust trodden out from a heap.",
    "ground.stain_straw": "Packing straw, chips and dung trodden into the ground.",
    "wear.foot": "A path worn from a back door to the street.",
    "wear.ruts": "A wagon's ruts across a yard to a freight door.",
}


def h01(*parts) -> float:
    """A deterministic draw in [0, 1) from its key."""
    s = ":".join(str(p) for p in parts)
    return int(hashlib.sha256(s.encode()).hexdigest()[:12], 16) / float(1 << 48)


def pick(table: dict, *key):
    """One key of {key: weight} by a seeded draw."""
    total = sum(max(0.0, w) for w in table.values())
    x = h01(*key) * total
    for k, w in table.items():
        x -= max(0.0, w)
        if x < 0:
            return k
    return next(iter(table))


def dm(v: float) -> int:
    return int(round(v * 10))


# --------------------------------------------------------------------------------------------
# Geometry: a frame is (e, n, fe, fn, se, sn): the origin, its forward unit and its right unit.

def frame_of(e, n, bearing):
    b = math.radians(bearing)
    fe, fn = math.sin(b), math.cos(b)
    return (e, n, fe, fn, fn, -fe)


def to_local(fr, p):
    dx, dy = p[0] - fr[0], p[1] - fr[1]
    return (dx * fr[4] + dy * fr[5], dx * fr[2] + dy * fr[3])


def to_world(fr, x, y):
    return (fr[0] + fr[4] * x + fr[2] * y, fr[1] + fr[5] * x + fr[3] * y)


def rect_pts(e, n, w, d, bearing):
    fr = frame_of(e, n, bearing)
    return [to_world(fr, x, y) for x, y in ((-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2))]


def seg_rect(a, b, width):
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dy) or 1e-9
    nx, ny = -dy / L * width / 2, dx / L * width / 2
    return [(a[0] + nx, a[1] + ny), (b[0] + nx, b[1] + ny), (b[0] - nx, b[1] - ny), (a[0] - nx, a[1] - ny)]


def aabb(pts):
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return min(xs), min(ys), max(xs), max(ys)


def poly_overlaps_box(pts, x0, y0, x1, y1, pad=0.0):
    """Convex polygon (local coordinates) against an axis-aligned box: SAT."""
    x0, y0, x1, y1 = x0 - pad, y0 - pad, x1 + pad, y1 + pad
    px0, py0, px1, py1 = aabb(pts)
    if px1 <= x0 or px0 >= x1 or py1 <= y0 or py0 >= y1:
        return False
    box = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    m = len(pts)
    for i in range(m):
        ax, ay = pts[i]
        bx, by = pts[(i + 1) % m]
        nx, ny = -(by - ay), bx - ax
        pa = [nx * x + ny * y for x, y in pts]
        pb = [nx * x + ny * y for x, y in box]
        if max(pa) <= min(pb) or max(pb) <= min(pa):
            return False
    return True


def inside_poly(p, poly) -> bool:
    x, y = p
    hit = False
    for i in range(len(poly)):
        a, b = poly[i], poly[i - 1]
        if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1] + 1e-12) + a[0]:
            hit = not hit
    return hit


class Grid:
    def __init__(self, cell=CELL_M):
        self.cell = cell
        self.cells = collections.defaultdict(list)

    def add(self, item, pts):
        x0, y0, x1, y1 = aabb(pts)
        for i in range(math.floor(x0 / self.cell), math.floor(x1 / self.cell) + 1):
            for j in range(math.floor(y0 / self.cell), math.floor(y1 / self.cell) + 1):
                self.cells[i, j].append(item)

    def near(self, e, n, r):
        seen, out = set(), []
        for i in range(math.floor((e - r) / self.cell), math.floor((e + r) / self.cell) + 1):
            for j in range(math.floor((n - r) / self.cell), math.floor((n + r) / self.cell) + 1):
                for it in self.cells.get((i, j), ()):
                    if id(it) not in seen:
                        seen.add(id(it))
                        out.append(it)
        return out


# --------------------------------------------------------------------------------------------
# The households: class, community and trade, read from their cards.

GENTEEL_TRADES = {"merchant", "lawyer", "architect", "banker", "physician", "manufacturer", "editor",
                  "real estate dealer", "commission merchant", "grain dealer", "wholesale grocer",
                  "lumber dealer", "dry goods merchant", "hardware merchant", "insurance agent", "clergyman"}
TRADE_TRADES = {"clerk", "bookkeeper", "salesman", "grocer", "baker", "butcher", "tailor", "shoemaker",
                "cabinet maker", "cigar maker", "saloon keeper", "brewer", "harness maker", "carpenter",
                "printer", "blacksmith", "machinist", "cooper", "painter", "watchmaker", "upholsterer",
                "druggist", "jeweller", "tinsmith", "milliner", "boarding house keeper", "dressmaker",
                "teacher", "carriage maker", "barber", "policeman", "fireman", "conductor", "moulder",
                "expressman", "milkman", "drayman", "teamster"}
# Trades that keep a rig at home, and which.
RIG_OF = {"drayman": "dray", "teamster": "dray", "coal heaver": "dray", "lumber shover": None,
          "expressman": "wagon", "milkman": "wagon", "grocer": "wagon", "baker": "wagon",
          "butcher": "wagon", "brewer": "wagon", "grocer's driver": "wagon", "brewery driver": "dray",
          "livery driver": "buggy", "carriage maker": "buggy", "physician": "buggy",
          "lumber dealer": "buggy", "commission merchant": "carriage", "banker": "carriage",
          "manufacturer": "carriage", "wholesale grocer": "carriage", "real estate dealer": "buggy",
          "merchant": "carriage", "dry goods merchant": "carriage", "grain dealer": "carriage"}


def load_households():
    near = {}
    inside = json.loads(INSIDE.read_text())
    for p in inside.get("people", []) + inside.get("care", []):
        if p.get("home") and isinstance(p.get("near"), list) and p["home"] not in near:
            near[p["home"]] = tuple(p["near"])
    out = []
    for f in sorted(HOUSEHOLDS.glob("hh_1871_*.json")):
        h = json.loads(f.read_text())
        if h["id"] not in near:
            continue
        trades, comm, servant = [], None, False
        for p in h.get("persons", []):
            occ = (p.get("occupation") or {}).get("value")
            if occ:
                trades.append(occ)
                if occ == "servant" and p.get("relationship") != "head":
                    servant = True
            for fct in p.get("card_facts", []) or []:
                if fct.get("label") == "Community" and comm is None:
                    comm = fct.get("value")
        head = next((p for p in h.get("persons", []) if p.get("id") == h.get("head")), None)
        head_trade = ((head or {}).get("occupation") or {}).get("value")
        if servant or head_trade in GENTEEL_TRADES:
            cls = "genteel"
        elif head_trade in TRADE_TRADES or any(t in TRADE_TRADES for t in trades):
            cls = "trade"
        else:
            cls = "labour"
        rig = next((RIG_OF[t] for t in trades if RIG_OF.get(t)), None)
        out.append({"id": h["id"], "near": near[h["id"]], "class": cls,
                    "community": comm if comm in COMMUNITIES else ("Other" if comm else "American"),
                    "trades": trades, "rig": rig})
    return out


# --------------------------------------------------------------------------------------------

def landmark_polys():
    """Named structures' footprints (as lay_1871_street_furniture.landmark_footprints) and the
    skyline landmarks' and working grounds' outlines: no lot is furnished over them."""
    out, grounds = [], []
    for sid in json.loads(SCENE.read_text()).get("structure_ids", []):
        p = SIDECARS / f"{sid}.json"
        if not p.exists():
            continue
        sc = json.loads(p.read_text())
        fp = sc.get("footprint") or {}
        poly = fp.get("polygon") if isinstance(fp, dict) else None
        if not poly:
            continue
        pl = sc.get("placement") or {}
        th = math.radians(pl.get("rotation_deg", 0))
        c, s = math.cos(th), math.sin(th)
        e0, n0 = pl.get("local_e", 0), pl.get("local_n", 0)
        out.append([(e0 + u * c + v * s, n0 - u * s + v * c) for u, v in poly])
    if LANDMARKS.exists():
        lm = json.loads(LANDMARKS.read_text())
        for l in lm.get("landmarks", []):
            pts = l.get("pts")
            if isinstance(pts, str):
                pts = json.loads(pts)
            if pts and len(pts) >= 3:
                out.append([tuple(map(float, p)) for p in pts])
        for g in lm.get("grounds", []):
            polys = g.get("polys")
            if isinstance(polys, str):
                polys = json.loads(polys)
            for poly in polys or []:
                # T-3871/T-3894 made each ground poly {kind, pts[, seams]};
                # older data is a bare point list. Read both.
                if isinstance(poly, dict):
                    poly = poly.get("pts")
                if poly and len(poly) >= 3:
                    grounds.append([tuple(map(float, p)) for p in poly])
    return out, grounds


def ring_distance(rings, p):
    best = 1e9
    for r in rings.get("rings", []):
        pts = r.get("points") or []
        line = r.get("line")
        for q in pts:
            best = min(best, math.dist(p, q))
        if line:
            for a, b in zip(line, line[1:]):
                dx, dy = b[0] - a[0], b[1] - a[1]
                L2 = dx * dx + dy * dy or 1e-9
                t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2))
                best = min(best, math.dist(p, (a[0] + dx * t, a[1] + dy * t)))
    return best


# --------------------------------------------------------------------------------------------
# Priors. Every number here is reconstructed (L-1871-lots-3895).

# The means a house form shows, before the neighbourhood is read.
KIT_CLASS = {
    "villa_hip": {"genteel": .85, "trade": .15, "labour": 0},
    "brick_mansard": {"genteel": .75, "trade": .25, "labour": 0},
    "brick_rowhouse": {"genteel": .35, "trade": .55, "labour": .1},
    "brick_cottage": {"genteel": .05, "trade": .6, "labour": .35},
    "timber_hip": {"genteel": .12, "trade": .55, "labour": .33},
    "timber_house": {"genteel": .06, "trade": .5, "labour": .44},
    "timber_cottage": {"genteel": 0, "trade": .25, "labour": .75},
    "frame_shop": {"genteel": 0, "trade": .9, "labour": .1},
    "commercial_2": {"genteel": .05, "trade": .9, "labour": .05},
}
DISTRICT_LEAN = {"south_residential": {"genteel": 1.8, "trade": 1.0, "labour": .5},
                 "north_residential": {"genteel": 1.1, "trade": 1.1, "labour": .9},
                 "mixed_neighborhood": {"genteel": .8, "trade": 1.1, "labour": 1.0},
                 "west_residential": {"genteel": .5, "trade": .9, "labour": 1.3},
                 "river_industry": {"genteel": .2, "trade": .7, "labour": 1.6},
                 "outer_settlement": {"genteel": .3, "trade": .8, "labour": 1.4},
                 "central_business": {"genteel": .6, "trade": 1.4, "labour": .8}}
# T-4117 (the owner, 2026-12-09: "I like the hedges! And there should be more of them ... Lots of
# things would have had greenery hedges along in front of buildings"): a clipped hedge before about a
# quarter of the fine houses and a few of the comfortable ones (it was 12 % of the fine and none of
# the rest); never before a working family's cottage. Reconstructed, L-1871-lots-3895.
FRONT_FENCE = {
    "genteel": {"iron": .36, "picket_white": .22, "hedge": .26, None: .16},
    "trade": {"picket_white": .36, "picket_raw": .23, "hedge": .07, "board_low": .07, "post_rail": .04, None: .23},
    "labour": {"picket_raw": .28, "board_low": .17, "post_rail": .15, "picket_white": .05, None: .35},
}
# How a district takes to a clipped hedge before the house (T-4117): none along the river's working
# faces, fewer downtown and on the outer streets, more on the South Side's residential avenues.
DISTRICT_HEDGE = {"river_industry": 0, "central_business": .5, "outer_settlement": .6, "south_residential": 1.25,
                  "north_residential": 1.1}
BACK_FENCE = {
    "genteel": {"board_tall_white": .45, "board_tall": .35, "picket_white": .12, None: .08},
    "trade": {"board_tall": .5, "board_tall_white": .12, "picket_raw": .2, "post_rail": .04, None: .14},
    "labour": {"board_tall": .38, "picket_raw": .14, "post_rail": .18, None: .3},
}
# Shares of lots with each thing behind the house, by class.
BACK_SHARE = {
    #            privy woodshed coalshed woodpile garden clothes pump barrel coop cowshed pig handcart ashbox bench
    "genteel": dict(privy=.55, woodshed=.3, coalshed=.55, woodpile=.35, garden=.3, clothes_line=.6, pump=.3,
                    rain_barrel=.45, coop=.08, cowshed=0, pigpen=0, handcart=0, ash_box=.5, bench=.35),
    "trade": dict(privy=.97, woodshed=.55, coalshed=.25, woodpile=.65, garden=.55, clothes_line=.75, pump=.35,
                  rain_barrel=.55, coop=.3, cowshed=.05, pigpen=0, handcart=.12, ash_box=.35, bench=.12),
    "labour": dict(privy=1.0, woodshed=.45, coalshed=.08, woodpile=.75, garden=.6, clothes_line=.7, pump=.3,
                   rain_barrel=.45, coop=.42, cowshed=.16, pigpen=.06, handcart=.2, ash_box=.2, bench=.03),
}
# Communities that kept larger kitchen gardens, cows or pigs (reconstructed leanings).
GARDEN_LEAN = {"German": 1.35, "Bohemian": 1.45, "Scandinavian": 1.3, "Dutch": 1.3, "Polish": 1.3}
COW_LEAN = {"Irish": 1.9, "German": 1.1, "Bohemian": 1.3}
DISTRICT_BACK_LEAN = {"outer_settlement": dict(garden=1.4, cowshed=2.2, pigpen=2.5, coop=1.4),
                      "river_industry": dict(cowshed=1.6, pigpen=2.0, garden=.8),
                      "west_residential": dict(cowshed=1.3, coop=1.2),
                      "south_residential": dict(garden=.7, coop=.6, cowshed=.3),
                      "central_business": dict(garden=.2, coop=.3, cowshed=0, pigpen=0, clothes_line=.6)}


# ---- T-4007: the homes behind the fronts, the shanties, the summer kitchens, the glass houses, the
# privies. Every number below is either a count read from a document (said so beside it) or a
# reconstructed bound (L-1871-homes-4007).
TICKET_4007 = "T-4007"
LIBERTY_4007 = "L-1871-homes-4007"
LIBERTY_4167 = "L-1871-institution-hedges-4167"
PLAN = ROOT / "data" / "context" / "1871" / "plan.json"
# Edwards's 1871 directory prints a household behind another as "r. rear 179 Jackson". Of 56,017
# residence entries read ("r. N street"), 1,672 are rear (2.98 %); 27,600 resolve to a street the city
# draws, and the houses standing along that street share each entry among their districts. The
# outer settlement resolves only 29, so it takes the citywide 2.98 %.
REAR_ENTRY_RATE = {"mixed_neighborhood": .0251, "north_residential": .0356, "river_industry": .0291,
                   "south_residential": .0187, "west_residential": .0241, "central_business": .0204,
                   "outer_settlement": .0298}
# The 1870 census, Table XXI (vol. I, p. 598): Chicago 59,497 families in 44,620 dwellings.
FAMILIES_PER_DWELLING = 59497 / 44620
# A rear entry's share r of the entries, with F families in the front house, is a rear house on a
# share p = r F / (1 - r) of the lots. Who lived behind: rarely a family of means.
REAR_CLASS = {"genteel": .15, "trade": 1.0, "labour": 1.45}
REAR_DIMS = {"rear_cottage": (7.3, 5.5), "shanty": (4.9, 3.7)}       # along the back fence, across it
REAR_CLEAR_M = 2.2           # a rear house stands at least this far behind the front house
# Where the accounts put shanties among the houses (reconstructed share of the lots there):
# Colbert & Chamberlin p. 206, the fire "devoured the thousand or more shanties, houses, planing-mills,
# in their path on the West Division", all between Jefferson Street and the river north of DeKoven;
# p. 369, "the thousand or so of dry pine shanties and rookeries between the lake and the river, and
# south of Monroe Street"; Andreas vol. 2, the fire's start among "a few wooden one-story shanties or
# cabins" on the West Side.
SHANTY_ZONES = [
    {"id": "west_division_fire_path", "division": "West", "box": (-400.0, -1966.0, 80.0, -1095.0), "share": .3,
     "source": "colbert_chamberlin_1871_great_conflagration", "locator": "p. 206"},
    {"id": "south_of_monroe", "division": "South", "box": (0.0, -1380.0, 1110.0, -678.0), "share": .3,
     "source": "colbert_chamberlin_1871_great_conflagration", "locator": "p. 369"},
]
# The Sands, the North Side's lake beach (data/landmarks the_sands_1871): "few houses, and those but
# shanties" (Andreas vol. 2, p. 755); "the collection of shanties which approaches the lake along the
# Sands" (Colbert & Chamberlin). How many is not said: "few" is held to this many.
SANDS_ID = "the_sands_1871"
SANDS_SHANTIES = 28
SANDS_SHORE_M = 28.0         # kept this far back from the water's edge
# Summer kitchens: no Chicago source places one; the detached kitchen of the Midwest's German and
# Scandinavian households, at a small reconstructed share of the house lots.
SUMMER_KITCHEN = {"genteel": .06, "trade": .08, "labour": .03}
SUMMER_LEAN = {"German": 2.0, "Bohemian": 2.0, "Scandinavian": 1.8, "Polish": 1.6, "Dutch": 1.6}
# Glass: the fine North Side lots had them (Colbert & Chamberlin, Arnold's "little greenhouse" and "a
# large greenhouse and barn"; McCagg's two conservatories, one standing unburned, Andreas vol. 2's
# engraving), at a reconstructed share of the city's mansion lots.
CONSERVATORY = {"villa_hip": .25, "brick_mansard": .18, "timber_hip": .015}
# Edwards 1871, "Florists" (p. 1016): eight listings, six of them shops downtown; the two on Cottage
# Grove Avenue were growing grounds. The avenue's numbers are taken as running from 1 at
# Twenty-second Street to 850 (the highest Edwards prints on it) at Thirty-first: reconstructed.
FLORISTS = [{"name": "Cottage Grove Flower Garden (Ad. Blumenschein, propr.)", "number": 328, "houses": 3},
            {"name": "Desmond & McCormick", "number": 755, "houses": 2}]
COTTAGE_GROVE = {"street": "Cottage Grove Avenue", "first_n": -3766.0, "last_n": -5358.0, "last_number": 850}


def division_of(rivers, e, n):
    """North, South or West: which side of the river's main stem and branches a point stands on."""
    def e_at(line, nn):
        for a, b in zip(line, line[1:]):
            if min(a[1], b[1]) <= nn <= max(a[1], b[1]) and a[1] != b[1]:
                return a[0] + (b[0] - a[0]) * (nn - a[1]) / (b[1] - a[1])
        return None
    fork = rivers["north_branch"][0]
    if n >= fork[1]:
        x = e_at(rivers["north_branch"], n)
        if x is None:
            x = rivers["north_branch"][-1][0]
        if e < x:
            return "West"
        if e > fork[0]:
            mn = None
            for a, b in zip(rivers["main_stem"], rivers["main_stem"][1:]):
                if min(a[0], b[0]) <= e <= max(a[0], b[0]) and a[0] != b[0]:
                    mn = a[1] + (b[1] - a[1]) * (e - a[0]) / (b[0] - a[0])
            if mn is not None and n < mn:
                return "South"
        return "North"
    x = e_at(rivers["south_branch"], n)
    if x is None:
        return "South"
    return "West" if e < x else "South"


def load_rivers():
    plan = json.loads(PLAN.read_text())
    return {r["id"]: [tuple(p) for p in r["points"]] for r in plan.get("rivers", []) if r.get("id")}


def yard_trees():
    """The back-yard trees T-3885 plants (data/street_trees/1871.json `outer_trees`, a row a
    yard tree when (code % 24) >= 12), so nothing is set down on one. None before it lands."""
    if not TREES.exists():
        return []
    doc = json.loads(TREES.read_text())
    rows = doc.get("outer_trees")
    if isinstance(rows, dict):
        rows = rows.get("rows") or rows.get("trees") or []
    rows = rows or []
    flat = rows and not isinstance(rows[0], (list, tuple))
    if flat:
        rows = [rows[i:i + 4] for i in range(0, len(rows) - 3, 4)]
    return [(r[0] / 100, r[1] / 100) for r in rows if len(r) >= 3 and int(r[2]) % 24 >= 12]


def rail_runs():
    """(a, b, width) for every steam-railway track and horse-car track (T-4117), so a lot's
    fence never crosses one. Tracks on a deck over water are left out (no lot is there)."""
    out = []
    if RAILWAY.exists():
        for t in json.loads(RAILWAY.read_text()).get("tracks", []):
            pts = t.get("centreline_local_m") or []
            for a, b in zip(pts, pts[1:]):
                if math.dist(a, b) > .05:
                    out.append((tuple(a), tuple(b), 2 * RAIL_CLEAR_M))
    if HORSE_RAILS.exists():
        for r in json.loads(HORSE_RAILS.read_text()).get("rails", []):
            pts = r.get("pts") or []
            for a, b in zip(pts, pts[1:]):
                if math.dist(a, b) > .05:
                    out.append((tuple(a), tuple(b), 2 * HORSE_RAIL_CLEAR_M))
    return out


class Lots:
    def __init__(self):
        self.ctx = json.loads(CONTEXT.read_text())
        self.rings = json.loads(RINGS.read_text())
        self.households = load_households()
        self.named, grounds = landmark_polys()
        self.ground_grid = Grid()
        for polygon in grounds:
            x0, y0, x1, y1 = aabb(polygon)
            bounds = ((x0 - 1, y0 - 1), (x1 + 1, y1 + 1))
            self.ground_grid.add((polygon, bounds), bounds)
        self.stats = collections.Counter()
        self.rear_kind = {}        # T-4007: lot id -> "rear_cottage" | "shanty"
        self.florist_lots = {}     # lot id -> the florist on it
        self.rivers = load_rivers()

    # -- indexes --------------------------------------------------------------------------
    def index(self):
        self.bgrid = Grid()
        self.buildings = []
        for b in self.ctx["buildings"]:
            b = dict(b)
            b["pts"] = rect_pts(b["e"], b["n"], b["width_m"], b["depth_m"], b["bearing_deg"])
            self.buildings.append(b)
            self.bgrid.add(b, b["pts"])
        self.by_id = {b["id"]: b for b in self.buildings}
        self.wgrid = Grid()
        for w in self.ctx.get("walk_surfaces", []):
            if w["kind"] == "walk":
                self.wgrid.add(w, [w["a"], w["b"]])
        self.ogrid = Grid()      # other obstacles: named structures, landmarks, streets, trees
        for poly in self.named:
            self.ogrid.add({"kind": "named", "pts": poly}, poly)
        for w in self.ctx.get("walk_surfaces", []):
            if w["kind"] in ("road", "walk"):
                pts = seg_rect(w["a"], w["b"], w["width_m"])
                self.ogrid.add({"kind": w["kind"], "pts": pts}, pts)
        # T-4117 (Kevin: "not smart to have fences in the middle of the street or the train
        # tracks, please fix everywhere"): the carriageway, less a margin at its edges, and every
        # railway and horse-car track are kept clear of fences and of the things set in a lot.
        for w in self.ctx.get("walk_surfaces", []):
            if w["kind"] == "road" and w["width_m"] > 2 * ROAD_CORE_INSET_M + .5:
                pts = seg_rect(w["a"], w["b"], w["width_m"] - 2 * ROAD_CORE_INSET_M)
                self.ogrid.add({"kind": "roadcore", "pts": pts}, pts)
        for a, b, width in rail_runs():
            pts = seg_rect(a, b, width)
            self.ogrid.add({"kind": "rail", "pts": pts}, pts)
        for t in self.ctx.get("trees", []):
            r = .5
            pts = [(t["e"] - r, t["n"] - r), (t["e"] + r, t["n"] - r), (t["e"] + r, t["n"] + r), (t["e"] - r, t["n"] + r)]
            self.ogrid.add({"kind": "tree", "pts": pts}, pts)
        for e, n in yard_trees():
            r = 1.2           # a yard tree's trunk and the ground under it kept clear
            pts = [(e - r, n - r), (e + r, n - r), (e + r, n + r), (e - r, n + r)]
            self.ogrid.add({"kind": "tree", "pts": pts}, pts)
        self.hgrid = Grid(200.0)
        for hh in self.households:
            p = hh["near"]
            self.hgrid.add(hh, [p, p])

    # -- carving ----------------------------------------------------------------------------
    def front_line(self, b):
        """How far before the house's centre its lot's front line lies: the outer edge of the
        plank walk it faces (searched straight ahead, within 25 m of its front), else its
        recorded yard, else just before its front."""
        if "_front" in b:
            return b["_front"]
        fr = frame_of(b["e"], b["n"], b["bearing_deg"])
        d = b["depth_m"]
        best = None
        for wk in self.wgrid.near(b["e"], b["n"], 40):
            a, c = to_local(fr, wk["a"]), to_local(fr, wk["b"])
            if abs(c[0] - a[0]) < 1e-6:
                continue
            if abs(c[1] - a[1]) > .25 * abs(c[0] - a[0]):
                continue             # not parallel to the front
            if not min(a[0], c[0]) <= 0 <= max(a[0], c[0]):
                continue
            y = a[1] + (c[1] - a[1]) * (0 - a[0]) / (c[0] - a[0])
            edge = y - wk["width_m"] / 2
            if d / 2 - .6 <= edge <= d / 2 + 25 and (best is None or edge < best):
                best = edge
        if best is None:
            yard = b.get("yard_m") or 0.0
            best = d / 2 + (yard if yard >= 1.0 else (b.get("walk_gap_m") or 0.3))
        b["_front"] = max(d / 2 + .05, best)
        return b["_front"]

    def carve(self, b):
        """The lot of house b in its own frame: (x0, x1, y0, y1, own obstacles) or None."""
        fr = frame_of(b["e"], b["n"], b["bearing_deg"])
        w, d = b["width_m"], b["depth_m"]
        yard = b.get("yard_m") or 0.0
        attached = b.get("row") == "attached"
        y1 = self.front_line(b)
        hw = w / 2
        left, right = -hw - SIDE_DEFAULT_M, hw + SIDE_DEFAULT_M
        if attached:
            left, right = -hw, hw
        back_mid = None
        mids = []
        obstacles = []        # (pts local, kind, id)
        stable = self.by_id.get(b["id"] + "_yard")
        for o in self.bgrid.near(b["e"], b["n"], REACH_M):
            if o is b:
                continue
            loc = [to_local(fr, p) for p in o["pts"]]
            ox0, oy0, ox1, oy1 = aabb(loc)
            own = o is stable
            obstacles.append((loc, "own" if own else "building", o["id"]))
            if own:
                continue
            # A neighbour on the same face (it overlaps the house's band front to back).
            if oy1 > -d / 2 + .5 and oy0 < d / 2 - .5:
                if ox1 <= -hw + .3 and not attached:
                    left = max(left, max(-hw - SIDE_MAX_M, (ox1 + -hw) / 2))
                elif ox0 >= hw - .3 and not attached:
                    right = min(right, min(hw + SIDE_MAX_M, (ox0 + hw) / 2))
                continue
            # A house backing onto this one: the block's middle lies between the two front lines.
            if oy1 < -d / 2 and min(ox1, hw) - max(ox0, -hw) > 1.0:
                db = (o["bearing_deg"] - b["bearing_deg"]) % 360
                if abs(db - 180) < 25 and (o["kit"] in HOUSE_KITS or o["kit"] in SHOP_KITS or o.get("row")):
                    of = frame_of(o["e"], o["n"], o["bearing_deg"])
                    ofront = to_local(fr, to_world(of, 0, self.front_line(o)))[1]
                    over = min(ox1, hw) - max(ox0, -hw)
                    mids.append((over, (y1 + ofront) / 2))
        if mids:
            back_mid = max(mids)[1]
        for o in self.ogrid.near(b["e"], b["n"], REACH_M):
            loc = [to_local(fr, p) for p in o["pts"]]
            obstacles.append((loc, o["kind"], None))
        # The back line.
        if back_mid is not None and y1 - back_mid < 70:
            y0 = back_mid + ALLEY_HALF_M
            alley = True
        else:
            y0 = y1 - LOT_DEPTH_M
            alley = True
        y0 = min(y0, -d / 2 - .3)
        # Nothing behind the house but its own outbuilding may stand in the lot: the back line
        # comes forward to the first other thing behind it, and the sides come in to anything
        # beside it. Streets count; a tree inside the lot does not limit it.
        for loc, kind, oid in obstacles:
            if kind in ("own", "tree", "roadcore"):
                continue
            ox0, oy0, ox1, oy1 = aabb(loc)
            if not poly_overlaps_box(loc, left, y0, right, y1 - .05):
                continue
            if kind == "named":
                return None
            if oy1 <= -d / 2 + .2 and min(ox1, right) - max(ox0, left) > .3:
                if oy1 + .3 > y0:
                    y0 = oy1 + .3
                    alley = False
            elif ox1 <= -hw + .2:
                left = max(left, ox1 + .2)
            elif ox0 >= hw - .2:
                right = min(right, ox0 - .2)
            elif oy1 <= y1 and oy0 >= -d / 2 - .2 and kind in ("road", "walk", "rail"):
                pass
            elif oy0 >= d / 2 - .2:
                pass   # before the house: the walk or a stoop of the next row
            else:
                # Something overlapping the house's own band: leave the sides tight.
                left, right = max(left, -hw - .3), min(right, hw + .3)
        if y0 > -d / 2 - .1:
            y0 = -d / 2 - .1
            alley = False
        return fr, left, right, y0, y1, alley, obstacles

    # -- choices ----------------------------------------------------------------------------
    def local_mix(self, b, hh):
        """(class, community, rig) for the lot: the household on it, else a draw weighted by
        the house form, the district and the households living within 500 m."""
        if hh:
            return hh["class"], hh["community"], hh["rig"], hh["id"]
        prior = dict(KIT_CLASS.get(b["kit"], KIT_CLASS["timber_house"]))
        lean = DISTRICT_LEAN.get(b["district"], {})
        for k in prior:
            prior[k] *= lean.get(k, 1)
        near = [h for h in self.hgrid.near(b["e"], b["n"], 500) if math.dist(h["near"], (b["e"], b["n"])) < 500]
        if near:
            mix = collections.Counter(h["class"] for h in near)
            n = sum(mix.values())
            for k in prior:
                prior[k] = .55 * prior[k] / (sum(prior.values()) or 1) + .45 * mix[k] / n
        cls = pick(prior, b["id"], "class")
        if near:
            comm = pick(collections.Counter(h["community"] for h in near), b["id"], "community")
            rigs = [h["rig"] for h in near if h["class"] == cls]
            share = (sum(1 for r in rigs if r) / len(rigs)) if rigs else 0
            rig = None
            if rigs and h01(b["id"], "rig") < share * .8:
                rig = pick(collections.Counter(r for r in rigs if r), b["id"], "rigkind")
        else:
            comm = "American"
            rig = "carriage" if cls == "genteel" and h01(b["id"], "rig") < .2 else None
        return cls, comm, rig, None

    # -- one lot ------------------------------------------------------------------------------
    def lay(self, b, hh, carved, store=False):
        fr, x0, x1, y0, y1, alley, obstacles = carved
        obstacles = [o for o in obstacles
                     if not (aabb(o[0])[2] < x0 - 1 or aabb(o[0])[0] > x1 + 1 or aabb(o[0])[3] < y0 - 1 or aabb(o[0])[1] > y1 + 1)]
        lid = b["id"]
        w, d = b["width_m"], b["depth_m"]
        hw = w / 2
        cls, comm, rig, hid = self.local_mix(b, hh)
        if store:
            cls = "trade"       # a store's lot is a tradesman's, whoever lives about it
        district = b["district"]
        shop = b["kit"] not in HOUSE_KITS
        attached = b.get("row") == "attached"
        fences, items, grounds = [], [], []
        placed = []    # local boxes already taken (x0, y0, x1, y1)

        def clear(bx0, by0, bx1, by1, pad=.25, trees=True):
            if bx0 < x0 + .05 or bx1 > x1 - .05 or by0 < y0 + .05 or by1 > y1 - .05:
                return False
            if not (by1 <= -d / 2 - .1 or by0 >= d / 2 + .1 or bx1 <= -hw - .1 or bx0 >= hw + .1):
                return False
            for loc, kind, _ in obstacles:
                if kind == "tree" and not trees:
                    continue
                if poly_overlaps_box(loc, bx0, by0, bx1, by1, pad):
                    return False
            for p in placed:
                if not (bx1 + pad <= p[0] or bx0 - pad >= p[2] or by1 + pad <= p[1] or by0 - pad >= p[3]):
                    return False
            return True

        def put(kind, cx, cy, sx, sy, yaw=0, var=0, pad=.25, take=True):
            """Place an item of footprint sx x sy (in its own frame) at (cx, cy), turned yaw."""
            ex, ey = (sx, sy) if yaw % 180 == 0 else (sy, sx)
            box = (cx - ex / 2, cy - ey / 2, cx + ex / 2, cy + ey / 2)
            if not clear(*box, pad=pad):
                return False
            if take:
                placed.append(box)
            items.extend([ITEMS[kind], dm(cx), dm(cy), int(round(yaw / 15)) % 24, var])
            self.stats["item." + kind] += 1
            return True

        def fence(kind, ax, ay, bx, by, gate=None, front=False):
            """A fence run, cut where it would cross a building or a named structure, and at
            its gate (an interval along it). `front` marks (+16 on the code) the front fence of
            a house city-fronts.js fences itself inside the detail rings, so the renderer can
            give way to that one there."""
            if kind is None:
                return
            code = FENCES[kind] + (FRONT_FLAG if front else 0)
            L = math.hypot(bx - ax, by - ay)
            if L < .5:
                return
            ux, uy = (bx - ax) / L, (by - ay) / L
            # Sample the run every 0.5 m; keep the stretches that are clear.
            step = .5
            n = max(1, int(L / step))
            ok = []
            for i in range(n + 1):
                t = min(L, i * step)
                px, py = ax + ux * t, ay + uy * t
                good = not (gate and gate[0] - GATE_W_M * 0 <= t <= gate[1])
                if good:
                    for loc, okind, _ in obstacles:
                        if okind in ("tree", "walk", "road"):
                            continue
                        if poly_overlaps_box(loc, px - .08, py - .08, px + .08, py + .08):
                            good = False
                            break
                if good:
                    hx0, hy0 = -hw - .05, -d / 2 - .05
                    if hx0 < px < hw + .05 and hy0 < py < d / 2 + .05:
                        good = False
                ok.append((t, good))
            run = None
            for t, good in ok + [(L + 1, False)]:
                if good and run is None:
                    run = t
                elif not good and run is not None:
                    end = min(L, t - step) if t <= L else L
                    if end - run >= .6:
                        fences.extend([code, dm(ax + ux * run), dm(ay + uy * run), dm(ax + ux * end), dm(ay + uy * end)])
                        self.stats["fence." + kind] += 1
                        self.stats["fence_m"] += end - run
                    run = None

        # ---- the front -------------------------------------------------------------------
        yard = y1 - d / 2
        door_x = -.125 * w if b["kit"] == "villa_hip" else 0.0
        ring_m = ring_distance(self.rings, (b["e"], b["n"]))
        front_kind = None
        if not shop and not attached and yard >= 1.5:
            table = dict(FRONT_FENCE[cls])
            if district == "outer_settlement":
                table["post_rail"] = table.get("post_rail", 0) + .2
            if "hedge" in table:
                table["hedge"] *= DISTRICT_HEDGE.get(district, 1)
            front_kind = pick(table, lid, "front")
            fy = y1 - FENCE_INSET_M
            g0, g1 = door_x - GATE_W_M / 2 - x0, door_x + GATE_W_M / 2 - x0
            fronted = float(b.get("yard_m", 0) or 0) >= 2      # city-fronts.js's own condition
            if front_kind == "hedge":
                fence("hedge", x0 + .2, fy - .3, x1 - .2, fy - .3, gate=(g0, g1), front=fronted)
                # T-4117: the hedge turns at the corners and runs back along the front garden's
                # sides to the line of the house front, as a hedged front garden was enclosed;
                # the board side fence then starts there (below). The left return only where
                # no lot stands beside it, as the side fence's own rule. Inside the rings, where
                # city-fronts.js fences the front itself, the returns give way with the front.
                hy1 = fy - .7
                if hy1 - (d / 2 + .3) >= 1.2:
                    fence("hedge", x1 - .2, hy1, x1 - .2, d / 2 + .3, front=fronted)
                    if x0 < -hw - SIDE_DEFAULT_M + .01 or h01(lid, "leftfence") < .15:
                        fence("hedge", x0 + .2, hy1, x0 + .2, d / 2 + .3, front=fronted)
            else:
                fence(front_kind, x0, fy, x1, fy, gate=(g0, g1), front=fronted)
            # The walk to the door.
            if yard >= 2:
                wk = "walk_flag" if cls == "genteel" and h01(lid, "flag") < .6 else "walk_plank"
                L = yard - .2
                grounds.extend([GROUNDS[wk], dm(door_x), dm(d / 2 + L / 2), dm(1.0 if wk == "walk_plank" else 1.2), dm(L)])
                placed.append((door_x - .7, d / 2, door_x + .7, y1))
            # Beds, bushes and a hitching post.
            if yard >= 4:
                fb = {"genteel": .75, "trade": .35, "labour": .1}[cls]
                for side in (-1, 1):
                    cx = door_x + side * (min(hw, 3.2))
                    if h01(lid, "bed", side) < fb:
                        r = min(1.1, yard / 3.2)
                        if clear(cx - r, d / 2 + yard / 2 - r * .7, cx + r, d / 2 + yard / 2 + r * .7, pad=.1, trees=False):
                            grounds.extend([GROUNDS["flower_bed"], dm(cx), dm(d / 2 + yard / 2), dm(r * 2), dm(r * 1.4)])
                            placed.append((cx - r, d / 2 + yard / 2 - r * .7, cx + r, d / 2 + yard / 2 + r * .7))
                    sb = {"genteel": .7, "trade": .45, "labour": .2}[cls]
                    if h01(lid, "shrub", side) < sb:
                        sx = side * (hw - .6) if hw > 2 else side * (hw + .9)
                        put("shrub", sx, d / 2 + .9, 1.3, 1.3, var=int(h01(lid, "shrubv", side) * 4), pad=.05)
            if front_kind and rig in ("buggy", "carriage") and h01(lid, "hitch") < .5:
                put("hitching_post", door_x + GATE_W_M / 2 + .6, y1 - .45, .25, .25, pad=.05)
        # ---- the sides and the back ----------------------------------------------------
        back_kind = pick(BACK_FENCE[cls], lid, "back")
        if (shop and back_kind is None) or store:
            back_kind = "board_tall"
        side_kind = back_kind
        # The right-hand fence is this lot's; the left one only where no lot stands beside it.
        side_from = (y1 - FENCE_INSET_M) if front_kind else (d / 2 - 1.0)
        if front_kind == "hedge":
            side_from = d / 2 + .3      # the hedge's side returns enclose the front garden
        fence(side_kind, x1, side_from, x1, y0)
        if x0 < -hw - SIDE_DEFAULT_M + .01 or h01(lid, "leftfence") < .15:
            fence(side_kind, x0, side_from, x0, y0)
        back_depth = -d / 2 - y0
        gate_x = None
        if back_depth >= MIN_BACK_M:
            gate_side = 1 if h01(lid, "gate") < .5 else -1
            gate_x = (x1 - 1.6) if gate_side > 0 else (x0 + 1.6)
            if alley:
                gg = (gate_x - BACK_GATE_W_M / 2 - x0, gate_x + BACK_GATE_W_M / 2 - x0)
                fence(back_kind, x0, y0 + .05, x1, y0 + .05, gate=gg)
            else:
                fence(back_kind, x0, y0 + .05, x1, y0 + .05)
        # The alley: this lot's half of it, the width of the lot.
        if alley and back_depth >= MIN_BACK_M:
            grounds.extend([GROUNDS["alley"], dm((x0 + x1) / 2), dm(y0 - ALLEY_HALF_M / 2), dm(x1 - x0), dm(ALLEY_HALF_M)])
            self.stats["alley_m"] += x1 - x0
        # ---- behind the house -----------------------------------------------------------
        if back_depth >= MIN_BACK_M:
            share = dict(BACK_SHARE[cls])
            for k, v in DISTRICT_BACK_LEAN.get(district, {}).items():
                share[k] = share.get(k, 0) * v
            share["garden"] = share["garden"] * GARDEN_LEAN.get(comm, 1)
            share["cowshed"] = share["cowshed"] * COW_LEAN.get(comm, 1)
            if shop:
                share.update(garden=share["garden"] * .3, coop=share["coop"] * .4, cowshed=0, pigpen=0, bench=0)
            if store:
                share = dict(STORE_SHARE)
            want = lambda k: h01(lid, k) < share.get(k, 0)
            side = 1 if h01(lid, "side") < .5 else -1      # the privy's side; sheds go opposite
            far = x1 if side > 0 else x0
            near_x = x0 if side > 0 else x1
            by = y0 + .2                                   # just inside the back fence
            # The back door's path to the gate: kept clear.
            if gate_x is not None and alley:
                path_w = 1.3
                placed.append((min(0, gate_x) - path_w / 2, y0, max(0, gate_x) + path_w / 2, y0 + 1.5))
                grounds.extend([GROUNDS["worn"], dm(gate_x), dm(y0 + 1.6), dm(BACK_GATE_W_M + .6), dm(3.0)])
                placed.append((gate_x - BACK_GATE_W_M / 2, y0, gate_x + BACK_GATE_W_M / 2, y0 + 3.2))
            # T-4627: behind a store, a plank way from the back door toward the alley.
            if store:
                run = min(back_depth - .4, 7.0)
                if run >= 2.0 and clear(-.55, -d / 2 - run, .55, -d / 2 - .1, pad=.05, trees=False):
                    grounds.extend([GROUNDS["walk_plank"], dm(0), dm(-d / 2 - run / 2 - .05), dm(1.0), dm(run)])
                    placed.append((-.6, -d / 2 - run, .6, -d / 2))
            # T-4007: a house behind the house first, the widest thing the lot holds: on the side away
            # from the back gate, a few feet inside the back fence, clear of the front house.
            rear = self.rear_kind.get(lid)
            if rear:
                rw, rd = REAR_DIMS[rear]
                away = -1 if (gate_x is not None and gate_x > (x0 + x1) / 2) else 1
                done = False
                for yaw, ex, ey, cy in [(yw, ex, ey, y0 + .9 + ey / 2 + .8 * k)
                                        for yw, ex, ey in ((0, rw, rd), (90, rd, rw)) for k in range(6)]:
                    if done:
                        break
                    if cy + ey / 2 > -d / 2 - REAR_CLEAR_M:
                        continue
                    lo, hi = x0 + .5 + ex / 2, x1 - .5 - ex / 2
                    if hi < lo:
                        continue
                    steps = max(1, int((hi - lo) / .8))
                    sweep = [lo + (hi - lo) * i / steps for i in range(steps + 1)]
                    for cx in (sweep if away < 0 else sweep[::-1]):
                        if put(rear, cx, cy, ex if yaw == 0 else ey, ey if yaw == 0 else ex, yaw=yaw,
                               var=int(h01(lid, "rearv") * 4), pad=.4):
                            # its own trodden ground before its door, toward the house
                            grounds.extend([GROUNDS["worn"], dm(cx), dm(cy + ey / 2 + .8), dm(min(ex, 3.0)), dm(1.4)])
                            placed.append((cx - ex / 2, cy + ey / 2, cx + ex / 2, cy + ey / 2 + 1.5))
                            done = True
                            break
                if not done:
                    self.stats["rear_no_room." + rear] += 1
            # The rig next: it needs the most room, by the gate or by the stable.
            if rig:
                dims = {"dray": (1.7, 5.4), "wagon": (1.8, 4.6), "buggy": (1.7, 4.4), "carriage": (1.9, 5.2)}[rig]
                spots = []
                if gate_x is not None:
                    spots += [(gate_x, y0 + 3.2 + dims[1] / 2, 0), (gate_x - side * 2.2, y0 + 3.2 + dims[1] / 2, 0)]
                spots += [((x0 + x1) / 2, -d / 2 - 1.2 - dims[1] / 2, 180), (far - side * 1.3, y0 + 1 + dims[1] / 2, 0)]
                for cx, cy, yaw in spots:
                    if put(rig, cx, cy, dims[0], dims[1], yaw=yaw + (15 if h01(lid, "rigyaw") < .3 else 0) * 0,
                           var=int(h01(lid, "rigv") * 4), pad=.3):
                        break
            if want("privy"):
                # T-4007: along the whole back fence from the privy's own side, then up either side
                # fence; it used to try three spots on one side and gave up on 9,600 lots.
                spots = [(far - side * (.85 + 1.2 * k), by + .75, 0) for k in range(int((x1 - x0) / 1.2))]
                spots += [(xx, y0 + 2.6 + 1.5 * k, 90) for k in range(4) for xx in (far - side * .8, near_x + side * .8)]
                for px, py, yaw in spots:
                    if py + .7 > -d / 2 - .4:
                        continue
                    if put("privy", px, py, 1.25, 1.35, yaw=yaw, var=int(h01(lid, "privyv") * 3)):
                        break
                else:
                    self.stats["privy_no_room"] += 1
            if want("ash_box") and gate_x is not None and alley:
                put("ash_box", gate_x + (BACK_GATE_W_M / 2 + .6) * (-side), by + .45, .9, .6, pad=.1)
            elif store and want("ash_box"):
                # T-4627: behind a store the ash box stands against the back fence, by the gate
                # where there is one, else in the corner away from the privy.
                gx = gate_x if gate_x is not None else near_x + side * 1.2
                for ax, ay in ((gx - (BACK_GATE_W_M / 2 + .7), by + .45), (gx + (BACK_GATE_W_M / 2 + .7), by + .45),
                               (near_x + side * .75, by + .45), (near_x + side * .75, by + 2.2)):
                    if put("ash_box", ax, ay, .9, .6, pad=.1):
                        break
            animal = None
            if want("cowshed"):
                animal = "cowshed"
            elif want("pigpen"):
                animal = "pigpen"
            elif want("coop"):
                animal = "coop"
            if animal:
                dims = {"cowshed": (3.6, 3.0), "pigpen": (3.0, 2.4), "coop": (1.8, 1.4)}[animal]
                for dx in (0, 1.5, 3.0):
                    cx = near_x + side * (dims[0] / 2 + .3 + dx)
                    if put(animal, cx, by + dims[1] / 2 + .1, dims[0], dims[1], var=int(h01(lid, "animalv") * 3)):
                        if animal == "coop":
                            rx0, rx1 = sorted((cx - 1.6, cx + 1.6))
                            ry0, ry1 = by + 1.6, by + 4.2
                            if clear(rx0, ry0, rx1, ry1, pad=.1):
                                grounds.extend([GROUNDS["run"], dm(cx), dm((ry0 + ry1) / 2), dm(rx1 - rx0), dm(ry1 - ry0)])
                                for a, bb in (((rx0, ry0), (rx0, ry1)), ((rx0, ry1), (rx1, ry1)), ((rx1, ry1), (rx1, ry0))):
                                    fences.extend([FENCES["lath"], dm(a[0]), dm(a[1]), dm(bb[0]), dm(bb[1])])
                                placed.append((rx0, ry0, rx1, ry1))
                        break
            # Sheds along the side fence, toward the back.
            shed = "coalshed" if want("coalshed") and not want("woodshed") else ("woodshed" if want("woodshed") else None)
            if shed:
                sw, sd = (3.0, 2.0) if shed == "woodshed" else (2.2, 1.8)
                yaw = 90 if side > 0 else 270          # its open face toward the yard
                for t in (0.3, 0.45, 0.6):
                    cy = y0 + back_depth * t
                    cx = near_x + side * (sd / 2 + .15)
                    if put(shed, cx, cy, sw, sd, yaw=yaw, var=int(h01(lid, "shedv") * 3)):
                        break
            if want("woodpile"):
                ln = 1.6 + 1.6 * h01(lid, "pilelen")
                for t in (.55, .7, .4, .25):
                    cy = y0 + back_depth * t
                    xs = (x1 - .55, x0 + .55) if side < 0 else (x0 + .55, x1 - .55)
                    if any(put("woodpile", cx, cy, ln, .9, yaw=90, var=dm(ln), pad=.15) for cx in xs):
                        break
            if want("handcart"):
                put("handcart", near_x + side * 1.1, -d / 2 - 1.4, 1.2, 2.0, yaw=90 if side > 0 else 270, pad=.15)
            if want("pump"):
                put("pump", hw * .4 * -side, -d / 2 - 1.5, .9, .9, pad=.1, var=int(h01(lid, "pumpv") * 2))
            if want("rain_barrel"):
                put("rain_barrel", side * (hw - .45), -d / 2 - .45, .6, .6, pad=.02)
            if shop and h01(lid, "barrels") < (.8 if store else .6):
                put("barrels", -side * (hw - 1.0), -d / 2 - 1.2, 1.8, 1.4, var=int(h01(lid, "barrelsv") * 3), pad=.1)
            if want("bench"):
                put("bench", side * (hw - 1.0), -d / 2 - 2.2, 1.5, .5, yaw=180, pad=.1)
            # T-4007: a summer kitchen by the back door; glass on a fine lot; a florist's houses.
            if not shop and district != "central_business":
                sk = SUMMER_KITCHEN[cls] * SUMMER_LEAN.get(comm, 1)
                if h01(lid, "summerkitchen") < sk:
                    for cx in (side * hw * .45, -side * hw * .45, 0.0):
                        if put("summer_kitchen", cx, -d / 2 - 1.3 - 1.6, 3.0, 3.2, yaw=0, var=int(h01(lid, "skv") * 3), pad=.3):
                            break
                if cls == "genteel" and h01(lid, "conservatory") < CONSERVATORY.get(b["kit"], 0):
                    put_glass = False
                    for sx in (1, -1):        # beside the house in the side yard, then behind it
                        cx = sx * (hw + .3 + 1.7)
                        if put("conservatory", cx, -d / 2 + 3.4, 3.4, 6.0, yaw=0, var=1, pad=.2):
                            put_glass = True
                            break
                    if not put_glass:
                        put("conservatory", -side * hw * .3, -d / 2 - 1.4 - 1.7, 3.4, 6.0, yaw=90, var=0, pad=.3)
            if lid in self.florist_lots:
                n_glass = self.florist_lots[lid]["houses"]
                got = 0
                for k in range(8):
                    if got >= n_glass:
                        break
                    cx = x0 + 2.4 + k * 4.4
                    if cx + 2.0 > x1:
                        break
                    if put("greenhouse", cx, -d / 2 - 2.0 - 6.0, 3.8, 12.0, yaw=0, var=k % 2, pad=.3):
                        got += 1
                self.stats["florist_greenhouses"] += got
            # The garden: the biggest clear rectangle left between the house and the back sheds.
            if want("garden"):
                big = {"genteel": .5, "trade": .75, "labour": 1.0}[cls]
                most = {"genteel": 6.0, "trade": 8.0, "labour": 10.0}[cls]     # a kitchen garden, not a field
                gx0, gx1 = x0 + .6, x1 - .6
                if gx1 - gx0 > 9.0:            # on the side away from the sheds
                    if side > 0:
                        gx1 = gx0 + 9.0
                    else:
                        gx0 = gx1 - 9.0
                gy1 = -d / 2 - 3.0
                gy0 = max(y0 + 1.2, gy1 - min(most, back_depth * big))
                for _ in range(8):
                    if gx1 - gx0 < 2.0 or gy1 - gy0 < 2.0:
                        break
                    if clear(gx0, gy0, gx1, gy1, pad=.3):
                        grounds.extend([GROUNDS["garden"], dm((gx0 + gx1) / 2), dm((gy0 + gy1) / 2), dm(gx1 - gx0), dm(gy1 - gy0)])
                        placed.append((gx0, gy0, gx1, gy1))
                        self.stats["garden_m2"] += (gx1 - gx0) * (gy1 - gy0)
                        break
                    # Shrink from the side the sheds stand on, then from the back.
                    if (_ % 2) == 0:
                        if side > 0:
                            gx0 += 1.0
                        else:
                            gx1 -= 1.0
                    else:
                        gy0 += 1.2
            if want("clothes_line"):
                ln = min(8.0, x1 - x0 - 1.6)
                if ln >= 3:
                    for t in (.75, .6, .9, .45):
                        cy = -d / 2 - back_depth * (1 - t)
                        cy = max(y0 + 1, min(-d / 2 - 1.2, cy))
                        if put("clothes_line", (x0 + x1) / 2, cy, ln, .3, var=dm(ln), pad=.2):
                            break
        if not fences and not items and not grounds:
            return None
        self.stats["lots"] += 1
        self.stats["class." + cls] += 1
        self.stats["district." + district] += 1
        if store:
            self.stats["store_lots"] += 1
        return [lid, round(b["e"], 2), round(b["n"], 2), round(b["bearing_deg"], 2),
                CLASSES.index(cls), COMMUNITIES.index(comm), hid or 0, int(min(ring_m, 9999)),
                fences, items, grounds]

    # -- the city ---------------------------------------------------------------------------
    def build(self):
        self.index()
        houses = [b for b in self.buildings
                  if (b["kit"] in HOUSE_KITS or b["kit"] in SHOP_KITS) and not b["id"].endswith("_yard")
                  and not (b.get("row") == "attached" and b["district"] == "central_business")]
        houses = [b for b in houses if not any(inside_poly((b["e"], b["n"]), g) for g in self.grounds_near(b))]
        # A household's door is found at run time on the walk nearest its place (town-1871.js);
        # here it takes the house whose front is nearest that place, within 30 m.
        front_of = {}
        fgrid = Grid(50.0)
        for b in houses:
            fr = frame_of(b["e"], b["n"], b["bearing_deg"])
            p = to_world(fr, 0, b["depth_m"] / 2)
            front_of[b["id"]] = p
            fgrid.add(b, [p, p])
        on_lot = {}
        for hh in self.households:
            cands = [(math.dist(front_of[b["id"]], hh["near"]), b["id"]) for b in fgrid.near(*hh["near"], 30)]
            cands = [c for c in cands if c[0] <= 30 and c[1] not in on_lot]
            if cands:
                on_lot[min(cands)[1]] = hh
        self.stats["households_on_lots"] = len(on_lot)
        carved = {}
        for b in sorted(houses, key=lambda x: x["id"]):
            c = self.carve(b)
            if c is None:
                self.stats["refused_named"] += 1
            else:
                carved[b["id"]] = [b] + list(c)
        self.resolve(carved)
        self.carved_boxes = Grid(50.0)
        for bid, c in carved.items():
            fr, x0, x1, y0, y1 = c[1:6]
            pts = [to_world(fr, x, y) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
            self.carved_boxes.add({"kind": "lot", "pts": pts}, pts)
        self.select_rear(carved, on_lot)
        self.select_florists(carved)
        lots = []
        for bid in sorted(carved):
            b, *c = carved[bid]
            row = self.lay(b, on_lot.get(bid), c)
            if row:
                lots.append(row)
        lots.extend(self.sands_rows())
        lots.extend(self.institution_rows())
        lots.extend(self.store_rows(carved))
        lots.extend(self.rear_rows(lots))
        return lots

    # -- T-4643: the open ground behind the business blocks (tools/rear_yards_1871.py) --------
    def rear_rows(self, lots):
        """The ways worn across it (self.wear) and the rows of what stands on it, clear of every
        row above, which none of these change."""
        front = json.loads(RIVER_FRONT.read_text())
        buildings = list(self.buildings)
        for b in front["buildings"]:
            buildings.append(dict(b, pts=rect_pts(b["e"], b["n"], b["width_m"], b["depth_m"], b["bearing_deg"])))
        square = lambda p, w, d: rect_pts(p["e"], p["n"], w, d, p.get("heading_deg", 0))
        solids = list(self.named)
        solids += [square(p, 2.4, 2.4) for p in front["props"]["derricks"]]
        solids += [square(p, 3.2, 2.6) for p in front["props"]["freight"]]
        solids += [square(p, p.get("w", 3.4) + .6, p.get("d", 2.6) + .6) for p in front["props"]["yard"]]
        # the men at work on the river front, and the teams standing there and down the alleys
        for spot in json.loads(WORK_SPOTS.read_text())["work_spots"]:
            if spot["kind"] not in ("hoist_door", "gangplank"):
                team = spot["kind"] in ("team_yard", "wagon_bay")
                solids.append(square(spot, 2.6 if team else 1.2, 8 if team else 1.2))
        for stand in json.loads(PARKED.read_text())["scenes"]["1871"]:
            (e, n), t = stand["at_local_enu_m"], math.radians(stand["bearing_deg"])
            solids.append(rect_pts(e + 2.2 * math.sin(t), n + 2.2 * math.cos(t), 2.8, 9.4, stand["bearing_deg"]))
        solids += [seg_rect(a, b, width) for a, b, width in rail_runs()]
        solids += [[(t["e"] + x, t["n"] + y) for x, y in ((-.6, -.6), (.6, -.6), (.6, .6), (-.6, .6))] for t in self.ctx["trees"]]
        solids += [[(e + x, n + y) for x, y in ((-.6, -.6), (.6, -.6), (.6, .6), (-.6, .6))] for e, n in yard_trees()]
        for g in json.loads(LANDMARKS.read_text()).get("grounds", []):
            for poly in g.get("polys") or []:
                if isinstance(poly, dict) and poly.get("kind") != "dock" and len(poly["pts"]) >= 3:
                    solids.append([tuple(q[:2]) for q in poly["pts"]])
        solids += [[tuple(q) for q in d["pts"]] for d in self.ctx["walk_decks"]]
        ways = [seg_rect(w["a"], w["b"], w["width_m"]) for w in self.ctx["walk_surfaces"] if w["kind"] in ("road", "walk")]
        size = {ITEMS[k]: v for k, v in REAR_SIZE.items()}
        yards = rear_yards_1871.RearYards(buildings, solids, ways, lots, ITEMS, GROUNDS, size)
        rows, self.wear = yards.build(lambda p: int(min(ring_distance(self.rings, p), 9999)))
        self.stats.update({k: v for k, v in yards.stats.items()})
        self.stats["rear.rows"] = len(rows)
        return rows

    # -- T-4627: the lots behind the business district's stores --------------------------------
    def store_rows(self, carved):
        """The ground behind each store and business block of the business district, to the middle
        of its block: carved as a house lot is, then held clear of every house lot already laid
        and of the store lots laid before it, so no row above changes and nothing stands twice on
        one piece of ground."""
        rows = []
        taken = Grid(50.0)
        for b in sorted(self.buildings, key=lambda x: x["id"]):
            if b["district"] != STORE_DISTRICT or b["id"] in carved or b["id"].endswith("_yard"):
                continue
            attached = b.get("row") == "attached"
            if not (b["kit"] in STORE_KITS or (attached and b["kit"] in HOUSE_KITS)):
                continue
            if any(inside_poly((b["e"], b["n"]), g) for g in self.grounds_near(b)):
                continue
            c = self.carve(b)
            if c is None:
                self.stats["store_refused_named"] += 1
                continue
            fr, x0, x1, y0, y1, alley, obstacles = c
            if -b["depth_m"] / 2 - y0 < MIN_BACK_M:
                self.stats["store_no_back"] += 1
                continue
            # The lots already laid, each drawn in a hand's breadth (a fence on a shared line is
            # this lot's as much as its neighbour's, and stands).
            others = []
            for o in self.carved_boxes.near(b["e"], b["n"], REACH_M) + taken.near(b["e"], b["n"], REACH_M):
                q = o["pts"]
                cx, cy = sum(p[0] for p in q) / 4, sum(p[1] for p in q) / 4
                inset = []
                for p in q:
                    dx, dy = cx - p[0], cy - p[1]
                    k = min(.5, .3 / (math.hypot(dx, dy) or 1))
                    inset.append((p[0] + dx * k, p[1] + dy * k))
                others.append(([to_local(fr, p) for p in inset], "lot", None))
            row = self.lay(b, None, (fr, x0, x1, y0, y1, alley, obstacles + others), store=True)
            pts = [to_world(fr, x, y) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
            taken.add({"kind": "lot", "pts": pts}, pts)
            if row:
                rows.append(row)
        return rows

    # -- T-4167 (W8): hedges before the churches and institutions ---------------------------
    def institutions(self):
        """Churches, schools, colleges, hospitals and asylums: the scene's own structures by their
        function, and the generated landmarks drawn as churches."""
        out = []
        for sid in json.loads(SCENE.read_text()).get("structure_ids", []):
            p = SIDECARS / f"{sid}.json"
            if not p.exists():
                continue
            sc = json.loads(p.read_text())
            fn = ((sc.get("attributes") or {}).get("function") or {})
            fn = fn.get("value") if isinstance(fn, dict) else fn
            fp = sc.get("footprint") or {}
            poly = fp.get("polygon") if isinstance(fp, dict) else None
            if fn not in INSTITUTION_FUNCTIONS or not poly:
                continue
            pl = sc.get("placement") or {}
            th = math.radians(pl.get("rotation_deg", 0))
            c, s_ = math.cos(th), math.sin(th)
            e0, n0 = pl.get("local_e", 0), pl.get("local_n", 0)
            out.append((sid, fn, [(e0 + u * c + v * s_, n0 - u * s_ + v * c) for u, v in poly]))
        if LANDMARKS.exists():
            for l in json.loads(LANDMARKS.read_text()).get("landmarks", []):
                if l.get("kind") == "church" or l.get("wall_class") == "church":
                    pts = l["pts"] if not isinstance(l["pts"], str) else json.loads(l["pts"])
                    out.append((l["id"], "church", [tuple(map(float, q)) for q in pts]))
        return out

    def institution_rows(self):
        """A clipped hedge along each street front of a church or institution that stands back
        from the walk (a strip of ground at least INSTITUTION_GAP_M deep), with an opening on the
        front's middle; none in the business centre or along the river's working districts, where
        no picture shows a hedge (T-4158 found the core's church fronts bare)."""
        rows = []
        for sid, fn, P in sorted(self.institutions()):
            cx, cy = math.fsum(q[0] for q in P) / len(P), math.fsum(q[1] for q in P) / len(P)  # fsum: the same on 3.11 and 3.12+
            near = [b for b in self.bgrid.near(cx, cy, 80)]
            district = min(near, key=lambda b: math.hypot(b["e"] - cx, b["n"] - cy))["district"] if near else None
            if district in INSTITUTION_NO_HEDGE:
                self.stats["institution_hedge.district_none"] += 1
                continue
            fr = frame_of(cx, cy, 0.0)
            fences = []
            for k in range(len(P)):
                a, b = P[k], P[(k + 1) % len(P)]
                L = math.dist(a, b)
                if L < 4.0:
                    continue
                ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
                mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
                # the edge's outward normal (away from the footprint's centre)
                nx, ny = -uy, ux
                if (mx - cx) * nx + (my - cy) * ny < 0:
                    nx, ny = -nx, -ny
                best = None
                for w in self.wgrid.near(mx, my, 30):
                    wa, wb = w["a"], w["b"]
                    wl = math.dist(wa, wb)
                    if wl < 1:
                        continue
                    wx, wy = (wb[0] - wa[0]) / wl, (wb[1] - wa[1]) / wl
                    if abs(wx * ux + wy * uy) < math.cos(math.radians(12)):
                        continue
                    # the walk's centre line, measured out along the edge's normal
                    den = nx * (-wy) + ny * wx
                    t = ((mx - wa[0]) * (-wy) + (my - wa[1]) * wx)
                    if abs(den) < 1e-6:
                        continue
                    dist = -t / den
                    if dist <= 0 or dist > INSTITUTION_GAP_MAX_M + w["width_m"] / 2:
                        continue
                    along = (mx + nx * dist - wa[0]) * wx + (my + ny * dist - wa[1]) * wy
                    if not (-2 <= along <= wl + 2):
                        continue
                    if best is None or dist < best[0]:
                        best = (dist, w)
                if best is None:
                    continue
                dist, w = best
                gap = dist - w["width_m"] / 2
                if gap < INSTITUTION_GAP_M:
                    continue
                off = gap - HEDGE_INSET_M          # the hedge's line, this far out from the wall
                p0 = (a[0] + nx * off, a[1] + ny * off)
                p1 = (b[0] + nx * off, b[1] + ny * off)
                runs = self.clear_runs(p0, p1, sid)
                gate_t = L / 2 if L > 8 else None
                for t0, t1 in runs:
                    pieces = [(t0, t1)]
                    if gate_t is not None and t0 < gate_t < t1:
                        pieces = [(t0, gate_t - INSTITUTION_GATE_M / 2), (gate_t + INSTITUTION_GATE_M / 2, t1)]
                    for q0, q1 in pieces:
                        if q1 - q0 < 1.5:
                            continue
                        x0, y0 = to_local(fr, (p0[0] + ux * q0, p0[1] + uy * q0))
                        x1, y1 = to_local(fr, (p0[0] + ux * q1, p0[1] + uy * q1))
                        fences += [FENCES["hedge"], dm(x0), dm(y0), dm(x1), dm(y1)]
                        self.stats["institution_hedge.m"] += q1 - q0
            if fences:
                self.stats["institution_hedge.places"] += 1
                self.stats[f"institution_hedge.{fn}"] += 1
                rows.append([f"hedge_{sid}", round(cx, 2), round(cy, 2), 0.0, CLASSES.index("genteel"),
                             COMMUNITIES.index("Other"), 0, int(min(ring_distance(self.rings, (cx, cy)), 9999)),
                             fences, [], []])
        return rows

    def clear_runs(self, p0, p1, own):
        """The stretches of the line p0-p1 (as distances along it) that stand clear of every
        building, other structure, carriageway, track, tree and house lot."""
        L = math.dist(p0, p1)
        ux, uy = (p1[0] - p0[0]) / L, (p1[1] - p0[1]) / L
        ok = []
        steps = max(2, int(L / .5))
        for k in range(steps + 1):
            t = .3 + (L - .6) * k / steps
            q = (p0[0] + ux * t, p0[1] + uy * t)
            free = True
            for b in self.bgrid.near(q[0], q[1], 30):
                if inside_poly(q, b["pts"]):
                    free = False
                    break
            if free:
                for o in self.ogrid.near(q[0], q[1], 30):
                    if o["kind"] in ("walk",):
                        continue
                    if inside_poly(q, o["pts"]):
                        free = False
                        break
            if free:
                for o in self.carved_boxes.near(q[0], q[1], 60):
                    if inside_poly(q, o["pts"]):
                        free = False
                        break
            ok.append((t, free))
        runs, start = [], None
        for t, free in ok:
            if free and start is None:
                start = t
            if not free and start is not None:
                runs.append((start, t - .3))
                start = None
        if start is not None:
            runs.append((start, ok[-1][0]))
        return [(a, b) for a, b in runs if b - a >= 1.5]

    # -- T-4007: who lives behind, and where the glass stands --------------------------------
    def select_rear(self, carved, on_lot):
        """Which lots carry a house behind the house: in the shanty zones the accounts name, a
        shanty on a share of the lots; elsewhere a rear cottage on the share of each district's lots
        Edwards's rear entries give, drawn first from the working lots that have the room."""
        by_district = collections.defaultdict(list)
        n_district = collections.Counter()
        by_zone, n_zone = collections.defaultdict(list), collections.Counter()
        for bid in sorted(carved):
            b, fr, x0, x1, y0, y1, alley, obs = carved[bid]
            dist = b["district"]
            n_district[dist] += 1
            if dist == "central_business":
                continue
            back, width = -b["depth_m"] / 2 - y0, x1 - x0
            cls = self.local_mix(b, on_lot.get(bid))[0]
            zone = None
            for z in SHANTY_ZONES:
                bx0, by0, bx1, by1 = z["box"]
                if bx0 <= b["e"] <= bx1 and by0 <= b["n"] <= by1 and division_of(self.rivers, b["e"], b["n"]) == z["division"]:
                    zone = z
                    break
            if zone:
                n_zone[zone["id"]] += 1
                if back >= 3.7 + .9 + REAR_CLEAR_M + .3 and width >= 5.9:
                    by_zone[zone["id"]].append((h01(bid, "shantyzone") / REAR_CLASS[cls], bid))
                continue
            fits = (back >= 5.5 + .9 + REAR_CLEAR_M + .4 and width >= 8.3) or (back >= 7.3 + .9 + REAR_CLEAR_M + .4 and width >= 6.5)
            if fits and cls in REAR_CLASS:
                by_district[dist].append((h01(bid, "rear") / REAR_CLASS[cls], bid))
        def take(kind, cands, target):
            """The first `target` candidates, in their drawn order, whose lot really holds the house:
            each is tried by laying its lot aside (the trial's counts are thrown away)."""
            got = 0
            for _, bid in sorted(cands):
                if got >= target:
                    break
                self.rear_kind[bid] = kind
                keep = self.stats
                self.stats = collections.Counter()
                b, *c = carved[bid]
                self.lay(b, on_lot.get(bid), c)
                ok = self.stats["item." + kind] > 0
                self.stats = keep
                if ok:
                    got += 1
                else:
                    del self.rear_kind[bid]
            return got
        for z in SHANTY_ZONES:
            target = round(z["share"] * n_zone[z["id"]])
            self.stats["shanty_zone_lots." + z["id"]] = n_zone[z["id"]]
            self.stats["shanty_target." + z["id"]] = target
            self.stats["shanty_placed." + z["id"]] = take("shanty", by_zone[z["id"]], target)
        for dist, cands in sorted(by_district.items()):
            r = REAR_ENTRY_RATE.get(dist, REAR_ENTRY_RATE["outer_settlement"])
            share = r * FAMILIES_PER_DWELLING / (1 - r)
            target = round(share * n_district[dist])
            self.stats["rear_target." + dist] = target
            self.stats["rear_eligible." + dist] = len(cands)
            self.stats["rear_placed." + dist] = take("rear_cottage", cands, target)

    def select_florists(self, carved):
        """The two Cottage Grove florists: the house lot with room nearest the place the avenue's
        numbering puts each (COTTAGE_GROVE, reconstructed)."""
        segs = [(s["a"], s["b"]) for s in self.ctx.get("streets", []) if s.get("name") == COTTAGE_GROVE["street"]]
        if not segs:
            return
        def off(p):
            best = 1e9
            for a, c in segs:
                dx, dy = c[0] - a[0], c[1] - a[1]
                L2 = dx * dx + dy * dy or 1e-9
                t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2))
                best = min(best, math.dist(p, (a[0] + dx * t, a[1] + dy * t)))
            return best
        cands = []
        for bid in sorted(carved):
            b, fr, x0, x1, y0, y1, alley, obs = carved[bid]
            if b["kit"] not in HOUSE_KITS or bid in self.rear_kind:
                continue
            if -b["depth_m"] / 2 - y0 >= 15.5 and x1 - x0 >= 11 and off((b["e"], b["n"])) < 40:
                cands.append(b)
        taken = set()
        for f in FLORISTS:
            n_at = COTTAGE_GROVE["first_n"] + (COTTAGE_GROVE["last_n"] - COTTAGE_GROVE["first_n"]) * f["number"] / COTTAGE_GROVE["last_number"]
            pool = [b for b in cands if b["id"] not in taken]
            if not pool:
                continue
            b = min(pool, key=lambda x: (abs(x["n"] - n_at), x["id"]))
            taken.add(b["id"])
            self.florist_lots[b["id"]] = f
            self.stats["florist_lots"] += 1

    def sands_rows(self):
        """The Sands' shanties: rows of their own, on the beach's sand back from the water, off its
        lanes, clear of every building, structure and street, gathered in a few clusters."""
        lm = json.loads(LANDMARKS.read_text()) if LANDMARKS.exists() else {}
        g = next((g for g in lm.get("grounds", []) if g.get("id") == SANDS_ID), None)
        if not g:
            return []
        polys = g.get("polys")
        if isinstance(polys, str):
            polys = json.loads(polys)
        poly = polys[0]["pts"] if isinstance(polys[0], dict) else polys[0]
        poly = [tuple(map(float, q)) for q in poly]
        lanes = g.get("lanes") or []
        shore = [tuple(q) for q in json.loads(PLAN.read_text()).get("shoreline", [])]
        def seg_d(p, a, c):
            dx, dy = c[0] - a[0], c[1] - a[1]
            L2 = dx * dx + dy * dy or 1e-9
            t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2))
            return math.dist(p, (a[0] + dx * t, a[1] + dy * t))
        ex0, ey0, ex1, ey1 = aabb(poly)
        cands = []
        STEP = 6.0
        for i in range(int((ex1 - ex0) / STEP) + 1):
            for j in range(int((ey1 - ey0) / STEP) + 1):
                p = (round(ex0 + i * STEP, 1), round(ey0 + j * STEP, 1))
                if not inside_poly(p, poly):
                    continue
                if min((seg_d(p, a, c) for a, c in zip(shore, shore[1:])), default=1e9) < SANDS_SHORE_M:
                    continue
                if any(seg_d(p, (l[0], l[1]), (l[2], l[3])) < l[4] / 2 + 3.5 for l in lanes):
                    continue
                fr = frame_of(p[0], p[1], 0)
                hit = False
                for o in self.bgrid.near(p[0], p[1], 30) + self.ogrid.near(p[0], p[1], 30) + self.carved_boxes.near(p[0], p[1], 30):
                    if o.get("kind") == "tree":
                        continue
                    if poly_overlaps_box([to_local(fr, q) for q in o["pts"]], -4.0, -4.0, 4.0, 4.0):
                        hit = True
                        break
                if not hit:
                    cands.append(p)
        if not cands:
            return []
        centres = []
        for p in sorted(cands, key=lambda q: h01("sands-centre", q[0], q[1])):
            if all(math.dist(p, c) > 140 for c in centres):
                centres.append(p)
            if len(centres) >= 5:
                break
        ranked = sorted(cands, key=lambda q: min(math.dist(q, c) for c in centres) + 18 * h01("sands", q[0], q[1]))
        chosen = []
        for p in ranked:
            if all(math.dist(p, q) >= 8.5 for q in chosen):
                chosen.append(p)
            if len(chosen) >= SANDS_SHANTIES:
                break
        rows = []
        for k, p in enumerate(sorted(chosen)):
            lid = f"sands_shanty_{k:02d}"
            # off the sampling grid: each shanty set down a little askew of its neighbours
            p = (round(p[0] + (h01(lid, "je") - .5) * 3.0, 2), round(p[1] + (h01(lid, "jn") - .5) * 3.0, 2))
            bearing = round(90 * int(h01(lid, "face") * 4) + (h01(lid, "skew") - .5) * 24, 2)
            items = [ITEMS["shanty"], 0, 0, 0, int(h01(lid, "v") * 4)]
            self.stats["item.shanty"] += 1
            self.stats["sands_shanties"] += 1
            grounds = [GROUNDS["worn"], 0, dm(1.2), dm(6.5), dm(4.5)]
            if h01(lid, "pile") < .55:
                items += [ITEMS["woodpile"], dm(3.4), dm(-.4), 6, dm(1.8)]
                self.stats["item.woodpile"] += 1
            if h01(lid, "line") < .35:
                items += [ITEMS["clothes_line"], 0, dm(3.6), 0, dm(4.0)]
                self.stats["item.clothes_line"] += 1
            rows.append([lid, p[0], p[1], bearing, CLASSES.index("labour"), COMMUNITIES.index("Other"), 0,
                         int(min(ring_distance(self.rings, p), 9999)), [], items, grounds])
        return rows

    def resolve(self, carved):
        """No lot runs into another: where two overlap, the cheaper trim of either's back or
        side is taken, never past its own house."""
        g = Grid(50.0)
        def world(c):
            fr, x0, x1, y0, y1 = c[1:6]
            return [to_world(fr, x, y) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
        for bid, c in carved.items():
            g.add(bid, world(c))
        def trims(c, other_pts):
            b, fr, x0, x1, y0, y1 = c[:6]
            hw, hd = b["width_m"] / 2, b["depth_m"] / 2
            loc = [to_local(fr, p) for p in other_pts]
            if not poly_overlaps_box(loc, x0, y0, x1, y1, -.05):
                return None
            ox0, oy0, ox1, oy1 = aabb(loc)
            out = []
            if oy1 <= -hd - .1:            # the other lot lies behind the house: bring the back in
                out.append(((x1 - x0) * (oy1 - y0), "y0", oy1))
            if ox1 <= -hw - .05:
                out.append(((ox1 - x0) * (y1 - y0), "x0", ox1))
            if ox0 >= hw + .05:
                out.append(((x1 - ox0) * (y1 - y0), "x1", ox0))
            if not out and oy1 < y1 and oy1 > -hd - .1 and (ox1 <= hw or ox0 >= -hw):
                pass
            return out
        for _ in range(2):
            for bid in sorted(carved):
                c = carved[bid]
                for oid in g.near(c[0]["e"], c[0]["n"], 80):
                    if oid == bid or oid not in carved:
                        continue
                    o = carved[oid]
                    mine = trims(c, world(o))
                    if mine is None:
                        continue
                    theirs = trims(o, world(c)) or []
                    best = min([(a, 0, k, v) for a, k, v in mine] + [(a, 1, k, v) for a, k, v in theirs], default=None)
                    if best is None:
                        continue
                    _, who, k, v = best
                    tgt = c if who == 0 else o
                    idx = {"x0": 2, "x1": 3, "y0": 4}[k]
                    tgt[idx] = v
                    if k == "y0":
                        tgt[6] = False       # no alley where the lot was cut short
        self.stats["lots_carved"] = len(carved)

    def grounds_near(self, b):
        e, n = b["e"], b["n"]
        return [polygon for polygon, ((x0, y0), (x1, y1)) in self.ground_grid.near(e, n, 0)
                if x0 <= e <= x1 and y0 <= n <= y1]


def load_sources(ids):
    out = {}
    for sid in ids:
        rec = json.loads((SOURCES / f"{sid}.json").read_text())
        out[sid] = {k: rec[k] for k in ("title", "citation", "url", "rights_status") if k in rec}
    return out


def generate():
    L = Lots()
    lots = L.build()
    digest = hashlib.sha256()
    for p in (CONTEXT, RINGS, LANDMARKS, INSIDE, SCENE, PLAN, RIVER_FRONT, WORK_SPOTS) + ((TREES,) if TREES.exists() else ()) + tuple(
            x for x in (RAILWAY, HORSE_RAILS) if x.exists()):
        digest.update(p.read_bytes())
    doc = {
        "_doc": (__doc__ or "").strip().split("\n\n")[0],
        "kind": "chicago4d_lots_1871_v1",
        "scene": "1871",
        "target_date": "1871-10-08",
        "ticket": TICKET,
        "liberty": LIBERTY,
        "revised_by": TICKET_4007,
        "liberties": [LIBERTY, LIBERTY_4007, LIBERTY_4167, LIBERTY_4627, LIBERTY_4643],
        "evidence_4007": {
            "rear_entry_rate": REAR_ENTRY_RATE,
            "rear_entry_rate_basis": ("Edwards 1871: 1,672 'r. rear' of 56,017 residence entries (2.98 %); 27,600 resolved "
                                      "to a drawn street and shared among the districts of the houses along it"),
            "families_per_dwelling": round(FAMILIES_PER_DWELLING, 4),
            "families_per_dwelling_basis": "census of 1870, vol. I, Table XXI (p. 598): Chicago 59,497 families, 44,620 dwellings",
            "rear_lot_share": "r * families_per_dwelling / (1 - r), weighted by class " + json.dumps(REAR_CLASS),
            "shanty_zones": SHANTY_ZONES,
            "sands_shanties": SANDS_SHANTIES,
            "privy_basis": ("Rauch's 1873 report to the Board of Health: of 14,678 acres east of Western Avenue only 4,372 were "
                            "drained; so a privy vault behind nearly every house, fewer on the fine (sewered) lots"),
            "florists": FLORISTS,
            "florist_numbering": COTTAGE_GROVE,
        },
        "generated_by": "tools/lay_1871_lots.py",
        "grade": "reconstructed",
        "inputs_sha256": digest.hexdigest(),
        "sources": load_sources(SOURCE_IDS),
        "units": "lot frame: x to the house's right as the street sees it, y out of its front, decimetres",
        "row": ["building", "e", "n", "bearing_deg", "class", "community", "household", "ring_m", "fences", "items", "grounds"],
        "fences_row": ["type", "x0", "y0", "x1", "y1"],
        "items_row": ["kind", "x", "y", "yaw_15deg", "variant"],
        "grounds_row": ["kind", "x", "y", "w", "l"],
        "wear_row": ["kind", "width_dm", "e0_dm", "n0_dm", "e1_dm", "n1_dm", "..."],
        "wear_kinds": rear_yards_1871.WEAR,
        "classes": list(CLASSES),
        "communities": list(COMMUNITIES),
        "fence_types": FENCES,
        "front_flag": FRONT_FLAG,
        "item_kinds": ITEMS,
        "ground_kinds": GROUNDS,
        "kind_notes": KIND_NOTES,
        "card": {
            "title": "A house lot, 1871",
            "grade": "reconstructed",
            "says": ("No source records what stood on this lot. Its fences, yard, outbuildings, garden and the "
                     "alley behind it are drawn from what the period's pictures and accounts show of the city's "
                     "lots (the O'Leary cottages and barn on DeKoven Street; Ruger's 1868 view), chosen for the "
                     "neighbourhood, the house and the households living about it. A house at the back of a lot "
                     "stands at the rate Edwards's 1871 directory prints 'rear' addresses in its district; "
                     "shanties stand where the fire's accounts put them."),
        },
        "statistics": {k: (round(v, 1) if isinstance(v, float) else v) for k, v in sorted(L.stats.items())},
        "wear": L.wear,
        "lots": lots,
    }
    text = json.dumps(doc, separators=(",", ":"), ensure_ascii=False) + "\n"
    return text, L.stats


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--stats", action="store_true")
    a = ap.parse_args()
    text, stats = generate()
    if a.stats:
        for k, v in sorted(stats.items()):
            print(f"{k:28} {v:.1f}" if isinstance(v, float) else f"{k:28} {v}")
    if a.check:
        if not OUT.exists() or OUT.read_text() != text:
            print(f"{OUT.relative_to(ROOT)} is stale: run python3 tools/lay_1871_lots.py", file=sys.stderr)
            return 1
        print(f"1871 lots: {stats['lots']} lots re-derived, {OUT.relative_to(ROOT)} current")
        return 0
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(text)
    print(f"1871 lots: {stats['lots']} lots written to {OUT.relative_to(ROOT)} ({len(text) / 1e6:.2f} MB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
