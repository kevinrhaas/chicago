"""The K12 coach-house kit: a two-storey brick coach house, its stable fittings and its
service wings, every piece real geometry written straight to glTF.

TICKET T-2320 (piece 1 of T-1854, K12). The kit's sizes are data in
`data/components/prairie_1904/k12_coach_house.json`; this module reads them and builds
each variant on a specimen lot the way T-2321 will build one behind a named house:

  shell          an alley wall and a yard wall, an open gable and a party wall on the lot
                 line, each a solid with its openings cut through it, over a basement
  roof           a gable roof slab dying into the party wall, which rises above it and
                 returns past both eaves under a weathered stone coping
  carriage bay   a pair of boarded leaves on strap hinges under a boarded head panel, in a
                 segmental opening with a brick ring two rowlocks deep
  loft hatch     a pair of leaves, and over it a hoist beam let into the wall with a hook
  sash, doors    four-light stable sash, boarded doors, a two-leaf stable (Dutch) door,
                 stone sills and lintels
  ramp           a cleated ramp down to a basement door between two retaining walls
  stair          an external stair to a loft door: stringers, treads, a landing on posts,
                 a newel and a handrail
  lean-to        a one-storey lean-to whose single-pitch roof dies into the yard wall
  wing           a flat-roofed connecting wing from the yard wall to the house's rear wall
  hip and deck   (T-1935) instead of the gable and party wall: four walls under a hip cut
  flat           (T-1937) or four walls carried up past a flat roof as a parapet, for a
                 building a photograph shows that way (2108 and 2110 Prairie's shared one)
                 off level at a felted deck, for a building the sheet roofs that way
  free gables    (T-1938) a second open gable where the party wall would stand, for a
                 building the sheet draws clear of both its neighbours (`west_end: gable`)
  frame          (T-1938) the same shell in painted clapboard on a thinner wall, its rings,
                 sills and lintels in painted timber trim, for a building the sheet colours
                 yellow (`construction: frame`)
  stone front   (T-1937) the yard wall laid in dressed stone, for a building the sheet draws
                 with the key's blue stone-front strip along its face toward the house
                 (`yard_face: stone`, 2120 Prairie's)
  alley bay     (T-1937) the alley wall stepping out to the alley line over the building's
                 east end, against its east party wall: a two-storey bay under a lean roof
                 that slides in under the main eave, the party wall carried out over it, for
                 a building the sheet draws so (`alley_bay`, 2126 Prairie's)
  tin gable     (T-1938) a brick building free at both ends may carry a range on past its
                 east gable, and that gable above the range's roof may be tin-clad, for a
                 building the sheet draws so (`gable_upper: tin`, 2021 Prairie's)

EVERY PIECE STANDS ON SOMETHING, as in K09 and K10 (whose mesh primitives this module
reuses): an open piece leaves its open edges lying on another surface (a wall's foot on the
ground, a wall's end on the wall it meets, a gable's rake on the roof's underside, a leaf's
edge on its reveal), a closed piece (a hinge, the hoist beam, the coping, a cleat) passes
through what carries it, and nothing lays a face on another face. Openings are holes: the
wall's faces go round them and a reveal lines all their sides. `tools/check_coach_house_kit.py`
measures all of it on the built geometry.

    python3 generators/archetypes/k12_coach_house.py           write the specimen GLB
    python3 generators/archetypes/k12_coach_house.py --check   refuse if it is stale
"""

from __future__ import annotations

import hashlib
import json
import math
import struct
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

from archetypes.k09_trim import (Mesh, Piece, _basis, _cr, _cross_seg, _in_tri, _newell, _pad,  # noqa: E402
                                 area2, box, prism, tube)
from archetypes.k01_frontage import _dot, _mul, _unit  # noqa: E402
from archetypes.k10_cornices import sweep  # noqa: E402

ROOT = HERE.parents[1]
DATA = ROOT / "data" / "components" / "prairie_1904" / "k12_coach_house.json"
GENERATOR = "chicago-4d generators/archetypes/k12_coach_house.py (K12, T-2320)"

X, Y, Z = (1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0)

# Role -> material, in a fixed order so the file is the same bytes every run.
ROLE_MATERIAL = {"brick": "brick", "arch": "rubbed_brick", "stone": "dressed_stone", "roof": "slate",
                 "lean_roof": "tarred_felt", "timber": "painted_timber", "stair": "weathered_timber",
                 "sash": "white_sash", "glass": "glass", "iron": "wrought_iron", "paving": "brick_paving",
                 "ground": "ground", "backing": "house_wall",
                 # T-1938: a frame building's walls and its trim (FRAME_ROLE). Last, so that a
                 # brick building's file keeps its bytes
                 "clapboard": "painted_clapboard", "frame_trim": "painted_trim",
                 # T-1938: the tin-clad upper gable over a range (`gable_upper: tin`). Last again
                 "tin": "tin_cladding"}
BOARD_ROLES = ("ground", "backing")
MATERIALS = {
    "brick": {"color": (0.52, 0.30, 0.22), "roughness": 0.92, "metallic": 0.0},
    "rubbed_brick": {"color": (0.60, 0.33, 0.24), "roughness": 0.85, "metallic": 0.0},
    "dressed_stone": {"color": (0.72, 0.67, 0.58), "roughness": 0.85, "metallic": 0.0},
    "slate": {"color": (0.24, 0.25, 0.28), "roughness": 0.8, "metallic": 0.0},
    "tarred_felt": {"color": (0.21, 0.20, 0.19), "roughness": 1.0, "metallic": 0.0},
    "painted_timber": {"color": (0.30, 0.36, 0.28), "roughness": 0.7, "metallic": 0.0},
    "weathered_timber": {"color": (0.46, 0.40, 0.33), "roughness": 0.9, "metallic": 0.0},
    "white_sash": {"color": (0.86, 0.84, 0.78), "roughness": 0.6, "metallic": 0.0},
    "glass": {"color": (0.06, 0.08, 0.09), "roughness": 0.08, "metallic": 0.0, "double": True},
    "wrought_iron": {"color": (0.07, 0.07, 0.075), "roughness": 0.6, "metallic": 0.6},
    "brick_paving": {"color": (0.45, 0.30, 0.25), "roughness": 0.95, "metallic": 0.0},
    "ground": {"color": (0.36, 0.34, 0.30), "roughness": 1.0, "metallic": 0.0},
    "house_wall": {"color": (0.62, 0.55, 0.46), "roughness": 0.95, "metallic": 0.0},
    # T-1938: K16's restrained frame palette (k16_timber.json `paint`: body and trim), so a
    # frame stable is painted as the district's frame houses are; reconstructed
    "painted_clapboard": {"color": (0.78, 0.71, 0.56), "roughness": 0.78, "metallic": 0.0},
    "painted_trim": {"color": (0.91, 0.88, 0.79), "roughness": 0.7, "metallic": 0.0},
    # T-1938: painted sheet tin on a frame wall (2021 Prairie's 'TIN CL. 2ND'); its colour,
    # a dull painted grey, is reconstructed (`parts.gable_upper`)
    "tin_cladding": {"color": (0.40, 0.41, 0.40), "roughness": 0.6, "metallic": 0.2},
}

#: T-1938: what a frame building (`construction: frame`) makes of the kit's masonry roles: its
#: walls are clapboard, and the carriage bay's ring, the sills and the lintels are timber
#: trim boards in the same places and sizes. Everything else (leaves, sash, iron, slate) is
#: the same in either construction.
FRAME_ROLE = {"brick": "clapboard", "arch": "frame_trim", "stone": "frame_trim"}
CONSTRUCTIONS = ("brick", "frame")


class VentilatorRefused(ValueError):
    """A variant asked for a roof ventilator with no source showing one (the restriction)."""


def seed_of(component_id: str, index: int, structure_id: str = "k12_coach_house_kit") -> int:
    """K01's seed rule (k01_contract.json `seed`)."""
    return int(hashlib.sha256(f"{structure_id}|{component_id}|{index}".encode()).hexdigest()[:8], 16)


class Frame:
    """A wall's own frame: s along it from `origin` in direction `t`, y up, n out of its
    outer face along `o` (t x Y = o, so a face wound in the frame keeps its side)."""

    def __init__(self, origin, t, o):
        self.O, self.t, self.o = origin, t, o

    def P(self, p):
        s, y, n = p
        return (self.O[0] + self.t[0] * s + self.o[0] * n, self.O[1] + y,
                self.O[2] + self.t[2] * s + self.o[2] * n)

    def V(self, v):
        return (self.t[0] * v[0] + self.o[0] * v[2], v[1], self.t[2] * v[0] + self.o[2] * v[2])

    def apply(self, m: Mesh, start: int = 0):
        m.pos[start:] = [self.P(p) for p in m.pos[start:]]
        m.nrm[start:] = [self.V(v) for v in m.nrm[start:]]


WORLD_E = Frame((0.0, 0.0, 0.0), (0.0, 0.0, -1.0), X)     # s = -z, n = x: sections across the ridge


def triangulate(outer, holes=()):
    """K09's ear clipping with one fix for walls with many openings. K09 bridges each hole
    to the nearest visible vertex of the ring; when two holes bridge to the same vertex it
    appears in the ring twice, and K09 took whichever copy sorted first, which can splice
    the second bridge in outside the polygon and leave no ear to clip. Here a bridge goes
    only to a copy whose interior wedge the bridge enters."""
    pts = list(outer) + [p for h in holes for p in h]
    ring = list(range(len(outer)))
    if area2(outer) < 0:
        ring.reverse()
    rings, off = [], len(outer)
    for h in holes:
        r = list(range(off, off + len(h)))
        off += len(h)
        if area2(h) > 0:
            r.reverse()
        rings.append(r)
    edges = lambda r: [(r[i], r[(i + 1) % len(r)]) for i in range(len(r))]
    tau = 2 * math.pi

    def inside_wedge(j, m):
        v, p, n = pts[ring[j]], pts[ring[j - 1]], pts[ring[(j + 1) % len(ring)]]
        an = math.atan2(n[1] - v[1], n[0] - v[0])
        ap = math.atan2(p[1] - v[1], p[0] - v[0])
        ad = math.atan2(m[1] - v[1], m[0] - v[0])
        return 1e-12 < (ad - an) % tau < (ap - an) % tau - 1e-12 or (ap - an) % tau < 1e-12

    rings.sort(key=lambda r: -max(pts[i][0] for i in r))
    for k_, hr in enumerate(rings):
        k = max(range(len(hr)), key=lambda j: (pts[hr[j]][0], pts[hr[j]][1]))
        m = pts[hr[k]]
        blockers = edges(ring) + [e for r in rings[k_:] for e in edges(r)]
        best = None
        for j in sorted(range(len(ring)), key=lambda j: (pts[ring[j]][0] - m[0]) ** 2 + (pts[ring[j]][1] - m[1]) ** 2):
            v = pts[ring[j]]
            if not inside_wedge(j, m):
                continue
            if not any(_cross_seg(m, v, pts[a], pts[b]) for a, b in blockers
                       if pts[a] != m and pts[b] != m and pts[a] != v and pts[b] != v):
                best = j
                break
        if best is None:
            raise ValueError("no bridge from a hole to its outline")
        ring = ring[:best + 1] + hr[k:] + hr[:k + 1] + ring[best:]
    tris, V = [], ring[:]
    while len(V) > 3:
        n, cut = len(V), False
        for i in range(n):
            a, b, c = V[i - 1], V[i], V[(i + 1) % n]
            pa, pb, pc = pts[a], pts[b], pts[c]
            if _cr(pa, pb, pc) <= 1e-12:
                continue
            if any(_in_tri(pts[w], pa, pb, pc) for w in V
                   if w not in (a, b, c) and pts[w] not in (pa, pb, pc)):
                continue
            tris.append((a, b, c))
            del V[i]
            cut = True
            break
        if not cut:
            for i in range(n):
                if abs(_cr(pts[V[i - 1]], pts[V[i]], pts[V[(i + 1) % n]])) <= 1e-12:
                    del V[i]
                    cut = True
                    break
        if not cut:
            raise ValueError("triangulation failed")
    if len(V) == 3 and _cr(pts[V[0]], pts[V[1]], pts[V[2]]) > 1e-12:
        tris.append(tuple(V))
    return tris


