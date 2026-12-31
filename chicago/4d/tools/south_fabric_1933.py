"""T-4400. The South Side as a built city: lots, alleys, yards and shops.

The 1926 USGS ink (fair_mainland_1933.py) says where ground was built, not
how. This pass lays the Chicago block back over it: 25 ft lots facing the
avenues, a 16 ft alley down the middle of each long block, and the period
house, flat and shop types on those lots. See
docs/RESEARCH/worlds-fairs/1933/SOUTH-FABRIC.md for the evidence and the
reconstructed choices (liberty L-1933-south-fabric).

Inputs are the street batch already compiled, the protected ground from
compile_mainland, the USGS ink raster and the landmark reservations in
data/traces/century_progress_1933/south_landmark_sites.json. Everything
else is seeded from position, so a rebuild reproduces the same city.
"""
from math import atan2, cos, degrees, radians, sin
from pathlib import Path
import json

from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon, box
from shapely.affinity import affine_transform, translate
from shapely.ops import nearest_points, polygonize, unary_union
from shapely.prepared import prep

TRACE = Path(__file__).resolve().parents[1] / "data/traces/century_progress_1933"
LANDMARKS = TRACE / "south_landmark_sites.json"
SOURCES = [
    "usgs_jackson_park_quadrangle_1929",
    "ilhap_cook_1938_bwq_8_55",
    "city_chicago_building_footprints_south_side_sample",
    "chicago_landmarks_motor_row_district",
    "nrhp_black_metropolis_thematic_1986",
]
LOT = 7.62            # 25 ft, the standard Chicago city lot
ALLEY = 4.88          # 16 ft
WALK = 10.5 / 2 + 1.9  # carriageway half-width plus the public walk
FRONT = WALK + .45    # shop fronts stand just behind the walk
STOREY = 3.25
# T-4596. The sidewalk space of a residential street. The 1905 municipal code
# (chicago_revised_municipal_code_1905) gives 14 ft from the kerb to the lot line on a
# 66-foot street (sec. 2072), lays the walk one foot from the lot line (sec. 2062) and
# leaves the rest for a grass plat (sec. 2077). The walk's 6 ft is one of the widths the
# code lists; that these streets were built to the default is the reconstruction.
SPACE = 4.27                      # 14 ft, kerb to lot line
PLAT = SPACE - .30 - 1.83         # the grass plat, from the kerb
PARK = SPACE - 1.9                # the lot line, back from the model's kerbside walk
PARK_WALK = PARK - .30            # the far edge of the walk, back from that edge
PALETTE = {
    "brick": ["#9c5b47", "#874c3c", "#a8674b", "#c4ad86", "#7d4436"],
    "stone": ["#b8ae95", "#8c7462", "#a09a8a"],
    "frame": ["#e3ddcc", "#d6caa5", "#a8a79a", "#8e8b68", "#c9c3b0"],
}


def h(*xs):
    """A stable hash in [0, 1)."""
    v = 0
    for x in xs:
        v = (v * 1000003 + int(round(x * 97))) & 0xFFFFFFFF
    v ^= v >> 13
    v = (v * 0x5bd1e995) & 0xFFFFFFFF
    v ^= v >> 15
    return (v % 100003) / 100003


# T-4437. Frontages a cited Sanborn sheet shows built up lot by lot: no lot on them is left
# vacant by the seeded draw, and none is a frame house. Sanborn 1912 vol. 4 sheet 118
# (sanborn_1912_chicago_v4_sheet_118): Forest (Giles) Avenue from about 3550 to 37th Street
# "lined with two- and three-storey brick flats and row houses". Everywhere else the vacant
# share stays the reconstruction's (SOUTH-FABRIC.md; liberty L-1933-south-fabric).
LINED = [("South Giles Avenue", -6585.0, -6290.0)]   # 3550 S. (about n -6290) to 37th (n -6585)


def lined(name, p):
    return any(name == street and lo <= p[1] <= hi for street, lo, hi in LINED)


def commercial(name, n, e):
    """Kevin's main streets, read against the period sources (SOUTH-FABRIC.md)."""
    name = (name or "").lower()
    if "state" in name or "cottage grove" in name:
        return "shops"
    if any(k in name for k in ("31st", "35th", "cermak", "22nd")):
        return "shops"
    if "michigan" in name:
        # Motor Row ran from 14th to 24th. Mixed farther south.
        return "motor" if n > -4350 else "corner"
    if "indiana" in name:
        return "corner"
    return None


def corners(e, n, w, d, bearing):
    t = radians(bearing)
    u = (sin(t), cos(t))
    v = (u[1], -u[0])
    return [(e + su*u[0]*d/2 + sv*v[0]*w/2, n + su*u[1]*d/2 + sv*v[1]*w/2)
            for su, sv in ((1, 1), (1, -1), (-1, -1), (-1, 1))]


class Frame:
    """Block coordinates: u along the long side, v across it."""
    def __init__(self, rect):
        pts = list(rect.exterior.coords)[:4]
        sides = [(pts[i], pts[(i+1) % 4]) for i in range(4)]
        (a, b) = max(sides, key=lambda s: (s[1][0]-s[0][0])**2 + (s[1][1]-s[0][1])**2)
        length = ((b[0]-a[0])**2 + (b[1]-a[1])**2) ** .5
        self.a = ((b[0]-a[0])/length, (b[1]-a[1])/length)
        self.b = (-self.a[1], self.a[0])
        c = rect.centroid
        self.o = (c.x, c.y)
        others = [s for s in sides if s != (a, b)]
        width = min(((s[1][0]-s[0][0])**2 + (s[1][1]-s[0][1])**2) ** .5 for s in others)
        self.L, self.W = length, width

    def local(self, poly):
        a, b, (ox, oy) = self.a, self.b, self.o
        return affine_transform(poly, [a[0], a[1], b[0], b[1], -(ox*a[0] + oy*a[1]), -(ox*b[0] + oy*b[1])])

    def edge(self, zone_uv, axis, sign, lo, hi):
        """How far the lot zone reaches toward a street over [lo, hi] on the other axis."""
        big = 1e4
        strip = box(lo, -big, hi, big) if axis == "v" else box(-big, lo, big, hi)
        part = zone_uv.intersection(strip)
        if part.is_empty:
            return None
        u0, v0, u1, v1 = part.bounds
        # The nearest point of the street edge over the strip, so a skewed
        # street never runs into the front wall.
        if axis == "v":
            return min(v1, min_reach(part, "v", sign, lo, hi)) if sign > 0 else max(v0, min_reach(part, "v", sign, lo, hi))
        return min(u1, min_reach(part, "u", sign, lo, hi)) if sign > 0 else max(u0, min_reach(part, "u", sign, lo, hi))

    def p(self, u, v):
        return (self.o[0] + u*self.a[0] + v*self.b[0], self.o[1] + u*self.a[1] + v*self.b[1])

    def bearing(self, along_u):
        d = self.a if along_u else self.b
        return round(degrees(atan2(d[0], d[1])) % 360, 2)


def iter_coords(geom):
    for g in getattr(geom, "geoms", [geom]):
        if g.geom_type == "Polygon":
            yield from g.exterior.coords


def min_reach(part, axis, sign, lo, hi):
    """The zone edge facing `sign` along axis, at its least reach over [lo, hi]."""
    big = 1e4
    out = []
    for t in (lo + .05, (lo + hi)/2, hi - .05):
        ray = LineString([(t, -big), (t, big)]) if axis == "v" else LineString([(-big, t), (big, t)])
        cut = ray.intersection(part)
        if cut.is_empty:
            continue
        b = cut.bounds
        out.append((b[3] if sign > 0 else b[1]) if axis == "v" else (b[2] if sign > 0 else b[0]))
    if not out:
        return sign*big
    return min(out) if sign > 0 else max(out)


