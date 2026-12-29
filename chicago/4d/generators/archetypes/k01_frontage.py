"""A frontage built from K01 components, written straight to glTF — no Blender.

TICKET T-2266: the first assembly built to the Prairie 1904 K01 metric component
contract (`data/components/prairie_1904/k01_contract.json`), beside the canonical
Glessner asset it is measured against.

WHY PURE PYTHON. The contract's measures are about vertices — 1 mm grid identity,
no doubled or back-to-back faces, the envelope on the footprint, metric UVs — and
every one of them is easier to HOLD when this module writes the vertices itself
than when an exporter re-indexes, re-normals and re-orders them. It also keeps
this asset out of `generators/emit.py`, whose bytes are in the input hash of all
704 baked meshes: registering an archetype there would stale the whole town for a
change that moves none of its vertices (the false positive T-1654 split that file
to remove). `generators/k01_emit.py` is the command; `mesh_inputs` hashes this
module and its parameter module, and nothing else, for this archetype.

THE COMPONENTS (k01_contract.json `families`), each built about its own socket:

  k01.wall.street_front     the stone front, its openings cut through it; or, for a
                            record with no `stone_front` (T-2341), a front of the
                            side walls' K03 brick whose openings keep their stone
                            sills, K09 heads or flat lintels, under stone belts
  k01.wall.side.north       the party side against the Glessner court: blank brick; or, on a
                            record naming `north_bays` (T-2342), a corner house's street
                            side, windowed like the south wall
  k01.wall.side.south       common brick, four bays a storey
  k01.wall.rear_service     common brick, two bays a storey; on an all-stone house
                            (T-2788, `construction: "stone"`) the flanks, the rear and
                            every masonry wing are the front's K02 coursing, on its beds
  k01.wall.round_corner     a corner of the front block rounded from grade (T-3006,
                            `round_corner`): the front's stone, coursed on its beds and
                            curved stone by stone, corbelled out to the square in its last
                            course under the cornice, the eave and the gable end; or
                            (T-3314, `to_eave`) on a brick front over a stone basement,
                            carried up to the wall head, its brick in K03's bond round the
                            curve, the hip's eave, cornice and gutter swept round it
  k01.wall.cant             a corner of the main body cut on a canted face (T-3186,
                            `cant_corner`): the front's stone on its beds, its own window
                            column and basement light, the front and the side wall stopped
                            at it, and the cornice, the mansard's rings, the gutter and the
                            curb's cresting turned round it on two mitres
  k01.wall.cant_strip       the light stone strips framing a blank canted face's brick at its
                            two angles (T-3271, `cant_corner.strips`; 1905's)
  k01.wall.wing.*.cut       a rear wing's front corner cut on a face of its own (T-3634,
                            `rear_wings[].cut_corner`; 2021's south wing): the wing's walling
                            from grade to its wall top, its own lights (windows.cut), the
                            roof carried on square over it and closed under on the wall top
  k01.wall.round_arcade     the porch's arcade round that corner (T-2991, the loggia's
                            `round_arcade`): round-headed lights cut through the round's
                            courses into the porch's shadow, each over a colonnette
                            standing as the mouth's columns stand, on a plinth band
  k01.opening.sash_flat     a K06 window (T-2298): reveal, frame, two sashes in two
                            planes, glass, blind, curtain edges and an enclosed dark
                            room, a stone sill with its drip; and a flat lintel
  k01.opening.area_light    the basement lights: K06's three-light fixed area light
  k01.opening.door_leaf     a K07 entrance (T-2304): reveal, threshold, frame, a
                            four-panel leaf with its knob, a two-light transom with
                            the dark hall behind it; and a flat lintel
  k01.stair.straight_stoop  K07's straight stoop: whole equal risers from grade to the
                            threshold between cheek walls, clear of the public walk
  k01.roof.hip              four planes on true hips, fascia and soffit; since
                            T-2293 slated from the K04 library (courses registered
                            at the eave, a cut edge and its underside), copper
                            rolls on every hip and the ridge, a half-round gutter
                            on iron brackets round the eave, outlets, downpipes
                            and shoes over splash stones at grade
  k01.roof.dormer_gable     the front dormer: slated cheeks and roof, a stone face
                            with its sash, bargeboards and verge soffits, copper
                            ridge roll, open valleys, apron and step flashing
  k01.wall.dormer_face      the dormer's face, its sash cut through it
  k01.opening.gable_light   a WALL GABLE's light (T-2428, `k01_wall_gable`): the dormer's
                            face on the wall's plane, K06 lights cut to their own heads
  k01.opening.segmental_arch  the radiating voussoirs over a wall gable's light
  k01.opening.gable_arch    a wall gable's GREAT ARCH (T-2917): its ring of voussoirs on
                            the cornice, the tympanum recessed under it and its round-
                            headed lights cut through that
  k01.wall.gable_colonnette a colonnette between or beside the lights under the great arch
  k01.roof.gable_pinnacle   a wall gable's pinnacle: square shaft, cap and pyramid
  k01.roof.gable_finial     a wall gable's turned finial on the ridge at its apex
  k01.roof.dormer_coping    a dormer gable's stone coping: a street dormer's coped gable
                            (T-3301, `k01_dormer_coping`) — the coping along each rake, a
                            kneeler at each foot, a finial — or a gabled mansard dormer's
                            coping and its crockets (T-3293, `dormer_ornament`)
  k01.roof.wing_dormer      a flank-gabled wing's dormer on its street slope (T-3354,
                            `k01_wing_dormers`): its face with one light, its cheeks and
                            slated roof back to the slope, coped, pinnacled and finialled
  k01.roof.wing_flat_end    the flat tin deck a wing's flank gable stands back from (T-3354)
  k01.opening.sash_round    a mansard crown's round-headed dormer sash (T-2404): K06's
                            round-arched variant in the recess the roof's union cut
  k01.opening.sash_round_hooded
                            a brick street front's round-headed window (T-2410): K06's
                            round sash in a round hole the wall cuts (a rectangle to the
                            spring, strips from the head's curve over it), under the kit's
                            arch band as its hood, with a key block on the crown; or
                            (T-2960) cut segmental on its K06 sash's rise, under K09's
                            cornice hood on two consoles in place of band and key
  k01.opening.sash_round_plain
                            a side wall's round-headed light whose picture shows its head
                            plain (T-2884, 1625's lower lights): the same round hole and
                            K06 sash, under no hood and no brick arch
  k08.*                     a K08 bay (T-2308): `generators/archetypes/k08_bays.py`
                            builds it in its own wall frame and `bay` lays it on
                            its host wall, which carries no opening behind it; a
                            projection may stand flush with a corner and carry a
                            mansard `crown` over it (T-2404)

  and, since T-2289, the stone street front laid from the K02 stone library
  (`data/components/prairie_1904/k02_stone_profiles.json`, read through the record's
  `stone_front`) instead of drawn as one flat face. The kits keep what they build —
  K06 its sills, K09 its heads, aprons and entrance, K07 the stoop, K08 the bay — and
  the walling is laid round them, dressed smooth wherever one of them is seated:

  k01.wall.stone_course     one course of the street front: rock-faced blocks of its
                            own height, each sampling its own window of the fabric
                            (seeded offset and mirror), joints recessed to the
                            mortar, a bevelled arris and sparse chipped corners
  k01.wall.rusticated_base  the base courses, channel-jointed
  k01.wall.coping           the weathered coping over the base: fall, overhang and a
                            drip groove under its nose
  k01.wall.corner_bond      a quoin on the south return, long and short in turn
                            against the front's own corner stone (T-2581: or a straight
                            strip, stone_front.south_return_m, on every course)
  k01.wall.corner_stone     T-3365: the front's low-s corner dressed in stone from a height
                            to the wall head over a brick front, returned on the south wall
                            (street_front_windows.corner_stone; 2009's, off its photograph)
  k01.wall.window_hood      T-3365: a named street light's moulded hood: a drip band with
                            label stops, consoles, a splayed key block in place of its
                            lintel, a carved pendant off its crown (street_front_windows.hoods)
  k01.wall.front_frame      T-3626: a named-window front's stone frame: pilasters, sunk
                            panels under raised borders, corniced hoods and oval lights in
                            moulded rings (street_front_windows.frame; 2013's, off its plate)
  k01.opening.flat_arch     voussoirs over every front opening K09 leaves a flat
                            head (the area lights, the third floor), their joints
                            radiating and each stone's bed turned along its joint

A wall is the cell grid its openings cut, so no face is ever drawn twice and no
cell straddles an opening edge (T-junction free inside the wall). Faces that sit
against another surface — a stone's back on the wall, the stoop's back and
bottom — are not emitted at all: a hidden face is the back-to-back coincidence
the contract's measure refuses.
"""

from __future__ import annotations

import dataclasses
import hashlib
import itertools
import json
import math
import random
import struct
from pathlib import Path

from . import k01_arched_front
from . import k01_mansard_walled
from . import k01_dressings
from . import k03_brick
from . import k09_frontage
from . import k10_frontage
from . import k11_frontage
from . import k14_yard
from . import k01_frontage_params
from .k01_frontage_params import EAVE_FASCIA_M, ROUND_CUT, ROUND_HOODED, STREET_WINDOW, STRIP_FABRICS, wing_walls
from .k01_frontage_params import WING_LINTEL_EAR_M, WING_LINTEL_M, WING_MULLION_PROUD_M, WING_MULLIONED, WING_GROUPED

ROOT = Path(__file__).resolve().parents[2]
LIBRARY = ROOT / "assets" / "textures" / "glessner-v4"
ROOFS = ROOT / "assets" / "textures" / "prairie_1904_roofs"   # K04, T-2292
STONE = ROOT / "assets" / "textures" / "prairie_1904_stone"   # K02, T-2288
GENERATOR = "chicago-4d generators/archetypes/k01_frontage.py (K01, T-2266)"
PENDANT_BED_M = 0.02   # T-3365: a hood's pendant is let this far down into the band it stands on
# T-2358: where a gutter outlet's trail starts, and how far a vertex may lie off a wall's
# plane and still weather as that wall. Reconstructed (L-k14-1808-walls-2358): the swan neck
# meets the wall just under the soffit and wets it either side of the pipe; a K08 bay stands
# up to a metre proud and a reveal goes the wall's thickness in.
K14_OUTLET_BELOW_SOFFIT_M = 0.15
K14_OUTLET_MARGIN_M = 0.03
K14_REACH_OUT_M, K14_REACH_IN_M = 1.2, 1.0
# T-2364: a brick house's stone dressings (its K06 sills, K09 heads and belts, a brick K08
# bay's plinth, bands, sills and heads) weather as the kit's dressed trim, as a stone front's
# trim does: the same cut limestone, whatever wall it sits in
K14_BRICK_HOUSE_TRIM = "dressed_trim"
# T-2359: a K15 stack's plume (k14_condition.json `chimney_soot`) is laid on the covering's
# vertices, so the roof shell is cut with plan rows across the plume's reach: this many to its
# length, each way, which puts a vertex every 0.23 m of 1808's 1.35 m plume. The plume is a
# cone fading linearly to its tip and to its sides, so a vertex grid that fine carries it.
K14_PLUME_ROWS = 6
# a vertex within this of a row is ON it, so no row leaves a sliver the 2 mm weld collapses
K14_ROW_SNAP_M = 0.005

Y = (0.0, 1.0, 0.0)


def _add(a, b):
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def _sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _mul(a, k):
    return (a[0] * k, a[1] * k, a[2] * k)


def _dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _unit(a):
    n = math.sqrt(_dot(a, a))
    return (a[0] / n, a[1] / n, a[2] / n)


def seed_of(structure_id: str, component_id: str, index: int) -> int:
    """k01_contract.json `seed.rule`, verbatim."""
    h = hashlib.sha256(f"{structure_id}|{component_id}|{index}".encode()).hexdigest()
    return int(h[:8], 16)


# The material slots. A fabric names the library image whose `tile_m` the UVs are
# divided by (k01_contract.json scale_uv); the rest are flat colours. Names matter
# to the contract's measure: walls the envelope reads begin with an envelope
# material (`^(granite|brick|limestone_trim|rough_stone_trim|mortar)`), and the
# stoop — which stands proud of the front by metres — must NOT, or the envelope
# would read the stair as wall.
MATERIALS = {
    "rough_stone_trim": {"fabric": "limestone", "color": (0.90, 0.85, 0.76), "roughness": 0.92},
    "brick": {"fabric": "brick", "color": (1.0, 0.985, 0.94), "roughness": 0.9},  # Glessner's brick_buff
    "limestone_trim": {"fabric": "limestone", "color": (1.0, 0.97, 0.90), "roughness": 0.85},
    # T-2289: what a K02 joint is recessed to — Glessner's sandy lime, as the profiles say
    "mortar": {"fabric": "mortar", "color": (1.0, 1.0, 1.0), "roughness": 0.95},
    "stoop_stone": {"fabric": "limestone", "color": (0.95, 0.92, 0.86), "roughness": 0.88},
    "sash": {"color": (0.12, 0.19, 0.14), "roughness": 0.6},
    # T-2298: K06's glass (k06_windows.json parts.glass): one thin blended layer, so the
    # blind, the curtain edges and the dark room read through it
    "glass": {"color": (0.05, 0.065, 0.075), "roughness": 0.04, "alpha": 0.32},
    "backing": {"color": (0.018, 0.017, 0.016), "roughness": 1.0},
    # T-2298: what a K06 window holds behind its glass (k06_windows.json parts)
    "blind": {"color": (0.80, 0.74, 0.60), "roughness": 0.95},
    "curtain": {"color": (0.42, 0.16, 0.13), "roughness": 0.9},
    "door_leaf": {"color": (0.29, 0.17, 0.085), "roughness": 0.62},
    # T-3236: a record's own leaves in their own finish (entrance_kit leaf.color), the joinery's
    # colour until one names it
    "door_leaf_varnish": {"color": (0.29, 0.17, 0.085), "roughness": 0.55},
    # T-2304: K07's hardware (k07_entrances.json parts.hardware): the knob on its rose
    "door_iron": {"color": (0.17, 0.16, 0.15), "roughness": 0.45},
    # T-2310: the K09 kit's carving (capital leaves) apart from its dressed trim
    "carved_trim": {"fabric": "limestone", "color": (0.97, 0.94, 0.87), "roughness": 0.88},
    "fascia": {"color": (0.27, 0.24, 0.20), "roughness": 0.7},
    # T-2293: the K04 roof. The covering's fabric is the record's (roof_covering), so
    # this entry's is only a default; flashing and rainwater are named by fabric.
    "slate_covering": {"fabric": "slate_pennsylvania", "color": (1.0, 1.0, 1.0), "roughness": 0.62},
    # T-2406: a mansard's lower faces when they are slated over a metal upper hip (1620)
    "mansard_slate": {"fabric": "slate_pennsylvania", "color": (1.0, 1.0, 1.0), "roughness": 0.62},
    # T-2841: a rear wing's hipped or gabled roof, in its own K04 slate (rear_wings[].roof).
    # T-2843: a shade rougher than the main roof's, as dormer_stone is off the trim: where
    # a wing is slated in the main roof's own slate (1801's, under its mansard faces) the two
    # were one material in all but name, and the publish path's dedup merged the name away
    "wing_slate": {"fabric": "slate_pennsylvania", "color": (1.0, 1.0, 1.0), "roughness": 0.64},
    # the dormer face: dressed stone a shade off the trim, and a name outside the
    # envelope materials, since the envelope is the walls and not what stands on the roof
    "dormer_stone": {"fabric": "limestone", "color": (0.96, 0.93, 0.86), "roughness": 0.8},
    "k04_copper_sheet": {"fabric": "copper_sheet", "color": (1.0, 1.0, 1.0), "roughness": 0.48, "metallic": 0.3},
    "k04_lead_sheet": {"fabric": "lead_sheet", "color": (1.0, 1.0, 1.0), "roughness": 0.7, "metallic": 0.2},
    "k04_zinc_sheet": {"fabric": "zinc_sheet", "color": (1.0, 1.0, 1.0), "roughness": 0.6, "metallic": 0.3},
    "k04_painted_tin_sheet": {"fabric": "painted_tin_sheet", "color": (1.0, 1.0, 1.0), "roughness": 0.6},
    "iron": {"color": (0.055, 0.055, 0.06), "roughness": 0.55},
    # T-2578: a roof ventilator's galvanized sheet, pale as the 1887-89 prints show it beside
    # the granite; a plain colour, so a pipe costs no texture (the colour is reconstructed)
    "vent_galvanized": {"color": (0.60, 0.61, 0.60), "roughness": 0.5},
    # T-2406: a yard's close-boarded fence, weathered timber (k11_frontage `side_fence`)
    "fence_boards": {"color": (0.40, 0.36, 0.30), "roughness": 0.92},
    # T-3634: a picket fence's pickets, painted pale as 2021's photograph shows them against the
    # snow (k11_frontage `side_pickets`); a plain colour, reconstructed (the picture is monochrome)
    "fence_pickets": {"color": (0.72, 0.71, 0.66), "roughness": 0.8},
    # T-2366: what stands proud of a stone front (keystones, pilasters, a hood, a portico):
    # the dressed stone, under a name outside the envelope materials, since the contract's
    # envelope is the wall and a portico stands metres before it (the stoop's reasoning)
    "dress_stone": {"fabric": "limestone", "color": (0.98, 0.95, 0.88), "roughness": 0.86},
}
# T-2291: the side and rear walls are K03 common brick, not Glessner's courtyard
# brick_buff, and the brick heads, string course and units add their own slots.
MATERIALS.update(k03_brick.MATERIALS)
# T-2308: a K08 bay's own slots. None begins with an envelope material: a bay stands
# proud of its wall by up to a metre, and the contract's envelope is the main range on
# its footprint (the stoop's reasoning, above). Stone bays wear the front's limestone,
# brick bays K03's coursed common-bond panel; dressings, joinery, glass and blinds are
# the house's own slots, so a bay adds no draw call for them. The two bodies differ from
# the walls' slots in roughness alone, and must differ in something: the web derivative
# merges identical materials under one name, which handed the bays to the envelope.
MATERIALS.update({
    "bay_stone": dict(MATERIALS["rough_stone_trim"], roughness=0.9),
    # T-2904: an oriel's apron, in the bay's stone unless its record lays it in the front's
    # (Assembly): a shade rougher than the bay's, the web derivative's reason above
    "bay_apron": dict(MATERIALS["rough_stone_trim"], roughness=0.91),
    "bay_brick": dict(k03_brick.MATERIALS["brick"], roughness=round(k03_brick.MATERIALS["brick"]["roughness"] + 0.02, 2)),
    "bay_copper": {"color": (0.37, 0.52, 0.45), "roughness": 0.45, "metallic": 0.35},
    "bay_tin": {"color": (0.30, 0.22, 0.18), "roughness": 0.7},
    # T-2408: a bay's slated hood, the K08 kit's own slate colour (k08_bays.json `roofs`)
    "bay_slate": {"color": (0.16, 0.17, 0.19), "roughness": 0.75},
    # T-2356: a frame bay's body is painted timber — the library's painted joinery, the
    # sash's dark green paint on boards — over a brick plinth, its bands, sills and heads
    # the fascia's painted trim. No lap is modelled: a bay of the period was boarded and
    # panelled, and its boards are the texture's, not geometry (liberty L-k01-1626-*).
    "bay_frame": {"fabric": "painted_wood", "color": (1.0, 1.0, 1.0), "roughness": 0.78},
    # T-2451: a frame bay's pilaster strips, painted light against its dark boards, as both of
    # 1620's pictures draw them; the colour is the reconstruction's (the pictures are monochrome)
    "bay_strip_paint": {"color": (0.74, 0.70, 0.60), "roughness": 0.74},
})
# T-2313: a K15 stack's soot band (k15_chimneys.json `soot`): the K03 brick darkened, so
# its courses and texture run on through the band; and the clay pot, should a source show one
MATERIALS["chimney_soot"] = dict(k03_brick.MATERIALS["brick"], color=(0.48, 0.40, 0.37))
MATERIALS["chimney_pot"] = {"color": (0.66, 0.36, 0.22), "roughness": 0.8}
# T-3093: a street front's brick toned apart from the side walls' (`street_front_brick`); its
# name begins "brick" because it is the envelope's wall, and its colour is the record's tone
MATERIALS["brick_front"] = dict(k03_brick.MATERIALS["brick"])
# T-2319: the K11 boundary wall's brick. Its own slot for the bays' reason: "brick" is an
# envelope material, and the contract reads grade off its lowest vertex, so a boundary wall
# sunk 0.10 m in it would move the house's origin and stretch its envelope to the street.
MATERIALS["k11_wall_brick"] = dict(k03_brick.MATERIALS["brick"],
                                   roughness=round(k03_brick.MATERIALS["brick"]["roughness"] + 0.04, 2))
# T-2903: an area's walls under grade (k01_rear_section.area), K03 brick under a name outside
# the wall-base materials, for the boundary wall's reason: the brick's lowest vertex is grade
MATERIALS["area_brick"] = dict(k03_brick.MATERIALS["brick"],
                               roughness=round(k03_brick.MATERIALS["brick"]["roughness"] + 0.06, 2))
# T-2360: the K14 yard's ground (k14_yard.py). Glessner's own turf and gravel maps, the
# cinder darker than its drive; the bare earth a flat colour, the K14 study's (104, 90, 70)
# in linear. The front walk's flags are the stoop's stone and take no slot of their own.
MATERIALS["yard_turf"] = {"fabric": "turf", "color": (1.0, 1.0, 1.0), "roughness": 0.96}
MATERIALS["yard_earth"] = {"color": (0.139, 0.102, 0.061), "roughness": 1.0}
MATERIALS["yard_cinder"] = {"fabric": "gravel", "color": (0.52, 0.50, 0.47), "roughness": 0.93}
# T-2369: the white-painted panel behind a frieze light that reads white in its photograph
MATERIALS["frieze_panel"] = {"color": (0.74, 0.73, 0.70), "roughness": 0.6}
# T-2887: louvred shutters at a window over a bay (1637's), read dark in a monochrome
# photograph: a deep painted green, the colour reconstructed (L-k01-1637-bay-dress-2887)
MATERIALS["shutter"] = {"color": (0.045, 0.08, 0.05), "roughness": 0.7}
# K08 role -> slot; `body` is the bay's fabric (bay_stone, bay_brick or bay_frame), `cover`
# its roof's K04 covering. A came is a leaded light's, which no K01 bay glazes.
#: T-2964: a mansard bay's cresting stops this far short of each corner of its curb
CREST_STOP_M = 0.2
#: T-3882: how far a tower's saddle runs out past its wall plane, inside the tower's ring, so its
#: end is enclosed by the tower and no slot opens between the two
SADDLE_PAST_M = 0.05
K08_ROLES = {"wall": "body", "masonry_relief": "body", "reveal": "body", "mullion": "body", "roof_back": "body",
             "plinth": "bay_stone", "band": "bay_stone", "corbel": "bay_stone", "apron": "bay_apron",
             "sill": "bay_stone", "head": "bay_stone", "soffit": "fascia", "fascia": "fascia",
             "frame": "sash", "sash_outer": "sash", "sash_inner": "sash",
             "glass_outer": "glass", "glass_inner": "glass", "blind": "blind",
             "curtain": "curtain", "backing": "backing", "roof": "cover", "finial": "cover",
             "bracket": "fascia",   # T-2408: a hood's consoles and modillions, the eaves' joinery
             "carving": "carved_trim",   # T-2931: a pilaster's carved lozenges
             "iron": "iron",        # T-2525: a bow's balcony rail and a light's grille
             "shutter": "shutter",   # T-1879: a bay light's louvred shutters
             "cheek": "mansard_slate"}  # T-3197: a storey's slated cheeks, the mansard's slate (1827's attic)
SLIVER_M = 0.0025   # T-2308: a bay triangle with an edge shorter than this is a sliver


def _shield_outline():
    """T-3093: a carved shield's outline in a unit box, anticlockwise from its right shoulder
    as the oval's ellipse runs: square shoulders at 0.2 under a level head, and two arcs
    (centred 0.22 across the axis, radius 1.22) drawn in to a point at the foot. Convex, so
    the boss's field is one fan."""
    pts = [(1.0, 0.2), (1.0, 0.6), (1.0, 1.0), (0.5, 1.0), (0.0, 1.0), (-0.5, 1.0), (-1.0, 1.0), (-1.0, 0.6),
           (-1.0, 0.2)]
    c, r = 0.22, 1.22
    end = math.acos(c / r)                     # where an arc meets the axis, under the centre's side
    for k in range(1, 7):                      # the left arc, its centre right of the axis
        t = math.pi + end * k / 6
        pts.append((c + r * math.cos(t), 0.2 + r * math.sin(t)))
    for k in range(5, 0, -1):                  # and the right, back up to the shoulder
        t = -end * k / 6
        pts.append((-c + r * math.cos(t), 0.2 + r * math.sin(t)))
    return tuple((round(x, 6), round(y, 6)) for x, y in pts)


SHIELD_OUTLINE = _shield_outline()


def entrance_cut(p):
    """T-3135: the projection the porch arch is cut into (`cut_by_entrance`), or None: the
    bay, the arched door group, which side of the mouth the bay stands (`left`: its jamb
    inside the bay, the bay to the south), and how far the bay stands proud."""
    bays = [b for b in p.bays if b.get("cut_by_entrance")]
    if not bays:
        return None
    b, = bays
    g = next(g for g in (p.arched_front or {}).get("groups", ()) if g["component"] == "k01.opening.door_leaf")
    (s0, s1, _sp, _r, _f), = g["lights"]
    side = "left" if b["span_m"][0] < s0 < b["span_m"][1] else "right"
    return {"bay": b, "group": g, "side": side, "corner_s_m": b["span_m"][1] if side == "left" else b["span_m"][0],
            "proud_m": max(float(q[1]) for q in b["variant"]["plan"]["points"])}


def _cut_convex(src, hs, eps=1e-7):
    """T-3135: `src`'s triangles less the convex region where dot(n, p) <= c for every (n, c)
    in `hs`: each triangle split into the convex pieces outside one plane after another (the
    rest inside them all is gone), its normal kept and its UVs carried linearly."""
    out = Prim(src.name)
    out.tone_of = src.tone_of
    has_conf, has_tone = len(src.conf) == len(src.pos), len(src.tone) == len(src.pos)

    def clip(poly, n, c, keep_in):
        # a vertex within eps of the plane is inside it, for both halves alike, so a face
        # lying on the plane goes on with the rest and is never emitted twice
        res = []
        for i, a in enumerate(poly):
            b_ = poly[(i + 1) % len(poly)]
            da, db = _dot(n, a[0]) - c, _dot(n, b_[0]) - c
            oa, ob = da > eps, db > eps
            if oa != keep_in:
                res.append(a)
            if oa != ob and abs(da - db) > 1e-12:
                t = da / (da - db)
                res.append((tuple(a[0][j] + (b_[0][j] - a[0][j]) * t for j in range(3)),
                            tuple(a[1][j] + (b_[1][j] - a[1][j]) * t for j in range(2)),
                            a[2] + (b_[2] - a[2]) * t, a[3] + (b_[3] - a[3]) * t))
        return res

    def emit(poly, nrm, conf):
        base = len(out.pos)
        for q, uv, cf, tn in poly:
            out.pos.append(q)
            out.nrm.append(nrm)
            out.uv.append(uv)
            if has_conf:
                out.conf.append(conf)
            if has_tone:
                out.tone.append(tn)
        for i in range(1, len(poly) - 1):
            out.idx += [base, base + i, base + i + 1]

    for t in range(0, len(src.idx), 3):
        ids = src.idx[t:t + 3]
        poly = [(tuple(src.pos[i]), tuple(src.uv[i]), 0.0, src.tone[i] if has_tone else 1.0) for i in ids]
        nrm, conf = src.nrm[ids[0]], (src.conf[ids[0]] if has_conf else None)
        if not any(_dot(n, q[0]) - c > eps for n, c in hs for q in poly):
            continue   # wholly inside the cut
        rest = poly
        for n, c in hs:
            if len(rest) < 3:
                break
            piece = clip(rest, n, c, keep_in=False)
            if len(piece) >= 3:
                emit(piece, nrm, conf)
            rest = clip(rest, n, c, keep_in=True)
    return out
#: T-2914: the cells a coursed front dresses in stone by intent, kept stone over a brick line
DRESSED_CELLS = ("K01.surround", "K01.quoin", "K01.panel")
# T-2356: a frame bay has no stone in it. Its dressings are painted timber (the fascia's
# slot) and its plinth the house's brick carried out under it, as a timber bay on a
# masonry basement stands.
K08_FRAME_ROLES = {"plinth": "bay_brick", "band": "fascia", "corbel": "fascia",
                   "sill": "fascia", "head": "fascia"}
# T-3781: a copper bay (217 E. Twentieth's corner oriel, sheathed in sheet copper in its
# photographs) has no stone in it either: its walls, bands, corbels, apron, sills and heads
# are the sheet that covers it, the K08 copper its roofs already wear.
K08_COPPER_ROLES = {"plinth": "bay_copper", "band": "bay_copper", "corbel": "bay_copper",
                    "apron": "bay_copper", "sill": "bay_copper", "head": "bay_copper"}
K08_COVERS = {"copper_standing_seam": "bay_copper", "copper_sheet": "bay_copper",
              "tin_flat_seam_painted": "bay_tin", "slate_pennsylvania": "bay_slate"}


def _tiles() -> dict:
    lib = json.loads((LIBRARY / "material-library.json").read_text())["materials"]
    out = {m["name"]: tuple(m["tile_m"]) for m in lib} | k03_brick.TILES
    for m in json.loads((ROOFS / "manifest.json").read_text())["materials"]:
        out[m["id"]] = tuple(m["tile_m"])
    for m in json.loads((STONE / "manifest.json").read_text())["materials"]:
        out[m["id"]] = tuple(m["tile_m"])
    return out


def _k04_fabric(fab: str) -> dict | None:
    """A K04 fabric's material.json, or None for a fabric from another library."""
    f = ROOFS / fab / "material.json"
    return json.loads(f.read_text()) if f.exists() else None


def _k02_fabric(fab: str) -> dict | None:
    """A K02 stone fabric's material.json (T-2289), or None."""
    f = STONE / fab / "material.json"
    return json.loads(f.read_text()) if f.exists() else None


def _inset(poly, dist):
    """A convex (s, y) polygon, counter-clockwise, each edge moved inward by its own
    distance (`dist[i]` for the edge from vertex i to i + 1): the moved edges' meets."""
    n = len(poly)
    lines = []
    for i in range(n):
        a, b = poly[i], poly[(i + 1) % n]
        ex, ey = b[0] - a[0], b[1] - a[1]
        ln = math.hypot(ex, ey)
        ex, ey = ex / ln, ey / ln
        lines.append(((a[0] - ey * dist[i], a[1] + ex * dist[i]), (ex, ey)))
    out = []
    for i in range(n):
        (p1, d1), (p2, d2) = lines[i - 1], lines[i]
        den = d1[0] * d2[1] - d1[1] * d2[0]
        t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / den
        out.append((p1[0] + d1[0] * t, p1[1] + d1[1] * t))
    return out


def _lay(rng, a, b, lo, hi, first=None, avoid=()):
    """Cut a run [a, b] into stones of lo..hi metres, the first `first` long when the
    run starts on a bonded corner; joints kept 0.1 m off the course below's where
    twelve draws allow (a straight joint through two courses is the fault to avoid)."""
    best = None
    for _ in range(12):
        cuts, x = [], a
        if first is not None and (b - a - first >= lo or abs(b - a - first) < 1e-9):
            x = a + first
            if b - x > 1e-9:
                cuts.append(x)
        while b - x > hi:
            x += rng.uniform(lo, min(hi, b - x - lo))
            cuts.append(x)
        score = min((abs(c - v) for c in cuts for v in avoid), default=1.0)
        if best is None or score > best[0]:
            best = (score, cuts)
        if score >= 0.1:
            break
    edges = [a, *best[1], b]
    return list(zip(edges[:-1], edges[1:]))


def _images(fab: str) -> dict:
    """The JPEG(s) a fabric embeds: K03's and K04's from their own libraries (base colour
    and OpenGL normal map), the rest Glessner's base colour alone."""
    if fab in k03_brick.IMAGES:
        return k03_brick.IMAGES[fab]
    k04 = _k04_fabric(fab)
    if k04 is not None:
        # T-2293: the relief a raking sun reads on slate courses and dressed copper
        return {"basecolor": ROOFS / fab / k04["web"]["basecolor"],
                "normal": ROOFS / fab / k04["web"]["normal_gl"]}
    k02 = _k02_fabric(fab)
    if k02 is not None:
        # T-2289: and a K02 stone's, for the grain of a rock face and a dressed arris
        return {"basecolor": STONE / fab / k02["web"]["basecolor"],
                "normal": STONE / fab / k02["web"]["normal_gl"]}
    return {"basecolor": LIBRARY / f"{fab}_basecolor.jpg"}


class Prim:
    """One primitive: one material, flat-shaded faces, metric UVs, a confidence."""

    def __init__(self, name: str, tone=None):
        self.name = name
        self.pos, self.nrm, self.uv, self.conf, self.idx = [], [], [], [], []
        self.tone_of, self.tone = tone, []   # T-2291: the soot/damp mask, per vertex

    def face(self, pts, normal, basis, conf):
        """A convex planar polygon. `basis` = (origin, u axis, v axis, tile_u, tile_v,
        offset_u, offset_v): TEXCOORD_0 is metres along each axis over the tile."""
        n = (0.0, 0.0, 0.0)
        for i, a in enumerate(pts):  # Newell: the polygon's own winding
            b = pts[(i + 1) % len(pts)]
            n = _add(n, ((a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]),
                         (a[0] - b[0]) * (a[1] + b[1])))
        if _dot(n, normal) < 0:
            pts = list(reversed(pts))
        o, au, av, tu, tv, ou, ov = basis
        base = len(self.pos)
        for p in pts:
            d = _sub(p, o)
            self.pos.append(p)
            self.nrm.append(normal)
            # glTF's v runs down the image, so height goes in negated: courses upright
            self.uv.append((_dot(d, au) / tu + ou, -_dot(d, av) / tv + ov))
            self.conf.append(conf)
            self.tone.append(self.tone_of(p[1]) if self.tone_of else 1.0)
        for i in range(1, len(pts) - 1):
            self.idx += [base, base + i, base + i + 1]

    def quad(self, a, b, c, d, hint, basis, conf):
        """Two triangles, each with its own true normal turned towards `hint`: a
        strip that is not quite planar (a gutter falling into a mitre) stays honest."""
        for t in ((a, b, c), (a, c, d)):
            n = _cross(_sub(t[1], t[0]), _sub(t[2], t[0]))
            if _dot(n, n) < 1e-18:
                continue
            n = _unit(n)
            self.face(list(t), n if _dot(n, hint) >= 0 else _mul(n, -1), basis, conf)


#: T-2476: the linear colour of each K04 tin paint other than the red oxide its maps are
#: drawn in — weathered black and dark green paint on terne, as a dark roof reads
TIN_PAINT = {"black": (0.030, 0.030, 0.026), "dark_green": (0.022, 0.040, 0.026)}



def k01_mansard_straight_on(st, cid, s, depth):
    """T-2995: which points along wall `cid` (at `s` along it) stand under a straight wall head."""
    import numpy as np
    s = np.asarray(s, dtype=np.float64)
    if cid == "k01.wall.rear_service":
        return np.ones(len(s), dtype=bool)
    if cid == "k01.wall.side.north":   # its s runs from the front
        return s >= depth - st["north_u_m"] - 1e-6
    if cid == "k01.wall.side.south":   # its s runs from the rear
        return s <= st["south_u_m"] + 1e-6
    return np.zeros(len(s), dtype=bool)

class Assembly:
    def __init__(self, structure_id: str, params):
        self.sid = structure_id
        self.p = params
        self.tiles = _tiles()
        self.prims: dict[str, Prim] = {}
        self.components: dict[str, dict] = {}
        self.fabric = {k: v.get("fabric") for k, v in MATERIALS.items()}
        if params.roof:
            self.fabric["slate_covering"] = params.roof["covering"]
            if params.roof.get("lower_covering"):
                self.fabric["mansard_slate"] = params.roof["lower_covering"]
        for w in params.rear_wings:   # T-2841: one slate for every pitched wing (k01_frontage_params)
            if w["roof"]["kind"] not in ("flat", "mansard"):   # T-3713: a mansard wing is the house's slate
                self.fabric["wing_slate"] = w["roof"]["covering"]
        self.soffit_m = None   # set by build(); the soot band hangs from it
        # T-2358: a record that names the K14 condition kit weathers to its own age in 1904
        # instead of wearing K03's fixed full-age mask; its walls are registered by build()
        self.k14, self.k14_walls = None, {}
        # T-2364: the sills a brick house's trails hang from, read before its walls are cut
        self.k14_sills = None
        if params.condition:
            from . import k14_condition
            self.k14 = k14_condition.Condition()
            self.k14_seed = k14_condition.property_seed(structure_id)
            self.k14_built = params.condition["built"]
        self.trim_triangles: dict[str, int] = {}   # T-2310: K09 trim, per kit id
        # T-2289: a coursed stone front lays its walling and its trim in K02 fabrics,
        # whose maps carry their own colour, so the factors go to white
        self.spec = {k: dict(v) for k, v in MATERIALS.items()}
        # T-2369: a record that reads its cornice's paint off a source (1612's dark cornice)
        # paints the eave's timber — fascia, soffit, brackets, bed moulding, frieze — in it
        paint = (params.wall_head or {}).get("paint")
        if paint:
            self.spec["fascia"]["color"] = tuple(float(x) for x in paint["color"])
        # T-2476: a tin covering painted other than its map (K04's paint_alternatives): the
        # map's own mean is taken to the paint's colour, so its seams and wear still read
        if params.roof and params.roof.get("paint"):
            meta = json.loads((_images(self.fabric["slate_covering"])["basecolor"].parent / "material.json").read_text())
            mean = [((c / 255 + 0.055) / 1.055) ** 2.4 for c in meta["mean_basecolor"]]
            self.spec["slate_covering"]["color"] = tuple(
                round(min(1.0, t / m), 4) for t, m in zip(TIN_PAINT[params.roof["paint"]], mean))
        # T-2476: a painted brick house (1620) wears its paint over every brick slot it lays —
        # walls, the pavilion's brick, the stacks and K03's units, the soot left dark — the map still under it
        if params.wall_paint:
            for slot in ("brick", "bay_brick", *(k for k in MATERIALS if k.startswith("brick_unit_"))):
                self.spec[slot]["color"] = tuple(round(c * f, 4) for c, f in zip(self.spec[slot]["color"], params.wall_paint))
                # T-2933: an opaque paint is the slot's colour itself, with no brick map under it;
                # a K03 unit keeps its tint's ratio to the units' mean over it, so the four stay
                # four materials (the web derivative merges identical ones and loses their names)
                if params.wall_paint_opaque:
                    tint = MATERIALS[slot]["color"]
                    if slot.startswith("brick_unit_"):
                        units = [MATERIALS[k]["color"] for k in MATERIALS if k.startswith("brick_unit_")]
                        tint = tuple(t / (math.fsum(u[i] for u in units) / len(units)) for i, t in enumerate(tint))
                    else:
                        tint = (1.0, 1.0, 1.0)
                    self.spec[slot]["color"] = tuple(round(min(1.0, f * t), 4)
                                                     for f, t in zip(params.wall_paint, tint))
                    self.fabric[slot] = None
        # T-3236: the door's leaves in their own finish (1812's dark varnish, as both photographs
        # show them), their frame and the fanlight's bars keeping the joinery's own
        lc = ((params.entrance_kit or {}).get("leaf") or {}).get("color")
        if lc:
            self.spec["door_leaf_varnish"]["color"] = tuple(float(x) for x in lc)
        # T-3244: a house laid in another K03 panel (1700/1706's red-brown) wears it in every
        # slot that wears the common one, each slot's roughness kept as far off the panel's
        # as it was (the web derivative's reason, above), and its units cut from that brick
        if params.service_wall_brick and params.service_wall_brick != k03_brick.PANEL:
            self._k03_panel(params.service_wall_brick, [k for k in MATERIALS if self.fabric[k] == f"k03:{k03_brick.PANEL}"])
        # T-3093: the front's brick toned (1812's), its brick bays with it; T-3244: or laid in
        # its own panel (1708's red-brown over its stone basement)
        self.front_brick = "brick_front" if (params.front_brick_tone or params.front_brick_panel) \
            and not params.face_brick_all_round else "brick"
        if params.front_brick_panel:
            self._k03_panel(params.front_brick_panel, ["brick_front", "bay_brick"], units=False)
        if params.front_brick_tone:
            for slot in ("brick_front", "bay_brick"):
                self.spec[slot]["color"] = tuple(round(c * f, 4) for c, f in
                                                 zip(self.spec[slot]["color"], params.front_brick_tone))
        # T-3385: the palette's face and common bricks (k03_face_brick.json, the record's
        # `face_brick`): the front a shade smoother or rougher than the common it was cut from, and
        # the side and rear walls, their stacks, the area walls and K03's units toned to the
        # house's own common run. A brick front with brick heads carries its units in the front's
        # brick when both are laid in the one panel (the units are one set of slots per house)
        # (an all-round house's front is the walls' own "brick", toned and shifted as a side wall)
        if (self.front_brick == "brick_front" or params.face_brick_all_round) and params.front_brick_roughness:
            for slot in ("brick_front", "bay_brick"):
                self.spec[slot]["roughness"] = round(self.spec[slot]["roughness"] + params.front_brick_roughness, 3)
        units = [k for k in MATERIALS if k.startswith("brick_unit_")]
        unit_tone = params.side_brick_tone
        if params.street_front_trim.get("brick_heads") and self.front_brick == "brick_front" \
                and not params.front_brick_panel:
            unit_tone = params.front_brick_tone
        if params.side_brick_tone:
            for slot in ("brick", "area_brick", "chimney_soot"):
                self.spec[slot]["color"] = tuple(round(c * f, 4) for c, f in
                                                 zip(self.spec[slot]["color"], params.side_brick_tone))
        if params.side_brick_roughness:
            for slot in ("brick", "area_brick"):
                self.spec[slot]["roughness"] = round(self.spec[slot]["roughness"] + params.side_brick_roughness, 3)
        if unit_tone:
            for slot in units:
                self.spec[slot]["color"] = tuple(round(c * f, 4) for c, f in zip(self.spec[slot]["color"], unit_tone))
        if params.stone:
            st = params.stone
            trim = st.get("trim_face", st["trim"])   # T-1881: or the walling's own stone
            for slot, fab, rough in (("rough_stone_trim", st["fabric"], st["fabric_roughness"]),
                                     ("limestone_trim", trim, st["trim_roughness"]),
                                     # T-2366: the dressings proud of the front, the trim's stone
                                     ("dress_stone", trim, round(st["trim_roughness"] + 0.02, 3))):
                self.fabric[slot] = fab
                self.spec[slot] |= {"color": (1.0, 1.0, 1.0), "roughness": rough}
            if st.get("carving_face"):   # the K09 carving cut from the walling's stone too
                self.fabric["carved_trim"] = st["carving_face"]
                self.spec["carved_trim"] = dict(self.spec["carved_trim"], fabric=st["carving_face"],
                                                color=(1.0, 1.0, 1.0),
                                                roughness=round(st["trim_roughness"] + 0.04, 3))
            if st.get("steps_face"):   # and the stoop cut from the walling's stone too
                self.fabric["stoop_stone"] = st["steps_face"]
                self.spec["stoop_stone"] = dict(self.spec["stoop_stone"], fabric=st["steps_face"],
                                                color=(1.0, 1.0, 1.0),
                                                roughness=round(st["fabric_roughness"] + 0.03, 3))
            # T-2350: a bay laid in the front's own stone (`front_stone`) wears its K02 fabric
            # too, a shade rougher so the web derivative keeps the bay's slot its own
            # T-2788: and on an all-stone house every stone bay and a timber bay's plinth
            if st.get("all_round") or any(b["fabric"] == "front_stone" for b in params.bays):
                self.fabric["bay_stone"] = st["fabric"]
                self.spec["bay_stone"] |= {"color": (1.0, 1.0, 1.0), "roughness": round(st["fabric_roughness"] + 0.02, 3)}
        # T-2917: a wall gable the record lays in the front's stone (1811's, smooth ashlar on
        # the plate) wears the front's K02 fabric, a shade rougher than the walling's own slot
        if params.dormer and params.dormer.get("wall_gable", {}).get("face_fabric") == "front_stone":
            if not params.stone:
                raise ValueError("a wall gable in the front's stone needs a stone front")
            self.fabric["dormer_stone"] = params.stone["fabric"]
            self.spec["dormer_stone"] = dict(self.spec["dormer_stone"], fabric=params.stone["fabric"], color=(1.0, 1.0, 1.0),
                                             roughness=round(params.stone["fabric_roughness"] + 0.01, 3))
        # T-3244: painted timber dormers wear the cornice's paint, a shade rougher (a slot of
        # their own still: the web derivative would merge two identical ones by name)
        if params.mansard and params.mansard.get("dormer_fabric") == "painted":
            self.fabric["dormer_stone"] = None
            self.spec["dormer_stone"] = dict(self.spec["fascia"], roughness=round(self.spec["fascia"]["roughness"] + 0.01, 3))
        # T-1881: and the mansard's dormers the record faces in the front's stone (1729's)
        if params.mansard and params.mansard.get("dormer_fabric") == "front_stone":
            if not params.stone:
                raise ValueError("mansard dormers in the front's stone need a stone front")
            self.fabric["dormer_stone"] = params.stone["fabric"]
            self.spec["dormer_stone"] = dict(self.spec["dormer_stone"], fabric=params.stone["fabric"], color=(1.0, 1.0, 1.0),
                                             roughness=round(params.stone["fabric_roughness"] + 0.01, 3))
        # T-2289: what each kit seats on a wall, as (s0, s1, y0, y1, kind) in that wall's
        # frame, keyed by the frame's origin: the coursed front dresses the stone under it
        if params.stone_finish:
            self.spec["sash"]["color"] = (.11,.09,.065)
            for slot in ("stoop_stone", "bay_stone", "carved_trim"):
                fab = params.stone["fabric"] if slot == "bay_stone" else params.stone["trim"]
                self.fabric[slot] = fab
                self.spec[slot] = dict(self.spec[slot], fabric=fab, color=(1.0,1.0,1.0))
        if params.sash_color:   # T-3244: the record's own paint
            self.spec["sash"]["color"] = params.sash_color
        # T-2904: an apron the record lays in the front's stone (1625's print reads it darker
        # than the oriel's dressed walls and stippled, as the rock-faced front is) wears the
        # front's K02 walling, a shade rougher; any other wears the bay's own stone, as it did
        # when the apron was the corbel's role
        if any(b.get("apron_fabric") == "front_stone" for b in params.bays):
            self.fabric["bay_apron"] = params.stone["fabric"]
            self.spec["bay_apron"] = dict(self.spec["bay_apron"], fabric=params.stone["fabric"], color=(1.0, 1.0, 1.0),
                                          roughness=round(params.stone["fabric_roughness"] + 0.03, 3))
        else:
            self.fabric["bay_apron"] = self.fabric["bay_stone"]
            self.spec["bay_apron"] = dict(self.spec["bay_stone"], roughness=round(self.spec["bay_stone"]["roughness"] + 0.01, 3))
        self.footprints: dict[tuple, list] = {}
        self.bay_holes: dict[str, list] = {}   # T-3047: a shallow bay's recesses, by host wall

    def _k03_panel(self, panel, slots, units=True):
        """T-3244: lay `slots` in K03 panel `panel` and, with `units`, cut the units from its brick."""
        new, base = f"k03:{panel}", k03_brick.ROUGHNESS[f"k03:{k03_brick.PANEL}"]
        for k in slots:
            self.fabric[k] = new
            self.spec[k]["roughness"] = round(k03_brick.ROUGHNESS[new] + self.spec[k]["roughness"] - base, 3)
        if units:
            body = f"k03:{k03_brick.PANELS[panel]}"
            for k, tint in k03_brick.unit_tints(k03_brick.PANELS[panel]).items():
                self.fabric[k] = body
                self.spec[k] |= {"color": tint, "roughness": k03_brick.ROUGHNESS[body]}

    def seat(self, frame, pts, kind):
        """Note the (s, y) extent of what a kit laid on a wall's face — its points at or
        proud of the face, in the wall's own frame (s along it, y up, d out of it)."""
        on = [q for q in pts if q[2] > -1e-3]
        if on:
            self.footprints.setdefault(tuple(frame[0]), []).append(
                (min(q[0] for q in on), max(q[0] for q in on), min(q[1] for q in on), max(q[1] for q in on), kind))

    def prim(self, name):
        if name not in self.prims:
            tone = None
            if self.k14 is not None and self.k14_fabric(name):
                tone = lambda y: 1.0   # T-2358: evaluated over every vertex by condition_tones
            elif MATERIALS[name].get("condition"):
                tone = lambda y: k03_brick.tone(y, self.soffit_m)
            self.prims[name] = Prim(name, tone)
        return self.prims[name]

    # -- T-2358: the K14 condition kit --------------------------------------------------
    def k14_fabric(self, name):
        """The K02/K03 fabric id a slot weathers as, or None for a slot the kit leaves alone:
        every K03 brick slot, and the K02 walling and trim of a stone front and its bays."""
        st = self.p.stone
        if MATERIALS[name].get("condition"):   # T-3244: the brick its panel is laid in
            fab = self.fabric[name].removeprefix("k03:")
            return k03_brick.PANELS.get(fab, fab)
        if st and name in ("rough_stone_trim", "bay_stone", "bay_apron"):
            return st["fabric"]
        if st and name == "limestone_trim":
            return st["trim"]
        if name in ("limestone_trim", "bay_stone", "bay_apron"):   # T-2364: a brick house's stone dressings
            return K14_BRICK_HOUSE_TRIM
        return None

    def k14_sources(self, cid):
        """A wall's water-trail sources, in its own frame: every K06 sill seated on it (its
        proud extent, horns and all, the trail hanging from its underside) and every gutter
        outlet whose downpipe runs down it, the trail from just under the soffit where the
        swan neck meets the wall. Sills first along the wall, then outlets: the order is the
        trail's index, and so its draw from the property's seed."""
        O = self.k14_walls[cid][0]
        seated = self.footprints if self.k14_sills is None else self.k14_sills
        sills = sorted((s0, s1, y0) for s0, s1, y0, _, kind in seated.get(tuple(O), [])
                       if kind == "K06.sill")
        out = [{"kind": "sill", "x0": round(s0, 4), "x1": round(s1, 4), "y": round(y0, 4)}
               for s0, s1, y0 in sills]
        r = self.p.rainwater
        if r:
            half = r["pipe_diameter_m"] / 2 + K14_OUTLET_MARGIN_M
            out += [{"kind": "outlet", "x0": round(x["s_m"] - half, 4), "x1": round(x["s_m"] + half, 4),
                     "y": round(self.soffit_m - K14_OUTLET_BELOW_SOFFIT_M, 4)}
                    for x in sorted(r["downpipes"], key=lambda x: x["s_m"]) if x["wall"] == cid]
        return out

    def k14_breaks(self, cid):
        """The rows and columns a wall needs so `_TONE` can carry the kit's layers: the
        kit's own rows (damp top, soot band, each trail's head and foot) and, for each
        trail, its two edges, their soft fall-off and its centre line."""
        L = self.k14_walls[cid][3]
        src = self.k14_sources(cid)
        rows = self.k14.wall_breaks(self.soffit_m, built=self.k14_built, sources=tuple(src), seed=self.k14_seed)
        soft = self.k14.layers["water_trails"]["edge_soft_m"]
        cols = {round(min(max(x, 0.0), L), 4) for t in src
                for x in (t["x0"] - soft, t["x0"], (t["x0"] + t["x1"]) / 2, t["x1"], t["x1"] + soft)}
        return tuple(rows), tuple(sorted(cols))

    def condition_tones(self):
        """Every weathering slot's `_TONE`, once everything is laid: each vertex is read in
        the frame of the wall whose plane it is nearest (on the face, in a reveal, or on a
        kit piece standing proud of it), so its trails and its damp line's wobble are that
        wall's; a vertex off every wall (a boundary wall, a stack over the roof) takes the
        height layers alone."""
        if self.k14 is None:
            return
        import numpy as np
        walls = list(self.k14_walls.items())
        srcs = [tuple(self.k14_sources(cid)) for cid, _ in walls]
        for name in sorted(self.prims):
            pr, fab = self.prims[name], self.k14_fabric(name)
            if fab is None or not pr.pos:
                continue
            P = np.asarray(pr.pos, dtype=np.float64)
            best = np.full(len(P), np.inf)
            on = np.full(len(P), -1)
            xs = np.zeros(len(P))
            for i, (_, (O, R, N, L)) in enumerate(walls):
                v = P - np.asarray(O)
                sv, dv = v @ np.asarray(R), v @ np.asarray(N)
                ok = (sv >= -0.02) & (sv <= L + 0.02) & (dv >= -K14_REACH_IN_M) & (dv <= K14_REACH_OUT_M) \
                    & (np.abs(dv) < best)
                best[ok], on[ok], xs[ok] = np.abs(dv[ok]), i, sv[ok]
            tone = np.ones(len(P))
            st = (self.p.mansard or {}).get("straight")
            for i in range(-1, len(walls)):
                m = on == i
                if m.any():
                    # T-2995: a straight wall has no eave over it; its soot hangs from its parapet's top
                    head = self.soffit_m if not st or i < 0 else np.where(
                        k01_mansard_straight_on(st, walls[i][0], xs[m], self.p.depth_m),
                        self.p.mansard["curb_m"] + st["upstand_m"], self.soffit_m)
                    tone[m] = self.k14.wall_tone(P[m, 1], head, built=self.k14_built, fabric=fab,
                                                 seed=self.k14_seed, x=xs[m] if i >= 0 else 0.0,
                                                 sources=srcs[i] if i >= 0 else ())
            pr.tone = [round(float(t), 4) for t in tone]
        # T-2359: the chimney plume on the slate, leeward of each K15 stack
        pr, plumes = self.prims.get("slate_covering"), self.k14_plumes()
        if pr is not None and pr.pos and plumes:
            P = np.asarray(pr.pos, dtype=np.float64)
            rot = math.radians(self.p.condition["rotation_deg"])
            tone = np.ones(len(P))
            for x0, z0, _ in plumes:
                dxl, dnl = P[:, 0] - x0, z0 - P[:, 2]   # east and north in the house's frame
                tone = tone * self.k14.roof_tone(dxl * math.cos(rot) + dnl * math.sin(rot),
                                                 dnl * math.cos(rot) - dxl * math.sin(rot),
                                                 built=self.k14_built)
            pr.tone = [round(float(t), 4) for t in np.maximum(tone, self.k14.floor)]

    def k14_plumes(self):
        """T-2359: each K15 stack's plume as (x, z, length) in this frame: the stack's centre
        and how far its plume reaches at the house's age. Empty for a record that names no
        condition kit or no K15 stack."""
        if self.k14 is None or not getattr(self, "stacks", None):
            return []
        from .k14_condition import _lerp
        L = _lerp(self.k14.layers["chimney_soot"]["length_m"], self.k14.factor(self.k14_built))
        if L <= 0.0:
            return []
        return [(s["centre"][0], -s["centre"][1], L) for s in self.stacks]

    def k14_roof_rows(self, pts, tris):
        """T-2359: the roof shell cut with the rows a chimney plume needs. The joined shell's
        covering is a few large triangles, and `_TONE` is read at vertices, so a plume a metre
        and a half long has nothing to ride. Each plume's wedge (its bearing, half-angle and
        length, turned into this frame by the record's rotation) is boxed in plan; the covering
        is cut on the box's four sides and, inside it, by the plan lines x = c and z = c,
        K14_PLUME_ROWS to the plume's length. Nothing but covering inside a box is cut, so a
        stack, its flashing and the rest of the roof keep their triangles. A face that a cut
        put a point on the edge of (a flashing, a stack's foot, the covering just outside the
        box) takes that point and is fanned from its centroid, so every edge still has a face
        on each side and the shell stays closed. The K05 solid the gates read (`roof_shell`)
        is the uncut one; this is what is emitted."""
        plumes = self.k14_plumes()
        if not plumes:
            return pts, tris
        import numpy as np
        L = self.k14.layers["chimney_soot"]
        rot = self.p.condition["rotation_deg"]
        P = [tuple(q) for q in pts]
        made = {}

        def point(i, j, axis, c):
            key = (min(i, j), max(i, j), axis, c)
            if key not in made:
                a, b = P[key[0]], P[key[1]]
                t = (c - a[axis]) / (b[axis] - a[axis])
                q = [a[n] + (b[n] - a[n]) * t for n in range(3)]
                q[axis] = c
                made[key] = len(P)
                P.append(tuple(q))
            return made[key]

        def split(ids, axis, c):
            """A convex polygon cut on the plan line `axis` = c: its pieces, one or two."""
            side = [P[i][axis] - c for i in ids]
            if all(x >= -K14_ROW_SNAP_M for x in side) or all(x <= K14_ROW_SNAP_M for x in side):
                return [ids]
            lo, hi = [], []
            for k, i in enumerate(ids):
                j, si, sj = ids[(k + 1) % len(ids)], side[k], side[(k + 1) % len(ids)]
                if abs(si) <= K14_ROW_SNAP_M:
                    lo.append(i)
                    hi.append(i)
                else:
                    (lo if si < 0 else hi).append(i)
                if (si < -K14_ROW_SNAP_M and sj > K14_ROW_SNAP_M) or (si > K14_ROW_SNAP_M and sj < -K14_ROW_SNAP_M):
                    m = point(i, j, axis, c)
                    lo.append(m)
                    hi.append(m)
            return [lo, hi]
        polys = [(list(t[:3]), tuple(t[3:])) for t in tris]
        for x0, z0, length in plumes:
            step = length / K14_PLUME_ROWS
            arc = [L["lee_bearing_deg"] - L["half_angle_deg"] + i for i in range(2 * L["half_angle_deg"] + 1)]
            ring = [(x0, z0)] + [(x0 + length * math.sin(math.radians(b - rot)),
                                  z0 - length * math.cos(math.radians(b - rot))) for b in arc]
            # the box, on whole rows from the stack's centre, and the rows inside it
            box, rows = {}, []
            for axis, c0, k in ((0, x0, 0), (2, z0, 1)):
                i0 = math.floor((min(q[k] for q in ring) - c0) / step)
                i1 = math.ceil((max(q[k] for q in ring) - c0) / step)
                box[axis] = (round(c0 + i0 * step, 4), round(c0 + i1 * step, 4))
                rows += [(axis, round(c0 + i * step, 4)) for i in range(i0 + 1, i1)]
            rows = [(axis, c) for axis in (0, 2) for c in box[axis]] + rows   # its sides first
            nxt = []
            for ids, rest in polys:
                if rest[0] != "covering" or any(
                        max(P[i][axis] for i in ids) <= box[axis][0] + K14_ROW_SNAP_M
                        or min(P[i][axis] for i in ids) >= box[axis][1] - K14_ROW_SNAP_M for axis in (0, 2)):
                    nxt.append((ids, rest))
                    continue
                pieces = [ids]
                for axis, c in rows:
                    inside = []
                    for q in pieces:
                        if c in box[axis] or all(box[ax][0] - K14_ROW_SNAP_M <= P[i][ax] <= box[ax][1] + K14_ROW_SNAP_M
                                                     for i in q for ax in (0, 2)):
                            inside += split(q, axis, c)   # a side cuts the whole face; a row, the box
                        else:
                            inside.append(q)
                    pieces = inside
                nxt += [(q, rest) for q in pieces]
            polys = nxt
        # every edge a made point lies inside takes it, and that face is fanned from its centroid
        new = np.asarray(P[len(pts):], dtype=np.float64)
        out = []
        for ids, rest in polys:
            ring, mended = [], False
            for k, i in enumerate(ids):
                ring.append(i)
                a, b = np.asarray(P[i]), np.asarray(P[ids[(k + 1) % len(ids)]])
                ab = b - a
                t = (new - a) @ ab / (ab @ ab)
                off = np.linalg.norm(new - (a + np.outer(t, ab)), axis=1)
                on = np.nonzero((t > 1e-9) & (t < 1 - 1e-9) & (off < 1e-6))[0]
                if len(on):
                    mended = True
                    ring += [len(pts) + int(n) for n in on[np.argsort(t[on], kind="stable")]]
            if mended:
                c = len(P)
                P.append(tuple(float(np.mean([P[i][n] for i in ring])) for n in range(3)))
                fan = [(c, ring[k], ring[(k + 1) % len(ring)]) for k in range(len(ring))]
            else:
                fan = [(ids[0], ids[k], ids[k + 1]) for k in range(1, len(ids) - 1)]
            for f in fan:
                a, b, c = P[f[0]], P[f[1]], P[f[2]]
                n = _cross(_sub(b, a), _sub(c, a))
                if _dot(n, n) > 1e-14:
                    out.append(f + rest)
        return _weld_shell(P, out)

    def instance(self, cid, family, params, sockets):
        """Register one instance of a component; return its seed."""
        c = self.components.setdefault(cid, {"id": cid, "family": family, "instances": []})
        i = len(c["instances"])
        seed = seed_of(self.sid, cid, i)
        c["instances"].append({"index": i, "seed": seed,
                               "params": {k: round(v, 4) if isinstance(v, float) else v
                                          for k, v in params.items()},
                               "sockets": {k: [round(x, 4) for x in v] for k, v in sockets.items()}})
        return seed

    def basis(self, mat, origin, au, av, seed, phase_u=None, course_v=None):
        fab = self.fabric[mat]
        tu, tv = self.tiles[fab] if fab else (1.0, 1.0)
        if MATERIALS[mat].get("courses"):
            # a coursed fabric (T-2291): v = 0 on a bed joint at grade on every wall, so
            # courses run level round a corner; u is the wall's corner phase, or the
            # seed's whole-module step where no corner sets one
            if phase_u is None:
                phase_u = (seed % 4) / 4.0
            return (origin, au, av, tu, tv, phase_u, 0.0)
        # the seed moves the fabric, so two instances of one component differ
        ov = (seed >> 16) / 65536.0
        if course_v is not None:
            # T-2293: a coursed covering is NOT moved up the slope: its first butt is put
            # on the origin (the eave), by the map's own course phase, so a course is
            # never cut at the eave and every course is a whole exposure
            ov = (-course_v / tv) % 1.0
        return (origin, au, av, tu, tv, (seed & 0xFFFF) / 65536.0, ov)

    @staticmethod
    def cone_slate_uv(src, pitch, tile_u, course_v):
        """T-1890: a K08 cone's covering in metres, round it and up its slope: {vertex: (u, v)}.

        u is the angle round the apex carried out to whole tiles round the eave's circle,
        so the courses close on themselves; the slates narrow toward the apex as a cone's
        tapered slates do. v is the distance up the slope from the eave, its first butt
        put on the eave by the fabric's course phase (`basis`'s course_v). Each K08 face
        owns its vertices, so a face across the angle's seam is unwrapped about its own
        middle, and the apex takes the angle of the face it closes."""
        pos, idx = src.pos, src.idx
        cx, _, cz = max(pos, key=lambda q: q[1])   # the apex
        y0 = min(q[1] for q in pos)
        r = [math.hypot(q[0] - cx, q[2] - cz) for q in pos]
        n = max(1, round(2 * math.pi * max(r) / tile_u))
        k = math.hypot(1.0, pitch) / pitch          # a metre of rise, in metres of slope
        ang = lambda i: math.atan2(pos[i][2] - cz, pos[i][0] - cx)
        out = {}
        for t in range(0, len(idx), 3):
            tri = idx[t:t + 3]
            ph = [ang(i) for i in tri if r[i] > 1e-6]
            mid = math.atan2(math.fsum(math.sin(a) for a in ph), math.fsum(math.cos(a) for a in ph))
            for i in tri:
                a = ang(i) if r[i] > 1e-6 else mid
                a = mid + (a - mid + math.pi) % (2 * math.pi) - math.pi
                out[i] = (a / (2 * math.pi) * n * tile_u, (pos[i][1] - y0) * k - course_v)
        return out

    # -- boxes proud of a wall: front, top, bottom and ends; never the back --------
    def proud_box(self, mat, frame, s0, s1, y0, y1, d, seed, conf):
        O, R, N = frame
        P = lambda s, y, dd: _add(_add(_add(O, _mul(R, s)), _mul(Y, y)), _mul(N, dd))
        b = self.basis(mat, O, R, Y, seed)
        pr = self.prim(mat)
        pr.face([P(s0, y0, d), P(s1, y0, d), P(s1, y1, d), P(s0, y1, d)], N, b, conf)
        bh = self.basis(mat, O, R, N, seed)
        pr.face([P(s0, y1, 0), P(s1, y1, 0), P(s1, y1, d), P(s0, y1, d)], Y, bh, conf)
        pr.face([P(s0, y0, 0), P(s1, y0, 0), P(s1, y0, d), P(s0, y0, d)], _mul(Y, -1), bh, conf)
        be = self.basis(mat, O, N, Y, seed)
        pr.face([P(s0, y0, 0), P(s0, y0, d), P(s0, y1, d), P(s0, y1, 0)], _mul(R, -1), be, conf)
        pr.face([P(s1, y0, 0), P(s1, y0, d), P(s1, y1, d), P(s1, y1, 0)], R, be, conf)

    def proud_rects(self, mat, frame, rects, d, seed, conf):
        """T-3365: one solid `d` proud of a wall whose face is the union of `rects` (s0, s1, y0,
        y1), overlapping or abutting: cut on the grid of their edges, a front face per filled
        cell and a side face on every cell edge between filled and empty, so two pieces of one
        stone (a hood's band and its stops, a pendant's stem and its tiers) share no face."""
        O, R, N = frame
        P = lambda u, y, dd: _add(_add(_add(O, _mul(R, u)), _mul(Y, y)), _mul(N, dd))
        us = sorted({round(v, 6) for r in rects for v in r[:2]})
        ys = sorted({round(v, 6) for r in rects for v in r[2:]})
        fill = [[any(r[0] - 1e-9 <= (us[i] + us[i + 1]) / 2 <= r[1] + 1e-9 and
                     r[2] - 1e-9 <= (ys[j] + ys[j + 1]) / 2 <= r[3] + 1e-9 for r in rects)
                 for j in range(len(ys) - 1)] for i in range(len(us) - 1)]
        on = lambda i, j: 0 <= i < len(us) - 1 and 0 <= j < len(ys) - 1 and fill[i][j]
        pr, bf = self.prim(mat), self.basis(mat, O, R, Y, seed)
        bh, be = self.basis(mat, O, R, N, seed), self.basis(mat, O, N, Y, seed)
        for i in range(len(us) - 1):
            for j in range(len(ys) - 1):
                if not fill[i][j]:
                    continue
                u0, u1, y0, y1 = us[i], us[i + 1], ys[j], ys[j + 1]
                pr.face([P(u0, y0, d), P(u1, y0, d), P(u1, y1, d), P(u0, y1, d)], N, bf, conf)
                if not on(i, j + 1):
                    pr.face([P(u0, y1, 0), P(u1, y1, 0), P(u1, y1, d), P(u0, y1, d)], Y, bh, conf)
                if not on(i, j - 1):
                    pr.face([P(u0, y0, 0), P(u1, y0, 0), P(u1, y0, d), P(u0, y0, d)], _mul(Y, -1), bh, conf)
                if not on(i - 1, j):
                    pr.face([P(u0, y0, 0), P(u0, y0, d), P(u0, y1, d), P(u0, y1, 0)], _mul(R, -1), be, conf)
                if not on(i + 1, j):
                    pr.face([P(u1, y0, 0), P(u1, y0, d), P(u1, y1, d), P(u1, y1, 0)], R, be, conf)

    def key_block(self, mat, frame, s, y0, k, seed, conf):
        """T-3297: a tapered stone key standing `proud_m` out of the wall, its foot `foot_m`
        across on y0, widening to `top_m` at its top `height_m` up, its top corners cut
        `chamfer_m` (1700-1706's keys over their upper lights, Chicagology's photograph)."""
        O, R, N = frame
        P = lambda u, y, dd: _add(_add(_add(O, _mul(R, u)), _mul(Y, y)), _mul(N, dd))
        b, t, h, d, c = k["foot_m"] / 2, k["top_m"] / 2, k["height_m"], k["proud_m"], k["chamfer_m"]
        outline = [(s - b, y0), (s + b, y0), (s + t, y0 + h - c), (s + t - c, y0 + h),
                   (s - t + c, y0 + h), (s - t, y0 + h - c)]
        if c <= 0:
            outline = [outline[0], outline[1], (s + t, y0 + h), (s - t, y0 + h)]
        pr = self.prim(mat)
        pr.face([P(u, y, d) for u, y in outline], N, self.basis(mat, O, R, Y, seed), conf)
        for i, (u0, ya) in enumerate(outline):
            u1, yb = outline[(i + 1) % len(outline)]
            out = _unit(_add(_mul(R, yb - ya), _mul(Y, -(u1 - u0))))
            pr.face([P(u0, ya, 0), P(u1, yb, 0), P(u1, yb, d), P(u0, ya, d)], out,
                    self.basis(mat, O, _unit(_add(_mul(R, u1 - u0), _mul(Y, yb - ya))), N, seed), conf)

    # -- k01.wall.* ----------------------------------------------------------------
    def wall(self, cid, mat, O, R, length, height, thickness, holes, extra_breaks=(), bands=(), gaps=(), cols=(),
             construction="masonry"):
        p = self.p
        N = _cross(R, Y)
        conf = p.worst_conf("footprint", "stories", "storey_heights_m", "construction")
        seed = self.instance(cid, "wall", {"length_m": length, "height_m": height,
                                           "thickness_m": thickness, "construction": construction,
                                           "openings": len(holes)},
                             {"base": O, "top": _add(O, _mul(Y, height))})
        P = lambda s, y, d: _add(_add(_add(O, _mul(R, s)), _mul(Y, y)), _mul(N, d))
        sb = _breaks({0.0, length, *cols, *[e for h in holes for e in (h[0], h[1])]})
        yb = _breaks({0.0, height, *extra_breaks, *[e for h in holes for e in (h[2], h[3])]})
        # T-2410: a round-headed hole (s0, s1, sill, spring, its head right -> left) is cut as
        # a rectangle to its spring; over it, up to the first row clear of its crown, the
        # cells are left out and strips from the head's curve to that row fill them (K08's
        # wall_cells), so the reveal K06 builds on the same curve meets the wall edge to edge
        over = [(h[0], h[1], h[3], next(y for y in yb if y > max(q[1] for q in h[4]) + 0.01), h[4])
                for h in holes if len(h) > 4]
        phase = None
        if MATERIALS[mat].get("courses"):  # T-2291: the bond turns the quoin
            phase = k03_brick.phase_u(cid, length, self.tiles[self.fabric[mat] or MATERIALS[mat]["fabric"]][0])
        b = self.basis(mat, O, R, Y, seed, phase)
        pr = self.prim(mat)
        for i in range(len(sb) - 1):
            for j in range(len(yb) - 1):
                sc, yc = (sb[i] + sb[i + 1]) / 2, (yb[j] + yb[j + 1]) / 2
                if any(h[0] < sc < h[1] and h[2] < yc < h[3] for h in holes):
                    continue
                if any(s0 < sc < s1 and sp < yc < top for s0, s1, sp, top, _c in over):
                    continue
                pr.face([P(sb[i], yb[j], 0), P(sb[i + 1], yb[j], 0),
                         P(sb[i + 1], yb[j + 1], 0), P(sb[i], yb[j + 1], 0)], N, b, conf)
        for _s0, _s1, _sp, top, curve in over:
            for q0, q1 in zip(curve, curve[1:]):    # q0 right of q1
                pr.face([P(q1[0], q1[1], 0), P(q0[0], q0[1], 0), P(q0[0], top, 0), P(q1[0], top, 0)], N, b, conf)
        for band in bands:  # belt courses, part of the wall component
            y0, y1, proud = band[:3]
            # T-3184: a basement's facing (side_base) framing the lights cut through it
            lights = band[3] if len(band) > 3 else ()
            rustic = band[4] if len(band) > 4 else None   # 2026-11-22: laid as rusticated ashlar
            for s0, s1 in _pieces(0.0, length, list(gaps) + [(h0, h1) for h0, h1, _, _ in lights]):   # T-2308: stopped against a bay
                if rustic:
                    from . import k08_bays
                    for r0, r1, x in k08_bays.rustic_courses(y1, rustic):
                        self.proud_box("limestone_trim", (O, R, N), s0, s1, r0, r1, proud + x, seed, conf)
                    continue
                self.proud_box("limestone_trim", (O, R, N), s0, s1, y0, y1, proud, seed, conf)
            for h0, h1, hs, hh in lights:
                self.proud_box("limestone_trim", (O, R, N), h0, h1, y0, hs, proud, seed, conf)
                self.proud_box("limestone_trim", (O, R, N), h0, h1, hh, y1, proud, seed, conf)
        return (O, R, N), thickness

    # -- k01.wall.wing.* (T-2343) ------------------------------------------------------
    def wing(self, w, sc_conf):
        """One rear wing: its south, north and rear walls in the K03 brick with their K06
        windows cut, the second-floor string course carried round from the main walls, and
        a flat deck, or since T-2841 a slated hip or gable (`wing_roof`). Its front stands on its host wall, which is not drawn behind it, so it
        has no front wall of its own; a later wing standing on its rear is cut out the same
        way. Its brick heads and its soot band take their datum from its own wall top.
        T-2417: a `frame` wing's walls are painted timber, the frame bay's (T-2356), its
        windows cased in the painted trim, with no brick course carried round it."""
        from .k01_frontage_params import wing_walls, FRAME_WALL_M
        p = self.p
        frame_wing = w.get("fabric") == "frame"
        keep, self.soffit_m = self.soffit_m, w["top_m"]
        on_rear = [(*x["host_span_m"], 0.0, x["deck_m"]) for x in p.rear_wings
                   if x["host_wall"] == f"k01.wall.wing.{w['id']}.rear"]
        # T-2900: a wing longer than its host wall has a front where it runs past the host;
        # along the host it is the host's wall, so it is not drawn there
        hv0, hv1 = w["host_v_m"]
        v0 = w["rect"][2]
        on_host = [(max(hv0, v0) - v0, min(hv1, w["rect"][3]) - v0, 0.0, w["top_m"])]
        walls = wing_walls(w)
        # T-3001: a wing standing taller than its host under a ridge along it (1801's gabled
        # section, three storeys on a host whose cornice is at 8.3 m) has a front where it
        # rises past the host's top: its roof's end comes down to the eave there, so the
        # cut in the host plane closes no more than the eave box, and the wall under it is
        # this wing's own, from the host's top to its wall top
        host = next((x for x in p.rear_wings if w["host_wall"] == f"k01.wall.wing.{x['id']}.rear"), None)
        host_top = p.eave_m if host is None else host["top_m"]
        if "front" not in walls and w["roof"]["kind"] in ("hip", "gable") and w["roof"]["axis"] == "v" \
                and w["top_m"] > host_top + 1e-6:
            u1, v1 = w["rect"][1], w["rect"][3]
            walls["front"] = ((u1, 0.0, -v0), (0.0, 0.0, -1.0), v1 - v0)
            on_host = [(0.0, v1 - v0, 0.0, host_top)]
        dr = w.get("dressings") or {}
        wing_belts = dr.get("belts_by_side", {})
        cut_belts = {}
        conf = p.worst_conf("footprint", "stories", "storey_heights_m", "construction")
        for side, (O, R, length) in walls.items():
            cid = f"k01.wall.wing.{w['id']}.{side}"
            ops = [o for o in w["openings"] if o.wall == cid]
            # T-2842: and where a K08 tower stands on it, from grade to the wing's wall top
            # (T-3242: not an oriel: it stands on its corbels before the wall, which runs on
            # behind it as a main wall does behind its oriel — 1701's range, its rear photograph)
            cover = (on_rear if side == "rear" else on_host if side == "front" else []) \
                + [(*b["span_m"], 0.0, w["top_m"]) for b in p.bays
                   if b["wall"] == cid and b["variant"]["kind"] != "oriel"] \
                + [(*b["past_end"]["span_m"], 0.0, w["top_m"]) for b in p.bays
                   if (b.get("past_end") or {}).get("wall") == cid]   # T-1890: a face run onto it
            # T-3133: a round-headed light is cut on its head's curve, as the main walls cut it
            # T-3354: a mullioned group one hole to a light, the brick between them the mullion's core
            hs = [h for o in ops for h in self.group_holes(o)] + cover
            if frame_wing:
                frame, t = self.wall(cid, "bay_frame", O, R, length, w["top_m"], FRAME_WALL_M, hs,
                                     (w["top_m"],), construction="frame")
                for o in ops:
                    self.opening(o, frame, t, "bay_frame", "fascia")
                continue
            if p.stone.get("all_round"):
                # T-2788: an all-stone house's wing is coursed as its main walls are, on the
                # front's beds up to the wing's own wall top, its belts run round below it
                frame, t = (O, R, _cross(R, Y)), p.side_thickness_m
                for o in ops:
                    self.opening(o, frame, t, "rough_stone_trim", "limestone_trim", coursed=True)
                self.stone_front(cid, O, R, length, w["top_m"], w["top_m"], t, ops,
                                 self.front_course_beds, cover)
                continue
            breaks = (w["top_m"], *k03_brick.condition_breaks(w["top_m"]))
            # T-3353: a wing's stone belts on the walls its dressings name, stopped against
            # what stands on the wall, in place of the brick string course there
            bands = wing_belts.get(side, ())
            gaps = [c[:2] for c in cover] if bands else ()
            if bands and w.get("cut_corner") and side in ("front", "cut", "north"):
                spans = [(_add(O, _mul(R, a)), _add(O, _mul(R, b))) for a, b in _pieces(0, length, gaps)]
                cut_belts[side] = bands, spans
            frame, t = self.wall(cid, "brick", O, R, length, w["top_m"], p.side_thickness_m, hs, breaks,
                                 bands=() if side in cut_belts else bands, gaps=gaps)
            for o in ops:
                self.opening(o, frame, t, "brick", "limestone_trim")
            # the string course at its second floor, on the south and rear walls as the main
            # body's: the south one stops short of the front by the course's own projection,
            # so it never doubles a course the main south wall runs out past its quoin
            if side in ("south", "rear") and len(w["floors_m"]) > 1 and not bands:
                s_from, s_to = (-k03_brick.STRING_PROUD, length - k03_brick.STRING_PROUD) if side == "south" \
                    else (0.0, length)
                for s0, s1 in _pieces(s_from, s_to, [c[:2] for c in cover]):
                    k03_brick.string_course(self, seed_of(self.sid, cid, 0), frame, s0, s1, w["floors_m"][1], sc_conf)
        if cut_belts:
            self.wing_cut_belts(w["id"], cut_belts, conf)
        if dr.get("quoins") and not frame_wing and not p.stone.get("all_round"):
            self.wing_quoins(w, walls)
        if w.get("cut_corner"):   # T-3634: the roof carried on square over a cut corner
            self.wing_cut_soffit(w)
        self.soffit_m = keep
        if w["roof"]["kind"] == "flat":
            self.wing_deck(w)
        elif w["roof"]["kind"] != "mansard":   # T-3713: a mansard wing is roofed by roof(), joined in
            self.wing_roof(w)
        if w.get("roof_porch"):
            # T-3626: an open, roofed porch on the deck (2013's rear block)
            from . import k01_wing_porch
            k01_wing_porch.dress(self, w)

    def wing_cut_belts(self, wing_id, bands_by_side, conf):
        """Sweep each course through the cut corner, with mitres where its walls meet."""
        from . import k10_frontage
        K = k10_frontage._kit()
        cid = f"k01.wall.wing.{wing_id}.belts"
        paths = {}
        for side in ("front", "cut", "north"):
            if side not in bands_by_side:
                continue
            bands, spans = bands_by_side[side]
            for band in bands:
                runs = paths.setdefault(band, [])
                for start, end in spans:
                    if runs and math.dist(runs[-1][-1], start) < 1e-6:
                        runs[-1].append(end)
                    else:
                        runs.append([start, end])
        variant = K.Variant({"id": cid, "kind": "moulded", "material": "stone"}, K.load())
        for (bed, top, proud), runs in paths.items():
            profile = [(0, 0), (proud, 0), (proud, top - bed), (0, top - bed)]
            for run in runs:
                piece = variant.piece(f"course {len(variant.pieces) + 1}", "limestone", "open")
                K.sweep(piece.mesh, [(u, bed, z) for u, _, z in run], K.Y, profile, caps=(True, True))
        k10_frontage._lay(self, variant.pieces, conf, cid)

    def wing_cut_soffit(self, w):
        """T-3634: a wing's cut corner (`cut_corner`; 2021 Prairie's south wing on the
        Chicagology photograph) stands from grade to the wing's wall top, and the roof is carried
        on over it square, its eave and its gable's walling standing on the corner it took off.
        Under them, on the wall top, the eave's boarding closes the triangle between the cut
        face and that corner, so nothing of the roof's inside shows from the street below it."""
        (au, av), (bu, bv), (cu, cv) = k01_frontage_params.wing_cut_plan(w)
        y = w["top_m"]
        tri = [(au, y, -av), (bu, y, -bv), (cu, y, -cv)]
        seed = self.instance(f"k01.wall.wing.{w['id']}.cut_soffit", "soffit",
                             {"front_m": w["cut_corner"]["front_m"], "side_m": w["cut_corner"]["side_m"]},
                             {"corner": tri[2]})
        b = self.basis("fascia", (0.0, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 0.0, 1.0), seed)
        self.prim("fascia").face(tri, (0.0, -1.0, 0.0), b, self.p.worst_conf("rear_wings", "footprint"))

    def group_holes(self, o):
        """T-3354: an opening's holes in its wall — one, or for a rear wing's stone-mullioned
        group (WING_MULLIONED) one to each of its K06 variant's lights, as K06 cuts their
        reveals, so the brick between them stands behind the mullion's stone."""
        if o.component not in WING_GROUPED:
            return [hole(o)]
        v = self.kit_variant(o)
        n, m = v.get("bays", 1), v.get("mullion_m", 0.0)
        bw, s0 = (o.width_m - m * (n - 1)) / n, o.s_m - o.width_m / 2
        return [(s0 + k * (bw + m), s0 + k * (bw + m) + bw, o.sill_m, o.head_m) for k in range(n)]

    def wing_mullions(self, op, frame, stone_trim, seed, conf):
        """T-3354: a rear wing's stone-mullioned group (1919 Prairie's middle range, the Gatlin
        plates' two-light windows in its street face): a dressed stone up each mullion from the
        sill to the head, and one stone lintel over the group running WING_LINTEL_EAR_M past it
        at each side, each WING_MULLION_PROUD_M out of the brick, in place of K03's brick head."""
        v = self.kit_variant(op)
        n, m = v.get("bays", 1), v.get("mullion_m", 0.0)
        bw, s0, s1 = (op.width_m - m * (n - 1)) / n, op.s_m - op.width_m / 2, op.s_m + op.width_m / 2
        d = WING_MULLION_PROUD_M
        for k in range(1, n):
            m0 = s0 + k * bw + (k - 1) * m
            self.proud_box(stone_trim, frame, m0, m0 + m, op.sill_m, op.head_m, d, seed, conf)
        self.proud_box(stone_trim, frame, s0 - WING_LINTEL_EAR_M, s1 + WING_LINTEL_EAR_M,
                       op.head_m, op.head_m + WING_LINTEL_M, d, seed, conf)

    def wing_quoins(self, w, walls):
        """T-3353: k01.wall.wing.<id>.quoins — dressed stones up a brick wing's corners
        (1919 Prairie's rear ranges, the 1919 programme plate's pale corners on the north
        flank): from the dressings' `from_m` to the wing's wall top, one course every
        `course_m`, each stone `long_m` along one face and `short_m` along the other, the two
        changing faces course by course; each a box `proud_m` out of its face, the first
        face's run on past the corner by that much so the two meet on the arris."""
        from .k01_frontage_params import WING_CORNERS
        q = w["dressings"]["quoins"]
        conf = self.p.worst_conf("footprint", "stories", "storey_heights_m", "construction")
        cid = f"k01.wall.wing.{w['id']}.quoins"
        d, top = q["proud_m"], w["top_m"]
        n = max(1, round((top - q["from_m"]) / q["course_m"]))
        ch = (top - q["from_m"]) / n
        for corner in q["corners"]:
            (wa, end_a), (wb, end_b) = WING_CORNERS[corner]
            seed = self.instance(cid, "wall", {"corner": corner, "courses": n, "course_m": round(ch, 4),
                                               "long_m": q["long_m"], "short_m": q["short_m"], "proud_m": d},
                                 {"base": walls[wa][0]})
            for k in range(n):
                y0, y1 = q["from_m"] + k * ch, q["from_m"] + (k + 1) * ch
                for j, (side, at_end) in enumerate(((wa, end_a), (wb, end_b))):
                    O, R, length = walls[side]
                    run = q["long_m"] if (k + j) % 2 == 0 else q["short_m"]
                    out = d if j == 0 else 0.0     # the first face's stone covers the arris
                    s0, s1 = (length - run, length + out) if at_end else (-out, run)
                    self.proud_box("limestone_trim", (O, R, _cross(R, Y)), s0, s1, y0, y1, d, seed, conf)

    def corner_stone(self, front, side, side_len):
        """T-3365: k01.wall.corner_stone — the street front's low-s corner dressed in stone from
        `from_m` to the wall head (2009 Prairie's north corner, off the Chicagology photograph:
        brick to the string course, then a pale stone strip to the kneeler): one course every
        about `course_m`, each stone a box `proud_m` out of the brick, `width_m` along the front
        and `return_m` along the side wall, the front's run on past the arris by `proud_m` so
        the two meet on it."""
        p, cs = self.p, self.p.street_dress["corner_stone"]
        conf = p.worst_conf("footprint", "stories", "storey_heights_m", "construction", "street_front_windows")
        d, y0, top = cs["proud_m"], cs["from_m"], p.eave_m
        n = max(1, round((top - y0) / cs["course_m"]))
        ch = (top - y0) / n
        O, R, N = front
        seed = self.instance("k01.wall.corner_stone", "wall",
                             {"from_m": y0, "to_m": top, "courses": n, "course_m": round(ch, 4),
                              "width_m": cs["width_m"], "return_m": cs["return_m"], "proud_m": d},
                             {"base": _add(O, _mul(Y, y0))})
        for k in range(n):
            ya, yb = y0 + k * ch, y0 + (k + 1) * ch
            self.proud_box("limestone_trim", front, -d, cs["width_m"], ya, yb, d, seed, conf)
            self.proud_box("limestone_trim", side, side_len - cs["return_m"], side_len, ya, yb, d, seed, conf)

    def window_hoods(self, front):
        """T-3365: k01.wall.window_hood — the moulded hoods of a named-window front's lights
        (street_front_windows.hoods; 2009 Prairie's, off the Chicagology photograph): a stone
        drip `band` over the head, its two ends hanging lower as label stops; two `consoles`
        widening upward either side of the light; a splayed `key` block standing for the
        lintel; and a carved `pendant`, a stem up off the head's centre line carved out in
        tiers. Each part a dressed stone box (or K01's tapered key) proud of the front."""
        p = self.p
        conf = p.worst_conf("footprint", "stories", "storey_heights_m", "construction", "street_front_windows")
        sg = p.shaped_gable

        def face(y):
            """How far proud of the wall the face is that a part reaching up to `y` stands on: a
            shaped gable's slab stands out by the eave and its own proud from its foot up, so a
            part rising past that foot stands proud of the slab's face, its back run on to the
            wall (and under the foot it stands that far out of the brick)."""
            return p.eave_overhang_m + sg["proud_m"] if sg and y > sg["foot_m"] + 1e-6 else 0.0

        for h in p.street_dress["hoods"]:
            s = h["s_m"]
            params = {"window": h["window"], "parts": sorted(set(h) & {"band", "consoles", "key", "pendant"})}
            if "pendant" in h:
                params["pendant_tiers"] = len(h["pendant"]["tiers"])
            seed = self.instance("k01.wall.window_hood", "wall", params,
                                 {"head": _add(front[0], _add(_mul(front[1], s), _mul(Y, h["head_m"])))})
            pts = []
            if "band" in h:
                b = h["band"]
                (s0, s1), y0, y1 = b["s_m"], b["bed_m"], b["top_m"]
                d = face(y1) + b["proud_m"]
                sw, ys = b["stops"]["width_m"], y1 - b["stops"]["drop_m"]
                self.proud_rects("limestone_trim", front, [(s0, s1, y0, y1), (s0, s0 + sw, ys, y1),
                                                           (s1 - sw, s1, ys, y1)], d, seed, conf)
                pts += [(s0, ys, 0.0), (s1, y1, d)]
            if "consoles" in h:
                c = h["consoles"]
                k = {"foot_m": c["width_m"][0], "top_m": c["width_m"][1], "height_m": c["to_m"] - c["from_m"],
                     "proud_m": c["proud_m"], "chamfer_m": 0.0}
                for at in c["at_m"]:
                    self.key_block("limestone_trim", front, at, c["from_m"], k, seed, conf)
                    pts += [(at - k["top_m"] / 2, c["from_m"], 0.0), (at + k["top_m"] / 2, c["to_m"], k["proud_m"])]
            if "key" in h:
                ky = h["key"]
                k = {"foot_m": ky["width_m"][0], "top_m": ky["width_m"][1], "height_m": ky["height_m"],
                     "proud_m": ky["proud_m"], "chamfer_m": 0.0}
                self.key_block("limestone_trim", front, s, ky["from_m"], k, seed, conf)
                pts += [(s - k["top_m"] / 2, ky["from_m"], 0.0), (s + k["top_m"] / 2, ky["from_m"] + k["height_m"],
                                                                   k["proud_m"])]
            if "pendant" in h:
                pd = h["pendant"]
                d, st = face(pd["top_m"]) + pd["proud_m"], pd["stem_m"] / 2
                # one stepped outline: the stem up its whole height and each tier across it, its
                # foot let PENDANT_BED_M down into the band it stands on so no face lies on another's
                y0 = pd["from_m"] - (PENDANT_BED_M if "band" in h else 0.0)
                self.proud_rects("limestone_trim", front,
                                 [(s - st, s + st, y0, pd["top_m"])]
                                 + [(s - w / 2, s + w / 2, a, b) for a, b, w in pd["tiers"]], d, seed, conf)
                wmax = max(t[2] for t in pd["tiers"])
                pts += [(s - wmax / 2, pd["from_m"], 0.0), (s + wmax / 2, pd["top_m"], d)]
            self.seat(front, pts, "k01.window_hood")

    FRAME_FIELD_M = 0.005   # T-3626: an oval light's dark field, just proud of the wall (no hole is cut)

    def front_frame(self, front):
        """T-3626: k01.wall.front_frame — the stone frame a named-window front draws round its
        lights and on its plain wall (street_front_windows.frame; 2013 Prairie's, off the Inland
        Architect's 1895 plate): flat `pilasters` up the wall, `panels` each a raised border
        round a field sunk to the wall's face, `hoods` each a frieze under a corona that runs
        past its ends, and `ovals`, an oval light in a moulded ring round its dark field. Every
        part dressed limestone proud of the front."""
        p, fr = self.p, self.p.street_dress["frame"]
        conf = p.worst_conf("footprint", "stories", "storey_heights_m", "construction", "street_front_windows")
        O, R, N = front
        mat = "limestone_trim"
        params = {k: len(fr.get(k, ())) for k in ("pilasters", "panels", "hoods", "ovals")}
        seed = self.instance("k01.wall.front_frame", "wall", params, {"origin": O})
        pts = []
        for q in fr.get("pilasters", ()):
            (s0, s1), y0, y1, d = q["s_m"], q["from_m"], q["to_m"], q["proud_m"]
            self.proud_box(mat, front, s0, s1, y0, y1, d, seed, conf)
            pts += [(s0, y0, 0.0), (s1, y1, d)]
        for q in fr.get("panels", ()):
            (s0, s1), y0, y1, b, d = q["s_m"], q["bed_m"], q["top_m"], q["border_m"], q["proud_m"]
            self.proud_rects(mat, front, [(s0, s1, y0, y0 + b), (s0, s1, y1 - b, y1), (s0, s0 + b, y0, y1),
                                          (s1 - b, s1, y0, y1)], d, seed, conf)
            pts += [(s0, y0, 0.0), (s1, y1, d)]
        for q in fr.get("hoods", ()):
            (s0, s1), y0, y1, d, c = q["s_m"], q["bed_m"], q["top_m"], q["proud_m"], q["corona"]
            cy, ov = y1 - c["height_m"], c["overhang_m"]
            # the frieze's top runs 5 mm up into the corona, so no face of it lies on the corona's soffit
            self.proud_box(mat, front, s0, s1, y0, cy + 0.005, d, seed, conf)
            self.proud_box(mat, front, s0 - ov, s1 + ov, cy, y1, c["proud_m"], seed, conf)
            pts += [(s0 - ov, y0, 0.0), (s1 + ov, y1, c["proud_m"])]
        n = 24
        unit = [(math.cos(2 * math.pi * k / n), math.sin(2 * math.pi * k / n)) for k in range(n)]
        for q in fr.get("ovals", ()):
            C = _add(_add(O, _mul(R, q["s_m"])), _mul(Y, q["y_m"]))
            a, b_, rg, d = q["width_m"] / 2, q["height_m"] / 2, q["ring_m"], q["proud_m"]
            sunk = self.FRAME_FIELD_M
            E = lambda aa, bb, k, dd: _add(_add(C, _mul(N, dd)), _add(_mul(R, aa * unit[k % n][0]),
                                                                    _mul(Y, bb * unit[k % n][1])))
            pr, dark = self.prim(mat), self.prim("backing")
            for k in range(n):
                o0, o1 = E(a, b_, k, d), E(a, b_, k + 1, d)
                i0, i1 = E(a - rg, b_ - rg, k, d), E(a - rg, b_ - rg, k + 1, d)
                pr.face([o0, o1, i1, i0], N, self.basis(mat, o0, R, Y, seed), conf)
                f0, f1 = E(a, b_, k, 0.0), E(a, b_, k + 1, 0.0)
                pr.quad(f0, f1, o1, o0, _sub(_mul(_add(f0, o1), 0.5), C), self.basis(mat, f0, N, Y, seed), conf)
                s0_, s1_ = E(a - rg, b_ - rg, k, sunk), E(a - rg, b_ - rg, k + 1, sunk)
                pr.quad(s0_, s1_, i1, i0, _sub(C, _mul(_add(s0_, i1), 0.5)), self.basis(mat, s0_, N, Y, seed), conf)
            disc = [E(a - rg, b_ - rg, k, sunk) for k in range(n)]
            dark.face(disc, N, self.basis("backing", disc[0], R, Y, seed), conf)
            pts += [(q["s_m"] - a, q["y_m"] - b_, 0.0), (q["s_m"] + a, q["y_m"] + b_, d)]
        self.seat(front, pts, "k01.front_frame")

    def wing_deck(self, w):
        """The wing's flat deck: a slab from its wall top to the fascia's top, run out over
        the south, north and rear walls by its overhang — painted tin on top, a painted
        soffit under, a fascia round the edge — and closed at the front end wherever the
        deck runs past the ends of the wall it stands on."""
        p = self.p
        u0, u1, v0, v1 = w["rect"]
        ov, yt, yd = w["overhang_m"], w["top_m"], w["deck_m"]
        hv0, hv1 = w["host_v_m"]
        conf = p.worst_conf("rear_wings", "footprint")
        seed = self.instance(f"k01.roof.wing.{w['id']}", "roof",
                             {"kind": "flat", "overhang_m": ov, "fascia_m": w["fascia_m"],
                              "covering": "painted_tin_sheet", "deck_datum_m": yd,
                              **({"stacks": len(w["stacks"])} if w.get("stacks") else {})},
                             {"base": (u0, yt, -v1), "top": (u0, yd, -v1)})
        a0, a1, b0, b1 = u0 - ov, u1, v0 - ov, v1 + ov
        X = lambda u, y, v: (u, y, -v)
        tin, fas = "k04_painted_tin_sheet", "fascia"
        E, NZ = (1.0, 0.0, 0.0), (0.0, 0.0, -1.0)
        self.prim(tin).face([X(a0, yd, b0), X(a1, yd, b0), X(a1, yd, b1), X(a0, yd, b1)], Y,
                            self.basis(tin, X(a0, yd, b0), E, NZ, seed), conf)
        under = self.basis(fas, X(a0, yt, b0), E, NZ, seed)
        self.prim(fas).face([X(a0, yt, b0), X(a1, yt, b0), X(a1, yt, b1), X(a0, yt, b1)], (0.0, -1.0, 0.0), under, conf)
        edge = lambda O, R: self.basis(fas, O, R, Y, seed)
        self.prim(fas).face([X(a0, yt, b0), X(a1, yt, b0), X(a1, yd, b0), X(a0, yd, b0)], (0.0, 0.0, 1.0),
                            edge(X(a0, yt, b0), E), conf)
        self.prim(fas).face([X(a0, yt, b1), X(a1, yt, b1), X(a1, yd, b1), X(a0, yd, b1)], NZ,
                            edge(X(a1, yt, b1), (-1.0, 0.0, 0.0)), conf)
        self.prim(fas).face([X(a0, yt, b0), X(a0, yt, b1), X(a0, yd, b1), X(a0, yd, b0)], (-1.0, 0.0, 0.0),
                            edge(X(a0, yt, b1), (0.0, 0.0, 1.0)), conf)
        for c0, c1 in ((b0, min(hv0, b1)), (max(hv1, b0), b1)):
            if c1 - c0 > 1e-6:
                self.prim(fas).face([X(a1, yt, c0), X(a1, yt, c1), X(a1, yd, c1), X(a1, yd, c0)], E,
                                    edge(X(a1, yt, c1), (0.0, 0.0, 1.0)), conf)
        if w.get("stacks"):
            self.wing_deck_stacks(w, seed, conf)

    def wing_deck_stacks(self, w, seed, conf):
        """T-1894: a flat wing's stacks standing on its tin deck (rear_wings[].stacks; 1823
        Dent's rear range, its engraving): T-2302's plain prism under its cap slab, as a slated
        wing's (T-1890), its foot sunk 0.05 m under the deck so no seam shows where it stands."""
        from . import k05_roofs as k5
        P = k5.frame("z")
        solids, stone_boxes = [], []
        for c in w["stacks"]:
            sx, sz = c["plan_m"]
            u, z, stop = c["u_m"], -c["v_m"], c["top_m"]
            cp, cd = c["cap_proud_m"], c["cap_depth_m"]
            solids.append(k5.extrude([(u - sx / 2, c["base_m"]), (u + sx / 2, c["base_m"]), (u + sx / 2, stop - cd / 2),
                                      (u - sx / 2, stop - cd / 2)], z - sz / 2, z + sz / 2, P,
                                     lambda i, p_, q_: "chimney" if i not in (0, 2) else "hidden", "chimney", "chimney"))
            solids.append(k5.extrude([(u - sx / 2 - cp, stop - cd), (u + sx / 2 + cp, stop - cd),
                                      (u + sx / 2 + cp, stop), (u - sx / 2 - cp, stop)],
                                     z - sz / 2 - cp, z + sz / 2 + cp, P, "coping", "coping", "coping"))
            if c["stone"]:
                stone_boxes.append((u - sx / 2 - 1e-3, u + sx / 2 + 1e-3, z - sz / 2 - 1e-3, z + sz / 2 + 1e-3))
        pts, tris = _weld_shell(*k5.close(k5.union_all(k5._snap(solids))))
        for a, b, c, role, n in tris:
            if role == "hidden":
                continue
            tri = [pts[a], pts[b], pts[c]]
            cx_, cz_ = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, (tri[0][2] + tri[1][2] + tri[2][2]) / 3
            mat = "limestone_trim" if role == "coping" else \
                "rough_stone_trim" if any(b_[0] <= cx_ <= b_[1] and b_[2] <= cz_ <= b_[3] for b_ in stone_boxes) \
                else "brick"
            basis = self.basis(mat, (0.0, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 0.0, 1.0), seed) if abs(n[1]) > 0.999 \
                else self.basis(mat, (0.0, 0.0, 0.0), _unit(_cross(Y, n)), _cross(n, _unit(_cross(Y, n))), seed)
            self.prim(mat).face(tri, n, basis, conf)

    def wing_roof(self, w):
        """T-2841: a wing's hipped or gabled roof, slated (rear_wings[].roof): K05's hip or
        gable element over the wing's wall line, its eaves out by the deck's overhang on the
        deck's fascia, cut off in the host wall's plane. Where the ridge runs across the wing
        the cut takes the roof's whole section, so the ridge dies into the host wall; where it
        runs along the wing the front slope comes down to the wall at the wing's wall top.

        The junction is closed above the host's own top (the main eave, or the host wing's
        wall top): there nothing stands behind the cut, so it is drawn — in the wing's walling
        across the wing (its front wall, where the wing stands over its host, and the roof's
        end over it), in the eave's timber where the eaves run past its side walls. Below the
        host's top the host wall is drawn in that plane and the cut is behind it. A gable's end
        is the wing's walling above its wall top, and the eave's timber past its corners."""
        from . import k05_roofs as k5
        p, r = self.p, w["roof"]
        u0, u1, v0, v1 = w["rect"]
        o, f, top = w["overhang_m"], w["fascia_m"], w["top_m"]
        t = math.tan(math.radians(r["pitch_deg"]))
        z0, z1 = -v1, -v0
        host = next((x for x in p.rear_wings if w["host_wall"] == f"k01.wall.wing.{x['id']}.rear"), None)
        host_top = p.eave_m if host is None else host["top_m"]
        conf = p.worst_conf("rear_wings", "footprint")
        seed = self.instance(f"k01.roof.wing.{w['id']}", "roof",
                             {"kind": r["kind"], "pitch_deg": r["pitch_deg"], "ridge_along": r["axis"],
                              **({"gable_to": r["gable_to"]} if "gable_to" in r else {}),
                              "overhang_m": o, "fascia_m": f, "covering": r["covering"],
                              "eave_datum_m": top, "ridge_datum_m": r["ridge_m"], "host_top_m": host_top,
                              **({"end_pitch_deg": dict(r["end_pitch_deg"])} if r.get("end_pitch_deg") else {}),
                              **({"stacks": len(w["stacks"])} if w.get("stacks") else {}),
                              **({"flat_end": dict(r["flat_end"])} if r.get("flat_end") else {}),
                              **({"dormers": len(r["dormers"])} if r.get("dormers") else {}),
                              "construction": "k05"},
                             {"eave": (u0, top, z1), "ridge": ((u0 + u1) / 2, r["ridge_m"], (z0 + z1) / 2)})
        # a ridge across the wing is built past the host wall by more than the roof's span,
        # so its far end lies wholly beyond the cut and the ridge runs straight into it
        far = u1 + (v1 - v0) + 2 * o + 1.0 if r["axis"] == "u" else u1
        base = min(host_top, top - o * t - f) - 0.5
        if r["kind"] == "hip" and r.get("end_pitch_deg"):
            hip, hs = self.wing_hip_ends(k5, r, u0, u1, z0, z1, top, t, o, f)
            solids = [hip, k5.body_box(u0, far, z0, z1, base, hs)]
        elif r["kind"] == "hip":
            hip, hs = k5.hip_element(u0, far, z0, z1, top, t, o, f)
            solids = [hip, k5.body_box(u0, far, z0, z1, base, hs)]
        elif r["axis"] == "u":   # a gable to the rear: the one verge, on the rear wall
            solids, _, _, _ = k5.gable_element(u0, far, z0, z1, top, t, o, o, f, base, "x", verge_ends=("lo",))
        else:                    # a gable to a flank: the ridge along the wing, a gable at each end
            # T-3354: standing back from a flat end (`flat_end`) over that end's deck
            gv0, gv1 = k01_frontage_params.wing_gable_span(w)
            solids, _, _, _ = k5.gable_element(-gv1, -gv0, u0, u1, top, t, o, o, f, base, "z")
        # T-1890: the wing's own stacks (rear_wings[].stacks), T-2302's plain prism under its
        # cap, joined into the roof solid so the shaft is cut where it leaves the slate
        P = k5.frame("z")
        stone_boxes = []
        for c in w.get("stacks", ()):
            sx, sz = c["plan_m"]
            u, z, stop = c["u_m"], -c["v_m"], c["top_m"]
            cp, cd = c["cap_proud_m"], c["cap_depth_m"]
            solids.append(k5.extrude([(u - sx / 2, c["base_m"]), (u + sx / 2, c["base_m"]), (u + sx / 2, stop - cd / 2),
                                      (u - sx / 2, stop - cd / 2)], z - sz / 2, z + sz / 2, P,
                                     lambda i, p_, q_: "chimney" if i != 2 else "hidden", "chimney", "chimney"))
            solids.append(k5.extrude([(u - sx / 2 - cp, stop - cd), (u + sx / 2 + cp, stop - cd),
                                      (u + sx / 2 + cp, stop), (u - sx / 2 - cp, stop)],
                                     z - sz / 2 - cp, z + sz / 2 + cp, P, "coping", "coping", "coping"))
            if c["stone"]:
                stone_boxes.append((u - sx / 2 - 1e-3, u + sx / 2 + 1e-3, z - sz / 2 - 1e-3, z + sz / 2 + 1e-3))
        hi, end = max([r["ridge_m"]] + [c["top_m"] for c in w.get("stacks", ())]) + 1.0, far + o + 2.0
        # T-2900: a wing longer than its host wall is cut only along the host: past it, its
        # eaves and its hip run round its own front
        hv0, hv1 = w["host_v_m"]
        c0 = -hv1 if v1 > hv1 + 1e-9 else z0 - o - 2.0
        c1 = -hv0 if v0 < hv0 - 1e-9 else z1 + o + 2.0
        cut = k5.extrude([(u1, base - 1.0), (end, base - 1.0), (end, hi), (u1, hi)], c0, c1,
                         k5.frame("z"), "host_end", "host_end", "host_end")
        pts, tris = _weld_shell(*k5.close(k5.subtract(k5.union_all(k5._snap(solids)), k5._snap([cut])[0])))
        walling = "bay_frame" if w.get("fabric") == "frame" else \
            "rough_stone_trim" if p.stone.get("all_round") else "brick"
        phase = (_k04_fabric(r["covering"]) or {}).get("course_phase_m", [0.0, 0.0])[1]
        planes = {}   # each covering plane's lowest point, its eave, where its courses start
        for a, b, c, role, n in tris:
            if role == "covering":
                key = tuple(round(x, 5) for x in n) + (round(_dot(n, pts[a]), 4),)
                low = min((pts[a], pts[b], pts[c]), key=lambda q: q[1])
                if key not in planes or low[1] < planes[key][1]:
                    planes[key] = low
        upright = lambda mat, n: self.basis(mat, (0.0, 0.0, 0.0), _unit(_cross(Y, n)),
                                            _cross(n, _unit(_cross(Y, n))), seed)
        for a, b, c, role, n in tris:
            tri = [pts[a], pts[b], pts[c]]
            if role in self.BOARD or role == "hidden":
                continue
            if role == "covering":
                key = tuple(round(x, 5) for x in n) + (round(_dot(n, pts[a]), 4),)
                up = _unit(_sub(Y, _mul(n, n[1])))
                self.prim("wing_slate").face(tri, n, self.basis("wing_slate", planes[key], _unit(_cross(up, n)), up,
                                                                seed, course_v=phase), conf)
            elif role in ("fascia", "soffit", "verge", "return"):
                b_ = self.basis("fascia", (0.0, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 0.0, 1.0), seed) \
                    if abs(n[1]) > 0.999 else upright("fascia", n)
                self.prim("fascia").face(tri, n, b_, conf)
            elif role in ("chimney", "coping"):   # T-1890: a wing stack's shaft and cap
                cx_, cz_ = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, (tri[0][2] + tri[1][2] + tri[2][2]) / 3
                mat = "limestone_trim" if role == "coping" else \
                    "rough_stone_trim" if any(b[0] <= cx_ <= b[1] and b[2] <= cz_ <= b[3] for b in stone_boxes) \
                    else "brick"
                b_ = self.basis(mat, (0.0, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 0.0, 1.0), seed) \
                    if abs(n[1]) > 0.999 else upright(mat, n)
                self.prim(mat).face(tri, n, b_, conf)
            elif role in ("gable", "host_end"):
                # across the wall line it is walling, from the wing's wall top (a gable) or the
                # host's top (the junction) up; past the corners it is the eave's end
                k, (lo, hi_) = (2, (z0, z1)) if abs(n[0]) > abs(n[2]) else (0, (u0, u1))
                floor = top if role == "gable" else host_top
                eave_floor = -math.inf if role == "gable" else host_top
                pieces = ((_clip_half(_clip_half(_clip_half(tri, k, lo, 1), k, hi_, -1), 1, floor, 1), walling),
                          (_clip_half(_clip_half(tri, k, lo, -1), 1, eave_floor, 1), "fascia"),
                          (_clip_half(_clip_half(tri, k, hi_, 1), 1, eave_floor, 1), "fascia"))
                for piece, mat in pieces:
                    if len(piece) >= 3 and _poly_area(piece) > 1e-6:
                        self.prim(mat).face(piece, n, upright(mat, n), conf)
            else:
                raise ValueError(f"the K05 union left a {role!r} face on {w['id']}'s roof")
        if r.get("coping"):   # T-3337: its stone-coped gables (1919's rear ranges)
            from . import k01_wing_coping
            k01_wing_coping.dress(self, w)
        if r.get("flat_end"):   # T-3354: the deck the gable stands back from
            self.wing_flat_end_deck(w, seed, conf)
        if r.get("dormers"):    # T-3354: pinnacled dormers on its street slope (1919's rear range)
            from . import k01_wing_dormers
            k01_wing_dormers.dress(self, w)

    def wing_flat_end_deck(self, w, seed, conf):
        """T-3354: a flank-gabled wing's flat end (`roof.flat_end`, 1919 Prairie's middle range,
        flat-topped at its north-west corner in all three Gatlin plates): a deck at the wing's
        wall top from that end to the gable standing back from it, painted tin on top, run out
        by the wing's overhang over its open sides — its end, its front where it stands past
        its host, its rear where no wing stands on that wall — with a soffit under and a
        fascia round them; against the gable it stops at the gable's wall."""
        p, fe = self.p, w["roof"]["flat_end"]
        u0, u1, v0, v1 = w["rect"]
        ov, yt = w["overhang_m"], w["top_m"]
        yd = yt + w["fascia_m"]
        b0, b1 = (v0 - ov, v0 + fe["depth_m"]) if fe["end"] == "south" else (v1 - fe["depth_m"], v1 + ov)
        hv0, hv1 = w["host_v_m"]
        past = b1 <= hv0 + 1e-9 or b0 >= hv1 - 1e-9
        on_rear = any(x["host_wall"] == f"k01.wall.wing.{w['id']}.rear" and x["rect"][2] < b1 and x["rect"][3] > b0
                      for x in p.rear_wings)
        a0, a1 = (u0 if on_rear else u0 - ov), (u1 + ov if past else u1)
        X = lambda u, y, v: (u, y, -v)
        tin, fas = "k04_painted_tin_sheet", "fascia"
        E, NZ = (1.0, 0.0, 0.0), (0.0, 0.0, -1.0)
        dseed = self.instance(f"k01.roof.wing_flat_end.{w['id']}", "roof",
                              {"end": fe["end"], "depth_m": fe["depth_m"], "overhang_m": ov, "fascia_m": w["fascia_m"],
                               "covering": "painted_tin_sheet", "deck_datum_m": yd},
                              {"base": X(a0, yt, b0), "top": X(a1, yd, b1)})
        self.prim(tin).face([X(a0, yd, b0), X(a1, yd, b0), X(a1, yd, b1), X(a0, yd, b1)], Y,
                            self.basis(tin, X(a0, yd, b0), E, NZ, dseed), conf)
        self.prim(fas).face([X(a0, yt, b0), X(a1, yt, b0), X(a1, yt, b1), X(a0, yt, b1)], (0.0, -1.0, 0.0),
                            self.basis(fas, X(a0, yt, b0), E, NZ, dseed), conf)
        edge = lambda O, R: self.basis(fas, O, R, Y, dseed)
        if fe["end"] == "south":
            self.prim(fas).face([X(a0, yt, b0), X(a1, yt, b0), X(a1, yd, b0), X(a0, yd, b0)], (0.0, 0.0, 1.0),
                                edge(X(a0, yt, b0), E), conf)
        else:
            self.prim(fas).face([X(a0, yt, b1), X(a1, yt, b1), X(a1, yd, b1), X(a0, yd, b1)], NZ,
                                edge(X(a1, yt, b1), (-1.0, 0.0, 0.0)), conf)
        if not on_rear:
            self.prim(fas).face([X(a0, yt, b0), X(a0, yt, b1), X(a0, yd, b1), X(a0, yd, b0)], (-1.0, 0.0, 0.0),
                                edge(X(a0, yt, b1), (0.0, 0.0, 1.0)), conf)
        if past:
            self.prim(fas).face([X(a1, yt, b0), X(a1, yt, b1), X(a1, yd, b1), X(a1, yd, b0)], E,
                                edge(X(a1, yt, b1), (0.0, 0.0, 1.0)), conf)

    @staticmethod
    def wing_hip_ends(k5, r, u0, u1, z0, z1, top, t, o, f):
        """T-1890: a wing's hip whose ridge runs along it (v) with one or both ends pitched
        steeper than its sides (`end_pitch_deg`): k5.hip_element's ring stack, the ridge at
        the same height, its ends drawn in toward the end walls. The south end (v0) is the
        z1 side in the assembly's frame (z = -v), the north end the z0 side."""
        ends = r["end_pitch_deg"]
        hs, he = top - o * t - f, top - o * t
        X0, X1, Z0, Z1 = u0 - o, u1 + o, z0 - o, z1 + o
        rise = (X1 - X0) / 2 * t
        xc = (X0 + X1) / 2
        za = Z0 + rise / math.tan(math.radians(ends.get("north", r["pitch_deg"])))
        zb = Z1 - rise / math.tan(math.radians(ends.get("south", r["pitch_deg"])))
        rings = [(hs, k5.inset_rect(X0, X1, Z0, Z1, 0.0)), (he, k5.inset_rect(X0, X1, Z0, Z1, 0.0)),
                 (he + rise, [(xc, za), (xc, za), (xc, zb), (xc, zb)])]
        return k5.ring_stack(rings, ["fascia", "covering"], "soffit"), hs

    # -- k01.opening.* ---------------------------------------------------------------
    def opening(self, op, frame, thickness, body_mat, stone_trim, cut=False, coursed=False):
        """`cut`: the reveal is already a solid's (a recess the K05 union cut, T-2302, to
        K06's reveal depth), so K06 sets everything behind it, and its sill and lintel.
        `coursed`: the wall is K02 coursed stone, which lays a flat arch of voussoirs where
        K09 leaves a flat head (T-2289), so no K01 lintel is drawn here."""
        p = self.p
        O, R, N = frame
        P = lambda s, y, d: _add(_add(_add(O, _mul(R, s)), _mul(Y, y)), _mul(N, d))
        s0, s1 = op.s_m - op.width_m / 2, op.s_m + op.width_m / 2
        y0, y1 = op.sill_m, op.head_m
        conf = p.worst_conf("footprint", "sash_by_storey", "front_bays", "side_bays", "rear_bays")
        if op.wall == "k01.wall.side.north":
            conf = max(conf, p.conf("north_bays"))
        elif op.wall.startswith("k01.wall.wing."):   # T-2343: a rear wing's own windows
            conf = max(conf, p.conf("rear_wings"))
        door = op.component == "k01.opening.door_leaf"
        if MATERIALS[body_mat].get("courses"):
            conf = max(conf, p.conf("service_wall_brick"))
        recess = self.door_reveal() if door else self.kit_reveal(op)
        params = {"clear_width_m": op.width_m, "clear_height_m": op.height_m, "reveal_m": recess,
                  "wall": op.wall}
        if door:
            params["k07_variant"] = p.entrance_kit["variant"]
        else:
            params["k06_variant"] = p.window_kit[op.component]["variant"]
        seed = self.instance(op.component, "opening", params,
                             {"sill": P(op.s_m, y0, 0), "head": P(op.s_m, y1, 0),
                              "sash_plane": P(op.s_m, y0, -(recess if door else recess + 0.012))})
        if op.component in ROUND_CUT and k01_dressings.dresses(p, op):
            # T-3255: a round head under an eared and crested stone hood, in place of the arch
            # band and its key or of a plain head (1701's front and south flank, its photograph)
            self.glaze(op, frame, body_mat, stone_trim, seed,
                       max(conf, p.conf("street_front_round_heads" if op.wall == "k01.wall.street_front" else
                                        "north_bays" if op.wall == "k01.wall.side.north" else "side_bays")))
            k01_dressings.hood(self, op, frame, stone_trim, seed, max(conf, p.conf("eared_round_heads")))
            return
        if op.component == ROUND_HOODED:
            # T-2410: a round-headed street window keeps K06's arch band as its moulded hood,
            # spring to spring, and stands a key block on the hood's crown
            # T-2780: or the window over a bay on its host wall (`window_over`), with no key
            # block unless the street front's round heads name one
            street = op.wall == "k01.wall.street_front"
            # T-3133: or a rear wing's flank light its picture draws round-headed (`round_heads`)
            conf = max(conf, p.conf("street_front_round_heads" if street else
                                    "rear_wings" if op.wall.startswith("k01.wall.wing.") else "bays"))
            if street and p.round_heads.get("hood"):
                # T-2960: K09's cornice hood on its two consoles over the head (1736's upper
                # lights, the c. 1890 photograph), which dresses it in place of the arch band
                self.glaze(op, frame, body_mat, stone_trim, seed, conf)
                k09_frontage.dress(self, op, frame, max(conf, p.conf("street_front_trim")))
                return
            # T-3133: a rear wing's round head is turned in its own brick, as its picture draws
            # it (1811's flank), where a front's or a bay's hood is the trim's stone
            wing = op.wall.startswith("k01.wall.wing.") and MATERIALS[body_mat].get("courses")
            self.glaze(op, frame, body_mat, stone_trim, seed, conf, head=True,
                       head_mat=body_mat if wing else None)
            k = p.round_heads.get("key") if street else None
            if k:
                self.proud_box(stone_trim, frame, op.s_m - k["width_m"] / 2, op.s_m + k["width_m"] / 2,
                               y1, y1 + k["height_m"], k["proud_m"], seed, conf)
            return
        if getattr(op, "plain", False):
            # T-2884: a head its picture shows plain (1625's south wall): the light, its hole cut
            # square or round, and nothing laid over it — no hood, no K03 arch, no lintel
            self.glaze(op, frame, body_mat, stone_trim, seed,
                       max(conf, p.conf("north_bays" if op.wall == "k01.wall.side.north" else
                                        "rear_wings" if op.wall.startswith("k01.wall.wing.") else "side_bays")))
            return
        if not door:
            # T-2298: a window is a K06 opening — reveal, sill, frame, sashes, glass,
            # blind, curtain and an enclosed room — built about this hole's sill socket
            self.glaze(op, frame, body_mat, stone_trim, seed, conf, skip=("reveal",) if cut else ())
        else:
            # T-2304: the door is a K07 entrance and its stoop, built about the threshold
            self.enter(op, frame, body_mat, seed, conf)
            if p.entrance_kit.get("hood"):
                self.door_hood(op, frame)   # T-2480
            if getattr(op, "round_head", False):
                # T-3283: a brick front's round-headed door (1945's, the 1928 photograph) under
                # the arch band and key its round lights beside it carry, and no lintel
                self.round_door_head(op, frame, stone_trim, seed, max(conf, p.conf("street_front_round_heads")))
                return
        if op.component in WING_GROUPED:   # T-3354: its mullions and lintel in stone, no brick head
            self.wing_mullions(op, frame, stone_trim, seed, conf)
            return
        street_brick = p.street_front_trim.get("brick_heads") if op.wall == "k01.wall.street_front" else None
        # T-1886: a side wall's light the record names in `street_front_trim.lights` wears its
        # storey's K09 head in the brick too (1816's flank window, under the front's hood)
        side_k09 = op.wall != "k01.wall.street_front" and k09_frontage.head(p, op) != k09_frontage.FLAT
        brick_head = (op.wall != "k01.wall.street_front" and not side_k09) or street_brick in ("segmental", "flat")
        if MATERIALS[body_mat].get("courses") and not door and brick_head:
            # T-2291: a brick wall's opening takes a brick head, not the front's stone
            # lintel — two rowlock rings on a segmental arch, or a soldier flat head
            # where the eave leaves no room for the rings and their rise. A brick STREET
            # front (T-2341) keeps the front's stone dressings: its K09 head or the lintel,
            # unless its record arches them in the brick too (T-1861, `brick_heads`)
            crown = y1 + k03_brick.RISE_TO_SPAN * op.width_m + k03_brick.RINGS * (k03_brick.BED + k03_brick.JOINT)
            # T-3297: or a flat head the record names (1700-1706's gauged flat arches)
            if street_brick != "flat" and crown < self.soffit_m - k03_brick.COURSE:
                k03_brick.segmental_head(self, seed, frame, s0, s1, y1, conf)
            else:
                k03_brick.soldier_head(self, seed, frame, s0, s1, y1, conf)
            hk = p.street_front_trim.get("head_key") if street_brick else None
            if hk:
                self.key_block(stone_trim, frame, op.s_m, y1, hk, seed, max(conf, p.conf("street_front_trim")))
            return
        # T-3197: a carved tympanum on a stone lintel where the record names one for this light
        ty = self.front_tympanum(op)
        if ty is not None:
            self.tympanum_head(op, frame, ty, stone_trim, seed, max(conf, p.conf("street_front_trim")))
            return
        # T-2310: a K09 head where the record names one; else a flat lintel
        if k09_frontage.dress(self, op, frame, max(conf, p.conf("street_front_trim"))) or coursed:
            return
        # T-2326: a dormer whose face K10 dresses takes the kit's pediment cornice as its head
        if op.wall == "k01.wall.dormer_face" and k10_frontage.dresses_dormer(p):
            return
        self.proud_box(stone_trim, frame, s0 - 0.12, s1 + 0.12, y1, y1 + 0.30, 0.03, seed, conf)

    # -- K02 masonry: the coursed stone front (T-2289) -------------------------------
    # Every number below a stone is laid to — course height, block length, joint,
    # recess, arris bevel, chips, rock-faced projection, quoin return, channel, the
    # coping's fall, overhang and drip — is the K02 profile's, resolved into
    # `params.stone` by k01_frontage_params._k02. What is this module's own: the slip
    # sill's 0.10 m and 0.06 m, the flat arch's 0.12 m seat, 0.30 m depth and ~0.2 m
    # voussoirs, and the trim's projection — the K01 lintel and sill they replace,
    # carried over — and they are said in docs/LIBERTIES.md L-k02-1808-stone-2289.

    def _stone_seed(self, cid, inst, j):
        """k01_contract.json seed rule, one level down: a stone's seed is its
        component id, the component's instance and the stone's index in it."""
        return seed_of(self.sid, f"{cid}#{inst}", j)

    def _sface(self, mat, pts, hint, origin, bed, seed, mirror, conf, project=True):
        """One planar face of a stone: its true normal turned towards `hint`, its UVs
        metres along the stone's bed (u) and across it (v) from the stone's own
        origin, so every face of one stone samples one window of the fabric. A face
        tilted off the wall (a bevel, a sill's top) projects the bed into its own
        plane, which keeps it metric; a rock face's facets take the wall's own axes,
        which keeps the fabric continuous across them."""
        n = (0.0, 0.0, 0.0)
        for i, a in enumerate(pts):
            b = pts[(i + 1) % len(pts)]
            n = _add(n, ((a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]),
                         (a[0] - b[0]) * (a[1] + b[1])))
        if _dot(n, n) < 1e-16:
            return
        n = _unit(n)
        if _dot(n, hint) < 0:
            n = _mul(n, -1)
        plane = n if project else _unit(hint)
        au = _sub(bed, _mul(plane, _dot(bed, plane)))
        if _dot(au, au) < 1e-8:
            au = _sub(Y, _mul(plane, _dot(Y, plane)))
        au = _unit(au)
        av = _unit(_cross(plane, au))
        if mirror:
            au = _mul(au, -1)
        self.prim(mat).face(pts, n, self.basis(mat, origin, au, av, seed), conf)

    def stone(self, frame, poly, joints, mat, seed, conf, *, recess, bevel, F=0.0, rock=0.0,
              bed=None, chips=None, skip=frozenset()):
        """One stone in a wall: `poly` its cell, (s, y) counter-clockwise, `joints[i]`
        the half joint on edge i (0 where it ends a wall). The arris is the cell less
        its joints, recessed to the mortar at -recess; the face is the arris less the
        bevel, at F proud of the wall line, and a rock face rises `rock` further at a
        point near its middle. The mortar fills the whole cell at -recess, so every
        joint has a floor and no stone is open behind. Chipped corners, drawn from the
        stone's seed at the profile's rate along its arris, skip the corners in `skip`
        (the stone before's), and are returned."""
        O, R, N = frame
        P = lambda q, d: _add(_add(_add(O, _mul(R, q[0])), _mul(Y, q[1])), _mul(N, d))
        rng = random.Random(seed)
        bed = bed or R
        mirror = bool(seed >> 31)
        origin = P(poly[0], 0.0)
        n = len(poly)
        rect = _inset(poly, joints)
        front = _inset(rect, [bevel] * n)
        chipped = {}
        if chips and chips["chips_per_m"] > 0:
            perim = sum(math.dist(front[i], front[(i + 1) % n]) for i in range(n))
            mean, want, acc = chips["chips_per_m"] * perim, 0, rng.random()
            while acc > math.exp(-mean) and want < n:
                want += 1
                acc *= rng.random()
            free = [c for c in range(n) if c not in skip]
            for c in sorted(rng.sample(free, min(want, len(free)))):
                a, b, m = front[c - 1], front[(c + 1) % n], front[c]
                room = 0.3 * min(math.dist(a, m), math.dist(b, m))
                cl = min(rng.uniform(*chips["chip_length_m"]), room)
                cd = rng.uniform(*chips["chip_depth_m"])
                ua = ((a[0] - m[0]) / math.dist(a, m), (a[1] - m[1]) / math.dist(a, m))
                ub = ((b[0] - m[0]) / math.dist(b, m), (b[1] - m[1]) / math.dist(b, m))
                cA, cB = (m[0] + ua[0] * cl, m[1] + ua[1] * cl), (m[0] + ub[0] * cl, m[1] + ub[1] * cl)
                # the chip's floor must lie behind the plane its three rims make, or it is
                # a bump, not a chip: deepen it to that plane, and drop it if that would
                # take it through the joint's floor
                A3, B3, C3 = P(cA, F), P(cB, F), P(rect[c], -recess)
                nn = _cross(_sub(B3, A3), _sub(C3, A3))
                den = _dot(nn, N)
                if abs(den) < 1e-12:
                    continue
                d_plane = -_dot(nn, _sub(P(m, 0.0), A3)) / den
                dq = min(F - cd, d_plane - 0.001)
                if dq < -recess + 0.001 or cl < 0.004:
                    continue
                chipped[c] = (cA, cB, dq)
        ring = []  # the face's outline, chips cut out of its corners
        for c in range(n):
            ring += [chipped[c][0], chipped[c][1]] if c in chipped else [front[c]]
        if rock > 0:
            # a split face, not a pyramid: an inner ring of points drawn in towards a
            # wandering crown, each at its own height under the stone's projection, so
            # the facets a raking sun picks out differ from stone to stone
            ws = max(q[0] for q in front) - min(q[0] for q in front)
            hs = max(q[1] for q in front) - min(q[1] for q in front)
            cs = sum(q[0] for q in front) / n + rng.uniform(-0.2, 0.2) * ws
            cy = sum(q[1] for q in front) / n + rng.uniform(-0.2, 0.2) * hs
            apex = P((cs, cy), F + rock)
            inner = []
            for q in ring:
                k_ = rng.uniform(0.35, 0.7)
                inner.append(P((cs + (q[0] - cs) * k_, cy + (q[1] - cy) * k_), F + rock * rng.uniform(0.35, 0.9)))
            m_ = len(ring)
            for i in range(m_):
                a_, b_ = P(ring[i], F), P(ring[(i + 1) % m_], F)
                ia, ib = inner[i], inner[(i + 1) % m_]
                for tri in ((a_, b_, ib), (a_, ib, ia), (ia, ib, apex)):
                    self._sface(mat, list(tri), N, origin, bed, seed, mirror, conf, project=False)
        else:
            self._sface(mat, [P(q, F) for q in ring], N, origin, bed, seed, mirror, conf)
        for i in range(n):
            j = (i + 1) % n
            st = chipped[i][1] if i in chipped else front[i]
            en = chipped[j][0] if j in chipped else front[j]
            ex, ey = rect[j][0] - rect[i][0], rect[j][1] - rect[i][1]
            out = _add(_add(_mul(R, ey), _mul(Y, -ex)), _mul(N, 0.05 * math.hypot(ex, ey)))
            self._sface(mat, [P(st, F), P(en, F), P(rect[j], -recess), P(rect[i], -recess)], out,
                        origin, bed, seed, mirror, conf)
        for c, (cA, cB, dq) in chipped.items():
            Q, Rk = P(front[c], dq), P(rect[c], -recess)
            out = _add(_add(_mul(R, rect[c][0] - front[c][0]), _mul(Y, rect[c][1] - front[c][1])), _mul(N, 0.01))
            for tri in ((P(cA, F), Rk, Q), (Rk, P(cB, F), Q), (P(cB, F), P(cA, F), Q)):
                self._sface(mat, list(tri), out, origin, bed, seed, mirror, conf)
        self.prim("mortar").face([P(q, -recess) for q in poly], N,
                                 self.basis("mortar", O, R, Y, seed), conf)
        return frozenset(chipped)

    def coping_piece(self, frame, sa, sb, yb, yt, joints, seed, conf, recess):
        """One stone of the base's coping: its top weathered at the profile's fall
        out from the wall line, its nose `overhang` past the base's rock faces, a drip
        groove cut up under the nose; mortar behind its cell."""
        O, R, N = frame
        k = self.p.stone
        P = lambda s, y, d: _add(_add(_add(O, _mul(R, s)), _mul(Y, y)), _mul(N, d))
        jb, jr, jt, jl = joints
        s0, s1, y0, top0 = sa + jl, sb - jr, yb + jb, yt - jt
        Fc = k["rock_face_m"][1] + k["coping_overhang_m"]
        dg = k["drip_groove_m"]
        x1, x2 = Fc - 0.03 - dg, Fc - 0.03
        top = lambda d: top0 - k["coping_fall"] * d
        mat, mirror, origin = "limestone_trim", bool(seed >> 31), P(sa, yb, 0.0)
        f = lambda pts, hint: self._sface(mat, pts, hint, origin, R, seed, mirror, conf)
        f([P(s0, top0, 0.0), P(s1, top0, 0.0), P(s1, top(Fc), Fc), P(s0, top(Fc), Fc)], Y)
        f([P(s0, y0, Fc), P(s1, y0, Fc), P(s1, top(Fc), Fc), P(s0, top(Fc), Fc)], N)
        down = _mul(Y, -1)
        f([P(s0, y0, 0.0), P(s1, y0, 0.0), P(s1, y0, x1), P(s0, y0, x1)], down)
        f([P(s0, y0, x2), P(s1, y0, x2), P(s1, y0, Fc), P(s0, y0, Fc)], down)
        f([P(s0, y0 + dg, x1), P(s1, y0 + dg, x1), P(s1, y0 + dg, x2), P(s0, y0 + dg, x2)], down)
        f([P(s0, y0, x1), P(s1, y0, x1), P(s1, y0 + dg, x1), P(s0, y0 + dg, x1)], N)
        f([P(s0, y0, x2), P(s1, y0, x2), P(s1, y0 + dg, x2), P(s0, y0 + dg, x2)], _mul(N, -1))
        for s, hint in ((s0, _mul(R, -1)), (s1, R)):
            for quad in (((0.0, y0), (x1, y0), (x1, top(x1)), (0.0, top0)),
                         ((x1, y0 + dg), (x2, y0 + dg), (x2, top(x2)), (x1, top(x1))),
                         ((x2, y0), (Fc, y0), (Fc, top(Fc)), (x2, top(x2)))):
                f([P(s, y, d) for d, y in quad], hint)
        self.prim("mortar").face([P(sa, yb, -recess), P(sb, yb, -recess), P(sb, yt, -recess), P(sa, yt, -recess)],
                                 N, self.basis("mortar", O, R, Y, seed), conf)

    def flat_arch(self, frame, s0, s1, y1, h, conf, recess):
        """k01.opening.flat_arch: voussoirs over an opening, seated 0.12 m into the wall
        each side, their joints radiating from a point below so each wedge is wider
        at its back than its face; each stone's bed turned along its radial joint
        (k02_stone_profiles.json common.bed_orientation), the keystone proud."""
        O, R, N = frame
        t = self.p.stone["trim_edges"]
        a, b = s0 - 0.12, s1 + 0.12
        w = b - a
        n = max(5, int(round(w / 0.2)) | 1)
        c = (a + b) / 2
        r0 = (w / 2) / math.tan(math.radians(12.0))
        xs = [a + w * i / n for i in range(n + 1)]
        xt = [a] + [x + (x - c) * h / r0 for x in xs[1:-1]] + [b]
        cid = "k01.opening.flat_arch"
        self.instance(cid, "opening", {"voussoirs": n, "span_m": w, "depth_m": h, "seat_m": 0.12,
                                       "springing": "radial from 12 degrees", "fabric": self.p.stone["trim"]},
                      {"springing": _add(_add(O, _mul(R, a)), _mul(Y, y1)),
                       "crown": _add(_add(O, _mul(R, c)), _mul(Y, y1 + h))})
        inst = len(self.components[cid]["instances"]) - 1
        hj = t["joint_m"] / 2
        for j in range(n):
            poly = [(xs[j], y1), (xs[j + 1], y1), (xt[j + 1], y1 + h), (xt[j], y1 + h)]
            mb = ((xs[j] + xs[j + 1]) / 2, y1)
            mt = ((xt[j] + xt[j + 1]) / 2, y1 + h)
            bed = _unit(_add(_mul(R, mt[0] - mb[0]), _mul(Y, mt[1] - mb[1])))
            self.stone(frame, poly, [hj] * 4, "limestone_trim", self._stone_seed(cid, inst, j), conf,
                       recess=recess, bevel=t["bevel_m"], F=0.05 if j == n // 2 else 0.03, bed=bed)

    def _course_plan(self, frame, openings, yf, beds=None, extra=()):
        """The street front's course lines struck and cut into courses, bottom up: the
        holes and flat arches the courses are laid round, the seats the kits leave on it,
        the belts, and every (bed, top, kind). Struck before the front is laid so that a
        bay coursed on the front's own beds (T-2773) reads the same lines the front is
        cut on. T-2788: an all-stone house's other faces pass the front's `beds`, so a
        course runs level round every corner, and `extra` holes (a rear wing's span on its
        host wall) the courses stop at; their openings cut the courses wherever they fall."""
        p, k = self.p, self.p.stone
        O = frame[0]
        floors = p.floors_m
        wk = k["wall"]
        bc = k["base_course_m"]
        base_top = bc * k["base_courses"]
        cop_top = k["coping_top_m"]
        # T-2366: a round-arched group is laid by k01_arched_front, round its own hole and
        # voussoir block; every other opening is a rectangle with its flat arch
        af = p.arched_front if beds is None else None
        # T-2753: a proud frontispiece: the coursing and the openings on it laid on its face
        # (the street front's only; T-2788's other faces carry none)
        fp = p.frontispiece if beds is None else None
        frame_fp = self.frontispiece_frame(frame) if fp else None
        fs0, fbed = (fp["s_m"], fp["hood"]["bed_m"]) if fp else (None, None)
        grouped = {id(p.openings[i]) for i in k01_arched_front.grouped_ops(p)}
        square = [o for o in openings if id(o) not in grouped]
        holes = [(o.s_m - o.width_m / 2, o.s_m + o.width_m / 2, o.sill_m, o.head_m) for o in square]
        # T-2752: a window named off a photograph (`street_front_windows`) stands in the coursing
        # where the picture puts it, under no flat arch, and strikes no course line of its own:
        # its heads and sills differ window to window, and lines at each would band the front
        # T-3097: and on an all-stone house's other faces, a window read off a picture with its
        # head plain or round (`north_bays`/`side_bays`), which has no lintel to lay
        named = [o for o in square if o.component.startswith(STREET_WINDOW) or (beds is not None and o.plain)]
        lined = [h for o, h in zip(square, holes) if o not in named]
        # a flat arch where K09 leaves a flat head: the area lights and the third floor
        arches = [(s0, s1, y1, round(y1 + 0.30, 4)) for o, (s0, s1, _, y1) in zip(square, holes)
                  if k09_frontage.head(p, o) == k09_frontage.FLAT and o not in named
                  and not (fp and o.component == "k01.opening.door_leaf")]   # T-2753: its surround's lintel
        if af:
            rects = k01_arched_front.plan(self, frame)
            holes += rects
            lined += rects
        holes += [tuple(h[:4]) for h in extra]
        # what the kits seat on this face, widened by a joint and an arris so a piece's
        # edge never stands over a bevel; K06's sill beds are course lines
        m = wk["joint_m"] / 2 + wk["bevel_m"] + 0.01
        seats = [(a0 - m, a1 + m, b0 - m, b1 + m, kind) for a0, a1, b0, b1, kind in self.footprints.get(tuple(O), [])
                 + (self.footprints.get(tuple(frame_fp[0]), []) if fp else [])]
        sill_beds = {round(b0 + m, 4) for a0, a1, b0, b1, kind in seats if kind == "K06.sill"
                     and not any(a0 < o.s_m < a1 and o.sill_m - 0.3 < b1 - m < o.sill_m + 0.3 for o in named)}
        belts = [(floors[1] - 0.20, floors[1])] + ([(floors[2] - 0.15, floors[2])] if len(floors) > 2 else [])
        if af and af["belts"] is not None:   # T-2526: a door's arch alone keeps these
            belts = list(af["belts"])
        if "belts" in p.street_dress:   # T-2753: the photograph's own string course
            belts = list(p.street_dress["belts"])
        if "belts" in k:   # T-3184: the belts a brick front's picture draws, or none
            belts = list(k["belts"])
        # T-2366: a frieze stands between the stone's top and the soffit
        ytop = af["stone_top_m"] if af else yf
        lines = {0.0, cop_top, ytop, *[bc * i for i in range(1, k["base_courses"] + 1)]}
        lines |= {y for y in sill_beds if y > cop_top + 1e-6}
        lines |= {y for (_, _, _, y) in lined + arches if y > cop_top + 1e-6}
        lines |= {y for band in belts for y in band}
        if fp:   # T-2753: the hood's bed, the door surround's lintel and the carved panel
            pa = fp["panel"]
            lines |= {fbed, fp["door_surround"]["top_m"], pa["bed_m"], pa["bed_m"] + pa["height_m"]}
        if (k.get("coursing") or {}).get("even_below_m"):   # T-2773: the principal sill's bed
            lines.add(float(k["coursing"]["even_below_m"]))
        if (k.get("coursing") or {}).get("rhythm") == "even":   # T-2819: where the face turns smoother
            lines.add(float(k["coursing"]["even_above_m"]))
        if k.get("brick_above_m") is not None and beds is None:   # T-2914: where the brick begins
            lines.add(float(k["brick_above_m"]))
        if beds is not None:   # T-2788: the front's own lines, up to this face's top
            lines = {y for y in beds if y < ytop - 0.02} | {0.0, ytop}
        merged = []
        for y in sorted(round(y, 4) for y in lines if y <= ytop + 1e-6):
            if not merged or y - merged[-1] >= 0.02:
                merged.append(y)
        courses = []
        lo_c, hi_c = k["course_m"]
        for ya, yb in zip(merged, merged[1:]):
            if yb <= base_top + 1e-6:
                courses.append((ya, yb, "base"))
            elif abs(ya - base_top) < 1e-6 and abs(yb - cop_top) < 1e-6:
                courses.append((ya, yb, "coping"))
            elif any(abs(ya - b0) < 1e-6 and abs(yb - b1) < 1e-6 for b0, b1 in belts):
                courses.append((ya, yb, "belt"))
            elif yb - ya < lo_c - 1e-9 and not ("belts" in k and beds is None and ya >= k["brick_above_m"] - 1e-6):
                courses.append((ya, yb, "band"))   # too thin for the walling: a dressed band
            elif yb - ya < lo_c - 1e-9:
                courses.append((ya, yb, "walling"))   # T-3184: in the brick, brick (stone_front.belts)
            else:
                courses += [(a_, b_, "walling") for a_, b_ in self._walling(ya, yb)]
        return holes, arches, seats, belts, courses, square, ytop

    def front_beds(self):
        """T-2773: the bed lines of the street front's courses, bottom up, for a bay laid
        on them; the openings must already be seated (their K06 sills strike lines)."""
        if self.p.arched_front:
            raise ValueError("a bay coursed on the street front's beds needs a front with no arched group")
        mat, O, R, length, t, _ = self._walls["k01.wall.street_front"]
        front = [o for o in self.p.openings if o.wall == "k01.wall.street_front"]
        courses = self._course_plan((O, R, _cross(R, Y)), front, self._yf)[4]
        return sorted({y for ya, yb, _ in courses for y in (ya, yb)})

    def stone_front(self, cid, O, R, length, E, yf, thickness, openings, beds=None, extra=(), dressing=None):
        """The street front as K02 coursed ashlar, laid round what the kits have already
        seated on it (`self.footprints`: K06 sills, K07's stoop, K09's heads, aprons and
        entrance, K08's bay). Course lines are struck on the base, the coping, every K06
        sill's bed, every head and flat-arch top and the belts, and the walling between
        them is cut into equal courses inside the profile's range. An opening or a flat
        arch is a hole in a course; where a kit is seated, the course goes on but its
        stones are dressed smooth and laid flush (no rock face, no chip, a belt not
        proud), so every kit piece stands on a plane face, never on a rock face that
        would bury its foot. Returns the south corner's quoins for the side wall.
        T-2788: an all-stone house lays its flanks, rear and wings here too, each on the
        front's `beds` (`_course_plan`), with no arched group, quoin or named window.
        T-3562: `dressing` lays a side wall (`stone_front.flanks`) in a dressing of its own,
        its rock face the profile's range, where the front's is another (1815's smooth front
        and rock-faced south flank)."""
        p, k = self.p, self.p.stone
        self._flank_rock = None if dressing is None else k["flank_rock_m"]
        N = _cross(R, Y)
        frame = (O, R, N)
        conf = p.worst_conf("footprint", "stories", "storey_heights_m", "construction", "stone_front")
        floors = p.floors_m
        wk, tk = k["wall"], k["trim_edges"]
        r_wall, r_base = wk["recess_m"], k["channel_depth_m"]
        bc = k["base_course_m"]
        base_top = bc * k["base_courses"]
        cop_top = k["coping_top_m"]
        self.instance(cid, "wall", {"length_m": length, "height_m": E, "thickness_m": thickness,
                                    "construction": "masonry", "openings": len(openings),
                                    "fabric": k["fabric"], "dressing": dressing or k["dressing"]},
                      {"base": O, "top": _add(O, _mul(Y, E))})
        holes, arches, seats, belts, courses, square, ytop = self._course_plan(frame, openings, yf, beds, extra)
        if beds is None:
            self.front_course_beds = sorted({y for ya, yb, _ in courses for y in (ya, yb)})
            self.front_courses, self.front_ytop = courses, ytop   # T-3006: a round corner's beds
        af = p.arched_front if beds is None else None
        # T-2753: a proud frontispiece: the courses and flat arches on it laid on its face
        fp = p.frontispiece if beds is None else None
        frame_fp = self.frontispiece_frame(frame) if fp else None
        fs0, fbed = (fp["s_m"], fp["hood"]["bed_m"]) if fp else (None, None)
        rects = holes + arches
        quoins, prev_joints, parity = [], [], 0
        # T-2914: over this line the walling is the K03 brick, its bond turned at the corner
        # as a brick wall's; only the dressed cells (surrounds, quoins, a panel) are stone in it
        brick = k.get("brick_above_m") if beds is None else None
        if brick is not None:
            P = lambda s, y, d: _add(_add(_add(O, _mul(R, s)), _mul(Y, y)), _mul(N, d))
            bb = self.basis(self.front_brick, O, R, Y, 0, k03_brick.phase_u(cid, length, self.tiles[self.fabric[self.front_brick] or MATERIALS["brick"]["fabric"]][0]))
        for ci, (ya, yb, kind) in enumerate(courses):
            trim = kind in ("coping", "belt", "band")
            spec = tk if trim else wk
            lo, hi = k["trim_block_m"] if trim else k["block_m"]
            r = r_base if kind == "base" else r_wall
            jh = (k["channel_m"] if kind == "base" else spec["joint_m"]) / 2
            jv = spec["joint_m"] / 2
            if af and af["banded"] and kind in ("base", "walling"):
                jv = af["banded"]["vertical_joint_m"] / 2   # T-2366: banded, its rising joints hairlines
            ccid = {"base": "k01.wall.rusticated_base", "coping": "k01.wall.coping"}.get(kind, "k01.wall.stone_course")
            cparams = {"bed_m": ya, "height_m": yb - ya, "kind": kind,
                       "fabric": k["trim"] if trim else k["fabric"]}
            if kind == "base":
                cparams |= {"channel_width_m": k["channel_m"], "channel_depth_m": r_base}
            if kind == "coping":
                cparams |= {"fall": k["coping_fall"], "overhang_m": k["coping_overhang_m"],
                            "drip_groove_m": k["drip_groove_m"]}
            cseed = self.instance(ccid, "wall", cparams,
                                  {"bed": _add(O, _mul(Y, ya)), "top": _add(O, _mul(Y, yb))})
            inst = len(self.components[ccid]["instances"]) - 1
            rng = random.Random(cseed)
            obs = [o for o in rects if o[2] < yb - 1e-6 and o[3] > ya + 1e-6]
            here = [q for q in seats if q[2] < yb - 1e-6 and q[3] > ya + 1e-6]
            # T-2753: the dressed stones of the surrounds and the frontispiece's quoins, this course's
            here += [q for q in self.dress_cells(square, ya, yb, ci, kind, length) if q[2] < yb - 1e-6 and q[3] > ya + 1e-6]
            in_brick = brick is not None and kind == "walling" and ya >= brick - 1e-6
            if in_brick:   # T-2914: a kit's seat on the brick is brick behind it, as on a brick wall
                here = [q for q in here if q[4] in DRESSED_CELLS]
            on_fp = bool(fp) and yb <= fbed + 1e-6
            # a seat's edge cuts the course too, unless it falls within 0.08 m of a harder
            # edge (a wall end, an opening, an arch) or of another seat's: no sliver stones
            S = sorted({0.0, length, *[min(max(x, 0.0), length) for o in obs for x in (o[0], o[1])],
                        *((fs0,) if on_fp else ())})
            for x in sorted(min(max(x, 0.0), length) for q in here for x in (q[0], q[1])):
                if all(abs(x - e) >= 0.08 for e in S):
                    S = sorted([*S, x])
            spans = []
            for sa, sb in zip(S, S[1:]):
                if sb - sa < 1e-6:
                    continue
                mid = (sa + sb) / 2
                free, y = [], ya
                for c0, c1 in sorted((o[2], o[3]) for o in obs if o[0] < mid < o[1]):
                    if c0 > y + 1e-6:
                        free.append((y, min(c0, yb)))
                    y = max(y, c1)
                if y < yb - 1e-6:
                    free.append((y, yb))
                if spans and spans[-1][2] == free and abs(spans[-1][1] - sa) < 1e-9 \
                        and spans[-1][3] == self._seated(here, sa, sb) and not (on_fp and abs(sa - fs0) < 1e-9):
                    spans[-1][1] = sb
                else:
                    spans.append([sa, sb, free, self._seated(here, sa, sb)])
            joints_here, j = [], 0
            corner = "south" in k["corners"] and kind in ("base", "walling")
            for sa, sb, free, _ in spans:
                for fy0, fy1 in free:
                    if in_brick and not self._seated(here, sa, sb, fy0, fy1):
                        self.prim(self.front_brick).face([P(sa, fy0, 0.0), P(sb, fy0, 0.0), P(sb, fy1, 0.0), P(sa, fy1, 0.0)],
                                                N, bb, conf)
                        continue
                    first = None
                    if corner and sa == 0.0 and abs(fy0 - ya) < 1e-9 and abs(fy1 - yb) < 1e-9 \
                            and not self._seated(here, 0.0, min(sb, hi), fy0, fy1):
                        rlo, rhi = k["quoin_return_m"]
                        long_side = parity % 2 == 0
                        # to the centimetre, so two returns never leave the brick a sliver
                        ret = round(rng.uniform(0.8 * rhi, rhi) if long_side else rng.uniform(rlo, 1.2 * rlo), 2)
                        first = lo if long_side else min(hi, 0.75 * hi)
                        if "south_return_m" not in k:   # T-2581: a strip is laid below
                            quoins.append((ret, ya, yb, kind, jh, jv, r))
                        parity += 1
                    full = abs(fy0 - ya) < 1e-9 and abs(fy1 - yb) < 1e-9
                    pieces = _lay(rng, sa, sb, lo, hi, first, prev_joints if full else ())
                    skip = frozenset()
                    for s0, s1 in pieces:
                        proud = on_fp and s0 >= fs0 - 1e-9
                        fr = frame_fp if proud else frame
                        joints = [0.0 if fy0 <= 1e-9 else jh, 0.0 if s1 >= length - 1e-9 else jv,
                                  0.0 if fy1 >= ytop - 1e-9 else jh,
                                  0.0 if s0 <= 1e-9 or (proud and abs(s0 - fs0) < 1e-9) else jv]
                        bseed = self._stone_seed(ccid, inst, j)
                        j += 1
                        # a kit seated on this stone: dressed smooth and flush, of the trim
                        flush = self._seated(here, s0, s1, fy0, fy1)
                        if kind == "coping" and not flush:
                            self.coping_piece(fr, s0, s1, fy0, fy1, joints, bseed, conf, r)
                        else:
                            dressed = trim or flush
                            brng = random.Random(bseed ^ 0x5EED)
                            rock = brng.uniform(*self._rock_range(ya, yb)) if not dressed else 0.0
                            skip = self.stone(fr, [(s0, fy0), (s1, fy0), (s1, fy1), (s0, fy1)], joints,
                                              "limestone_trim" if dressed else "rough_stone_trim",
                                              bseed, conf, recess=r, bevel=(tk if dressed else wk)["bevel_m"],
                                              F=0.05 if kind == "belt" and not flush else 0.0, rock=rock,
                                              chips=None if dressed else spec, skip=skip if not dressed else frozenset())
                        if kind == "base" and abs(fy1 - base_top) < 1e-6:
                            # the rusticated base's channels are deeper than the joints over
                            # it: a ledge closes the step between the two mortar floors
                            self.prim("mortar").face([_add(_add(fr[0], _mul(R, s)), _add(_mul(Y, base_top), _mul(N, d)))
                                                      for s, d in ((s0, -r_base), (s1, -r_base), (s1, -r_wall), (s0, -r_wall))],
                                                     _mul(Y, -1), self.basis("mortar", O, R, N, bseed), conf)
                        if 1e-9 < s1 < length - 1e-9:
                            joints_here.append(s1)
            prev_joints = joints_here
            if "south_return_m" in k:
                # T-2581: every course turns the corner the same length, the strip's edge
                # straight against the brick, up to the wall head
                quoins.append((k["south_return_m"], ya, yb, kind, jh, jv, r))
        if "south_return_m" in k and E - ytop > 0.02:
            quoins.append((k["south_return_m"], ytop, E, "walling", wk["joint_m"] / 2, wk["joint_m"] / 2, r_wall))
        for s0, s1, y1, y2 in arches:
            self.flat_arch(frame_fp if fp and s0 >= fs0 and y2 <= fbed else frame, s0, s1, y1, y2 - y1, conf, r_wall)
        if beds is None:
            self.street_window_dress(frame, square, conf, r_wall)
        elif any(o.plain for o in square):   # T-3097: a read round head's spandrels on a side face
            self.street_window_dress(frame, [o for o in square if o.plain], conf, r_wall, read=True)
        if beds is None:
            if p.street_dress.get("carved_bands"):   # T-2915: the belts carved off a picture
                k01_arched_front.street_carved_bands(self, frame, p.street_dress["carved_bands"], conf)
        if fp:
            self.frontispiece(frame, length, conf)
        if af:
            k01_arched_front.lay(self, frame, yf, length, conf, r_wall)
        if beds is None and p.street_iron:   # T-3184: a brick front's balconettes and stoop rails
            # T-3271: the front's own; a balconette naming a side wall is laid on that wall (build)
            k01_arched_front.street_iron(self, frame, _front_iron(p.street_iron), conf)
        if beds is None:   # T-3270: the frieze's carved roundels, where street_front_trim names them
            k09_frontage.frieze(self, frame, max(conf, p.conf("street_front_trim")))
            k09_frontage.loggia(self, frame, max(conf, p.conf("street_front_trim")))   # T-3715
        # the wall behind the soffit, up to the eave: inside the roof, one plain face
        # (T-3112: from the pier's side, which stops under the cap)
        P = lambda s, y, d: _add(_add(_add(O, _mul(R, s)), _mul(Y, y)), _mul(N, d))
        s_lo = p.front_pier["to_m"] if p.front_pier and beds is None else 0.0
        s_hi = length
        if p.cant_corner:   # T-3186: and stopped where a canted corner cuts the wall
            c0, c1 = k01_frontage_params.cant_corner_plan(p.cant_corner, p.depth_m, p.width_m)["walls"].get(
                cid, (length, length))
            s_lo, s_hi = (max(s_lo, c1), s_hi) if c0 <= 1e-9 else (s_lo, min(s_hi, c0))
        if (p.round_corner or {}).get("to_eave") and beds is None:   # T-3314: and at a round carried up
            c0, c1 = k01_frontage_params.round_corner_spans(p.round_corner, p.depth_m, p.width_m)["walls"][cid]
            s_lo, s_hi = (max(s_lo, c1), s_hi) if c0 <= 1e-9 else (s_lo, min(s_hi, c0))
        if cid == "k01.wall.street_front" and (p.shaped_gable or {}).get("run_on"):
            # T-3365: and stopped where the gable's run-on cuts the front down under it
            from . import k01_shaped_gable
            s_hi = min(s_hi, k01_shaped_gable.run_on_wall_holes(p)["k01.wall.street_front"][0][0])
        if E - yf > 1e-6:
            if brick is not None:   # T-2914: brick up to the eave
                self.prim(self.front_brick).face([P(s_lo, yf, 0.0), P(s_hi, yf, 0.0), P(s_hi, E, 0.0), P(s_lo, E, 0.0)], N, bb, conf)
            else:
                self.prim("rough_stone_trim").face([P(s_lo, yf, 0.0), P(s_hi, yf, 0.0), P(s_hi, E, 0.0), P(s_lo, E, 0.0)],
                                                   N, self.basis("rough_stone_trim", O, R, Y, 0), conf)
        return frame, quoins

    def street_window_dress(self, frame, openings, conf, recess, read=False):
        """T-2752: what the coursing leaves in a named street window's hole (`street_front_windows`):
        a mullion between its lights, one dressed stone from sill to head, and over a segmental
        head the spandrels from K06's curve up to the hole's top, flush strips of the walling
        (the photograph draws the head as a plain line in the ashlar, under no band or block).
        K06 builds each light's reveal, so the mullion's sides and the head's soffit are its."""
        from . import k06_windows
        wall_frame = frame
        hj = self.p.stone["wall"]["joint_m"] / 2
        cid = "k01.opening.street_dress"
        for op in openings:
            # T-3097: `read`, a side face's plain or round-headed window read off a picture
            # T-3184: or a stone basement's round-headed light read off a picture (1834's)
            if not (op.component.startswith(STREET_WINDOW) or (read and op.plain)
                    or (op.plain and op.component == "k01.opening.sash_round_plain" and op.wall == "k01.wall.street_front")):
                continue
            # T-2753: a window on the frontispiece is dressed on its face
            frame = self.frontispiece_frame(wall_frame) if self.p.on_frontispiece(op) else wall_frame
            O, R, N = frame
            P = lambda s, y: _add(_add(O, _mul(R, s)), _mul(Y, y))
            v = self.kit_variant(op)
            bays, mull = v.get("bays", 1), v.get("mullion_m", 0.0)
            if bays == 1 and v["head"] == "flat":
                continue
            s0, s1, y0, y1 = op.s_m - op.width_m / 2, op.s_m + op.width_m / 2, op.sill_m, op.head_m
            self.instance(cid, "opening", {"of": op.component, "bays": bays, "mullion_m": mull, "head": v["head"]},
                          {"sill": P(op.s_m, y0), "head": P(op.s_m, y1)})
            inst, j = len(self.components[cid]["instances"]) - 1, 0
            bw = (op.width_m - mull * (bays - 1)) / bays
            for b in range(1, bays):
                m0 = s0 + b * bw + (b - 1) * mull
                self.stone(frame, [(m0, y0), (m0 + mull, y0), (m0 + mull, y1), (m0, y1)], [hj, 0.0, hj, 0.0],
                           "dress_stone", self._stone_seed(cid, inst, j), conf, recess=recess, bevel=0.0)
                j += 1
            if v["head"] in ("segmental", "round"):   # T-2889: a round head's spandrels too
                ros = k06_windows.rise_over_span(v, self._kit)
                rr = v.get("head_radius_ratio", 1.0)
                rise = k06_windows.Head(v["head"], s0, s1, 0.0, ros, rr).rise
                hd = k06_windows.Head(v["head"], s0, s1, y1 - rise, ros, rr)
                curve = hd.curve(0.0, s1, s0)
                for q0, q1 in zip(curve, curve[1:]):    # q0 right of q1
                    pts = []
                    for q in ((q1[0], q1[1]), (q0[0], q0[1]), (q0[0], y1), (q1[0], y1)):
                        if not pts or math.dist(pts[-1], q) > 1e-4:
                            pts.append(q)
                    if math.dist(pts[0], pts[-1]) < 1e-4:
                        pts.pop()
                    if len(pts) < 3 or max(y1 - q0[1], y1 - q1[1]) < 0.003:
                        continue
                    ba = self.p.stone.get("brick_above_m")
                    if ba is not None and min(q[1] for q in pts) >= ba - 1e-6:
                        # T-2914: a spandrel over the brick line is brick, flush, its bond the wall's
                        bb = self.basis(self.front_brick, O, R, Y, 0, k03_brick.phase_u(
                            "k01.wall.street_front", self.p.width_m, self.tiles[self.fabric["brick"] or MATERIALS["brick"]["fabric"]][0]))
                        self.prim(self.front_brick).face([P(*q) for q in pts], N, bb, conf)
                        continue
                    self.stone(frame, pts, [0.0] * len(pts), "rough_stone_trim", self._stone_seed(cid, inst, j), conf,
                               recess=recess, bevel=0.0)
                    j += 1
                ring = next((r for r in self.p.street_dress.get("voussoirs", ())
                             if abs(r["s_m"] - op.s_m) < 1e-6 and abs(r["sill_m"] - op.sill_m) < 1e-6), None)
                if ring:
                    j = self.street_voussoirs(frame, hd, ring, conf, recess, cid, inst, j)
                arc = next((r for r in self.p.street_dress.get("architraves", ())
                            if abs(r["s_m"] - op.s_m) < 1e-6 and abs(r["sill_m"] - op.sill_m) < 1e-6), None)
                if arc:
                    self.street_architrave(frame, hd, y0, arc, conf, recess, cid, inst, j)

    KEYSTONE_PROUD_M = 0.03   # T-2889: a keystone stands this far before its ring

    def street_voussoirs(self, frame, hd, ring, conf, recess, cid, inst, j):
        """T-2889: a named window's arch turned in `ring["stones"]` dressed voussoirs between
        the head's curve and a ring `ring_m` outside it, each cut on radii from the head's own
        centre and standing `proud_m` before the wall, so that where the ring rises past a
        shaped gable's foot it stands before the gable's face as well; the middle stone is the
        keystone, carried up to `key_m` over the crown and a little prouder (1812 Prairie's
        third storey, its photograph)."""
        wk = self.p.stone["wall"]
        hj = wk["joint_m"] / 2
        r0, r1 = hd.R, hd.R + ring["ring_m"]
        cy = hd.cy
        ta = math.atan2(hd.spring - cy, hd.s1 - hd.cx)
        n = ring["stones"]
        angs = [ta + (math.pi - 2 * ta) * i / n for i in range(n + 1)]
        P = lambda r_, t: (hd.cx + r_ * math.cos(t), cy + r_ * math.sin(t))
        kw, kh = ring["key_m"]
        crown = hd.apex()
        for i, (a0, a1) in enumerate(zip(angs, angs[1:])):
            mid = (a0 + a1) / 2
            bed = _unit(_add(_mul(frame[1], math.cos(mid)), _mul(Y, math.sin(mid))))
            if i == n // 2:   # the keystone
                pts = [P(r0, a0), (hd.cx + kw / 2, crown + kh), (hd.cx - kw / 2, crown + kh), P(r0, a1)]
                F = ring["proud_m"] + self.KEYSTONE_PROUD_M
            else:
                # T-3091: long and short in turn, the keystone's neighbours short
                r_ = r0 + ring["short_m"] if "short_m" in ring and (i - n // 2) % 2 else r1
                pts = [P(r0, a0), P(r_, a0), P(r_, a1), P(r0, a1)]
                F = ring["proud_m"]
            self.stone(frame, pts, [hj] * 4, "dress_stone", self._stone_seed(cid, inst, j), conf,
                       recess=recess, bevel=wk["bevel_m"], F=F, bed=bed)
            j += 1
        return j

    ARCHITRAVE_PIECES = 12    # T-1881: an architrave's arch in this many straight pieces
    ARCHITRAVE_INNER = 0.55   # T-1881: the inner fascia's share of the band, next the light

    def street_architrave(self, frame, hd, sill, arc, conf, recess, cid, inst, j):
        """T-1881: a named window's round head framed by a moulded architrave
        (`street_front_windows.windows[k].architrave`, 1729 Prairie's front in the 1890 plate):
        a band `band_m` broad down each jamb from the sill to the springing and on round the
        arch, in two fascias, the outer `proud_m` before the wall and the inner half that, laid
        without joints or bevel so the band reads as one moulding; an impost block stepping out past the band and before it
        at the springing; and a keystone over the crown, a little prouder."""
        b, F = arc["band_m"], arc["proud_m"]
        ys, cx, r0 = hd.spring, hd.cx, hd.R
        z4 = [0.0] * 4

        def lay(pts, f):
            nonlocal j
            self.stone(frame, pts, z4, "dress_stone", self._stone_seed(cid, inst, j), conf,
                       recess=recess, bevel=0.0, F=f)
            j += 1
        # moulded in two fascias: the inner one, next the light, half as proud as the outer, so
        # the step between them draws the shadow line the plate shows round each head
        n = self.ARCHITRAVE_PIECES
        for w0, w1, f in ((0.0, b * self.ARCHITRAVE_INNER, F * 0.5), (b * self.ARCHITRAVE_INNER, b, F)):
            for a0, a1 in ((hd.s0 - w1, hd.s0 - w0), (hd.s1 + w0, hd.s1 + w1)):   # the jambs
                lay([(a0, sill), (a1, sill), (a1, ys), (a0, ys)], f)
            ri, ro = r0 + w0, r0 + w1
            for i in range(n):                                              # the arch, right to left
                t0, t1 = math.pi * i / n, math.pi * (i + 1) / n
                lay([(cx + ri * math.cos(t0), ys + ri * math.sin(t0)), (cx + ro * math.cos(t0), ys + ro * math.sin(t0)),
                     (cx + ro * math.cos(t1), ys + ro * math.sin(t1)), (cx + ri * math.cos(t1), ys + ri * math.sin(t1))], f)
        if arc.get("impost_m"):
            ih, io = arc["impost_m"]
            for a0, a1 in ((hd.s0 - b - io, hd.s0), (hd.s1, hd.s1 + b + io)):
                lay([(a0, ys - ih), (a1, ys - ih), (a1, ys), (a0, ys)], F + io)
        if arc.get("key_m"):
            kw, kh = arc["key_m"]
            yk = ys + r0                                                    # on the crown, before the band
            lay([(cx - kw / 2, yk), (cx + kw / 2, yk), (cx + kw / 2, ys + r0 + kh), (cx - kw / 2, ys + r0 + kh)],
                F + self.KEYSTONE_PROUD_M)
        ft = arc.get("foot")
        if ft:
            # T-1881: the light's foot (the 1890 plate's big principal-storey light): its sill
            # standing proud under it with an ear either side of the band's feet; under that a
            # longer sill on two corbels, and under it a sunk panel, its field left at the wall's
            # face inside a fillet standing round it
            (sl, sh, sp), (bw, bh, bp) = ft["sill_m"], ft["blocks_m"]
            (tl, th, tp, tg), (cw, ch, cp, ca), (pw, ph, pf) = ft["table_m"], ft["corbels_m"], ft["panel_m"]
            lay([(cx - sl / 2, sill - sh), (cx + sl / 2, sill - sh), (cx + sl / 2, sill), (cx - sl / 2, sill)], sp)
            for a0, a1 in ((hd.s0 - b - bw, hd.s0 - b), (hd.s1 + b, hd.s1 + b + bw)):
                lay([(a0, sill), (a1, sill), (a1, sill + bh), (a0, sill + bh)], bp)
            yt = sill - sh - tg                                             # the table's top
            lay([(cx - tl / 2, yt - th), (cx + tl / 2, yt - th), (cx + tl / 2, yt), (cx - tl / 2, yt)], tp)
            y1, y0 = yt - th, yt - th - ph                                   # the panel
            for c in (cx - ca / 2, cx + ca / 2):                             # the corbels, under the table
                lay([(c - cw / 2, y1 - ch), (c + cw / 2, y1 - ch), (c + cw / 2, y1), (c - cw / 2, y1)], cp)
            x0, x1 = cx - pw / 2, cx + pw / 2
            ff = min(0.08, tp / 2)
            for pts in ([(x0, y0), (x1, y0), (x1, y0 + pf), (x0, y0 + pf)],             # the fillet's bed
                        [(x0, y0 + pf), (x0 + pf, y0 + pf), (x0 + pf, y1), (x0, y1)],   # its sides, up to the table
                        [(x1 - pf, y0 + pf), (x1, y0 + pf), (x1, y1), (x1 - pf, y1)]):
                lay(pts, ff)
        self.architrave_meta = getattr(self, "architrave_meta", []) + [
            {"s_m": arc["s_m"], "sill_m": arc["sill_m"], "spring_m": round(ys, 4), "radius_m": round(r0, 4),
             "outer_m": [round(hd.s0 - b, 4), round(hd.s1 + b, 4)], "impost": bool(arc.get("impost_m")),
             "key": bool(arc.get("key_m")), "foot": bool(ft)}]
        return j

    # -- T-2753: the dressed surrounds and the proud frontispiece --------------------------
    def frontispiece_frame(self, frame):
        """The street front's frame moved out to the frontispiece's face."""
        O, R, N = frame
        return (_add(O, _mul(N, self.p.frontispiece["proud_m"])), R, N)

    def dress_cells(self, openings, ya, yb, ci, kind, length):
        """The cells of course `ci` [ya, yb] whose stones are dressed smooth and laid flush, as
        a kit's seat is: each surrounded window's jambs, a stone `returns_m` long and short in
        turn up the courses, and its lintel course over the head, the short return past each
        jamb (`street_dress.surrounds`);
        the frontispiece's two arrises quoined the same way from the coping up; the door's
        surround, a band round it and its lintel; and the carved panel's bed. Empty for a
        front with none of them, so every other house's coursing is untouched."""
        p, out = self.p, []
        su, fp = p.street_dress.get("surrounds"), p.frontispiece
        if su:
            ret = su["returns_m"][ci % 2]
            for o in openings:
                if not o.component.startswith(STREET_WINDOW) or not any(
                        p.floors_m[k] <= o.sill_m < (p.floors_m[k + 1] if k + 1 < len(p.floors_m) else 1e9)
                        for k in su["storeys"]):
                    continue
                s0, s1 = o.s_m - o.width_m / 2, o.s_m + o.width_m / 2
                if min(yb, o.head_m) - max(ya, o.sill_m) >= 0.05:
                    out += [(max(s0 - ret, 0.0), s0, o.sill_m, o.head_m, "K01.surround"),
                            (s1, min(s1 + ret, length), o.sill_m, o.head_m, "K01.surround")]
                lo = su["returns_m"][0]   # the lintel runs the short return past each jamb
                if any("key" in h and abs(h["s_m"] - o.s_m) < 1e-6 and abs(h["sill_m"] - o.sill_m) < 1e-6
                       for h in p.street_dress.get("hoods", ())):
                    continue   # T-3365: a splayed key block is this light's lintel
                out.append((max(s0 - lo, 0.0), min(s1 + lo, length), o.head_m, o.head_m + su["lintel_m"], "K01.surround"))
        if fp:
            bed, q = fp["hood"]["bed_m"], fp["quoins_m"][ci % 2]
            if kind != "base" and kind != "coping" and yb <= bed + 1e-6:
                out += [(fp["s_m"], fp["s_m"] + q, ya, yb, "K01.quoin"), (length - q, length, ya, yb, "K01.quoin")]
            door = next(o for o in openings if o.component == "k01.opening.door_leaf")
            ds = fp["door_surround"]
            d0, d1 = door.s_m - door.width_m / 2, door.s_m + door.width_m / 2
            out += [(d0 - ds["band_m"], d0, door.sill_m, door.head_m, "K01.surround"),
                    (d1, d1 + ds["band_m"], door.sill_m, door.head_m, "K01.surround"),
                    (d0 - ds["band_m"], d1 + ds["band_m"], door.head_m, ds["top_m"], "K01.surround")]
            pa = fp["panel"]
            out.append((pa["s_m"] - pa["width_m"] / 2, pa["s_m"] + pa["width_m"] / 2, pa["bed_m"],
                        pa["bed_m"] + pa["height_m"], "K01.panel"))
        return out

    def frontispiece(self, frame, length, conf):
        """k01.wall.street_frontispiece: what closes the step the frontispiece's face makes —
        its returns at both arrises, grade to the hood's bed — and the hood mould capping
        it over its window, out past its face and its north arris; and the carved panel over
        the door: a raised moulded border and, inside it, a raised oval cartouche standing
        for the carving (the print's figures are not modelled)."""
        p, fp = self.p, self.p.frontispiece
        O, R, N = frame
        Of = self.frontispiece_frame(frame)
        P = lambda s, y, d: _add(_add(_add(O, _mul(R, s)), _mul(Y, y)), _mul(N, d))
        s0, pr, h = fp["s_m"], fp["proud_m"], fp["hood"]
        conf = max(conf, p.conf("street_front_frontispiece"))
        seed = self.instance("k01.wall.street_frontispiece", "wall",
                             {"s_m": s0, "proud_m": pr, "quoins_m": list(fp["quoins_m"]),
                              "hood_m": [h["bed_m"], h["top_m"]], "hood_overhang_m": h["overhang_m"],
                              "door_surround_band_m": fp["door_surround"]["band_m"]},
                             {"north_arris": P(s0, 0.0, pr), "hood": P((s0 + length) / 2, h["bed_m"], pr)})
        cop = p.stone["coping_top_m"]
        for s, hint in ((s0, _mul(R, -1)), (length, R)):
            for y0, y1, mat in ((0.0, cop, "rough_stone_trim"), (cop, h["bed_m"], "limestone_trim")):
                self.prim(mat).face([P(s, y0, 0.0), P(s, y0, pr), P(s, y1, pr), P(s, y1, 0.0)], hint,
                                    self.basis(mat, O, N, Y, seed), conf)
        # the hood mould: a weathered slab, its drip a fillet under its front edge
        ov = h["overhang_m"]
        self.proud_box("limestone_trim", frame, s0 - ov, length, h["bed_m"] + 0.05, h["top_m"], pr + ov, seed, conf)
        self.proud_box("limestone_trim", frame, s0 - ov + 0.03, length, h["bed_m"], h["bed_m"] + 0.05, pr + ov - 0.03,
                       seed, conf)
        # the carved panel, on the frontispiece's face
        pa = fp["panel"]
        cs = self.instance("k01.wall.carved_panel", "wall",
                           {"width_m": pa["width_m"], "height_m": pa["height_m"], "proud_m": pa["proud_m"],
                            "carving": "an oval cartouche standing for the print's figures"},
                           {"centre": P(pa["s_m"], pa["bed_m"] + pa["height_m"] / 2, pr)})
        a0, a1 = pa["s_m"] - pa["width_m"] / 2, pa["s_m"] + pa["width_m"] / 2
        b0, b1 = pa["bed_m"], pa["bed_m"] + pa["height_m"]
        e, dp = 0.06, pa["proud_m"]
        for c0, c1, r0, r1 in ((a0, a1, b0, b0 + e), (a0, a1, b1 - e, b1), (a0, a0 + e, b0 + e, b1 - e),
                               (a1 - e, a1, b0 + e, b1 - e)):
            self.proud_box("limestone_trim", Of, c0, c1, r0, r1, dp, cs, conf)
        cx, cy = pa["s_m"], (b0 + b1) / 2
        rx, ry = (a1 - a0) / 2 - e - 0.06, (b1 - b0) / 2 - e - 0.04
        ring = [(cx + rx * math.cos(2 * math.pi * i / 16), cy + ry * math.sin(2 * math.pi * i / 16)) for i in range(16)]
        Pf = lambda q, d: _add(_add(_add(Of[0], _mul(R, q[0])), _mul(Y, q[1])), _mul(N, d))
        pm = self.prim("limestone_trim")
        pm.face([Pf(q, dp) for q in ring], N, self.basis("limestone_trim", Of[0], R, Y, cs), conf)
        for i in range(16):
            qa, qb = ring[i], ring[(i + 1) % 16]
            out = _unit(_add(_mul(R, qb[1] - qa[1]), _mul(Y, qa[0] - qb[0])))
            pm.face([Pf(qa, 0.0), Pf(qb, 0.0), Pf(qb, dp), Pf(qa, dp)], out,
                    self.basis("limestone_trim", Of[0], R, N, cs), conf)

    def _walling(self, ya, yb):
        """The walling courses between two struck lines. Equal courses, as few as the
        profile's tallest allows; or, where the record's `coursing` reads the photograph's
        rhythm (T-2566), a high course and a low one in turn from the bed up, the low one
        `low_ratio` of the high (or the profile's least course, if that is more), both
        inside the profile's course range. Every span from `even_above_m` up is laid even,
        and (T-2773) every span under `even_below_m`, where one is named, as the 1888 plate
        lays Keith's front from the principal sill down; `deep_max_m`, where named, holds the
        high course under the photograph's reading rather than the profile's tallest."""
        k = self.p.stone
        lo_c, hi_c = k["course_m"]
        h = yb - ya
        c = k.get("coursing")
        if c and c["rhythm"] == "alternating" and ya < c["even_above_m"] - 1e-6 \
                and not yb <= c.get("even_below_m", 0.0) + 1e-6:
            r = c["low_ratio"]
            deep_max = min(hi_c, c.get("deep_max_m", hi_c))   # T-2773: the photograph's deep course
            for n in range(1, 64):
                high, low = (n + 1) // 2, n // 2
                th = h / (high + r * low)
                tl = r * th
                if low and tl < lo_c:   # the low course at the profile's least, the high ones take the rest
                    tl = lo_c
                    th = (h - low * tl) / high
                if th > deep_max + 1e-9:
                    continue
                if th < tl - 1e-9:
                    break
                out, y = [], ya
                for i in range(n):
                    step = th if i % 2 == 0 else tl
                    out.append((y, yb if i == n - 1 else y + step))
                    y += step
                return out
        n_ = math.ceil(h / hi_c - 1e-9)
        return [(ya + h * i / n_, ya + h * (i + 1) / n_) for i in range(n_)]

    def _rock_range(self, ya, yb):
        """The rock face a walling stone may rise, inside the profile's range: the whole
        range without a `coursing`; with one (T-2566), the upper half on a high course
        and the lower half on a low one, as the photograph's deep and shallow courses
        read, and the bottom `even_rock_share` of it on the even courses above
        `even_above_m`. T-3562: a flank laid in its own dressing takes the profile's whole range."""
        if getattr(self, "_flank_rock", None) is not None:
            return self._flank_rock
        lo, hi = self.p.stone["rock_face_m"]
        c = self.p.stone.get("coursing")
        if not c or hi <= lo:
            return lo, hi
        if ya >= c["even_above_m"] - 1e-6:
            return lo, lo + (hi - lo) * c["even_rock_share"]
        if c["rhythm"] == "even":   # T-2819: no high and low courses, the whole range below the line
            return lo, hi
        mid = (lo + hi) / 2
        lo_c, hi_c = self.p.stone["course_m"]
        return (mid, hi) if yb - ya >= (lo_c + hi_c) / 2 else (lo, mid)

    @staticmethod
    def _seated(seats, s0, s1, y0=None, y1=None) -> bool:
        """Does any kit stand on the cell [s0, s1] x [y0, y1] (any height if y is None)?"""
        return any(q[0] < s1 - 1e-6 and q[1] > s0 + 1e-6
                   and (y0 is None or (q[2] < y1 - 1e-6 and q[3] > y0 + 1e-6)) for q in seats)

    def quoins(self, frame, length, quoins):
        """k01.wall.corner_bond: the front's corner stones returned on the south wall,
        long and short in turn, laid in its brick; a step closes each one's mortar
        floor to the brick face beside, above and below it."""
        O, R, N = frame
        k = self.p.stone
        P = lambda s, y, d: _add(_add(_add(O, _mul(R, s)), _mul(Y, y)), _mul(N, d))
        conf = self.p.worst_conf("footprint", "stories", "storey_heights_m", "construction", "stone_front")
        cid = "k01.wall.corner_bond"
        rows = sorted(quoins, key=lambda q: q[1])
        strip = "south_return_m" in k
        prev = ()
        for i, (ret, ya, yb, kind, jh, jv, r) in enumerate(rows):
            seed = self.instance(cid, "wall", {"return_m": ret, "bed_m": ya, "height_m": yb - ya, "kind": kind,
                                               "fabric": k["fabric"]},
                                 {"corner": P(length, ya, 0.0)})
            inst = len(self.components[cid]["instances"]) - 1
            s0 = length - ret
            if not strip:
                rock = random.Random(seed ^ 0x5EED).uniform(*self._rock_range(ya, yb))
                self.stone(frame, [(s0, ya), (length, ya), (length, yb), (s0, yb)],
                           [0.0 if ya <= 1e-9 else jh, 0.0, jh, jv], "rough_stone_trim",
                           self._stone_seed(cid, inst, 0), conf, recess=r, bevel=k["wall"]["bevel_m"],
                           rock=rock, chips=k["wall"])
            else:
                # T-2581: a straight strip is cut into the front's own blocks, its rising
                # joints kept off the course below's; a trim course turns as dressed trim
                trim = kind in ("coping", "belt", "band")
                spec = k["trim_edges"] if trim else k["wall"]
                lo, hi = k["trim_block_m"] if trim else k["block_m"]
                pieces = _lay(random.Random(seed), s0, length, lo, hi, None, prev)
                prev = [b for _, b in pieces[:-1]]
                top = i + 1 == len(rows)
                for j, (a0, a1) in enumerate(pieces):
                    bseed = self._stone_seed(cid, inst, j)
                    rock = 0.0 if trim else random.Random(bseed ^ 0x5EED).uniform(*self._rock_range(ya, yb))
                    self.stone(frame, [(a0, ya), (a1, ya), (a1, yb), (a0, yb)],
                               [0.0 if ya <= 1e-9 else jh, 0.0 if a1 >= length - 1e-9 else jv,
                                0.0 if top else jh, jv], "limestone_trim" if trim else "rough_stone_trim",
                               bseed, conf, recess=r, bevel=spec["bevel_m"], rock=rock,
                               chips=None if trim else spec)
            steps = [((s0, yb, -r), (s0, ya, -r), (s0, ya, 0.0), (s0, yb, 0.0), R)]
            below = rows[i - 1] if i > 0 and abs(rows[i - 1][2] - ya) < 1e-6 else None
            above = rows[i + 1] if i + 1 < len(rows) and abs(rows[i + 1][1] - yb) < 1e-6 else None
            ob = length - (above[0] if above else 0.0)
            if ob > s0 + 1e-6:
                steps.append(((s0, yb, -r), (ob, yb, -r), (ob, yb, 0.0), (s0, yb, 0.0), _mul(Y, -1)))
            ub = length - (below[0] if below else 0.0)
            if ya > 1e-9 and ub > s0 + 1e-6:
                steps.append(((s0, ya, -r), (ub, ya, -r), (ub, ya, 0.0), (s0, ya, 0.0), Y))
            for *pts, hint in steps:
                self.prim("mortar").face([P(*q) for q in pts], hint, self.basis("mortar", O, R, Y, seed), conf)

    # -- K06 glazing (T-2298) ------------------------------------------------------------
    # K06 role -> this assembly's material. The reveal is the wall's own body and the
    # sill the front's stone trim; the head band is left out, since the K01 lintel (or a
    # brick wall's own head) dresses the head. A role not named here — a mullion, a
    # came, a well — is one this house's variants do not build, and is refused.
    K06_ROLES = {"reveal": None, "sill": "stone", "frame": "sash", "sash_outer": "sash",
                 "sash_inner": "sash", "glass_outer": "glass", "glass_inner": "glass",
                 "blind": "blind", "curtain": "curtain", "backing": "backing",
                 # T-3091: a pictured leaded light's cames (1812's small arched window), in the iron
                 "came": "iron"}

    # -- k01.wall.front_pier (T-3112) ---------------------------------------------------
    PIER_LIP_M = 0.03   # the weathering's slate stands this far over the cap at its front edge
    PIER_HIP_DEG = 75.0   # T-1890 (2026-11-09): the face the cut over the pier stops at, upright
    PIER_HIP_BACK_M = 0.6   # ...and how far behind the weathering's meeting with the north eave it dies out

    def pier_slope(self):
        """T-3112: the weathering's top over the pier, as y(u): from the cap's front edge,
        PIER_LIP_M over the cap's top, rising back at the record's pitch."""
        fp = self.p.front_pier
        tp = math.tan(math.radians(fp["weathering_pitch_deg"]))
        front, yt = self.p.depth_m + fp["cap_proud_m"], fp["cap_m"][1]
        return lambda u: yt + self.PIER_LIP_M + (front - u) * tp

    def front_pier(self, thickness):
        """T-3112: the pier at the street front's low-s end (`front_pier`), laid after the
        front (whose courses stop at it): the front's base and coping, then rock-faced
        walling in courses of the front's own range, unbroken by the front's belts, up to a
        dressed band, one rock-faced course and a moulded cap, the band and the cap proud of
        the pier and returned along the side wall as far back as the weathering over them
        reaches the soffit. The weathering, and the eave cut back over it, are the roof's."""
        p, k, fp = self.p, self.p.stone, self.p.front_pier
        D, to = p.depth_m, fp["to_m"]
        (b0, b1), (c0, c1) = fp["band_m"], fp["cap_m"]
        conf = p.worst_conf("footprint", "stories", "storey_heights_m", "construction", "stone_front", "front_pier")
        cid = "k01.wall.front_pier"
        seed0 = self.instance(cid, "wall", {"length_m": to, "height_m": c1, "thickness_m": thickness,
                                            "construction": "masonry", "fabric": k["fabric"],
                                            "dressing": k["dressing"], "band_m": list(fp["band_m"]),
                                            "cap_m": list(fp["cap_m"]), "cap_proud_m": fp["cap_proud_m"]},
                              {"base": (D, 0.0, 0.0), "top": (D, c1, 0.0)})
        inst = len(self.components[cid]["instances"]) - 1
        rng = random.Random(seed0)
        frame = ((D, 0.0, 0.0), (0.0, 0.0, -1.0), (1.0, 0.0, 0.0))
        wk, tk = k["wall"], k["trim_edges"]
        base_top, cop_top = k["base_course_m"] * k["base_courses"], k["coping_top_m"]
        # the front's own bed lines below the band, less its belts', walled anew between them
        belts = {y for ya, yb, kind in self.front_courses if kind == "belt" for y in (ya, yb)}
        lines = sorted({0.0, b0, *[y for ya, yb, _ in self.front_courses for y in (ya, yb)
                                   if y < b0 - 0.1 and all(abs(y - e) > 1e-6 for e in belts)]})
        courses = []
        for ya, yb in zip(lines, lines[1:]):
            if yb <= base_top + 1e-6:
                courses.append((ya, yb, "base"))
            elif abs(ya - base_top) < 1e-6 and abs(yb - cop_top) < 1e-6:
                courses.append((ya, yb, "coping"))
            else:
                courses += [(a_, b_, "walling") for a_, b_ in self._walling(ya, yb)]
        courses += [(b0, b1, "band"), (b1, c0, "walling"), (c0, c1, "cap")]
        prev, j = (), 0
        for ya, yb, kind in courses:
            trim = kind in ("coping", "band", "cap")
            spec = tk if trim else wk
            lo, hi = k["trim_block_m"] if trim else k["block_m"]
            r = k["channel_depth_m"] if kind == "base" else wk["recess_m"]
            jh = (k["channel_m"] if kind == "base" else spec["joint_m"]) / 2
            jv = spec["joint_m"] / 2
            pieces = [(0.0, to)] if trim else _lay(rng, 0.0, to, lo, max(lo, min(hi, to)), None, prev)
            prev = [s1 for _, s1 in pieces[:-1]]
            for s0, s1 in pieces:
                bseed = self._stone_seed(cid, inst, j)
                j += 1
                joints = (0.0 if ya <= 1e-9 else jh, 0.0 if s1 >= to - 1e-9 else jv, jh, 0.0 if s0 <= 1e-9 else jv)
                if kind == "coping":
                    self.coping_piece(frame, s0, s1, ya, yb, joints, bseed, conf, r)
                elif kind in ("band", "cap"):
                    continue
                else:
                    rock = random.Random(bseed ^ 0x5EED).uniform(*self._rock_range(ya, yb))
                    self.stone(frame, [(s0, ya), (s1, ya), (s1, yb), (s0, yb)], joints, "rough_stone_trim",
                               bseed, conf, recess=r, bevel=spec["bevel_m"], rock=rock, chips=spec)
        # the band and the cap: dressed, proud, and turned onto the side wall back to where the
        # weathering over them meets the soffit; the cap's lower member a narrower fillet
        L = self.pier_slope()
        back = max(0.3, D - (self.soffit_m - (c1 + self.PIER_LIP_M)) /
                   math.tan(math.radians(fp["weathering_pitch_deg"])) + fp["cap_proud_m"])
        side = ((0.0, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 0.0, 1.0))
        cp, bp = fp["cap_proud_m"], fp["band_proud_m"]
        for y0, y1, d, sd in ((b0, b1, bp, 0), (c0, c0 + 0.4 * (c1 - c0), 0.6 * cp, 1), (c0 + 0.4 * (c1 - c0), c1, cp, 2)):
            self.proud_box("limestone_trim", frame, -d, to, y0, y1, d, seed0 + sd, conf)
            self.proud_box("limestone_trim", side, back, D, y0, y1, d, seed0 + sd, conf)
        self.pier_back_u = back
        assert L(D) > c1

    # -- k01.wall.round_corner (T-3006) -------------------------------------------------
    def round_stone(self, C, rad, a0, a1, y0, y1, joints, mat, seed, conf, *, recess, bevel, F=0.0, rock=0.0):
        """One stone of a rounded corner: the cell [a0, a1] x [y0, y1] on the radius `rad`
        about the plan centre C (x, z), its angle a turned from +x towards -z, `joints` its
        half joints (bottom, a1 end, top, a0 end). Laid as `stone` lays a plane one: the
        arris is the cell less its joints, recessed to the mortar at -recess; the face is
        the arris less the bevel, F proud of the round, and a rock face rises `rock` further
        along a crest up its middle. Every face follows the curve in facets of at most 7.5
        degrees, so the round reads round and not as a polygon of plane stones."""
        rng = random.Random(seed)
        P = lambda a, y, d: (C[0] + (rad + d) * math.cos(a), y, C[1] - (rad + d) * math.sin(a))
        radial = lambda a: (math.cos(a), 0.0, -math.sin(a))
        tangent = lambda a: (-math.sin(a), 0.0, -math.cos(a))   # towards a rising
        jb, jr, jt, jl = joints
        A0, A1, B0, B1 = a0 + jl / rad, a1 - jr / rad, y0 + jb, y1 - jt
        f0, f1, g0, g1 = A0 + bevel / rad, A1 - bevel / rad, B0 + bevel, B1 - bevel
        n = max(2, math.ceil((a1 - a0) / math.radians(7.5)))
        fa = [f0 + (f1 - f0) * i / n for i in range(n + 1)]
        aa = [A0 + (A1 - A0) * i / n for i in range(n + 1)]
        am = (a0 + a1) / 2
        origin, bed, mirror = P(a0, y0, 0.0), tangent(am), bool(seed >> 31)

        def face(pts, hint, project=True):
            self._sface(mat, pts, hint, origin, bed, seed, mirror, conf, project)
        if rock > 0:
            # a split face: a crest up the stone near its middle, each of its points at its
            # own height, the face falling from it to the arris on every side
            tc = 0.5 + rng.uniform(-0.2, 0.2)
            ym = (g0 + g1) / 2 + rng.uniform(-0.2, 0.2) * (g1 - g0)
            crest = [P(fa[i], ym, F + rock * min(i / n / tc, (1 - i / n) / (1 - tc)) * rng.uniform(0.6, 1.0))
                     for i in range(n + 1)]
            for i in range(n):
                for lo_, hi_ in (((P(fa[i], g0, F), P(fa[i + 1], g0, F)), (crest[i], crest[i + 1])),
                                 ((crest[i], crest[i + 1]), (P(fa[i], g1, F), P(fa[i + 1], g1, F)))):
                    for tri in ((lo_[0], lo_[1], hi_[1]), (lo_[0], hi_[1], hi_[0])):
                        face(list(tri), radial(am), project=False)
        else:
            for i in range(n):
                face([P(fa[i], g0, F), P(fa[i + 1], g0, F), P(fa[i + 1], g1, F), P(fa[i], g1, F)],
                     radial((fa[i] + fa[i + 1]) / 2))
        for i in range(n):   # the bevels down to the arris, under the face and over it
            out = _mul(radial((fa[i] + fa[i + 1]) / 2), 0.05)
            face([P(fa[i], g0, F), P(fa[i + 1], g0, F), P(aa[i + 1], B0, -recess), P(aa[i], B0, -recess)],
                 _add(_mul(Y, -1), out))
            face([P(fa[i], g1, F), P(fa[i + 1], g1, F), P(aa[i + 1], B1, -recess), P(aa[i], B1, -recess)],
                 _add(Y, out))
        face([P(f0, g0, F), P(f0, g1, F), P(A0, B1, -recess), P(A0, B0, -recess)], _mul(tangent(a0), -1))
        face([P(f1, g0, F), P(f1, g1, F), P(A1, B1, -recess), P(A1, B0, -recess)], tangent(a1))
        mb = self.basis("mortar", origin, bed, Y, seed)
        for i in range(n):   # the mortar fills the whole cell, so every joint has a floor
            b0_, b1_ = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n
            self.prim("mortar").face([P(b0_, y0, -recess), P(b1_, y0, -recess), P(b1_, y1, -recess),
                                      P(b0_, y1, -recess)], radial((b0_ + b1_) / 2), mb, conf)

    def round_corner(self, thickness):
        """T-3006: the front block's rounded corner (`round_corner`), laid after the street
        front: a quarter round of the radius from the front's tangent to the side wall's,
        coursed on the front's own beds (its base, coping, belts and walling, rock-faced as
        the front is), up to the bed of the front's last course; over that, one course high,
        a dressed corbel rising from the round to the square, so the last course, the
        cornice, the eave and the gable end stand on the square corner as they did. The
        walls it replaces are cut away to that course's top (`build`)."""
        p, k = self.p, self.p.stone
        rc = k01_frontage_params.round_corner_spans(p.round_corner, p.depth_m, p.width_m)
        rad = p.round_corner["radius_m"]
        cu, cv = rc["centre"]
        C = (cu, -cv)
        a_lo = 0.0 if p.round_corner["corner"] == "north" else -math.pi / 2
        arc = rad * math.pi / 2
        conf = p.worst_conf("footprint", "stories", "storey_heights_m", "construction", "stone_front", "round_corner")
        wk, tk = k["wall"], k["trim_edges"]
        courses, ytop = self.front_courses, self.front_ytop
        # T-3314: a round carried to the eave (`to_eave`) takes every course up to the wall head,
        # the brick over the stone basement as the front lays it, and no corbel: the eave, the
        # cornice and the gutter are swept round it (roof, k10_frontage.cornice_runs, rainwater)
        to_eave = bool(p.round_corner.get("to_eave"))
        y_sq = ytop if to_eave else courses[-1][0]
        brick = k.get("brick_above_m") if to_eave else None
        cid = "k01.wall.round_corner"
        self.instance(cid, "wall", {"length_m": arc, "height_m": ytop, "thickness_m": thickness,
                                    "construction": "masonry", "openings": 0, "radius_m": rad,
                                    "corner": p.round_corner["corner"], "fabric": k["fabric"],
                                    "dressing": k["dressing"],
                                    **({"to_eave": True, "brick_above_m": brick} if to_eave else {})},
                      {"base": (cu + rad * math.cos(a_lo + math.pi / 4), 0.0, -(cv + rad * math.sin(a_lo + math.pi / 4))),
                       "top": (cu + rad * math.cos(a_lo + math.pi / 4), ytop, -(cv + rad * math.sin(a_lo + math.pi / 4)))})
        inst = len(self.components[cid]["instances"]) - 1
        rng = random.Random(seed_of(self.sid, cid, inst))
        af = p.arched_front
        # T-2991: the porch's arcade round the curve takes its lights' courses over the stretch it
        # stands on, from the springing's bed to the first bed over its crowns
        ra = ((p.entrance_kit or {}).get("loggia") or {}).get("round_arcade")
        band = self.round_arcade_band(ra, rad, arc, courses) if ra else None
        prev, j = (), 0
        for ya, yb, kind in courses:
            if ya >= y_sq - 1e-6:
                break
            trim = kind in ("coping", "belt", "band")
            spec = tk if trim else wk
            lo, hi = k["trim_block_m"] if trim else k["block_m"]
            r = k["channel_depth_m"] if kind == "base" else wk["recess_m"]
            jh = (k["channel_m"] if kind == "base" else spec["joint_m"]) / 2
            jv = spec["joint_m"] / 2
            if af and af["banded"] and kind in ("base", "walling"):
                jv = af["banded"]["vertical_joint_m"] / 2
            F = {"coping": k["coping_overhang_m"], "belt": 0.05}.get(kind, 0.0)
            pieces = _lay(rng, 0.0, arc, lo, max(lo, min(hi, 0.65 * arc)), None, prev)
            if band and band["y_lo"] - 1e-6 <= ya < band["y"][1] - 1e-6:
                f0, f1 = (band["s"][1], arc) if p.round_corner["corner"] == "north" else (0.0, band["s"][0])
                pieces = _lay(rng, f0, f1, lo, max(lo, min(hi, 0.65 * arc)), None, prev)
            if brick is not None and kind == "walling" and ya >= brick - 1e-6:
                self.round_brick(C, rad, a_lo, arc, ya, yb, conf)   # T-3314: the front's brick, round
                continue
            prev = [s1 for _, s1 in pieces[:-1]]
            for s0, s1 in pieces:
                bseed = self._stone_seed(cid, inst, j)
                j += 1
                brng = random.Random(bseed ^ 0x5EED)
                rock = brng.uniform(*self._rock_range(ya, yb)) if not trim else 0.0
                self.round_stone(C, rad, a_lo + s0 / rad, a_lo + s1 / rad, ya, yb,
                                 (0.0 if ya <= 1e-9 else jh, jv, jh, jv),
                                 "limestone_trim" if trim else "rough_stone_trim", bseed, conf,
                                 recess=r, bevel=spec["bevel_m"], F=F, rock=rock)
        if band:
            self.round_arcade(ra, band, C, rad, a_lo, conf, cid, inst, j)
        if to_eave:
            return
        # the corbel: ruled from the round at y_sq out to the square corner at ytop
        steps = 12
        phis = [a_lo + (math.pi / 2) * i / steps for i in range(steps + 1)]
        pr, seed = self.prim("limestone_trim"), self._stone_seed(cid, inst, j)
        b = self.basis("limestone_trim", (cu, y_sq, -cv), (1.0, 0.0, 0.0), (0.0, 0.0, -1.0), seed)
        ring = [(cu + rad * math.cos(f), y_sq, -(cv + rad * math.sin(f))) for f in phis]
        sq = [(cu + rad / max(abs(math.cos(f)), abs(math.sin(f))) * math.cos(f), ytop,
               -(cv + rad / max(abs(math.cos(f)), abs(math.sin(f))) * math.sin(f))) for f in phis]
        for i in range(steps):
            fm = (phis[i] + phis[i + 1]) / 2
            pr.quad(ring[i], ring[i + 1], sq[i + 1], sq[i], (math.cos(fm), -1.0, -math.sin(fm)), b, conf)

    def round_brick(self, C, rad, a_lo, arc, y0, y1, conf):
        """T-3314: a band of the front's K03 brick round the round, y0 to y1, on its face in facets
        of 7.5 degrees, its bond's u carried on round the curve in metres from the round's start
        so the courses run on unbroken."""
        n = max(2, math.ceil((math.pi / 2) / math.radians(7.5)))
        P = lambda a, y: (C[0] + rad * math.cos(a), y, C[1] - rad * math.sin(a))
        mat = self.front_brick
        tile = self.tiles[self.fabric[mat] or MATERIALS["brick"]["fabric"]][0]
        phase = k03_brick.phase_u("k01.wall.round_corner", arc, tile)
        pr = self.prim(mat)
        for i in range(n):
            a0, a1 = a_lo + (math.pi / 2) * i / n, a_lo + (math.pi / 2) * (i + 1) / n
            t = _unit(_sub(P(a1, 0.0), P(a0, 0.0)))
            origin = _sub(P(a0, 0.0), _mul(t, arc * i / n))
            am = (a0 + a1) / 2
            pr.face([P(a0, y0), P(a1, y0), P(a1, y1), P(a0, y1)], (math.cos(am), 0.0, -math.sin(am)),
                    self.basis(mat, origin, t, Y, 0, phase), conf)

    def round_ring(self, ring, out, collapse=None):
        """T-3314: a K05 ring of four (x, z) corners (k05_roofs.inset_rect's order) with the round's
        corner replaced by its arc `out` outside the wall line, in the ring's own order; or, with
        `collapse`, by that many copies of the ring's own corner, so every ring of a stack keeps
        one vertex count and its faces stay planar."""
        rc, p = self.p.round_corner, self.p
        i = 1 if rc["corner"] == "north" else 2           # inset_rect: (xb, za) or (xb, zb)
        if collapse is not None:
            pts = [ring[i]] * collapse
        else:
            pts = list(reversed(k01_frontage_params.round_corner_arc(rc, p.depth_m, p.width_m, out)))
        return list(ring[:i]) + pts + list(ring[i + 1:])

    def round_hip(self, k5, D, W, E, tp, o, f):
        """T-3314: K05's hip (hip_element) over a front block whose corner is rounded to the eave
        (`round_corner.to_eave`): the soffit and fascia rings follow the round `o` outside it, on
        its own centre, and over them the slopes run up to the inset where the round's radius is
        used up, where its arc closes to the round's centre: a quarter cone between the two
        hipped faces, tangent to both, and from there the hip goes on to its ridge as before."""
        hs, he = E - o * tp - f, E - o * tp
        X0, X1, Z0, Z1 = -o, D + o, -W - o, o
        d = min(X1 - X0, Z1 - Z0) / 2
        dc = self.p.round_corner["radius_m"] + o
        if dc >= d - 1e-6:
            raise ValueError("round_corner.to_eave: the round's cone reaches the hip's ridge")
        n = k01_frontage_params.ROUND_EAVE_FACETS + 1
        eave = self.round_ring(k5.inset_rect(X0, X1, Z0, Z1, 0.0), o)
        rings = [(hs, eave), (he, eave), (he + dc * tp, self.round_ring(k5.inset_rect(X0, X1, Z0, Z1, dc), 0.0, n)),
                 (he + d * tp, self.round_ring(k5.inset_rect(X0, X1, Z0, Z1, d), 0.0, n))]
        return k5.ring_stack(rings, ["fascia", "covering", "covering"], "soffit"), hs

    # -- k01.wall.round_arcade (T-2991) -------------------------------------------------
    def round_arcade_band(self, ra, rad, arc, courses) -> dict:
        """T-2991: where the arcade's lights stand on the round: each light's centre `s` round the
        curve (s from the round's start, a_lo), the dressed band they are cut in, from the round's
        tangent with the front to `ROUND_ARCADE_MARGIN_M` past the last light, and from the
        springing's bed (the lights' sill) to the first bed clear of the crowns."""
        north = self.p.round_corner["corner"] == "north"
        sc = [rad * math.radians(t) if north else arc - rad * math.radians(t) for t in ra["angles_deg"]]
        beds = [ya for ya, _, _ in courses]
        y0 = ra["sill_m"]
        if not any(abs(b - y0) < 1e-6 for b in beds):
            raise ValueError(f"round_arcade: the lights' sill ({y0} m, the mouth's springing) is not a bed of the "
                             f"front's courses ({[round(b, 3) for b in beds]})")
        top = y0 + ra["crown_m"] + 0.08
        y1 = next((ya for ya, _, _ in courses if ya >= top - 1e-6), None)
        if y1 is None or y1 > self.front_courses[-1][0] + 1e-6:
            raise ValueError(f"round_arcade: no bed of the round clears the lights' crowns ({top:.3f} m) under "
                             f"its corbel")
        # T-3129: a light stepped down (`drops_m`) takes its stone down to the first bed under its sill
        drops = ra.get("drops_m") or [0.0] * len(sc)
        lo = y0 - max(drops)
        y_lo = max((ya for ya, _, _ in courses if ya <= lo + 1e-6), default=None)
        if y_lo is None:
            raise ValueError(f"round_arcade: no bed of the round stands under the lowest light's sill ({lo:.3f} m)")
        m = ra["clear_width_m"] / 2 + k01_frontage_params.ROUND_ARCADE_MARGIN_M
        s = (0.0, max(sc) + m) if north else (min(sc) - m, arc)
        order = sorted(range(len(sc)), key=lambda i: sc[i])
        cuts = [s[0]] + [(a + b) / 2 for a, b in zip(sorted(sc), sorted(sc)[1:])] + [s[1]]
        return {"s": s, "y": (y0, y1), "y_lo": y_lo, "lights": sorted(sc), "cuts": cuts,
                "drops": [drops[i] for i in order]}

    def round_arcade(self, ra, band, C, rad, a_lo, conf, cid, inst, j):
        """T-2991: 1811's porch arcade round its rounded corner (the Inland Architect plate of
        1888): the band of the lights' courses in dressed stones, one a light, each cut through by
        a round-headed light `reveal_m` deep into the porch's shadow; under each light a colonnette
        as the mouth's columns stand (a square base, a shaft, a necking ring, a flared bell and an
        abacus whose top is the light's sill), on a dressed plinth band carried round the curve
        from the mouth's plinth. The plate's capitals are carved leafage finer than its 2.3 cm a
        pixel and the porch behind the lights is dark; what stands for both is reconstructed
        (docs/LIBERTIES.md L-k01-1811-round-arcade-2991)."""
        AF = k01_arched_front
        p, k = self.p, self.p.stone
        cl = p.entrance_kit["loggia"]["columns"]
        wk = k["wall"]
        y0, y1 = band["y"]
        yl, drops = band["y_lo"], band["drops"]
        w, crown, rev = ra["clear_width_m"], ra["crown_m"], ra["reveal_m"]
        hw = w / 2
        rs, pr = cl["radius_m"], cl["proud_m"]
        ph, bh, ch = cl["plinth_m"], cl["base_m"], cl["capital_m"]
        yp = ra["floor_m"] + ph
        ang = lambda s_: a_lo + s_ / rad
        P = lambda a, y, d: (C[0] + (rad + d) * math.cos(a), y, C[1] - (rad + d) * math.sin(a))
        radial = lambda a: (math.cos(a), 0.0, -math.sin(a))
        tangent = lambda a: (-math.sin(a), 0.0, -math.cos(a))
        seed = self.instance("k01.wall.round_arcade", "wall",
                             {"of": "k01.wall.round_corner", "lights": len(band["lights"]), "clear_width_m": w,
                              "sill_m": round(y0, 4), "crown_m": round(y0 + crown, 4), "reveal_m": rev,
                              "angles_deg": ra["angles_deg"], "colonnette_radius_m": rs,
                              "plinth_top_m": round(yp, 4), "band_m": ra["band_m"],
                              "carving": "a necking ring, a flared bell and an abacus standing for the plate's leafage",
                              **({"drops_m": drops} if any(drops) else {})},
                             {"sill": P(ang(band["lights"][0]), y0, 0.0)})
        # the lights' stones: each from cut to cut, the band's two courses high, its face on the
        # round, dressed, with the light's round-headed hole through it
        jh, jv = wk["joint_m"] / 2, wk["joint_m"] / 2
        recess = wk["recess_m"]
        steps = 8   # the head's semicircle
        for i, sl in enumerate(band["lights"]):
            s0, s1 = band["cuts"][i] + (0.0 if i == 0 else jv), band["cuts"][i + 1] - jv
            sill = y0 - drops[i]           # T-3129: the light stepped down with its colonnette
            spring = sill + crown - hw
            bseed = self._stone_seed(cid, inst, j + i)
            a0 = ang(s0)
            origin, bed, mirror = P(a0, y0, 0.0), tangent(ang((s0 + s1) / 2)), bool(bseed >> 31)

            def face(pts, hint, mat="rough_stone_trim"):
                self._sface(mat, pts, hint, origin, bed, bseed, mirror, conf)
            head = lambda x: spring + math.sqrt(max(0.0, hw * hw - x * x))
            xs = sorted({s0, s1, sl - hw, sl + hw, *[sl - hw + w * q / steps for q in range(1, steps)],
                         *[s0 + (s1 - s0) * q / 6 for q in range(1, 6)]})
            g0, g1 = yl + jh, y1 - jh
            for xa, xb in zip(xs, xs[1:]):
                am = ang((xa + xb) / 2)
                inside = sl - hw - 1e-9 <= xa and xb <= sl + hw + 1e-9
                lo_a, lo_b = (head(xa - sl), head(xb - sl)) if inside else (g0, g0)
                face([P(ang(xa), lo_a, 0.0), P(ang(xb), lo_b, 0.0), P(ang(xb), g1, 0.0), P(ang(xa), g1, 0.0)],
                     radial(am))
                # the bed joints, over the stone and (beside the light) under it, back to the mortar
                face([P(ang(xa), g1, 0.0), P(ang(xb), g1, 0.0), P(ang(xb), g1, -recess), P(ang(xa), g1, -recess)],
                     Y)
                if not inside:
                    face([P(ang(xa), g0, 0.0), P(ang(xb), g0, 0.0), P(ang(xb), g0, -recess),
                          P(ang(xa), g0, -recess)], _mul(Y, -1))
                    self.prim("mortar").face([P(ang(xa), yl, -recess), P(ang(xb), yl, -recess),
                                              P(ang(xb), y1, -recess), P(ang(xa), y1, -recess)], radial(am),
                                             self.basis("mortar", origin, bed, Y, bseed), conf)
                else:
                    if sill > g0 + 1e-6:   # the stone under a light whose sill stands over the band's foot
                        face([P(ang(xa), g0, 0.0), P(ang(xb), g0, 0.0), P(ang(xb), sill, 0.0), P(ang(xa), sill, 0.0)],
                             radial(am))
                        face([P(ang(xa), g0, 0.0), P(ang(xb), g0, 0.0), P(ang(xb), g0, -recess),
                              P(ang(xa), g0, -recess)], _mul(Y, -1))
                        self.prim("mortar").face([P(ang(xa), yl, -recess), P(ang(xb), yl, -recess),
                                                  P(ang(xb), sill, -recess), P(ang(xa), sill, -recess)], radial(am),
                                                 self.basis("mortar", origin, bed, Y, bseed), conf)   # the light: its head's soffit, its sill and its back in the porch's shadow
                    face([P(ang(xa), lo_a, 0.0), P(ang(xb), lo_b, 0.0), P(ang(xb), lo_b, -rev),
                          P(ang(xa), lo_a, -rev)], (0.0, -1.0, 0.0))
                    face([P(ang(xa), sill, 0.0), P(ang(xb), sill, 0.0), P(ang(xb), sill, -rev), P(ang(xa), sill, -rev)],
                         (0.0, 1.0, 0.0))
                    self.prim("backing").face([P(ang(xa), sill, -rev), P(ang(xb), sill, -rev),
                                               P(ang(xb), lo_b, -rev), P(ang(xa), lo_a, -rev)], radial(am),
                                              self.basis("backing", origin, bed, Y, bseed), conf)
                    self.prim("mortar").face([P(ang(xa), lo_a, -recess), P(ang(xb), lo_b, -recess),
                                              P(ang(xb), y1, -recess), P(ang(xa), y1, -recess)], radial(am),
                                             self.basis("mortar", origin, bed, Y, bseed), conf)
            for x, sg in ((s0, -1.0), (s1, 1.0)):   # the stone's two ends, back to the mortar
                face([P(ang(x), g0, 0.0), P(ang(x), g1, 0.0), P(ang(x), g1, -recess), P(ang(x), g0, -recess)],
                     _mul(tangent(ang(x)), sg))
            for x, sg in ((sl - hw, 1.0), (sl + hw, -1.0)):   # the light's jambs, sill to spring
                face([P(ang(x), sill, 0.0), P(ang(x), spring, 0.0), P(ang(x), spring, -rev), P(ang(x), sill, -rev)],
                     _mul(tangent(ang(x)), sg))
        # the plinth band: the mouth's plinth carried round under the colonnettes, its face as
        # proud of the round as the plinth's is of the front, `band_m` deep under its top
        bw, aw = rs + 0.03, rs * 1.55
        out = pr + bw + 0.04
        pseed = self._stone_seed(cid, inst, j + len(band["lights"]))
        if not any(drops):
            self.round_stone(C, rad, ang(band["s"][0]), ang(band["s"][1]), yp - ra["band_m"], yp, (0.0, 0.0, 0.0, 0.0),
                             "dress_stone", pseed, conf, recess=0.02, bevel=0.0, F=out)
        else:   # T-3129: stepped down under each colonnette, as the plate and the photograph step it
            for i, dr in enumerate(drops):
                self.round_stone(C, rad, ang(band["cuts"][i]), ang(band["cuts"][i + 1]), yp - dr - ra["band_m"],
                                 yp - dr, (0.0, 0.0, 0.0, 0.0), "dress_stone", pseed + i, conf, recess=0.02,
                                 bevel=0.0, F=out)
        # the colonnettes, each in the frame of the round at its own angle: +R along the curve,
        # +N out of it; each abacus kept clear of its neighbours'
        ss = band["lights"]
        for i, sl in enumerate(ss):
            a = ang(sl)
            frame = (P(a, 0.0, 0.0), tangent(a), radial(a))
            room = min([abs(sl - x) for x in ss if x != sl] or [2 * aw]) / 2 - 0.005
            awi = min(aw, room)
            ypi, sill = yp - drops[i], y0 - drops[i]
            yb, yc = ypi + bh, sill - ch
            AF._box(self, "dress_stone", frame, -bw, bw, ypi, yb, pr - bw, pr + bw, seed, conf, skip=("bottom",))
            AF._frustum(self, "dress_stone", frame, 0.0, pr, yb, yc, rs, rs * 0.92, seed, conf)
            AF._frustum(self, "dress_stone", frame, 0.0, pr, yc, yc + 0.04, rs * 1.08, rs * 1.08, seed, conf)
            AF._frustum(self, "dress_stone", frame, 0.0, pr, yc + 0.04, sill - 0.06, rs * 0.92, awi, seed, conf)
            AF._box(self, "dress_stone", frame, -awi, awi, sill - 0.06, sill, pr - awi, pr + awi, seed, conf)

    def kit_variant(self, op) -> dict:
        from . import k06_windows
        if not hasattr(self, "_kit"):
            self._kit = k06_windows.load()
        entry = self.p.window_kit[op.component]
        v = dict(next(x for x in self._kit["variants"] if x["id"] == entry["variant"]))
        v["clear_width_m"], v["clear_height_m"] = op.width_m, op.height_m
        if getattr(op, "rise_over_span", 0.0):   # T-2960: the sash to the hole's own segmental rise
            v["rise_over_span"] = op.rise_over_span
        if getattr(op, "narrow", False):   # T-2884: a light under the ordinary sash's width is one light a sash
            v["panes"] = [1, 1]
        lt = k09_frontage.light(self.p, op)
        if lt and lt.get("tiers"):   # T-1890: its transom where its picture draws it (`street_front_trim.lights`)
            v["tiers"] = dict(lt["tiers"])
        if not entry["well"]:
            v["well"] = False
        if "reveal_depth_m" in entry:   # T-3716: the record's own reveal, deeper than the variant's
            v["overrides"] = {**v.get("overrides", {}), "reveal_depth_m": entry["reveal_depth_m"]}
        return v

    def kit_reveal(self, op) -> float:
        v = self.kit_variant(op)
        return v.get("overrides", {}).get("reveal_depth_m", self._kit["parts"]["reveal_depth_m"]["value"])

    def glaze(self, op, frame, body_mat, stone_trim, seed, conf, skip=(), head=False, head_mat=None):
        from . import k06_windows
        O, R, N = frame
        # T-2310: under a K09 architrave the sill's horns run past its outer edge, so the
        # architrave's open feet stand on the sill and never hang over the wall
        kit, reach = self._kit, k09_frontage.sill_reach(self.p, op)
        if reach > kit["parts"]["sill"]["horn_m"]:
            kit = dict(kit, parts=dict(kit["parts"], sill=dict(kit["parts"]["sill"], horn_m=reach)))
        o = k06_windows.Opening(self.kit_variant(op), kit)
        o.seed = seed                      # the blind's drop follows this instance, not the kit's
        o.build()
        roles = {r: (stone_trim if m == "stone" else (m or body_mat)) for r, m in self.K06_ROLES.items()}
        g = self.p.window_kit.get(op.component, {}).get("grille")
        if g:   # T-3195: a basement light's bars, K08's grille in the K06 reveal
            from . import k08_bays
            k08_bays.grille(o, g)
            roles["iron"] = "iron"
        if head:   # T-2410: the kit's arch band is this head's hood
            roles["head"] = head_mat or stone_trim
        if o.v.get("tiers"):   # T-1890: a tier's bar is the wall's dressed stone, as K08's is the bay's
            roles["mullion"] = stone_trim
        self.graft(o, "K06", roles, frame, op, lambda role: (seed, conf), skip, head)

    def round_door_head(self, op, frame, stone_trim, seed, conf):
        """T-3283: the arch band over a round-headed door in a brick front: K06's own band for the
        front's round-headed light (`k01.opening.sash_round_hooded`), cut to the door's span and
        spring, laid spring to spring as that light's is, and the round heads' key on its crown.
        Only the band is taken from K06; the door, its fanlight and its reveal are K07's."""
        from . import k06_windows
        p = self.p
        if ROUND_HOODED not in p.window_kit:
            raise ValueError("street_front_round_heads.door: the window kit names no round-headed street light "
                             f"({ROUND_HOODED}) whose arch band dresses the door")
        light = dataclasses.replace(op, component=ROUND_HOODED, round_head=False)
        o = k06_windows.Opening(self.kit_variant(light), self._kit)
        o.seed = seed
        o.build()
        keep = {"head"}
        self.graft(o, "K06", {"head": stone_trim}, frame, op, lambda role: (seed, conf),
                   tuple(r for r in o.prims if r not in keep), True)
        k = p.round_heads.get("key")
        if k:
            self.proud_box(stone_trim, frame, op.s_m - k["width_m"] / 2, op.s_m + k["width_m"] / 2,
                           op.head_m, op.head_m + k["height_m"], k["proud_m"], seed, conf)

    def front_tympanum(self, op):
        """T-3197: the `street_front_trim.tympana` entry that dresses this street light, or None."""
        p = self.p
        if op.wall != "k01.wall.street_front" or op.component != "k01.opening.sash_flat":
            return None
        k = k09_frontage._storey(p, op)
        return next((e for e in (p.street_front_trim or {}).get("tympana", ())
                     if abs(e["s_m"] - op.s_m) < 1e-6 and k in e["storeys"]), None)

    def tympanum_head(self, op, frame, e, stone_trim, seed, conf):
        """T-3197: a light's head as 1827's window bay has it in the Doane photograph: a stone
        lintel `lintel_m` deep and `lintel_proud_m` out, reaching K01's 0.12 m past each jamb,
        and on it K08's carved tympanum (`k08_bays.tympanum`), laid as a kit is."""
        from . import k06_windows, k08_bays
        ext = 0.12
        a, b = -op.width_m / 2 - ext, op.width_m / 2 + ext
        self.proud_box(stone_trim, frame, op.s_m + a, op.s_m + b, op.head_m, op.head_m + e["lintel_m"],
                       e["lintel_proud_m"], seed, conf)
        self.seat(frame, [(op.s_m + a, op.head_m, 0.0), (op.s_m + b, op.head_m + e["lintel_m"], e["lintel_proud_m"])],
                  "K01.lintel")
        o = k06_windows.Opening({"id": f"{op.component}|tympanum"}, k06_windows.load())
        k08_bays.tympanum(o, e["tympanum"], a, b, op.height_m + e["lintel_m"], 0.0, "full")
        self.graft(o, "K08.tympanum", {"head": stone_trim, "carving": "carved_trim"}, frame, op,
                   lambda role: (seed, conf), head=True)

    def graft(self, o, kit, roles, frame, op, seed_conf, skip=(), head=False):
        """Carry a kit's built opening into this assembly. A kit's frame is +X along the
        wall, +Y up, +Z out of it, its origin at the opening's socket on the outer face (a
        K06 sill, a K07 threshold); `roles` maps each kit role to this assembly's material.
        The head band is left out: the K01 flat lintel (or a brick wall's own head)
        dresses every head — but a round-headed street window's (`head`, T-2410)."""
        O, R, N = frame
        base = _add(O, _add(_mul(R, op.s_m), _mul(Y, op.sill_m)))
        W = lambda q: _add(base, _add(_add(_mul(R, q[0]), _mul(Y, q[1])), _mul(N, q[2])))
        for role, src in o.prims.items():
            if (role == "head" and not head) or role in skip:   # `skip`: a role a solid already carries
                continue
            if role not in roles:
                raise ValueError(f"{kit} role {role!r} has no material on a K01 frontage")
            mat = roles[role]
            seed, conf = seed_conf(role)
            fab = self.fabric[mat]
            tu, tv = self.tiles[fab] if fab else (1.0, 1.0)
            _, _, _, _, _, ou, ov = self.basis(mat, O, R, Y, seed)
            dst = self.prim(mat)
            off = len(dst.pos)
            for q, n, uv in zip(src.pos, src.nrm, src.uv):
                dst.pos.append(W(q))
                dst.nrm.append(_add(_add(_mul(R, n[0]), _mul(Y, n[1])), _mul(N, n[2])))
                # K06 writes metres (tile 1, no offset); a fabric divides by its own tile
                dst.uv.append((uv[0] / tu + ou, uv[1] / tv + ov) if fab else uv)
                dst.conf.append(conf)
                dst.tone.append(dst.tone_of(dst.pos[-1][1]) if dst.tone_of else 1.0)  # T-2291's mask
            dst.idx += [off + i for i in src.idx]
            if role != "reveal":   # the reveal is the hole's own edge
                self.seat(frame, [(op.s_m + q[0], op.sill_m + q[1], q[2]) for q in src.pos], f"{kit}.{role}")

    # -- k08.* bays (T-2308) -------------------------------------------------------------
    def bay(self, b, frame) -> tuple:
        """Lay one K08 bay on its host wall; return where its roof meets the wall, and
        the stretch of the wall (s from, s to) the bay's eaves and bands reach along it.

        `k08_bays.Bay` builds the bay in its own frame — +X along the wall to the right
        seen from outside, +Y up, +Z out of the wall's face — which is a K01 wall's
        (R, Y, N) about the bay's centre, so the map is a translation and no winding
        turns. A brick bay's courses are re-anchored to grade, as the K03 wall's are,
        so the two meet course for course at each junction."""
        from . import k08_bays as K8
        p = self.p
        O, R, N = frame
        v = b["variant"]
        # T-3108: a bow on a chamfered pavilion's canted face: the cant is its wall, so its frame
        # is the cant's (R along it, N out of it) and its s_m is measured along the cant
        # T-1878: or a bay on a forward block's front, the same frame with no cant
        cant = b.get("on_chamfer") or b.get("on_face")
        s_at = b["s_m"]
        if cant:
            (ox, oz), (ex, ez), (nx, nz) = cant["origin"], cant["along"], cant["out"]
            O, R, N = (_add(O, _add(_mul(R, ox), _mul(N, oz))), _add(_mul(R, ex), _mul(N, ez)),
                       _add(_mul(R, nx), _mul(N, nz)))
            s_at = cant["s_m"]
        c = (v.get("masonry") or {}).get("coursing")
        if c and c["rhythm"] == "street_front":
            # T-2773: the bay's courses on the street front's own beds, as the 1888 plate
            # lays Keith's bow, its thin courses the front's (`_rock_range`'s line)
            lo_c, hi_c = p.stone["course_m"]
            v = {**v, "masonry": {**v["masonry"], "coursing": {**c, "beds_m": self.front_beds(),
                                                                "thin_below_m": (lo_c + hi_c) / 2}}}
        # T-3007: an oriel carried out over a rounded corner (1811's south return): its back is
        # closed on the wall plane over the round, from its support's foot to the round's top
        # (where the round's corbel has squared it out), since the curve falls away behind it
        g = (k01_frontage_params.round_corner_gap(p.round_corner, p.depth_m, p.width_m, b)
             if p.round_corner and v["kind"] == "oriel" else None)
        if g is not None:
            # the round's top, as build() cuts the front for it (`y_round`)
            y_round = p.arched_front["stone_top_m"] if p.arched_front else self.soffit_m
            v = {**v, "back_over": {"x": [g[0] - b["s_m"], g[1] - b["s_m"]],
                                    "y": [K8.support_bottom(v), y_round]}}
        built = K8.Bay(v, K8.load(), "full").build(board=False)
        if b.get("cut_by_entrance"):
            self.cut_by_entrance(b, built)
        if b.get("cut_by_door"):
            self.cut_by_door(b, built)
        conf = p.conf("bays")
        lo_, hi_ = k01_frontage_params._bay_span(v["plan"])
        seed = self.instance(f"k08.{v['kind']}", "bay",
                             {"k08_variant": b["id"], "plan": v["plan"]["kind"], "storeys": len(v["storeys"]),
                              "wall_top_m": built.meta["wall_top_m"], "projection_m": built.meta["plan"]["projection_m"],
                              "windows": len(built.windows), "wall": b["wall"],
                              # T-3365: the carved band under its lights, where it has one
                              **({"apron_band": built.meta["apron_band"]} if "apron_band" in built.meta else {}),
                              **({"on_chamfer": cant["host"]} if b.get("on_chamfer") else {}),
                              **({"on_front": cant["host"]} if b.get("on_face") else {})},
                             {"junction_left": _add(O, _mul(R, s_at + lo_ if cant else b["span_m"][0])),
                              "junction_right": _add(O, _mul(R, s_at + hi_ if cant else b["span_m"][1]))})
        base = _add(O, _mul(R, s_at))
        W = lambda q: _add(base, _add(_add(_mul(R, q[0]), _mul(Y, q[1])), _mul(N, q[2])))
        body = {"brick": "bay_brick", "frame": "bay_frame", "copper": "bay_copper"}.get(b["fabric"], "bay_stone")
        roles = K08_ROLES | (K08_FRAME_ROLES if b["fabric"] == "frame" else {}) \
            | (K08_COPPER_ROLES if b["fabric"] == "copper" else {})
        if b["fabric"] == "frame" and self.p.stone.get("all_round"):
            roles = roles | {"plinth": "bay_stone"}   # T-2788: the house's stone carried out under it
        cover = K08_COVERS[v["roof"]["covering"]]
        if v["roof"].get("slated_as_house"):   # T-1881: in the house's own lower-face slate
            if self.p.roof_form != "mansard":
                raise ValueError(f"{b['id']} is slated as the house's mansard, on a house with none")
            cover = "mansard_slate" if self.p.roof.get("lower_covering") else "slate_covering"
        # T-1890: a cone slated as the house (1801's tower and turret, every picture of them):
        # the kit's plan-projected UVs would stretch the slate's courses up so steep a cone, so
        # its covering is mapped round the cone and up its slope (cone_slate_uv); a finial the
        # record lays in no metal of its own stays the kit's plain slate
        cone_uv = None
        if v["roof"].get("slated_as_house") and v["roof"]["kind"] == "cone":
            fab_c = self.fabric[cover]
            cone_uv = self.cone_slate_uv(built.prims["roof"], float(v["roof"]["pitch"]), self.tiles[fab_c][0],
                                         ((_k04_fabric(fab_c) or {}).get("course_phase_m", [0.0, 0.0]))[1])
            roles = roles | {"finial": "bay_slate"}
        if b.get("finial_fabric"):   # T-1890: a finial in a sheet metal of its own, not the cap's slate
            roles = roles | {"finial": k01_frontage_params.FINIAL_FABRICS[b["finial_fabric"]]}
        for role, src in built.prims.items():
            if role not in roles:
                raise ValueError(f"K08 role {role!r} has no material on a K01 frontage")
            if b.get("mansard_dormers") and role in ("roof", "roof_back"):
                continue   # T-1881: joined with its dormers below (bay_mansard_dormers)
            mat = {"body": body, "cover": cover}.get(roles[role], roles[role])
            tris = range(0, len(src.idx), 3)
            parts = [(mat, tris, range(len(src.pos)))]
            if role == "wall" and b.get("brick_above_m") is not None:
                # T-2914: the bay's wall over its line is brick, each triangle by where its
                # middle stands (the line is a storey line, a vertex row of the kit's wall)
                ba = b["brick_above_m"]
                up = {t for t in tris if (src.pos[src.idx[t]][1] + src.pos[src.idx[t + 1]][1] + src.pos[src.idx[t + 2]][1]) / 3 > ba}
                parts = [(m_, ts, sorted({src.idx[t + i] for t in ts for i in range(3)}))
                         for m_, ts in ((mat, [t for t in tris if t not in up]),
                                        ("bay_brick", [t for t in tris if t in up])) if ts]
            for mat, tris, keep in parts:
                spec = MATERIALS[mat]
                fab = self.fabric[mat]
                tu, tv = self.tiles[fab] if fab else (1.0, 1.0)
                _, _, _, _, _, ou, ov = self.basis(mat, O, R, Y, seed)
                dst = self.prim(mat)
                off = len(dst.pos)
                # On the contract's 1 mm grid (k01_contract.json `quantum_m`): the web
                # derivative quantizes positions to a third of that, so a vertex already on
                # the grid keeps its millimetre there and the two tiers read the same faces.
                world = [tuple(round(c * 1000) / 1000 for c in W(q)) for q in src.pos]
                remap = {v_: k_ for k_, v_ in enumerate(keep)}
                for v_ in keep:
                    q, n, uv, w = src.pos[v_], src.nrm[v_], src.uv[v_], world[v_]
                    dst.pos.append(w)
                    dst.nrm.append(_add(_add(_mul(R, n[0]), _mul(Y, n[1])), _mul(N, n[2])))
                    if cone_uv is not None and role == "roof":
                        dst.uv.append((cone_uv[v_][0] / tu + ou, cone_uv[v_][1] / tv))
                    elif spec.get("courses") and abs(n[1]) < 0.5:
                        dst.uv.append((uv[0] / tu + ou, -q[1] / tv))   # v = 0 at grade, as K03's walls
                    else:
                        dst.uv.append((uv[0] / tu + ou, uv[1] / tv + ov) if fab else uv)
                    dst.conf.append(conf)
                    dst.tone.append(dst.tone_of(dst.pos[-1][1]) if dst.tone_of else 1.0)
                # A sliver is not a face (the contract's coincidence measure): where the kit's
                # slab cuts leave a triangle with an edge under SLIVER_M, it is dropped rather
                # than shipped. Such a triangle is never wider than that edge, and the web
                # derivative collapses it to a degenerate one anyway (T-2308 measured 46 there).
                for t in tris:
                    i, j, k = src.idx[t:t + 3]
                    if min(math.dist(world[i], world[j]), math.dist(world[j], world[k]),
                           math.dist(world[i], world[k])) >= SLIVER_M:
                        dst.idx += [off + remap[i], off + remap[j], off + remap[k]]
        if b.get("mansard_dormers"):
            self.bay_mansard_dormers(b, v, built, W, R, N, cover, body, seed, conf)
        # T-2964: a mansard bay's iron cresting along its curb (1816's two crowns)
        mn = (built.meta.get("roof") or {}).get("mansard")
        if mn and (v["roof"].get("mansard") or {}).get("cresting"):
            if mn.get("back_m") is not None:
                raise ValueError(f"{b['id']}'s mansard is joined to the house's: the house's deck rail runs round it")
            self.bay_cresting(v, mn, W, R, N, conf)
        # T-1881 (2026-11-02): a mansard joined to the house's hands its deck to the house's, whose
        # rail runs round the two as one (k01_mansard_deck.dress, `cresting.joined`): its curb in
        # the plan's (u, v), and the pitch its deck rises at off it
        if mn and mn.get("back_m") is not None:
            pl = [W((x, mn["curb_m"], z)) for x, z in mn["curb"]]
            self.joined_decks = getattr(self, "joined_decks", []) + [
                {"bay": b["id"], "curb_m": mn["curb_m"], "pitch": float(v["roof"]["pitch"]),
                 "curb": [(round(q[0], 4), round(-q[2], 4)) for q in pl]}]
        # T-2451: the strips down its corners, each a box proud of one run of the plan
        if b.get("strips"):
            pts = v["plan"]["points"]
            for j, q in enumerate(b["strips"]):
                (x0, z0), (x1, z1) = pts[q["run"]], pts[q["run"] + 1]
                L = math.hypot(x1 - x0, z1 - z0)
                tx, tz = (x1 - x0) / L, (z1 - z0) / L
                Rw = _add(_mul(R, tx), _mul(N, tz))
                Nw = _add(_mul(R, -tz), _mul(N, tx))     # the run's outward normal
                w = q["width_m"]
                spans = {"start": [(0.0, w)], "end": [(L - w, L)], "both": [(0.0, w), (L - w, L)]}[q["at"]]
                for s0, s1 in spans:
                    self.proud_box(STRIP_FABRICS[q["fabric"]], (W((x0, 0.0, z0)), Rw, Nw), s0, s1,
                                   q["from_m"], q["to_m"], q["proud_m"], seed + j, conf)
        # T-2781: its engaged columns, each a square base, a shaft and a square capital
        if b.get("columns"):
            self.bay_columns(b, v["plan"]["points"], W, R, N, body, seed, conf)
        # T-2887: its carved dress — bands, frieze ovals, the consoles' scrolls, shutters
        if b.get("dress"):
            # T-2915: a bay in the front's stone is dressed in the front's dressed trim, as
            # the front's own belts and surrounds are (1812's projection, its print's quoins)
            dmat = "limestone_trim" if b["fabric"] == "front_stone" else body
            self.bay_dress(b["dress"], v["plan"]["points"], W, R, N, dmat, seed, conf)
        # T-2787: a tower rises past the main eave, and the wall that closes its ring below
        # stops at the wall head. Above that its ring is closed where the wall's plane cuts
        # it, facing the roof behind: from the wall head to the tower's wall top across the
        # ring's junctions, and on to its eave across its eaves' (K08 closes its cap from
        # there). A millimetre behind the plane, so no face lies on the kit's cut ends
        # T-2843: a pavilion carried up past the main eave (1801's south pavilion and its flank
        # section, three storeys to 13.9 m against an 8.1 m cornice, in the Taylor photograph)
        # is closed the same way, and so is its hipped cap's end on the plane, which K08
        # leaves open on a projection (a projection's cap otherwise dies into the wall over it)
        past = v["kind"] == "projection" and built.meta["wall_top_m"] > p.eave_m + 1e-6
        # T-2900: a corner turret's eaves are its wing's and its cone is whole over the wing's
        # roof, so nothing of it stands over the wall head to close
        # T-3047: a shallow projection's window recesses run back through the wall plane: the
        # host's face is opened round each (the coursed front below its soffit, `bay_holes`, and
        # the back closed over its eave here), and its gable's parapet closes its own top
        shallow = bool(v.get("shallow"))
        if built.host_holes:
            self.bay_holes.setdefault(b["wall"], []).extend(
                (b["s_m"] + x0, b["s_m"] + x1, y0, y1) for x0, x1, y0, y1 in built.host_holes)
        # T-3176: a tower across its corner closes its own back on both planes (K08's _corner_back)
        if (v["kind"] == "tower" and not b.get("corner") and not b.get("across_corner")) or past:
            back = _mul(N, -1)
            wall_top, eave = built.meta["wall_top_m"], built.meta["eave_m"]
            pr = self.prim(body)
            bb = self.basis(body, O, R, Y, seed)
            snap = lambda x, y: tuple(round(c * 1000) / 1000 for c in W((x, y, -0.001)))
            # T-2842: on a rear wing's wall it is closed from the wing's wall top (`eave_m`)
            closes = [((b["span_m"][0] - b["s_m"], b["span_m"][1] - b["s_m"]), (b.get("eave_m", p.eave_m), wall_top))]
            ch = k01_frontage_params.chamfer_of(b)
            if ch is not None:   # T-3048: short of where a chamfer's face crosses the plane
                (x0, x1), ys = closes[0]
                closes = [((x0 + ch[3], x1) if ch[0] == "left" else (x0, x1 - ch[3]), ys)]
            # T-1890: a staged tower's ring is the stage's from its lowest corbel course up, wider
            # than the shaft's, so it is closed there across the stage's junctions
            sg = built.meta.get("stage")
            if sg is not None and sg.get("whole"):
                # T-3370: a square tower's whole stage stands clear over the roof, walled all
                # round: its shaft's back is closed only up to the stage's foot
                (x0, x1), (y0, y1) = closes[0]
                closes = [c for c in (((x0, x1), (y0, min(y1, sg["bottom_m"]))),) if c[1][1] - c[1][0] > 1e-6]
            elif sg is not None:
                (x0, x1), (y0, y1) = closes[0]
                y_c = max(y0, sg["bottom_m"])
                closes = [c for c in (((x0, x1), (y0, y_c)), (tuple(sg["junctions_x"]), (y_c, y1)))
                          if c[1][1] - c[1][0] > 1e-6]
            # T-3156: a pavilion under a raised crown has no soffit of its own: the crown's is over it
            # T-3562: and a shallow one's under a flat hipped top (1815's), which no parapet closes
            if (not shallow or (v.get("roof") or {}).get("kind") != "gable") \
                    and "soffit" in built.prims and not (sg or {}).get("whole"):
                on = [q[0] for q in built.prims["soffit"].pos if abs(q[2]) < 1e-6]
                closes.append(((min(on), max(on)), (wall_top, eave)))
            rk = self.raked_cheeks(b) if past and shallow else None
            if rk:   # T-3562: over raked cheeks' shoulders the back is closed behind the stone front alone
                (x0, x1), (y0, y1) = closes[0]
                closes[0:1] = [((x0, x1), (y0, rk[1])), ((x0 + rk[0], x1 - rk[0]), (rk[1], y1))]
            for (x0, x1), (y0, y1) in closes:
                if y1 - y0 < 1e-6:   # T-3294: a tower capped at the eave has no wall over the wall head
                    continue
                for (xa, xb), (ya, yb) in K8.host_cells((x0, x1), (y0, y1), built.host_holes):
                    pr.face([snap(x, y) for x, y in ((xa, ya), (xb, ya), (xb, yb), (xa, yb))], back, bb, conf)
            # T-3048: a shallow pavilion flush with a corner: over the eave the main roof is cut
            # away behind it as deep as its recesses reach (shallow_bay_cutters), and from its
            # side that cut showed as a slot through the roof; its side wall is carried back over
            # the slot, in the side wall's plane, from its cheek (a chamfer's back) to the cut's
            ch = k01_frontage_params.chamfer_of(b)
            if shallow and b.get("flush_corner"):
                right = b["flush_corner"] == "right"
                xs = (b["span_m"][1] if right else b["span_m"][0]) - b["s_m"]
                proud = max(float(q[1]) for q in v["plan"]["points"])
                deep = -(K8.part(v, K8.load(), "recess")["depth_m"] - proud + 0.05)
                zc = -ch[2] if ch is not None else 0.0
                # T-1890: a canted face stopped under its cornice has no slot behind it to close (the
                # roof is cut there only over the pavilion's square part, shallow_bay_cutters): the
                # face stood as a block of stone at the cant's far end, over the side slope's slate
                if self.chamfer_top(b) is None:
                    y0, y1 = b.get("eave_m", p.eave_m), wall_top if rk is None else rk[1]
                    pr.face([W((xs, y0, deep)), W((xs, y0, zc)), W((xs, y1, zc)), W((xs, y1, deep))],
                            R if right else _mul(R, -1), self.basis(body, W((xs, y0, deep)), N, Y, seed), conf)
            if past and not shallow:
                cap = sorted({(round(q[0], 6), round(q[1], 6)) for q in built.prims["roof"].pos
                              if abs(q[2]) < 1e-6})
                pr.face([snap(x, y) for x, y in cap], back, bb, conf)
        # T-2289: everything the bay stands against its wall with, junctions to roof
        # T-3101: a CANTED cheek leaves the wall further along than the bay's cornice and deck
        # reach over it, so one box round the whole bay took the front's coursing off the wall
        # the cheek leaves bare under them (1811's north pier, rock-faced on its plate and its
        # photographs, built as plain trim); such a bay seats its walls, up to their top, apart
        # from the cornice and deck over them
        pts = [q for pr in built.prims.values() for q in pr.pos]
        parts = [pts]
        # T-3236: and so does a bay set `seat_walls` (1812's projection: its cornice's 0.2 m over
        # the porch arch's south pier dressed that pier's stones smooth from the floor up, where the
        # north pier is rock-faced like the rest of the front)
        if b.get("canted") or b.get("seat_walls"):
            wt = built.meta["wall_top_m"]
            low = [q for q in pts if q[1] < wt - 0.01 and q[2] < 0.02]
            parts = [low + [(min(q[0] for q in low), wt, 0.0)], [q for q in pts if q[1] >= wt - 0.01]]
        for part in parts if not cant else ():   # T-3108: the chamfer cut the front's courses there
            self.seat(frame, [(b["s_m"] + q[0], q[1], 0.0 if q[2] < 0.02 else -1.0) for q in part], "k08")
        roof = built.prims.get("roof")
        on_wall = [q[1] for q in roof.pos if abs(q[2]) < 1e-6] if roof else []
        top = max(on_wall) if on_wall else built.meta["eave_m"]
        xs = [q[0] for pr in built.prims.values() for q in pr.pos]
        if cant:   # T-3108: on its host wall it reaches over the cant's span
            return top, tuple(b["span_m"])
        return top, (b["s_m"] + min(xs), b["s_m"] + max(xs))

    def cut_by_entrance(self, b, built):
        """T-3135: the porch arch cut into a projection's corner (1812's: the Levy print and the
        c. 1955 photograph draw its south jamb and moulding on the projection's own face). In
        the bay's frame, everything the kit built under the arch's head from the door's floor,
        between the jamb inside the projection and its cheek, is cut away through its whole
        depth, and the cut is closed in the bay's stone: the jamb carried forward from the
        door's reveal, the head's soffit on the reveal's own polyline (k06_windows.Head, the
        hole K07 cuts), and the floor at the door's."""
        from . import k06_windows
        cut = entrance_cut(self.p)
        if cut is None or cut["bay"] is not b:
            raise ValueError(f"{b['id']} is cut_by_entrance and the entrance's mouth does not reach it")
        g, side, proud = cut["group"], cut["side"], cut["proud_m"]
        (s0, s1, spring, rise, floor), = g["lights"]
        kind = "elliptical" if g.get("elliptical") else "segmental" if g.get("segmental") else "round"
        head = k06_windows.Head(kind, s0, s1, spring, rise / (s1 - s0)).curve(0.0, s1, s0)[::-1]
        k = 1.0 if side == "left" else -1.0       # x measured into the mouth from the jamb
        jamb = (s0 if side == "left" else s1) - b["s_m"]
        edge = (b["span_m"][1] if side == "left" else b["span_m"][0]) - b["s_m"]
        arc = [(x - b["s_m"], y) for x, y in head]
        if side == "right":
            arc = arc[::-1]
        # the region cut, a convex prism: past the jamb, over the floor, under every chord
        # of the head, from behind the wall's plane to past the bay's face and cheek
        X = lambda x: k * (x - jamb)               # 0 at the jamb, rising into the mouth
        hs = [((-k, 0.0, 0.0), -k * jamb), ((k, 0.0, 0.0), k * edge + 0.3),
              ((0.0, -1.0, 0.0), -floor), ((0.0, 0.0, -1.0), 0.01), ((0.0, 0.0, 1.0), proud + 0.3)]
        for (xa, ya), (xb, yb) in zip(arc, arc[1:]):
            if X(xa) > X(edge) + 0.3:
                break
            # under the chord: the line's upward normal, (-(yb - ya), xb - xa) turned to +y
            nx, ny = -(yb - ya), (xb - xa)
            if ny < 0:
                nx, ny = -nx, -ny
            hs.append(((nx, ny, 0.0), nx * xa + ny * ya))
        for role, src in built.prims.items():
            built.prims[role] = _cut_convex(src, hs)
        # the cut's own faces, in the bay's stone (K08's `reveal`, never its brick `wall`)
        pr = built.prims.setdefault("reveal", Prim("reveal"))
        on = [(x, y) for x, y in arc if X(x) < X(edge) - 1e-6]
        (xa, ya), (xb, yb) = next(((a_, b_) for a_, b_ in zip(arc, arc[1:]) if X(b_[0]) >= X(edge) - 1e-6))
        t = (X(edge) - X(xa)) / (X(xb) - X(xa))
        on.append((edge, ya + (yb - ya) * t))
        basis = lambda o, au, av: (o, au, av, 1.0, 1.0, 0.0, 0.0)
        sx = (k, 0.0, 0.0)
        pr.face([(jamb, floor, 0.0), (jamb, on[0][1], 0.0), (jamb, on[0][1], proud), (jamb, floor, proud)],
                sx, basis((jamb, floor, 0.0), (0.0, 0.0, 1.0), (0.0, 1.0, 0.0)), None)
        for (xa, ya), (xb, yb) in zip(on, on[1:]):
            n = _unit((yb - ya, -(xb - xa), 0.0))
            if n[1] > 0:
                n = _mul(n, -1)
            L = math.hypot(xb - xa, yb - ya)
            pr.face([(xa, ya, 0.0), (xb, yb, 0.0), (xb, yb, proud), (xa, ya, proud)], n,
                    basis((xa, ya, 0.0), ((xb - xa) / L, (yb - ya) / L, 0.0), (0.0, 0.0, 1.0)), None)
        pr.face([(jamb, floor, 0.0), (edge, floor, 0.0), (edge, floor, proud), (jamb, floor, proud)], Y,
                basis((jamb, floor, 0.0), (1.0, 0.0, 0.0), (0.0, 0.0, 1.0)), None)

    def cut_by_door(self, b, built):
        """T-3562: a shallow pavilion cut back round the flat-headed door at its edge (1815's:
        Chicagology's square-on print draws the pavilion's dentil band and quoins ending over
        the door's south half, and the oblique no cheek beside the door, so the door stands in
        one plane). In the bay's frame, everything the kit built from the door's sill to its
        head, between the jamb inside the pavilion and past its cheek, is cut away through the
        pavilion's whole depth, and the cut is closed in the bay's stone: the jamb carried
        forward from the door's reveal, a flat soffit at the head, and the floor at the sill."""
        door = next((o for o in self.p.openings if o.wall == b["wall"] and o.component == "k01.opening.door_leaf"
                     and o.s_m - o.width_m / 2 < b["span_m"][1] and o.s_m + o.width_m / 2 > b["span_m"][0]), None)
        if door is None:
            raise ValueError(f"{b['id']} is cut_by_door and no door on its wall reaches it")
        j0, j1 = door.s_m - door.width_m / 2, door.s_m + door.width_m / 2
        left = b["span_m"][0] < j0 < b["span_m"][1]       # the door's low jamb inside, the cheek at the high end
        proud = self._bay_proud(b)
        k = 1.0 if left else -1.0                          # x measured into the mouth from the jamb
        jamb = (j0 if left else j1) - b["s_m"]
        edge = (b["span_m"][1] if left else b["span_m"][0]) - b["s_m"]
        floor, head = door.sill_m, door.head_m
        hs = [((-k, 0.0, 0.0), -k * jamb), ((k, 0.0, 0.0), k * edge + 0.3),
              ((0.0, -1.0, 0.0), -floor), ((0.0, 1.0, 0.0), head),
              ((0.0, 0.0, -1.0), 0.01), ((0.0, 0.0, 1.0), proud + 0.3)]
        for role, src in built.prims.items():
            built.prims[role] = _cut_convex(src, hs)
        pr = built.prims.setdefault("reveal", Prim("reveal"))
        basis = lambda o, au, av: (o, au, av, 1.0, 1.0, 0.0, 0.0)
        pr.face([(jamb, floor, 0.0), (jamb, head, 0.0), (jamb, head, proud), (jamb, floor, proud)],
                (k, 0.0, 0.0), basis((jamb, floor, 0.0), (0.0, 0.0, 1.0), (0.0, 1.0, 0.0)), None)
        pr.face([(jamb, head, 0.0), (edge, head, 0.0), (edge, head, proud), (jamb, head, proud)],
                (0.0, -1.0, 0.0), basis((jamb, head, 0.0), (1.0, 0.0, 0.0), (0.0, 0.0, 1.0)), None)
        pr.face([(jamb, floor, 0.0), (edge, floor, 0.0), (edge, floor, proud), (jamb, floor, proud)],
                (0.0, 1.0, 0.0), basis((jamb, floor, 0.0), (1.0, 0.0, 0.0), (0.0, 0.0, 1.0)), None)

    def bay_cresting(self, v, mn, W, R, N, conf):
        """T-2964: K10's iron cresting (`k10.cresting.iron_ridge`, as 1801's deck carries it,
        k01_mansard_deck) along each run of a K08 mansard bay's curb, `inset_m` onto its deck
        and stretched to `height_m`, stopped `CREST_STOP_M` short of every corner and of the
        wall plane behind. Each run is built along X about the origin and turned onto the run
        in the bay's frame (X along it, Z its inward normal's opposite), which W carries home."""
        from . import k10_frontage
        from .k01_mansard_deck import _stretch
        cr = v["roof"]["mansard"]["cresting"]
        h, ins = float(cr["height_m"]), float(cr["inset_m"])
        if not 0.3 <= h <= 1.0 or not 0.03 <= ins <= 0.3:
            raise ValueError(f"{v['id']}: a mansard bay's cresting stands 0.3-1.0 m high, 0.03-0.3 m inside its curb")
        K = k10_frontage._kit()
        data = K.load()
        crest = next(x for x in data["variants"] if x["id"] == "k10.cresting.iron_ridge")
        y_cap = mn["curb_m"] + float(v["roof"]["pitch"]) * ins
        pts = mn["curb"]
        # T-1881: a turned finial on each hip of the curb, standing in the cresting's own line
        # (1729's, Taylor's 16554: a tall finialled post where each section's hips meet the curb)
        fn = cr.get("finials")
        posts = self.bay_hip_posts(v, pts, ins, fn) if fn else {}
        laid = []
        for j in range(len(pts) - 1):
            (x0, z0), (x1, z1) = pts[j], pts[j + 1]
            L0 = math.hypot(x1 - x0, z1 - z0)
            tx, tz = (x1 - x0) / L0, (z1 - z0) / L0
            kx, kz = -tz, tx          # local +Z, the run's outward side (the curb runs left to right)
            s0 = posts[j]["stop_m"] if j in posts else CREST_STOP_M
            s1 = posts[j + 1]["stop_m"] if j + 1 in posts else CREST_STOP_M
            L = L0 - (s0 + s1)   # bit for bit the old L0 - 2 * CREST_STOP_M where no finial stands
            if L < k10_frontage.MIN_CRESTING_M:
                continue
            mx = (x0 + x1) / 2 + tx * (s0 - s1) / 2 - kx * ins
            mz = (z0 + z1) / 2 + tz * (s0 - s1) / 2 - kz * ins
            seed = self.instance("k10.cresting.iron_ridge", "cresting",
                                 {"length_m": round(L, 4), "ridge_cap_top_m": round(y_cap, 4), "height_m": h,
                                  "host": f"bay {v['id']} curb", "run": j}, {"ridge": W((mx, y_cap, mz))})
            var = K.Variant(dict(crest), data)
            var.seed, var.rng = seed, random.Random(seed)
            var.cresting(0.0, L, y_cap, 0.0, host=f"bay {v['id']} curb")
            top = max(q[1] for pc in var.pieces for q in pc.mesh.pos)
            _stretch(var.pieces, y_cap - 0.007, h / (top - (y_cap - 0.007)))
            for pc in var.pieces:
                m = pc.mesh
                m.pos = [W((mx + q[0] * tx + q[2] * kx, q[1], mz + q[0] * tz + q[2] * kz)) for q in m.pos]
                m.nrm = [_add(_add(_mul(R, n[0] * tx + n[2] * kx), _mul(Y, n[1])), _mul(N, n[0] * tz + n[2] * kz))
                         for n in m.nrm]
            k10_frontage._lay(self, var.pieces, conf, "k10.cresting.iron_ridge")
            laid.append({"run": j, "length_m": round(L, 3)})
        crest_meta = {"bay": v["id"], "runs": laid}
        if posts:
            from .k01_mansard_deck import FINIAL, FINIAL_SEGS, LET_IN_M
            from .k09_trim import lathe, Piece
            y_foot = mn["curb_m"] + float(v["roof"]["pitch"]) * ins - LET_IN_M
            crest_meta["finials"] = []
            for j in sorted(posts):
                px, pz = posts[j]["at"]
                self.instance("k01.roof.deck_finial", "finial", {"height_m": fn["height_m"], "corner": f"hip {j}",
                                                                 "host": f"bay {v['id']} curb"},
                              {"foot": W((px, y_foot, pz))})
                pc = Piece(f"finial {v['id']} hip {j}", "iron", "rooted", host=f"bay {v['id']} curb")
                lathe(pc.mesh, (px, pz), [(fn["radius_m"] * r, y_foot + fn["height_m"] * y) for r, y in FINIAL],
                      FINIAL_SEGS)
                m = pc.mesh
                m.pos = [W(q) for q in m.pos]
                m.nrm = [_add(_add(_mul(R, n[0]), _mul(Y, n[1])), _mul(N, n[2])) for n in m.nrm]
                k10_frontage._lay(self, [pc], conf, "k01.roof.deck_finial")
                crest_meta["finials"].append({"hip": j, "foot_m": round(y_foot, 3)})
        self.bay_crests = getattr(self, "bay_crests", []) + [crest_meta]

    @staticmethod
    def bay_hip_posts(v, pts, ins, fn):
        """T-1881: where a mansard bay's hip finials stand. The curb's first and last points are
        on the wall plane, where the house's own mansard meets it; every point between is a hip.
        Each finial stands where the two runs' cresting lines (`ins` inside the curb) cross, and
        the cresting either side stops FINIAL_CLEAR_M short of its foot. Returns {point index:
        {"at": (x, z), "stop_m": the runs' stop from that curb point}} in the bay's frame."""
        from .k01_mansard_deck import FINIAL_CLEAR_M
        h, r = float(fn["height_m"]), float(fn["radius_m"])
        if not 0.8 <= h <= 3.0 or not 0.05 <= r <= 0.2:
            raise ValueError(f"{v['id']}: a mansard bay's hip finials stand 0.8-3.0 m high, 0.05-0.2 m in radius")
        out = {}
        for j in range(1, len(pts) - 1):
            (xa, za), (xb, zb), (xc, zc) = pts[j - 1], pts[j], pts[j + 1]
            la, lc = math.hypot(xb - xa, zb - za), math.hypot(xc - xb, zc - zb)
            t1, t2 = ((xb - xa) / la, (zb - za) / la), ((xc - xb) / lc, (zc - zb) / lc)
            n1, n2 = (t1[1], -t1[0]), (t2[1], -t2[0])     # inward, opposite the runs' outward +Z
            k = 1.0 + n1[0] * n2[0] + n1[1] * n2[1]
            if k < 0.2:
                raise ValueError(f"{v['id']}: its curb turns too sharply at point {j} for a hip finial")
            dx, dz = ins * (n1[0] + n2[0]) / k, ins * (n1[1] + n2[1]) / k
            along = max(abs(dx * t1[0] + dz * t1[1]), abs(dx * t2[0] + dz * t2[1]))
            out[j] = {"at": (xb + dx, zb + dz), "stop_m": round(along + r + FINIAL_CLEAR_M, 4)}
        return out

    def bay_columns(self, b, pts, W, R, N, mat, seed, conf):
        """T-2781: a stone bay's engaged columns (1637's south bay, the Grosvenor photograph).
        Each stands on its run's face `s_m` along it, or on a corner's bisector at a run's end,
        its axis a quarter of its diameter out, so three quarters of the shaft stand clear of
        the wall: a square base, a round shaft and a square capital twice the base's spread,
        each turned to its run."""
        c = b["columns"]
        r = c["diameter_m"] / 2
        y0, y1, hb, hc = c["from_m"], c["to_m"], c["base_m"], c["capital_m"]
        runs = []
        for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
            L = math.hypot(x1 - x0, z1 - z0)
            runs.append(((x0, z0), ((x1 - x0) / L, (z1 - z0) / L), L))
        for j, q in enumerate(c["at"]):
            (x0, z0), (tx, tz), L = runs[q["run"]]
            nx, nz = tz, -tx      # out of the bay: the plan runs left to right seen from outside
            if nx * (x0 - (pts[0][0] + pts[-1][0]) / 2) + nz * z0 < 0:
                nx, nz = -nx, -nz
            nb = None
            if q["s_m"] < 1e-3 and q["run"] > 0:
                nb = runs[q["run"] - 1][1]
            elif q["s_m"] > L - 1e-3 and q["run"] < len(runs) - 1:
                nb = runs[q["run"] + 1][1]
            if nb is not None:    # a corner: out along the bisector of the two runs' normals
                mx, mz = nb[1], -nb[0]
                if mx * nx + mz * nz < 0:
                    mx, mz = -mx, -mz
                nx, nz = nx + mx, nz + mz
                k = math.hypot(nx, nz)
                nx, nz = nx / k, nz / k
            ax = (x0 + tx * q["s_m"] + nx * r / 2, z0 + tz * q["s_m"] + nz * r / 2)
            Rw = _add(_mul(R, tx), _mul(N, tz))
            Nw = _add(_mul(R, nx), _mul(N, nz))
            carved = (b.get("dress") or {}).get("capitals")
            blocks = ((r + 0.04, y0, y0 + hb),) + (((r + 0.08, y1 - carved["abacus_m"], y1),) if carved
                                                   else ((r + 0.08, y1 - hc, y1),))
            for (h, ya, yb) in blocks:
                self.column_block(mat, W((ax[0], 0.0, ax[1])), Rw, _cross(Rw, Y), h, ya, yb, seed + j, conf)
            if carved:   # T-2887: a bell of leaves under the abacus, each tier's crown scalloped
                ya, yb, k = y1 - hc, y1 - carved["abacus_m"], carved["tiers"]
                for t in range(k):
                    lo, hi = ya + (yb - ya) * t / k, ya + (yb - ya) * (t + 1) / k
                    self.bell("carved_trim", W((ax[0], 0.0, ax[1])), Rw, _cross(Rw, Y), lo, hi,
                              r + 0.01 + 0.02 * t, r + 0.05 + 0.025 * t, seed + j, conf)
            foot, head = W((ax[0], y0 + hb, ax[1])), W((ax[0], y1 - hc, ax[1]))
            self.tube(mat, [foot, head], r, Rw, seed + j, conf, sides=12)

    def bell(self, mat, C, A, B, y0, y1, r0, r1, seed, conf, sides=16, scallop=0.22):
        """T-2887: a carved capital's tier of leaves about the vertical through C: a ring
        flaring from r0 at y0 to r1 at y1, its crown scalloped (every other point drawn in by
        `scallop` of r1), so the tier's top edge reads as leaf tips against the abacus."""
        pr = self.prim(mat)
        ring = lambda r, y, sc: [_add(_add((C[0], y, C[2]), _mul(A, math.cos(2 * math.pi * j / sides) * r
                                                                  * (1 - sc * (j % 2)))),
                                      _mul(B, math.sin(2 * math.pi * j / sides) * r * (1 - sc * (j % 2))))
                                 for j in range(sides)]
        lo, hi = ring(r0, y0, 0.0), ring(r1, y1, scallop)
        for j in range(sides):
            a, b_, c, d = lo[j], lo[(j + 1) % sides], hi[(j + 1) % sides], hi[j]
            mid = _sub(_mul(_add(a, c), 0.5), (C[0], (y0 + y1) / 2, C[2]))
            pr.quad(a, b_, c, d, mid, self.basis(mat, a, _unit(_sub(b_, a)), Y, seed), conf)

    def drum(self, mat, C, axis, ref, rad, half, seed, conf, sides=12):
        """T-2887: a closed cylinder about C along `axis`, `half` either way, `ref` one of its
        radial directions: a console's scroll seen end on."""
        pr = self.prim(mat)
        e2 = _unit(_cross(axis, ref))
        rings = [[_add(_add(C, _mul(axis, k * half)), _add(_mul(ref, math.cos(2 * math.pi * j / sides) * rad),
                                                             _mul(e2, math.sin(2 * math.pi * j / sides) * rad)))
                  for j in range(sides)] for k in (-1, 1)]
        for j in range(sides):
            a, b_ = rings[0][j], rings[0][(j + 1) % sides]
            mid = _sub(_mul(_add(a, b_), 0.5), _add(C, _mul(axis, -half)))
            pr.quad(a, b_, rings[1][(j + 1) % sides], rings[1][j], mid,
                    self.basis(mat, a, _unit(_sub(b_, a)), axis, seed), conf)
        for k, ring in ((-1, rings[0]), (1, rings[1])):
            pr.face(ring, _mul(axis, k), self.basis(mat, ring[0], ref, e2, seed), conf)

    def bay_dress(self, d, pts, W, R, N, mat, seed, conf):
        """T-2887: a stone bay's carved dress (1637's south bay, the Grosvenor photograph), on
        the bay's own plan: mitred bands proud of its faces (from `in_m` out to `proud_m`, so a
        band can stand on the eaves' fascia too), oval panels sunk in a moulded ring (dark, or a
        stone `field`, T-2909), a roll at each end of every corner console, and open louvred
        shutters either side of the window over it on the host wall."""
        V = lambda x, z: _add(_mul(R, x), _mul(N, z))     # a plan direction in the world
        runs = []
        for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
            L = math.hypot(x1 - x0, z1 - z0)
            tx, tz = (x1 - x0) / L, (z1 - z0) / L
            runs.append(((x0, z0), (tx, tz), (-tz, tx), L))   # out: left of the run seen from above
        def offset(dd):
            """The plan offset `dd` out, mitred at its corners, its ends on the host wall."""
            out = []
            for i, ((x0, z0), (tx, tz), (nx, nz), L) in enumerate(runs):
                if i == 0:
                    sa = -(z0 + nz * dd) / tz if abs(tz) > 1e-9 else 0.0
                    out.append((x0 + nx * dd + tx * sa, z0 + nz * dd + tz * sa))
                else:
                    (mx, mz) = runs[i - 1][2]
                    k = dd / (1.0 + mx * nx + mz * nz)
                    out.append((x0 + (mx + nx) * k, z0 + (mz + nz) * k))
            (x0, z0), (tx, tz), (nx, nz), L = runs[-1]
            x1, z1 = x0 + tx * L, z0 + tz * L
            sb = -(z1 + nz * dd) / tz if abs(tz) > 1e-9 else 0.0
            out.append((x1 + nx * dd + tx * sb, z1 + nz * dd + tz * sb))
            return out
        for q in d.get("bands", ()):
            y0, y1 = q["from_m"], q["to_m"]
            pi, po = offset(q["in_m"]), offset(q["proud_m"])
            pr = self.prim(mat)
            for i, (_, (tx, tz), (nx, nz), _L) in enumerate(runs):
                Rw, Nw = V(tx, tz), V(nx, nz)
                a, b_ = po[i], po[i + 1]
                f = [W((a[0], y0, a[1])), W((b_[0], y0, b_[1])), W((b_[0], y1, b_[1])), W((a[0], y1, a[1]))]
                pr.face(f, Nw, self.basis(mat, f[0], Rw, Y, seed), conf)
                for y, ny in ((y1, Y), (y0, _mul(Y, -1))):
                    h = [W((pi[i][0], y, pi[i][1])), W((pi[i + 1][0], y, pi[i + 1][1])),
                         W((b_[0], y, b_[1])), W((a[0], y, a[1]))]
                    pr.face(h, ny, self.basis(mat, h[0], Rw, Nw, seed), conf)
        for j, q in enumerate(d.get("ovals", ())):
            (x0, z0), (tx, tz), (nx, nz), _L = runs[q["run"]]
            Rw, Nw = V(tx, tz), V(nx, nz)
            C = W((x0 + tx * q["s_m"], q["y_m"], z0 + tz * q["s_m"]))
            a, b_, rim, n = q["width_m"] / 2, q["height_m"] / 2, 0.035, 20
            unit = [(math.cos(2 * math.pi * k / n), math.sin(2 * math.pi * k / n)) for k in range(n)]
            if q.get("shape") == "shield":
                unit = SHIELD_OUTLINE
                n = len(unit)
            E = lambda aa, bb, k, dd: _add(_add(C, _mul(Nw, dd)), _add(_mul(Rw, aa * unit[k % n][0]),
                                                                     _mul(Y, bb * unit[k % n][1])))
            pr, dark = self.prim(mat), self.prim("backing")
            sunk, dd = 0.015, q["proud_m"]
            boss = q.get("field") == "boss"      # T-2915: the field raised past the ring, a boss
            if boss:
                sunk = dd + 0.025
            for k in range(n):
                o0, o1 = E(a, b_, k, dd), E(a, b_, k + 1, dd)
                i0, i1 = E(a - rim, b_ - rim, k, dd), E(a - rim, b_ - rim, k + 1, dd)
                pr.face([o0, o1, i1, i0], Nw, self.basis(mat, o0, Rw, Y, seed + j), conf)
                f0, f1 = E(a, b_, k, 0.0), E(a, b_, k + 1, 0.0)
                pr.quad(f0, f1, o1, o0, _sub(_mul(_add(f0, o1), 0.5), C), self.basis(mat, f0, Nw, Y, seed + j), conf)
                s0, s1 = E(a - rim, b_ - rim, k, sunk), E(a - rim, b_ - rim, k + 1, sunk)
                inward = _sub(C, _mul(_add(s0, i1), 0.5))
                pr.quad(s0, s1, i1, i0, _mul(inward, -1) if boss else inward, self.basis(mat, s0, Nw, Y, seed + j), conf)
            disc = [E(a - rim, b_ - rim, k, sunk) for k in range(n)]
            if q.get("field") in ("stone", "boss"):   # T-2909: a sunk stone field, not a dark one
                pr.face(disc, Nw, self.basis(mat, disc[0], Rw, Y, seed + j), conf)
            else:
                dark.face(disc, Nw, self.basis("backing", disc[0], Rw, Y, seed + j), conf)
        # T-2915: a window's quoined jambs, each stone a box `returns_m` out from its jamb,
        # short and long in turn from the foot, a 10 mm joint between courses
        for j, q in enumerate(d.get("quoins", ())):
            (x0, z0), (tx, tz), (nx, nz), _L = runs[q["run"]]
            fr = (W((x0, 0.0, z0)), V(tx, tz), V(nx, nz))
            a, b_ = q["jambs_m"]
            h = (q["to_m"] - q["from_m"]) / q["courses"]
            for k in range(q["courses"]):
                ret = q["returns_m"][k % 2]
                ya, yb = q["from_m"] + k * h + 0.005, q["from_m"] + (k + 1) * h - 0.005
                self.proud_box(mat, fr, a - ret, a, ya, yb, q["proud_m"], seed + j, conf)
                self.proud_box(mat, fr, b_, b_ + ret, ya, yb, q["proud_m"], seed + j, conf)
        # T-2915: a band along one run, broken at its gaps (a window and its arch's ring)
        for j, q in enumerate(d.get("run_bands", ())):
            (x0, z0), (tx, tz), (nx, nz), L = runs[q["run"]]
            fr = (W((x0, 0.0, z0)), V(tx, tz), V(nx, nz))
            cuts = [0.0, *[x for g in q["gaps_m"] for x in g], L]
            for s0, s1 in zip(cuts[0::2], cuts[1::2]):
                if s1 - s0 > 1e-6:   # T-3135: a gap may run to the run's end (an arch cut into the corner)
                    self.proud_box(mat, fr, s0, s1, q["from_m"], q["to_m"], q["proud_m"], seed + j, conf)
        # T-3091: dressed blocks along one run (a pier, a hood, a cap under the cornice)
        for j, q in enumerate(d.get("blocks", ())):
            (x0, z0), (tx, tz), (nx, nz), L = runs[q["run"]]
            fr = (W((x0, 0.0, z0)), V(tx, tz), V(nx, nz))
            self.proud_box(mat, fr, q["s_m"][0], q["s_m"][1], q["from_m"], q["to_m"], q["proud_m"], seed + j, conf)
        vo = d.get("volutes")
        if vo:
            rv, Rc, D, t = vo["radius_m"], vo["reach_m"], vo["drop_m"], vo["thickness_m"] / 2 + 0.02
            top = d["soffit_m"]
            for i in range(1, len(runs)):
                (mx, mz), (nx, nz) = runs[i - 1][2], runs[i][2]
                bx, bz = mx + nx, mz + nz
                k = math.hypot(bx, bz)
                bx, bz = bx / k, bz / k
                (cx, cz) = runs[i][0]
                axis, out = V(-bz, bx), V(bx, bz)
                for r_, y_, rad in ((rv, top - D + rv, rv), (Rc - 0.7 * rv, top - 0.7 * rv, 0.7 * rv)):
                    self.drum("fascia", W((cx + bx * r_, y_, cz + bz * r_)), axis, out, rad, t, seed + i, conf)
        sh = d.get("shutters")
        if sh:
            frame = (W((0.0, 0.0, 0.0)), R, N)
            y0, y1, w, lv = sh["from_m"], sh["to_m"], sh["width_m"], sh["louvre_m"]
            c = sh.get("centre_m", 0.0)     # T-2909: the window's offset off the bay's centre
            for sg in (-1.0, 1.0):
                e0, e1 = c + sg * (sh["half_m"] + 0.03), c + sg * (sh["half_m"] + 0.03 + w)
                s0, s1 = min(e0, e1), max(e0, e1)
                self.proud_box("shutter", frame, s0, s1, y0, y1, 0.035, seed, conf)
                rows = int((y1 - y0 - 0.16) / lv)
                for k in range(rows):
                    ya = y0 + 0.08 + k * lv
                    self.proud_box("shutter", frame, s0 + 0.05, s1 - 0.05, ya, ya + lv * 0.5, 0.05, seed, conf)

    def window_shutters(self, frames):
        """T-1879: open louvred shutters folded back flat beside a wall's lights (1721's, the
        1891 plate), as T-2887's at a bay's window over: a pair of boards `width_m` wide,
        SHUTTER_GAP_M off each side of the light from its sill to its head, slats across them."""
        sh, conf = self.p.shutters, self.p.conf("window_shutters")
        w, lv, gap = sh["width_m"], sh["louvre_m"], k01_frontage_params.SHUTTER_GAP_M
        for cid, a, b, y0, y1 in sh["lights"]:
            seed = self.instance("k01.window.shutters", "shutters", {"width_m": w, "louvre_m": lv},
                                 {"sill": _add(frames[cid][0], _mul(frames[cid][1], (a + b) / 2))})
            for s0, s1 in ((a - gap - w, a - gap), (b + gap, b + gap + w)):
                self.proud_box("shutter", frames[cid], s0, s1, y0, y1, 0.035, seed, conf)
                for k in range(int((y1 - y0 - 0.16) / lv)):
                    ya = y0 + 0.08 + k * lv
                    self.proud_box("shutter", frames[cid], s0 + 0.05, s1 - 0.05, ya, ya + lv * 0.5, 0.05, seed, conf)

    def column_block(self, mat, C, A, B, h, y0, y1, seed, conf):
        """A square block about the vertical through C, `h` either side along A and B, from
        y0 to y1 over grade: its four faces and its top (its foot stands on a band)."""
        pr = self.prim(mat)
        P = lambda a, b_, y: _add(_add(_add((C[0], 0.0, C[2]), _mul(A, a)), _mul(B, b_)), (0.0, y, 0.0))
        for along, ax_ in ((True, A), (True, _mul(A, -1)), (False, B), (False, _mul(B, -1))):
            side_ = B if along else A
            e = _mul(side_, h)
            c0 = _add((C[0], 0.0, C[2]), _mul(ax_, h))
            pts = [_add(_sub(c0, e), (0.0, y0, 0.0)), _add(_add(c0, e), (0.0, y0, 0.0)),
                   _add(_add(c0, e), (0.0, y1, 0.0)), _add(_sub(c0, e), (0.0, y1, 0.0))]
            pr.face(pts, ax_, self.basis(mat, pts[0], side_, Y, seed), conf)
        top = [P(-h, -h, y1), P(h, -h, y1), P(h, h, y1), P(-h, h, y1)]
        pr.face(top, Y, self.basis(mat, top[0], A, B, seed), conf)

    # -- K07 entrance (T-2304) ------------------------------------------------------------
    # K07 role -> this assembly's material: the reveal in the front's own stone, the
    # threshold and every part of the stoop in the stoop stone, the frame, leaf and transom
    # sash in the door's joinery, the knob iron, the transom's glass and the dark hall
    # behind it the windows' own. A role not named here — a porch, an area wall, a guard
    # stone — is one this house's variant does not build, and is refused.
    K07_ROLES = {"reveal": None, "porch_back": None, "threshold": "stoop_stone", "landing": "stoop_stone",
                 "tread": "stoop_stone", "riser": "stoop_stone", "stair_end": "stoop_stone",
                 "cheek": "stoop_stone", "frame": "door_leaf", "leaf": "door_leaf",
                 # T-3134: a broad mouth's heavy transom beam, in the stoop's dressed stone
                 "transom_beam": "stoop_stone",
                 "sash_outer": "door_leaf", "glass_outer": "glass", "glass_leaf": "glass",
                 "hardware": "door_iron", "backing": "backing",
                 # T-2409: a terrace beside the landing and turned balustrades, in the stoop's stone
                 "terrace": "stoop_stone", "terrace_face": "stoop_stone", "baluster": "stoop_stone",
                 "newel": "stoop_stone", "rail": "stoop_stone",
                 # T-2500: a stone loggia on the terrace, its basement arch's void the hall's backing
                 "pedestal": "stoop_stone", "column": "stoop_stone", "entablature": "stoop_stone",
                 "loggia_wall": "stoop_stone", "balcony": "stoop_stone", "arch_reveal": "stoop_stone",
                 "arch_back": "backing",
                 # T-2933: a timber veranda's posts, beam and roof, painted with the walls (as a
                 # K08 frame bay's walls are the body's)
                 "post": None, "beam": None, "porch_roof": None,
                 # T-2960: and the skirt of a deck open beneath it, over the void's dark
                 "skirt": None,
                 # T-2961: and its roof's slopes in the house's roof covering
                 "porch_roof_top": "slate_covering"}
    STAIR_ROLES = frozenset({"landing", "tread", "riser", "stair_end", "cheek",
                             "terrace", "terrace_face", "baluster", "newel", "rail",
                             "pedestal", "column", "entablature", "loggia_wall", "balcony", "arch_reveal",
                             "post", "beam", "porch_roof", "skirt", "porch_roof_top"})

    def door_variant(self) -> dict:
        """The record's K07 variant at this house's own door and stoop: the K01 hole's clear
        size, and the stair solved from its principal floor, tread, landing and width."""
        from . import k07_entrances
        p = self.p
        if not hasattr(self, "_entrances"):
            self._entrances = k07_entrances.load()
        v = dict(next(x for x in self._entrances["variants"] if x["id"] == p.entrance_kit["variant"]))
        door = next(o for o in p.openings if o.component == "k01.opening.door_leaf")
        v["clear_width_m"], v["clear_height_m"] = door.width_m, door.height_m
        # T-2952: a segmental porch arch, and a side light beside the door under its transom
        ros = (p.entrance_kit.get("arch") or {}).get("rise_over_span")
        if ros:   # T-3134: or a half ellipse (`arch.head`)
            v["head"], v["rise_over_span"] = (p.entrance_kit.get("arch") or {}).get("head", "segmental"), ros
        if p.entrance_kit.get("side_light"):
            v["side_light"] = p.entrance_kit["side_light"]
        # T-3134: the mouth's heavy transom beam and its fanlight's columns of small panes
        for k in ("transom_beam", "fanlight_columns"):
            if p.entrance_kit.get(k):
                v[k] = p.entrance_kit[k]
        # T-1914: a flat arch's head glazed over a transom bar, and the leaves it is hung with
        ft = p.entrance_kit.get("fanlight_transom")
        if ft:
            v["transom_m"], v["transom_lights"], v["leaves"] = ft["height_m"], ft["lights"], ft["leaves"]
        # T-1894: a flat head's transom light drawn taller than K07's, and its lights across
        tr = p.entrance_kit.get("transom")
        if tr:
            v["transom_m"], v["transom_lights"] = tr["height_m"], tr["lights"]
        # T-3236: the leaves' own panels, rails and raised fields
        lv = p.entrance_kit.get("leaf")
        if lv:
            v["panels"], v["rails_y_m"] = lv["panels"], lv["rails_y_m"]
            v["leaf"] = {k: lv[k] for k in ("panel_recess_m", "raised_field") if k in lv}
        # T-2817: a porch's door at the back of the arch, off its axis
        pd = p.entrance_kit.get("porch_door")
        if pd:
            v["porch_door"] = {"s_m": pd["offset_m"], **{k: x for k, x in pd.items() if k != "offset_m"}}
        v["stair"] = dict(v["stair"], floor_m=p.door_floor_m, going_m=p.tread_m,
                          landing_m=p.landing_depth_m, width_m=p.stoop_width_m)
        # T-3135: the door's end over the floor of a projection its arch is cut into
        cut = entrance_cut(p)
        if cut is not None:
            v["stair"]["carried"] = [cut["side"]]
        # T-2463: a stoop off its door's axis
        if p.stoop_s_m(door.s_m) != door.s_m:
            v["stair"]["axis_s_m"] = p.stoop_s_m(door.s_m) - door.s_m
        # T-2409: the terrace's reach and steps, from the front's s into the door's own frame
        # T-2450: a left terrace's s run from the door AWAY from the stoop (K07 mirrors it),
        # and where it passes the front's end K07 faces its back
        t = p.entrance_kit.get("terrace")
        porches = []
        for q in (t if isinstance(t, list) else [t] if t else []):
            k = 1.0 if q["side"] == "right" else -1.0
            end = p.width_m - door.s_m if k > 0 else door.s_m
            porches.append({"side": q["side"], "to_s_m": k * (q["to_v_m"] - door.s_m),
                            "back": [[k * (s - door.s_m), o] for s, o in q["back"]],
                            **({"wall_to_s_m": end} if k * (q["to_v_m"] - door.s_m) > end else {}),
                            # T-2500: a terrace deeper than the landing, and the loggia standing on it
                            **({"out_m": q["out_m"]} if "out_m" in q else {}),
                            **({"loggia": q["loggia"]} if "loggia" in q else {}),
                            **({"parapet": q["parapet"]} if "parapet" in q else {}),
                            **({"balustrade": p.entrance_kit["balustrade"]}
                               if p.entrance_kit.get("balustrade") else {})})
        if porches:
            v["stair"]["porch"] = porches[0] if len(porches) == 1 else porches
        if p.entrance_kit.get("balustrade"):
            v["stair"]["balustrade"] = p.entrance_kit["balustrade"]
        # T-1881: a landing part way down the flight (1729's)
        if p.entrance_kit.get("mid_landing"):
            v["stair"]["mid_landing"] = p.entrance_kit["mid_landing"]
        # T-2933: the veranda's posts from the front's v into the door's own frame
        if p.entrance_kit.get("veranda"):
            vr = p.entrance_kit["veranda"]
            v["stair"]["veranda"] = {**{k: x for k, x in vr.items() if k != "posts_v_m"},
                                     "posts_s_m": [x - door.s_m for x in vr["posts_v_m"]]}
        v["front_yard_m"] = p.entrance_kit["front_yard_m"]
        # T-2369: the record's own stoop ends (iron rails, no cheeks) and the door's depth
        if "cheeks" in p.entrance_kit:
            v["stair"]["cheeks"] = p.entrance_kit["cheeks"]
        if "reveal_depth_m" in p.entrance_kit:
            v["reveal_depth_m"] = p.entrance_kit["reveal_depth_m"]
        # T-2910: a loggia behind the arch, its door in the back wall, and a stoop's swept cheeks
        lg = p.entrance_kit.get("loggia")
        if lg:
            v["loggia"] = {k: x for k, x in lg.items() if k not in ("side_arch", "round_arcade")}
            sa = lg.get("side_arch")
            if sa:
                v["loggia"]["side_arch"] = {k: sa[k] for k in ("side", "centre_m", "clear_width_m", "clear_height_m",
                                                                "wall_m", "balcony", "head", "sill_m", "spans_m")
                                               if k in sa}
            v["reveal_depth_m"] = lg["depth_m"]
        if p.entrance_kit.get("cheek_form"):
            cf = p.entrance_kit["cheek_form"]
            v["stair"]["cheek_form"] = cf["kind"]
            if cf["kind"] == "swept":   # T-2918: a scrolled cheek takes no sizes of its own
                v["stair"]["swept"] = {k: cf[k] for k in ("head_m", "foot_m", "block_m", "flare", "newel", "pierced", "arched", "railed", "wing", "fall", "door") if k in cf}
            else:
                if "foot_block_m" in cf:   # T-2984: but its roll may stand on a foot block
                    v["stair"]["scroll_block_m"] = cf["foot_block_m"]
                if "bow" in cf:   # T-3186: and its sweep fall straighter than the square's
                    v["stair"]["scroll_bow"] = cf["bow"]
                if "pierced" in cf:   # T-3186: and both pierced under their coping
                    v["stair"]["scroll_pierced"] = cf["pierced"]
                if "head_m" in cf:   # T-3186: and their heads lower than the kit's 0.85 m
                    v["stair"]["scroll_head_m"] = cf["head_m"]
        # T-2530: a side stoop's landing, from the front's s into run coordinates about the door
        ss = p.entrance_kit.get("side_stoop")
        if ss:
            k = 1.0 if ss["run"] == "right" else -1.0
            ends = sorted(k * (x - door.s_m) for x in ss["landing_v_m"])
            v["stair"]["side"] = {"run": ss["run"], "landing_s_m": ends, "out_m": ss["out_m"],
                                  **({"cheek_above_nosing_m": ss["cheek_above_nosing_m"]}
                                     if "cheek_above_nosing_m" in ss else {})}
            if ss.get("arch"):    # T-1894: the basement arch under the landing, centred in run coordinates
                A = dict(ss["arch"])
                A["s_m"] = k * (A.pop("v_m") - door.s_m)
                v["stair"]["side"]["arch"] = A
        return v

    def door_reveal(self) -> float:
        v = self.door_variant()
        return v.get("reveal_depth_m", self._entrances["parts"]["reveal_depth_m"]["value"])

    def enter(self, op, frame, body_mat, seed, conf):
        from . import k07_entrances
        p = self.p
        O, R, N = frame
        o = k07_entrances.Entrance(self.door_variant(), self._entrances)
        o.seed = seed
        o.build()
        st = o.meta["stair"]
        if st["risers"] != p.risers:
            raise ValueError(f"K07 built {st['risers']} risers and the K01 stair solves {p.risers}")
        # the walk rule, on the built mesh: nothing the entrance builds reaches the walk
        reach = max(q[2] for pr in o.prims.values() for q in pr.pos)
        if reach >= p.entrance_kit["front_yard_m"]:
            raise ValueError(f"the entrance reaches {reach:.3f} m from the front, onto the walk at "
                             f"{p.entrance_kit['front_yard_m']} m")
        stair_conf = p.worst_conf("principal_floor_m", "stair_tread_m", "stair_landing_depth_m", "stoop_width_m",
                                  *(("entrance_floor_m",) if p.entrance_floor_m else ()))
        P = lambda s, y, d: _add(_add(_add(O, _mul(R, s)), _mul(Y, y)), _mul(N, d))
        stair_seed = self.instance("k01.stair.straight_stoop", "stair",
                                   {"riser_m": st["riser_m"], "tread_m": st["going_m"], "risers": st["risers"],
                                    "landing_depth_m": p.landing_depth_m, "width_m": p.stoop_width_m,
                                    "k07_variant": p.entrance_kit["variant"], "cheeks": o.v["stair"].get("cheeks", False),
                                    "front_yard_m": p.entrance_kit["front_yard_m"],
                                    **({"side_stoop": dict(p.entrance_kit["side_stoop"])}
                                       if p.entrance_kit.get("side_stoop") else {}),
                                    **({"terrace_to_v_m": (p.entrance_kit["terrace"]["to_v_m"]
                                                           if isinstance(p.entrance_kit["terrace"], dict)
                                                           else [q["to_v_m"] for q in p.entrance_kit["terrace"]])}
                                       if p.entrance_kit.get("terrace") else {}),
                                    **({"balusters": o.meta.get("balusters", 0),
                                        "balustrade_height_m": p.entrance_kit["balustrade"]["height_m"]}
                                       if p.entrance_kit.get("balustrade") else {})},
                                   {"foot": P(op.s_m + st["foot_s_m"] if "foot_s_m" in st else p.stoop_s_m(op.s_m),
                                              0.0, st["foot_out_m"]), "landing": P(op.s_m, op.sill_m, 0.0),
                                    **{f"{k}_{end}": P(op.s_m + q[0], op.sill_m + q[1], q[2])
                                       for k, ends in sorted(o.sockets.items())
                                       for end, q in zip(("top", "foot"), ends)}})
        roles = {r: (m or body_mat) for r, m in self.K07_ROLES.items()}
        if ((p.entrance_kit or {}).get("leaf") or {}).get("color"):   # T-3236
            roles["leaf"] = "door_leaf_varnish"
        # T-2960: a painted timber balustrade, and the deck of a veranda open beneath, in the
        # walls' paint as the veranda's posts are
        if (p.entrance_kit.get("balustrade") or {}).get("fabric") == "painted_timber":
            roles.update(baluster=body_mat, newel=body_mat, rail=body_mat)
        if (p.entrance_kit.get("veranda") or {}).get("open_under"):
            roles["terrace"] = body_mat
        self.graft(o, "K07", roles, frame, op,
                   lambda role: (stair_seed, stair_conf) if role in self.STAIR_ROLES else (seed, conf))

    # -- the door's hood (T-2480) ---------------------------------------------------------
    @staticmethod
    def _bay_proud(b):
        """T-1881: how far a square projection's face stands out of its wall, or None."""
        pl = (b or {}).get("variant", {}).get("plan") or {}
        return max(z for _, z in pl["points"]) if pl.get("kind") == "polyline" else None

    def door_hood(self, op, frame):
        """A timber hood over the door in a K08 bay hood's joinery: a fascia box `out_m` from
        the wall, a cornice slab over it standing `proud_m` past its front and ends, a row of
        the bay's modillions under that overhang and one of the bay's consoles under the
        soffit at each end, against the wall; on the slab's flat top a low railing on three
        sides, posts at its corners, square balusters under a rail. All of it the eaves'
        painted joinery (the `fascia` slot, as K08's hood is on a K01 front). A box's faces
        against the wall, against the slab, or under the slab are not drawn."""
        p = self.p
        h = p.entrance_kit["hood"]
        O, R, N = frame
        P = lambda s, y, d: _add(_add(_add(O, _mul(R, s)), _mul(Y, y)), _mul(N, d))
        conf = p.conf("entrance_kit")
        # T-3159: a portico in the front's stone (1729's), laid in its bays' walling slot
        mat = "bay_stone" if h.get("fabric") == "stone" else "fascia"
        pr = self.prim(mat)
        tri0 = len(pr.idx) // 3
        c, W, out = op.s_m + h.get("offset_m", 0.0), h["width_m"], h["out_m"]   # T-1871: off the door's axis
        y0 = h["soffit_m"]
        y1 = y0 + h["fascia_m"]
        cp = h["cornice"]["proud_m"]
        y2 = y1 + h["cornice"]["height_m"]
        rl, ped = h.get("railing"), h.get("pediment")   # T-3562: a railed top, or a pediment
        s0, s1 = c - W / 2, c + W / 2
        if ped:
            y_in = y2 + ped["rise_m"]                    # the tympanum's apex
            y_out = y_in + ped["rake_m"]                 # the raking cornice's top at the apex
            y3 = y_out + (ped["finial_m"][1] if ped.get("finial_m") else 0.0)
        else:
            y3 = y2 + rl["height_m"]
        S0, S1, D = s0 - cp, s1 + cp, out + cp          # the slab's plan
        if y0 < op.head_m + 0.30 + 0.05:
            raise ValueError(f"the door hood's soffit ({y0} m) is not clear of the door's lintel")
        for o in p.openings:   # nothing on the front it stands before
            if h.get("columns") and o.head_m + 0.30 <= y0:
                continue   # T-1871: a window behind a porch on columns, its lintel under the soffit
            if h.get("door_over") and o.component == "k01.opening.balcony_door" and o.wall == op.wall:
                # T-1886: the door over the door opens onto the deck, behind its railing
                if not (S0 + 0.1 < o.s_m - o.width_m / 2 and o.s_m + o.width_m / 2 < S1 - 0.1
                        and y2 - 0.01 <= o.sill_m <= y2 + 0.3):
                    raise ValueError(f"the door over the door (s {o.s_m}, sill {o.sill_m} m) does not open onto "
                                     f"the hood's deck ({S0:.2f}-{S1:.2f} m, {y2:.2f} m)")
                continue
            top = y3
            if ped and o.wall == op.wall and o is not op:
                # T-3562: a pediment falls from its apex to its ends: the hood's top over the
                # opening is the raking cornice's over the opening's nearest edge, and the
                # finial's only where the opening stands over it
                o0, o1 = o.s_m - o.width_m / 2 - 0.08, o.s_m + o.width_m / 2 + 0.08
                near = 0.0 if o0 <= c <= o1 else min(abs(o0 - c), abs(o1 - c))
                top = y2 + (y_out - y2) * max(0.0, 1.0 - near / (c - S0))
                fw = ped["finial_m"][0] / 2 if ped.get("finial_m") else 0.0
                if fw and o0 < c + fw and o1 > c - fw:
                    top = y3
            if o.wall == op.wall and o is not op and o.s_m + o.width_m / 2 + 0.08 > S0 \
                    and o.s_m - o.width_m / 2 - 0.08 < S1 and o.sill_m - 0.12 < top and o.head_m > y0 - 1.0:
                raise ValueError(f"the door hood ({S0:.2f}-{S1:.2f} m, {y0}-{y3:.2f} m) runs into "
                                 f"the opening at s = {o.s_m}")
        # T-1881: a front step stands behind the forward block the door is cut in, so a hood
        # before that block's face stands clear of it (k01_frontage_params._bays holds the step
        # less far out than the block it abuts)
        cut_in_block = any(x.get("entrance") and x["wall"] == op.wall for x in p.bays)
        # T-1881: and a portico on columns may run on along the front before a forward block
        # beside the step the door is cut in, when it stands out past the block's face by a
        # column's plinth and more (1729's, its entablature and deck carried north across the
        # north block in the Detroit print and Taylor's no. 1445); what of it is behind the
        # block's face is inside the block
        eb = p.entrance_block()
        eb_out = self._bay_proud(eb) if eb and eb["wall"] == op.wall else 0.0
        before = lambda b: bool(h.get("columns")) and b.get("block") and self._bay_proud(b) is not None \
            and out - (self._bay_proud(b) - eb_out) >= h["columns"]["plinth_m"][0] + 0.3
        for b in p.bays:   # nor the pavilion's walls (a bay's hood it may run into, as drawn)
            # T-3562: a shallow pavilion the door is cut through (cut_by_door) stands less far out
            # than the hood, which runs on across its face as Chicagology's square-on print draws
            if b["wall"] == op.wall and b["variant"]["kind"] != "bay" and not b.get("entrance") and \
                    not (b.get("cut_by_door") and self._bay_proud(b) is not None
                         and self._bay_proud(b) + 0.1 <= out) and \
                    not (b.get("front_step") and cut_in_block) and not before(b) and \
                    b["span_m"][0] < S1 + 0.05 and b["span_m"][1] > S0:
                raise ValueError(f"the door hood ({S0:.2f}-{S1:.2f} m) runs into {b['id']}")
        con, mod = h["consoles"], h["modillions"]
        seed = self.instance("k01.hood.door_bracketed", "hood",
                             {"width_m": W, "out_m": out, "soffit_m": y0, "top_m": y2,
                              **({"railing_m": rl["height_m"]} if rl else
                                 {"pediment_rise_m": ped["rise_m"], "pediment_rake_m": ped["rake_m"]}),
                              "k08_brackets": h["brackets"]},
                             {"soffit": P(c, y0, 0.0), "deck": P(c, y2, 0.0)})
        bf = self.basis(mat, O, R, Y, seed)          # faces along the wall
        bh = self.basis(mat, O, R, N, seed)          # level faces
        be = self.basis(mat, O, N, Y, seed)          # end faces
        quad = lambda pts, n, b: pr.face(pts, n, b, conf)
        down, up, left, right = _mul(Y, -1), Y, _mul(R, -1), R

        def box(a0, a1, b0, b1, d0, d1, skip=()):
            """A box s a0..a1, y b0..b1, d d0..d1, less the faces named in `skip`."""
            f = {"front": ([P(a0, b0, d1), P(a1, b0, d1), P(a1, b1, d1), P(a0, b1, d1)], N, bf),
                 "back": ([P(a0, b0, d0), P(a1, b0, d0), P(a1, b1, d0), P(a0, b1, d0)], _mul(N, -1), bf),
                 "top": ([P(a0, b1, d0), P(a1, b1, d0), P(a1, b1, d1), P(a0, b1, d1)], up, bh),
                 "bottom": ([P(a0, b0, d0), P(a1, b0, d0), P(a1, b0, d1), P(a0, b0, d1)], down, bh),
                 "left": ([P(a0, b0, d0), P(a0, b0, d1), P(a0, b1, d1), P(a0, b1, d0)], left, be),
                 "right": ([P(a1, b0, d0), P(a1, b0, d1), P(a1, b1, d1), P(a1, b1, d0)], right, be)}
            for k, (pts, n, b) in f.items():
                if k not in skip:
                    quad(pts, n, b)

        # the fascia box, its top under the slab and its back on the wall
        box(s0, s1, y0, y1, 0.0, out, skip=("back", "top"))
        # the cornice slab: its underside only where it stands past the box
        box(S0, S1, y1, y2, 0.0, D, skip=("back", "bottom"))
        quad([P(S0, y1, out), P(S1, y1, out), P(S1, y1, D), P(S0, y1, D)], down, bh)
        quad([P(S0, y1, 0.0), P(s0, y1, 0.0), P(s0, y1, out), P(S0, y1, out)], down, bh)
        quad([P(s1, y1, 0.0), P(S1, y1, 0.0), P(S1, y1, out), P(s1, y1, out)], down, bh)
        # the modillions under the slab's overhang, along the front between the returns
        mw, md = mod["width_m"], mod["drop_m"]
        mo = min(mod["out_m"], cp)
        n = max(1, math.floor((W - 2 * mod["margin_m"] - mw) / mod["spacing_m"] + 1e-9) + 1)
        gap = (W - 2 * mod["margin_m"] - n * mw) / max(n - 1, 1)
        for k in range(n):
            a0 = s0 + mod["margin_m"] + k * (mw + gap) if n > 1 else c - mw / 2
            box(a0, a0 + mw, y1 - md, y1, out, out + mo, skip=("back", "top"))
        # T-1887: an end carried back on a diagonal to a bay's cheek (1828's south end): a wing
        # of the fascia box from the front corner to `to`, and the slab over it standing `proud_m`
        # past its diagonal; its back runs to the wall inside the bay, so only its soffit, its
        # diagonal and the short end where it meets the cheek are drawn
        spl = h.get("splay")
        if spl:
            k = -1.0 if spl["side"] == "left" else 1.0
            sx = s0 if k < 0 else s1
            Sx = S0 if k < 0 else S1
            A = (sx, out)
            B = (op.s_m + spl["to_s_m"], spl["to_out_m"])
            ln = math.hypot(B[0] - A[0], B[1] - A[1])
            u = ((B[0] - A[0]) / ln, (B[1] - A[1]) / ln)
            nv = (-u[1], u[0])
            # outward: away from the hood's centre on the wall
            if nv[0] * (A[0] - c) + nv[1] * A[1] < 0:
                nv = (-nv[0], -nv[1])
            wn = lambda v2: _unit(_add(_mul(R, v2[0]), _mul(N, v2[1])))
            off = lambda q, t: (q[0] + nv[0] * t, q[1] + nv[1] * t)
            Ao, Bo = off(A, cp), off(B, cp)
            # where the slab's diagonal meets the rectangle slab's end
            Ac = (Sx, Ao[1] + (Sx - Ao[0]) * (u[1] / u[0])) if abs(u[0]) > 1e-6 else Ao
            side_n = _mul(R, k)
            # the fascia wing: soffit, diagonal face, end
            quad([P(sx, y0, 0.0), P(A[0], y0, A[1]), P(B[0], y0, B[1]), P(B[0], y0, 0.0)], down, bh)
            quad([P(A[0], y0, A[1]), P(B[0], y0, B[1]), P(B[0], y1, B[1]), P(A[0], y1, A[1])], wn(nv), bf)
            quad([P(B[0], y0, B[1]), P(B[0], y0, 0.0), P(B[0], y1, 0.0), P(B[0], y1, B[1])], side_n, be)
            # the slab over it: top, underside past the fascia, diagonal face, end
            quad([P(Sx, y2, 0.0), P(Ac[0], y2, Ac[1]), P(Bo[0], y2, Bo[1]), P(Bo[0], y2, 0.0)], up, bh)
            quad([P(A[0], y1, A[1]), P(B[0], y1, B[1]), P(Bo[0], y1, Bo[1]), P(Ac[0], y1, Ac[1])], down, bh)
            quad([P(Ac[0], y1, Ac[1]), P(Bo[0], y1, Bo[1]), P(Bo[0], y2, Bo[1]), P(Ac[0], y2, Ac[1])], wn(nv), bf)
            quad([P(Bo[0], y1, Bo[1]), P(Bo[0], y1, 0.0), P(Bo[0], y2, 0.0), P(Bo[0], y2, Bo[1])], side_n, be)
            quad([P(Bo[0], y1, B[1]), P(B[0], y1, B[1]), P(B[0], y1, 0.0), P(Bo[0], y1, 0.0)], down, bh)
        # a console under the soffit at each end: its top on the soffit, its back on the
        # wall, its underside a quarter ellipse from the soffit's front in and down to the wall
        Rr, Dd, t = con["reach_m"], con["drop_m"], con["thickness_m"]
        kseg = con["segments"]
        arc = [(Rr - Rr * math.sin(math.pi / 2 * j / kseg), -Dd + Dd * math.cos(math.pi / 2 * j / kseg))
               for j in range(kseg + 1)]
        inset = 0.05
        # T-3210: none on an end an arch is turned across (its spandrel wall stands there)
        ends = (h.get("columns") and h.get("arches") or {}).get("faces", ())
        for a0 in [x for x, e in ((s0 + inset, "left"), (s1 - inset - t, "right")) if e not in ends]:
            for s_, n_ in ((a0, left), (a0 + t, right)):
                for j in range(kseg):
                    quad([P(s_, y0, 0.0), P(s_, y0 + arc[j][1], arc[j][0]), P(s_, y0 + arc[j + 1][1], arc[j + 1][0])],
                         n_, be)
            for j in range(kseg):
                (r0, q0), (r1, q1) = arc[j], arc[j + 1]
                hr, hy = Rr - (r0 + r1) / 2, -Dd - (q0 + q1) / 2   # facing the ellipse's centre
                nn = _unit(_add(_mul(N, hr), _mul(Y, hy)))
                quad([P(a0, y0 + q0, r0), P(a0 + t, y0 + q0, r0), P(a0 + t, y0 + q1, r1), P(a0, y0 + q1, r1)],
                     nn, bh)
        # T-2963: a porch's columns, under the soffit at the deck's front corners (built
        # before the railing, which may change the material the boxes are laid in)
        cols = h.get("columns")
        if cols:
            self._hood_columns(cols, op, P, quad, box, bf, bh, be, s0, s1, out, y0, R, N, seed, conf, h.get("arches"),
                               splay=h.get("splay"))
        tri_fascia = len(pr.idx) // 3 - tri0
        if ped:
            self._hood_pediment(ped, P, quad, box, bf, bh, be, c, s0, s1, S0, S1, out, D, y2, y_in, y_out, R, N)
            self.trim_triangles["k01.hood.door_bracketed"] = len(pr.idx) // 3 - tri0
            self.seat(frame, [(s, y, 0.0) for s in (S0, S1) for y in (y0 - Dd, y2)] + [(c, y3, 0.0)], "k01.hood")
            self.hood_meta = {"modillions": n, "consoles": 2, "pediment": {"apex_m": round(y_out, 4),
                                                                          "top_m": round(y3, 4)},
                              **({"fabric": "stone"} if mat == "bay_stone" else {})}
            return
        # the railing on the slab: posts at the front corners and against the wall, a rail
        # over square balusters along the front and both returns. T-2963: in iron if the
        # record says so (1816's balcony), the K01 iron every other railing wears
        if h.get("railing_fabric") in ("iron", "trim"):   # T-3370: or the front's trim stone
            rm = "iron" if h["railing_fabric"] == "iron" else "dress_stone"
            pr = self.prim(rm)
            tri1 = len(pr.idx) // 3
            bf, bh, be = (self.basis(rm, O, a, b, seed) for a, b in ((R, Y), (R, N), (N, Y)))
        pm, bm = rl["post_m"], rl.get("baluster_m")   # T-3634: none on a pierced band
        rw, rd = rl["rail_m"]
        e = 0.04                                   # the railing's line in from the slab's edge
        L, Rs, F = S0 + e, S1 - e, D - e           # its outer edges: left, right, front
        posts = [(L, F - pm), (Rs - pm, F - pm), (L, 0.0), (Rs - pm, 0.0)]
        # T-1887: a splayed end's return runs on its diagonal instead (below), so no wall post there
        sp_a = (L if spl["side"] == "left" else Rs - pm) if spl else None
        posts = [q for q in posts if not (q[0] == sp_a and q[1] == 0.0)]
        for a0, d0 in posts:
            box(a0, a0 + pm, y2, y3, d0, d0 + pm, skip=("bottom",) + (("back",) if d0 == 0.0 else ()))
        yr = y3 - rd
        mid = lambda a, b: (a + b) / 2
        # the rail: front run between the front posts, each return from the wall post to the front post
        fr = (F - pm / 2 - rw / 2, F - pm / 2 + rw / 2)
        box(L + pm, Rs - pm, yr, y3 - 0.02, *fr, skip=("left", "right"))
        for a in (L, Rs - pm):
            if a == sp_a:
                continue
            ac = (mid(a, a + pm) - rw / 2, mid(a, a + pm) + rw / 2)
            box(*ac, yr, y3 - 0.02, pm, F - pm, skip=("back", "front"))

        def balusters(a, b, along_s, fixed):
            n = max(1, math.floor((b - a) / rl["pitch_m"]))
            step = (b - a) / (n + 1)
            for i in range(1, n + 1):
                m = a + i * step
                if along_s:
                    box(m - bm / 2, m + bm / 2, y2, yr, fixed - bm / 2, fixed + bm / 2, skip=("bottom", "top"))
                else:
                    box(fixed - bm / 2, fixed + bm / 2, y2, yr, m - bm / 2, m + bm / 2, skip=("bottom", "top"))
            return n
        def pierced(a, b, along_s, fixed, n):
            """T-3634: a solid band from the slab to the rail's soffit, a little thinner than
            the rail so the rail reads as its coping, pierced with `n` round openings, one to
            each equal cell of the run: each face a ring of quads from the opening's edge out
            to its cell's rectangle, the opening's reveal a tube through the band. The band's
            ends are against the posts, its foot on the slab and its top under the rail."""
            tb = rw - 0.06
            if along_s:
                Q, T, Z, fb = (lambda t, y, z: P(t, y, fixed + z)), R, N, bf
            else:
                Q, T, Z, fb = (lambda t, y, z: P(fixed + z, y, t)), N, R, be
            ym, hh, rr, k = (y2 + yr) / 2, (yr - y2) / 2, rl["pierced"]["diameter_m"] / 2, 16
            hw = (b - a) / n / 2
            ring = []
            for j in range(k):
                th = 2 * math.pi * j / k
                ct, sn = math.cos(th), math.sin(th)
                m = max(abs(ct), abs(sn))   # out to the cell's rectangle, its corners at 45 degrees
                ring.append(((ct * rr, sn * rr), (hw * ct / m, hh * sn / m)))
            for i in range(n):
                tc = a + (2 * i + 1) * hw
                for j in range(k):
                    (c0, e0), (c1, e1) = ring[j], ring[(j + 1) % k]
                    for z, nz in ((tb / 2, Z), (-tb / 2, _mul(Z, -1))):
                        quad([Q(tc + c0[0], ym + c0[1], z), Q(tc + e0[0], ym + e0[1], z),
                              Q(tc + e1[0], ym + e1[1], z), Q(tc + c1[0], ym + c1[1], z)], nz, fb)
                    mt, my = (c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2   # the reveal faces the ring's centre
                    quad([Q(tc + c0[0], ym + c0[1], -tb / 2), Q(tc + c1[0], ym + c1[1], -tb / 2),
                          Q(tc + c1[0], ym + c1[1], tb / 2), Q(tc + c0[0], ym + c0[1], tb / 2)],
                         _unit(_add(_mul(T, -mt), _mul(Y, -my))), bh)
            return n

        if rl.get("pierced"):
            if spl:
                raise ValueError("a pierced hood railing takes no splayed end")
            n_front = rl["pierced"]["rings"]
            cell = (Rs - L - 2 * pm) / n_front
            nb = pierced(L + pm, Rs - pm, True, mid(*fr), n_front)
            for a in (L, Rs - pm):
                nb += pierced(pm, F - pm, False, mid(a, a + pm), max(1, round((F - 2 * pm) / cell)))
        else:
            nb = balusters(L + pm, Rs - pm, True, mid(*fr))
            for a in (L, Rs - pm):
                if a != sp_a:
                    nb += balusters(pm, F - pm, False, mid(a, a + pm))
        fin = rl.get("finials")
        if fin:
            # T-3634: on each front corner post a square plinth and a ball on it (2017's porch,
            # its photograph's two finials), the ball's faces each turned out from its centre
            pw, ph = fin["plinth_m"]
            rb, seg, bands = fin["ball_m"] / 2, 12, 8
            for a0 in (L, Rs - pm):
                cs, cd = a0 + pm / 2, F - pm / 2
                box(cs - pw / 2, cs + pw / 2, y3, y3 + ph, cd - pw / 2, cd + pw / 2, skip=("bottom",))
                yc = y3 + ph + rb
                for i in range(bands):
                    p0, p1 = math.pi * i / bands - math.pi / 2, math.pi * (i + 1) / bands - math.pi / 2
                    for j in range(seg):
                        q0, q1 = 2 * math.pi * j / seg, 2 * math.pi * (j + 1) / seg
                        pts = []
                        for pp, qq in ((p0, q0), (p0, q1), (p1, q1), (p1, q0)):
                            v = P(cs + rb * math.cos(pp) * math.cos(qq), yc + rb * math.sin(pp),
                                  cd + rb * math.cos(pp) * math.sin(qq))
                            if not pts or _dot(_sub(v, pts[-1]), _sub(v, pts[-1])) > 1e-12:
                                pts.append(v)
                        if len(pts) > 3 and _dot(_sub(pts[0], pts[-1]), _sub(pts[0], pts[-1])) <= 1e-12:
                            pts.pop()
                        pc_, qc = (p0 + p1) / 2, (q0 + q1) / 2
                        quad(pts, _unit(_add(_add(_mul(R, math.cos(pc_) * math.cos(qc)), _mul(Y, math.sin(pc_))),
                                             _mul(N, math.cos(pc_) * math.sin(qc)))), bh)
        if spl:
            # T-1887: the splayed end's return, from the front corner's post along the slab's
            # diagonal to a post where it meets the cheek, a rail over square balusters
            Pa = (mid(sp_a, sp_a + pm), F - pm / 2)
            Pb = off(Bo, -(e + pm / 2))
            Pb = (Pb[0] - u[0] * (pm / 2 + 0.02), Pb[1] - u[1] * (pm / 2 + 0.02))
            box(Pb[0] - pm / 2, Pb[0] + pm / 2, y2, y3, Pb[1] - pm / 2, Pb[1] + pm / 2, skip=("bottom",))
            dl = math.hypot(Pb[0] - Pa[0], Pb[1] - Pa[1])
            ud = ((Pb[0] - Pa[0]) / dl, (Pb[1] - Pa[1]) / dl)
            nd = (-ud[1], ud[0])
            a0 = (Pa[0] + ud[0] * pm / 2, Pa[1] + ud[1] * pm / 2)
            a1 = (Pb[0] - ud[0] * pm / 2, Pb[1] - ud[1] * pm / 2)
            cn = [(q[0] + nd[0] * t, q[1] + nd[1] * t) for q in (a0, a1) for t in (-rw / 2, rw / 2)]
            (p0m, p0p, p1m, p1p) = cn
            for (qa, qb, t) in ((p0m, p1m, -1.0), (p0p, p1p, 1.0)):
                quad([P(qa[0], yr, qa[1]), P(qb[0], yr, qb[1]), P(qb[0], y3 - 0.02, qb[1]), P(qa[0], y3 - 0.02, qa[1])],
                     _unit(_add(_mul(R, nd[0] * t), _mul(N, nd[1] * t))), bf)
            for yy, nn_ in ((yr, down), (y3 - 0.02, up)):
                quad([P(p0m[0], yy, p0m[1]), P(p1m[0], yy, p1m[1]), P(p1p[0], yy, p1p[1]), P(p0p[0], yy, p0p[1])], nn_, bh)
            nbd = max(1, math.floor((dl - pm) / rl["pitch_m"]))
            for i in range(1, nbd + 1):
                m = (a0[0] + (a1[0] - a0[0]) * i / (nbd + 1), a0[1] + (a1[1] - a0[1]) * i / (nbd + 1))
                box(m[0] - bm / 2, m[0] + bm / 2, y2, yr, m[1] - bm / 2, m[1] + bm / 2, skip=("bottom", "top"))
            nb += nbd
        self.trim_triangles["k01.hood.door_bracketed"] = (
            tri_fascia + len(pr.idx) // 3 - tri1 if h.get("railing_fabric") in ("iron", "trim")
            else len(pr.idx) // 3 - tri0)
        self.seat(frame, [(s, y, 0.0) for s in (S0, S1) for y in (y0 - Dd, y3)], "k01.hood")
        self.hood_meta = {"modillions": n, "consoles": 2 - len({"left", "right"} & set(ends)),
                          **({"rings": nb} if rl.get("pierced") else {"balusters": nb}),
                          **({"finials": 2, "finial_top_m": round(y3 + fin["plinth_m"][1] + fin["ball_m"], 4)}
                             if fin else {}),
                          "top_m": round(y3, 4),
                          **({"columns": len(cols.get("at_s_m", (0, 0)))} if cols else {}),
                          **({"arches": self._arch_count} if cols and h.get("arches") else {}),
                          **({"flutes": cols["flutes"]} if cols and cols.get("flutes") else {}),
                          **({"cluster_shafts": cols["cluster"]["count"] * len(cols["cluster"]["sides"])}
                             if cols and cols.get("cluster") else {}),
                          **({"piers": len(cols["pier"]["sides"])} if cols and cols.get("pier") else {}),
                          **({"fabric": "stone"} if mat == "bay_stone" else {}),
                          **({"railing_fabric": h["railing_fabric"]} if h.get("railing_fabric") else {})}

    def _hood_pediment(self, ped, P, quad, box, bf, bh, be, c, s0, s1, S0, S1, out, D, y2, y_in, y_out, R, N):
        """T-3562: a pediment on the door hood's cornice slab (1815's, the square-on photograph):
        the tympanum a triangle on the slab from s0 to s1 rising to `y_in` over the centre, its
        face set back to the fascia's (`out`); over it the raking cornice, from the slab's ends
        (S0, S1) at its top to `y_out` over the centre, standing out to the slab's front (`D`),
        its soffit the tympanum's raking line; and a square finial on the apex. Faces against the
        wall are not drawn, and the cornice dies into the slab's top at each end."""
        W2 = (s1 - s0) / 2
        fwd = N
        # the tympanum's face, and its two raking faces from its face back to the wall are under
        # the cornice and not seen: only the face is drawn
        quad([P(s0, y2, out), P(s1, y2, out), P(c, y_in, out)], fwd, bf)
        for k in (-1.0, 1.0):
            si, So = (s0, S0) if k < 0 else (s1, S1)
            # the raking cornice's front: from its foot on the slab to the apex
            quad([P(So, y2, D), P(si, y2, D), P(c, y_in, D), P(c, y_out, D)], fwd, bf)
            # its soffit, over the tympanum's raking line, from the tympanum's face to the front
            ln = math.hypot(W2, y_in - y2)
            sn = _unit(_add(_mul(R, -k * (y_in - y2) / ln), _mul(Y, -W2 / ln)))
            quad([P(si, y2, out), P(c, y_in, out), P(c, y_in, D), P(si, y2, D)], sn, bh)
            # its top, from the wall to the front
            lo = math.hypot(c - So, y_out - y2)
            tn = _unit(_add(_mul(R, k * (y_out - y2) / lo), _mul(Y, abs(c - So) / lo)))
            quad([P(So, y2, 0.0), P(c, y_out, 0.0), P(c, y_out, D), P(So, y2, D)], tn, bh)
        fin = ped.get("finial_m")
        if fin:
            fw, fh = fin
            box(c - fw / 2, c + fw / 2, y_out - 0.02, y_out + fh, D - fw - 0.02, D - 0.02, skip=("bottom",))

    def _hood_columns(self, co, op, P, quad, box, bf, bh, be, s0, s1, out, y0, R, N, seed, conf, arches=None,
                      splay=None):
        """T-2963: two turned columns carrying a door hood as a porch (1816's): each a square
        plinth on the stoop's landing, a twelve-sided shaft and a square capital block under
        the soffit, at the deck's front corners, and a flat respond against the wall behind
        it. In the hood's own painted joinery. T-3159: or a row of them where a picture puts
        them (`at_s_m`, from the door's axis), on the landing and the terraces beside it.
        T-3186: or each capital carved, a bell of leaves under its abacus (`carved`).
        T-3210: or under an arcade (`arches`), the capitals at its springing.
        T-1887: and a third column at a splayed end's back (`splay`), against a bay's cheek,
        with no respond behind it. T-1902: or each shaft fluted (`flutes`).
        T-1896: or a column against the wall at the back of each arched end, in place of its
        respond (`arches.end_columns`, 1827's south end in the Doane photograph, standing proud
        of the wall beside the pavilion), and a low parapet across each arched end between its
        pedestals, `arches.end_parapet_m` over the landing."""
        dia, (pw, ph), cap, rsp = co["diameter_m"], co["plinth_m"], co["capital_m"], co["respond_m"]
        cv = co.get("carved")
        yl = op.sill_m                                   # the landing, the door's own sill
        r, seg = dia / 2, 12
        cd = out - pw / 2 - 0.05
        cw = min(pw, dia + 0.14) / 2
        ys = arches["spring_m"] if arches else y0        # the capitals' top
        at = [op.s_m + a for a in co["at_s_m"]] if co.get("at_s_m") else (s0 + pw / 2 + 0.05, s1 - pw / 2 - 0.05)
        spc = (op.s_m + splay["column_s_m"], splay["column_out_m"]) if splay else None
        ends = [x for side, x in (("left", min(at)), ("right", max(at))) if side in arches["faces"]] \
            if arches and arches.get("end_columns") else []
        # T-3717: a corner column made a cluster of slender shafts on a pedestal of its own
        # (`cluster`), its plinth `cpw` wide along the front, in from the hood's end as a
        # single column's is
        cl = co.get("cluster")
        cpw = cl["plinth_m"][0] if cl else pw
        if cl and not co.get("at_s_m"):
            at = (s0 + (cpw if "left" in cl["sides"] else pw) / 2 + 0.05,
                  s1 - (cpw if "right" in cl["sides"] else pw) / 2 - 0.05)
        clustered = [x for side, x in (("left", min(at)), ("right", max(at))) if side in cl["sides"]] if cl else []
        # T-3718: the column at a named end a square stone pier (`pier`), `width_m` on a side,
        # under a plain capital block in place of a turned shaft and its carving (2100's south
        # end against the library pavilion, the Chicagology photograph and the 1876 plate's plan)
        pi = co.get("pier")
        piered = [x for side, x in (("left", min(at)), ("right", max(at))) if side in pi["sides"]] if pi else []
        bd = pw / 2 + 0.01   # T-1896: an end's back column, its plinth against the wall
        backs = [(x, bd) for x in ends]
        for cs, cd_ in [(x, cd) for x in at] + ([spc] if spc else []) + backs:
            cx = (cs, cd_) != spc and (cs, cd_) not in backs and any(abs(cs - x) < 1e-9 for x in clustered)
            w_, h_ = (cpw, cl["plinth_m"][1]) if cx else (pw, ph)
            if (cs, cd_) != spc and not s0 + w_ / 2 + 0.05 - 1e-6 <= cs <= s1 - w_ / 2 - 0.05 + 1e-6:
                raise ValueError(f"the hood's column at s {cs:.3f} stands past its ends ({s0:.3f}-{s1:.3f})")
            cd = cd_
            box(cs - w_ / 2, cs + w_ / 2, yl, yl + h_, cd - pw / 2, cd + pw / 2, skip=("bottom",))
            px = (cs, cd_) != spc and (cs, cd_) not in backs and any(abs(cs - x) < 1e-9 for x in piered)
            if cx:   # the cluster's shafts in a row along the front, under one abacus over the row
                n_c, rr = cl["count"], cl["diameter_m"] / 2
                pitch = cl["diameter_m"] + cl["gap_m"]
                shafts = [(cs + (i - (n_c - 1) / 2) * pitch, rr) for i in range(n_c)]
                hw, hd_ = (n_c - 1) * pitch / 2 + rr + 0.07, rr + 0.07
            elif px:   # T-3718: the pier, a square shaft from its plinth to a plain capital block
                hp = pi["width_m"] / 2
                box(cs - hp, cs + hp, yl + h_, ys - cap, cd - hp, cd + hp, skip=("bottom", "top"))
                box(cs - hp - 0.05, cs + hp + 0.05, ys - cap, ys, cd - hp - 0.05, cd + hp + 0.05,
                    skip=("top",) if not arches else ())
                shafts = []
            else:
                shafts, hw, hd_ = [(cs, r)], cw, cw
            if not px:
                box(cs - hw, cs + hw, ys - (cv["abacus_m"] if cv else cap), ys, cd - hd_, cd + hd_,
                    skip=("top",) if not arches else ())
            for xs, r_ in shafts:
                if cv:   # T-3186: the bay columns' bell of leaves (T-2887), its crown under the abacus
                    C, ya, yb, k = P(xs, 0.0, cd), ys - cap, ys - cv["abacus_m"], cv["tiers"]
                    for t in range(k):
                        lo, hi = ya + (yb - ya) * t / k, ya + (yb - ya) * (t + 1) / k
                        self.bell("carved_trim", C, R, N, C[1] + lo, C[1] + hi, r_ + 0.01 + 0.02 * t,
                                  r_ + 0.05 + 0.025 * t, seed, conf)
                ya, yb = yl + h_, ys - cap
                # T-1902: a fluted shaft rings an arris at the radius with a flute's hollow under it,
                # `flutes` of each round (the verandah's, k01_porte_cochere._fluted)
                nf = co.get("flutes")
                n_, rk = (2 * nf, lambda i: 1.0 if i % 2 == 0 else 0.9) if nf else (seg, lambda i: 1.0)
                for k in range(n_):
                    a0, a1 = 2 * math.pi * k / n_, 2 * math.pi * (k + 1) / n_
                    am = (a0 + a1) / 2
                    q = [(xs + r_ * rk(i) * math.cos(a), cd + r_ * rk(i) * math.sin(a))
                         for i, a in ((k, a0), ((k + 1) % n_, a1))]
                    quad([P(q[0][0], ya, q[0][1]), P(q[1][0], ya, q[1][1]), P(q[1][0], yb, q[1][1]),
                          P(q[0][0], yb, q[0][1])], self._hood_dir(P, am), bf)
            # the respond: a flat pilaster on the wall behind the column, landing to soffit
            # (T-1896: none behind an end whose own column stands against the wall; T-3717: nor
            # behind a cluster, whose shafts stand clear against the porch's shadow)
            if (cs, cd_) != spc and (cs, cd_) not in backs and not any(abs(cs - x) < 1e-9 for x in ends) \
                    and not cx:
                box(cs - pw / 2 + 0.05, cs + pw / 2 - 0.05, yl, y0, 0.0, rsp, skip=("back", "bottom", "top"))
        cd = out - pw / 2 - 0.05
        if arches and arches.get("end_parapet_m"):   # T-1896: each arched end's low parapet
            for x in [x for side, x in (("left", min(at)), ("right", max(at))) if side in arches["faces"]]:
                d0 = bd + pw / 2 if ends else rsp
                box(x - cw, x + cw, yl, yl + arches["end_parapet_m"], d0, cd - pw / 2, skip=("bottom",))
        if arches:
            self._arch_count = self._hood_arcade(arches, P, quad, bf, bh, be, sorted(at), s0, s1, cd, cw,
                                                 bd + cw if ends else rsp, y0,
                                                 splay=(splay["side"], spc) if splay else None)

    def _hood_arcade(self, A, P, quad, bf, bh, be, at, s0, s1, cd, cw, rsp, y0, splay=None):
        """T-3210: round arches on a porch's columns (1827's, the Doane photograph). On the
        front a spandrel wall as thick as the capitals, on the columns' line from the hood's one
        end to the other and from the springing to the soffit, an arch cut in it between each
        pair of columns from capital to capital. On an end named in `faces`, the same wall
        across the end column's line from the house's wall back to the front's, its arch from
        the respond to the end column's capital. Each arch a half ellipse `rise_m` high over its
        clear span, drawn in `K` facets. Its top under the fascia and its foot on the capitals
        are not drawn; nor the end wall's face on the house's wall or on the front's."""
        K, ys, ri = 12, A["spring_m"], A["rise_m"]
        o = P(0.0, 0.0, 0.0)
        R_, Y_, N_ = (_sub(P(*e), o) for e in ((1.0, 0.0, 0.0), (0.0, 1.0, 0.0), (0.0, 0.0, 1.0)))
        n = 0

        def wall(spans, lo, hi, face, inn, out_, nf, bfc):
            """A spandrel wall from `lo` to `hi` along its run, `inn`..`out_` through it, its
            faces normal to `nf`; `face(x, y, t)` places run x, height y and depth t. Each
            span (a, b) an arch cut from it."""
            pieces, x = [], lo
            for a, b in spans:
                pieces.append(("pier", x, a))
                pieces.append(("arch", a, b))
                x = b
            pieces.append(("pier", x, hi))
            for kind, a, b in pieces:
                if b - a < 1e-6:
                    continue
                if kind == "pier":
                    for t, sg in ((out_, 1.0), (inn, -1.0)):
                        quad([face(a, ys, t), face(b, ys, t), face(b, y0, t), face(a, y0, t)], _mul(nf, sg), bfc)
                    continue
                m, hs = (a + b) / 2, (b - a) / 2
                arc = [(m - hs * math.cos(math.pi * j / K), ys + ri * math.sin(math.pi * j / K)) for j in range(K + 1)]
                for j in range(K):
                    (xa, ya_), (xb, yb_) = arc[j], arc[j + 1]
                    for t, sg in ((out_, 1.0), (inn, -1.0)):
                        quad([face(xa, ya_, t), face(xb, yb_, t), face(xb, y0, t), face(xa, y0, t)], _mul(nf, sg), bfc)
                    # the intrados, facing the arch's centre
                    xm, ym = (xa + xb) / 2, (ya_ + yb_) / 2
                    dn = _unit(_add(_mul(face(1.0, 0.0, 0.0, vec=True), (m - xm) / hs ** 2),
                                    _mul(Y_, (ys - ym) / ri ** 2)))
                    quad([face(xa, ya_, inn), face(xb, yb_, inn), face(xb, yb_, out_), face(xa, ya_, out_)], dn, bh)

        # the front: from end to end of the hood, its arches between the capitals
        spans = [(a + cw, b - cw) for a, b in zip(at, at[1:])]
        if A.get("over") is not None:   # T-3283: only the spans named, the rest left solid (paired columns)
            spans = [sp for i, sp in enumerate(spans) if i in A["over"]]
        front = lambda x, y, t, vec=False: R_ if vec else P(x, y, t)
        if "front" in A["faces"]:
            wall(spans, s0, s1, front, cd - cw, cd + cw, N_, bf)
            n += len(spans)
            # the wall's underside past the end columns, and its ends
            for a, b in ((s0, at[0] - cw), (at[-1] + cw, s1)):
                if b - a > 1e-6:
                    quad([P(a, ys, cd - cw), P(b, ys, cd - cw), P(b, ys, cd + cw), P(a, ys, cd + cw)], _mul(Y_, -1.0), bh)
            for x, sg in ((s0, -1.0), (s1, 1.0)):
                quad([P(x, ys, cd - cw), P(x, ys, cd + cw), P(x, y0, cd + cw), P(x, y0, cd - cw)], _mul(R_, sg), be)
        # the ends: across the end column's line, from the wall to the front's wall
        d1 = cd - cw if "front" in A["faces"] else cd + cw
        for side, cs in (("left", at[0]), ("right", at[-1])):
            if side not in A["faces"]:
                continue
            if splay and splay[0] == side:
                # T-1887: a splayed end's wall runs on the diagonal from its third column (C) to
                # the end column, its arch between their capitals; capped at C's back
                C = splay[1]
                lr = math.hypot(cs - C[0], cd - C[1])
                ua = ((cs - C[0]) / lr, (cd - C[1]) / lr)
                na = (-ua[1], ua[0])
                run_v = _add(_mul(R_, ua[0]), _mul(N_, ua[1]))
                nrm_v = _unit(_add(_mul(R_, na[0]), _mul(N_, na[1])))
                diag = lambda x, y, t, vec=False, C=C, ua=ua, na=na, run_v=run_v: run_v if vec else \
                    P(C[0] + ua[0] * x + na[0] * t, y, C[1] + ua[1] * x + na[1] * t)
                wall([(cw, lr - cw)], -cw, lr, diag, -cw, cw, nrm_v, be)
                quad([diag(-cw, ys, -cw), diag(-cw, ys, cw), diag(-cw, y0, cw), diag(-cw, y0, -cw)], _mul(run_v, -1.0), be)
                quad([diag(-cw, ys, -cw), diag(0.0, ys, -cw), diag(0.0, ys, cw), diag(-cw, ys, cw)], _mul(Y_, -1.0), bh)
                n += 1
                continue
            end = lambda x, y, t, vec=False, cs=cs: N_ if vec else P(cs + t, y, x)
            wall([(rsp, cd - cw)], 0.0, d1, end, -cw, cw, R_, be)
            n += 1
            if "front" not in A["faces"]:
                quad([P(cs - cw, ys, d1), P(cs + cw, ys, d1), P(cs + cw, y0, d1), P(cs - cw, y0, d1)], N_, bf)
        return n

    @staticmethod
    def _hood_dir(P, a):
        """The outward unit normal of a column face at angle `a` in the hood's (s, d) plane."""
        o, e, n = P(0.0, 0.0, 0.0), P(1.0, 0.0, 0.0), P(0.0, 0.0, 1.0)
        R_ = tuple(x - y for x, y in zip(e, o))
        N_ = tuple(x - y for x, y in zip(n, o))
        return _unit(_add(_mul(R_, math.cos(a)), _mul(N_, math.sin(a))))

    # -- k01.roof.hip, built from the K05 roof-construction kit (T-2302) -------------
    def roof(self):
        """The roof as ONE closed solid (K05, T-2302). The hip, the street dormer and the
        chimney stacks are each a closed element from `k05_roofs`, joined by the kit's
        boolean union, and the dormer's sash recess is cut out of the result, so every
        valley, cheek, stack and reveal is cut where its surfaces really meet: no plane
        crosses another, nothing floats and no face is drawn twice. The K04 dressing
        (caps, valley flashing, apron, step flashing) is then laid on the ROOF GRAPH read
        off that surface, not on numbers of its own."""
        if self.p.roof_form == "flat":
            return self.flat_roof()
        from . import k05_roofs as k5
        p, k = self.p, self.p.roof or {}
        kit = k5.load()
        D, W, E, o = p.depth_m, p.width_m, p.eave_m, p.eave_overhang_m
        tp = math.tan(math.radians(p.roof_pitch_deg))
        f = kit["parts"]["eave"]["fascia_depth_m"]
        m = p.mansard
        # T-2370: a mansard's eave is its cornice, the fascia's top on the wall head; a
        # hip's eave drops by the overhang's run down the slope
        ye = E if m else E - o * tp
        yf = ye - f
        yr = p.ridge_m
        gb = p.gable                          # T-2459: a ridge along the front, parapets each side
        conf = p.worst_conf("footprint", "roof_form", "roof_pitch_deg", "eave_overhang_m", "roof_covering",
                            *(("mansard",) if m else ()), *(("gable_roof",) if gb else ()))
        seed = self.instance("k01.roof.mansard" if m else "k01.roof.gable" if gb else "k01.roof.hip", "roof",
                             {"pitch_deg": p.roof_pitch_deg, "eave_overhang_m": o,
                              **({"variant": m["variant"], "lower_pitch_deg": m["lower_pitch_deg"],
                                  "lower_rise_m": m["lower_rise_m"], "curb_datum_m": m["curb_m"]} if m else {}),
                              **({"short_end": {"wall": m["short_end"]["wall"],
                                                "width_m": m["short_end"]["width_m"]}}
                                 if (m or {}).get("short_end") else {}),
                              **({"side_parapet": {"wall": m["side_parapet"]["wall"],
                                                   "top_m": m["side_parapet"]["top_m"]}}
                                 if (m or {}).get("side_parapet") else {}),
                              **({"ridge_back_m": gb["ridge_back_m"], "back_pitch_deg": gb["back_pitch_deg"],
                                  "parapets": {k_: e["style"] for k_, e in gb["ends"].items()},
                                  "parapet_top_m": round(yr + gb["top_above_ridge_m"], 4),
                                  **({"rear_fall": gb["rear_fall"]} if gb.get("rear_fall") else {})} if gb else {}),
                              "eave_datum_m": E, "ridge_datum_m": yr, "construction": "k05",
                              "fascia_depth_m": f, "chimneys": len(p.chimneys),
                              **({"covering": k["covering"], "flashing": k["flashing"]} if k else {}),
                              **({"gutter_diameter_m": p.rainwater["gutter_diameter_m"], "gutter_fall": p.rainwater["fall"],
                                  "downpipes": len(p.rainwater["downpipes"]),
                                  "pipe_diameter_m": p.rainwater["pipe_diameter_m"]} if p.rainwater else {})},
                             {"eave": (0.0, E, 0.0), "ridge": (W / 2, yr, -W / 2)})
        # the elements: the hip over the wall line, a body under it (the walls' tops,
        # so the soffit is a ring and not a lid; never emitted), the dormer, the stacks
        if m:   # T-2370: K05's mansard ring stack, the lower faces curved to the curb
            # T-3186: a canted corner cuts every ring on its face's line, out to the fascia
            cut = ((lambda ring, out: k01_frontage_params.cant_ring(ring, p.cant_corner, D, W, out)),
                   o + p.cant_corner["cut_m"] / (2.0 - math.sqrt(2.0))) if p.cant_corner else None
            # T-3384: run on past a wall carried up through it, so no hip reaches that wall
            mz0, mz1 = k01_mansard_walled.extend(p, -W, 0.0) if m.get("walled_ends") else (-W, 0.0)
            if m.get("short_end"):   # T-3713: the ring stopped short of the north wall (2115's)
                mz0 = -W + m["short_end"]["width_m"]
            hip, hs, _ = k5.mansard_element(0.0, D, mz0, mz1, E, m["lower_pitch_deg"], p.roof_pitch_deg,
                                            m["lower_rise_m"], m["bulge"], m["segments"], m["profile"], o, f,
                                            cut=cut, x1_run=m.get("street_run_m"),   # T-1890: a leaned street face
                                            x1_knee=m.get("street_knee_m"))
        elif gb:   # T-2459: the parapets first, so the union keeps their faces on the walls' planes
            from . import k01_gable_roof
            solids, hs, _, self.gable_roof = k01_gable_roof.elements(p, k5, E, o, f)
        elif p.hip_deck:   # T-3241: the hip cut off level at its railed deck
            from . import k01_hip_deck
            hip, hs = k01_hip_deck.hip(k5, 0.0, D, -W, 0.0, E, tp, o, f, p.hip_deck)
        elif (p.round_corner or {}).get("to_eave"):   # T-3314: the eave swept round the round
            hip, hs = self.round_hip(k5, D, W, E, tp, o, f)
        else:
            hip, hs = k5.hip_element(0.0, D, -W, 0.0, E, tp, o, f)
        if not gb:
            solids = [hip, k5.body_box(0.0, D, -W, 0.0, hs - 1.0, hs)]
        if (p.shaped_gable or {}).get("flush"):   # T-3716: the hip's eave stopped behind a flush gable
            from . import k01_shaped_gable
            solids[0] = k01_shaped_gable.flush_cut(k5, p, ye, solids[0])
        if m:
            # T-3713: a rear wing roofed with the house's mansard (2115's rear range): the same
            # ring stack over the wing's wall line, run on into the main body past the main rear
            # face's foot so its own end lies inside the main roof, and joined into it, so a
            # side face flush with the main one is one plane from the street to the wing's rear
            for w in p.rear_wings:
                if w["roof"]["kind"] != "mansard":
                    continue
                u0, _, wv0, wv1 = w["rect"]
                into = min(D / 2, m["lower_rise_m"] + o + 1.0)
                wing, _, _ = k5.mansard_element(u0, into, -wv1, -wv0, E, m["lower_pitch_deg"], p.roof_pitch_deg,
                                                m["lower_rise_m"], m["bulge"], m["segments"], m["profile"], o, f)
                solids += [wing, k5.body_box(u0, 0.0, -wv1, -wv0, hs - 1.0, hs)]
        if (m or {}).get("short_end"):   # T-3713: the strip beyond it under the eave's box, decked flat
            from . import k01_mansard_short
            solids.append(k01_mansard_short.deck(k5, m["short_end"], D, W, E, yf, o))
        if (p.shaped_gable or {}).get("roof_to_gable"):   # T-3715: the ridge run on to the gable
            from . import k01_shaped_gable
            solids.append(k01_shaped_gable.roof_to_gable(k5, p, E, ye, tp, o, f, hs))
        if (p.round_corner or {}).get("to_eave"):   # T-3314: the walls' tops under it on the round
            ring = self.round_ring(k5.inset_rect(0.0, D, -W, 0.0, 0.0), 0.0)
            solids[1] = k5.ring_stack([(hs - 1.0, ring), (hs, ring)], ["wall"], "base", top_role="hidden")
        if p.cant_corner:   # T-3186: and the walls' tops under it cut on the face's own line
            ring = k01_frontage_params.cant_ring(k5.inset_rect(0.0, D, -W, 0.0, 0.0), p.cant_corner, D, W, 0.0)
            solids[1] = k5.ring_stack([(hs - 1.0, ring), (hs, ring)], ["wall"], "base", top_role="hidden")
        spp = (m or {}).get("side_parapet")
        if spp:
            # T-3061: a side wall carried up past the curb as a coped parapet, joined FIRST so
            # the union keeps its faces on the wall's plane; its front end stops just behind
            # the street wall's, as a gable roof's parapets do (k01_gable_roof.FRONT_SET_M)
            from .k01_gable_roof import FRONT_SET_M
            tw, slab = spp["thickness_m"], spp["top_m"] - spp["coping_m"]
            c0, c1 = (-tw, 0.0) if spp["wall"] == "south" else (-W, -W + tw)
            solids = k5.parapet_element({}, [(0.0, slab), (D - FRONT_SET_M, slab)], (c0, c1), "z", tw, hs,
                                        spp["coping_m"], spp["drip_m"], 0.0, 0.0) + solids
        straight_cut = []
        if (m or {}).get("walled_ends"):   # T-3384: the walls carried up through the roof, and their cutters
            more, straight_cut = k01_mansard_walled.elements(p, k5, hs)
            solids = more + solids
        if (m or {}).get("straight"):   # T-2995: the straight walls' parapets, and their cutters
            from . import k01_mansard_straight
            more, straight_cut, _ = k01_mansard_straight.elements(p, k5, hs)
            solids = more + solids
        cr = (m or {}).get("crown")
        if cr and cr.get("form") == "hip":   # T-2465: a crown hipped to its own ridge
            crown, _, _ = k5.hip_crown_element(cr["x0"], cr["x1"], cr["z0"], cr["z1"], cr.get("eave_m", E), cr["pitch_deg"],
                                               cr["end_pitch_deg"], cr["overhang_m"], f,
                                               side_inset=cr.get("side_inset_m", 0.0),
                                               back_deg=cr.get("back_pitch_deg"))
            solids.append(crown)
        elif cr:  # T-2404: the pavilion's crown, a taller mansard joined into the main one
            # T-3283: a crown over the front's stretch onto a canted corner is cut on its line too
            co = cr["overhang_m"]
            ccut = ((lambda ring, out: k01_frontage_params.cant_ring(ring, p.cant_corner, D, W, out)),
                    co + p.cant_corner["cut_m"] / (2.0 - math.sqrt(2.0)),
                    k01_frontage_params.cant_end_inset(p.cant_corner, D, W, cr["x0"] - co, cr["z0"] - co,
                                                       cr["z1"] + co, co)) if cr.get("cant") else None
            crown, _, _ = k5.mansard_element(cr["x0"], cr["x1"], cr["z0"], cr["z1"], E, cr["lower_pitch_deg"],
                                             p.roof_pitch_deg, cr["lower_rise_m"], cr["bulge"], m["segments"],
                                             m["profile"], cr["overhang_m"], f, cut=ccut)
            solids.append(crown)
        recess, recesses = None, []
        self.round_dormers = []
        if cr and cr.get("dormer"):
            g = self.crown_dormer_body(cr, E, f)
            solids.append(g["body"])
            recesses += g["recesses"]
        if cr and cr.get("dormers"):   # T-3283: a front crown's own dormers, on its faces
            for g in self.front_crown_dormer_bodies(cr, E):
                solids.append(g["body"])
                solids += g.get("hood", [])
                recesses += g["recesses"]
        if m and m.get("dormers"):   # T-2411: the main mansard's lower-face dormers
            for g in self.mansard_dormer_bodies(m, E):
                solids.append(g["body"])
                solids += g.get("hood", [])   # T-3000: a hooded dormer's shelf and hood
                if g.get("roof"):   # T-1890: a flat-capped wall dormer's cap
                    solids.append(g["roof"])
                recesses += g["recesses"]
        if p.slope_dormers:   # T-2866: dormers on the hip's side slopes
            for g in self.slope_dormer_bodies(E, tp):
                solids += [g["body"], g["roof"]] if g["roof"] else [g["body"]]
                recesses += g["recesses"]
        d = p.dormer
        if d:
            dp = kit["parts"]["dormer"]
            dt = math.tan(math.radians(d["pitch_deg"]))
            wd, sb, hf = d["width_m"], d["face_setback_m"], d["face_height_m"]
            xf = D - sb                       # the face, on the street hip
            ys = E + sb * tp                  # its foot, where it leaves the covering
            yde = ys + hf                     # the dormer's eave, at its wall line
            zc = -d.get("v_m", W / 2)        # T-2428: a wall gable may stand off the front's centre
            back = D - (yde + wd / 2 * dt - E) / tp - 0.5   # behind where its ridge dies
            g, dhs, dhe, dry = k5.gable_element(back, xf, zc - wd / 2, zc + wd / 2, yde, dt, dp["overhang_m"],
                                                d["verge_m"], dp["fascia_depth_m"], hs, "x", verge_ends=("hi",),
                                                wall_role="cheek", end_role="dormer_face",
                                                body_end_role="dormer_face")
            solids += g
            self.dormer_geom = {"xf": xf, "ys": ys, "yde": yde, "dhs": dhs, "dhe": dhe, "ridge": dry,
                                "zs": zc + wd / 2, "zn": zc - wd / 2, "dt": dt, "overhang": dp["overhang_m"],
                                "back": back}
            if d.get("wall_gable"):
                # T-2428: a wall gable's lights, cut to K06's own head, and its pediment panel
                from . import k01_wall_gable
                recesses += k01_wall_gable.cutters(self, k5, k5.frame("x"), xf, ys, zc)
            else:
                sw, ss, sh = d["sash"]["width_m"], d["sash"]["sill_m"], d["sash"]["height_m"]
                P = k5.frame("z")
                # the recess is K06's reveal, cut to K06's depth: its back is where the K06
                # frame, sashes and dark room stand (`window`, never emitted; dormer_sash)
                from types import SimpleNamespace
                rev = self.kit_reveal(SimpleNamespace(component="k01.opening.sash_flat", width_m=sw, height_m=sh))
                # T-3280: a broad dormer's row of lights, one recess each (`sash.at_m`)
                at = d["sash"].get("at_m", [0.0])
                cuts = [k5.extrude([(xf - rev, ys + ss), (xf + 0.05, ys + ss),
                                    (xf + 0.05, ys + ss + sh), (xf - rev, ys + ss + sh)],
                                   zc + a - sw / 2, zc + a + sw / 2, P,
                                   lambda i, p_, q_: "window" if i == 3 else "reveal", "reveal", "reveal")
                        for a in at]
                recess = cuts[0]
                recesses += cuts[1:]
            # T-3301: the further street dormers (1919's one-light dormer), each built as the
            # first: its K05 gable joined into the hip, a K06 reveal cut for each light
            self.also_dormer_geoms = []
            for e in d.get("also", ()):
                wd, sb, hf = e["width_m"], e["face_setback_m"], e["face_height_m"]
                dt = math.tan(math.radians(e["pitch_deg"]))
                xf, ys = D - sb, E + sb * tp
                yde, zc = ys + hf, -e["v_m"]
                back = D - (yde + wd / 2 * dt - E) / tp - 0.5
                g, dhs, dhe, dry = k5.gable_element(back, xf, zc - wd / 2, zc + wd / 2, yde, dt, dp["overhang_m"],
                                                    e["verge_m"], dp["fascia_depth_m"], hs, "x", verge_ends=("hi",),
                                                    wall_role="cheek", end_role="dormer_face",
                                                    body_end_role="dormer_face")
                solids += g
                self.also_dormer_geoms.append({"xf": xf, "ys": ys, "yde": yde, "dhs": dhs, "dhe": dhe, "ridge": dry,
                                               "zs": zc + wd / 2, "zn": zc - wd / 2, "dt": dt,
                                               "overhang": dp["overhang_m"], "back": back})
                sw, ss, sh = e["sash"]["width_m"], e["sash"]["sill_m"], e["sash"]["height_m"]
                recesses += [k5.extrude([(xf - rev, ys + ss), (xf + 0.05, ys + ss),
                                         (xf + 0.05, ys + ss + sh), (xf - rev, ys + ss + sh)],
                                        zc + a - sw / 2, zc + a + sw / 2, P,
                                        lambda i, p_, q_: "window" if i == 3 else "reveal", "reveal", "reveal")
                             for a in e["sash"]["at_m"]]
        for b in p.bays:
            sd = b.get("saddle")
            if not sd:
                continue
            # T-3882: a round tower's saddle (1919's): the main roof carried up to the tower's
            # back, a K05 gable whose ridge runs in from the wall plane at the tower's wall top,
            # its slopes falling across the tower's chord to the eave datum on the wall line,
            # run in until its ridge is buried in the hip's slope; its end stands just past the
            # wall plane, inside the tower's ring, behind the tower's own back over the eave
            if m or gb or p.hip_deck or p.roof_form != "hip":
                raise ValueError(f"{b['id']}: a tower's saddle is carried up out of a plain hip")
            south = b["wall"] == "k01.wall.side.south"
            sc, h = (b["s_m"], sd["half_m"]) if south else (D - b["s_m"], sd["half_m"])
            st_ = (sd["ridge_m"] - E) / h
            L = (sd["ridge_m"] - E) / tp + 0.3
            if L > W / 2 - 0.1:
                raise ValueError(f"{b['id']}: its saddle's ridge ({sd['ridge_m']} m) is not buried short of the "
                                 f"hip's ridge")
            z0, z1 = (-L, SADDLE_PAST_M) if south else (-W - SADDLE_PAST_M, -W + L)
            if b["variant"]["plan"]["centre_proud_m"] < SADDLE_PAST_M:
                raise ValueError(f"{b['id']}: its saddle's end stands inside the tower's ring, its centre "
                                 f"{SADDLE_PAST_M} m or more out of the wall")
            g, _, _, _ = k5.gable_element(z0, z1, sc - h, sc + h, E, st_, 0.0, 0.0, f, hs - 1.0, "z",
                                          verge_ends=(), end_role="wall", body_end_role="wall")
            solids += g
        if p.rear_section:   # T-2820: the rear section's attic, its end parapets and dormers
            from . import k01_rear_section
            more, cut = k01_rear_section.elements(self, k5, f)
            solids += more
            recesses += cut
        if p.gable and any(e.get("lights") for e in p.gable["ends"].values()):
            # T-3730: a light in an end parapet (2130's south gable), cut to K06's reveal
            from . import k01_gable_lights
            recesses += k01_gable_lights.cutters(self, k5)
        if p.shaped_gable:   # T-2543: the front carried up as a shaped gable, joined like a stack
            from . import k01_shaped_gable
            solids.append(k01_shaped_gable.element(self, k5, ye))
            recesses += k01_shaped_gable.cutters(self, k5)
            if p.shaped_gable.get("run_on"):   # T-3365: the corner cut down to the run-on
                more, cut = k01_shaped_gable.run_on_solids(self, k5)
                solids += more
                recesses += cut
        # T-2302's plain stacks, for a record that names no K15 variant (1612 Goodman)
        self.stone_stack_boxes = []
        plain_stacks = []
        for c in p.chimneys:
            if "k15" in c or "k15_head" in c or c.get("wall_end"):   # T-3384: a walled end's are its own
                continue
            sx, sz = c["plan_m"]
            u, z = c["u_m"], -c["v_m"]
            top = c["top_m"]
            P = k5.frame("z")
            cp, cd = c["cap_proud_m"], c["cap_depth_m"]
            # the stack stops inside its cap, so the two never share a face; one on a
            # mansard's cornice (T-2406) rises from the cornice's top, not under the soffit
            y0 = hs - 0.5 if c.get("base_m") is None else c["base_m"]
            if c.get("head"):   # T-3109: the dressed base, collar, latticed stage and cap
                more = self.dressed_stack(k5, c, y0)
                solids += more
                plain_stacks += more
                continue
            solids.append(k5.extrude([(u - sx / 2, y0), (u + sx / 2, y0), (u + sx / 2, top - cd / 2),
                                      (u - sx / 2, top - cd / 2)], z - sz / 2, z + sz / 2, P,
                                     lambda i, p_, q_: "chimney" if i != 2 else "hidden", "chimney", "chimney"))
            if c.get("stone"):   # T-3003: its shaft in the walls' stone (_emit_shell reads the box)
                self.stone_stack_boxes.append((u - sx / 2 - 1e-3, u + sx / 2 + 1e-3, z - sz / 2 - 1e-3, z + sz / 2 + 1e-3))
            if c.get("on_step"):
                # T-1881: a step's stack stands in front of the house's rear wall, so a tail
                # runs from its inner face back through the wall line to join the house's roof,
                # low enough (1 m over the soffit) to stay inside the step's own mansard; its
                # faces are the shaft's, buried in the step's roof as the shaft's foot is
                solids.append(k5.extrude([(u + sx / 2 - 0.05, y0), (0.3, y0), (0.3, hs + 1.0),
                                          (u + sx / 2 - 0.05, hs + 1.0)], z - sz / 2 + 0.05, z + sz / 2 - 0.05, P,
                                         "chimney", "chimney", "chimney"))
            solids.append(k5.extrude([(u - sx / 2 - cp, top - cd), (u + sx / 2 + cp, top - cd),
                                      (u + sx / 2 + cp, top), (u - sx / 2 - cp, top)],
                                     z - sz / 2 - cp, z + sz / 2 + cp, P, "coping", "coping", "coping"))
            plain_stacks += solids[-3:] if c.get("on_step") else solids[-2:]
        polys = k5.union_all(k5._snap(solids))
        # T-2313: each stack from the K15 kit, built in this roof as the kit builds its
        # specimen's (k15_chimneys.build_variant): its parts joined and its flues cut on
        # their own, then joined to the roof, so the shaft is cut where it passes through
        # the slate, the flashing where it lies on it and the cricket where it meets it
        self.stacks = []
        joined = []   # T-3562: every K15 stack as joined, for a cut that must leave them standing
        k15s = [c for c in p.chimneys if "k15" in c]
        if k15s:
            from . import k15_chimneys as k15
            data = k15.load()

            def cover(x, z):   # the hip's covering over a plan point (x = u, z = -v)
                return E + tp * max(0.0, min(x, D - x, -z, W + z))
            for c in k15s:
                s = dict(c["k15"], x=c["u_m"], z=-c["v_m"])
                parts, meta = k15.stack_solids(s, k15.Frame(s, cover), data, tp)
                parts = {key: (k5._snap(x) if isinstance(x, list) else x) for key, x in parts.items()}
                joined.append(k15.join_stack(parts))
                polys = k5.union(polys, joined[-1])
                self.stacks.append(dict(meta, id=c["id"], centre=[c["u_m"], c["v_m"]]))
        # T-2466: a mansard's plain stack with the K15 kit's head (its sunk panels, corbelled
        # courses and cap), built by the kit with its flashing off, since the kit's flashing
        # reads one slope and a mansard stack stands on a cornice or a steep face. Its shaft
        # rises from where the plain stack's did, and the covering it measures its panels and
        # sooted band from is the highest under it (k01_frontage_params.mansard_cover)
        heads = [c for c in p.chimneys if "k15_head" in c]
        if heads:
            from . import k15_chimneys as k15
            data = k15.load()
            for c in heads:
                s = dict(c["k15_head"], x=c["u_m"], z=-c["v_m"])
                y0 = hs - 0.5 if c.get("base_m") is None else c["base_m"]
                parts, _ = k15.stack_solids(s, k15.Frame(s, lambda x, z, h=c["cover_high_m"]: h), data, tp,
                                            bottom=y0, flashing=False)
                parts = {key: (k5._snap(x) if isinstance(x, list) else x) for key, x in parts.items()}
                joined.append(k15.join_stack(parts))
                polys = k5.union(polys, joined[-1])
        recesses += self.through_eave_cutters(k5, yf)
        recesses += straight_cut
        recesses += self.shallow_bay_cutters(k5, yf)
        for rc in ([recess] if recess is not None else []) + recesses:
            polys = k5.subtract(polys, k5._snap([rc])[0])
        if self.cheek_cuts:   # T-3562: the main mansard cut away beside a raked cheek, its stacks kept
            for rc in self.cheek_cuts:
                polys = k5.subtract(polys, k5._snap([rc])[0])
            for st in plain_stacks:
                polys = k5.union(polys, k5._snap([st])[0])
            for j in joined:
                polys = k5.union(polys, j)
        if p.front_pier:   # T-3112: the eave cut back over the pier and its weathering joined
            cut, hood = self.pier_roof(k5, yf)
            polys = k5.union(k5.subtract(polys, cut), k5._snap([hood])[0])
            # a stack standing in the cut (1811's at u 1.0, v 0.9) is the stack's, not the slope's
            for st in plain_stacks:
                polys = k5.union(polys, k5._snap([st])[0])
        pts, tris = _weld_shell(*k5.close(polys))
        self.roof_shell = (pts, tris)
        # the graph reads a stack's every part as `chimney`, which K05 already classes as
        # an abutment: the K15 flashing and cricket ARE what dresses the covering there
        dressed = any(c.get("head") for c in p.chimneys)
        self.roof_graph = k5.graph(pts, tris if not (k15s or heads or dressed) else
                                   [t[:3] + (("chimney" if t[3] in self.STACK else t[3]),) + t[4:] for t in tris],
                                   kit)
        self._emit_shell(*self.k14_roof_rows(pts, tris), seed, conf)   # T-2359: the plume's rows
        if d:
            self.dormer_sash(seed)
            for e, g in zip(d.get("also", ()), getattr(self, "also_dormer_geoms", ())):   # T-3301
                self.dormer_sash(seed, e, g)
            if d.get("coping"):   # T-3301: each street dormer's stone-coped gable
                from . import k01_dormer_coping
                for e, g in [(d, self.dormer_geom)] + list(zip(d.get("also", ()), self.also_dormer_geoms)):
                    k01_dormer_coping.dress(self, e, g, seed)
        if p.shaped_gable:
            from . import k01_shaped_gable
            k01_shaped_gable.dress(self, seed)
        if p.gable and any(e.get("lights") for e in p.gable["ends"].values()):
            from . import k01_gable_lights   # T-3730: the end parapet's lights, K06 in their recesses
            k01_gable_lights.dress(self)
        for g in self.round_dormers:
            self.round_dormer_sash(g, conf)
            if g["d"].get("dress"):   # T-3307: its pediment's cornices, its pilasters
                k10_frontage.dress_lower_dormer(self, g, max(conf, p.conf("mansard")))
        if (m or {}).get("short_end"):   # T-3713: and its railing
            from . import k01_mansard_short
            k01_mansard_short.balustrade(self, m["short_end"], D, W, E, o, seed, conf)
        if k:
            self.dress(pts, tris, seed, conf)
        if p.rainwater:
            self.rainwater(ye, yf, seed)
        return yf

    def pier_roof(self, k5, yf):
        """T-3112: over the pier (`front_pier`) the roof is cut down to the weathering's slope
        across the pier's width and the side eave beside it, from in front of the street eave
        back to where the slope has risen out of the roof (the cut's end face, in the pier's
        side of the bay, is slate, as a dormer's cheek); and the weathering itself is joined:
        a slated wedge from the cap's top to that slope, out over the cap's front and side,
        back to where the slope stands over the soffit, its front a fascia's lip, its back
        returned under the side eave. K05's frame: (u, y, -v)."""
        p, fp = self.p, self.p.front_pier
        D, to, cp = p.depth_m, fp["to_m"], fp["cap_proud_m"]
        L, yt = self.pier_slope(), fp["cap_m"][1]
        tp = math.tan(math.radians(fp["weathering_pitch_deg"]))
        P = k5.frame("z")
        top = p.ridge_m + 10.0
        u_far = D + cp - (top - yt) / tp
        y0 = yt + self.PIER_LIP_M - 0.002
        cut = k5.extrude([(u_far, top), (D + cp, y0), (D + 3.0, y0), (D + 3.0, top)], -to - 6.0, 3.0, P,
                         k5.by_edge("hidden", "covering", "hidden"), "cheek", "hidden")
        # T-1890 (2026-11-09): its south side no longer a sheer cheek along the pier's inner edge.
        # That cheek stood 3 m high at the front and ran 3.4 m back along the north eave, which
        # read from the north-west as a slot cut into the hip (the owner's phone shot); no
        # picture shows the roof from the north. The face (slated, as the cheek was) now runs on
        # a diagonal from the pier's inner corner on the weathering (A) to PIER_HIP_BACK_M behind
        # where the weathering's slope meets the north eave (B), leaning PIER_HIP_DEG, so the cut
        # is widest over the pier and dies out at the eave; from the street (the plate and both
        # photographs) the pier keeps its sky
        A = (D + cp, y0, -to)
        uB = D + cp - (p.eave_m - y0) / tp - self.PIER_HIP_BACK_M
        B = (uB, y0 + (D + cp - uB) * tp, 0.0)
        C = (D + cp, y0 + 1.0, -to - 1.0 / math.tan(math.radians(self.PIER_HIP_DEG)))
        sub = lambda a, b: tuple(x - y for x, y in zip(a, b))
        crs = lambda a, b: (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
        unit = lambda a: tuple(x / math.sqrt(math.fsum(y * y for y in a)) for x in a)
        n = unit(crs(sub(B, A), sub(C, A)))
        if n[1] < 0.0:
            n = tuple(-x for x in n)
        e1 = unit(sub(B, A))
        e2 = crs(n, e1)
        F = lambda a, b, c: tuple(A[j] + a * e2[j] + b * n[j] + c * e1[j] for j in range(3))
        keep = k5.extrude([(-60.0, -60.0), (60.0, -60.0), (60.0, 0.0), (-60.0, 0.0)], -60.0, 60.0, F,
                          lambda i, q0, q1: "cheek" if abs(q0[1]) < 1e-9 and abs(q1[1]) < 1e-9 else "hidden",
                          "hidden", "hidden")
        cut = k5.subtract(k5._snap([cut])[0], k5._snap([keep])[0])
        back = D + cp - (yf + 0.05 - yt - self.PIER_LIP_M) / tp
        hood = k5.extrude([(D + cp, yt), (back, yt), (back, L(back)), (D + cp, yt + self.PIER_LIP_M)],
                          -to, cp, P, lambda i, a, b: (("fascia" if a[0] > back + 1e-6 else "return")
                                                       if abs(a[0] - b[0]) < 1e-9 else
                                                       "covering" if a[0] > b[0] else "soffit"), "cheek", "cheek")
        # beside the weathering the side eave box, which stands out past it, stops square where
        # the slope has risen over its fascia, its end closed in the eave's trim
        he = p.eave_m - p.eave_overhang_m * math.tan(math.radians(p.roof_pitch_deg))
        u_e = D + cp - (he + 0.05 - yt - self.PIER_LIP_M) / tp
        side = k5.extrude([(u_e, yt), (D + 3.0, yt), (D + 3.0, top), (u_e, top)], cp, 3.0, P,
                          lambda i, a, b: "return" if abs(a[0] - u_e) < 1e-9 and abs(b[0] - u_e) < 1e-9 else "hidden",
                          "return", "hidden")
        return k5.union(cut, k5._snap([side])[0]), hood

    THROUGH_EAVE_INSET_M = 0.05   # T-2778: the eave runs this far into the oriel's walls

    def through_eave_plan(self, b, inset):
        """T-2778: an oriel's plan on the street front, every run's line moved `inset` in
        and its back `inset` / 25 off the wall plane, as (s along the front, out) points."""
        pts = [tuple(map(float, q)) for q in b["variant"]["plan"]["points"]]
        lines = []
        for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
            L = math.hypot(x1 - x0, z1 - z0)
            e = ((x1 - x0) / L, (z1 - z0) / L)
            n = (e[1], -e[0])                   # the run's inward side (the plan runs left to right)
            lines.append(((x0 + n[0] * inset, z0 + n[1] * inset), e))
        lines = [((-1.0, inset / 25), (1.0, 0.0))] + lines + [((1.0, inset / 25), (-1.0, 0.0))]
        out = []
        for (a1, e1), (a2, e2) in zip(lines, lines[1:]):
            den = e1[0] * e2[1] - e1[1] * e2[0]
            t = ((a2[0] - a1[0]) * e2[1] - (a2[1] - a1[1]) * e2[0]) / den
            out.append((b["s_m"] + a1[0] + t * e1[0], a1[1] + t * e1[1]))
        return out

    def through_eave_cutters(self, k5, yf):
        """T-2778: where an oriel is carried up through the eave (k01_frontage_params._bays,
        `through_eave`), the hip's eave, soffit and the covering's lip in front of the wall
        are cut away inside its plan, its runs moved THROUGH_EAVE_INSET_M in, so the eave
        dies into its cants and runs on a few centimetres inside their walls. The cut faces
        are walls (never emitted): the oriel's own walls stand in front of them."""
        out = []
        for b in self.p.bays:
            if not b.get("through_eave"):
                continue
            # T-2542: or a gable's (1811's): its street eave box is the hip's, out `o` past the
            # wall from the same soffit, so the same prism cuts it
            if b["wall"] != "k01.wall.street_front" or self.p.mansard or self.p.roof_form not in ("hip", "gable"):
                raise ValueError(f"{b['id']}: an oriel is carried through a hip's or a gable's eave on the street front")
            D = self.p.depth_m
            plan = [(D + z, s) for s, z in self.through_eave_plan(b, self.THROUGH_EAVE_INSET_M)]
            # (a, b) = (u, s): K05's world is (u, y, -s); the prism stands from under the soffit
            # to over the covering's lip, which is all the hip has in front of the wall
            out.append(k5.extrude(plan, yf - 0.5, self.p.eave_m + 1.0, lambda a, b_, c: (a, c, -b_),
                                  "wall", "wall", "wall"))
        return out

    # T-1890: the walls a shallow pavilion may be carried up past a mansard's eave on, each with
    # the plan point (u, v) that stands `n` out of the wall's plane at `s` along it
    SHALLOW_WALLS = {"k01.wall.street_front": lambda D, W, n, s: (D + n, s),
                     "k01.wall.side.north": lambda D, W, n, s: (D - s, W + n),
                     "k01.wall.side.south": lambda D, W, n, s: (s, -n)}

    def shallow_bays(self):
        """T-3047: the street front's shallow pavilions carried up past a mansard's eave, each as
        (bay, s0, s1, proud, behind): its cheeks along the front, how far it stands proud, and
        how far behind the wall plane its windows' recesses reach (with 0.05 m to spare).
        T-1890: or a side wall's (1801's wall gable at its south wall's rear corner, HABS
        photograph 1), its cheeks along that wall."""
        from . import k08_bays as K8
        out = []
        for b in self.p.bays:
            v = b["variant"]
            # T-3001: a shallow pavilion on a rear wing's wall (1801's gabled section) stands
            # clear of the main roof, so there is nothing of the mansard's to cut for it
            if not v.get("shallow") or b.get("wing"):
                continue
            top = math.fsum(float(st["height_m"]) for st in v["storeys"])
            if b["wall"] not in self.SHALLOW_WALLS or not self.p.mansard or top <= self.p.eave_m + 1e-6:
                raise ValueError(f"{b['id']}: a shallow pavilion stands on the street front or a side wall, "
                                 f"carried up past a mansard's eave")
            if b["wall"] != "k01.wall.street_front" and (k01_frontage_params.chamfer_of(b) is not None
                                                         or self.p.cant_corner):
                raise ValueError(f"{b['id']}: a shallow pavilion on a side wall is square, on a house "
                                 f"with no cant corner")
            if b.get("cornice_across"):
                # T-1890: the main cornice carried on across its face, under its lights (1801's
                # wall gable, HABS photograph 1): no light of it may stand in the cornice's way
                base = 0.0
                for st in v["storeys"]:
                    for w in st.get("windows") or ():
                        lo = base + float(w["sill_m"])
                        if lo < self.p.eave_m + 0.05 and lo + float(w["clear_height_m"]) > self.p.eave_m - 1.0:
                            raise ValueError(f"{b['id']}: a light from {lo:.3f} m meets the cornice carried "
                                             f"across it under the eave at {self.p.eave_m} m")
                    base += float(st["height_m"])
            proud = max(float(q[1]) for q in v["plan"]["points"])
            behind = K8.part(v, K8.load(), "recess")["depth_m"] - proud + 0.05
            out.append((b, b["span_m"][0], b["span_m"][1], proud, behind))
        return out

    @staticmethod
    def raked_cheeks(b):
        """T-3562: a bay whose top storey has RAKED cheeks (1815's pavilion attic, k08_bays._cheeks):
        (their width, the height of their shoulders' tops), or None. Over that height the wall
        stands only between them, so the roof is cut and the bay's back closed there alone."""
        v = b["variant"]
        ch = v["storeys"][-1].get("cheeks") or {}
        if not ch.get("raked"):
            return None
        y = 0.0 if v.get("base", "grade") == "grade" else float(v["base"])
        for st in v["storeys"][:-1]:   # left to right, as K08 lays its levels (T-2363)
            y += float(st["height_m"])
        return float(ch["width_m"]), y + float(ch["shoulder"]["height_m"])

    def shallow_bay_cutters(self, k5, yf):
        """T-3047: in front of a shallow pavilion the mansard's eave box, gutter and covering's
        foot would stand out past its face, and its windows' recesses run back into the steep
        lower face: cut them away. Inside it, and behind the wall plane as deep as its recesses
        reach, they are cut on hidden faces (its walls and its back, closed on the plane, stand
        in front of them); in front of its face the eave box stops square at its cheek and, past
        a corner it is flush with, at its face, each end closed in the eave's trim (`return`)."""
        from . import k08_bays as K8
        out = []
        D, P = self.p.depth_m, lambda a, b_, c: (a, c, -b_)
        cr = (self.p.mansard or {}).get("crown") or {}
        self.cheek_cuts = []
        cut = list(self.shallow_bays())
        if cr.get("eave_m"):   # T-3156: and a pavilion carried up an attic under a raised crown
            b = next(x for x in self.p.bays if x["id"] == cr["over_bay"])
            if not b["variant"].get("shallow"):
                proud = max(float(q[1]) for q in b["variant"]["plan"]["points"])
                cut.append((b, b["span_m"][0], b["span_m"][1], proud, 0.05))
        for b, s0, s1, proud, behind in cut:
            # T-1890: each plan point (n out of its wall's plane, s along it) to the plan's (u, v)
            on = self.SHALLOW_WALLS[b["wall"]]
            Q = lambda pts: [on(D, self.p.width_m, n, s_) for n, s_ in pts]
            # T-3156: under a crown raised over its attic the cuts stop at the crown's soffit
            top = (cr["eave_m"] - (self.p.eave_m - yf) - 0.005
                   if cr.get("eave_m") and cr["over_bay"] == b["id"] else self.p.eave_m + 10.0)
            far = s1 + 1.0 if b.get("flush_corner") == "right" else s1
            near = s0 - 1.0 if b.get("flush_corner") == "left" else s0
            # T-1890: with the cornice carried across its face the cuts start on the eave box's
            # top, so the box runs on under its lights and only the slope over it is cut
            bot, floor = (self.p.eave_m - 0.005, "return") if b.get("cornice_across") else (yf - 0.5, "wall")
            if b["wall"] == "k01.wall.street_front":   # in (u, v) as T-3047 laid them, to the bit
                inner = [(D - behind, s0 + 0.005), (D + proud + 0.005, s0 + 0.005),
                         (D + proud + 0.005, s1 - 0.005), (D - behind, s1 - 0.005)]
                if b.get("flush_corner") == "right":
                    inner[2:] = [(D + proud + 0.005, s1), (D - behind, s1)]
                if b.get("flush_corner") == "left":
                    inner[:2] = [(D - behind, s0), (D + proud + 0.005, s0)]
                outer = [(D + proud, near), (D + 2.0, near), (D + 2.0, far), (D + proud, far)]
            else:
                inner = [(-behind, s0 + 0.005), (proud + 0.005, s0 + 0.005), (proud + 0.005, s1 - 0.005),
                         (-behind, s1 - 0.005)]
                if b.get("flush_corner") == "right":
                    inner[2:] = [(proud + 0.005, s1), (-behind, s1)]
                if b.get("flush_corner") == "left":
                    inner[:2] = [(-behind, s0), (proud + 0.005, s0)]
                inner, outer = Q(inner), Q([(proud, near), (2.0, near), (2.0, far), (proud, far)])
            # T-1890: over a canted face stopped under its cornice (1801's, HABS photograph 1) the
            # house's slate comes down over the cant: from there up only the pavilion's square
            # part is cut, out to its front's end, and nothing outside the cant. Under it too: the
            # cant's own wall stands in front of the roof behind it, its light's recess is cut by
            # the ring below, and a cut behind the cant left a slot at the side wall that K01 then
            # closed with a block of stone standing over the side slope (HABS photograph 1)
            ch = k01_frontage_params.chamfer_of(b)
            ct = self.chamfer_top(b) if ch is not None else None
            if ct is not None and b["wall"] == "k01.wall.street_front":
                sq = [list(q) for q in inner]
                for q in sq:
                    if ch[0] == "right" and q[1] > s1 - ch[1]:
                        q[1] = s1 - ch[1]
                    if ch[0] == "left" and q[1] < s0 + ch[1]:
                        q[1] = s0 + ch[1]
                out.append(k5.extrude([tuple(q) for q in sq], bot, top, P, "wall", floor, "wall"))
            elif self.raked_cheeks(b) and b["wall"] == "k01.wall.street_front":
                # T-3562: over raked cheeks' shoulders the roof is cut over the stone front alone,
                # the main mansard standing on behind the slopes either side of it
                w_, y_sh = self.raked_cheeks(b)
                ys = y_sh - (self.p.eave_m - yf)
                narrow = lambda pts: [(u, min(max(s_, s0 + w_), s1 - w_)) for u, s_ in pts]
                out.append(k5.extrude(inner, bot, ys, P, "wall", floor, "wall"))
                out.append(k5.extrude(narrow(inner), ys, top, P, "wall", "wall", "wall"))
                out.append(k5.extrude(outer, bot, ys, P, "return", floor, "wall"))
                out.append(k5.extrude(narrow(outer), ys, top, P, "return", "wall", "wall"))
                # and beside a corner it is flush with, the crown's cheek runs back its whole depth
                # (its raked.back_m): the main mansard's lower faces, steeper than the
                # cheek's slope, are cut away over it to the sky, short of the crown's own cornice
                fc = b.get("flush_corner")
                if fc and cr.get("cheek_inset_m") and cr["over_bay"] == b["id"]:
                    back, c_ = D + proud - cr["depth_m"], w_ - cr["overhang_m"] - 0.01
                    sa, sb = (s0 - 1.0, s0 + c_) if fc == "left" else (s1 - c_, s1 + 1.0)
                    # (applied after the recesses: the stacks standing in it are joined again after it)
                    self.cheek_cuts.append(k5.extrude([(back, sa), (D + 2.0, sa), (D + 2.0, sb), (back, sb)], ys,
                                                      self.p.eave_m + 10.0, P, "wall", "wall", "wall"))
            else:
                out.append(k5.extrude(inner, bot, top, P, "wall", floor, "wall"))
            if not (self.raked_cheeks(b) and b["wall"] == "k01.wall.street_front" and ct is None):
                out.append(k5.extrude(outer, bot, top, P, "return", floor, "wall"))
            # T-3048: and outside a chamfered corner's canted face, back to the side wall where
            # it meets it, `behind_m` behind the front; the side's eave box stops square there
            if ch is not None:
                side, along, behind, _ = ch
                cut = ([(D + proud, s1 - along), (D + 2.0, s1 - along), (D + 2.0, s1 + 1.0), (D - behind, s1 + 1.0),
                        (D - behind, s1)] if side == "right" else
                       [(D - behind, s0 - 1.0), (D + 2.0, s0 - 1.0), (D + 2.0, s0 + along), (D + proud, s0 + along),
                        (D - behind, s0)])
                out.append(k5.extrude(cut, yf - 0.5, top if ct is None else ct, P, "return", "wall", "wall"))
                # T-1890: over a canted face stopped under its cornice, the house's slate set back
                # behind the corner (1801's, HABS photograph 1: the mansard stands back behind the
                # round bay's balcony and the pavilion's stone return runs out to it, where the
                # build's slate came down at the wall plane in front of the return). The roof is cut
                # from the cant's top to the curb on the plane through the hip's foot
                # at the eave's corner and the return's back edge, `chamfer_return` back_m [at the cant's
                # top, at the return's top] behind the wall's face, so the hip keeps its foot and the
                # stone runs back to the slate; the cut's faces are in the covering. North of the
                # return it reaches as deep as a light in the return is set, behind the stone and
                # the cross roof's slated cheek, so the light's recess is clear
                rb = b["variant"]["plan"].get("chamfer_return")
                if rb is not None:
                    if side != "right" or b["wall"] != "k01.wall.street_front" or ct is None:
                        raise ValueError(f"{b['id']}: the slate is set back behind a right chamfer's return on "
                                         f"the street front, over a canted face stopped under its cornice")
                    out += self.return_setback(b, s1, along, ct, rb, k5)
                # T-1890: and inside the canted face, as deep as a light's recess on it reaches
                # (1801's over its round bay, HABS photograph 1), on hidden faces as the box's are:
                # the cut above closes in the cant's own plane, over the light's opening. Up to
                # the highest light's head, so the slate over the cant's top keeps its face
                lit = self.cant_lights(b)
                if lit:
                    pts = [(D + proud, s1 - along), (D - behind, s1)] if side == "right" else \
                          [(D - behind, s0), (D + proud, s0 + along)]
                    (ua, va), (ub, vb) = pts
                    L = math.hypot(ub - ua, vb - va)
                    n = ((vb - va) / L, -(ub - ua) / L)      # out of the canted face
                    if n[0] < 0.0:
                        n = (-n[0], -n[1])
                    if min(lo for lo, _, _ in lit) < self.p.eave_m:
                        raise ValueError(f"{b['id']}: a light on its canted face stands under the eave at "
                                         f"{self.p.eave_m} m, where the house's own walls stand behind the cant")
                    deep = max([K8.part(b["variant"], K8.load(), "recess")["depth_m"]]
                               + [r for _, _, r in lit if r is not None]) + 0.05
                    at = lambda q, k: (q[0] + n[0] * k, q[1] + n[1] * k)
                    ring = [at(pts[0], 0.005), at(pts[1], 0.005), at(pts[1], -deep), at(pts[0], -deep)]
                    if math.fsum(a[0] * c[1] - c[0] * a[1] for a, c in zip(ring, ring[1:] + ring[:1])) < 0.0:
                        ring.reverse()
                    head = max(hi for _, hi, _ in lit) + 0.5
                    out.append(k5.extrude(ring, bot, head if ct is None else min(head, ct), P, "wall", floor, "wall"))
        # T-3294: a projection's wall gable carried up through a mansard's eave (1912's south
        # gable, the 1883 plate and the photograph): the gable rises from under the eave, so the
        # eave box, gutter and covering's lip would run across its face. In front of its face they
        # are cut away, the box stopping square a centimetre behind the face (`return`), so the
        # cornice dies into the gable's rakes
        for b in self.p.bays:
            if not b.get("gable_through_eave"):
                continue
            v = b["variant"]
            if b["wall"] != "k01.wall.street_front" or not self.p.mansard or v["kind"] != "projection" \
                    or v["roof"]["kind"] != "gable":
                raise ValueError(f"{b['id']}: a wall gable carried through the eave is a gabled projection on "
                                 f"a mansard's street front")
            proud = max(float(q[1]) for q in v["plan"]["points"]) - 0.01
            s0, s1 = b["span_m"]
            outer = [(D + proud, s0), (D + 2.0, s0), (D + 2.0, s1), (D + proud, s1)]
            out.append(k5.extrude(outer, yf - 0.5, self.p.eave_m + 0.3, P, "return", "wall", "wall"))
        return out

    def return_setback(self, b, s1, along, ct, rb, k5):
        """T-1890: the solid shallow_bay_cutters takes out of the roof over a right chamfer's
        corner where the pavilion's stone return runs back to the slate (1801's, HABS photograph
        1): between the cant's top and the pavilion's wall top, everything on the corner's side
        of the plane through the eave's corner (the hip's foot, the eave overhang out from the
        walls' corner) and the return's back edge, from `rb`[0] behind the wall's face at the
        cant's top to `rb`[1] at the wall top; and on over the return to the curb, its north side
        leaning in from the return's top edge to the side face's foot of the deck, so the slate
        over the return is one face up to the hip. Two rings per solid, each the box round the
        corner cut on that plane's trace at its height; both must cut it the same way, so the
        faces are planar."""
        from . import k08_bays as K8
        D, E, o = self.p.depth_m, self.p.eave_m, self.p.eave_overhang_m
        bv = b["variant"]
        y_wt = float(rb["top_m"]) + (0.0 if bv.get("base", "grade") == "grade" else float(bv["base"]))
        lt = bv["plan"].get("chamfer_light")
        reach = (float(lt.get("recess_m", K8.part(bv, K8.load(), "recess")["depth_m"])) + 0.05
                 if lt is not None else 0.02)
        vc = s1 - along
        c0 = (D + o, s1 + o, E)                                   # (u, v, y): the eave's corner
        r0, r1 = (D - float(rb["back_m"][0]), vc, ct), (D - float(rb["back_m"][1]), vc, y_wt)
        a = [r0[i] - c0[i] for i in range(3)]
        e = [r1[i] - c0[i] for i in range(3)]
        n = (a[1] * e[2] - a[2] * e[1], a[2] * e[0] - a[0] * e[2], a[0] * e[1] - a[1] * e[0])
        side = lambda u, v, y: n[0] * (u - c0[0]) + n[1] * (v - c0[1]) + n[2] * (y - c0[2])
        far = side(D + 2.0, s1 + 2.0, ct)

        def solid(ya, yb, north, west=D - 6.0):
            rings = []
            for y in (ya, yb):   # `north` may lean: a callable of the height
                nv = north(y) if callable(north) else north
                box = [(west, nv), (D + 2.0, nv), (D + 2.0, s1 + 2.0), (west, s1 + 2.0)]
                f = [side(u, v, y) * far for u, v in box]
                ring = []
                for i in range(4):
                    (pu, pv), (qu, qv), fp, fq = box[i], box[(i + 1) % 4], f[i], f[(i + 1) % 4]
                    if fp >= 0.0:
                        ring.append((pu, pv))
                    if (fp >= 0.0) != (fq >= 0.0):
                        t = fp / (fp - fq)
                        ring.append((pu + t * (qu - pu), pv + t * (qv - pv)))
                rings.append((y, [(u, -v) for u, v in ring]))
            if len(rings[0][1]) != len(rings[1][1]) or len(rings[0][1]) < 3:
                raise ValueError(f"{b['id']}: the return's back edge {rb} m behind the wall cuts the roof's "
                                 f"corner differently at {ya:.3f} and {yb:.3f} m")
            return k5.ring_stack(rings, ["covering"], "covering", "covering")
        # up to the wall top as deep as the light's recess, and on up over the return to the curb
        # on the same plane, so no ceiling shows over the return's top
        y_curb = E + float(self.p.mansard["lower_rise_m"])
        if not ct + 0.5 <= y_wt < y_curb - 0.5:
            raise ValueError(f"{b['id']}: a return's slate set back stands between its cant's top and its "
                             f"mansard's curb")
        self.meta_return = {"plane_normal": [round(q, 4) for q in n]}
        # T-1890 (HABS photograph 1, its coursing read at full size): over the return's top the
        # slate is ONE north-facing face, its courses parallel to the return's moulded top, rising
        # from that top to the hip and the deck's corner hood. The cut's north side over the wall
        # top is therefore not upright on the return's plane (which stood a slate cheek over the
        # return and left a sliver of the front slope folded between it and the set-back face)
        # but leans in, from the return's outer top edge to the side face's foot of the deck at
        # the curb, so the face it leaves runs from the return's top to the hip in one plane
        pt = math.tan(math.radians(float(self.p.mansard["lower_pitch_deg"])))
        v_deck = s1 + o - (y_curb - E) / pt
        if not v_deck < vc:
            raise ValueError(f"{b['id']}: the slate over a chamfer's return leans in to the side face's foot of "
                             f"the deck, which stands behind the return ({v_deck:.3f} of {vc:.3f})")
        # It stops 0.05 m behind that foot at the curb, not 0.02: the side face the cut leaves
        # between it and the front slope's trace narrows to its top, and at 0.02 that face was a
        # 3 cm sliver whose triangles fanned to within the 1 mm weld of the trace and passed
        # through the front slope's own (the K05 gate's crossing rule, 4 pairs); at 0.05 the
        # face holds its width and nothing crosses, 3 cm the eye cannot take at the hood
        v_top = v_deck - 0.05
        lean = lambda y: vc - 0.02 + (v_top - (vc - 0.02)) * (y - y_wt) / (y_curb - y_wt)
        self.meta_return["over_top"] = {"deck_v_m": round(v_deck, 4), "lean_top_v_m": round(v_top, 4)}
        out = [solid(ct - 0.01, y_wt, vc - reach), solid(y_wt - 0.01, y_curb - 0.05, lean)]
        # T-1890 (HABS photograph 1, read again at full size, 2026-11-14): where the pavilion's
        # cross roof runs back over the corner (1801's), the slate over the return carries on
        # west to the gable as that roof's south slope, its top the cross roof's ridge: the
        # print's white coping (x 570-728) meets the gable's rake 27 px right of and 49 px under
        # the apex, where the ridge projects 24 px right and 29 px under (a level line at the
        # curb over the deck's foot would meet it 67 px right). Leaning only to the deck's foot
        # left a wedge of the street slope standing out in front of the cross roof's slope,
        # which showed as a front-facing face folded up from the return to the deck's corner
        # beside the gable. West of the deck's street curb the lean is therefore carried on to
        # the cross roof's slope at the curb, 2 cm out from it, so under the curb it stands
        # behind the cross roof, which shows from its eave to its ridge. East of that curb the
        # deck's corner stands over the slate, so the lean there stays at the deck's foot (cut
        # back further, the corner would overhang a slot); the step between the two is a short
        # upright face under the curb's corner, under the cross roof's hood (the print's narrow
        # band under the hood, x 732-790)
        xr_ = (self.p.mansard.get("deck") or {}).get("cross_roof")
        if xr_ is not None and xr_.get("over_bay") == b["id"]:
            y_xt = math.fsum(float(s_["height_m"]) for s_ in bv["storeys"]) + \
                (0.0 if bv.get("base", "grade") == "grade" else float(bv["base"]))
            v_hi, v_mid, y_rg = float(xr_["v_m"][1]), float(xr_["ridge_v_m"]), float(xr_["ridge_m"])
            yt = y_curb - 0.05
            v_x = v_hi + (v_mid - v_hi) * (yt - y_xt) / (y_rg - y_xt) + 0.02
            u_k = float(self.p.mansard["deck"]["curb"][1])
            if not (v_mid < v_x < v_top and D - 6.0 < u_k < D):
                raise ValueError(f"{b['id']}: the slate over a chamfer's return leans in to its cross roof's south "
                                 f"slope at the curb, between the ridge and the deck's foot ({v_x:.3f} m), west "
                                 f"of the deck's street curb")
            deep = lambda y: vc - 0.02 + (v_x - (vc - 0.02)) * (y - y_wt) / (y_curb - y_wt)
            on_n = lambda v, y: c0[0] - (n[1] * (v - c0[1]) + n[2] * (y - c0[2])) / n[0]   # the cut plane's u
            lo, hi_ = y_wt, yt
            if not (abs(n[0]) > 1e-9 and on_n(deep(yt), yt) < u_k < on_n(deep(y_wt), y_wt)):
                raise ValueError(f"{b['id']}: the deeper lean's corner at the curb's line crosses the cut plane "
                                 f"between the return's top and the curb")
            for _ in range(40):   # where the cut plane crosses the curb's line on the deeper lean
                mid = (lo + hi_) / 2
                lo, hi_ = (mid, hi_) if on_n(deep(mid), mid) > u_k else (lo, mid)
            y_b = hi_
            # under it, a solid whose west side IS the cut plane, so the deeper lean runs on from
            # the return's top with no ledge; over it the box stops at the curb's line, as above
            low = []
            for y in (y_wt - 0.01, y_b + 0.03):
                nv = deep(y)
                if not side(D + 2.0, s1 + 2.0, y) * far > 0.0:
                    raise ValueError(f"{b['id']}: the return's cut plane leaves the corner's box at {y:.3f} m")
                low.append((y, [(u, -v) for u, v in [(on_n(nv, y), nv), (D + 2.0, nv), (D + 2.0, s1 + 2.0),
                                                     (on_n(s1 + 2.0, y), s1 + 2.0)]]))
            out.append(k5.ring_stack(low, ["covering"], "covering", "covering"))
            y_from = y_b + 0.01
            out.append(solid(y_from, yt, deep, west=u_k))
            self.meta_return["over_top"].update({"cross_roof_v_m": round(v_x, 4), "west_of_u_m": round(u_k, 4),
                                                 "from_m": round(y_from, 4)})
        return out

    @staticmethod
    def chamfer_top(b):
        """T-1890: where a chamfered pavilion's canted face stops under its cornice, in metres
        over grade (K08's `plan.chamfer_top_m` over the bay's base), or None."""
        v = b["variant"]
        ct = v["plan"].get("chamfer_top_m")
        if ct is None:
            return None
        return float(ct) + (0.0 if v.get("base", "grade") == "grade" else float(v["base"]))

    @staticmethod
    def cant_lights(b) -> list:
        """T-1890: the lights a chamfered shallow pavilion carries on its canted face (the last
        of its plan's runs at a right corner, the first at a left), by K08's own `at`: each
        (sill, head) in metres over grade, and its own recess depth if it names one."""
        v = b["variant"]
        pts = v["plan"]["points"]
        lens = [math.hypot(q[0] - p_[0], q[1] - p_[1]) for p_, q in zip(pts, pts[1:])]
        total, right = math.fsum(lens), v["plan"].get("side_end") == "right"
        out, y = [], 0.0 if v.get("base", "grade") == "grade" else float(v["base"])
        for st in v["storeys"]:
            for w in st.get("windows") or ():
                if any(f * total > total - lens[-1] + 1e-9 if right else f * total < lens[0] - 1e-9
                       for f in w.get("at") or ()):
                    out.append((y + float(w["sill_m"]), y + float(w["sill_m"]) + float(w["clear_height_m"]),
                                w.get("recess_m")))
            y += float(st["height_m"])
        return out

    def flat_roof(self):
        """The stone-front rowhouse's flat roof as ONE closed solid (T-2350), from K05's
        `k05.roof.flat_parapet` (T-2349) laid on this house: the tin deck falling from behind
        the street front to the rear wall, its rear fascia standing on the wall head; a coped
        parapet on each side wall and a blocking course over the street front, level, built
        into the deck so the union cuts it at their inner faces; under the blocking course the
        street cornice's box (soffit, fascia and top) projecting `eave_overhang_m`, which K10's
        brackets carry; and the plain stacks. One union, as the hip is: nothing floats and no
        face is drawn twice. There is no hip or ridge to cap and no gutter (k01_frontage_params)."""
        from . import k05_roofs as k5
        p, fl = self.p, self.p.flat
        kit = k5.load()
        D, W, E, o = p.depth_m, p.width_m, p.eave_m, p.eave_overhang_m
        t = math.tan(math.radians(p.roof_pitch_deg))
        f, tw, er = fl["fascia_m"], fl["parapet_m"], fl["deck_eave_m"]
        top, high = fl["parapet_top_m"], fl["deck_high_m"]
        finish = p.stone_finish
        deck_bottom = E
        crown = fl.get("crown_m") is not None    # T-3722: the deck already dropped (params)
        if crown:
            deck_bottom = E - fl["drop_m"]
        if finish:
            drop = finish["deck_drop_m"]
            er, high, deck_bottom = er - drop, high - drop, E - drop
            top = E + .12
        yf = self.soffit_m                            # the cornice's soffit (build: the wall head)
        conf = p.worst_conf("footprint", "roof_form", "roof_pitch_deg", "eave_overhang_m", "roof_covering")
        k = p.roof or {}
        seed = self.instance("k01.roof.flat", "roof",
                             {"pitch_deg": p.roof_pitch_deg, "eave_overhang_m": o, "eave_datum_m": E,
                              "ridge_datum_m": high, "construction": "k05", "variant": fl["variant"],
                              "fascia_depth_m": f, "parapet_thickness_m": tw, "parapet_top_m": top,
                              "upstand_m": fl["upstand_m"], "chimneys": len(p.chimneys),
                              **({"covering": k["covering"], "flashing": k["flashing"]} if k else {})},
                             {"eave": (0.0, E, 0.0), "ridge": (D - tw, high, -W / 2)})
        # the K01 frame: x is u (rear wall 0, street front D), z is -v (south 0, north -W).
        # The deck's outline runs counter-clockwise in (u, y) from the rear foot: soffit (on
        # the wall head, under which the body stands), the end buried in the blocking course,
        # the covering, and the fascia over the rear wall
        P = k5.frame("z")
        zf = D - tw / 2
        # T-1879: where the course is pierced as a balustrade its buried end is seen between the
        # balusters, so over a pierced course that end is the deck's fascia
        bal = fl.get("balustrade")
        deck = k5.extrude([(0.0, deck_bottom), (zf, deck_bottom), (zf, er + zf * t), (0.0, er)], -W + tw / 2, -tw / 2, P,
                          lambda i, p_, q_: ("soffit", "fascia" if bal else "hidden", "covering", "fascia")[i],
                          "hidden", "hidden")
        # T-2564: where the stone finish lays the north return in dressed courses, the brick
        # parapet stops at the return's back rather than running across its face, and the
        # wall head it stood on is the return's (the stone core caps it, so it is no roof face)
        north_end = D - finish["lattice"]["return_m"] if finish and finish.get("return_ashlar") else D
        solids = [deck, k5.body_box(0.0, D, -W, 0.0, E - 1.0, E)] if not (finish or crown) else [deck,
            k5.body_box(0, D, -tw, 0, deck_bottom-.2, E),
            k5.body_box(0, north_end, -W, -W+tw, deck_bottom-.2, E),
            k5.body_box(0, tw, -W, 0, deck_bottom-.2, E),
            k5.body_box(D-tw, D, -W, 0, deck_bottom-.2, E)]
        if north_end < D:
            solids.append(k5.extrude([(north_end, deck_bottom-.2), (D, deck_bottom-.2), (D, E), (north_end, E)],
                                     -W, -W+tw+.05, k5.frame("z"), lambda i, p_, q_: "base" if i == 0 else "wall",
                                     "wall", "wall"))   # 5 cm wider than the wall: the north stack
                                                        # joins it as it joined the coping's drip
        cp, dr = fl["coping_m"], fl["drip_m"]
        for ends, end in (((-tw, 0.0), D), ((-W, -W + tw), north_end)):   # the south and north parapets
            solids += k5.parapet_element({}, [(0.0, top), (end, top)], ends, "z", tw, E, cp, dr, 0.0, 0.0)
        # the blocking course over the street front
        if bal:   # T-1879: stopped at a plinth where it is pierced as a balustrade (1721's)
            z0, z1, ptop = -bal["to_s_m"], -bal["from_s_m"], E + bal["plinth_m"]
            for path in ([(-W, top), (z0, top)], [(z0, ptop), (z1, ptop)], [(z1, top), (0.0, top)]):
                if path[1][0] - path[0][0] > 1e-6:
                    solids += k5.parapet_element({}, path, (D - tw, D), "x", tw, E, cp, dr, 0.0, 0.0)
        else:
            solids += k5.parapet_element({}, [(-W, top), (0.0, top)], (D - tw, D), "x", tw, E, cp, dr, 0.0, 0.0)
        if finish or crown:
            solids += k5.parapet_element({}, [(-W, top), (0.0, top)], (0, tw), "x", tw, E, cp, dr, 0.0, 0.0)
        # the cornice box: from the front wall's face out `o`, its soffit at the wall head's
        # line and its top at the deck's rear eave, ended flush with the side walls' planes
        cornice_top = E + .12 if finish else E if crown else er
        # T-2679: a stone finish may read the box as a narrow fillet under its lattice
        ob = finish.get("cornice_box_m", o) if finish else o
        # T-2680: over a stone cornice lifted toward the lattice, the box stands on its top
        yb = yf + float((p.wall_head or {}).get("lift_m", 0.0))
        box = k5.extrude([(D, yb), (D + ob, yb), (D + ob, cornice_top), (D, cornice_top)], -W, 0.0, P,
                         lambda i, p_, q_: ("soffit", "fascia", "fascia", "hidden")[i], "fascia", "fascia")
        solids.append(box)
        for c in p.chimneys:
            sx, sz = c["plan_m"]
            u, z = c["u_m"], -c["v_m"]
            ctop = c["top_m"]
            cpp, cd = c["cap_proud_m"], c["cap_depth_m"]
            solids.append(k5.extrude([(u - sx / 2, E - 0.5), (u + sx / 2, E - 0.5), (u + sx / 2, ctop - cd / 2),
                                      (u - sx / 2, ctop - cd / 2)], z - sz / 2, z + sz / 2, P,
                                     lambda i, p_, q_: "chimney" if i != 2 else "hidden", "chimney", "chimney"))
            solids.append(k5.extrude([(u - sx / 2 - cpp, ctop - cd), (u + sx / 2 + cpp, ctop - cd),
                                      (u + sx / 2 + cpp, ctop), (u - sx / 2 - cpp, ctop)],
                                     z - sz / 2 - cpp, z + sz / 2 + cpp, P, "coping", "coping", "coping"))
        polys = k5.union_all(k5._snap(solids))
        pts, tris = _weld_shell(*k5.close(polys))
        self.stacks = []
        self.roof_shell = (pts, tris)
        self.roof_graph = k5.graph(pts, tris, kit)
        self.dressed = {"ridge": 0, "hip": 0, "valley": 0}   # a deck has no line for K04 to cap
        self.front_parapet_u = D - tw - 1e-6          # _emit_shell: the blocking course is the front's
        # T-2577: under a stone finish the street cornice box is the front's dressed stone, as
        # every picture of the front shows it under the lattice, not the eave's painted timber
        self.stone_cornice_u = D - 1e-6 if finish else math.inf
        self._emit_shell(*self.k14_roof_rows(pts, tris), seed, conf)
        if bal:
            self.flat_balustrade(bal, D, W, E + bal["plinth_m"] + cp, top, tw, seed, conf)
        return yf

    def flat_balustrade(self, bal, D, W, y0, top, tw, seed, conf):
        """T-1879: the balusters and rail of a blocking course pierced as a balustrade (1721's
        recessed front, the 1891 plate), in the front's trim stone: square balusters on the
        plinth's coping, centred in the course's thickness, under a rail the course's thickness
        and `rail_m` deep whose top is the course's, run between the solid lengths either side."""
        s0, s1, b, rail = bal["from_s_m"], bal["to_s_m"], bal["bar_m"], bal["rail_m"]
        # the street front's frame: u = D its face, s along it to the north (-z), N out to the street
        R, N = (0.0, 0.0, -1.0), (1.0, 0.0, 0.0)
        self.proud_box("limestone_trim", ((D - tw, 0.0, 0.0), R, N), s0, s1, top - rail, top, tw, seed, conf)
        n = max(1, round((s1 - s0) / bal["pitch_m"]) - 1)
        pitch = (s1 - s0) / (n + 1)
        for i in range(1, n + 1):
            x = s0 + i * pitch
            self.proud_box("limestone_trim", ((D - tw / 2 - b / 2, 0.0, 0.0), R, N), x - b / 2, x + b / 2,
                           y0, top - rail, b, seed, conf)

    # role -> material: what the union named each face, and what a renderer binds to it
    SHELL = {"covering": "slate_covering", "cheek": "slate_covering", "fascia": "fascia",
             "soffit": "fascia", "verge": "fascia", "return": "fascia", "dormer_face": "dormer_stone",
             "reveal": "dormer_stone", "backing": "backing", "chimney": "brick", "coping": "limestone_trim",
             "parapet": "brick"}   # T-2350: a flat roof's side parapets; its blocking course is the front's
    # T-2313: the K15 stack's roles. Shaft and courses wear the side walls' K03 brick, the
    # cap the front's limestone trim, the flues the dark of a window's backing, the
    # flashing and cricket the roof's own K04 flashing (`_flashing`); soot is its own slot
    STACK = {"shaft_brick": "brick", "corbel_brick": "brick", "panel": "brick", "soot": "chimney_soot",
             "shaft_stone": "rough_stone_trim", "corbel_stone": "rough_stone_trim",
             "cap_stone": "limestone_trim", "band": "limestone_trim", "dentil": "limestone_trim",
             "cap_cement": "limestone_trim", "flue": "backing", "pot": "chimney_pot",
             "flashing": None, "cricket": None}
    BOARD = ("wall", "base")   # the body under the roof: the walls' own business
    OPEN = ("window",)         # the sash recess's back: the K06 opening set in it closes it

    def dressed_stack(self, k5, c, y0):
        """T-3109: a stone stack with a dressed base and head (1801's two south stacks, HABS
        photograph 1): one solid of plan rings from the cornice up, the base `base_proud_m`
        proud to `base_top_m` and weathered back to the shaft, a moulded collar, the stage
        over it and the moulded cap, each step splayed a few centimetres rather than
        stepped flat; then the stage's diamond lattice, two crossed zigzags of raised ribs
        on each face, `diamonds` whole diamonds across it."""
        h = c["head"]
        sx, sz = c["plan_m"]
        u, z, top = c["u_m"], -c["v_m"], c["top_m"]
        cp, cd = c["cap_proud_m"], c["cap_depth_m"]

        def ring(d):
            return [(u - sx / 2 - d, z - sz / 2 - d), (u + sx / 2 + d, z - sz / 2 - d),
                    (u + sx / 2 + d, z + sz / 2 + d), (u - sx / 2 - d, z + sz / 2 + d)]
        sp = 0.03                                    # a moulding's splay
        ys1 = top - cd                               # the stage's top, under the cap
        yc1 = ys1 - h["stage_depth_m"]               # the collar's top
        yc0 = yc1 - h["collar_depth_m"]
        bp, cl, st = h["base_proud_m"], h["collar_proud_m"], h["stage_proud_m"]
        rings = [(y0, ring(bp)), (h["base_top_m"] - h["weathering_m"], ring(bp)), (h["base_top_m"], ring(0.0)),
                 (yc0, ring(0.0)), (yc0 + sp, ring(cl)), (yc1 - sp, ring(cl)), (yc1, ring(st)),
                 (ys1, ring(st)), (ys1 + min(0.08, cd / 3), ring(cp)), (top, ring(cp))]
        roles = ["shaft_stone", "corbel_stone", "shaft_stone", "band", "band", "band", "shaft_stone",
                 "cap_stone", "cap_stone"]
        solids = [k5.ring_stack(rings, roles, "shaft_stone", "cap_stone")]
        n = h["diamonds"]
        if not n:
            return solids
        ya, yb, rw, rp = yc1, ys1, h["rib_m"], h["rib_proud_m"]

        def clip(poly, lo, hi):   # Sutherland-Hodgman against lo <= a <= hi
            for keep, edge in ((lambda q: q[0] >= lo, lo), (lambda q: q[0] <= hi, hi)):
                out = []
                for i, q in enumerate(poly):
                    p_ = poly[i - 1]
                    if keep(q) != keep(p_):
                        t = (edge - p_[0]) / (q[0] - p_[0])
                        out.append((edge, p_[1] + t * (q[1] - p_[1])))
                    if keep(q):
                        out.append(q)
                poly = out
            return poly
        # each face: (frame, the face's own across-centre, its half width, its plane, outward sign)
        faces = [(k5.frame("z"), u, sx / 2 + st, z + sz / 2 + st, 1.0), (k5.frame("z"), u, sx / 2 + st, z - sz / 2 - st, -1.0),
                 (k5.frame("x"), z, sz / 2 + st, u + sx / 2 + st, 1.0), (k5.frame("x"), z, sz / 2 + st, u - sx / 2 - st, -1.0)]
        for P, mid, half, plane, sgn in faces:
            step = 2 * half / n
            for i in range(n):
                a0 = mid - half + i * step
                for (pa, pb) in (((a0, ya), (a0 + step / 2, yb)), ((a0 + step / 2, yb), (a0 + step, ya)),
                                 ((a0, yb), (a0 + step / 2, ya)), ((a0 + step / 2, ya), (a0 + step, yb))):
                    poly = clip([(pa[0] - rw / 2, pa[1]), (pa[0] + rw / 2, pa[1]),
                                 (pb[0] + rw / 2, pb[1]), (pb[0] - rw / 2, pb[1])], mid - half, mid + half)
                    c0, c1 = sorted((plane - sgn * 0.01, plane + sgn * rp))
                    solids.append(k5.extrude(poly, c0, c1, P, "band", "band", "band"))
        return solids

    def _in_stone_stack(self, tri):
        """T-3003: whether a stack face's centroid lies in a stone stack's plan box."""
        cx, cz = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, (tri[0][2] + tri[1][2] + tri[2][2]) / 3
        return any(b[0] <= cx <= b[1] and b[2] <= cz <= b[3] for b in getattr(self, "stone_stack_boxes", ()))

    def _on_stone_flank(self, tri):
        """T-3730: whether a gable roof's parapet face stands on a side wall the record lays in
        the front's stone (`stone_front.flanks`): the south parapet is the slab from z -t to 0,
        the north one from z -W to -W + t (k01_gable_roof.elements), t the side wall's thickness."""
        flanks = (self.p.stone or {}).get("flanks") or ()
        if not flanks or not self.p.gable:
            return False
        t, W = self.p.gable["parapet_m"], self.p.width_m
        zs = [q[2] for q in tri]
        return (("south" in flanks and min(zs) >= -t - 1e-6 and max(zs) <= 1e-6)
                or ("north" in flanks and min(zs) >= -W - 1e-6 and max(zs) <= -W + t + 1e-6))

    def _on_raised_front(self, tri, n):
        """T-3730: whether a parapet-role face is the raised front's street face or the cheek
        over the lower slope (k01_gable_roof.raised): inside its box and not its north end,
        which is the north side wall carried up and keeps that wall's brick."""
        box = (getattr(self, "gable_roof", None) or {}).get("raised_front_box")
        if not box or not self.p.stone or n[2] < -0.5:
            return False
        x0, x1, z0, z1, y0 = box
        return all(x0 - 1e-6 <= q[0] <= x1 and z0 <= q[2] <= z1 and q[1] >= y0 - 1e-6 for q in tri)

    def _in_gable_dormer(self, tri, boxes=None):
        """T-2452: whether a face's centroid lies in a gabled lower-face dormer's plan box
        (T-3307: or in one of `boxes`, and then only those, never a turned one)."""
        cx, cz = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, (tri[0][2] + tri[1][2] + tri[2][2]) / 3
        # T-3186: a turned dormer's box is tested in the frame it was built in
        if boxes is not None:
            return any(b[0] - 1e-6 <= cx <= b[1] + 1e-6 and b[2] - 1e-6 <= cz <= b[3] + 1e-6 for b in boxes)
        turned = [((cx - mx) * nx + (cz - mz) * nz, -(cx - mx) * nz + (cz - mz) * nx, b)
                  for mx, mz, nx, nz, b in getattr(self, "gable_dormer_turns", ())]
        return any(b[0] - 1e-6 <= cx <= b[1] + 1e-6 and b[2] - 1e-6 <= cz <= b[3] + 1e-6
                   for b in getattr(self, "gable_dormer_boxes", ())) or \
            any(b[0] - 1e-6 <= x <= b[1] + 1e-6 and b[2] - 1e-6 <= z <= b[3] + 1e-6 for x, z, b in turned)

    def _emit_shell(self, pts, tris, seed, conf):
        """Each triangle into its material, with metric UVs: a covering's courses run up
        its own plane from that plane's lowest point (its eave), so a course is never cut
        at the eave and every fragment the union left of one plane registers."""
        k = self.p.roof or {}
        phase = (_k04_fabric(k["covering"]) or {}).get("course_phase_m", [0.0, 0.0])[1] if k else None
        # T-2406: a mansard whose lower faces are slated: every covering face steeper than
        # 45 degrees is a lower face (the crown's too); the upper hip keeps the covering
        lower = k.get("lower_covering")
        lower_phase = (_k04_fabric(lower) or {}).get("course_phase_m", [0.0, 0.0])[1] if lower else None
        planes = {}
        for a, b, c, role, n in tris:
            if role == "covering":
                key = tuple(round(x, 5) for x in n) + (round(_dot(n, pts[a]), 4),)
                low = min((pts[a], pts[b], pts[c]), key=lambda q: q[1])
                if key not in planes or low[1] < planes[key][1]:
                    planes[key] = low
        for a, b, c, role, n in tris:
            if role in self.BOARD or role in self.OPEN:
                continue
            if role in self.STACK:
                mat = self.STACK[role] or self._flashing()
            elif role == "parapet" and self.p.stone and (self.p.stone.get("all_round") or min(
                    q[0] for q in (pts[a], pts[b], pts[c])) >= getattr(self, "front_parapet_u", math.inf)):
                mat = "rough_stone_trim"                  # T-2350: the blocking course, in the front's stone;
                                                          # T-2788: every parapet, on an all-stone house
            elif role == "parapet" and self._on_stone_flank((pts[a], pts[b], pts[c])):
                mat = "rough_stone_trim"                  # T-3730: a gable roof's parapet carried up on a
                                                          # flank laid in the front's stone (2130's south gable)
            elif role == "parapet" and self._on_raised_front((pts[a], pts[b], pts[c]), n):
                mat = "rough_stone_trim"                  # T-3730: the raised front's wall and its cheek,
                                                          # the front's stone (2130's, beside its tower)
            elif role == "parapet" and self.front_brick != "brick" and min(
                    q[0] for q in (pts[a], pts[b], pts[c])) >= getattr(self, "front_gable_u", math.inf):
                mat = self.front_brick                    # T-3093: the shaped gable's brick, the front's
            elif role in ("soffit", "fascia") and min(q[0] for q in (pts[a], pts[b], pts[c])) \
                    >= getattr(self, "stone_cornice_u", math.inf):
                mat = "dress_stone"                       # T-2577: the cornice box, in the front's stone
            elif role == "chimney" and self._in_stone_stack((pts[a], pts[b], pts[c])):
                mat = "rough_stone_trim"                  # T-3003: a stack laid in the walls' stone
            elif role not in self.SHELL:
                raise ValueError(f"the K05 union left a {role!r} face on the roof")
            else:
                mat = self.SHELL[role]
            if role == "cheek" and lower and abs(n[1]) < 0.05 and self._in_gable_dormer(
                    (pts[a], pts[b], pts[c]), getattr(self, "painted_dormer_boxes", ())):
                mat = "dormer_stone"                      # T-3307: a dressed dormer's painted cheeks
            elif role == "cheek" and lower and self._in_gable_dormer((pts[a], pts[b], pts[c])):
                mat = "mansard_slate"
            tri = [pts[a], pts[b], pts[c]]
            steep = role == "covering" and lower and n[1] < math.cos(math.radians(45))
            if steep:
                mat = "mansard_slate"
            if role == "covering" and abs(n[1]) > 1.0 - 1e-9:   # T-3241: a hip deck's level top
                b_ = self.basis(mat, (0.0, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 0.0, 1.0), seed)
            elif role == "covering":
                key = tuple(round(x, 5) for x in n) + (round(_dot(n, pts[a]), 4),)
                up = _unit(_sub(Y, _mul(n, n[1])))
                contour = _unit(_cross(up, n))
                b_ = self.basis(mat, planes[key], contour, up, seed, course_v=lower_phase if steep else phase)
            elif abs(n[1]) > 0.999:
                b_ = self.basis(mat, (0.0, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 0.0, 1.0), seed)
            else:
                au = _unit(_cross(Y, n))
                b_ = self.basis(mat, (0.0, 0.0, 0.0), au, _cross(n, au), seed)
            self.prim(mat).face(tri, n, b_, conf)

    # T-2411: a lower face's frame — the axis its dormers run back along ("x" or "z", the
    # K05 frame), its outward sign on that axis, and R, the wall direction a viewer facing
    # the face reads to the right (the K01 walls' own: k01_frontage.walls)
    DORMER_FACES = {"street": ("x", 1.0, (0.0, 0.0, -1.0)), "rear": ("x", -1.0, (0.0, 0.0, 1.0)),
                    "north": ("z", -1.0, (-1.0, 0.0, 0.0)), "south": ("z", 1.0, (1.0, 0.0, 0.0))}

    def round_dormer_body(self, d, face, fascia, centre, rise, lower_pitch_deg, bulge, E, profile=None,
                          back_at=None):
        """A round-headed dormer as a closed solid for the roof's union (T-2404's crown
        dormer; T-2411 on the main mansard's lower faces) — a stone face on the lower face,
        `face_setback_m` in from the fascia's face (`fascia`, on the face's axis), its head
        the sash's own arch carried out by the surround, run back through the lower face —
        and the recess its K06 sash stands in, cut to K06's own outline so the opening's
        reveal is the solid's. `centre` is its centre along the face, in the K01 frame."""
        from . import k05_roofs as k5
        from . import k06_windows
        from archetypes.k01_frontage_params import HIPPED_HEADS, mansard_face_height
        axis, sg, R = self.DORMER_FACES[face]
        ra = R[2] if axis == "x" else R[0]           # R along the face's own coordinate
        run = rise / math.tan(math.radians(lower_pitch_deg))
        ys = E + mansard_face_height(d["face_setback_m"], rise, lower_pitch_deg, bulge,
                                     profile or self.p.mansard["profile"])
        nf = fascia - sg * d["face_setback_m"]       # the face's plane
        # K06's own hole: the sash's outline at the outer face, about its sill socket
        v = dict(next(x for x in k06_windows.load()["variants"] if x["id"] == d["variant"]))
        v["clear_width_m"], v["clear_height_m"] = d["sash_width_m"], d["sash_height_m"]
        o = k06_windows.Opening(v, k06_windows.load())
        o.build()
        sill = ys + d["sill_m"]
        r = d["width_m"] / 2
        top = sill + d["head_m"]
        # T-1890: a wall dormer's light may stand off the face's middle (`light_shift_m` along
        # the face, in the record's along_m sense: the street face's along runs as -z)
        lc = centre + (d.get("light_shift_m", 0.0) * (-1.0 if axis == "x" else 1.0))
        if d.get("head") == "gable":
            # T-2452: jambs to the surround's head over the square-headed sash, then the
            # pediment's two slopes to its apex, slated as the cheeks are
            eaves = sill + d["sash_height_m"] + d["surround_m"] + d.get("frieze_m", 0.0)   # T-3307
            head = [(centre + r, eaves), (centre, top), (centre - r, eaves)]
        elif d.get("head") in HIPPED_HEADS:
            # T-2866: square to the face's wall head; the hip (T-2902: or flat hood) over it is joined below
            head = [(centre + r, top), (centre - r, top)]
        elif d.get("head") == "hood":
            # T-3000: square to the face's wall head under the shelf; the hood over it is joined below
            eaves = sill + d["sash_height_m"] + d["surround_m"]
            head = [(centre + r, eaves), (centre - r, eaves)]
        else:
            # the face's outline across the face: jambs to the sash's spring, then a half
            # circle struck from the sash's own centre, `surround_m` outside its arch
            spring = sill + d["sash_height_m"] - d["sash_width_m"] / 2
            head = [(centre + r * math.cos(math.pi * i / 12), spring + r * math.sin(math.pi * i / 12))
                    for i in range(13)]
        outline = [(centre - r, ys - 0.4), (centre + r, ys - 0.4)] + head
        back = fascia - sg * (run + 0.3) if back_at is None else back_at
        P = k5.frame(axis)
        ends = ("hidden", "dormer_face") if sg > 0 else ("dormer_face", "hidden")
        if d.get("over_curb"):
            # T-1894: a pediment over the curb: the body carried `back_m` behind the curb's line,
            # over the deck, and its back end slated as its cheeks are (it stands out of the deck)
            back = fascia - sg * (run + d["over_curb"]["back_m"])
            ends = ("cheek", "dormer_face") if sg > 0 else ("dormer_face", "cheek")
        # T-2866: a hipped dormer's cheeks are its face's (1625's print draws both pale, where
        # its slates read dark); the others' are slated, as the K01 dormer's are
        slated = (d.get("hood") or {}).get("face") == "slate"   # T-1890: 1801's slated faces
        body = k5.extrude(outline, min(back, nf), max(back, nf), P,
                          "dormer_face" if d.get("head") in HIPPED_HEADS + ("hood",) and not slated else "cheek",
                          *(("hidden", "cheek") if sg > 0 else ("cheek", "hidden")) if slated else ends)
        if d.get("head") == "gable":
            # T-2452: its cheeks and pediment slopes are slated as the lower faces are (_emit_shell
            # reads a cheek inside this box as one of them), its plan box in the K01 frame
            a0, a1 = sorted((back, nf))
            box = (a0, a1, centre - r, centre + r) if axis == "x" else (centre - r, centre + r, a0, a1)
            self.gable_dormer_boxes = getattr(self, "gable_dormer_boxes", []) + [box]
            if (d.get("dress") or {}).get("cheeks") == "painted":   # T-3307: 1700-1706's white cheeks
                self.painted_dormer_boxes = getattr(self, "painted_dormer_boxes", []) + [box]
        rev = v.get("overrides", {}).get("reveal_depth_m", k06_windows.load()["parts"]["reveal_depth_m"]["value"])
        # the hole in the kit's frame is (+X along the wall, +Y up), +X being the face's R.
        # T-3297: one recess to EACH of K06's holes: a paired sash (1700-1706's) had only its
        # first light cut, so the second stood glazed behind the solid face, the dormer reading
        # half shut; the face between the holes is the pair's mullion
        inner, outer = nf - sg * rev, nf + sg * 0.05
        recesses = [k5.extrude([(lc + ra * q[0], sill + q[1]) for q in hole], min(inner, outer),
                               max(inner, outer), P, "reveal",
                               *(("window", "reveal") if sg > 0 else ("reveal", "window")))
                    for hole in o.holes]
        at = lambda along, y, n: (n, y, along) if axis == "x" else (along, y, n)
        roof, hood = None, []
        if d.get("head") in HIPPED_HEADS:
            # T-2866: K05's hip over the dormer's wall-line rectangle, its soffit on the face's
            # wall head and its eaves the kit's dormer overhang; its back end dies into the
            # main roof, which the record's resolve ran the body far enough back to bury
            a0, a1 = sorted((back, nf))
            x0, x1, z0, z1 = (a0, a1, centre - r, centre + r) if axis == "x" else (centre - r, centre + r, a0, a1)
            t = math.tan(math.radians(d["hip_pitch_deg"]))
            roof, _ = k5.hip_element(x0, x1, z0, z1, top + d["overhang_m"] * t + d["fascia_m"], t,
                                     d["overhang_m"], d["fascia_m"])
        if d.get("architrave"):   # T-1890: a wall dormer's light in a lugged architrave
            hood = self.dormer_architrave(d, k5, axis, sg, nf, lc, sill)
        if d.get("head") == "hood":
            hood = self.dormer_hood(d, k5, axis, sg, nf, back, centre, r, eaves, top)
            top = eaves   # the face, as the K01 dormer face is registered, stops under the shelf
            if slated:
                hood += self.dormer_frame(d, k5, axis, sg, nf, centre, sill)
        if d.get("eared_hood"):   # T-1881: 1729's eared architrave and hood round the arch
            hood = hood + self.dormer_eared_hood(d, k5, axis, sg, nf, back, centre, r, ys,
                                                 sill + d["sash_height_m"] - d["sash_width_m"] / 2)
        return {"body": body, "recesses": recesses, "roof": roof, **({"hood": hood} if hood else {}),
                "geom": {"O": at(centre - ra * r, ys, nf), "R": R, "ys": ys, "sill": sill, "E": E,
                         "sill_pt": at(lc, sill, nf), "top_pt": at(centre, top, nf),
                         "light_s": round(r + (lc - centre) * ra, 6),
                         "width": 2 * r, "top": top, "variant": v, "d": d,
                         "face": (axis, sg, ra, centre, nf)}}   # T-3307: for a dressed pediment

    BAY_SKIRT_M = 0.5    # T-1881: a projection's roof is closed this far under its eave for the union

    def bay_mansard_dormers(self, b, v, built, W, R, N, cover, body, seed, conf):
        """T-1881: a square projection's mansard with its own round-headed dormers (1729's
        forward block in the Detroit print, its 18th Street pavilion's two in Taylor's photograph
        no. 1445). K08 lays the roof as open faces, so it is closed here into a solid — its
        covering, its back on the wall plane, and a skirt BAY_SKIRT_M under its eave (never
        emitted: the cornice is in front of it) — and joined in K05's union with each dormer's
        body and eared hood, built exactly as the main mansard's are (round_dormer_body), its
        sash recess cut after. The covering keeps the bay's slate, its back the bay's stone."""
        from . import k05_roofs as k5
        roof = built.prims["roof"]
        mn = built.meta["roof"]["mansard"]
        y_e = built.meta["eave_m"]
        snap = lambda q: tuple(round(c * 1000) / 1000 for c in W(q))
        solid = []
        for t in range(0, len(roof.idx), 3):
            tri = [snap(roof.pos[i]) for i in roof.idx[t:t + 3]]
            n = roof.nrm[roof.idx[t]]
            pl = k5.oriented(tri, "bay_cover", _add(_add(_mul(R, n[0]), _mul(Y, n[1])), _mul(N, n[2])))
            if pl:
                solid.append(pl)
        # the back on the wall plane as ONE section (K08 closes each roof piece's back from the
        # eave up, so its pieces overlap there): the covering's profile over the eave, convex
        # the eaves outline is the covering's own lowest ring (K08 sets it in from the cornice's
        # overhang by the profile's lip), so the skirt meets it edge for edge
        low = [q for q in roof.pos if abs(q[1] - y_e) < 1e-6]
        x0, x1, z1 = min(q[0] for q in low), max(q[0] for q in low), max(q[2] for q in low)
        y0 = y_e - self.BAY_SKIRT_M
        # T-1881 (2026-11-02): a mansard joined to the house's has its back that far behind the
        # wall plane, inside the house's roof (k08_bays._hip `back_m`)
        zb = -float(mn.get("back_m", 0.0)) or 0.0
        if mn.get("open_runs"):
            raise ValueError(f"{b['id']}: a mansard opened into its neighbour's carries no dormers of its own")
        prof = sorted({(round(q[0], 6), round(q[1], 6)) for q in roof.pos if abs(q[2] - zb) < 1e-6})
        solid.append(k5.oriented([snap((x, y, zb)) for x, y in prof], "roof_back", _mul(N, -1)))
        # the skirt: the eaves outline carried down from the eave, its back on the wall plane, its floor
        ring = [(x0, zb), (x0, z1), (x1, z1), (x1, zb)]
        pts_ = v["plan"]["points"]
        if abs(pts_[0][0] - pts_[1][0]) > 1e-9:
            # T-3283: under a canted bay's crown the skirt follows its eaves outline, cants and
            # all (a box would stand out past the cants' cornice), its back on the wall plane
            from .k08_bays import hull
            ring = hull([(q[0], q[2]) for q in low])
        mid = snap(((x0 + x1) / 2, y_e - self.BAY_SKIRT_M / 2, z1 / 2))
        for (xa, za), (xb, zb) in zip(ring, ring[1:] + ring[:1]):
            quad = [snap((xa, y0, za)), snap((xb, y0, zb)), snap((xb, y_e, zb)), snap((xa, y_e, za))]
            ctr = tuple(math.fsum(q[k] for q in quad) / 4 for k in range(3))
            solid.append(k5.oriented(quad, "wall", _sub(ctr, mid)))
        solid.append(k5.oriented([snap((x, y0, z)) for x, z in ring], "wall", _mul(Y, -1)))
        # each dormer on the front face: the K05 frame is the world's (u, y, -v), so the face is
        # the one whose outward axis is N's, its fascia the eaves line, its centre along R
        face = next(f for f, (ax, sg, Rf) in self.DORMER_FACES.items()
                    if _dot(N, (sg, 0.0, 0.0) if ax == "x" else (0.0, 0.0, sg)) > 0.999)
        ax = self.DORMER_FACES[face][0]
        k = 0 if ax == "x" else 2
        fascia = W((0.0, 0.0, z1))[k]
        solids, recesses, geoms = [solid], [], []
        for d in b["mansard_dormers"]:
            c = W((d["at_m"], 0.0, 0.0))[2 if ax == "x" else 0]
            g = self.round_dormer_body(d, face, fascia, c, float(mn["rise_m"]), float(mn["lower_pitch_deg"]),
                                       0.0, y_e, profile="convex")
            solids += [g["body"]] + g.get("hood", [])
            recesses += g["recesses"]
            geoms.append(g["geom"])
        polys = k5.union_all(k5._snap(solids))
        for rc in recesses:
            polys = k5.subtract(polys, k5._snap([rc])[0])
        pts, tris = _weld_shell(*k5.close(polys))
        for a, b_, c_, role, n in tris:
            if role in self.BOARD or role in self.OPEN or role == "hidden":
                continue
            mat = {"bay_cover": cover, "roof_back": body}.get(role) or self.SHELL[role]
            tri = [pts[a], pts[b_], pts[c_]]
            if abs(n[1]) > 0.999:
                b_s = self.basis(mat, (0.0, 0.0, 0.0), (1.0, 0.0, 0.0), (0.0, 0.0, 1.0), seed)
            else:
                up = _unit(_sub(Y, _mul(n, n[1])))
                b_s = self.basis(mat, (0.0, y_e, 0.0), _unit(_cross(up, n)), up, seed)
            self.prim(mat).face(tri, n, b_s, conf)
        for g in geoms:
            self.round_dormer_sash(g, conf)

    HOOD_LIP_M = 0.03    # T-3000: the shelf stands this far past the face's cheeks
    HOOD_BED_M = 0.03    # ... and is bedded this far down the face's head, so the two overlap
    HOOD_BACK_M = 0.05   # ... and both it and the hood stop this far short of the face's back,
                         # all three buried in the roof

    def dormer_hood(self, d, k5, axis, sg, nf, back, centre, r, eaves, top):
        """T-3000: a hooded dormer's shelf and hood as closed solids for the roof's union. The
        shelf is `shelf_m` deep over the face's head, `shelf_proud_m` out of its front and
        HOOD_LIP_M past its cheeks. The hood stands on it, as wide as the face at its foot,
        and rises `rise_m` to a level top that runs on into the roof (which buries it), its
        slated front falling `lean_m` back and each cheek leaning `taper_m` in, so the front
        narrows as it climbs, as the print's do. T-1890: a hood with `flare_m` stands that much
        wider than the face each side at its foot and that much out in front of it, its shelf
        with it, and sweeps in from there to the same top. Both plan boxes are a gabled
        dormer's: the hood's slate is the lower faces' own. A hood whose `shelf` is "slate"
        has its shelf slated too, read as the hood's own flared eave (T-1890, 2026-11-06)."""
        h = d["hood"]
        fl = h.get("flare_m", 0.0)
        y0, y1 = eaves - self.HOOD_BED_M, eaves + h["shelf_m"]
        bk = back + sg * self.HOOD_BACK_M
        out = nf + sg * (h["shelf_proud_m"] + fl)
        rh, rt = r + fl + self.HOOD_LIP_M, r - h["taper_m"]
        P = k5.frame("z" if axis == "x" else "x")   # (out, up, along) for a face whose out is `axis`
        # T-1890: a slated shelf is the hood's own eave, its faces slated as the hood's cheeks are
        sr = "cheek" if h.get("shelf") == "slate" else "dormer_face"
        shelf = k5.extrude([(bk, y0), (out, y0), (out, y1), (bk, y1)], centre - rh, centre + rh, P,
                           lambda i, p_, q_: "hidden" if abs(p_[0] - bk) < 1e-9 and abs(q_[0] - bk) < 1e-9
                           else sr, sr, sr)
        # the hood: bedded HOOD_BED_M into the shelf, its eight corners (out, up, along)
        yb, nt, hb = y1 - self.HOOD_BED_M, nf - sg * h["lean_m"], bk + sg * 0.02
        nb = nf + sg * fl
        c = {(f, t, s): P(*((nb if f else hb) if not t else (nt if f else hb),
                            top if t else yb, centre + s * (rt if t else r + fl)))
             for f in (0, 1) for t in (0, 1) for s in (-1, 1)}
        mid = P((nf + hb) / 2, (yb + top) / 2, centre)
        hood = []
        for quad, role in (([c[0, 0, -1], c[1, 0, -1], c[1, 0, 1], c[0, 0, 1]], "hidden"),   # its bed
                           ([c[0, 1, -1], c[1, 1, -1], c[1, 1, 1], c[0, 1, 1]], "cheek"),    # its top
                           ([c[1, 0, -1], c[1, 0, 1], c[1, 1, 1], c[1, 1, -1]], "cheek"),    # its front
                           ([c[0, 0, -1], c[0, 0, 1], c[0, 1, 1], c[0, 1, -1]], "hidden"),   # its back
                           ([c[0, 0, -1], c[1, 0, -1], c[1, 1, -1], c[0, 1, -1]], "cheek"),  # a cheek
                           ([c[0, 0, 1], c[1, 0, 1], c[1, 1, 1], c[0, 1, 1]], "cheek")):     # the other
            ctr = tuple((quad[0][k] + quad[1][k] + quad[2][k] + quad[3][k]) / 4 for k in range(3))
            pl = k5.oriented(quad, role, tuple(ctr[k] - mid[k] for k in range(3)))
            if pl:
                hood.append(pl)
        a0, a1 = sorted((bk, out))
        box = (a0, a1, centre - rh, centre + rh) if axis == "x" else (centre - rh, centre + rh, a0, a1)
        self.gable_dormer_boxes = getattr(self, "gable_dormer_boxes", []) + [box]
        return [shelf, hood]

    EAR_BED_M = 0.05     # T-1881: an eared hood's band is let this far into the face it frames

    def dormer_eared_hood(self, d, k5, axis, sg, nf, back, centre, r, ys, spring):
        """T-1881: a round-headed dormer's eared architrave and hood, as one closed solid for
        the roof's union (1729's, in the 1890 Albertype, the Detroit print and Taylor's
        photograph no. 1445): a band `band_m` broad standing `proud_m` out of the face, up
        each jamb from the face's foot, out at the springing into an ear `ear_m` further and
        `drop_m` deep, and round the arch, its back buried in the roof as the face's is."""
        e = d["eared_hood"]
        b, pr, ear, dr, up = e["band_m"], e["proud_m"], e["ear_m"], e["drop_m"], e.get("rise_m", 0.0)
        # its foot buried under the lower face, short of the face body's own foot (ys - 0.4), so the
        # union meets no coplanar pair there
        lo, ri, ro = ys - 0.37, r - self.EAR_BED_M, r + b
        th = math.asin(min(1.0, up / ro)) / math.pi    # where the ears' top meets the hood's arc
        arc = lambda rad, a0, a1: [(centre + rad * math.cos(math.pi * (a0 + (a1 - a0) * i / 12)),
                                    spring + rad * math.sin(math.pi * (a0 + (a1 - a0) * i / 12))) for i in range(13)]
        ye = spring + up
        outline = ([(centre - ro, lo), (centre - ro, ye - dr), (centre - ro - ear, ye - dr),
                    (centre - ro - ear, ye)] + arc(ro, 1.0 - th, th)
                   + [(centre + ro + ear, ye), (centre + ro + ear, ye - dr), (centre + ro, ye - dr),
                      (centre + ro, lo), (centre + ri, lo)] + arc(ri, 0.0, 1.0) + [(centre - ri, lo)])
        a, c = sorted((back + sg * self.HOOD_BACK_M, nf + sg * pr))
        P = k5.frame(axis)
        ends = ("hidden", "dormer_face") if sg > 0 else ("dormer_face", "hidden")
        out = [k5.extrude(outline, a, c, P, "dormer_face", *ends)]
        if e.get("pediment"):
            out += self.dormer_broken_pediment(e, k5, P, ends, sg, nf, back, centre, ro - b / 2, spring)
        return out

    PEDIMENT_BACK_M = 0.08   # T-1881: a broken pediment's arms stop this far short of the face's
                             # back, off the hood's own back, buried in the roof as it is

    def dormer_broken_pediment(self, e, k5, P, ends, sg, nf, back, centre, rm, spring):
        """T-1881: a hooded dormer's broken pediment, as two closed solids for the roof's union
        (1729's large Prairie dormer, in the 1890 Albertype plate and Taylor's photograph
        no. 1445): each arm a raking cornice `depth_m` deep, rising at `pitch_deg` inward from
        `reach_m` out of the arch's centre, its bottom `foot_m` over the springing, standing
        `proud_m` out of the face, its inner end dying into the hood's band along the band's
        middle arc `rm` (never into the light), so the arch rises through the gap between them."""
        pd = e["pediment"]
        X, f, dp = pd["reach_m"], pd["foot_m"], pd["depth_m"]
        (xb, yb), (xt, yt) = k01_frontage_params.broken_pediment_meets(pd, rm)
        ab, at_ = math.atan2(yb, xb), math.atan2(yt, xt)
        rim = [(rm * math.cos(ab + (at_ - ab) * i / 6), rm * math.sin(ab + (at_ - ab) * i / 6)) for i in range(1, 6)]
        half = [(X, f), (xb, yb)] + rim + [(xt, yt), (X, f + dp)]
        a, c = sorted((back + sg * self.PEDIMENT_BACK_M, nf + sg * pd["proud_m"]))
        return [k5.extrude([(centre + side * x, spring + y) for x, y in half], a, c, P, "dormer_face", *ends)
                for side in (1.0, -1.0)]

    FRAME_PROUD_M = 0.04   # T-1890: a slated face's stone frame stands this far out of it
    FRAME_BED_M = 0.02     # ... and is bedded this far into it

    def dormer_frame(self, d, k5, axis, sg, nf, centre, sill):
        """T-1890: a slated dormer face's pale stone frame round its light, as closed solids for
        the roof's union: a sill, a head and two jambs `frame_m` wide, standing FRAME_PROUD_M
        out of the face round the sash's square outline (1801's, the Taylor print and HABS 1)."""
        fm, sw, sht = d["hood"]["frame_m"], d["sash_width_m"], d["sash_height_m"]
        a, b = sorted((nf - sg * self.FRAME_BED_M, nf + sg * self.FRAME_PROUD_M))
        P = k5.frame(axis)
        x0, x1, y0, y1 = centre - sw / 2, centre + sw / 2, sill, sill + sht
        bars = ([(x0 - fm, y0 - fm), (x1 + fm, y0 - fm), (x1 + fm, y0), (x0 - fm, y0)],     # its sill
                [(x0 - fm, y1), (x1 + fm, y1), (x1 + fm, y1 + fm), (x0 - fm, y1 + fm)],     # its head
                [(x0 - fm, y0), (x0, y0), (x0, y1), (x0 - fm, y1)],                         # a jamb
                [(x1, y0), (x1 + fm, y0), (x1 + fm, y1), (x1, y1)])                         # the other
        ends = ("hidden", "dormer_face") if sg > 0 else ("dormer_face", "hidden")
        return [k5.extrude(q, a, b, P, "dormer_face", *ends) for q in bars]

    def dormer_architrave(self, d, k5, axis, sg, nf, lc, sill):
        """T-1890 (2026-11-06): a flat-capped wall dormer's light in a moulded architrave, as
        closed solids for the roof's union (1801's third storey, HABS photograph 2 and the Taylor
        print): two jambs and a head `band_m` broad standing `proud_m` out of the face round the
        sash's square outline, the head's ends carried `lug_m` past the jambs as lugs `lug_drop_m`
        deep from the head's top, and a sill `sill_depth_m` deep under the light standing
        `sill_proud_m` out and running `sill_ext_m` past the band, each bedded FRAME_BED_M in."""
        ar, sw, sht = d["architrave"], d["sash_width_m"], d["sash_height_m"]
        b, lg, ld = ar["band_m"], ar["lug_m"], ar["lug_drop_m"]
        sd, sx = ar["sill_depth_m"], ar["sill_ext_m"]
        x0, x1, y0, y1 = lc - sw / 2, lc + sw / 2, sill, sill + sht
        P = k5.frame(axis)
        ends = ("hidden", "dormer_face") if sg > 0 else ("dormer_face", "hidden")
        span = lambda proud: sorted((nf - sg * self.FRAME_BED_M, nf + sg * proud))
        bars = [[(x0 - b, y0), (x0, y0), (x0, y1), (x0 - b, y1)],                 # a jamb
                [(x1, y0), (x1 + b, y0), (x1 + b, y1), (x1, y1)],                 # the other
                [(x0 - b, y1), (x1 + b, y1), (x1 + b, y1 + b), (x0 - b, y1 + b)]]  # the head
        if lg > 0:
            bars += [[(x0 - b - lg, y1 + b - ld), (x0 - b, y1 + b - ld), (x0 - b, y1 + b), (x0 - b - lg, y1 + b)],
                     [(x1 + b, y1 + b - ld), (x1 + b + lg, y1 + b - ld), (x1 + b + lg, y1 + b), (x1 + b, y1 + b)]]
        a, c = span(ar["proud_m"])
        out = [k5.extrude(q, a, c, P, "dormer_face", *ends) for q in bars]
        a, c = span(ar["sill_proud_m"])
        out.append(k5.extrude([(x0 - b - sx, y0 - sd), (x1 + b + sx, y0 - sd), (x1 + b + sx, y0),
                               (x0 - b - sx, y0)], a, c, P, "dormer_face", *ends))
        return out

    def crown_dormer_body(self, cr, E, f):
        """T-2404: the crown's round-headed dormer, on the crown's street face, centred on it."""
        g = self.round_dormer_body(cr["dormer"], "street", cr["x1"] + cr["overhang_m"], (cr["z0"] + cr["z1"]) / 2,
                                   cr["lower_rise_m"], cr["lower_pitch_deg"], cr["bulge"], E)
        self.round_dormers.append(g["geom"])
        return g

    def mansard_dormer_bodies(self, m, E):
        """T-2411: the main mansard's lower-face dormers, each on the face the record names."""
        D, W, o = self.p.depth_m, self.p.width_m, self.p.eave_overhang_m
        fascia = {"street": D + o, "rear": -o, "north": -W - o, "south": o}
        out = []
        for d in m.get("dormers", ()):
            if d["face"] == "cant":   # T-3186: a street dormer, turned onto the canted face
                g = self.cant_dormer_body(d, m, E)
                self.round_dormers.append(g["geom"])
                out.append(g)
                continue
            centre = d["along_m"] if self.DORMER_FACES[d["face"]][0] == "z" else -d["along_m"]
            # T-1890: on a leaned street face the body runs back only the side faces' run + 0.3 m,
            # where the face already stands over its head (k01_frontage_params checks it), so it
            # does not reach across the corner's hip into the next face's dormer
            back_at = None
            if d["face"] == "street" and m.get("street_run_m"):
                side_run = m["lower_rise_m"] / math.tan(math.radians(m["lower_pitch_deg"]))
                back_at = fascia["street"] - self.DORMER_FACES["street"][1] * (side_run + 0.3)
            g = self.round_dormer_body(d, d["face"], fascia[d["face"]], centre, m["lower_rise_m"],
                                       k01_frontage_params.face_pitch_at(m, d["face"], d["face_setback_m"]),
                                       m["bulge"], E,
                                       back_at=back_at)
            self.round_dormers.append(g["geom"])
            out.append(g)
        return out

    def front_crown_dormer_bodies(self, cr, E):
        """T-3283: the dormers of a crown over a stretch of the front (1945's corner block): each
        the main mansard's lower-face dormer built on the crown's own face, its fascia `overhang_m`
        out and its rise the crown's, on the street face or turned onto the cant."""
        out = []
        if cr.get("form") == "hip":
            return self.hip_crown_dormer_bodies(cr, E)
        for d in cr["dormers"]:
            if d["face"] == "cant":
                g = self.cant_dormer_body(d, cr, E, o=cr["overhang_m"])
            else:
                g = self.round_dormer_body(d, "street", cr["x1"] + cr["overhang_m"], -d["along_m"],
                                           cr["lower_rise_m"], cr["lower_pitch_deg"], cr["bulge"], E)
            self.round_dormers.append(g["geom"])
            out.append(g)
        return out

    def hip_crown_dormer_bodies(self, cr, E):
        """T-3791: a hipped crown's dormers (2008 Calumet's pointed roof): each the lower-face
        dormer's construction on the crown's straight face — its street end at `end_pitch_deg`
        or a side at `pitch_deg` — rising from the crown's fascia, its body run `back_m` in
        (k01_frontage_params._hip_crown_dormers checked it is buried there)."""
        co, Ec = cr["overhang_m"], cr.get("eave_m", E)
        fascia = {"street": cr["x1"] + co, "south": cr["z1"] + co, "north": cr["z0"] - co}
        out = []
        for d in cr["dormers"]:
            face = d["face"]
            sg = self.DORMER_FACES[face][1]
            pitch = cr["end_pitch_deg"] if face == "street" else cr["pitch_deg"]
            centre = -d["along_m"] if face == "street" else d["along_m"]
            g = self.round_dormer_body(d, face, fascia[face], centre, cr["ridge_m"] - Ec, pitch, 0.0, Ec,
                                       profile="convex", back_at=fascia[face] - sg * d["back_m"])
            self.round_dormers.append(g["geom"])
            out.append(g)
        return out

    def cant_dormer_body(self, d, m, E, o=None):
        """T-3186: the canted corner's dormer: built as a street dormer whose face's fascia line
        crosses the axis at the origin, then turned about the vertical onto the canted face's
        normal and moved to the middle of the face's fascia line, its sash's frame with it. A
        gabled one's plan box goes with its turn (`gable_dormer_turns`), so its cheeks are slated."""
        from . import k05_roofs as k5
        D, W = self.p.depth_m, self.p.width_m
        o = self.p.eave_overhang_m if o is None else o   # T-3283: or a front crown's fascia
        plan = k01_frontage_params.cant_corner_plan(self.p.cant_corner, D, W)
        (u0, v0), (u1, v1) = plan["ends"]
        nx, nz = plan["normal"][0], -plan["normal"][1]
        mx, mz = (u0 + u1) / 2 + nx * o, -(v0 + v1) / 2 + nz * o
        boxes = len(getattr(self, "gable_dormer_boxes", []))
        g = self.round_dormer_body(d, "street", 0.0, 0.0, m["lower_rise_m"], m["lower_pitch_deg"], m["bulge"], E)
        turn = lambda q: (mx + q[0] * nx - q[2] * nz, q[1], mz + q[0] * nz + q[2] * nx)
        vec = lambda q: (q[0] * nx - q[2] * nz, q[1], q[0] * nz + q[2] * nx)
        g["body"] = [k5.Poly([turn(q) for q in pl.v], pl.role) for pl in g["body"]]
        g["recesses"] = [[k5.Poly([turn(q) for q in pl.v], pl.role) for pl in rc] for rc in g["recesses"]]
        for key in ("O", "sill_pt", "top_pt"):
            g["geom"][key] = turn(g["geom"][key])
        g["geom"]["R"] = vec(g["geom"]["R"])
        if len(getattr(self, "gable_dormer_boxes", [])) > boxes:
            self.gable_dormer_turns = getattr(self, "gable_dormer_turns", []) + \
                [(mx, mz, nx, nz, self.gable_dormer_boxes.pop())]
        return g

    def slope_dormer_bodies(self, E, tp):
        """T-2866: the hip's side-slope dormers (1625's on its open south side), each the
        lower-face dormer's construction on the hip's plane: the covering at the fascia's face
        stands `o` of run under the wall head, so a face `face_setback_m` in from it leaves the
        slope where the straight chord says, and its body runs `back_m` in from the wall line."""
        W, o = self.p.width_m, self.p.eave_overhang_m
        fascia = {"north": -W - o, "south": o}
        wall = {"north": -W, "south": 0.0}
        out = []
        for d in self.p.slope_dormers:
            sg = self.DORMER_FACES[d["face"]][1]
            g = self.round_dormer_body(d, d["face"], fascia[d["face"]], d["along_m"], W / 2 * tp,
                                       self.p.roof_pitch_deg, 0.0, E - o * tp, profile="convex",
                                       back_at=wall[d["face"]] - sg * d["back_m"])
            self.round_dormers.append(g["geom"])
            out.append(g)
        return out

    def round_dormer_sash(self, g, conf):
        """A lower-face dormer's K06 sash in the recess the union cut (its reveal is the
        solid's), the face registered as the K01 dormer face it is (T-2404, T-2411; a
        gabled one's square-headed sash, T-2452)."""
        from . import k06_windows
        from archetypes.k01_frontage_params import Opening
        d, O, R = g["d"], g["O"], g["R"]
        head = d.get("head", "round")
        self.instance("k01.wall.dormer_face", "wall", {"length_m": g["width"], "height_m": round(g["top"] - g["ys"], 4),
                                                       "construction": "masonry", "openings": 1, "head": head},
                      {"base": O, "top": g["top_pt"]})
        op = Opening("k01.opening.sash_round" if head == "round" else "k01.opening.sash_flat",
                     "k01.wall.dormer_face", g.get("light_s", g["width"] / 2), g["sill"] - g["ys"],
                     d["sash_width_m"], d["sash_height_m"])
        frame = (O, R, _cross(R, Y))
        seed = self.instance(op.component, "opening", {"clear_width_m": op.width_m, "clear_height_m": op.height_m,
                                                       "k06_variant": d["variant"], "wall": op.wall},
                             {"sill": g["sill_pt"]})
        if not hasattr(self, "_kit"):
            self._kit = k06_windows.load()
        o = k06_windows.Opening(g["variant"], self._kit)
        o.seed = seed
        o.build()
        roles = {r: ("limestone_trim" if m == "stone" else (m or "dormer_stone")) for r, m in self.K06_ROLES.items()}
        self.graft(o, "K06", roles, frame, op, lambda role: (seed, conf), ("reveal",))
        if d.get("ornament"):
            self.dormer_ornament(g, conf)

    #: T-3293: a coping's foot and apex are sunk this far under the rake, so its underside
    #: stands inside the dormer's slated slope behind the face, never on it
    COPING_SINK_M = 0.02

    def dormer_ornament(self, g, conf):
        """T-3293: a gabled lower-face dormer's ornament (`ornament`, k01_frontage_params.
        _dormer_ornament) — 1912 Prairie's Chateauesque stone dormers in its photograph and the
        1883 plate: a stone COPING up both rakes, standing `proud_m` out of the face and running
        `back_m` back over the slated slopes; CROCKETS, hooked leaves standing up off the
        coping's back, `count` a rake between its foot and its apex; a square PINNACLE engaged
        at each edge of the face, from the cornice `rise_m` past the gable's foot, under a cap
        and a pyramid; and a turned FINIAL on the coping's apex. Built after the union in the
        face's own frame (s across from its left edge, y absolute, d out of its plane)."""
        from . import k01_arched_front as af
        from .k01_wall_gable import _pyramid, PIN_CAP_PROUD_M, FINIAL_SINK_M
        d, O, R = g["d"], g["O"], g["R"]
        orn = d["ornament"]
        N = _cross(R, Y)
        Fr = ((O[0], 0.0, O[2]), R, N)
        w, ring, gp = g["width"], d["surround_m"], math.radians(d["gable_pitch_deg"])
        c, eaves, apex = w / 2, g["sill"] + d["sash_height_m"] + ring, g["top"]
        mat = "dormer_stone"
        cp = orn.get("coping")
        if cp:
            h, k0 = cp["width_m"] / math.cos(gp), self.COPING_SINK_M
            d0, d1 = -cp["back_m"], cp["proud_m"]
            cseed = self.instance("k01.roof.dormer_coping", "roof",
                                  {"width_m": cp["width_m"], "proud_m": d1, "back_m": cp["back_m"],
                                   "crockets": 2 * orn.get("crockets", {}).get("count", 0)},
                                  {"apex": g["top_pt"]})
            # the chevron's outline, counter-clockwise from the left foot's underside
            lo = [(0.0, eaves - k0), (c, apex - k0), (w, eaves - k0)]
            hi = [(w, eaves + h - k0), (c, apex + h - k0), (0.0, eaves + h - k0)]
            outline = lo + hi
            for half in ([lo[0], lo[1], hi[1], hi[2]], [lo[1], lo[2], hi[0], hi[1]]):
                af._face(self, mat, Fr, [(s, y, d1) for s, y in half], (0, 0, 1), cseed, conf)
                af._face(self, mat, Fr, [(s, y, d0) for s, y in half], (0, 0, -1), cseed, conf)
            n = len(outline)
            for i in range(n):
                (s0, y0), (s1, y1) = outline[i], outline[(i + 1) % n]
                out = (y1 - y0, -(s1 - s0), 0.0)
                af._face(self, mat, Fr, [(s0, y0, d0), (s1, y1, d0), (s1, y1, d1), (s0, y0, d1)], out, cseed, conf)
            cr = orn.get("crockets")
            if cr:
                # each a hooked leaf rooted in the coping's back, leaning toward the apex, a
                # closed slab across the coping's middle, `size_m` tall off the back
                z, L = cr["size_m"], c / math.cos(gp)
                leaf = [(-0.35, -0.03), (0.35, -0.03), (0.45, 0.55), (0.1, 1.0), (-0.3, 0.7)]
                dm, th = (d0 + d1) / 2, min(z * 0.25, (d1 - d0) / 2 - 0.01)
                for sg, base in ((1.0, (0.0, eaves + h - k0)), (-1.0, (w, eaves + h - k0))):
                    e, nn = (sg * math.cos(gp), math.sin(gp)), (-sg * math.sin(gp), math.cos(gp))
                    for i in range(cr["count"]):
                        f = 0.15 + 0.7 * (i + 0.5) / cr["count"]
                        P0 = (base[0] + e[0] * f * L, base[1] + e[1] * f * L)
                        poly = [(P0[0] + z * (u * e[0] + v * nn[0]), P0[1] + z * (u * e[1] + v * nn[1]))
                                for u, v in leaf]
                        if sg < 0:
                            poly.reverse()   # keep it counter-clockwise across the face
                        from .k01_wall_gable import _prism
                        _prism(self, mat, Fr, poly, dm - th, dm + th, cseed, conf)
                        af._face(self, mat, Fr, [(s, y, dm - th) for s, y in poly], (0, 0, -1), cseed, conf)
        pn = orn.get("pinnacles")
        if pn:
            hw = pn["shaft_m"] / 2
            y0, y1 = g["E"], eaves + pn["rise_m"]
            for s in (0.0, w):
                pseed = self.instance("k01.roof.gable_pinnacle", "roof",
                                      {"shaft_m": pn["shaft_m"], "top_m": round(y1, 4), "cap_m": pn["cap_m"],
                                       "spire_m": pn["spire_m"], "dormer": True},
                                      {"foot": af._P(Fr, s, y0, 0.0)})
                af._box(self, mat, Fr, s - hw, s + hw, y0, y1, -hw, hw, pseed, conf, skip=("bottom", "top"))
                q = hw + PIN_CAP_PROUD_M
                af._box(self, mat, Fr, s - q, s + q, y1, y1 + pn["cap_m"], -q, q, pseed, conf)
                _pyramid(self, mat, Fr, s, 0.0, y1 + pn["cap_m"], hw, y1 + pn["cap_m"] + pn["spire_m"], pseed, conf)
        fn = orn.get("finial")
        if fn:
            ya = apex - FINIAL_SINK_M + ((cp["width_m"] / math.cos(gp) - self.COPING_SINK_M) if cp else 0.0)
            dm = (cp["proud_m"] - cp["back_m"]) / 2 if cp else 0.0
            fseed = self.instance("k01.roof.gable_finial", "roof", {"height_m": fn["height_m"], "radius_m": fn["radius_m"],
                                                                     "dormer": True},
                                  {"foot": af._P(Fr, c, ya, dm)})
            rr, hg = fn["radius_m"], fn["height_m"]
            for (fa, fb, ra_, rb) in ((0.0, 0.2, 0.6, 0.6), (0.2, 0.3, 0.6, 1.0), (0.3, 0.45, 1.0, 0.45),
                                      (0.45, 0.6, 0.45, 0.8), (0.6, 0.7, 0.8, 0.3), (0.7, 1.0, 0.3, 0.03)):
                af._frustum(self, mat, Fr, c, dm, ya + fa * hg, ya + fb * hg, rr * ra_, rr * rb, fseed, conf)

    def dormer_sash(self, roof_seed, d=None, g=None):
        """The dormer's face: a K01 wall component whose surface is the union's, and its
        sash set in the recess the union cut (the reveal is the solid's, K06 the rest).
        T-3301: `d` and `g` name a further street dormer and its geometry (the first's if not)."""
        p = self.p
        d, g = (p.dormer, self.dormer_geom) if d is None else (d, g)
        if d.get("wall_gable"):     # T-2428: its lights, voussoirs, pinnacles and finial
            from . import k01_wall_gable
            return k01_wall_gable.dress(self, roof_seed)
        from archetypes.k01_frontage_params import Opening
        wd, hf = d["width_m"], d["face_height_m"]
        O = (g["xf"], g["ys"], g["zs"])
        R = (0.0, 0.0, -1.0)
        at = d["sash"].get("at_m", [0.0])   # T-3280: a broad dormer's row of lights
        self.instance("k01.wall.dormer_face", "wall", {"length_m": wd, "height_m": hf,
                                                       "thickness_m": d["face_thickness_m"],
                                                       "construction": "masonry", "openings": len(at)},
                      {"base": O, "top": _add(O, _mul(Y, hf))})
        for a in at:
            self.opening(Opening("k01.opening.sash_flat", "k01.wall.dormer_face", wd / 2 - a, d["sash"]["sill_m"],
                                 d["sash"]["width_m"], d["sash"]["height_m"]), (O, R, _cross(R, Y)),
                         d["face_thickness_m"], "dormer_stone", "limestone_trim", cut=True)

    # -- K04 on the K05 graph: caps on ridges and hips, flashing in valleys -------------
    def _line_planes(self, pts, tris, A, B):
        """The covering planes meeting along the line A-B: their normals, in order."""
        L = _sub(B, A)
        LL = _dot(L, L)
        out = []
        for a, b, c, role, n in tris:
            if role != "covering":
                continue
            # a triangle whose edge on the line overlaps A-B: T-2404's crown is cut by the main
            # roof's union mid-hip, so a hip's short piece can lie inside a longer edge
            on = []
            for q in (pts[a], pts[b], pts[c]):
                s = _dot(_sub(q, A), L) / LL
                e = _sub(_sub(q, A), _mul(L, s))
                if _dot(e, e) < 1e-8:
                    on.append(s)
            if len(on) >= 2 and min(on) < 1 - 1e-6 and max(on) > 1e-6 \
                    and not any(_dot(n, m) > 0.9999 for m in out):
                out.append(n)
        return out

    def dress(self, pts, tris, seed, conf):
        k = self.p.roof
        lift = 2 * k["slate_thickness_m"]
        self.dressed = {"ridge": 0, "hip": 0, "valley": 0}
        for line in self.roof_graph["lines"]:
            kind = line["kind"]
            if kind not in ("ridge", "hip", "valley"):
                continue
            A, B = tuple(line["from"]), tuple(line["to"])
            if A[1] > B[1]:
                A, B = B, A                       # A is the low end: the eave's, on a hip
            # T-2370: a mansard's lower hip bends with the face's curve, and K05's graph keeps
            # only its ends, so it is capped a segment at a time, ring corner to ring corner
            # T-2404: a crown's faces meet the main roof's curved faces in a bent valley too
            spans = (self._bent_hip(pts, tris, A, B) if kind == "hip" else self._bent_valley(pts, tris, A, B)) \
                if self.p.mansard and kind in ("hip", "valley") else [(A, B)]
            for A, B in spans:
                ns = self._line_planes(pts, tris, A, B)
                if len(ns) == 1:
                    # T-2866: a SEAM, not a fold — one covering plane on both sides of the line.
                    # The union's BSP splits a face by every other solid's planes, and a split
                    # can leave a sliver whose three corners are all but collinear, so the
                    # normal K05's graph computes from them is noise and it reads a ridge, hip
                    # or valley there (1625's attic face, once its south dormer joined). The
                    # face's own plane says it is flat; there is nothing to cap or flash
                    continue
                if len(ns) != 2:
                    raise ValueError(f"the {kind} {A}-{B} does not part two covering planes ({len(ns)})")
                n1, n2 = ns
                if kind == "valley":
                    self.valley(A, B, n1, n2, lift, seed, conf)
                elif kind == "hip":
                    eaves = tuple(_unit((n[2], 0.0, -n[0])) for n in ns)
                    self.cap(A, B, n1, n2, lift, seed, conf, eave=eaves)
                else:
                    self.cap(A, B, n1, n2, lift + 0.002, seed, conf)
            self.dressed[kind] += 1
        if self.p.dormer:
            self.dormer_flashing(seed, lift)
            for g in getattr(self, "also_dormer_geoms", ()):   # T-3301: the further dormers'
                self.dormer_flashing(seed, lift, g)

    @staticmethod
    def _bent_hip(pts, tris, A, B):
        """The segments of a hip from A up to B through the covering's vertices on its
        vertical plane: one span on a straight hip, a span per ring on a mansard's curved
        lower hip."""
        dx, dz = B[0] - A[0], B[2] - A[2]
        L = math.hypot(dx, dz)
        if L < 1e-9:
            return [(A, B)]
        # the shell's own vertices, unrounded (the graph's ends are rounded to 0.1 mm, too
        # coarse for a span this short to find its planes)
        used = sorted({i for t in tris if t[3] == "covering" for i in t[:3]})
        snap = lambda e: min(used, key=lambda i: math.dist(pts[i], e))
        plane = lambda q: abs((q[0] - A[0]) * dz - (q[2] - A[2]) * dx) / L < 1e-3
        # T-2404: walk the covering's own edges up the hip's vertical plane. Every vertex on
        # that plane used to be chained by height, which held while the hip was the only
        # thing there; a crown joined into the roof leaves intersection vertices on the same
        # plane that are not on the hip, and a chain through them is no line of the roof
        adj = {}
        for t in tris:
            if t[3] == "covering":
                for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
                    adj.setdefault(a, set()).add(b)
                    adj.setdefault(b, set()).add(a)
        cur, end = snap(A), snap(B)
        chain = [cur]
        while cur != end:
            nxt = [j for j in adj.get(cur, ()) if plane(pts[j]) and pts[cur][1] + 1e-6 < pts[j][1] <= pts[end][1] + 1e-4]
            if not nxt:
                break
            cur = min(nxt, key=lambda j: pts[j][1])
            chain.append(cur)
        if chain[-1] != end:
            # T-1890: a hip that bends in plan (a street face leaned back over its knee, 1801's)
            # leaves its vertical plane at the knee: walk the covering's creases instead, as a
            # bent valley is walked, when that path climbs from A all the way to B
            crease = Assembly._bent_valley(pts, tris, A, B)
            if len(crease) > 1 and math.dist(crease[0][0], A) < 1e-3 and math.dist(crease[-1][1], B) < 1e-3:
                return crease
            # no edge path: the old reading, every vertex on the plane
            on = {snap(A), end} | {i for i in used if A[1] + 1e-4 < pts[i][1] < B[1] - 1e-4 and plane(pts[i])}
            chain = sorted(on, key=lambda i: pts[i][1])
        chain = [tuple(pts[i]) for i in chain]
        return list(zip(chain, chain[1:]))

    @staticmethod
    def _bent_valley(pts, tris, A, B):
        """T-2404: the segments of a valley from A up to B along the covering's own creases.
        Where a crown's curved face meets the main mansard's curved face the valley bends at
        every ring of either, and K05's graph keeps only its ends; each step takes the crease
        edge that climbs and comes nearer B."""
        cov = [t for t in tris if t[3] == "covering"]
        faces = {}
        for t in cov:
            n = t[4]
            for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
                faces.setdefault((min(a, b), max(a, b)), []).append(n)
        adj = {}
        for (a, b), ns in faces.items():
            if len(ns) == 2 and _dot(ns[0], ns[1]) < 0.9999:
                adj.setdefault(a, set()).add(b)
                adj.setdefault(b, set()).add(a)
        if not adj:
            return [(A, B)]
        ends = sorted(adj)
        cur = min(ends, key=lambda i: math.dist(pts[i], A))
        end = min(ends, key=lambda i: math.dist(pts[i], B))
        chain = [cur]
        while cur != end:
            nxt = [j for j in adj[cur] if pts[cur][1] + 1e-6 < pts[j][1] <= pts[end][1] + 1e-4
                   and math.dist(pts[j], pts[end]) < math.dist(pts[cur], pts[end])]
            if not nxt:
                return [(A, B)]
            cur = min(nxt, key=lambda j: math.dist(pts[j], pts[end]))
            chain.append(cur)
        chain = [tuple(pts[i]) for i in chain]
        return list(zip(chain, chain[1:]))

    def valley(self, V0, V1, nA, nB, lift, seed, conf):
        """An open valley: a sheet on each plane widening downhill, a crimped rib up the middle."""
        k = self.p.roof
        mat = self._flashing()
        fl = self.prim(mat)
        Lv = _unit(_sub(V1, V0))
        length = math.dist(V0, V1)
        half0 = (k["valley_exposed_at_top_m"] + k["valley_widening_per_m"] * length) / 2
        half1 = k["valley_exposed_at_top_m"] / 2
        rib = _unit(_add(nA, nB))
        for n, other in ((nA, nB), (nB, nA)):
            q = _unit(_cross(n, Lv))
            if _dot(q, other) < 0:
                q = _mul(q, -1)               # up this plane, away from the valley
            a0, a1 = _add(V0, _mul(n, lift)), _add(V1, _mul(n, lift))
            fl.face([a0, a1, _add(a1, _mul(q, half1)), _add(a0, _mul(q, half0))], n,
                    self.basis(mat, a0, Lv, q, seed), conf)
            b0, b1 = _add(a0, _mul(q, 0.012)), _add(a1, _mul(q, 0.012))
            c0, c1 = _add(V0, _mul(rib, lift + k["valley_crimp_m"])), _add(V1, _mul(rib, lift + k["valley_crimp_m"]))
            fl.quad(b0, b1, c1, c0, _add(n, _mul(q, -1)), self.basis(mat, b0, Lv, _unit(_sub(c0, b0)), seed), conf)

    def dormer_flashing(self, seed, lift, g=None):
        """The apron under the face and step flashing up each cheek, on the abutment
        lines the K05 dormer leaves on the street hip (T-3301: `g`, a further dormer's)."""
        p, k = self.p, self.p.roof
        g = self.dormer_geom if g is None else g
        conf = p.worst_conf("roof_form", "roof_pitch_deg", "dormer")
        D, E = p.depth_m, p.eave_m
        tp = math.tan(math.radians(p.roof_pitch_deg))
        n_main = _unit((tp, 1.0, 0.0))
        mat = self._flashing()
        fl = self.prim(mat)
        X = (1.0, 0.0, 0.0)
        xf, ys, zs, zn = g["xf"], g["ys"], g["zs"], g["zn"]
        dd = _unit((1.0, -tp, 0.0))
        a_s = _add((xf, ys, zs + k["step_leg_m"]), _mul(n_main, lift))
        a_n = _add((xf, ys, zn - k["step_leg_m"]), _mul(n_main, lift))
        fl.face([a_s, a_n, _add(a_n, _mul(dd, k["apron_lap_m"])), _add(a_s, _mul(dd, k["apron_lap_m"]))], n_main,
                self.basis(mat, a_s, (0.0, 0.0, -1.0), _mul(dd, -1), seed), conf)
        ux = xf + 0.006
        fl.face([(ux, ys, zs), (ux, ys, zn), (ux, ys + k["apron_upstand_m"], zn), (ux, ys + k["apron_upstand_m"], zs)], X,
                self.basis(mat, (ux, ys, zs), (0.0, 0.0, -1.0), Y, seed), conf)
        # the cheek stands on the hip from the face's foot up to the dormer's soffit
        xl = D - (g["dhs"] - E) / tp
        for sgn, z_e in ((1.0, zs), (-1.0, zn)):
            f0 = _add((xf, ys, z_e), _mul(n_main, lift + 0.002))
            f1 = _add((xl, g["dhs"], z_e), _mul(n_main, lift + 0.002))
            Ls = _unit(_sub(f1, f0))
            out = (0.0, 0.0, sgn)
            fl.face([f0, f1, _add(f1, _mul(out, k["step_leg_m"])), _add(f0, _mul(out, k["step_leg_m"]))], n_main,
                    self.basis(mat, f0, Ls, out, seed), conf)
            u0, u1 = (xf, ys, z_e + sgn * 0.006), (xl, g["dhs"], z_e + sgn * 0.006)
            up = (0.0, min(k["step_upstand_m"], g["dhs"] - ys), 0.0)
            fl.face([u0, u1, _add(u1, up), _add(u0, up)], out, self.basis(mat, u0, Ls, Y, seed), conf)

    def _flashing(self):
        return "k04_" + self.p.roof["flashing"]

    # -- caps: a copper roll on wood, its flanges dressed over the top courses ----------
    def cap(self, A, B, n1, n2, lift, seed, conf, eave=None):
        k = self.p.roof
        mat = self._flashing()
        pr = self.prim(mat)
        L = _unit(_sub(B, A))
        w = k["cap_flange_m"]
        for i, (n, e) in enumerate(((n1, eave[0] if eave else None), (n2, eave[1] if eave else None))):
            q = _unit(_cross(n, L))
            if q[1] > 0:
                q = _mul(q, -1)  # into the plane: downhill from a convex hip or ridge
            a0, b0 = _add(A, _mul(n, lift)), _add(B, _mul(n, lift))
            a1, b1 = _add(a0, _mul(q, w)), _add(b0, _mul(q, w))
            if e is not None:
                # trim the flange's outer edge to the eave line through A
                # solve a1 + t L = a0 + u e  (both lines lie in the lifted plane)
                d = _sub(a0, a1)
                LL, Le, ee = _dot(L, L), _dot(L, e), _dot(e, e)
                dL, de = _dot(d, L), _dot(d, e)
                den = LL * ee - Le * Le
                t = (dL * ee - de * Le) / den
                a1 = _add(a1, _mul(L, t))
            pr.face([a0, b0, b1, a1], n, self.basis(mat, a0, L, q, seed), conf)
        # the roll: an arc over the line on the flanges' bisector
        bis = _unit(_add(n1, n2))
        side = _unit(_cross(L, bis))
        rr = k["cap_roll_diameter_m"] / 2
        c0, c1 = _add(A, _mul(bis, lift + rr * 0.4)), _add(B, _mul(bis, lift + rr * 0.4))
        angs = [math.radians(-105 + 35 * j) for j in range(7)]
        ring = [_add(_mul(bis, math.cos(t) * rr), _mul(side, math.sin(t) * rr)) for t in angs]
        for j in range(len(ring) - 1):
            mid = _unit(_add(ring[j], ring[j + 1]))
            pr.quad(_add(c0, ring[j]), _add(c1, ring[j]), _add(c1, ring[j + 1]), _add(c0, ring[j + 1]), mid,
                    self.basis(mat, _add(c0, ring[j]), L, _unit(_sub(ring[j + 1], ring[j])), seed), conf)
        for c, nn in ((c0, _mul(L, -1)), (c1, L)):
            pr.face([_add(c, r) for r in ring], nn, self.basis(mat, c, side, bis, seed), conf)

    # -- rainwater: gutter, brackets, outlets, downpipes, shoes, splash stones -----------
    def cant_gutter(self, A):
        """T-3186: the eave gutter's runs round a house with a canted corner: the wall line's five
        sides (the face between the two walls it cuts) each moved `A` out, as rainwater() reads
        them — each run's start, direction, outward side and length, the run each wall's pipes
        stand on, and how far along it that wall's s = 0 stands."""
        D, W = self.p.depth_m, self.p.width_m
        line = [(D, 0.0), (D, -W), (0.0, -W), (0.0, 0.0)]
        names = ["k01.wall.street_front", "k01.wall.side.north", "k01.wall.rear_service", "k01.wall.side.south"]
        origin = dict(zip(names, line))
        if (self.p.round_corner or {}).get("to_eave"):
            # T-3314: or round a round carried to the eave, on the arc's facets: the wall line's
            # sides with the round's chain between the two walls it replaces the corner of
            rc = self.p.round_corner
            arc = k01_frontage_params.round_corner_arc(rc, D, W, 0.0)
            more = len(arc) - 1
            i = 1 if rc["corner"] == "north" else 0
            line[i:i + 1] = arc
            if i == 0:   # the south corner: the front starts at the arc's end, the arc closes the loop
                line = line[len(arc) - 1:] + line[:len(arc) - 1]
            at = 1 if i == 1 else 4
            names[at:at] = [k01_frontage_params.ROUND_WALL] * more
        else:
            (u0, v0), (u1, v1) = k01_frontage_params.cant_corner_plan(self.p.cant_corner, D, W)["ends"]
            i = 1 if self.p.cant_corner["corner"] == "north" else 0
            line[i:i + 1] = [(u0, -v0), (u1, -v1)]
            if i == 0:   # the south corner: the front starts at the face's end, the face closes the loop
                line = line[1:] + line[:1]
            names.insert(1 if i == 1 else 4, k01_frontage_params.CANT_WALL)
        n = len(line)
        sides = []
        for j in range(n):
            (ax, az), (bx, bz) = line[j], line[(j + 1) % n]
            L = math.hypot(bx - ax, bz - az)
            d = ((bx - ax) / L, (bz - az) / L)
            o = (-d[1], d[0])                               # outward: the wall line runs clockwise from above
            sides.append(((ax + o[0] * A, az + o[1] * A), d, o))
        corners = []
        for j in range(n):
            (pa, da, _), (pb, db, _) = sides[j - 1], sides[j]
            den = da[0] * db[1] - da[1] * db[0]
            t = ((pb[0] - pa[0]) * db[1] - (pb[1] - pa[1]) * db[0]) / den
            corners.append((pa[0] + da[0] * t, pa[1] + da[1] * t))
        lens = [math.hypot(corners[(j + 1) % n][0] - corners[j][0], corners[(j + 1) % n][1] - corners[j][1])
                for j in range(n)]
        dirs = [(d[0], 0.0, d[1]) for _, d, _ in sides]
        outs = [(o[0], 0.0, o[1]) for _, _, o in sides]
        side_of = {w: j for j, w in enumerate(names)}
        lead = {w: (origin[w][0] - corners[side_of[w]][0]) * dirs[side_of[w]][0]
                + (origin[w][1] - corners[side_of[w]][1]) * dirs[side_of[w]][2] for w in origin}
        return corners, dirs, outs, lens, side_of, lead

    def rainwater(self, ye, yf, seed):
        p, r = self.p, self.p.rainwater
        if not r["downpipes"]:   # T-2919: a gable's front pipes alone, each from its own head
            self.rain_runs = []
            for x in r["front_pipes"]:
                self.front_pipe(x, "k04_" + r["fabric"], r["pipe_diameter_m"] / 2,
                                math.radians(r["shoe_kick_deg"]), p.worst_conf("rainwater", "eave_overhang_m"), seed)
            return
        D, W, o = p.depth_m, p.width_m, p.eave_overhang_m
        conf = p.worst_conf("rainwater", "eave_overhang_m")
        mat = "k04_" + r["fabric"]
        ri = r["gutter_diameter_m"] / 2
        ro = ri + 0.004
        c = ro + 0.006                        # axis off the fascia: room for the bracket's band
        A = o + c
        corners = [(D + A, A), (D + A, -W - A), (-A, -W - A), (-A, A)]          # SE NE NW SW, (x, z)
        dirs = [(0.0, 0.0, -1.0), (-1.0, 0.0, 0.0), (0.0, 0.0, 1.0), (1.0, 0.0, 0.0)]
        outs = [(1.0, 0.0, 0.0), (0.0, 0.0, -1.0), (-1.0, 0.0, 0.0), (0.0, 0.0, 1.0)]
        lens = [W + 2 * A, D + 2 * A, W + 2 * A, D + 2 * A]
        side_of = {"k01.wall.street_front": 0, "k01.wall.side.north": 1, "k01.wall.rear_service": 2,
                   "k01.wall.side.south": 3}
        lead = {w: A for w in side_of}       # how far along its run a wall's s = 0 stands
        if p.cant_corner or (p.round_corner or {}).get("to_eave"):   # T-3314: or a round's arc
            corners, dirs, outs, lens, side_of, lead = self.cant_gutter(A)
        n_runs = len(lens)
        starts = [sum(lens[:i]) for i in range(n_runs)]
        P = sum(lens)
        outlets = sorted(starts[side_of[x["wall"]]] + lead[x["wall"]] + x["s_m"] for x in r["downpipes"])
        gaps = [((outlets[(i + 1) % len(outlets)] - outlets[i]) % P) or P for i in range(len(outlets))]
        highs = [(outlets[i] + gaps[i] / 2) % P for i in range(len(outlets))]
        reach = max(gaps) / 2
        self.rain_runs = [round(g, 3) for g in gaps]   # read by the emitter's extras
        y_top = ye - 0.06
        y_low = y_top - r["fall"] * reach

        def cyc(a, b):
            d = abs(a - b) % P
            return min(d, P - d)

        def y_at(sv):
            return y_low + r["fall"] * min(cyc(sv, x) for x in outlets)

        def at(sv):
            sv %= P
            i = max(j for j in range(n_runs) if starts[j] <= sv + 1e-9)
            t = sv - starts[i]
            cx, cz = corners[i]
            return (cx + dirs[i][0] * t, y_at(sv), cz + dirs[i][2] * t), i, t

        n_seg = 8
        secs = [k_ * math.pi / n_seg for k_ in range(n_seg + 1)]

        def ring(sv, rad):
            pt, i, t = at(sv)
            out = outs[i]
            if t < 1e-6:  # a corner: the mitre between the side before and this one
                prev = outs[(i - 1) % n_runs]
                out = (out[0] + prev[0], 0.0, out[2] + prev[2])
                if p.cant_corner:   # T-3186: a canted corner's 135-degree turns, mitred true
                    k_ = 2.0 / (out[0] * out[0] + out[2] * out[2])
                    out = (out[0] * k_, 0.0, out[2] * k_)
            return [(pt[0] - math.cos(a) * rad * out[0], pt[1] - math.sin(a) * rad, pt[2] - math.cos(a) * rad * out[2])
                    for a in secs], pt

        # T-2778: the gutter stops in the cants of an oriel carried through the eave, each
        # end run into its wall where the gutter's outer lip meets it, and no hanger stands
        # inside it
        dead = []
        for b in p.bays:
            if b.get("through_eave"):
                q = self.through_eave_plan(b, self.THROUGH_EAVE_INSET_M)
                zo = A + ro + 0.01
                xs = [a[0] + (zo - a[1]) / (b_[1] - a[1]) * (b_[0] - a[0]) for a, b_ in zip(q, q[1:])
                      if (a[1] - zo) * (b_[1] - zo) < 0]
                if len(xs) != 2:
                    raise ValueError(f"{b['id']}: the gutter's lip at {zo:.3f} m out does not cross its cants")
                dead.append((A + min(xs), A + max(xs)))
        # T-3047: and across a shallow pavilion carried up past the eave, from its cheek to its
        # face round a corner it is flush with, each end stopped (`stop_ends`)
        stop_ends = []
        for b, s0, s1, proud, _ in self.shallow_bays():
            d0 = starts[3] + D + A + proud if b.get("flush_corner") == "left" else A + s0
            d1 = starts[1] + A - proud if b.get("flush_corner") == "right" else A + s1
            if b["wall"] != "k01.wall.street_front":
                # T-1890: on a side wall's own run, round a corner onto the run before or after it
                i = side_of[b["wall"]]
                d0 = (starts[i - 1] + lens[i - 1] - A + proud if b.get("flush_corner") == "left"
                      else starts[i] + lead[b["wall"]] + s0)
                d1 = (starts[(i + 1) % n_runs] + A - proud if b.get("flush_corner") == "right"
                      else starts[i] + lead[b["wall"]] + s1)
            ch = k01_frontage_params.chamfer_of(b)   # T-3048: round a chamfer, at its back
            if ch is not None:
                d0, d1 = (starts[3] + D + A - ch[2], d1) if ch[0] == "left" else (d0, starts[1] + A + ch[2])
            if d0 > d1:
                dead += [(d0, P), (0.0, d1)]
            else:
                dead.append((d0, d1))
            stop_ends += [(d0 % P, 1.0), (d1 % P, -1.0)]
        # T-3294: and across a wall gable carried up through the eave, from cheek to cheek, each
        # end stopped where the eave box stops (shallow_bay_cutters)
        for b in p.bays:
            if b.get("gable_through_eave"):
                d0, d1 = A + b["span_m"][0], A + b["span_m"][1]
                dead.append((d0, d1))
                stop_ends += [(d0 % P, 1.0), (d1 % P, -1.0)]
        if (p.shaped_gable or {}).get("takes_gutter"):
            # T-2889: no gutter across a front carried up as a shaped gable: the street run is
            # not built and each side run dies into the gable's base at its back (k01_shaped_gable)
            xb = self.shaped_gable_geom["xb"]
            run_on = p.shaped_gable.get("run_on")
            if run_on:   # T-3365: the high-s side run stops at the run-on's cheek, closed there
                d1 = starts[1] + A + run_on["back_m"]
                dead += [(starts[3] + xb + A, P), (0.0, d1)]
                stop_ends.append((d1 % P, -1.0))
            elif p.shaped_gable.get("flush"):
                # T-3716: a flush gable's flank eaves stop at the front's plane, so each side run
                # stops there too, closed with an end cap
                from . import k01_shaped_gable
                xc = self.shaped_gable_geom["xf"] - k01_shaped_gable.FLUSH_CUT_M - 0.005
                d0, d1 = starts[3] + xc + A, starts[1] + D + A - xc
                dead += [(d0, P), (0.0, d1)]
                stop_ends += [(d0 % P, 1.0), (d1 % P, -1.0)]
            else:
                dead += [(starts[3] + xb + A, P), (0.0, starts[1] + D + A - xb)]
        # T-3384: and none along a wall carried up through the mansard, the same way
        for spp in [x for x in [(p.mansard or {}).get("side_parapet")] if x] + k01_mansard_walled.wall_ends(p):
            # T-3061: no gutter along a side wall carried up as a parapet: the runs beside it
            # stop at the wall's outer plane, each end stopped where the run beside it is live
            i = 3 if spp["wall"] == "south" else 1
            d0, d1 = starts[i] - A, starts[i] + lens[i] + A
            live = lambda sv: not any(a - 1e-6 <= sv % P <= b + 1e-6 for a, b in dead)
            for sv, sign in ((d0, 1.0), (d1 % P, -1.0)):
                if live(sv - sign * 0.01):
                    stop_ends.append((sv % P, sign))
            dead += [(d0, P), (0.0, d1 - P)] if d1 > P else [(d0, d1)]
        if (p.mansard or {}).get("straight"):   # T-2995: no gutter along a straight wall's head
            from . import k01_mansard_straight
            more, ends = k01_mansard_straight.gutter_dead(p, A, starts, P)
            dead += more
            stop_ends += ends
        stations = sorted({*(round(x % P, 6) for x in starts), *(round(x, 6) for x in outlets),
                           *(round(x, 6) for x in highs), *(round(x, 6) for d in dead for x in d)})
        pr = self.prim(mat)
        for a_, b_ in zip(stations, stations[1:] + [stations[0] + P]):
            if any(d0 - 1e-6 <= (a_ + b_) / 2 <= d1 + 1e-6 for d0, d1 in dead):
                continue
            (Ro, pa), (Rb, pb) = ring(a_, ro), ring(b_, ro)
            Ri, Rj = ring(a_, ri)[0], ring(b_, ri)[0]
            along = _unit(_sub(pb, pa))
            for j in range(n_seg):
                mo = _sub(_mul(_add(Ro[j], Ro[j + 1]), 0.5), pa)
                pr.quad(Ro[j], Rb[j], Rb[j + 1], Ro[j + 1], mo,
                        self.basis(mat, Ro[j], along, _unit(_sub(Ro[j + 1], Ro[j])), seed), conf)
                pr.quad(Ri[j], Rj[j], Rj[j + 1], Ri[j + 1], _mul(mo, -1),
                        self.basis(mat, Ri[j], along, _unit(_sub(Ri[j + 1], Ri[j])), seed), conf)
            for j in (0, n_seg):  # the two rims, inner skin to outer
                pr.quad(Ri[j], Rj[j], Rb[j], Ro[j], Y, self.basis(mat, Ri[j], along, _unit(_sub(Ro[j], Ri[j])), seed), conf)
        for sv, sign in stop_ends:   # T-3047: a stop end, the half-round closed across its lips
            arc, _ = ring(sv, ro)
            i = max(j for j in range(n_runs) if starts[j] <= sv + 1e-9)
            n = _mul(dirs[i], sign)
            pr.face(arc, n, self.basis(mat, arc[0], _unit(_sub(arc[-1], arc[0])), Y, seed), conf)
        # wrought-iron hangers at the bracket spacing, a band under the gutter and a leg
        # up the fascia, clear of the outlets
        iron = self.prim("iron")
        bw = r["bracket_section_m"][0] / 2
        rb = ro + r["bracket_section_m"][1] * 0.6
        for i in range(n_runs):
            t = 0.30
            while t < lens[i] - 0.30:
                sv = starts[i] + t
                t += r["bracket_spacing_m"]
                if min(cyc(sv, x) for x in outlets) < 0.15 or any(d0 - 0.1 <= sv <= d1 + 0.1 for d0, d1 in dead):
                    continue
                pt, _, _ = at(sv)
                d, out = dirs[i], outs[i]
                band = [(pt[0] - math.cos(a) * rb * out[0], pt[1] - math.sin(a) * rb, pt[2] - math.cos(a) * rb * out[2])
                        for a in secs]
                for j in range(n_seg):
                    m0, m1 = band[j], band[j + 1]
                    mo = _sub(_mul(_add(m0, m1), 0.5), pt)
                    iron.quad(_add(m0, _mul(d, -bw)), _add(m0, _mul(d, bw)), _add(m1, _mul(d, bw)), _add(m1, _mul(d, -bw)),
                              mo, self.basis("iron", m0, d, _unit(_sub(m1, m0)), seed), conf)
                leg0 = band[0]
                leg1 = (leg0[0], min(leg0[1] + 0.06, ye - 0.01), leg0[2])
                iron.face([_add(leg0, _mul(d, -bw)), _add(leg0, _mul(d, bw)), _add(leg1, _mul(d, bw)), _add(leg1, _mul(d, -bw))],
                          out, self.basis("iron", leg0, d, Y, seed), conf)
        # an outlet, a swan neck back under the soffit, the pipe down the wall, a shoe
        # kicked out over a splash stone: every pipe ends at ground
        walls = {"k01.wall.street_front": ((D, 0.0, 0.0), (0.0, 0.0, -1.0)),
                 "k01.wall.rear_service": ((0.0, 0.0, -W), (0.0, 0.0, 1.0)),
                 "k01.wall.side.south": ((0.0, 0.0, 0.0), (1.0, 0.0, 0.0)),
                 "k01.wall.side.north": ((D, 0.0, -W), (-1.0, 0.0, 0.0))}   # T-2753
        rp = r["pipe_diameter_m"] / 2
        kick = math.radians(r["shoe_kick_deg"])
        for x in r["downpipes"]:
            if x.get("shared"):   # T-3384: the neighbour's pipe, on the party wall's line
                continue
            O, R = walls[x["wall"]]
            N = _cross(R, Y)
            # clear of anything proud of the wall: the street front's belt courses
            off = r["pipe_offset_from_wall_m"] + (0.05 if x["wall"] == "k01.wall.street_front" else 0.0)
            lat = off + rp
            base = _add(O, _mul(R, x["s_m"]))
            sv = starts[side_of[x["wall"]]] + lead[x["wall"]] + x["s_m"]
            gy = y_at(sv)
            at_wall = lambda l, y: (base[0] + N[0] * l, y, base[2] + N[2] * l)
            p0 = at_wall(A, gy - ro + 0.002)
            p1 = at_wall(A, gy - ro - 0.12)
            p2 = at_wall(lat, p1[1] - (A - lat))
            # the shoe's lowest lip, not its axis, stands end_above_grade over the ground
            y4 = r["shoe_end_above_grade_m"] + rp * math.cos(kick)
            y3 = y4 + r["shoe_length_m"] * math.sin(kick)
            p3 = at_wall(lat, y3)
            p4 = at_wall(lat + r["shoe_length_m"] * math.cos(kick), y4)
            if p2[1] > yf - 0.05:
                raise ValueError("a swan neck runs into the soffit")
            self.tube(mat, [p0, p1, p2, p3, p4], rp, R, seed, conf, cap_end=True)
            # straps, every strap spacing down the straight run
            yy = p2[1] - 0.4
            while yy > p3[1] + 0.3:
                c0 = at_wall(lat, yy)
                band = [_add(c0, _add(_mul(R, math.cos(a) * (rp + 0.004)), _mul(N, math.sin(a) * (rp + 0.004))))
                        for a in [2 * math.pi * j / 8 for j in range(9)]]
                for j in range(8):
                    mo = _sub(_mul(_add(band[j], band[j + 1]), 0.5), c0)
                    iron.quad(band[j], band[j + 1], _add(band[j + 1], (0.0, 0.03, 0.0)), _add(band[j], (0.0, 0.03, 0.0)),
                              mo, self.basis("iron", band[j], _unit(_sub(band[j + 1], band[j])), Y, seed), conf)
                yy -= r["strap_spacing_m"]
            # the splash stone the shoe discharges onto, its bottom on the ground
            st = self.prim("stoop_stone")
            l0, l1 = lat + 0.05, lat + r["shoe_length_m"] * math.cos(kick) + 0.30
            s0, s1 = -0.17, 0.17
            h = 0.04
            Q = lambda l, s, y: _add(at_wall(l, y), _mul(R, s))
            bt = self.basis("stoop_stone", Q(l0, s0, h), R, N, seed)
            st.face([Q(l0, s0, h), Q(l0, s1, h), Q(l1, s1, h), Q(l1, s0, h)], Y, bt, conf)
            bs = self.basis("stoop_stone", Q(l0, s0, 0), R, Y, seed)
            st.face([Q(l1, s0, 0), Q(l1, s1, 0), Q(l1, s1, h), Q(l1, s0, h)], N, bs, conf)
            st.face([Q(l0, s0, 0), Q(l0, s1, 0), Q(l0, s1, h), Q(l0, s0, h)], _mul(N, -1), bs, conf)
            be = self.basis("stoop_stone", Q(l0, s0, 0), N, Y, seed)
            st.face([Q(l0, s0, 0), Q(l1, s0, 0), Q(l1, s0, h), Q(l0, s0, h)], _mul(R, -1), be, conf)
            st.face([Q(l0, s1, 0), Q(l1, s1, 0), Q(l1, s1, h), Q(l0, s1, h)], R, be, conf)
        for x in r.get("front_pipes", []):
            self.front_pipe(x, mat, rp, kick, conf, seed)

    def front_pipe(self, x, mat, rp, kick, conf, seed):
        """T-2953: a pipe down the street front from its own rainwater head (no eave gutter
        reaches it): a box head `head_m` up, the pipe straight down the face `proud_m` before
        the main front, strapped, to a shoe kicked out over a splash stone at grade, or (a
        `foot_m` over grade) over the lower roof it discharges onto.

        T-2997: `on: "return"` stands it on a projection's high-s return instead, `s_m` that
        face and `proud_m` its place along it: the same pipe built in the return's own frame
        (the front's turned a quarter about the vertical), so a front pipe is unchanged."""
        p, r = self.p, self.p.rainwater
        R, N = (0.0, 0.0, -1.0), (1.0, 0.0, 0.0)
        if x.get("on") == "return":
            P = lambda l, y, z: (z, y, -l)            # l off the return (+s), z along it (u)
            V = lambda v: (v[2], v[1], -v[0])
            lat = x["s_m"] + r["pipe_offset_from_wall_m"] + 0.05 + rp
            zc = p.depth_m + x["proud_m"]
        else:
            P = lambda l, y, z: (l, y, z)
            V = lambda v: v
            lat = p.depth_m + x["proud_m"] + r["pipe_offset_from_wall_m"] + 0.05 + rp
            zc = -x["s_m"]
        R_, N_ = V(R), V(N)
        at_wall = lambda l, y: P(l, y, zc)
        hw, hh, hd = 0.14, 0.24, 0.09               # the head: half its width, its height, half its depth
        y_head = x["head_m"] - hh
        y4 = x["foot_m"] + r["shoe_end_above_grade_m"] + rp * math.cos(kick)
        y3 = y4 + r["shoe_length_m"] * math.sin(kick)
        self.tube(mat, [at_wall(lat, y_head + 0.02), at_wall(lat, y3),
                        at_wall(lat + r["shoe_length_m"] * math.cos(kick), y4)], rp, R_, seed, conf, cap_end=True)
        hp = self.prim(mat)
        lo, hi = (lat - hd, lat + hd), (y_head, x["head_m"])
        z0, z1 = zc - hw, zc + hw
        bx = P
        b = self.basis(mat, at_wall(lat, y_head), R_, Y, seed)
        hp.face([bx(lo[1], hi[0], z1), bx(lo[1], hi[0], z0), bx(lo[1], hi[1], z0), bx(lo[1], hi[1], z1)], N_, b, conf)
        hp.face([bx(lo[0], hi[0], z0), bx(lo[1], hi[0], z0), bx(lo[1], hi[1], z0), bx(lo[0], hi[1], z0)], R_, b, conf)
        hp.face([bx(lo[1], hi[0], z1), bx(lo[0], hi[0], z1), bx(lo[0], hi[1], z1), bx(lo[1], hi[1], z1)],
                _mul(R_, -1), b, conf)
        hp.face([bx(lo[0], hi[0], z0), bx(lo[0], hi[0], z1), bx(lo[1], hi[0], z1), bx(lo[1], hi[0], z0)],
                (0.0, -1.0, 0.0), b, conf)
        hp.face([bx(lo[0], hi[1], z1), bx(lo[0], hi[1], z0), bx(lo[1], hi[1], z0), bx(lo[1], hi[1], z1)], Y, b, conf)
        iron = self.prim("iron")
        yy = y_head - 0.4
        while yy > y3 + 0.3:
            c = at_wall(lat, yy)
            band = [_add(c, _add(_mul(R_, math.cos(a) * (rp + 0.004)), _mul(N_, math.sin(a) * (rp + 0.004))))
                    for a in [2 * math.pi * j / 8 for j in range(9)]]
            for j in range(8):
                mo = _sub(_mul(_add(band[j], band[j + 1]), 0.5), c)
                iron.quad(band[j], band[j + 1], _add(band[j + 1], (0.0, 0.03, 0.0)), _add(band[j], (0.0, 0.03, 0.0)),
                          mo, self.basis("iron", band[j], _unit(_sub(band[j + 1], band[j])), Y, seed), conf)
            yy -= r["strap_spacing_m"]
        if x["foot_m"] > 0.0:
            return
        st = self.prim("stoop_stone")
        l0, l1 = lat + 0.05, lat + r["shoe_length_m"] * math.cos(kick) + 0.30
        s0, s1, h = -0.17, 0.17, 0.04
        Q = lambda l, s, y: _add(at_wall(l, y), _mul(R_, s))
        bt = self.basis("stoop_stone", Q(l0, s0, h), R_, N_, seed)
        st.face([Q(l0, s0, h), Q(l0, s1, h), Q(l1, s1, h), Q(l1, s0, h)], Y, bt, conf)
        bs = self.basis("stoop_stone", Q(l0, s0, 0), R_, Y, seed)
        st.face([Q(l1, s0, 0), Q(l1, s1, 0), Q(l1, s1, h), Q(l1, s0, h)], N_, bs, conf)
        st.face([Q(l0, s0, 0), Q(l0, s1, 0), Q(l0, s1, h), Q(l0, s0, h)], _mul(N_, -1), bs, conf)
        be = self.basis("stoop_stone", Q(l0, s0, 0), N_, Y, seed)
        st.face([Q(l0, s0, 0), Q(l1, s0, 0), Q(l1, s0, h), Q(l0, s0, h)], _mul(R_, -1), be, conf)
        st.face([Q(l0, s1, 0), Q(l1, s1, 0), Q(l1, s1, h), Q(l0, s1, h)], R_, be, conf)

    def tube(self, mat, path, rad, ref, seed, conf, cap_end=False, sides=8):
        """A round pipe along a polyline lying in a plane normal to `ref`: rings mitred
        on the bisector at every bend, so each side is a planar strip."""
        pr = self.prim(mat)
        dirs = [_unit(_sub(b, a)) for a, b in zip(path, path[1:])]
        angs = [2 * math.pi * j / sides for j in range(sides + 1)]
        rings = []
        for i, J in enumerate(path):
            d_in = dirs[max(i - 1, 0)]
            d_out = dirs[min(i, len(dirs) - 1)]
            d = d_out if i < len(dirs) else d_in
            e2 = _unit(_cross(d, ref))
            m = _unit(_add(d_in, d_out))
            pts = []
            for a in angs:
                q = _add(_mul(ref, math.cos(a) * rad), _mul(e2, math.sin(a) * rad))
                # slide along the segment's own axis onto the mitre plane
                q = _sub(q, _mul(d, _dot(q, m) / _dot(d, m)))
                pts.append(_add(J, q))
            rings.append(pts)
        for i, d in enumerate(dirs):
            A_, B_ = rings[i], rings[i + 1]
            for j in range(sides):
                mo = _sub(_mul(_add(A_[j], A_[j + 1]), 0.5), path[i])
                pr.quad(A_[j], B_[j], B_[j + 1], A_[j + 1], mo,
                        self.basis(mat, A_[j], d, _unit(_sub(A_[j + 1], A_[j])), seed), conf)
        if cap_end:
            self.prim("backing").face(rings[-1][:-1], dirs[-1], self.basis("backing", path[-1], ref, Y, seed), conf)


# T-2313: what the joined roof is welded on before it is emitted. A K15 apron's planes, 6 and
# 10 mm off a stack's face, cut contour lines across the whole slope, and where they cross a
# hip the union leaves points a millimetre or so apart. The contract reads every tier on a
# 1 mm grid (k01_contract.json measures.quantum_m), and two points can share one of its cells
# only if they lie within its diagonal (sqrt(3) mm); the web tier's 16-bit positions move a
# point by a fraction of a millimetre more. So the shell is welded at 2 mm, which no part of
# the roof is built finer than (the thinnest is K15's 6 mm flashing).
SHELL_WELD_M = 0.002


def _clip_half(poly, k, value, sign):
    """T-2841: a convex polygon cut to the side of the plane `coordinate k = value` that
    `sign` points to (+1 keeps k >= value, -1 keeps k <= value); [] when none of it is."""
    if value in (math.inf, -math.inf):
        return list(poly) if (sign > 0) == (value < 0) else []
    out = []
    for i, p in enumerate(poly):
        q = poly[(i + 1) % len(poly)]
        dp, dq = sign * (p[k] - value), sign * (q[k] - value)
        if dp >= -1e-9:
            out.append(p)
        if (dp > 1e-9 and dq < -1e-9) or (dp < -1e-9 and dq > 1e-9):
            s_ = dp / (dp - dq)
            out.append(tuple(a + (b - a) * s_ for a, b in zip(p, q)))
    return out


def _poly_area(poly):
    """T-2841: a planar polygon's area (Newell)."""
    n = (0.0, 0.0, 0.0)
    for i, a in enumerate(poly):
        b = poly[(i + 1) % len(poly)]
        n = _add(n, ((a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1])))
    return math.sqrt(_dot(n, n)) / 2


def _weld_shell(pts, tris):
    """Merge the shell's points that lie within SHELL_WELD_M of each other (into the lowest
    index) and drop the triangles that collapse: the edge collapse a 1 mm quantum would
    otherwise read as a degenerate face, and flip what is left flat into its neighbour
    (_flip_slivers). The roof gate (check_roof_kit.py) proves the result still closed and one
    shell."""
    cell = {}
    for i, p in enumerate(pts):
        cell.setdefault(tuple(math.floor(c / SHELL_WELD_M) for c in p), []).append(i)
    root = list(range(len(pts)))

    def find(i):
        while root[i] != i:
            root[i] = root[root[i]]
            i = root[i]
        return i
    for key, ids in cell.items():
        near = [j for d in itertools.product((-1, 0, 1), repeat=3)
                for j in cell.get((key[0] + d[0], key[1] + d[1], key[2] + d[2]), ())]
        for i in ids:
            for j in near:
                if j < i and math.dist(pts[i], pts[j]) <= SHELL_WELD_M:
                    a, b = find(i), find(j)
                    if a != b:
                        root[max(a, b)] = min(a, b)
    if all(find(i) == i for i in range(len(pts))):
        return _flip_slivers(pts, tris)
    out = []
    for a, b, c, role, n in tris:
        a, b, c = find(a), find(b), find(c)
        if len({a, b, c}) == 3:
            out.append((a, b, c, role, n))
    return _flip_slivers(pts, out)


SLIVER_AREA_M2 = 1e-6   # the roof gate's min_triangle_area_m2 (k05_roofs.json measure)


def _flip_slivers(pts, tris):
    """T-1881: a flat triangle the weld left — its third point on its long edge, further from
    either end than SHELL_WELD_M (K05's plain fan of a BSP fragment whose run carries a point a
    hair off straight: 1729's 18th Street mansard beside its u 5.2 dormer, 2.92 -> 4.546 ->
    4.55 m along the curb's course line) — is dropped, and the neighbour across its long edge
    split at that point, so every edge still pairs and the shell stays closed. A shell with no
    such triangle comes back as it went in."""
    def area(t):
        n = _cross(_sub(pts[t[1]], pts[t[0]]), _sub(pts[t[2]], pts[t[0]]))
        return math.sqrt(_dot(n, n)) / 2
    tris = list(tris)
    for _ in range(len(tris)):
        flat = next((i for i, t in enumerate(tris) if area(t) < SLIVER_AREA_M2), None)
        if flat is None:
            return pts, tris
        t = tris[flat]
        k = max(range(3), key=lambda j: math.dist(pts[t[j]], pts[t[(j + 1) % 3]]))
        u, w, m = t[k], t[(k + 1) % 3], t[(k + 2) % 3]
        nb = next((i for i, o in enumerate(tris) if i != flat and any(
            (o[j], o[(j + 1) % 3]) == (w, u) for j in range(3))), None)
        if nb is None:
            return pts, tris          # nothing to flip into: the gate reads it as it stands
        o = tris[nb]
        j = next(j for j in range(3) if (o[j], o[(j + 1) % 3]) == (w, u))
        x = o[(j + 2) % 3]
        role, n = o[3], o[4]
        tris[nb] = (w, m, x, role, n)
        tris[flat] = (m, u, x, role, n)
    return pts, tris


def _breaks(xs):
    """Sorted cell lines, a line within half the K01 measure's 1 mm face quantum of the one
    before it dropped (T-2499): two datums that agree to the millimetre but not to the float
    (1808's second-storey heads, 5.9 + 0.75 + 2.2, and the band at 8.85 m) otherwise leave a
    row of quads 1e-5 m tall, which the measure counts as degenerate faces."""
    out = []
    for x in sorted(set(xs)):
        if not out or x - out[-1] >= 5e-4:
            out.append(x)
    return out


def _pieces(s0, s1, gaps):
    """[s0, s1] less every (a, b) gap: what is left of a course a bay stops."""
    out, at = [], s0
    for a, b in sorted(gaps):
        if a > at:
            out.append((at, min(a, s1)))
        at = max(at, b)
    if at < s1:
        out.append((at, s1))
    return [(a, b) for a, b in out if b - a > 1e-6]


def hole(o):
    """An opening's hole in its wall: (s0, s1, sill, head), or for a round-headed one (T-2410)
    (s0, s1, sill, spring, its head right -> left) on K06's own curve for that span."""
    s0, s1 = o.s_m - o.width_m / 2, o.s_m + o.width_m / 2
    if o.component not in ROUND_CUT and not getattr(o, "round_head", False):   # T-3283: a round door
        return (s0, s1, o.sill_m, o.head_m)
    from . import k06_windows
    if o.rise_over_span:   # T-2960: cut segmental, on its K06 sash's own rise
        spring = o.head_m - o.width_m * o.rise_over_span
        head = k06_windows.Head("segmental", s0, s1, spring, o.rise_over_span)
        return (s0, s1, o.sill_m, spring, head.curve(0.0, s1, s0))
    spring = o.head_m - o.width_m / 2
    return (s0, s1, o.sill_m, spring, k06_windows.Head("round", s0, s1, spring).curve(0.0, s1, s0))


def loggia_side_arch(p):
    """T-2910: the loggia's side arch as an arched group on its end wall's own s (the side
    wall's s runs from the rear to the front, so the arch `centre_m` behind the front stands
    at depth - centre_m), or None."""
    sa = ((p.entrance_kit or {}).get("loggia") or {}).get("side_arch")
    if not sa:
        return None
    floor = p.door_floor_m
    if sa.get("head") == "flat":
        # T-3730: a loggia's square side opening (2130's): its hole from the parapet's top to the
        # head, and the dressed lintel over it, which `k01_arched_front.side_lintel` lays
        south = sa["wall"] == "k01.wall.side.south"
        spans = sorted(tuple(sorted(round(p.depth_m - d if south else d, 5) for d in sp)) for sp in sa["spans_m"])
        return {"wall": sa["wall"], "flat": {"spans": spans, "sill_m": round(floor + sa["sill_m"], 5),
                                             "head_m": round(floor + sa["clear_height_m"], 5),
                                             "lintel_m": sa["lintel_m"]}}
    c = p.depth_m - sa["centre_m"] if sa["wall"] == "k01.wall.side.south" else sa["centre_m"]
    w, h, ring = sa["clear_width_m"], sa["clear_height_m"], sa["ring_m"]
    spring = round(floor + h - w / 2, 5)
    s0, s1 = round(c - w / 2, 5), round(c + w / 2, 5)
    top = round(spring + w / 2 + ring, 5)
    return {"wall": sa["wall"], "group": {
        "component": "k01.opening.loggia_side_arch", "lights": ((s0, s1, spring, round(w / 2, 5), floor),),
        "sill_m": floor, "spring_m": spring, "top_m": top, "cuts": (round(s0 - ring, 5), round(s1 + ring, 5)),
        "piers": (), "keystone": {"s_m": round(c, 5), "bed_m": round(spring + w / 2, 5),
                                  "top_m": sa["keystone_top_m"], "width_m": tuple(sa["keystone_m"])}}}


def _front_iron(iron: dict) -> dict:
    """T-3271: the street iron the street front itself carries: every balconette but those naming
    a side wall. Unchanged (the same dict) where none does, so no other front re-emits."""
    bals = iron.get("balconettes", ())
    if all(b.get("wall", "k01.wall.street_front") == "k01.wall.street_front" for b in bals):
        return iron
    return {**iron, "balconettes": tuple(b for b in bals if b.get("wall", "k01.wall.street_front")
                                         == "k01.wall.street_front")}


def build(params, structure_id: str):
    """The assembly: walls with their openings cut, the entrance and its stoop, the roof."""
    p = params
    a = Assembly(structure_id, p)
    if a.k14 is not None and not p.stone:
        # T-2364: a stone front lays its openings before it cuts its walls; a brick house cuts
        # its walls first, so the K06 sills its trails hang from are not seated yet when the
        # walls need their trail columns. Read them off a build of the same record without
        # the kit: the same seats, laid by the same calls, and nothing else is taken from it
        a.k14_sills = build(dataclasses.replace(p, condition={}), structure_id).footprints
    D, W, E = p.depth_m, p.width_m, p.eave_m
    # T-2528: the soffit the roof builds (Assembly.roof): a hip's drops by the overhang's run
    # down its slope, a mansard's stands on the wall head (T-2370), the fascia's depth under E
    drop = 0.0 if p.mansard else p.eave_overhang_m * math.tan(math.radians(p.roof_pitch_deg))
    yf = E - drop - EAVE_FASCIA_M
    a.soffit_m = yf
    floors = p.floors_m
    # T-3006: a rounded corner replaces the square one on the front and its side wall up to
    # the stone's top (the round's corbel squares it there); `round_corner` lays it
    rounded = k01_frontage_params.round_corner_spans(p.round_corner, D, W)["walls"] if p.round_corner else {}
    # T-3048: and a chamfered pavilion's canted face stands where the square corner was, from
    # grade, so the front and its side wall are cut back to it as far up
    rounded = {**rounded, **k01_frontage_params.chamfer_spans(p.bays, D, W)}
    # T-3186: a canted corner cuts the front and its side wall back to its face, to the wall head
    cant = k01_frontage_params.cant_corner_plan(p.cant_corner, D, W) if p.cant_corner else None
    cant_cut = {w: (*sp, 0.0, E) for w, sp in cant["walls"].items()} if cant else {}
    # T-3365: the shaped gable's side run on down to the corner: the walls cut down under it
    from . import k01_shaped_gable
    run_on_cut = k01_shaped_gable.run_on_wall_holes(p) if p.shaped_gable else {}
    y_round = p.arched_front["stone_top_m"] if p.arched_front else yf
    # T-3314: a round carried to the eave replaces the square corner up to the wall head
    round_eave = bool((p.round_corner or {}).get("to_eave"))
    if round_eave:
        y_round = E
    belts = [(floors[1] - 0.20, floors[1], 0.05)] + ([(floors[2] - 0.15, floors[2], 0.05)] if len(floors) > 2 else [])

    def stops(wall_id):
        """What leaves a wall undrawn other than its openings: (finish gap, rear wings)."""
        # T-2343: where a rear wing stands on this wall, the wall is behind it and not drawn
        finish_gap = [(0., p.stone_finish["stone_return_m"], p.floors_m[2]+.1, E)] if p.stone_finish and wall_id == "k01.wall.side.north" else []
        # T-2820: and where the rear section stands beside it, to the wall head
        if side_arch and side_arch["wall"] == wall_id and "flat" in side_arch:
            # T-3730: a square side opening: its hole through the wall, from the parapet to the head
            fl = side_arch["flat"]
            finish_gap = finish_gap + [(s0, s1, fl["sill_m"], fl["head_m"]) for s0, s1 in fl["spans"]]
        elif side_arch and side_arch["wall"] == wall_id:
            g = side_arch["group"]
            finish_gap = finish_gap + [(g["lights"][0][0], g["lights"][0][1], g["sill_m"], g["spring_m"]),
                                       (g["cuts"][0], g["cuts"][-1], g["spring_m"], g["top_m"])]
        if wall_id in rounded:
            finish_gap = finish_gap + [(*rounded[wall_id], 0.0, y_round)]
        if wall_id in cant_cut:
            finish_gap = finish_gap + [cant_cut[wall_id]]
        if wall_id in run_on_cut:   # T-3365: the party wall cut down under the gable's run-on
            finish_gap = finish_gap + run_on_cut[wall_id]
        # T-3112: the side wall beside the pier stepped down under its weathering's slope
        if p.front_pier and wall_id == "k01.wall.side.south":
            L, step = a.pier_slope(), 0.1
            u = D
            while u > 0.0 and L(u) < E:
                finish_gap = finish_gap + [(max(0.0, u - step), u, L(u) - 0.01, E)]
                u -= step
        return finish_gap, [(*w["host_span_m"], 0.0, w["deck_m"]) for w in p.rear_wings if w["host_wall"] == wall_id] + \
               ([(*p.rear_section["host_span_m"], 0.0, E)] if p.rear_section and p.rear_section["host_wall"] == wall_id
                else [])

    # T-2910: the loggia's side arch, an arched group on its end wall: the courses stop at its
    # clear hole and its voussoir block, and k01_arched_front lays the block's stones
    side_arch = loggia_side_arch(p)

    def holes(wall_id):
        finish_gap, wings = stops(wall_id)
        return finish_gap + [hole(o) for o in p.openings if o.wall == wall_id] + wings

    # The four walls, each about its base socket: outer face, left end (seen from
    # outside), at grade. +X is east (footprint u), -Z is north (footprint v).
    # T-2788: an all-stone house lays its side and rear walls in the front's K02 stone too
    all_round = bool(p.stone.get("all_round"))
    side = "rough_stone_trim" if all_round else "brick"
    # T-1886: a flank the record returns the front's face brick round (`face_brick.returns`)
    flank = {w: a.front_brick if w in p.face_brick_returns and not all_round else side for w in ("north", "south")}
    # T-3562: a flank the record lays in the front's stone (`stone_front.flanks`), coursed on its beds
    stone_flanks = {f"k01.wall.side.{w}" for w in (p.stone or {}).get("flanks", ())}
    for w in (p.stone or {}).get("flanks", ()):
        flank[w] = "rough_stone_trim"
    # T-1887: a stone flank that stops `flank_to_m` back from the front, the rest of the wall
    # the K01 brick (1828's 1911 sheet: its three-storey front block in stone, the range behind
    # it in brick): each split flank's (stone span, brick span) along its wall's own s
    flank_split = {}
    flank_to = (p.stone or {}).get("flank_to_m")
    if flank_to is not None and flank_to < D:
        for w in p.stone["flanks"]:
            flank_split[f"k01.wall.side.{w}"] = ((D - flank_to, D), (0.0, D - flank_to)) if w == "south" \
                else ((0.0, flank_to), (flank_to, D))

    def in_flank_brick(op):
        sp = flank_split.get(op.wall)
        return sp is not None and sp[1][0] < op.s_m < sp[1][1]

    def side_belts(which):   # T-2781: a side wall's stone belt, laid as the front's are
        return tuple((b["from_m"], b["to_m"], b["proud_m"]) for b in p.side_belts if b["wall"] == f"k01.wall.side.{which}") \
            + tuple((0.0, b["to_m"], b["proud_m"], tuple((o.s_m - o.width_m / 2, o.s_m + o.width_m / 2, o.sill_m, o.head_m)
                                                          for o in p.openings if o.wall == f"k01.wall.side.{which}"
                                                          and o.sill_m < b["to_m"]))
                    + ((b["rustic"],) if b.get("rustic") else ())
                    for b in p.side_base if b["wall"] == f"k01.wall.side.{which}")   # T-3184
    walls = {
        # T-2341: a record with no K02 stone front is a brick house, its front in the K03 brick
        # T-3385: in its own face brick when the record names one (`face_brick.front`)
        "k01.wall.street_front": ("rough_stone_trim" if p.stone else a.front_brick, (D, 0.0, 0.0), (0.0, 0.0, -1.0),
                                  W, p.front_thickness_m, belts),
        "k01.wall.side.north": (flank["north"], (D, 0.0, -W), (-1.0, 0.0, 0.0), D, p.side_thickness_m, side_belts("north")),
        "k01.wall.rear_service": (side, (0.0, 0.0, -W), (0.0, 0.0, 1.0), W, p.side_thickness_m, ()),
        "k01.wall.side.south": (flank["south"], (0.0, 0.0, 0.0), (1.0, 0.0, 0.0), D, p.side_thickness_m, side_belts("south")),
    }
    if cant:   # T-3186: the canted face, from the end of the wall before it to the start of the next
        (u0, v0), (u1, v1) = cant["ends"]
        # T-3271: on a brick front over a stone basement its brick stands on the basement's
        # stone, run round the face from grade to the front's stone top as a side_base is
        cb = p.cant_corner.get("base_top_m")
        lights = tuple((o.s_m - o.width_m / 2, o.s_m + o.width_m / 2, o.sill_m, o.head_m)
                       for o in p.openings if cb and o.wall == k01_frontage_params.CANT_WALL and o.sill_m < cb)
        walls[k01_frontage_params.CANT_WALL] = (side, (u0, 0.0, -v0), _unit((u1 - u0, 0.0, v0 - v1)),
                                                p.cant_corner["face_m"], p.front_thickness_m,
                                                tuple(belts) + (((0.0, cb, 0.03, lights),) if cb else ()))
    gaps = {cid: [bay["span_m"] for bay in p.bays if bay["wall"] == cid]
                 + [w["host_span_m"] for w in p.rear_wings if w["host_wall"] == cid]
                 + ([p.rear_section["host_span_m"]] if p.rear_section and p.rear_section["host_wall"] == cid else [])
                 + ([cant_cut[cid][:2]] if cid in cant_cut else [])   # T-3261: belts stop at a cant's cut
                 + ([rounded[cid]] if round_eave and cid in rounded else [])   # T-3314: and at the round
             for cid in walls}
    if a.k14 is not None:   # T-2358: each wall's frame, for its trails and its damp line
        a.k14_walls = {cid: (O, R, _cross(R, Y), length) for cid, (mat, O, R, length, t, bands) in walls.items()}

    def breaks_of(cid, mat):
        """A wall's vertex rows (and, under the K14 kit, its trail columns)."""
        if a.k14 is not None and a.k14_fabric(mat):
            rows, cols = a.k14_breaks(cid)
            return (yf, *rows), cols
        return ((yf, *k03_brick.condition_breaks(yf)) if MATERIALS[mat].get("condition") else (yf,)), ()
    frames, laid = {}, {}
    if p.stone:
        # T-2289: a coursed stone front is laid round what the kits seat on it, so the
        # openings and the bays are built first, each noting its footprint on its wall
        frames = {cid: (((O, R, _cross(R, Y)), t), mat) for cid, (mat, O, R, length, t, bands) in walls.items()}
        for op in p.openings:
            (frame, t), mat = frames[op.wall]
            if p.on_frontispiece(op):   # T-2753: laid on the proud frontispiece's face
                frame = a.frontispiece_frame(frame)
            elif op.component == "k01.opening.door_leaf" and p.entrance_block():
                # T-1881: laid on the face of the forward block that carries it
                O_, R_, N_ = frame
                pl = p.entrance_block()["variant"]["plan"]
                # T-3367: or a square tower's face (1936's), its centre's offset and half its side
                proud = max(z for _, z in pl["points"]) if pl.get("kind") == "polyline" else \
                    pl["centre_proud_m"] + pl["radius_m"] * math.cos(math.pi / int(pl["sides"]))
                frame = (_add(O_, _mul(N_, proud)), R_, N_)
            brick_part = in_flank_brick(op)   # T-1887: a split flank's opening in its brick
            a.opening(op, frame, t, side if brick_part else mat, "limestone_trim",
                      coursed=all_round or op.wall == "k01.wall.street_front"
                      or (op.wall in stone_flanks and not brick_part))
        a._walls, a._yf = walls, yf   # T-2773: a bay coursed on the front's beds strikes them first
        for bay in p.bays:
            if not bay.get("wing"):   # T-2842: a wing's tower is laid before its wing, below
                laid[bay["id"]] = a.bay(bay, frames[bay["wall"]][0][0])
        mat, O, R, length, t, _ = walls["k01.wall.street_front"]
        front = [o for o in p.openings if o.wall == "k01.wall.street_front"]
        frame, quoins = a.stone_front("k01.wall.street_front", O, R, length, E, yf, t, front,
                                      extra=([(*rounded["k01.wall.street_front"], 0.0, y_round)] if rounded else [])
                                      + ([(0.0, p.front_pier["to_m"], 0.0, E)] if p.front_pier else [])
                                      + ([cant_cut["k01.wall.street_front"]] if cant else [])
                                      + run_on_cut.get("k01.wall.street_front", [])
                                      + a.bay_holes.get("k01.wall.street_front", []))
        if p.round_corner:
            a.round_corner(t)
        if p.front_pier:   # T-3112: the pier the front's courses stopped at
            a.front_pier(t)
        for cid, (mat, O, R, length, t, bands) in walls.items():
            if cid == "k01.wall.street_front":
                continue
            if all_round or cid in stone_flanks:
                # T-2788: each face coursed on the front's beds, its K06 sills seated, a flat
                # arch over every opening, its belts the front's run round, dressed where a
                # kit stands and stopped where a rear wing stands on it
                # T-1890: and opened round a shallow bay's recesses below its wall top, as the
                # front is (1801's 18th Street section, 0.1 m proud on its 1911 sheet: its lower
                # storeys' lights run back through this wall's plane); over it the bay's back is
                # closed round them (`bay_holes`, above)
                split = flank_split.get(cid)
                a.stone_front(cid, O, R, length, E, yf, t,
                              [o for o in p.openings if o.wall == cid and not in_flank_brick(o)],
                              a.front_course_beds, [*stops(cid)[0], *stops(cid)[1],
                                                    *(h for h in a.bay_holes.get(cid, ()) if h[2] < E),
                                                    *([(*split[1], 0.0, E)] if split else [])],
                              dressing=p.stone["flank_dressing"] if cid in stone_flanks else None)
                a._flank_rock = None
                if split:   # T-1887: and behind its stone, the flank's brick, cut where the stone stands
                    breaks, cols = breaks_of(cid, side)
                    # T-3608: a round-headed light in the stone span is the stone's to cut; passed
                    # to the brick behind as well, the brick wall laid its head's spandrels inside
                    # the stone span's own hole (2026's south flank: brick strips over each light)
                    a.wall(cid, side, O, R, length, E, t,
                           [h for h in holes(cid) if not (len(h) > 4 and split[0][0] - 1e-6 <= h[0]
                                                          and h[1] <= split[0][1] + 1e-6)]
                           + [(*split[0], 0.0, E)],
                           breaks, bands, gaps[cid], cols)
                if side_arch and side_arch["wall"] == cid and "flat" in side_arch:
                    k01_arched_front.side_lintel(a, frames[cid][0][0], side_arch["flat"])   # T-3730
                elif side_arch and side_arch["wall"] == cid:
                    k01_arched_front.side_arch(a, frames[cid][0][0], side_arch["group"])
                continue
            breaks, cols = breaks_of(cid, mat)
            # the south corner's quoins are cut out of the brick they return into
            bond = [(length - q[0], length, q[1], q[2]) for q in quoins] if cid == "k01.wall.side.south" else []
            a.wall(cid, mat, O, R, length, E, t, holes(cid) + bond, breaks, bands, gaps[cid], cols)
        if quoins:
            a.quoins(frames["k01.wall.side.south"][0][0], D, quoins)
        if p.street_dress.get("corner_stone"):   # T-3365
            a.corner_stone(frame, frames["k01.wall.side.south"][0][0], D)
        if p.street_dress.get("hoods"):   # T-3365
            a.window_hoods(frame)
        if p.street_dress.get("frame"):   # T-3626
            a.front_frame(frame)
    for cid, (mat, O, R, length, t, bands) in walls.items():
        if cid in frames:
            continue
        breaks, cols = breaks_of(cid, mat)
        frames[cid] = (a.wall(cid, mat, O, R, length, E, t, holes(cid), breaks, bands, gaps[cid], cols), mat)
    for op in p.openings:
        if p.stone:
            break
        (frame, t), mat = frames[op.wall]
        a.opening(op, frame, t, mat, "limestone_trim")
    if not p.stone and p.street_iron:
        # T-1871: a brick front with no stone front wears its iron too (1700's and 1706's
        # balconettes, Chicagology's photograph), as stone_front lays it on 1834's
        # T-3271: each balconette on the wall it names (1905's south flank carries two)
        iconf = p.worst_conf("footprint", "stories", "storey_heights_m", "construction")
        bals = p.street_iron.get("balconettes", ())
        k01_arched_front.street_iron(a, frames["k01.wall.street_front"][0][0],
                                     {**p.street_iron, "balconettes": tuple(
                                         b for b in bals if b.get("wall", "k01.wall.street_front") == "k01.wall.street_front")}, iconf)
        for b in bals:
            if b.get("wall", "k01.wall.street_front") != "k01.wall.street_front":
                k01_arched_front.street_iron(a, frames[b["wall"]][0][0], {"balconettes": (b,)}, iconf)
    elif p.street_iron:
        # T-3271: a brick front over a stone basement (stone_front lays its front's iron): each
        # balconette that names a side wall on that wall (1905's south flank carries two)
        iconf = p.worst_conf("footprint", "stories", "storey_heights_m", "construction")
        for b in p.street_iron.get("balconettes", ()):
            if b.get("wall", "k01.wall.street_front") != "k01.wall.street_front":
                k01_arched_front.street_iron(a, frames[b["wall"]][0][0], {"balconettes": (b,)}, iconf)
    if p.cant_corner.get("strips"):
        # T-3271: the light stone strips framing a blank canted face's brick at its two angles
        st = p.cant_corner["strips"]
        frame = frames[k01_frontage_params.CANT_WALL][0][0]
        L = p.cant_corner["face_m"]
        sconf = p.conf("cant_corner")
        for s0, s1 in ((0.0, st["width_m"]), (L - st["width_m"], L)):
            seed = a.instance("k01.wall.cant_strip", "wall", {"width_m": st["width_m"], "proud_m": st["proud_m"],
                                                              "height_m": round(st["to_m"] - st["from_m"], 4)},
                              {"foot": _add(frame[0], _add(_mul(frame[1], (s0 + s1) / 2), _mul(Y, st["from_m"])))})
            a.proud_box("limestone_trim", frame, s0, s1, st["from_m"], st["to_m"], st["proud_m"], seed, sconf)
    if not p.stone:   # T-3270: and its frieze's carved roundels, where street_front_trim names them
        k09_frontage.frieze(a, frames["k01.wall.street_front"][0][0], p.conf("street_front_trim"))
        k09_frontage.loggia(a, frames["k01.wall.street_front"][0][0], p.conf("street_front_trim"))   # T-3715
    # T-2291: a projecting stretcher course at the second-floor line on the south wall
    # and the rear, the south one run out past the quoin so the two meet; the north
    # wall is a blank party wall against the Glessner court and carries none. A windowed
    # north wall (T-2342, a street side) takes one, run out past the north-west corner
    # to meet the rear's as the south one meets it at the south-west
    sc_conf = p.worst_conf("storey_heights_m", "construction", "service_wall_brick")
    # A blank south wall (T-2350: 1634's party wall with 1636) carries none, as the north one
    south_to = D - p.stone["south_return_m"] if p.stone and "south_return_m" in p.stone else D   # T-2581
    south_to = min(south_to, rounded.get("k01.wall.side.south", (D, D))[0])   # T-3006: to the round
    south_to = min(south_to, cant_cut.get("k01.wall.side.south", (D,))[0])   # T-3261: or to a cant's cut
    courses = ([("k01.wall.side.south", -k03_brick.STRING_PROUD, south_to)] if p.side_bays else []) \
        + [("k01.wall.rear_service", 0.0, W)]
    if p.north_bays:
        courses.append(("k01.wall.side.north", max(rounded.get("k01.wall.side.north", (0.0, 0.0))[1],
                                                   cant_cut.get("k01.wall.side.north", (0.0, 0.0))[1]),
                        D + k03_brick.STRING_PROUD))
    if all_round:
        courses = []   # T-2788: no brick to run a brick course in; the front's belts go round
    # T-3305: a windowed side wall that names its own stone belts lays those in place of the brick course
    belted = {b["wall"] for b in p.side_belts}
    # T-1886: and a flank laid in the front's face brick (`face_brick.returns`) is dressed as the
    # front, which carries no brick course: 1816's photograph draws its south flank with none
    belted |= {f"k01.wall.side.{w}" for w in p.face_brick_returns}
    belted |= stone_flanks - set(flank_split)   # T-3562: a flank in the front's stone carries no brick course
    courses = [c for c in courses if c[0] not in belted]
    # T-1887: a split flank's brick course runs along its brick alone, to where the stone begins
    courses = [(cid, s0 if cid not in flank_split or flank_split[cid][1][0] == 0.0 else max(s0, flank_split[cid][1][0]),
                s1 if cid not in flank_split or flank_split[cid][1][0] > 0.0 else min(s1, flank_split[cid][1][1]))
               for cid, s0, s1 in courses]
    for cid, s_from, s_to in courses:
        frame = frames[cid][0][0]
        for s0, s1 in _pieces(s_from, s_to, gaps[cid]):   # T-2308: stopped against a bay
            k03_brick.string_course(a, seed_of(structure_id, cid, 0), frame, s0, s1, floors[1], sc_conf)
    # T-2343: the rear wings, each a brick box on its host wall under its own flat deck
    # (T-2841: or its own slated hip or gable)
    # T-2842: a K08 tower on a wing's wall is laid first, so a coursed wing is laid round it
    for bay in p.bays:
        if bay.get("wing"):
            w = next(x for x in p.rear_wings if x["id"] == bay["wing"])
            O, R, _ = wing_walls(w)[bay["wall"].rsplit(".", 1)[1]]
            laid[bay["id"]] = a.bay(bay, (O, R, _cross(R, Y)))
    for w in p.rear_wings:
        a.wing(w, sc_conf)
    if p.rear_section:   # T-2820: the rear section's step-out walls; its attic is the roof's
        from . import k01_rear_section
        k01_rear_section.walls(a)
    a.roof()
    # T-2308: the K08 bays, each on its wall. Its roof leans on that wall, so an opening
    # left above it must clear the roof — the K06 sill (0.10 m) and 0.05 m of flashing.
    # A downpipe on the bay's wall must stand clear of everything the bay reaches along
    # it (its eaves above all): T-2293's pipes run from the main gutter down to grade.
    reach = []
    for bay in p.bays:
        top, (s0, s1) = laid.get(bay["id"]) or a.bay(bay, frames[bay["wall"]][0][0])
        reach.append((bay["wall"], s0, s1, top))
        rp = p.rainwater["pipe_diameter_m"] / 2 if p.rainwater else 0.0
        for x in (p.rainwater or {}).get("downpipes", []):
            if x["wall"] == bay["wall"] and x["s_m"] + rp + 0.03 > s0 and x["s_m"] - rp - 0.03 < s1:
                raise ValueError(f"{bay['id']} reaches s {s0:.3f}..{s1:.3f} along {x['wall']}, into the "
                                 f"downpipe at s {x['s_m']}")
        # T-2541: an oriel stands on its corbels, so an opening wholly under its lowest
        # course is in front of nothing (1811's door, under the arch its oriel is carried
        # over) — the clearance k01_frontage_params._bays already reads its host openings by
        under = None
        if bay["variant"]["kind"] == "oriel":
            from . import k08_bays as K8
            under = K8.support_bottom(bay["variant"])   # T-2883: its apron's foot, or its corbels
        for o in p.openings:
            if under is not None and o.head_m + 0.30 <= under:
                continue
            if bay.get("entrance") and o.component == "k01.opening.door_leaf":
                continue   # T-1881: the door it carries is on its face
            if bay.get("cut_by_door") and o.component == "k01.opening.door_leaf":
                continue   # T-3562: the door cut through its edge, its face cut back round it
            if o.wall == bay["wall"] and bay["span_m"][0] < o.s_m < bay["span_m"][1] \
                    and o.sill_m - 0.15 < top:
                raise ValueError(f"{bay['id']}'s roof meets {o.wall} at {top:.3f} m, under the "
                                 f"opening at s {o.s_m} whose sill is {o.sill_m} m")
    if p.shutters:   # T-1879: open louvred shutters beside the named walls' lights
        a.window_shutters({cid: frames[cid][0][0] for cid in frames})
    # T-2317: the K10 wall head — brackets and a bed moulding under the soffit, every
    # corner turned and every head, pipe and bay stood clear of; cresting on the ridge
    k10_frontage.dress(a, reach)
    # T-3257: and round a flat rear wing that names it (1701's 1874 range)
    k10_frontage.dress_wings(a, reach)
    if p.pavilions:
        # T-3158: the front's pavilions — piers, frieze panels, modillions under the cornice
        # just laid, and the mansard's ribs over the piers (1729's, the Detroit print)
        from . import k01_pavilions
        k01_pavilions.dress(a)
    if p.porte_cochere:
        # T-3160: the side wall's arcaded porte-cochere under its balustraded deck (1729's)
        from . import k01_porte_cochere
        k01_porte_cochere.dress(a)
    if p.corner_porch:
        # T-3241: the street front's corner arcade on its podium under a balustrade (1701's)
        from . import k01_porte_cochere
        k01_porte_cochere.dress_porch(a)
    if p.side_porch:
        # T-3239: a side wall's columned porch under its balustraded balcony (1906's)
        from . import k01_porte_cochere
        k01_porte_cochere.dress_side_porch(a)
    if p.corner_pilasters:
        # T-3255: the main block's corners as stone pilasters under capitals (1701's)
        k01_dressings.corner_pilasters(a, frames)
    if p.front_order:
        # T-3722: a brick front's pilasters, Ionic heads, panels, keys and corner scroll (2126's)
        from . import k01_front_order
        k01_front_order.dress(a, frames)
    if p.hip_deck:
        # T-3241: the rail round the deck the hip is cut off at (1701's)
        from . import k01_hip_deck
        k01_hip_deck.dress(a)
    if p.rear_veranda:
        # T-3242: the two-level veranda on the rear wall and its garden flight (1701's)
        from . import k01_rear_veranda
        k01_rear_veranda.dress(a)
    if p.rear_terrace:
        # T-1881: the raised stone terrace on the rear wall under its striped awning (1729's)
        from . import k01_rear_terrace
        k01_rear_terrace.dress(a)
    if p.wall_lanterns:
        # T-1881: hanging lanterns on wrought-iron brackets (1729's beside its portico)
        from . import k01_wall_lanterns
        k01_wall_lanterns.dress(a)
    if (p.mansard or {}).get("deck"):
        # T-3000: the deck's cresting and finials, the K10 kit's iron on the curb
        from . import k01_mansard_deck
        k01_mansard_deck.dress(a, p.mansard["deck"], max(p.conf("mansard"), p.conf("roof_form")))
    if ((p.mansard or {}).get("crown") or {}).get("finial"):
        # T-3175: a hipped crown's finial on its ridge's street end (1827's pavilion)
        from . import k01_mansard_deck
        k01_mansard_deck.crown_finial(a, p.mansard["crown"], max(p.conf("mansard"), p.conf("roof_form")))
    # T-2319: the K11 boundary — the front fence on the street line, a pair of gates on the
    # walk to the stoop, a gate across the side passage, the south boundary wall
    from . import k01_stone_finish
    k01_stone_finish.dress(a)
    k11_frontage.dress(a)
    k11_frontage.alley_wall(a)   # T-3321: a brick run on the alley line, behind the house
    # T-2360: the K14 yard inside that boundary — the lawn and its bare strip at the wall
    # foot, earth under the open stoop, the front walk's flags and the side passage's cinder
    k14_yard.dress(a)
    a.condition_tones()   # T-2358: last, so every sill and kit piece is laid and toned
    return a


# -----------------------------------------------------------------------------------
# glTF 2.0 binary
# -----------------------------------------------------------------------------------

def _pad(b: bytes, fill: bytes = b"\x00") -> bytes:
    return b + fill * ((4 - len(b) % 4) % 4)


def to_glb(a: Assembly, structure_id: str, phase_id: str, scene_ids, extras: dict) -> bytes:
    bin_ = bytearray()
    views, accessors = [], []

    def view(data: bytes, target=None):
        nonlocal bin_
        off = len(bin_)
        bin_ += _pad(data)
        v = {"buffer": 0, "byteOffset": off, "byteLength": len(data)}
        if target:
            v["target"] = target
        views.append(v)
        return len(views) - 1

    def accessor(values, ctype, typ, comps, target, minmax=False):
        flat = [x for v in values for x in (v if comps > 1 else (v,))]
        fmt = {5126: "f", 5125: "I", 5123: "H"}[ctype]
        acc = {"bufferView": view(struct.pack(f"<{len(flat)}{fmt}", *flat), target),
               "componentType": ctype, "count": len(values), "type": typ}
        if minmax:
            acc["min"] = [min(v[k] for v in values) for k in range(comps)]
            acc["max"] = [max(v[k] for v in values) for k in range(comps)]
            # min/max must bound the float32 the file holds, not the float64 we hold
            acc["min"] = [struct.unpack("<f", struct.pack("<f", x))[0] for x in acc["min"]]
            acc["max"] = [struct.unpack("<f", struct.pack("<f", x))[0] for x in acc["max"]]
        accessors.append(acc)
        return len(accessors) - 1

    images, textures, image_of = [], [], {}
    materials, primitives = [], []
    for name in MATERIALS:  # fixed order: the file is the same bytes every run
        pr = a.prims.get(name)
        if pr is None or not pr.idx:
            continue
        spec = a.spec[name]
        mat = {"name": name, "pbrMetallicRoughness": {
            "baseColorFactor": [*spec["color"], spec.get("alpha", 1.0)], "metallicFactor": spec.get("metallic", 0.0),
            "roughnessFactor": spec["roughness"]}}
        if "alpha" in spec:
            mat["alphaMode"] = "BLEND"
        if tuple(spec["color"]) == (1.0, 1.0, 1.0):
            # glTF's default, which gltf-transform drops from the web derivative: write
            # it the same way here, so master and derivative name the same colours
            del mat["pbrMetallicRoughness"]["baseColorFactor"]
        fab = a.fabric[name]
        if fab:
            imgs = _images(fab)
            for role, src in imgs.items():
                if (fab, role) not in image_of:
                    images.append({"name": src.stem.removesuffix("_web"), "mimeType": "image/jpeg",
                                   "bufferView": view(src.read_bytes())})
                    textures.append({"sampler": 0, "source": len(images) - 1})
                    image_of[(fab, role)] = len(textures) - 1
            mat["pbrMetallicRoughness"]["baseColorTexture"] = {"index": image_of[(fab, "basecolor")], "texCoord": 0}
            if spec.get("normal") or ((_k04_fabric(fab) or _k02_fabric(fab)) is not None and "normal" in imgs):
                mat["normalTexture"] = {"index": image_of[(fab, "normal")], "texCoord": 0}
        materials.append(mat)
        ctype = 5123 if len(pr.pos) < 65536 else 5125
        primitives.append({
            "attributes": {
                "POSITION": accessor(pr.pos, 5126, "VEC3", 3, 34962, True),
                "NORMAL": accessor(pr.nrm, 5126, "VEC3", 3, 34962),
                "TEXCOORD_0": accessor(pr.uv, 5126, "VEC2", 2, 34962),
                "_CONFIDENCE": accessor(pr.conf, 5126, "SCALAR", 1, 34962),
                # T-2360: and a prim whose tones were laid point by point (a K14 walk's wear)
                **({"_TONE": accessor(pr.tone, 5126, "SCALAR", 1, 34962)}
                   if pr.tone_of or any(t != 1.0 for t in pr.tone) else {}),
            },
            "indices": accessor(pr.idx, ctype, "SCALAR", 1, 34963),
            "material": len(materials) - 1,
        })
    name = f"{structure_id}__{phase_id}"
    gltf = {
        "asset": {"version": "2.0", "generator": GENERATOR},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"name": name, "mesh": 0, "extras": {
            "structure_id": structure_id, "phase_id": phase_id, "scene_ids": list(scene_ids), **extras,
            "k01": {"contract": "data/components/prairie_1904/k01_contract.json",
                    "components": [a.components[k] for k in sorted(a.components)]}}}],
        "meshes": [{"name": name, "primitives": primitives}],
        "materials": materials,
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": len(bin_)}],
    }
    if images:
        gltf |= {"images": images, "textures": textures,
                 "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}]}
    js = _pad(json.dumps(gltf, separators=(",", ":"), sort_keys=True).encode(), b" ")
    body = bytes(bin_)
    total = 12 + 8 + len(js) + 8 + len(body)
    return (struct.pack("<III", 0x46546C67, 2, total) + struct.pack("<I4s", len(js), b"JSON") + js
            + struct.pack("<I4s", len(body), b"BIN\x00") + body)