def face(m: Mesh, outer, hint, holes=()):
    """Mesh.poly, triangulated by the function above."""
    n = _newell(outer)
    if _dot(n, n) < 1e-20:
        return
    n = _unit(n)
    if _dot(n, hint) < 0:
        n = _mul(n, -1)
    au, av = _basis(n)
    flat = lambda ps: [(_dot(p, au), _dot(p, av)) for p in ps]
    allp = list(outer) + [p for h in holes for p in h]
    tris = triangulate(flat(outer), [flat(h) for h in holes])
    base = len(m.pos)
    for p in allp:
        m._vert(p, n, au, av)
    for a, b, c in tris:
        m.idx += [base + a, base + b, base + c]


def slab(m: Mesh, outline, holes, n0, n1, open_edges=()):
    """A wall: `outline` (s, y) carried from n0 to n1 with `holes` cut through it. Its outer
    (n1) and inner (n0) faces go round every hole, a reveal lines each hole, and every edge
    of the outline gets a side face except the `open_edges` (by index), which are left
    open to lie on whatever the wall meets there."""
    outline = list(outline)
    if area2(outline) < 0:
        k = len(outline)
        outline = list(reversed(outline))
        open_edges = {(k - 2 - i) % k for i in open_edges}
    face(m, [(s, y, n1) for s, y in outline], Z, holes=[[(s, y, n1) for s, y in h] for h in holes])
    face(m, [(s, y, n0) for s, y in outline], (0.0, 0.0, -1.0), holes=[[(s, y, n0) for s, y in h] for h in holes])
    for i in range(len(outline)):
        if i in open_edges:
            continue
        a, b = outline[i], outline[(i + 1) % len(outline)]
        out = (b[1] - a[1], -(b[0] - a[0]), 0.0)
        m.poly([(a[0], a[1], n0), (b[0], b[1], n0), (b[0], b[1], n1), (a[0], a[1], n1)], out)
    for h in holes:
        tube(m, h, n0, n1, inward=True)


def sides(m: Mesh, poly2, z0, z1):
    """`prism` without either end: a section run between two walls it dies into (T-2321)."""
    if area2(poly2) < 0:
        poly2 = list(reversed(poly2))
    for i in range(len(poly2)):
        a, b = poly2[i], poly2[(i + 1) % len(poly2)]
        out = (b[1] - a[1], -(b[0] - a[0]), 0.0)
        m.poly([(a[0], a[1], z0), (b[0], b[1], z0), (b[0], b[1], z1), (a[0], a[1], z1)], out)


def segment_arc(s0, s1, head, rise, n=12, extra=0.0):
    """A segmental arch springing at (s0, head) and (s1, head) with `rise`, from s1 over
    the crown to s0, at radius R + extra. Returns the points and (centre, R)."""
    span = s1 - s0
    R = (span * span / 4 + rise * rise) / (2 * rise)
    cs, cy = (s0 + s1) / 2, head + rise - R
    a1 = math.atan2(head - cy, s1 - cs)
    a0 = math.pi - a1
    pts = []
    for i in range(n + 1):
        a = a1 + (a0 - a1) * i / n
        pts.append((cs + (R + extra) * math.cos(a), cy + (R + extra) * math.sin(a)))
    if not extra:
        pts[0], pts[-1] = (s1, head), (s0, head)
    return pts, (cs, cy, R)