def nearest_name(tree, rows, point):
    i = tree.nearest(Point(point))
    return rows[i][5], tree.geometries[i].distance(Point(point))


def build(context, masses, protected, ink, project, rail_edge):
    x0, y0, scale = project
    streets = next(b for b in context["batches"] if b["id"] == "streets")
    rows = [r for r in streets["rows"]]
    lines = [LineString((r[:2], r[2:4])) for r in rows]
    tree = STRtree(lines)
    landmarks = json.loads(LANDMARKS.read_text())["sites"] if LANDMARKS.is_file() else []
    # A site with a traced outline (pts) reserves that outline; else its box.
    reserved = unary_union([Polygon(s.get("pts") or corners(s["e"], s["n"], s["w"], s["d"], s["bearing_deg"])).buffer(2.5)
                            for s in landmarks]) if landmarks else Polygon()
    blocked = unary_union([protected, reserved])
    hard = prep(blocked)

    def inked(poly):
        left, low, right, high = poly.bounds
        xs = range(max(0, round((left-x0)/scale)), round((right-x0)/scale)+1)
        ys = range(max(0, round((y0-high)/scale)), round((y0-low)/scale)+1)
        cells = [(x, y) for y in ys for x in xs
                 if poly.contains(Point(x0+x*scale, y0-y*scale))]
        if not cells:
            return 0.
        return sum(1 for x, y in cells if ink[y, x]) / len(cells)

    def west_of_rail(e, n):
        y = round((y0-n)/scale)
        return 0 <= y < len(rail_edge) and e < x0 + scale*rail_edge[y] - 25

    # T-4573: the blocks east to the railway and the wide ones round Cottage Grove at 35th
    # are laid out too (they were left as survey boxes on open ground). A face wider than
    # about a block and a half is cut into block-wide strips with a cinder lane between.
    faces, whole, lanes = [], [], []
    for face in polygonize(unary_union(lines)):
        c = face.centroid
        if not (2500 < face.area < 120000 and 805 < c.x and -7100 < c.y < -1990):
            continue
        if not west_of_rail(c.x, c.y):
            continue
        whole.append(face)
        parts, cuts = split_wide(face)
        faces.extend(parts)
        lanes.extend(cuts)

    # Keep evidence that is more than generic ink: Sanborn outlines, the
    # State Street study west of 1105 and the larger loft and works masses.
    plans = [Polygon(corners(m["e"], m["n"], m["w"], m["d"], m["bearing_deg"])) for m in masses]
    zones = [f.buffer(-WALK, join_style="mitre") for f in faces]
    zone_tree = STRtree([z if not z.is_empty else f for z, f in zip(zones, faces)])
    refill = set()
    for i, (m, plan) in enumerate(zip(masses, plans)):
        if "sheet" in m or m["e"] < 1105 or m["w"]*m["d"] >= 450:
            continue
        if m["n"] > -3760 and m["e"] > 1150:
            continue  # Prairie Avenue district keeps its curated open ground
        if len(zone_tree.query(plan.centroid, predicate="within")):
            refill.add(i)
    kept = [dict(m) for i, m in enumerate(masses) if i not in refill]
    fabric_aprons = []
    kept_plans = [p for i, p in enumerate(plans) if i not in refill]
    # Bring the kept loft and works volumes on the shop streets forward to
    # the lot line, as Motor Row's showrooms and the State Street blocks stood.
    snapped = 0
    kept_tree = STRtree(kept_plans)
    for face, zone in zip(faces, zones):
        if zone.is_empty or zone.geom_type != "Polygon":
            continue
        fr = Frame(zone.minimum_rotated_rectangle)
        if fr.W < 24 or fr.L < 40:
            continue
        zuv = fr.local(zone)
        for key, (u, v), axis, sign in (("+v", (0, fr.W/2+WALK), "v", 1), ("-v", (0, -fr.W/2-WALK), "v", -1),
                                        ("+u", (fr.L/2+WALK, 0), "u", 1), ("-u", (-fr.L/2-WALK, 0), "u", -1)):
            name, dist = nearest_name(tree, rows, fr.p(u, v))
            if dist > 9 or commercial(name, fr.o[1], fr.o[0]) not in ("shops", "motor"):
                continue
            for i in kept_tree.query(zone, predicate="intersects"):
                m = kept[i]
                if "sheet" in m or m["e"] < 1105 or m.get("snapped"):
                    continue
                b = fr.local(kept_plans[i]).bounds
                lo, hi = (b[0], b[2]) if axis == "v" else (b[1], b[3])
                near = b[3] if (axis, sign) == ("v", 1) else b[1] if axis == "v" else b[2] if sign > 0 else b[0]
                reach = fr.edge(zuv, axis, sign, lo, hi)
                if reach is None:
                    continue
                gap = (reach - near)*sign
                if not 1.0 < gap < 14:
                    continue
                shift = (gap - .45)*sign
                de, dn = (fr.b if axis == "v" else fr.a)
                moved = translate(kept_plans[i], de*shift, dn*shift)
                if hard.intersects(moved) or any(j != i for j in kept_tree.query(moved, predicate="intersects")):
                    continue
                m["e"], m["n"] = round(m["e"] + de*shift, 2), round(m["n"] + dn*shift, 2)
                m["snapped"] = 1
                kept_plans[i] = moved
                snapped += 1
                fabric_aprons.append(apron(fr, *((lo, near + shift + .3*sign, hi, sign, "v") if axis == "v"
                                                  else (near + shift + .3*sign, lo, hi, sign, "u"))))
    kept_tree = STRtree(kept_plans)

    added = []
    fabric = {"alleys": [], "porches": [], "sheds": [], "fences": [], "aprons": fabric_aprons,
              "vacant": [], "yards": [], "parkway": [], "counts": {}}
    for lane in lanes:
        piece = lane.difference(blocked.intersection(lane.buffer(30)).buffer(ALLEY/2 + .3)) \
            if hard.intersects(lane.buffer(ALLEY/2)) else lane
        for part in getattr(piece, "geoms", [piece]):
            if part.geom_type == "LineString" and part.length > 20:
                (pa, pb) = part.coords[0], part.coords[-1]
                fabric["alleys"].append([round(pa[0], 2), round(pa[1], 2), round(pb[0], 2), round(pb[1], 2)])
    trees = []

    def free(poly):
        if hard.intersects(poly) or len(kept_tree.query(poly, predicate="intersects")):
            return False
        return not any(poly.intersects(p) for p in placed_near(poly))

    grid = {}

    def placed_near(poly):
        e, n = poly.centroid.x, poly.centroid.y
        k = (int(e // 60), int(n // 60))
        out = []
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                out.extend(grid.get((k[0]+dx, k[1]+dy), ()))
        return out

    def place(m, poly):
        k = (int(poly.centroid.x // 60), int(poly.centroid.y // 60))
        grid.setdefault(k, []).append(poly)
        added.append(m)

    def mass(fr, u, v, w_u, d_v, height, color, style, along_u, flip=False, **extra):
        """A box centred at (u, v); w_u along u, d_v along v."""
        e, n = fr.p(u, v)
        # d runs along the lot frontage for rows and shops (along_u), else across.
        if along_u:
            w, d, bearing = d_v, w_u, fr.bearing(True)
        else:
            w, d, bearing = w_u, d_v, fr.bearing(False)
        # T-4596: every kit is turned so that its front is the same face of its box (FRONT
        # below): a half turn leaves the plan as it was. The box's +x is -v of the block
        # for along_u and +u otherwise, and its -z is +v otherwise.
        if flip:
            bearing = round((bearing + 180) % 360, 2)
        poly = Polygon(corners(e, n, w, d, bearing))
        if not free(poly):
            return None
        m = dict(e=round(e, 2), n=round(n, 2), w=round(w, 2), d=round(d, 2), bearing_deg=bearing,
                 height_m=round(height, 2), color=color, style=style, kit=1, **extra)
        place(m, poly)
        return m

    stats = {"lots": 0, "built": 0, "vacant": 0, "shops": 0}
    for face, zone in zip(faces, zones):
        if zone.is_empty or zone.geom_type != "Polygon":
            continue
        fr = Frame(zone.minimum_rotated_rectangle)
        if fr.W < 24 or fr.L < 40:
            continue
        L, W = fr.L, fr.W
        zuv = fr.local(zone)
        residential_ok = not (fr.o[1] > -3760 and fr.o[0] > 1150)
        # Which street faces each side of the block.
        sides = {}
        for key, (u, v) in {"+v": (0, W/2+WALK), "-v": (0, -W/2-WALK),
                            "+u": (L/2+WALK, 0), "-u": (-L/2-WALK, 0)}.items():
            name, dist = nearest_name(tree, rows, fr.p(u, v))
            sides[key] = (name, dist < 9)
        alley = W >= 46 and L >= 70
        depth = (W - ALLEY)/2 if alley else W/2
        if alley:
            a0, a1 = fr.p(-L/2 + .3, 0), fr.p(L/2 - .3, 0)
            line = LineString((a0, a1))
            piece = line
            if hard.intersects(line.buffer(ALLEY/2)):
                piece = line.difference(blocked.intersection(line.buffer(30)).buffer(ALLEY/2 + .3))
            for part in getattr(piece, "geoms", [piece]):
                if part.geom_type == "LineString" and part.length > 20:
                    (pa, pb) = part.coords[0], part.coords[-1]
                    fabric["alleys"].append([round(pa[0], 2), round(pa[1], 2),
                                             round(pb[0], 2), round(pb[1], 2)])
        # Commercial bands across the block ends.
        end_band = {}
        for key, sign in (("+u", 1), ("-u", -1)):
            name, ok = sides[key]
            kind = commercial(name, fr.o[1], fr.o[0]) if ok else None
            if kind in ("shops", "motor"):
                band = min(22., L/2 - 10)
                end_band[sign] = band
                v = -W/2
                while v < W/2 - 2*LOT + .1:
                    if alley and -ALLEY/2 - 2*LOT < v < ALLEY/2:
                        v = ALLEY/2 + .1
                        continue
                    k = 2 + int(h(fr.o[0], v, sign) * 2)
                    span = min(k*LOT, W/2 - v) if v >= 0 or not alley else min(k*LOT, -ALLEY/2 - v)
                    if span < LOT*1.5:
                        v += LOT
                        continue
                    stats["lots"] += 1
                    ue = fr.edge(zuv, "u", sign, v, v + span)
                    if ue is not None and h(v, fr.o[1], 7) < .9:
                        hgt = shop_height(fr.o, v, kind)
                        m = mass(fr, ue - sign*(.45 + band/2), v + span/2, band, span - .25,
                                 hgt, shop_color(fr.o, v), 2, False, flip=sign < 0, frontage=name)
                        if m:
                            stats["shops"] += 1
                            fabric["aprons"].append(apron(fr, ue + sign*.3, v, v + span, sign, "u"))
                    v += span
            else:
                end_band[sign] = 0.
        # Lots along both long sides.
        for vs in (1, -1):
            name, ok = sides["+v" if vs > 0 else "-v"]
            kind = commercial(name, fr.o[1], fr.o[0]) if ok else None
            u = -L/2 + end_band[-1] + (.3 if end_band[-1] else 0)
            stop = L/2 - end_band[1] - (.3 if end_band[1] else 0)
            run, lined_lots = [], set()
            park, cells = {}, []      # T-4596: the lots whose walk stands behind a grass plat
            while u + LOT <= stop + .01:
                lot_u = u + LOT/2
                corner = (u - (-L/2) < LOT*1.5 and not end_band[-1]) or (stop - u < LOT*2.5 and not end_band[1])
                shop = kind in ("shops", "motor") or (kind == "corner" and corner) or \
                    (corner and h(lot_u, vs, fr.o[1]) < .3 and residential_ok)
                stats["lots"] += 1
                if shop:
                    k = 2 + int(h(lot_u, vs) * (3 if kind == "motor" else 2))
                    k = max(1, min(k, int((stop - u + .01) // LOT)))
                    span = k*LOT
                    ve = fr.edge(zuv, "v", vs, u, u + span)
                    if ve is not None and h(lot_u, fr.o[0], 3) < (.93 if kind else .8):
                        dep = min(depth - 3, 18 + 6*h(lot_u, 5))
                        hgt = shop_height(fr.o, lot_u, kind or "shops")
                        m = mass(fr, u + span/2, ve - vs*(.45 + dep/2), span - .25, dep, hgt,
                                 shop_color(fr.o, lot_u), 2, True, flip=vs > 0, frontage=name)
                        if not m and k > 1:
                            # T-4573: one lot's shop where the wider one meets a survey volume.
                            ve1 = fr.edge(zuv, "v", vs, u, u + LOT)
                            if ve1 is not None:
                                m = mass(fr, u + LOT/2, ve1 - vs*(.45 + dep/2), LOT - .25, dep, hgt,
                                         shop_color(fr.o, lot_u), 2, True, flip=vs > 0, frontage=name)
                                if m:
                                    span, ve = LOT, ve1
                        if m:
                            stats["shops"] += 1
                            fabric["aprons"].append(apron(fr, u, ve + vs*.3, u + span, vs, "v"))
                    u += span
                    continue
                if not residential_ok:
                    u += LOT
                    continue
                # T-4596: the grass plat and the walk behind it, wherever nothing kept
                # stands in the sidewalk space.
                lot_edge = fr.edge(zuv, "v", vs, u, u + LOT)
                lot_edge = vs*W/2 if lot_edge is None else lot_edge
                if free(Polygon([fr.p(u + .05, lot_edge - vs*.4), fr.p(u + LOT - .05, lot_edge - vs*.4),
                                 fr.p(u + LOT - .05, lot_edge - vs*(PARK + .15)), fr.p(u + .05, lot_edge - vs*(PARK + .15))])):
                    park[round(u, 2)] = PARK
                    cells.append((u, lot_edge))
                pk = park.get(round(u, 2), 0.)
                front = Polygon([fr.p(u, vs*W/2), fr.p(u+LOT, vs*W/2),
                                 fr.p(u+LOT, vs*(W/2-22)), fr.p(u, vs*(W/2-22))])
                evidence = inked(front)
                if lined(name if ok else None, fr.p(lot_u, vs*W/2)):
                    lined_lots.add(round(u, 2))
                elif h(lot_u, vs, 11) > (.97 if evidence > .08 else VACANT_DRAW):
                    stats["vacant"] += 1
                    # T-4573: a vacant lot is drawn as one (weeds, a board fence, a billboard).
                    lot = Polygon([fr.p(u + .4, lot_edge - vs*(.3 + pk)), fr.p(u + LOT - .4, lot_edge - vs*(.3 + pk)),
                                   fr.p(u + LOT - .4, lot_edge - vs*(14 + pk)), fr.p(u + .4, lot_edge - vs*(14 + pk))])
                    if free(lot):
                        ve_, vn_ = fr.p(lot_u, lot_edge - vs*(.6 + pk))
                        face_ = fr.bearing(False) if vs > 0 else (fr.bearing(False) + 180) % 360
                        fabric["vacant"].append([round(ve_, 1), round(vn_, 1), round(face_, 1)])
                    u += LOT
                    continue
                run.append(u)
                u += LOT
            def reach(u0, k):
                e = fr.edge(zuv, "v", vs, u0, u0 + k*LOT)
                return vs*W/2 if e is None else e

            # Turn runs of lots into houses, flats and row houses.
            i = 0
            while i < len(run):
                u = run[i]
                r = h(u, vs, fr.o[0], 2)
                j = i + 1
                while j < len(run) and abs(run[j] - run[j-1] - LOT) < .01 and j - i < 6:
                    j += 1
                pk = park.get(round(u, 2), 0.)
                if r < .3 and j - i >= 3:
                    k = 3 + int(h(u, 9) * (min(6, j - i) - 2))
                    same = all(park.get(round(q, 2), 0.) == pk for q in run[i:i + k])
                    if same and house(fr, fabric, mass, run[i], k, vs, reach(run[i], k), depth, "row", pk):
                        stats["built"] += k
                        i += k
                        continue
                    # T-4573: where the row meets a survey volume, each lot is tried alone.
                typ = "frame" if r > .86 and round(u, 2) not in lined_lots else "flat"
                if house(fr, fabric, mass, u, 1, vs, reach(u, 1), depth, typ, pk):
                    stats["built"] += 1
                i += 1
            # Parkway elms on the residential frontages south of 23rd Street.
            if not kind and residential_ok and fr.o[1] < -3900:
                # On the lot lines, between the porches.
                t = -L/2 + end_band[-1] + (.3 if end_band[-1] else 0) + 2*LOT
                while t < L/2 - end_band[1] - 9:
                    if h(t, vs, fr.o[1], 13) < .62:
                        # T-4596: in the grass plat where there is one (between the lots
                        # either side), else behind the walk as before. The second point is
                        # the one checked against reserved ground.
                        behind = fr.p(t, reach(t, .1) - vs*1.05)
                        plat = sum(1 for q, _ in cells if abs(q - t) < .01 or abs(q + LOT - t) < .01) == 2
                        at = fr.p(t, reach(t, .1) + vs*(1.9 - PLAT/2)) if plat else behind
                        trees.append((at, 9 + 6*h(t, vs, 17), behind))
                    t += 2*LOT
            # T-4596: runs of lots with a grass plat: [e0, n0, e1, n1, facing] along the
            # model's kerbside walk edge, the street on the facing side.
            face_ = fr.bearing(False) if vs > 0 else (fr.bearing(False) + 180) % 360
            k0 = 0
            while k0 < len(cells):
                k1 = k0
                # A skewed street's edge creeps a few centimetres a lot: one straight run.
                while k1 + 1 < len(cells) and abs(cells[k1 + 1][0] - cells[k1][0] - LOT) < .01 \
                        and abs(cells[k1 + 1][1] - cells[k1][1]) < .15:
                    k1 += 1
                (ea, na), (eb, nb) = fr.p(cells[k0][0], cells[k0][1]), fr.p(cells[k1][0] + LOT, cells[k1][1])
                fabric["parkway"].append([round(ea, 2), round(na, 2), round(eb, 2), round(nb, 2), round(face_, 1)])
                k0 = k1 + 1
    seen, fences = set(), []
    for f in fabric["fences"]:
        key = tuple(round(x) for x in f[:4])
        if key in seen or key[2:] + key[:2] in seen:
            continue
        seen.add(key)
        fences.append(f)
    fabric["fences"] = fences
    # T-4596. Each kept house, row and store is turned (by quarter turns, its plan unchanged)
    # so that its front is the face the wall shader draws a front on: +x for a row or a
    # store, -z for a house. A house or row then gets a stoop at each front door and a walk
    # out to the public one; where there is no room for the stoop the front is turned away,
    # so the door on the street stays at the ground.
    names = [(r[5] or "").lower() for r in rows]
    plats = [Polygon([(ea, na), (eb, nb), (eb - sin(radians(f))*PARK, nb - cos(radians(f))*PARK),
                      (ea - sin(radians(f))*PARK, na - cos(radians(f))*PARK)]) for ea, na, eb, nb, f in fabric["parkway"]]
    plat_tree = STRtree(plats) if plats else None
    turned = stooped = 0
    for i, m in enumerate(kept):
        if m["style"] not in (0, 1, 2):
            continue
        plan, c = kept_plans[i], kept_plans[i].centroid
        near = list(tree.query(plan, predicate="dwithin", distance=WALK + 16))
        if m["style"] == 2:
            near = [j for j in near if any(k in names[j] for k in SHOP_STREETS)] or near
        j = min(near, key=lambda j: lines[j].distance(plan)) if near else tree.nearest(c)
        q = lines[j].interpolate(lines[j].project(c))
        dist = c.distance(q)
        if dist < .5:
            continue
        de, dn = (q.x - c.x)/dist, (q.y - c.y)/dist
        best = (-2, 0)
        for turn in (0, 90, 180, 270):
            b = radians(m["bearing_deg"] + turn)
            fe, fn = (cos(b), -sin(b)) if m["style"] else (sin(b), cos(b))
            if fe*de + fn*dn > best[0] + 1e-6:
                best = (fe*de + fn*dn, turn)

        def turn_by(turn):
            if turn in (90, 270):
                m["w"], m["d"] = m["d"], m["w"]
            m["bearing_deg"] = round((m["bearing_deg"] + turn) % 360, 2)
        if best[1]:
            turn_by(best[1])
            turned += 1
        if m["style"] == 2 or not raised(m):
            continue
        b = radians(m["bearing_deg"])
        um, vm = (sin(b), cos(b)), (cos(b), -sin(b))
        if m["style"] == 1:
            kind, out = 0, vm
            spots = [(m["w"]/2 + .8, z) for z in doors(m["d"], max(1, int(m["d"]/7.6 + .5)))]
        else:
            kind, out = (5 if m["color"] in FRAME else 4), um
            spots = [(doors(m["w"], 1)[0], -(m["d"]/2 + PORCH_KINDS[kind][0]/2))]
        deep, found = PORCH_KINDS[kind][0], []
        for x, z in spots:
            e, n = m["e"] + x*vm[0] - z*um[0], m["n"] + x*vm[1] - z*um[1]
            face = degrees(atan2(out[0], out[1])) % 360
            step = Polygon(corners(e + out[0]*.1, n + out[1]*.1, 1.8, deep, face))
            if hard.intersects(step) or any(k != i for k in kept_tree.query(step, predicate="intersects")) \
                    or any(step.intersects(g) for g in placed_near(step)):
                found = None
                break
            front = Point(e + out[0]*deep/2, n + out[1]*deep/2)
            k = tree.nearest(front)
            gap = lines[k].distance(front) - WALK
            foot = lines[k].interpolate(lines[k].project(front))
            if gap > 1.2 and plat_tree is not None:
                t = (gap - 1.0)/(gap + WALK)
                inside = Point(front.x + (foot.x - front.x)*t, front.y + (foot.y - front.y)*t)
                if len(plat_tree.query(inside, predicate="within")):
                    gap -= PARK_WALK
            found.append([round(e, 1), round(n, 1), round(face, 1), 1.8, kind, 1, round(max(0., min(gap, 6.)), 1)])
        if found is None:
            turn_by(180)
            continue
        fabric["porches"].extend(found)
        stooped += len(found)
    # T-4573. Unbuilt frontage on the shop streets outside the blocks laid out above (the
    # east side of Cottage Grove above 35th, the west side of State): the survey inks nothing
    # there, so it is drawn as vacant lots, not built and not left as lawn.
    cover = prep(unary_union([f.buffer(-WALK + .05, join_style="mitre") for f in whole]))
    strips = []
    for r in rows:
        name = (r[5] or "").lower()
        if not any(k in name for k in ("cottage grove", "state street", "35th", "31st")):
            continue
        (ax, ay), (bx, by) = r[:2], r[2:4]
        length = ((bx-ax)**2 + (by-ay)**2) ** .5
        if length < 3*LOT:
            continue
        ux, uy = (bx-ax)/length, (by-ay)/length
        for side in (1, -1):
            nx, ny = -uy*side, ux*side
            q = lambda t, d: (ax + ux*t + nx*d, ay + uy*t + ny*d)
            t = LOT/2 + 3
            while t < length - LOT/2 - 3:
                c = q(t, WALK + 7)
                lot = Polygon([q(t - LOT/2 + .4, WALK + .9), q(t + LOT/2 - .4, WALK + .9),
                               q(t + LOT/2 - .4, WALK + 14), q(t - LOT/2 + .4, WALK + 14)])
                if (c[0] > 805 and -7100 < c[1] < -1990 and west_of_rail(*c) and not DISTRICT.contains(Point(c))
                        and not cover.intersects(lot) and free(lot)):
                    e_, n_ = q(t, WALK + .6)
                    fabric["vacant"].append([round(e_, 1), round(n_, 1), round(degrees(atan2(-nx, -ny)) % 360, 1)])
                    strips.append(Polygon([q(t - LOT/2 - .1, WALK), q(t + LOT/2 + .1, WALK),
                                           q(t + LOT/2 + .1, WALK + 15), q(t - LOT/2 - .1, WALK + 15)]))
                    stats["vacant"] += 1
                t += LOT
    # West of the railway only, inside the study's bounds.
    west = Polygon([(805, -7100), *((x0 + scale*rail_edge[y] - 25, y0 - y*scale)
                                    for y in range(len(rail_edge)-1, -1, -8)), (805, -1990)]).buffer(0)
    west = west.intersection(box(805, -7100, 6000, -1990))
    fabric["yards"] = yards(whole, kept + added, protected, reserved, strips, rows, west)
    courts = forecourts(rows, kept + added, blocked)
    courts += site_courts(rows, [s for s in landmarks if s.get("forecourt") and s.get("pts")], protected)
    fabric["aprons"].extend(courts)
    stats.update(forecourts=len(courts), alleys=len(fabric["alleys"]), porches=len(fabric["porches"]),
                 yards=len(fabric["yards"]), vacant_drawn=len(fabric["vacant"]), lanes=len(lanes),
                 parkway=len(fabric["parkway"]), turned=turned, kept_stoops=stooped,
                 sheds=len(fabric["sheds"]), fences=len(fences), added=len(added), snapped=snapped,
                 replaced=len(refill))
    fabric["counts"] = stats
    return kept, added, fabric, trees


SHOP_STREETS = ("state", "wabash", "michigan", "indiana", "cermak", "22nd", "31st", "35th", "cottage grove", "roosevelt")
# T-4573. The share of lots built where the 1926 survey inks nothing: the 1938 aerial's
# "about one in seven" vacant (SOUTH-FABRIC.md). It was .72, and with the kept survey
# volumes in the way the blocks came out half open.
VACANT_DRAW = .86
OPEN_M = 35          # T-4573: off-grid volumes this near one another (twice over) share their ground
DISTRICT = box(1150, -3760, 6000, 0)   # the Prairie Avenue study keeps its own ground


def split_wide(face):
    """T-4573. A face wider than a block and a half, as block-wide strips and the lanes between."""
    fr = Frame(face.minimum_rotated_rectangle)
    if fr.W < 150 or DISTRICT.contains(Point(fr.o)):
        return [face], []
    k = max(2, round(fr.W / 100))
    step, big, lap = fr.W / k, 1e4, WALK - 3.5
    parts, cuts = [], []
    for i in range(k):
        lo = -fr.W/2 + i*step - (lap if i else 0)
        hi = -fr.W/2 + (i + 1)*step + (lap if i < k - 1 else 0)
        part = face.intersection(Polygon([fr.p(-big, lo), fr.p(big, lo), fr.p(big, hi), fr.p(-big, hi)]))
        parts.extend(g for g in getattr(part, "geoms", [part]) if g.geom_type == "Polygon" and g.area > 2500)
    inside = face.buffer(-WALK)
    for i in range(1, k):
        v = -fr.W/2 + i*step
        cut = LineString([fr.p(-big, v), fr.p(big, v)]).intersection(inside)
        cuts.extend(g for g in getattr(cut, "geoms", [cut]) if g.geom_type == "LineString" and g.length > 20)
    return parts, cuts


def yards(faces, masses, protected, reserved, strips=(), rows=(), limit=None):
    """T-4573. The ground of a built-up block: trodden earth, cinders and weeds from the
    walk back to the alley, in place of the terrain's lawn. One sheet over every block
    laid out here and round each survey volume standing off the grid; the Prairie Avenue
    study, the landmark sites and everything else reserved keep their own ground."""
    sheet = [f.buffer(-WALK + .3, join_style="mitre") for f in faces if not DISTRICT.contains(f.centroid)]
    # In the Prairie Avenue study only the business side: everything west of Indiana Avenue
    # and the lots on its east side, 38 m deep. Prairie and Calumet keep their lawns.
    indiana = sorted((p for r in rows if r[5] == "South Indiana Avenue" for p in (r[:2], r[2:4])), key=lambda p: p[1])
    keep = DISTRICT
    if indiana:
        (e0, n0), (e1, n1) = indiana[0], indiana[-1]
        west = Polygon([(0, n0 - 500), (e0 + 38, n0 - 500), *((e + 38, n) for e, n in indiana), (e1 + 38, 0), (0, 0)])
        sheet.extend(f.buffer(-WALK + .3, join_style="mitre").intersection(west)
                     for f in faces if DISTRICT.contains(f.centroid))
        keep = DISTRICT.difference(west)
    cover = prep(unary_union(sheet))
    pads = []
    for m in masses:
        if keep.contains(Point(m["e"], m["n"])) or cover.contains(Point(m["e"], m["n"])):
            continue
        pads.append(Polygon(corners(m["e"], m["n"], m["w"], m["d"], m["bearing_deg"])).buffer(8, join_style="mitre"))
    sheet.extend(pads)
    sheet.extend(strips)
    if pads and limit is not None:
        # The ground between volumes that stand within about 70 m of one another off the
        # grid (the lofts and works east of Cottage Grove above 35th Street) is the same
        # worn ground, not lawn: the survey shows it built on, and no source shows a lawn.
        between = unary_union(pads + list(strips)).buffer(OPEN_M, join_style="mitre").buffer(-OPEN_M, join_style="mitre")
        sheet.append(between.intersection(limit).difference(keep))
    ground = unary_union(sheet).difference(unary_union([protected.buffer(-.65), reserved])).simplify(.4)
    # Cut a large sheet by a grid, so each piece lies on ground it can follow.
    pieces = []
    for g in getattr(ground, "geoms", [ground]):
        if g.geom_type != "Polygon" or g.area < 40:
            continue
        if g.area < 40000:
            pieces.append(g)
            continue
        left, low, right, high = g.bounds
        for i in range(int((right - left) // 180) + 1):
            for j in range(int((high - low) // 180) + 1):
                part = g.intersection(box(left + 180*i, low + 180*j, left + 180*(i+1), low + 180*(j+1)))
                pieces.extend(q for q in getattr(part, "geoms", [part]) if q.geom_type == "Polygon" and q.area >= 40)
    out = []
    for g in pieces:
        rings = [g.exterior, *(r for r in g.interiors if Polygon(r).area > 6)]
        out.append([[round(x, 1) for p in list(r.coords)[:-1] for x in p] for r in rings])
    return out


def site_courts(rows, sites, protected):
    """T-4421. The same paving before a landmark whose front stood on the lot
    line (its site marked `forecourt`): the Coliseum's stone front met the
    Wabash Avenue walk (the George R. Lawrence photograph, c. 1906)."""
    lines = [LineString((r[:2], r[2:4])) for r in rows]
    street_tree = STRtree(lines)
    roads = unary_union([l.buffer(WALK - .05, cap_style="flat") for l in lines])
    out = []
    for site in sites:
        plan = Polygon(site["pts"])
        hard = prep(protected.difference(plan.buffer(3.5)))   # not the site's own reserve
        for j in street_tree.query(plan, predicate="dwithin", distance=WALK + 16):
            line, name = lines[j], (rows[j][5] or "").lower()
            if not any(k in name for k in SHOP_STREETS) or line.length < 8:
                continue
            (ax, ay), (bx, by) = line.coords
            u = ((bx - ax) / line.length, (by - ay) / line.length)
            nrm = (-u[1], u[0])
            c = plan.centroid
            if (c.x - ax) * nrm[0] + (c.y - ay) * nrm[1] < 0:
                nrm = (u[1], -u[0])
            pts = list(plan.exterior.coords)[:-1]
            ts = [(x - ax) * u[0] + (y - ay) * u[1] for x, y in pts]
            near = min((x - ax) * nrm[0] + (y - ay) * nrm[1] for x, y in pts)
            if not .6 < near - WALK < 16:
                continue
            t0, t1 = max(min(ts), 0), min(max(ts), line.length)
            if t1 - t0 < 3:
                continue
            q = lambda t, d: (ax + u[0] * t + nrm[0] * d, ay + u[1] * t + nrm[1] * d)
            court = Polygon([q(t0, WALK - .05), q(t1, WALK - .05), q(t1, near + .15), q(t0, near + .15)])
            inner = Polygon([q(t0, WALK + .5), q(t1, WALK + .5), q(t1, near - .2), q(t0, near - .2)])
            if court.is_valid and not hard.intersects(inner) and not roads.intersects(inner):
                out.append([[round(x, 2), round(y, 2)] for x, y in court.exterior.coords[:4]])
    return out


def forecourts(rows, masses, blocked):
    """T-4421. Pave the strip between the walk and a kept loft, store or works
    front, so no lawn is left before it (a reconstruction rule: the model's
    fronts often stand behind the real lot line). Houses keep
    their yards; the Prairie Avenue district keeps its lawns except on
    Michigan Avenue and Cermak Road."""
    lines = [LineString((r[:2], r[2:4])) for r in rows]
    street_tree = STRtree(lines)
    plans = [Polygon(corners(m["e"], m["n"], m["w"], m["d"], m["bearing_deg"])) for m in masses]
    mass_tree = STRtree(plans)
    roads = unary_union([l.buffer(WALK - .05, cap_style="flat") for l in lines])
    hard = prep(blocked)
    out = []
    for i, (m, plan) in enumerate(zip(masses, plans)):
        if m.get("kit") and m.get("style") != 2:
            continue
        for j in street_tree.query(plan, predicate="dwithin", distance=WALK + 14):
            line, name = lines[j], (rows[j][5] or "").lower()
            if m["n"] > -3760 and m["e"] > 1150 and not any(k in name for k in ("michigan", "indiana", "cermak", "roosevelt")):
                continue
            if not (any(k in name for k in SHOP_STREETS) or m.get("style") == 3) or "oakwood" in name:
                continue
            gap = line.distance(plan) - WALK
            if not .6 < gap < 14 or line.length < 8:
                continue
            (ax, ay), (bx, by) = line.coords
            u = ((bx - ax) / line.length, (by - ay) / line.length)
            c = plan.centroid
            nrm = (-u[1], u[0])
            if (c.x - ax) * nrm[0] + (c.y - ay) * nrm[1] < 0:
                nrm = (u[1], -u[0])
            pts = list(plan.exterior.coords)[:4]
            ts = [(x - ax) * u[0] + (y - ay) * u[1] for x, y in pts]
            ds = [(x - ax) * nrm[0] + (y - ay) * nrm[1] for x, y in pts]
            near = min(ds)
            if near - WALK > 14.2:
                continue
            q = lambda t, d: (ax + u[0] * t + nrm[0] * d, ay + u[1] * t + nrm[1] * d)
            # Run the paving into the joints beside the front where they are
            # open; otherwise stop at the front's own ends.
            for pad in (.6, -.2):
                t0, t1 = max(min(ts) - pad, 0), min(max(ts) + pad, line.length)
                if t1 - t0 < 3:
                    break
                court = Polygon([q(t0, WALK - .05), q(t1, WALK - .05), q(t1, near + .15), q(t0, near + .15)])
                inner = Polygon([q(t0, WALK + .5), q(t1, WALK + .5), q(t1, near - .2), q(t0, near - .2)])
                if not court.is_valid or hard.intersects(inner) or roads.intersects(inner):
                    continue
                if any(k != i for k in mass_tree.query(inner, predicate="intersects")):
                    continue
                out.append([[round(x, 2), round(y, 2)] for x, y in court.exterior.coords[:4]])
                break
    return out


def shop_height(o, v, kind):
    r = h(o[0], o[1], v, 21)
    storeys = 1 if r < .12 else 2 if r < .62 else 3 if r < .92 else 4
    if kind == "motor" and r > .7:
        storeys += 1
    return 3.5 + (storeys-1)*STOREY + .75


def shop_color(o, v):
    r = h(o[0], v, 31)
    family = "stone" if r < .18 else "brick"
    pool = PALETTE[family]
    return pool[int(h(o[1], v, 37) * len(pool))]


def apron(fr, a, v, b, sign, axis):
    """A paved strip from the walk to the shop front."""
    if axis == "v":
        pts = [fr.p(a, v), fr.p(b, v), fr.p(b, v - sign*.5), fr.p(a, v - sign*.5)]
    else:
        pts = [fr.p(a, v), fr.p(a, b), fr.p(a - sign*.5, b), fr.p(a - sign*.5, v)]
    return [[round(x, 2), round(y, 2)] for x, y in pts]


# [depth, deck height, storey height] of a stoop, a flat's porch, a frame house's porch and a
# rear porch (south-fabric-1933.js keeps the same table). T-4596: 4 and 5 are the stoops of a
# kept masonry house and a kept frame one, to the sills south-walls-1933.js draws their doors at.
PORCH_KINDS = [[1.6, 1.3, 0], [2.5, 1.1, 3.2], [2.5, .7, 3.2], [2.6, .9, 3.0], [1.6, 1.1, 0], [1.3, .7, 0]]
FRAME = set(PALETTE["frame"])


def doors(length, lots):
    """T-4596. Where south-walls-1933.js draws the door of each lot along a front `length`
    long, from the front's middle and along the face's own axis (the box's +z on its x
    faces, +x on its z faces): the last bay of each lot."""
    pitch = length / lots
    bays = max(1, int((pitch - .40) / 2.34 + .5))
    return [-length/2 + pitch*(j + .5) + (.5*bays - .5)*pitch/bays for j in range(lots)]


def raised(m):
    """Whether the front door of a kept house or row is drawn at its stoop's height: the
    same sums as the wall shader's (the storey must leave a door 1.9 m high)."""
    H = m["height_m"]
    floors = max(1, int((H - .65) / 3.25 + .5))
    base, cap = min(.78, .1*H), min(1.6, max(.45, .045*H))
    sill = 1.3 if m["style"] == 1 else .7 if m["color"] in FRAME else 1.1
    return (H - cap - base)/floors - .32 - (sill - base) >= 1.9


def house(fr, fabric, mass, u, k, vs, edge, depth, typ, park=0.):
    """One kit on k lots. vs is +1 for the +v frontage; edge is the kerbside walk's
    far edge; park (T-4596) is how far the lot line stands behind it, past the grass
    plat and the walk."""
    lot_u = u + k*LOT/2
    r = h(lot_u, vs, 41)
    set_back = 3.0 + 2.5*h(lot_u, vs, 43) + park
    if typ == "row":
        dep = 14 + 5*r
        storeys = 2 + (h(lot_u, 47) > .55)
        hgt = .65 + 1.0 + storeys*STOREY
        family = "stone" if h(lot_u, 53) < .25 else "brick"
        width = k*LOT - .3
        style = 1
    elif typ == "frame":
        dep = 12 + 4*r
        storeys = 1 + (h(lot_u, 47) > .4)
        hgt = .5 + storeys*3.0
        family = "frame"
        width = 6.1 + .4*h(lot_u, 59)
        style = 0
    else:
        dep = 16 + 5*r
        storeys = 2 + (h(lot_u, 47) > .62)
        hgt = .65 + 1.0 + storeys*STOREY
        family = "stone" if h(lot_u, 53) < .34 else "brick"
        width = 6.6 + .5*h(lot_u, 59)
        style = 0
    dep = min(dep, depth - 9 - park)
    if dep < 8:
        return False
    pool = PALETTE[family]
    color = pool[int(h(lot_u, 61, vs) * len(pool))]
    roof = {}
    g = h(lot_u, 67)
    if typ == "frame" or (typ == "flat" and g < (.32 if family == "brick" else .12)):
        roof = {"roof": "gable", "ridge": "d", "rise_m": round(width * (.35 + .15*h(lot_u, 71)), 2)}
    elif typ == "row" and g < .3:
        roof = {"roof": "gable", "ridge": "d", "rise_m": round(dep * .22, 2)}
    v_front = edge - vs*set_back
    v_mid = v_front - vs*dep/2
    if typ == "row":
        m = mass(fr, lot_u, v_mid, width, dep, hgt, color, style, True, flip=vs > 0, **roof)
    else:
        m = mass(fr, lot_u, v_mid, width, dep, hgt, color, style, False, flip=vs < 0, **roof)
    if not m:
        return False
    face = fr.bearing(False) if vs > 0 else (fr.bearing(False) + 180) % 360
    # Front porch or stoop, rear porch, yard fences and an alley shed.
    for i in range(k):
        cu = u + LOT*(i + .5)
        pw = (min(width, LOT) - .8) if typ != "row" else LOT - 1.2
        if typ == "row":
            # T-4596: the stoop stands at the lot's own door (it stood at the lot's middle,
            # before a window). The row's box runs -a of the block for vs > 0, else +a.
            porch = [lot_u + vs*doors(m["d"], k)[i if vs > 0 else k - 1 - i], v_front + vs*.8, 1.8, 1.6, 1.3, 0, 1]
        else:
            levels = storeys if typ == "flat" and h(cu, 73) < .55 else 1
            porch = [cu, v_front + vs*1.25, min(pw, 5.4), 2.5, 1.1 if typ == "flat" else .7,
                     3.2, levels]
        e, n = fr.p(porch[0], porch[1])
        # T-4573: a row is [e, n, facing, width, kind, floors, front walk's run to the public
        # walk]; the kind (PORCH_KINDS: its depth, deck and storey) replaces three columns.
        kind = 0 if typ == "row" else 1 if typ == "flat" else 2
        assert [porch[3], porch[4], porch[5]] == PORCH_KINDS[kind]
        # T-4596: with a grass plat the front walk stops at the walk behind it.
        row = [round(e, 1), round(n, 1), round(face, 1), round(porch[2], 1), kind, porch[6],
               round(max(0., set_back - (PARK_WALK if park else 0.) - (porch[1] - v_front)*vs - porch[3]/2), 1)]
        if typ == "row":
            # ...and how far the lot's middle lies along the stoop's own side axis (the
            # renderer's: east of a north-facing stoop). The front lawn is the lot's.
            row.append(round((cu - porch[0])*vs, 1))
        fabric["porches"].append(row)
        v_back = v_front - vs*dep
        if typ != "row" and storeys >= 2:
            e, n = fr.p(cu, v_back - vs*1.3)
            fabric["porches"].append([round(e, 1), round(n, 1), round((face + 180) % 360, 1),
                                      round(min(pw, 4.6), 1), 3, storeys])
        alley_v = vs*(fr.W/2 - depth)
        shed = h(cu, vs, 79) < .76 and abs(alley_v - v_back) > 10   # T-4573: was .58
        if shed:
            e, n = fr.p(cu, alley_v + vs*3.3)
            brick = h(cu, 83) < .3
            # T-4573: [e, n, facing, width, brick + 2 * gabled]; each is 6.0 m deep and 2.7 m high.
            fabric["sheds"].append([round(e, 1), round(n, 1), round(face, 1), round(min(LOT - 1.4, 5.8), 1),
                                    int(brick) + 2*int(h(cu, 89) < .5)])
        # Side fence on the lot line and the rear fence along the alley.
        for side in (u + LOT*i, u + LOT*(i + 1)):
            a = fr.p(side, v_back - vs*.4)
            b = fr.p(side, alley_v + vs*.2)
            fabric["fences"].append([round(a[0], 1), round(a[1], 1), round(b[0], 1), round(b[1], 1)])
        # T-4573: every fence is 1.6 m (the renderer's default), kept to a decimetre, and the
        # alley fence is left out behind a garage, which fills the lot's width there.
        if not shed:
            a = fr.p(u + LOT*i + .1, alley_v + vs*.2)
            b = fr.p(u + LOT*(i + 1) - .1, alley_v + vs*.2)
            fabric["fences"].append([round(a[0], 1), round(a[1], 1), round(b[0], 1), round(b[1], 1)])
    return True


def keep_walks_clear(context, fabric, houses):
    """T-4750. Reserve the public ground after *all* adjoining blocks are laid.

    An alley extrapolated across a tapering block can lie on the far side
    of another street. A check of the house alone misses the yard behind it.
    Use the same square ends and widths as context.js and south-fabric-1933.js.
    """
    streets = next(b for b in context["batches"] if b["id"] == "streets")
    half = streets["width_m"] / 2
    kerb = 1.9

    def band(r, width):
        return LineString([r[:2], r[2:4]]).buffer(width, cap_style="flat")

    roads = [band(r, half) for r in streets["rows"]]
    inland = [r for r in streets["rows"] if r[4].startswith(("south_side_", "prairie_", "michigan_"))]
    margins = [band(r, half + kerb) for r in inland + fabric["walk_rows"]]
    kerbed = unary_union(margins)
    base = unary_union([kerbed, *roads])
    street = prep(base)

    def footprint(r, depth):
        e, n, face, w = r[:4]
        return Polygon(corners(e, n, w, depth, face))

    # Where the house stands right at a diagonal street, use the shorter
    # stoop against the same door instead of a projecting front veranda.
    porches = []
    decks = []
    step_room = {}
    for r in fabric["porches"]:
        e, n, face, w, kind, levels = r[:6]
        depth = PORCH_KINDS[kind][0]
        body = footprint(r, depth)
        if street.intersects(body):
            if kind == 3:  # No room for an inferred rear porch.
                continue
            t = radians(face)
            compact = 5 if kind == 2 else 4
            shift = (depth - PORCH_KINDS[compact][0]) / 2
            r = [round(e - sin(t)*shift, 2), round(n - cos(t)*shift, 2), face, 1.3, compact, 1, 0]
            step_room[len(porches)] = 1.3
            offset = (1.3 - PORCH_KINDS[compact][0]) / 2
            body = Polygon(corners(r[0]+sin(t)*offset, r[1]+cos(t)*offset, 1.3, 1.3, face))
            if street.intersects(body):
                raise ValueError(f"South Side stoop on public walk at {e}, {n}")
        porches.append(r)
        decks.append(body)
    fabric["porches"] = porches

    # The optional grass plat shifts the public walk in from the kerb.
    # Where that would run through a wall or steps, keep the underlying
    # kerb walk for that lot. Keep the links at both ends of each new run.
    solid = STRtree(houses + decks)
    runs, walks, lawns, turns = [], [], [], []
    kerb_walk = prep(kerbed)
    for r in fabric["parkway"]:
        a, b, x, y, face = r
        length = ((x-a)**2 + (y-b)**2)**.5
        ue, un = (x-a)/length, (y-b)/length
        fe, fn = sin(radians(face)), cos(radians(face))

        def strip(lo, hi, left, right):
            return Polygon([(a+ue*s+fe*d, b+un*s+fn*d) for s, d in
                            ((lo, left), (hi, left), (hi, right), (lo, right))])

        def keep(lo, hi):
            # A single lot facing away from a diagonal street can put
            # the grass across the kerb walk and strand the inset walk.
            mid = (lo+hi)/2
            if hi-lo < LOT+.02 and Point(a+mid*ue, b+mid*un).distance(kerbed) > 1.83/2:
                return
            runs.append([round(a+lo*ue, 2), round(b+lo*un, 2),
                         round(a+hi*ue, 2), round(b+hi*un, 2), face])
            walks.append(strip(lo, hi, -PARK_WALK, kerb-PLAT))
            # Some lot fronts have no adjoining street in the survey.
            # Do not pave a turn from them into the next property.
            ends = 0
            for flag, end in ((1, lo), (2, hi-1.83)):
                turn = strip(end, end+1.83, kerb-PLAT, kerb-.17)
                if kerb_walk.intersects(turn) and not len(solid.query(turn, predicate="dwithin", distance=.015)):
                    walks.append(turn)
                    ends |= flag
            turns.append(ends)
            lawns.append(strip(lo+1.83, hi-1.83, kerb-PLAT, kerb-.17))

        count = max(1, round(length/LOT))
        start = 0
        for i in range(count):
            lo, hi = length*i/count, length*(i+1)/count
            if len(solid.query(strip(lo, hi, -PARK_WALK, kerb-PLAT), predicate="dwithin", distance=.015)):
                if start < lo:
                    keep(start, lo)
                start = hi
        if start < length:
            keep(start, length)
    fabric["parkway"] = runs
    fabric["parkway_turns"] = turns
    reserve = unary_union([base, *walks])
    # The bottom tread can reach beyond the deck. Limit its projection
    # to the first sidewalk edge across the entire width of the flight.
    edges = STRtree([*margins, *roads, *walks])
    for i, r in enumerate(porches):
        if r[4] == 3 or i in step_room:
            continue
        e, n, face, w, kind, _, run, *_ = r
        depth, height, porch = PORCH_KINDS[kind]
        # Measure from the front of a veranda or from a stoop's door.
        t = radians(face)
        if porch:
            w = 1.3
            reach = min((height-.03)*1.42, max(.5, run-.10))
        else:
            reach = min((height+.02)*1.42/.7, depth + max(0, run-.3))
        start = depth/2 if porch else -depth/2
        e += sin(t)*start
        n += cos(t)*start
        front = LineString([(e - k*cos(t)*w/2, n + k*sin(t)*w/2) for k in (-1, 1)])
        steps = Polygon(corners(e+sin(t)*reach/2, n+cos(t)*reach/2, w, reach, face))
        for j in edges.query(steps, predicate="intersects"):
            room = front.distance(steps.intersection(edges.geometries[j]))
            step_room[i] = min(step_room.get(i, reach), round(room-.02, 2))
    fabric["step_room"] = step_room

    # A decimetre of clearance survives the fence endpoint rounding.
    margin = reserve.buffer(.12, quad_segs=3)
    public = prep(margin)
    fences = []
    for r in fabric["fences"]:
        line = LineString([r[:2], r[2:]])
        if public.intersects(line):
            # Stop at the first public edge from the house. Do not
            # resume this lot's fence in somebody else's yard.
            entry = line.intersection(margin)
            d = Point(r[:2]).distance(entry)
            if d < .6:
                continue
            end = line.interpolate(d)
            r = r[:2] + [round(end.x, 1), round(end.y, 1)]
        fences.append(r)
    fabric["fences"] = fences

    # These are seeded outbuildings, not documented structures. An alley
    # lot without space for a full 6 m garage stays open.
    fabric["sheds"] = [r for r in fabric["sheds"] if not public.intersects(footprint(r, 6))]
    # A brick ash pit stands beside some garages in Full. Leave that
    # space empty when the pit would project out of the lot.
    no_pit = []
    for i, (e, n, face, w, _) in enumerate(fabric["sheds"]):
        t = radians(face)
        off = w/2 + .95
        if public.intersects(Polygon(corners(e + cos(t)*off, n - sin(t)*off, 1.25, 1.25, face))):
            no_pit.append(i)
    fabric["no_ash_pit"] = no_pit
    for key in ("porches", "parkway", "sheds", "fences"):
        fabric["counts"][key] = len(fabric[key])

    # Trees can stand on the grass plat, but not in the links across it.
    paved = unary_union([base.difference(unary_union(lawns)), *roads, *walks])
    hard = prep(paved.buffer(.24, quad_segs=3))
    grass = STRtree([lawn.buffer(-.45) for lawn in lawns])

    def elm_site(point):
        if not hard.intersects(point):
            return point
        # A frontage can end mid-lot. Try the nearest planting strip,
        # within half a lot, before dropping a tree from the row.
        i = grass.nearest(point)
        if i is not None:
            other = nearest_points(point, grass.geometries[i])[1]
            if point.distance(other) < LOT/2 and not hard.intersects(other):
                return other
        return None

    return elm_site


def walk_rows(context, protected, rail_edge, project):
    """Sidewalks for the city approaches that lacked them (31st, Cermak...)."""
    x0, y0, scale = project
    streets = next(b for b in context["batches"] if b["id"] == "streets")
    out = []
    city = ("roosevelt_west_grid", "cermak_roosevelt_west", "east_23rd_west_grid",
            "cottage_grove_cermak", "east_31st_west_grid", "east_30th_west_inset",
            "east_32nd_west_inset", "cottage_grove_31st", "oakwood_39th_grid",
            "oakwood_39th_cottage_grove")
    for r in streets["rows"]:
        if r[4] not in city:
            continue
        line = LineString((r[:2], r[2:4]))
        keep = []
        for t in range(0, 101):
            p = line.interpolate(t/100, normalized=True)
            y = round((y0 - p.y)/scale)
            ok = 0 <= y < len(rail_edge) and p.x < x0 + scale*rail_edge[y] - 12
            keep.append(ok)
        if all(keep):
            out.append(r[:6])
        elif any(keep):
            first = keep.index(True)
            last = len(keep) - 1 - keep[::-1].index(True)
            a = line.interpolate(first/100, normalized=True)
            b = line.interpolate(last/100, normalized=True)
            if a.distance(b) > 10:
                out.append([round(a.x, 2), round(a.y, 2), round(b.x, 2), round(b.y, 2), r[4], r[5]])
    return out