class Variant:
    def __init__(self, v, data, origin=(0.0, 0.0, 0.0), index=0, structure_id="k12_coach_house_kit"):
        self.v, self.data, self.O = v, data, origin
        self.P = data["parts"]
        self.seed = seed_of(v["id"], index, structure_id)
        self.pieces: list[Piece] = []
        self.walls: dict = {}
        self.meta: dict = {"openings": [], "stands": []}
        self.frame = v.get("construction", "brick") == "frame"

    def piece(self, name, role, rests, host=None, **meta):
        if self.frame:
            role = FRAME_ROLE.get(role, role)
        p = Piece(name, role, rests, host, **meta)
        self.pieces.append(p)
        return p

    # -- the shell ------------------------------------------------------------------------

    def build(self):
        v, P = self.v, self.P
        if v.get("ventilator") and not P["ventilator"].get("evidence"):
            raise VentilatorRefused(f"{v['id']} asks for a roof ventilator and no source shows one "
                                    "(restriction ventilator_needs_evidence)")
        if v.get("ventilator"):
            raise VentilatorRefused(f"{v['id']}: the kit builds no ventilator; a named target with its "
                                    "evidence authors one")
        W, D = v["width_m"], v["depth_m"]
        t, tp = P["wall"]["brick_m"], P["wall"]["brick_m"]
        # T-1938: a frame building (the sheet's yellow) and a building free at both ends (the
        # sheet's outline clear of both neighbours). A frame building stands free: a party wall
        # is a brick fire wall on the lot line, and the kit's frame is not one. Neither takes a
        # fitting yet: each fitting is drawn against a brick party wall or a brick yard wall
        construction = v.get("construction", "brick")
        if construction not in CONSTRUCTIONS:
            raise ValueError(f"{v['id']}: construction {construction!r} is neither 'brick' nor 'frame'")
        west = v.get("west_end", "party")
        if west not in ("party", "gable"):
            raise ValueError(f"{v['id']}: west_end {west!r} is neither 'gable' nor 'party'")
        if west == "gable" and (v.get("roof_form", "gable") != "gable" or v.get("east_end", "gable") != "gable"):
            raise ValueError(f"{v['id']}: west_end 'gable' needs a gable roof and an east gable (a party wall "
                             "at the east end alone is the kit's own west party wall in mirror image)")
        if construction == "frame":
            if west != "gable" and v.get("roof_form", "gable") == "gable":
                raise ValueError(f"{v['id']}: a frame building stands free, so it takes west_end 'gable' "
                                 "and no party wall")
            t = P["wall"]["frame_m"]
        if construction == "frame" or west == "gable":
            # T-1938: a brick building free at both ends may carry a range on past its east
            # gable (2021 Prairie's one-storey south end): the range stands on the gable and the
            # alley and yard walls' ends, none of which a free west end moves. The other
            # fittings are each drawn against a party wall or its return
            ok = ("range",) if construction == "brick" else ()
            fitted = [k for k in ("ramp", "stair", "lean_to", "wing", "range") if v.get(k) and k not in ok]
            if fitted:
                raise ValueError(f"{v['id']}: the kit fits no {', '.join(fitted)} to a free-standing "
                                 "or frame coach house")
        # T-1938: the east gable's upper part tin-clad (2021 Prairie's, whose 1911 sheet draws the
        # wall between its two-storey body and its one-storey south end in the yellow of frame and
        # letters it 'TIN CL. 2ND'): it stands only over a range, from the range's roof up
        if v.get("gable_upper") not in (None, "tin"):
            raise ValueError(f"{v['id']}: gable_upper {v['gable_upper']!r} is not 'tin'")
        # T-1937: a stone front on the yard wall (2120 Prairie's alley building, whose 1911 sheet
        # draws its brick body with the key's blue stone-front strip along the face toward the
        # house): the yard wall is laid in the kit's dressed stone, the rest stays brick. A frame
        # building has no masonry face to give it
        if v.get("yard_face") not in (None, "stone"):
            raise ValueError(f"{v['id']}: yard_face {v['yard_face']!r} is not 'stone'")
        if v.get("yard_face") and construction == "frame":
            raise ValueError(f"{v['id']}: a frame coach house takes no stone yard face")
        if v.get("gable_upper") and not v.get("range"):
            raise ValueError(f"{v['id']}: gable_upper stands only over a range, from the range's roof up")
        # T-1937: a bay on the alley face (2126 Prairie's alley building, whose 1911 sheet draws
        # its alley wall set back from the alley line over most of its length and stepping out
        # to the line over its south end, against the south party wall). It is drawn against the
        # east party wall under the kit's own gable, so it asks for that shell and no fitting
        bay = v.get("alley_bay")
        if bay:
            if (v.get("roof_form", "gable") != "gable" or v.get("east_end") != "party" or west != "party"
                    or construction != "brick"):
                raise ValueError(f"{v['id']}: an alley bay stands against the east party wall of a brick "
                                 "coach house under the kit's gable, party walls at both ends")
            fitted = [k for k in ("ramp", "stair", "lean_to", "wing", "range") if v.get(k)]
            if fitted:
                raise ValueError(f"{v['id']}: the kit fits no {', '.join(fitted)} beside an alley bay")
            lo, hi = P["alley_bay"]["depth_range_m"]
            if not isinstance(bay.get("depth_m"), (int, float)) or not lo <= bay["depth_m"] <= hi:
                raise ValueError(f"{v['id']}: an alley bay's depth_m must lie inside {lo}-{hi} m")
            if not isinstance(bay.get("length_m"), (int, float)) or not 1.0 + tp <= bay["length_m"] <= W - 2 * tp:
                raise ValueError(f"{v['id']}: an alley bay's length_m must leave the bay at least 1 m "
                                 "inside the party walls")
        B = P["basement"]["depth_m"]
        # T-3308: a named lot may state its own loft height, for a building the sheet counts a
        # storey and a half (1709 Prairie's by the tracks): the loft is a half-storey under the
        # roof, its walls rising only `loft_m` over the carriage room before the eave. The kit's
        # two full storeys stand wherever a record does not say otherwise.
        E = P["storeys"]["ground_m"] + v.get("loft_m", P["storeys"]["loft_m"])
        R = P["roof"]
        # T-2321: a named lot may state its own pitch (a deep coach house would otherwise
        # carry a roof as tall as its walls), and may close its east end with a second party
        # wall where a neighbour's building stands against it, so it has no open gable
        pitch = v.get("pitch_deg", R["pitch_deg"])
        # T-1935: or a hip cut off level at a deck, with no party wall and no gable (1912
        # Prairie's barn, whose roof plan the 1911 sheet draws as a dashed deck line with a
        # diagonal into every corner, its walls standing clear above the one-storey buildings
        # either side); see hip_deck()
        form = v.get("roof_form", "gable")
        if form not in ("gable", "hip_deck", "flat"):
            raise ValueError(f"{v['id']}: roof_form {form!r} is not 'gable', 'hip_deck' or 'flat'")
        if form == "flat":
            # T-1937: four walls carried up past a flat roof as a parapet (see flat())
            if "east_end" in v:
                raise ValueError(f"{v['id']}: a flat roof stands inside four walls, so it takes no east_end")
            fitted = [k for k in ("ramp", "stair", "lean_to", "wing", "range") if v.get(k)]
            if fitted:
                raise ValueError(f"{v['id']}: the kit fits no {', '.join(fitted)} to a flat-roofed coach house")
            east = "flat"
        elif form == "hip_deck":
            if "east_end" in v:
                raise ValueError(f"{v['id']}: a hip_deck roof hips both ends, so it takes no east_end")
            fitted = [k for k in ("ramp", "stair", "lean_to", "wing", "range") if v.get(k)]
            if fitted:
                raise ValueError(f"{v['id']}: the kit fits no {', '.join(fitted)} to a hipped coach house")
            east = "hip"
        else:
            east = v.get("east_end", "gable")
            if east not in ("gable", "party"):
                raise ValueError(f"{v['id']}: east_end {east!r} is neither 'gable' nor 'party'")
        tan = math.tan(math.radians(pitch))
        dr = R["thickness_m"] / math.cos(math.radians(pitch))
        # tw: what stands at the west end before the alley and yard walls begin (the party
        # wall's thickness, or nothing where a gable, a hip end or a flat roof's four walls
        # stand between them)
        tw = tp if east not in ("hip", "flat") and west == "party" else 0.0
        self.dims = dict(W=W, D=D, t=t, tp=tp, B=B, E=E, tan=tan, dr=dr, east=east,
                         west="hip" if east == "hip" else west, tw=tw)
        if east == "hip":
            self.hip_deck()
        elif east == "flat":
            self.flat()
        else:
            self.gabled()
        self.meta["roof"] = {"E": E, "tan": tan, "D": D, "pitch_deg": pitch}
        if east == "hip":
            self.meta["roof"].update(form=form, deck_m=self.meta["deck"]["y"])
        if east == "flat":
            self.meta["roof"].update(form=form, deck_m=self.meta["deck"]["y"], parapet_top=self.meta["deck"]["top"])

        # T-2321: the fittings are the variant's to ask for. The specimen asks for all four;
        # a named lot builds only what its own sheet leaves room for
        for part, build in (("ramp", self.ramp), ("stair", self.stair), ("lean_to", self.lean_to),
                            ("wing", self.wing), ("range", self.range_), ("alley_bay", self.alley_bay)):
            if v.get(part):
                build()
        if v.get("workyard"):
            self.workyard()
        for op in v["openings"]:
            self.fit(op)
        if v.get("ramp") and v.get("wing"):
            self.boards()
        else:
            self.boards_plain()
        self.meta["head"] = max(q[1] for p in self.pieces for q in p.mesh.pos)
        self.stands()
        return self

    def gabled(self):
        """The kit's own shell: the alley and yard walls, the open gable or a second party
        wall at the east end, the party wall on the lot line and the gable roof (T-2320)."""
        v, P, d = self.v, self.P, self.dims
        W, D, t, tp, B, E, tan, dr, east = (d[k] for k in ("W", "D", "t", "tp", "B", "E", "tan", "dr", "east"))
        west, tw = d["west"], d["tw"]
        R = P["roof"]
        yu = lambda s: E + min(s, D - s) * tan          # roof underside, s back from the alley face
        tpe = tp if east == "party" else 0.0
        L = W - tw - tpe

        # the alley wall, the yard wall: full length from the party wall to the open gable
        # (an end that meets a party wall is left open: it lies on the party wall's face; an
        # end at a gable is closed, the gable standing between the two walls' inner faces).
        # Edge 3 is each wall's start (the alley wall's west end, the yard wall's east end)
        alley_open, yard_open = {0}, {0}
        if tw:
            alley_open.add(3)
            yard_open.add(1)
        if tpe:
            alley_open.add(1)
            yard_open.add(3)
        self.wall("alley", Frame((-W / 2 + tw, 0.0, 0.0), X, Z),
                  [(0.0, -B), (L, -B), (L, E), (0.0, E)], t, open_edges=alley_open)
        self.wall("yard", Frame((W / 2 - tpe, 0.0, -D), (-1.0, 0.0, 0.0), (0.0, 0.0, -1.0)),
                  [(0.0, -B), (L, -B), (L, E), (0.0, E)], t, open_edges=yard_open)
        gable_outline = [(t, -B), (D - t, -B), (D - t, E), (D, E), (D / 2, yu(D / 2)), (0.0, E), (t, E)]
        if east == "gable" and v.get("gable_upper"):
            # T-1938: the open gable in two walls on one plane, brick up to the range's roof
            # (its top left open, lying on the upper wall's foot) and tin-clad above it (its foot
            # closed); every other edge lies where the whole gable's does
            h = v["range"].get("height_m", P["range"]["height_m"]) + P["range"]["roof_m"]
            if not 0.0 < h < E:
                raise ValueError(f"{v['id']}: the range's roof at {h} m is not under the eave ({E} m)")
            g = Frame((W / 2, 0.0, 0.0), (0.0, 0.0, -1.0), X)
            self.wall("gable", g, [(t, -B), (D - t, -B), (D - t, h), (t, h)], t, open_edges={0, 1, 2, 3})
            self.wall("gable_upper", g, [(t, h), (D - t, h)] + gable_outline[2:], t,
                      open_edges=set(range(1, 7)), name="gable upper wall", role="tin")
        elif east == "gable":
            # the open gable: between the eave walls below the eave, over their tops above it
            self.wall("gable", Frame((W / 2, 0.0, 0.0), (0.0, 0.0, -1.0), X), gable_outline, t,
                      open_edges=set(range(7)))
        if west == "gable":
            # T-1938: the west gable is the east one turned about the building's middle, so its
            # s counts from the YARD face (an opening on it is placed back from the yard wall)
            self.wall("gable_west", Frame((-W / 2, 0.0, -D), Z, (-1.0, 0.0, 0.0)), gable_outline, t,
                      open_edges=set(range(7)), name="west gable wall")
            self._roof(sec_of=yu)
            return
        # the party wall on the lot line: past both eaves and above the roof by the parapet
        PW = P["party_wall"]
        ret, par = PW["return_m"], PW["parapet_m"]
        Lp = D + 2 * ret
        yt = lambda s: yu(s - ret) + dr + par
        self.wall("party", Frame((-W / 2, 0.0, -D - ret), Z, (-1.0, 0.0, 0.0)),
                  [(0.0, -B), (Lp, -B), (Lp, yt(Lp)), (Lp / 2, yt(Lp / 2)), (0.0, yt(0.0))], tp,
                  open_edges={0})
        xc = -W / 2 + tp / 2
        cop = self.piece("party wall coping", "stone", "rooted", host="party wall")
        sweep(cop.mesh, [(xc, yt(s), s - D - ret) for s in (0.0, Lp / 2, Lp)], X, PW["coping"]["points"],
              closed=True, caps=(True, True))
        if east == "party":
            # the east party wall is the west one turned about the building's middle; T-1937: an
            # alley bay against it carries it out over the bay by the bay's depth, its rake
            # running on down the roof's line (see alley_bay())
            zb = v["alley_bay"]["depth_m"] if v.get("alley_bay") else 0.0
            Lq = Lp + zb
            yq = lambda s: yt(s - zb)
            self.wall("party_east", Frame((W / 2, 0.0, ret + zb), (0.0, 0.0, -1.0), X),
                      [(0.0, -B), (Lq, -B), (Lq, yq(Lq)), (zb + Lp / 2, yq(zb + Lp / 2)), (0.0, yq(0.0))], tp,
                      open_edges={0}, name="east party wall")
            cop = self.piece("east party wall coping", "stone", "rooted", host="east party wall")
            sweep(cop.mesh, [(W / 2 - tp / 2, yt(s), s - D - ret) for s in (0.0, Lp / 2, Lp + zb)], X,
                  PW["coping"]["points"], closed=True, caps=(True, True))

        self._roof(sec_of=yu)

    def _roof(self, sec_of):
        """The roof: one slab across the ridge, dying into each party wall, a verge at each
        gable (both ends capped where both are gables, T-1938)."""
        d, R = self.dims, self.P["roof"]
        W, D, tp, dr, east, west = (d[k] for k in ("W", "D", "tp", "dr", "east", "west"))
        yu = sec_of
        o = R["eave_m"]
        sec = [(-o, yu(-o)), (D / 2, yu(D / 2)), (D + o, yu(D + o)),
               (D + o, yu(D + o) + dr), (D / 2, yu(D / 2) + dr), (-o, yu(-o) + dr)]
        roof = self.piece("roof", "roof", "open")
        if east == "party":     # dying into a party wall at both ends: neither end is capped
            sides(roof.mesh, sec, -W / 2 + tp, W / 2 - tp)
        elif west == "gable":   # T-1938: a verge at both gables, both ends capped
            prism(roof.mesh, sec, -W / 2 - R["verge_m"], W / 2 + R["verge_m"], back=True)
        else:
            prism(roof.mesh, sec, -W / 2 + tp, W / 2 + R["verge_m"], back=False)
        WORLD_E.apply(roof.mesh)

    def hip_deck(self):
        """T-1935: four walls and a hip cut off level at a deck (the variant's `roof_form`
        'hip_deck'). The alley and yard walls run the building's whole length, the two end walls
        stand between them as the gable does, every wall's top level at the eave. The roof is
        one closed slab as thick as the gable's: its underside the plane through each wall's
        outer top edge, rising at the pitch from the eave's overhang to the deck, which is
        `deck_inset_m` in from the wall lines on all four sides (the sheet's dashed deck line),
        flat over the middle; a hip runs up from every corner, at 45 degrees on plan. The deck
        carries a tarred-felt covering let into the slab. Every face of the slab shares its
        edges with its neighbours, so it has no open edge; no wall top rises into it."""
        v, P, d = self.v, self.P, self.dims
        W, D, t, B, E, tan, dr = (d[k] for k in ("W", "D", "t", "B", "E", "tan", "dr"))
        HP, o = P["hip_deck"], P["roof"]["eave_m"]
        k = v.get("deck_inset_m")
        lo, hi = HP["inset_range_m"]
        if not isinstance(k, (int, float)) or not lo <= k <= hi:
            raise ValueError(f"{v['id']}: a hip_deck roof needs deck_inset_m inside {lo}-{hi} m, not {k!r}")
        if min(W, D) - 2 * k < HP["min_deck_m"]:
            raise ValueError(f"{v['id']}: a deck {k} m in from the walls leaves less than "
                             f"{HP['min_deck_m']} m across")
        long_ = [(0.0, -B), (W, -B), (W, E), (0.0, E)]
        self.wall("alley", Frame((-W / 2, 0.0, 0.0), X, Z), long_, t, open_edges={0})
        self.wall("yard", Frame((W / 2, 0.0, -D), (-1.0, 0.0, 0.0), (0.0, 0.0, -1.0)), long_, t, open_edges={0})
        # the end walls between the long walls' inner faces, as the gable stands (no rake)
        end = [(t, -B), (D - t, -B), (D - t, E), (t, E)]
        self.wall("end_east", Frame((W / 2, 0.0, 0.0), (0.0, 0.0, -1.0), X), end, t,
                  open_edges={0, 1, 3}, name="east end wall")
        self.wall("end_west", Frame((-W / 2, 0.0, -D), Z, (-1.0, 0.0, 0.0)), end, t,
                  open_edges={0, 1, 3}, name="west end wall")
        X0, X1, Z0, Z1 = -W / 2 - o, W / 2 + o, -D - o, o
        y0, yd = E - o * tan, E + k * tan          # the underside at the eave's edge, at the deck
        q = o + k

        def ring(a, y):
            return [(X0 + a, y, Z1 - a), (X1 - a, y, Z1 - a), (X1 - a, y, Z0 + a), (X0 + a, y, Z0 + a)]

        lo_o, hi_o, lo_i, hi_i = ring(0.0, y0), ring(0.0, y0 + dr), ring(q, yd), ring(q, yd + dr)
        roof = self.piece("roof", "roof", "open")
        m = roof.mesh
        m.poly(hi_i, Y)
        m.poly(lo_i, (0.0, -1.0, 0.0))
        out = [(0.0, 0.0, 1.0), (1.0, 0.0, 0.0), (0.0, 0.0, -1.0), (-1.0, 0.0, 0.0)]
        for i in range(4):
            j = (i + 1) % 4
            m.poly([hi_o[i], hi_o[j], hi_i[j], hi_i[i]], Y)
            m.poly([lo_o[i], lo_o[j], lo_i[j], lo_i[i]], (0.0, -1.0, 0.0))
            m.poly([lo_o[i], lo_o[j], hi_o[j], hi_o[i]], out[i])
        c, e = HP["deck_covering_m"], HP["covering_in_m"]
        top = yd + dr
        cov = self.piece("roof deck covering", "lean_roof", "rooted", host="roof")
        box(cov.mesh, X0 + q + e, X1 - q - e, top - c, top + c, Z0 + q + e, Z1 - q - e)
        self.meta["deck"] = {"inset_m": k, "y": round(top, 4), "x": (X0 + q, X1 - q), "z": (Z0 + q, Z1 - q)}

    def flat(self):
        """T-1937: four walls carried up past a flat roof as a parapet (the variant's
        `roof_form` 'flat'), for a building a photograph shows with level wall heads and no
        roof seen above them from the ground (2108 and 2110 Prairie's shared coach house, the
        Glessner House photograph of 2014). The alley and yard walls run the building's whole
        length and the two end walls stand between their inner faces, as under the hip and
        deck; every wall rises `parapet_m` above the roof's upper face. The roof is one closed
        slab as thick as the gable's, its upper face level at the eave height E, running into
        the four walls to half their thickness (so it passes through what carries it and lays
        no face on theirs), and a tarred-felt covering is let into it clear of the parapets'
        inner faces. No eave, no gutter on the face: the walls' heads are the building's top."""
        v, P, d = self.v, self.P, self.dims
        W, D, t, B, E, dr = (d[k] for k in ("W", "D", "t", "B", "E", "dr"))
        FP = P["flat"]
        top = E + FP["parapet_m"]
        long_ = [(0.0, -B), (W, -B), (W, top), (0.0, top)]
        self.wall("alley", Frame((-W / 2, 0.0, 0.0), X, Z), long_, t, open_edges={0})
        self.wall("yard", Frame((W / 2, 0.0, -D), (-1.0, 0.0, 0.0), (0.0, 0.0, -1.0)), long_, t, open_edges={0})
        end = [(t, -B), (D - t, -B), (D - t, top), (t, top)]
        self.wall("end_east", Frame((W / 2, 0.0, 0.0), (0.0, 0.0, -1.0), X), end, t,
                  open_edges={0, 1, 3}, name="east end wall")
        self.wall("end_west", Frame((-W / 2, 0.0, -D), Z, (-1.0, 0.0, 0.0)), end, t,
                  open_edges={0, 1, 3}, name="west end wall")
        h = t / 2
        roof = self.piece("roof", "roof", "rooted", host="alley wall")
        box(roof.mesh, -W / 2 + h, W / 2 - h, E - dr, E, -D + h, -h)
        c, e = FP["covering_m"], FP["covering_in_m"]
        cov = self.piece("roof covering", "lean_roof", "rooted", host="roof")
        box(cov.mesh, -W / 2 + t + e, W / 2 - t - e, E - c, E + c, -D + t + e, -t - e)
        self.meta["deck"] = {"y": round(E + c, 4), "top": round(top, 4), "x": (-W / 2 + t, W / 2 - t),
                             "z": (-D + t, -t)}

    def wall(self, key, frame, outline, thick, open_edges=(), name=None, role="brick"):
        name = name or f"{key} wall"
        if key == "yard" and self.v.get("yard_face") == "stone":
            role = "stone"                  # T-1937: the sheet's stone front toward the house
        holes = [self.outline_of(op) for op in self.v["openings"] if op["wall"] == key]
        p = self.piece(name, role, "open", wall=key)
        slab(p.mesh, outline, holes, -thick, 0.0, open_edges)
        frame.apply(p.mesh)
        self.walls[key] = {"frame": frame, "thick": thick, "piece": name, "outline": outline}

    def outline_of(self, op):
        s0, s1, y0, y1 = op["s0"], op["s1"], op["sill"], op["head"]
        if op["kind"] == "carriage":
            arc, _ = segment_arc(s0, s1, y1, self.P["carriage"]["rise_m"])
            return [(s0, y0), (s1, y0)] + arc[:-1] + [(s0, y1)]
        return [(s0, y0), (s1, y0), (s1, y1), (s0, y1)]

    # -- what fills an opening --------------------------------------------------------------

    def fit(self, op):
        if op["wall"] in getattr(self, "frame_walls", ()) and not self.frame:
            # T-1938: an opening on a wing's frame storey takes the frame's timber trim
            self.frame = True
            try:
                return self.fit(op)
            finally:
                self.frame = False
        w = self.walls[op["wall"]]
        fr, O = w["frame"], self.P["opening"]
        s0, s1, y0, y1 = op["s0"], op["s1"], op["sill"], op["head"]
        set_, lf, gap = O["leaf_set_m"], O["leaf_m"], O["meeting_gap_m"]
        n1, n0 = -set_, -set_ - lf
        kind, oid = op["kind"], op["id"]
        self.meta["openings"].append({**op, "thick": w["thick"], "piece": w["piece"]})

        def made(p, start=0):
            fr.apply(p.mesh, start)
            return p

        def strap(leaf, s_hinge, inward, y, length):
            Ld, Wd, Td = self.P["carriage"]["strap"]
            length = min(length, Ld)
            a = s_hinge + 0.03 * inward
            b = a + length * inward
            p = self.piece(f"{leaf.name} strap {round(y - y0, 2)}", "iron", "rooted", host=leaf.name)
            box(p.mesh, min(a, b), max(a, b), y, y + Wd, n1 - 0.006, n1 - 0.006 + Td)
            made(p)

        def pair(top_skip=True, heights=()):
            mid = (s0 + s1) / 2
            for side, (a, b), outer in (("left", (s0, mid - gap / 2), "left"), ("right", (mid + gap / 2, s1), "right")):
                leaf = self.piece(f"{oid} leaf {side}", "timber", "open")
                box(leaf.mesh, a, b, y0, y1, n0, n1, skip=(outer, "bottom", "top") if top_skip else (outer, "bottom"))
                made(leaf)
                for h in heights:
                    strap(leaf, s0 if side == "left" else s1, 1 if side == "left" else -1, y0 + h, 0.75 * (b - a))

        def stone(name, s_a, s_b, y_a, y_b, proud):
            p = self.piece(name, "stone", "open")
            box(p.mesh, s_a, s_b, y_a, y_b, 0.0, proud, skip=("back",))
            made(p)

        if kind == "carriage":
            C = self.P["carriage"]
            pair(heights=C["hinges"])
            arc, (cs, cy, R) = segment_arc(s0, s1, y1, C["rise_m"])
            head = self.piece(f"{oid} head panel", "timber", "open")
            prism(head.mesh, arc, n0, n1, back=True, open_edges=set(range(len(arc) - 1)))
            made(head)
            outer, _ = segment_arc(s0, s1, y1, C["rise_m"], extra=C["ring_m"])
            ring = self.piece(f"{oid} ring", "arch", "open")
            prism(ring.mesh, arc + list(reversed(outer)), 0.0, C["ring_proud_m"], back=False)
            made(ring)
            self.meta["carriage"] = {"clear_m": s1 - s0, "id": oid}
        elif kind == "hatch":
            pair(heights=(0.25, y1 - y0 - 0.31))
            sx, sy, sp = O["sill"]
            stone(f"{oid} sill", s0 - sx, s1 + sx, y0 - sy, y0, sp)
            H = self.P["hoist"]
            bw, bh = H["section"]
            mid = (s0 + s1) / 2
            yb = y1 + H["above_head_m"]
            beam = self.piece(f"{oid} hoist beam", "timber", "rooted", host=w["piece"])
            box(beam.mesh, mid - bw / 2, mid + bw / 2, yb, yb + bh, -H["embed_m"], H["projection_m"])
            made(beam)
            hook = self.piece(f"{oid} hoist hook", "iron", "rooted", host=beam.name)
            e = H["projection_m"] - 0.12
            box(hook.mesh, mid - 0.03, mid + 0.03, yb - 0.25, yb + 0.03, e - 0.03, e + 0.03)
            made(hook)
            self.meta["hoist"] = {"beam": beam.name, "y": yb}
        elif kind in ("door", "dutch"):
            if kind == "door":
                leaf = self.piece(f"{oid} leaf", "timber", "open")
                box(leaf.mesh, s0, s1, y0, y1, n0, n1, skip=("left", "right", "bottom", "top"))
                made(leaf)
                for h in (0.3, y1 - y0 - 0.36):
                    strap(leaf, s0, 1, y0 + h, 0.75 * (s1 - s0))
            else:
                ym = y0 + 1.1
                low = self.piece(f"{oid} lower leaf", "timber", "open")
                box(low.mesh, s0, s1, y0, ym, n0, n1, skip=("left", "right", "bottom"))
                made(low)
                up = self.piece(f"{oid} upper leaf", "timber", "open")
                box(up.mesh, s0, s1, ym, y1, n0, n1, skip=("left", "right", "bottom", "top"))
                made(up)
                strap(low, s0, 1, y0 + 0.3, 0.75 * (s1 - s0))
                strap(up, s0, 1, y1 - 0.36, 0.75 * (s1 - s0))
            lx, ly, lp = O["lintel"]
            stone(f"{oid} lintel", s0 - lx, s1 + lx, y1, y1 + ly, lp)
        elif kind == "sash":
            S = self.P["sash"]
            b, mb = S["bar_m"], S["muntin_m"]
            a1, a0 = -S["set_m"], -S["set_m"] - S["depth_m"]
            sm, ym = (s0 + s1) / 2, (y0 + y1) / 2
            bars = [("stile left", (s0, s0 + b, y0, y1), ("left", "top", "bottom")),
                    ("stile right", (s1 - b, s1, y0, y1), ("right", "top", "bottom")),
                    ("head rail", (s0 + b, s1 - b, y1 - b, y1), ("top", "left", "right")),
                    ("bottom rail", (s0 + b, s1 - b, y0, y0 + b), ("bottom", "left", "right")),
                    ("meeting rail", (s0 + b, s1 - b, ym - mb / 2, ym + mb / 2), ("left", "right")),
                    ("muntin lower", (sm - mb / 2, sm + mb / 2, y0 + b, ym - mb / 2), ("top", "bottom")),
                    ("muntin upper", (sm - mb / 2, sm + mb / 2, ym + mb / 2, y1 - b), ("top", "bottom"))]
            for name, (xa, xb, ya, yb), skip in bars:
                p = self.piece(f"{oid} {name}", "sash", "open")
                box(p.mesh, xa, xb, ya, yb, a0, a1, skip=skip)
                made(p)
            zg = (a0 + a1) / 2
            for k, (xa, xb, ya, yb) in enumerate(((s0 + b, sm - mb / 2, y0 + b, ym - mb / 2),
                                                  (sm + mb / 2, s1 - b, y0 + b, ym - mb / 2),
                                                  (s0 + b, sm - mb / 2, ym + mb / 2, y1 - b),
                                                  (sm + mb / 2, s1 - b, ym + mb / 2, y1 - b))):
                p = self.piece(f"{oid} pane {k + 1}", "glass", "open")
                p.mesh.poly([(xa, ya, zg), (xb, ya, zg), (xb, yb, zg), (xa, yb, zg)], Z)
                made(p)
            sx, sy, sp = O["sill"]
            stone(f"{oid} sill", s0 - sx, s1 + sx, y0 - sy, y0, sp)
            lx, ly, lp = O["lintel"]
            stone(f"{oid} lintel", s0 - lx, s1 + lx, y1, y1 + ly, lp)
        else:
            raise ValueError(f"{oid}: no builder for an opening of kind {kind!r}")

    # -- the ramp to the basement -----------------------------------------------------------

    def ramp(self):
        d, RP, r = self.dims, self.P["ramp"], self.v["ramp"]
        D, B = d["D"], d["B"]
        x0, x1 = r["x0"], r["x0"] + RP["width_m"]
        fall, grade = r["fall_m"], r["grade"]
        run = fall / grade
        zl = -D - RP["landing_m"]
        zt = zl - run
        tw, curb = RP["retaining_m"], RP["curb_m"]
        for side, (a, b) in (("west", (x0 - tw, x0)), ("east", (x1, x1 + tw))):
            p = self.piece(f"ramp retaining wall {side}", "brick", "open")
            box(p.mesh, a, b, -B, curb, zt, -D, skip=("front", "bottom"))
        p = self.piece("ramp", "paving", "open")
        p.mesh.poly([(x0, 0.0, zt), (x0, -fall, zl), (x1, -fall, zl), (x1, 0.0, zt)], Y)
        L = math.hypot(run, fall)
        cw, ch = RP["cleat"]
        n = int((L - 0.3) // RP["cleat_pitch_m"])
        for k in range(1, n + 1):
            q = k * RP["cleat_pitch_m"] / L
            zc = zl - run * q
            yc = -fall + fall * q
            c = self.piece(f"ramp cleat {k}", "timber", "rooted", host="ramp")
            box(c.mesh, x0 + 0.05, x1 - 0.05, yc - ch, yc + ch, zc - cw / 2, zc + cw / 2)
        self.meta["ramp"] = {"x": (x0, x1), "zt": zt, "zl": zl, "fall": fall, "grade": grade, "cleats": n}

    # -- the stair to the loft door ---------------------------------------------------------

    def stair(self):
        d, SP, st = self.dims, self.P["stair"], self.v["stair"]
        W = d["W"]
        g, r, nose, tt = SP["going_m"], st["rise_m"], SP["nosing_m"], SP["tread_m"]
        n = st["risers"]
        yL = n * r
        ss = st["foot_s"]
        sw, sd = SP["stringer"]
        width = SP["width_m"]
        Ll, Lt = SP["landing"]
        c = 0.06
        cosa = g / math.hypot(g, r)
        drop = sd / cosa
        sL0 = ss + (n - 1) * g
        ytop = lambda s: (s - ss) * (r / g) + r + c
        sa = ss - (r + c) * g / r
        sb = sa + drop * g / r
        st_ = ss + (yL - r - c) * g / r
        poly = [(sa, 0.0), (sb, 0.0), (sL0, ytop(sL0) - drop), (sL0, yL), (st_, yL)]
        xs = W / 2
        for name, (a, b), back in (("stringer wall", (xs, xs + sw), False),
                                   ("stringer outer", (xs + width - sw, xs + width), True)):
            p = self.piece(name, "stair", "open")
            prism(p.mesh, poly, a, b, back=back, open_edges={0, 2})
            WORLD_E.apply(p.mesh)
        for k in range(1, n):
            p = self.piece(f"tread {k}", "stair", "open")
            skip = ("left", "right", "back") if k == n - 1 else ("left", "right")
            box(p.mesh, xs + sw, xs + width - sw, k * r - tt, k * r, -(ss + k * g), -(ss + (k - 1) * g - nose),
                skip=skip)
        land = self.piece("landing", "stair", "open")
        xo = xs + width + 0.14
        box(land.mesh, xs, xo, yL - Lt, yL, -(sL0 + Ll), -sL0, skip=("left",))
        pw = 0.08
        hr = SP["rail_m"]
        for k, (za, zb) in enumerate(((-sL0 - pw, -sL0), (-sL0 - Ll, -sL0 - Ll + pw))):
            p = self.piece(f"landing post {k + 1}", "stair", "open")
            box(p.mesh, xo - pw, xo, 0.0, yL - Lt, za, zb, skip=("top", "bottom"))
            p = self.piece(f"rail post {k + 1}", "stair", "open")
            box(p.mesh, xo - pw, xo, yL, yL + hr + 0.15, za, zb, skip=("bottom",))
        ra, rb = xo - pw + 0.01, xo - 0.01
        p = self.piece("landing rail", "stair", "open")
        box(p.mesh, ra, rb, yL + hr + 0.06, yL + hr + 0.12, -sL0 - Ll + pw, -sL0 - pw, skip=("front", "back"))
        p = self.piece("landing end rail", "stair", "open")
        box(p.mesh, xs, xo - pw, yL + hr + 0.06, yL + hr + 0.12, -sL0 - Ll + 0.01, -sL0 - Ll + pw - 0.01,
            skip=("left", "right"))
        sn = 0.10
        newel = self.piece("newel", "stair", "open")
        box(newel.mesh, xo - pw, xo, 0.0, 1.1, -(sn + pw), -sn, skip=("bottom",))
        h = lambda s: (s - ss) * (r / g) + r + hr
        se = sn + pw
        rail = self.piece("handrail", "stair", "open")
        prism(rail.mesh, [(se, h(se) - 0.06), (sL0, h(sL0) - 0.06), (sL0, h(sL0)), (se, h(se))], ra, rb,
              back=True, open_edges={1, 3})
        WORLD_E.apply(rail.mesh)
        self.meta["stair"] = {"risers": n, "rise": r, "going": g, "landing_y": yL, "foot": sa}

    # -- the lean-to and the wing -----------------------------------------------------------

    def lean_to(self):
        d, LP, lv = self.dims, self.P["lean_to"], self.v["lean_to"]
        D = d["D"]
        x0, x1, dl, yh = lv["x0"], lv["x1"], lv["depth_m"], lv["high_m"]
        lt = self.P["wall"]["service_brick_m"]
        tan = math.tan(math.radians(LP["pitch_deg"]))
        yl = yh - dl * tan
        self.wall("lean_to", Frame((x1, 0.0, -D - dl), (-1.0, 0.0, 0.0), (0.0, 0.0, -1.0)),
                  [(0.0, 0.0), (x1 - x0, 0.0), (x1 - x0, yl), (0.0, yl)], lt, open_edges={0},
                  name="lean-to front wall")
        self.wall("lean_to_east", Frame((x1, 0.0, -D), (0.0, 0.0, -1.0), X),
                  [(0.0, 0.0), (dl - lt, 0.0), (dl - lt, yl), (dl, yl), (0.0, yh)], lt,
                  open_edges=set(range(5)), name="lean-to east wall")
        # T-1932: a lean-to may stand on the lot line against the party wall (1730 Prairie's
        # one-storey piece, whose north wall the 1911 sheet draws on the line). Its west wall then
        # stops at the party wall's return, its end standing on the return's end face, and its
        # roof steps round the return: over the return's thickness it starts where the return
        # ends, beyond it it dies into the yard wall; no verge passes the lot line.
        W, tp, ret = d["W"], d["tp"], self.P["party_wall"]["return_m"]
        on_party = abs(x0 + W / 2) < 1e-9
        if not on_party and x0 < -W / 2 + tp:
            raise ValueError(f"{self.v['id']}: a lean-to at x0 {x0} runs into the party wall; stand it "
                             f"on the lot line (x0 {-W / 2}) or clear of the wall")
        sw = dl - ret if on_party else dl
        e, dr = LP["eave_m"], LP["thickness_m"] / math.cos(math.radians(LP["pitch_deg"]))
        ys = yh - (dl - sw) * tan
        self.wall("lean_to_west", Frame((x0, 0.0, -D - dl), Z, (-1.0, 0.0, 0.0)),
                  [(lt, 0.0), (sw, 0.0), (sw, ys), (0.0, yl), (lt, yl)], lt,
                  open_edges=set(range(5)), name="lean-to west wall")
        ye = yh - (dl + e) * tan
        roof = self.piece("lean-to roof", "lean_roof", "open")
        if on_party:
            prism(roof.mesh, [(D, yh), (D + dl + e, ye), (D + dl + e, ye + dr), (D, yh + dr)],
                  x0 + tp, x1 + LP["verge_m"], back=False, open_edges={3})
            yr = yh - ret * tan
            end = self.piece("lean-to roof over the return", "lean_roof", "open")
            prism(end.mesh, [(D + ret, yr), (D + dl + e, ye), (D + dl + e, ye + dr), (D + ret, yr + dr)],
                  x0, x0 + tp, back=True, open_edges={3})
            WORLD_E.apply(end.mesh)
        else:
            prism(roof.mesh, [(D, yh), (D + dl + e, ye), (D + dl + e, ye + dr), (D, yh + dr)],
                  x0 - LP["verge_m"], x1 + LP["verge_m"], back=True, open_edges={3})
        WORLD_E.apply(roof.mesh)

    def alley_bay(self):
        """T-1937: a bay on the alley face against the east party wall (the variant's
        `alley_bay`: `length_m` along the alley wall back from the east party wall's outer face,
        `depth_m` out from the alley wall's face), for a building the 1911 sheet draws with its
        alley wall stepping out to the alley line over one end (2126 Prairie's). The bay is the
        building's own two storeys: its front wall and its end wall stand on the basement floor
        as the shell's walls do, in the shell's brick, the front wall's end lying on the party
        wall's inner face and the end wall's back edge on the alley wall's face. Its roof is a
        lean roof of the gable's own slab at the gable's own pitch, dying into the alley wall
        `gap_m` under the main roof's underside, so it runs on down the main roof's line in
        under the eave and nothing passes through the eave; it is capped by a verge at its open
        end and dies into the party wall at the other. The front wall's head is where the lean
        roof's underside meets its outer face, so the bay's eave stands lower than the shell's
        by the bay's depth at the pitch, and the bay's loft windows sit under it."""
        d, BP, bv = self.dims, self.P["alley_bay"], self.v["alley_bay"]
        W, t, tp, B, E, tan, dr = (d[k] for k in ("W", "t", "tp", "B", "E", "tan", "dr"))
        b, Lb = bv["depth_m"], bv["length_m"]
        x0, x1 = W / 2 - Lb, W / 2 - tp
        yh = E - dr - BP["gap_m"]           # the lean roof's underside at the alley wall's face
        yl = yh - b * tan                   # ... at the bay's outer face: the front wall's head
        self.wall("bay", Frame((x0, 0.0, b), X, Z), [(0.0, -B), (x1 - x0, -B), (x1 - x0, yl), (0.0, yl)], t,
                  open_edges={0, 1}, name="bay front wall")
        self.wall("bay_end", Frame((x0, 0.0, 0.0), Z, (-1.0, 0.0, 0.0)),
                  [(0.0, -B), (b - t, -B), (b - t, yl), (b, yl), (0.0, yh)], t, open_edges=set(range(5)),
                  name="bay end wall")
        e = BP["eave_m"]
        ye = yh - (b + e) * tan
        sec = [(0.0, yh + dr), (-(b + e), ye + dr), (-(b + e), ye), (0.0, yh)]     # anticlockwise
        roof = self.piece("bay roof", "roof", "open")
        # a prism capped at the verge (x0 less the verge) and open where it dies into the party
        # wall (x1); its edge along the alley wall's face (index 3) is left open on that face
        m, za, zb = roof.mesh, x0 - BP["verge_m"], x1
        m.poly([(s, y, za) for s, y in sec], _mul(Z, -1))
        for i in range(len(sec)):
            if i == 3:
                continue
            a, c = sec[i], sec[(i + 1) % len(sec)]
            m.poly([(a[0], a[1], za), (c[0], c[1], za), (c[0], c[1], zb), (a[0], a[1], zb)],
                   (c[1] - a[1], -(c[0] - a[0]), 0.0))
        WORLD_E.apply(m)
        self.meta["alley_bay"] = {"x": (x0, W / 2), "z": (0.0, b), "head": round(yl, 4), "roof_at_wall": round(yh, 4)}

    def wing(self):
        d, WP, wv = self.dims, self.P["wing"], self.v["wing"]
        D = d["D"]
        x0, x1, Lw, yw = wv["x0"], wv["x1"], wv["length_m"], wv["height_m"]
        wt = self.P["wall"]["service_brick_m"]
        if wv.get("upper") or wv.get("end"):
            return self.wing_whole()
        rect = [(0.0, 0.0), (Lw, 0.0), (Lw, yw), (0.0, yw)]
        self.wall("wing_east", Frame((x1, 0.0, -D), (0.0, 0.0, -1.0), X), rect, wt,
                  open_edges=set(range(4)), name="wing east wall")
        self.wall("wing_west", Frame((x0, 0.0, -D - Lw), Z, (-1.0, 0.0, 0.0)), rect, wt,
                  open_edges=set(range(4)), name="wing west wall")
        ov = WP["overhang_m"]
        roof = self.piece("wing roof", "lean_roof", "open")
        box(roof.mesh, x0 - ov, x1 + ov, yw, yw + WP["roof_m"], -D - Lw, -D, skip=("front", "back"))
        self.meta["wing"] = {"z_house": -D - Lw}

    def wing_whole(self):
        """T-1938: a wing that is a building in its own right (2035 Prairie's, whose 1911 sheet
        draws a two-storey range lettered 'BRICK 1ST' between the house's rear range and the
        brick building on the alley, as wide as that building and joined to it). Asked for with
        `end: wall` and, for the sheet's brick first storey with frame above, `upper: frame`:

          end      a closed end wall toward the house, its outer face on the house's rear wall
                   line, so nothing of the wing's inside shows where the house's range is
                   narrower than it; the side walls' ends close flush with it
          upper    each wall in two: brick from grade to `brick_m`, painted clapboard from there
                   to the wing's height, on the same 9-inch line (an opening on the frame storey
                   names wall `<wall>_upper` and takes the frame's timber trim, not stone)
          sides    a side wall on the building's own end line runs flush with it; on the party
                   line it begins at the party wall's return and stands on the return's end face,
                   as a lean-to there does (T-1932), and the roof steps round the return
          roof     flat, flush with every side the building's end lines carry, past a free side
                   by the overhang; it dies into the yard wall under the coach house's eave

        The specimen's connecting wing (neither field) is untouched, byte for byte."""
        d, WP, wv = self.dims, self.P["wing"], self.v["wing"]
        W, D, tp = d["W"], d["D"], d["tp"]
        x0, x1, Lw, yw = wv["x0"], wv["x1"], wv["length_m"], wv["height_m"]
        wt = self.P["wall"]["service_brick_m"]
        upper, end = wv.get("upper"), wv.get("end")
        if upper not in (None, "frame"):
            raise ValueError(f"{self.v['id']}: wing upper {upper!r} is not 'frame'")
        if end != "wall":
            raise ValueError(f"{self.v['id']}: a wing with a frame storey closes its end toward the house "
                             f"(end 'wall'), not {end!r}")
        if self.frame:
            raise ValueError(f"{self.v['id']}: the kit's wing stands against a brick coach house")
        on_party = d["west"] == "party" and abs(x0 + W / 2) < 1e-9
        flush_w = on_party or abs(x0 + W / 2) < 1e-9
        flush_e = abs(x1 - W / 2) < 1e-9
        if x0 < -W / 2 - 1e-9 or x1 > W / 2 + 1e-9 or (not on_party and x0 < -W / 2 + tp - 1e-9 and d["tw"]):
            raise ValueError(f"{self.v['id']}: a wing from x {x0} to {x1} does not stand on the yard wall")
        ret = self.P["party_wall"]["return_m"] if on_party else 0.0
        yb = wv.get("brick_m", yw) if upper else yw
        if upper and not 2.2 <= yb <= yw - 2.0:
            raise ValueError(f"{self.v['id']}: a frame storey over a brick one needs 2.2 m of brick and "
                             f"2.0 m of frame (brick_m {yb}, height_m {yw})")
        if yw + WP["roof_m"] > d["E"] - self.P["roof"]["eave_m"] * d["tan"] - 0.05:
            raise ValueError(f"{self.v['id']}: a wing {yw} m high runs into the coach house's eave")
        fw = set()

        def walls(key, frame, L, name, open_edges, s_from=0.0):
            """One wall of the wing, in two where its upper storey is frame. `open_edges` are
            the full wall's (0 foot, 1 far end, 2 head, 3 near end)."""
            if not upper:
                self.wall(key, frame, [(s_from, 0.0), (L, 0.0), (L, yw), (s_from, yw)], wt,
                          open_edges=open_edges, name=name)
                return
            self.wall(key, frame, [(s_from, 0.0), (L, 0.0), (L, yb), (s_from, yb)], wt,
                      open_edges=open_edges | {2}, name=name)
            self.wall(f"{key}_upper", frame, [(s_from, yb), (L, yb), (L, yw), (s_from, yw)], wt,
                      open_edges=open_edges - {0}, name=f"{name}, frame storey", role="clapboard")
            fw.add(f"{key}_upper")

        # the east side runs from the yard wall (s 0) to the house; the west side from the house
        # (s 0) to the yard wall, or to the return's end face on the party line
        walls("wing_east", Frame((x1, 0.0, -D), (0.0, 0.0, -1.0), X), Lw, "wing east wall",
              {0, 1, 2, 3} - ({1} if end else set()))
        walls("wing_west", Frame((x0, 0.0, -D - Lw), Z, (-1.0, 0.0, 0.0)), Lw - ret, "wing west wall",
              {0, 1, 2, 3} - ({3} if end else set()))
        if end:
            walls("wing_end", Frame((x1, 0.0, -D - Lw), (-1.0, 0.0, 0.0), (0.0, 0.0, -1.0)), x1 - x0 - wt,
                  "wing end wall", {0, 1, 2, 3}, s_from=wt)
        self.frame_walls = getattr(self, "frame_walls", set()) | fw
        ov = WP["overhang_m"]
        r0, r1 = yw, yw + WP["roof_m"]
        xa = x0 + tp if on_party else (x0 if flush_w else x0 - ov)
        xb = x1 if flush_e else x1 + ov
        zh = -D - Lw
        roof = self.piece("wing roof", "lean_roof", "open")
        box(roof.mesh, xa, xb, r0, r1, zh, -D, skip=("front",) + (("left",) if on_party else ()))
        if on_party:
            # over the return's thickness the roof starts at the return's end face
            over = self.piece("wing roof over the return", "lean_roof", "open")
            box(over.mesh, x0, x0 + tp, r0, r1, zh, -D - ret, skip=("front",))
        self.meta["wing"] = {"z_house": -D - Lw, "brick_m": yb if upper else None, "end": bool(end)}

    def range_(self):
        """T-1932: a one-storey brick range carried on along the alley past the open gable
        (1720 Prairie's, which the 1911 sheet and Robinson's 1886 plate both draw south of its
        stable). Its alley wall continues the coach house's alley wall line, its end standing on
        that wall's end; its yard wall's end stands on the gable's face; a closed end wall
        between the two at the far end; a flat roof over all three, flush with the alley face,
        its end dying into the gable and the alley wall's end, past the far end and the yard
        wall by the overhang. Every opening on it is the variant's (walls range_alley,
        range_yard, range_end)."""
        d, RP, rv = self.dims, self.P["range"], self.v["range"]
        W = d["W"]
        if d["east"] != "gable":
            raise ValueError(f"{self.v['id']}: a range stands only against an open gable")
        Lr, Dr = rv["length_m"], rv["depth_m"]
        yr = rv.get("height_m", RP["height_m"])
        rt = self.P["wall"]["service_brick_m"]
        # T-1932: or a range as deep as the coach house (1730 Prairie's, whose yard wall the 1911
        # sheet draws on one line with the stable's): its yard wall's end then stands on the yard
        # wall's end, as its alley wall's does on the alley wall's, and its roof is flush with
        # both faces
        full = abs(Dr - d["D"]) < 1e-9
        if not (rt < d["t"] < Dr < d["D"] - d["t"] or full):
            raise ValueError(f"{self.v['id']}: a range {Dr} m deep does not stand on the gable's face")
        x0 = W / 2
        rect = [(0.0, 0.0), (Lr, 0.0), (Lr, yr), (0.0, yr)]
        self.wall("range_alley", Frame((x0, 0.0, 0.0), X, Z), rect, rt, open_edges={0, 2, 3},
                  name="range alley wall")
        self.wall("range_yard", Frame((x0 + Lr, 0.0, -Dr), (-1.0, 0.0, 0.0), (0.0, 0.0, -1.0)), rect, rt,
                  open_edges={0, 1, 2}, name="range yard wall")
        self.wall("range_end", Frame((x0 + Lr, 0.0, 0.0), (0.0, 0.0, -1.0), X),
                  [(rt, 0.0), (Dr - rt, 0.0), (Dr - rt, yr), (rt, yr)], rt,
                  open_edges=set(range(4)), name="range end wall")
        ov = RP["overhang_m"]
        roof = self.piece("range roof", "lean_roof", "open")
        box(roof.mesh, x0, x0 + Lr + ov, yr, yr + RP["roof_m"], -Dr - (0.0 if full else ov), 0.0, skip=("left",))
        self.meta["range"] = {"x": (x0, x0 + Lr), "depth_m": Dr, "height_m": yr}

    # -- the specimen lot --------------------------------------------------------------------

    def boards(self):
        d = self.dims
        W, D, tp, B = d["W"], d["D"], d["tp"], d["B"]
        ret = self.P["party_wall"]["return_m"]
        rm = self.meta["ramp"]
        (rx0, rx1), zt = rm["x"], rm["zt"]
        hole = [(-W / 2, ret), (-W / 2 + tp, ret), (-W / 2 + tp, 0.0), (W / 2, 0.0), (W / 2, -D), (rx1, -D),
                (rx1, zt), (rx0, zt), (rx0, -D), (-W / 2 + tp, -D), (-W / 2 + tp, -D - ret), (-W / 2, -D - ret)]
        x_lo, x_hi, z_lo, z_hi = -W / 2 - 16.0, W / 2 + 16.0, zt - 14.0, ret + 18.0     # past every stand
        g = self.piece("ground (board)", "ground", "board")
        face(g.mesh, [(x_lo, 0.0, z_hi), (x_hi, 0.0, z_hi), (x_hi, 0.0, z_lo), (x_lo, 0.0, z_lo)], Y,
                    holes=[[(x, 0.0, z) for x, z in hole]])
        f = self.piece("basement floor (board)", "ground", "board")
        f.mesh.poly([(-W / 2 - 0.1, -B, ret + 0.1), (W / 2 + 0.1, -B, ret + 0.1), (W / 2 + 0.1, -B, zt - 0.1),
                     (-W / 2 - 0.1, -B, zt - 0.1)], Y)
        wv = self.v["wing"]
        zh = self.meta["wing"]["z_house"]
        h = self.piece("house rear wall (board)", "backing", "board")
        box(h.mesh, wv["x0"] - 0.7, wv["x1"] + 0.7, 0.0, 4.6, zh - 0.33, zh, skip=("bottom",))
        self.meta["head"] = max(q[1] for p in self.pieces for q in p.mesh.pos)

    def boards_plain(self):
        """The ground and basement floor under a variant with no ramp (T-2321): the ground
        goes round the building's outline, party-wall returns included, and the walls' feet
        stand on the basement floor under it."""
        d = self.dims
        W, D, tp, B = d["W"], d["D"], d["tp"], d["B"]
        ret = self.P["party_wall"]["return_m"]
        east = d["east"] == "party"
        hole = [(-W / 2, ret), (-W / 2 + tp, ret), (-W / 2 + tp, 0.0)]
        bay = self.v.get("alley_bay")
        zb = bay["depth_m"] if bay else 0.0
        if bay:     # T-1937: the ground goes round the alley bay and the party wall carried over it
            hole += [(W / 2 - bay["length_m"], 0.0), (W / 2 - bay["length_m"], zb), (W / 2 - tp, zb)]
        hole += [(W / 2 - tp, 0.0), (W / 2 - tp, ret), (W / 2, ret), (W / 2, -D - ret), (W / 2 - tp, -D - ret),
                 (W / 2 - tp, -D)] if east and not bay else [
                 (W / 2 - tp, zb + ret), (W / 2, zb + ret), (W / 2, -D - ret), (W / 2 - tp, -D - ret),
                 (W / 2 - tp, -D)] if east else [(W / 2, 0.0), (W / 2, -D)]
        hole += [(-W / 2 + tp, -D), (-W / 2 + tp, -D - ret), (-W / 2, -D - ret)]
        if d["east"] in ("hip", "flat") or d["west"] == "gable":   # T-1935, T-1937, T-1938: no party wall, no return
            hole = [(-W / 2, 0.0), (W / 2, 0.0), (W / 2, -D), (-W / 2, -D)]
        wy = self.meta.get("workyard")
        z_far = (wy["z_house"] if wy else -D) - 14.0
        x_lo, x_hi, z_lo, z_hi = -W / 2 - 16.0, W / 2 + 16.0, z_far, ret + 18.0
        g = self.piece("ground (board)", "ground", "board")
        face(g.mesh, [(x_lo, 0.0, z_hi), (x_hi, 0.0, z_hi), (x_hi, 0.0, z_lo), (x_lo, 0.0, z_lo)], Y,
             holes=[[(x, 0.0, z) for x, z in hole]])
        f = self.piece("basement floor (board)", "ground", "board")
        f.mesh.poly([(-W / 2 - 0.1, -B, ret + zb + 0.1), (W / 2 + 0.1, -B, ret + zb + 0.1), (W / 2 + 0.1, -B, -D - ret - 0.1),
                     (-W / 2 - 0.1, -B, -D - ret - 0.1)], Y)

    def workyard(self):
        """The paved workyard behind a coach house on a named lot (T-2321): an apron along
        the yard wall the width of the building between its party walls, and a walk from it
        to the house's rear wall line, so the yard door and the house are joined on paving.
        Both are open slabs whose foot lies on the ground."""
        d, wv, WP = self.dims, self.v["workyard"], self.P["workyard"]
        W, D, tp = d["W"], d["D"], d["tp"]
        east = d["east"] == "party"
        gap = WP["clear_of_walls_m"]
        x0, x1 = -W / 2 + d["tw"] + gap, ((W / 2 - tp) if east else W / 2) - gap
        if d["east"] in ("hip", "flat"):      # T-1935: no party wall: the apron runs the yard wall's length
            x0 = -W / 2 + gap
        if self.v.get("lean_to"):
            # T-1932: the apron starts clear of a lean-to on the yard wall (1730's), not under it
            x0 = max(x0, self.v["lean_to"]["x1"] + gap)
        th = WP["paving_m"]
        za = -D - wv["apron_m"]
        zh = -D - wv["to_house_m"]
        ap = self.piece("workyard apron", "paving", "open")
        box(ap.mesh, x0, x1, 0.0, th, za, -D, skip=("bottom", "front"))
        wa, wb = wv["walk_x"] - WP["walk_m"] / 2, wv["walk_x"] + WP["walk_m"] / 2
        wk = self.piece("workyard walk", "paving", "open")
        box(wk.mesh, wa, wb, 0.0, th, zh, za, skip=("bottom", "front"))
        self.meta["workyard"] = {"z_house": zh, "apron": (x0, x1, za), "walk": (wa, wb), "paving_m": th}

    def stands(self):
        """The study's stands: (name, eye, target, light). Near ones at 2-5 m from the part."""
        d = self.dims
        W, D, E = d["W"], d["D"], d["E"]
        if not (self.v.get("ramp") and self.v.get("stair")):
            return self.stands_plain()
        rm = self.meta["ramp"]
        cx = (rm["x"][0] + rm["x"][1]) / 2
        cb = next(o for o in self.meta["openings"] if o["id"] == "carriage")
        cs = cb["s0"] - (W / 2 - d["tp"]) + (cb["s1"] - cb["s0"]) / 2
        self.meta["stands"] = [
            ("alley front, 14 m", (0.5, 1.6, 14.0), (0.0, 4.2, -3.0), "diffuse"),
            ("alley oblique, 15 m, raking sun", (12.0, 2.0, 9.5), (0.0, 4.0, -3.3), "raking"),
            ("yard side, 17 m", (-2.0, 2.4, -24.0), (0.0, 3.0, -8.0), "diffuse"),
            ("gable and stair, 12 m", (16.0, 1.8, -1.0), (W / 2, 3.6, -3.4), "diffuse"),
            ("from above, 40 degrees", (14.0, 17.0, 12.0), (0.0, 3.0, -6.0), "diffuse"),
            ("carriage bay, 3 m, raking", (cs + 1.4, 1.6, 2.7), (cs, 1.7, 0.0), "raking"),
            ("loft hatch and hoist, 4 m", (cs + 2.6, 3.4, 3.2), (cs, 5.0, 0.3), "diffuse"),
            ("party wall return and coping, 4 m", (-W / 2 - 2.6, E + 2.4, 3.0), (-W / 2, E + 0.4, 0.2), "diffuse"),
            ("stair foot and landing, 4 m", (W / 2 + 3.6, 1.7, 1.2), (W / 2 + 0.5, 1.6, -2.2), "raking"),
            ("ramp to the basement, 4 m", (cx + 2.6, 1.7, rm["zl"] - 4.6), (cx, -0.9, rm["zl"] - 0.8), "diffuse"),
            ("lean-to and its stable door, 4 m", (2.6, 1.7, -D - 5.6), (0.5, 1.6, -D - 2.2), "diffuse"),
            ("wing door, from the workyard, 3 m", (1.2, 1.7, -D - 4.6), (-1.4, 1.5, -D - 3.15), "diffuse"),
        ]
        self.meta["focus"] = [0.0, E / 2, 0.0]

    def stands_plain(self):
        """Stands for a variant with no stair or ramp: the four sides, the roof and the
        alley-face parts close (T-2321)."""
        d = self.dims
        W, D, E = d["W"], d["D"], d["E"]
        cb = next(o for o in self.meta["openings"] if o["kind"] == "carriage")
        hip = d["east"] == "hip"
        flat = d["east"] == "flat"
        cs = cb["s0"] - W / 2 + d["tw"] + (cb["s1"] - cb["s0"]) / 2
        far = D + 10.0
        self.meta["stands"] = [
            ("alley front, 14 m", (0.5, 1.6, 14.0), (0.0, 4.2, -D / 2), "diffuse"),
            ("alley oblique, 15 m, raking sun", (12.0, 2.0, 9.5), (0.0, 4.0, -D / 2), "raking"),
            ("yard side, from the workyard", (-1.0, 1.7, -far), (0.0, 3.5, -D), "diffuse"),
            ("from above, 40 degrees", (14.0, 17.0, 12.0), (0.0, 3.0, -D / 2), "diffuse"),
            ("carriage bay, 3 m, raking", (cs + 1.4, 1.6, 2.7), (cs, 1.7, 0.0), "raking"),
            ("hip and deck from the alley corner, 4 m", (-W / 2 - 2.6, E + 2.4, 3.0), (-W / 2, E + 0.8, 0.0),
             "diffuse") if hip else
            ("parapet and flat roof from the alley corner, 4 m", (-W / 2 - 2.6, E + 2.4, 3.0),
             (-W / 2, E + 0.2, 0.0), "diffuse") if flat else
            ("west gable and verge from the alley corner, 4 m", (-W / 2 - 2.6, E + 2.4, 3.0), (-W / 2, E + 0.8, 0.0),
             "diffuse") if d["west"] == "gable" else
            ("party wall return and coping, 4 m", (-W / 2 - 2.6, E + 2.4, 3.0), (-W / 2, E + 0.4, 0.2), "diffuse"),
        ]
        if self.v.get("range"):
            rx0, rx1 = self.meta["range"]["x"]
            self.meta["stands"].append(("range on the alley, 6 m", ((rx0 + rx1) / 2 + 2.0, 1.6, 6.0),
                                        ((rx0 + rx1) / 2, 1.8, -1.0), "diffuse"))
        self.meta["focus"] = [0.0, E / 2, -D / 2]


def load() -> dict:
    return json.loads(DATA.read_text())


def build_variant(v: dict, data: dict, origin=(0.0, 0.0, 0.0), index: int = 0) -> Variant:
    return Variant(v, data, origin, index).build()


#: The kit's frame (+X along the alley wall, +Y up, +Z out of it into the alley) carried to
#: the renderer's structure frame (+x east, +y up, +z south; docs/GLB-CONTRACT.md) for a
#: coach house whose alley lies on the named side of it (T-2321). Both are rotations.
FACING = {"west": lambda p: (-p[2], p[1], p[0]),     # +Z west, +X south
          "east": lambda p: (p[2], p[1], -p[0])}     # +Z east, +X north


def structure_variant(st: dict, phase: dict, data: dict | None = None) -> Variant:
    """The coach house a k12_coach_house structure record names, built in the kit's frame."""
    data = data or load()
    v = phase["form"]["coach_house"]["value"]
    if v.get("alley_side") not in FACING:
        raise ValueError(f"{st['id']}: alley_side {v.get('alley_side')!r} is not one of {sorted(FACING)}")
    return Variant(v, data, index=0, structure_id=st["id"]).build()


def structure_glb(var: Variant, data: dict, structure_id: str, phase_id: str, scene_ids) -> bytes:
    """The structure's GLB: no boards, turned into the structure frame, its origin the middle
    of the alley wall's outer face at grade — the point the record's position names."""
    turn = FACING[var.v["alley_side"]]
    k = var.v.get("skew_per_m", 0.0)
    if k:
        # T-3309: a lot whose building stands on a slanting line (1637 Prairie's, its alley and
        # yard walls both on the slant of the Illinois Central right-of-way, its end walls on the
        # lot lines) builds the kit on a parallelogram plan: every point is sheared in the
        # ground plane, z' = z - k * x, so each metre along the alley wall away from the party
        # wall's end steps the alley and yard walls k metres back from the alley side. The end
        # walls keep their line across the lot (x is unchanged), and the middle of the alley
        # wall, the record's position, stays where it is (x = 0). A shear is affine with
        # determinant 1, so every piece still meets what it met and no triangle turns over; the
        # kit's own checks are taken on the unsheared build. Normals take the inverse
        # transpose, n' = (n_x + k * n_z, n_y, n_z), made unit again.
        shear_p = lambda p: (p[0], p[1], p[2] - k * p[0])

        def shear_n(n):
            q = (n[0] + k * n[2], n[1], n[2])
            L = math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2]) or 1.0
            return (q[0] / L, q[1] / L, q[2] / L)

        for p in var.pieces:
            p.mesh.pos = [shear_p(q) for q in p.mesh.pos]
            p.mesh.nrm = [shear_n(q) for q in p.mesh.nrm]
        var.meta["stands"] = [(n, shear_p(e), shear_p(a), li) for n, e, a, li in var.meta["stands"]]
        var.meta["focus"] = list(shear_p(var.meta["focus"]))
    if var.v.get("mirror"):
        # T-1932: a lot whose neighbour stands against the OTHER end (1612's stable, built
        # against 1616's party wall, with its open gable and window to the north) builds the
        # kit in mirror image: the kit's x (along the alley) is reversed before the turn, so
        # the party wall lands at the far end. Every opening's s still counts from the party
        # wall's inner face. A reflection turns every triangle inside out, so each is rewound.
        face_on = turn
        turn = lambda p: face_on((-p[0], p[1], p[2]))
        for p in var.pieces:
            ix = p.mesh.idx
            p.mesh.idx = [i for k in range(0, len(ix), 3) for i in (ix[k], ix[k + 2], ix[k + 1])]
    for p in var.pieces:
        p.mesh.pos = [turn(q) for q in p.mesh.pos]
        p.mesh.nrm = [turn(q) for q in p.mesh.nrm]
    name = f"{structure_id}__{phase_id}"
    var.meta["stands"] = [(n, turn(e), turn(a), li) for n, e, a, li in var.meta["stands"]]
    var.meta["focus"] = list(turn(var.meta["focus"]))
    return to_glb([var], data, node_name=name, boards=False, node_extras={
        "structure_id": structure_id, "phase_id": phase_id, "scene_ids": list(scene_ids)},
        extras={"named_target": "T-2321", "structure": f"data/structures/{structure_id}.json"})


def build_kit(data: dict | None = None) -> list[Variant]:
    data = data or load()
    return [build_variant(v, data, index=i) for i, v in enumerate(data["variants"])]


def triangles(var: Variant, include_board: bool = False) -> int:
    return sum(p.mesh.triangles() for p in var.pieces if include_board or p.role not in BOARD_ROLES)


# -- glTF -------------------------------------------------------------------------------------

def to_glb(kit: list[Variant], data: dict, node_name: str | None = None, node_extras: dict | None = None,
           extras: dict | None = None, boards: bool = True) -> bytes:
    """The specimen with its boards by default; a structure in the scene (T-2321) passes its
    node name and extras and `boards=False`, and carries only the materials it draws."""
    bin_ = bytearray()
    views, accessors, meshes, nodes = [], [], [], []

    def view(blob: bytes, target):
        nonlocal bin_
        off = len(bin_)
        bin_ += _pad(blob)
        views.append({"buffer": 0, "byteOffset": off, "byteLength": len(blob), "target": target})
        return len(views) - 1

    def accessor(values, ctype, typ, comps, target, minmax=False):
        flat = [x for v in values for x in (v if comps > 1 else (v,))]
        fmt = {5126: "f", 5125: "I", 5123: "H"}[ctype]
        acc = {"bufferView": view(struct.pack(f"<{len(flat)}{fmt}", *flat), target),
               "componentType": ctype, "count": len(values), "type": typ}
        if minmax:
            acc["min"] = [struct.unpack("<f", struct.pack("<f", min(v[k] for v in values)))[0] for k in range(comps)]
            acc["max"] = [struct.unpack("<f", struct.pack("<f", max(v[k] for v in values)))[0] for k in range(comps)]
        accessors.append(acc)
        return len(accessors) - 1

    mat_names = list(MATERIALS)
    if not boards:
        used = {ROLE_MATERIAL[p.role] for var in kit for p in var.pieces
                if p.role not in BOARD_ROLES and p.mesh.idx}
        mat_names = [n for n in mat_names if n in used]
    materials_out = []
    for n in mat_names:
        m = {"name": f"k12_{n}", "pbrMetallicRoughness": {
            "baseColorFactor": [*[round(c, 4) for c in MATERIALS[n]["color"]], 1.0],
            "metallicFactor": MATERIALS[n]["metallic"], "roughnessFactor": MATERIALS[n]["roughness"]}}
        if MATERIALS[n].get("double"):
            m["doubleSided"] = True
        materials_out.append(m)
    for var in kit:
        by_mat: dict[str, list[Mesh]] = {}
        for role in ROLE_MATERIAL:
            if not boards and role in BOARD_ROLES:
                continue
            for p in var.pieces:
                if p.role == role and p.mesh.idx:
                    by_mat.setdefault(ROLE_MATERIAL[role], []).append(p.mesh)
        prims_out = []
        for name in mat_names:
            if name not in by_mat:
                continue
            pos, nrm, uv, conf, idx = [], [], [], [], []
            seen: dict = {}       # weld: one vertex per (position, normal, uv)
            for m in by_mat[name]:
                for i in m.idx:
                    key = (tuple(round(c, 5) for c in m.pos[i]), tuple(round(c, 4) for c in m.nrm[i]),
                           tuple(round(c, 4) for c in m.uv[i]))
                    if key not in seen:
                        seen[key] = len(pos)
                        pos.append(key[0])
                        nrm.append(key[1])
                        uv.append(key[2])
                        conf.append(m.conf[i])
                    idx.append(seen[key])
            ctype = 5123 if len(pos) < 65536 else 5125
            prims_out.append({"attributes": {
                "POSITION": accessor(pos, 5126, "VEC3", 3, 34962, True),
                "NORMAL": accessor(nrm, 5126, "VEC3", 3, 34962),
                "TEXCOORD_0": accessor(uv, 5126, "VEC2", 2, 34962),
                "_CONFIDENCE": accessor(conf, 5126, "SCALAR", 1, 34962)},
                "indices": accessor(idx, ctype, "SCALAR", 1, 34963),
                "material": mat_names.index(name)})
        meshes.append({"name": node_name or var.v["id"], "primitives": prims_out})
        top = max(q[1] for p in var.pieces for q in p.mesh.pos)
        r4 = lambda q: [round(c, 4) for c in q]
        nodes.append({"name": node_name or var.v["id"], "mesh": len(meshes) - 1, "extras": {**(node_extras or {}),
            "component_id": var.v["id"], "family": "service", "kind": var.v["kind"],
            "seed": var.seed, "origin": r4(var.O),
            "pieces": sum(1 for p in var.pieces if p.role not in BOARD_ROLES),
            "triangles_kit": triangles(var), "triangles_with_board": triangles(var, True),
            "head_m": round(var.meta["head"], 4), "focus": r4(var.meta["focus"]),
            "stands": [{"name": n, "eye": r4(e), "at": r4(a), "light": li} for n, e, a, li in var.meta["stands"]],
            "sockets": {"base": [0.0, 0.0, 0.0], "top": [0.0, round(top, 4), 0.0]}}})
    gltf = {
        "asset": {"version": "2.0", "generator": GENERATOR},
        "scene": 0,
        "scenes": [{"nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": materials_out,
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": len(bin_)}],
        "extras": {"k12": {"data": "data/components/prairie_1904/k12_coach_house.json", "ticket": "T-2320",
                           "contract": "data/components/prairie_1904/k01_contract.json", **(extras or {})}},
    }
    js = _pad(json.dumps(gltf, separators=(",", ":"), sort_keys=True).encode(), b" ")
    body = bytes(bin_)
    total = 12 + 8 + len(js) + 8 + len(body)
    return (struct.pack("<III", 0x46546C67, 2, total) + struct.pack("<I4s", len(js), b"JSON") + js
            + struct.pack("<I4s", len(body), b"BIN\x00") + body)


def main(argv) -> int:
    data = load()
    blob = to_glb(build_kit(data), data)
    out = ROOT / data["specimen"]
    if "--check" in argv:
        if not out.exists() or out.read_bytes() != blob:
            print(f"FAIL {out.relative_to(ROOT)} is not what the generator builds from "
                  f"{DATA.relative_to(ROOT)}: run python3 generators/archetypes/k12_coach_house.py")
            return 1
        print(f"ok   {out.relative_to(ROOT)} is the generator's bytes ({len(blob)} B)")
        return 0
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(blob)
    print(f"wrote {out.relative_to(ROOT)} ({len(blob)} B)")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
