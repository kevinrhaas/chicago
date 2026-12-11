"""Parameters for the log_dwelling archetype — pure Python, NO bpy import.

Same split, and for the same reason, as frame_tavern_params: tools/check.sh imports
this module on every commit to prove that every scene-included record still resolves
into buildable parameters, and it has to do that in a bare Python 3.11 with no
Blender in the sandbox.

## What this archetype has to cover

Hewn log was the commonest construction at the forks in 1835, and the three buildings
this archetype was written for differ in exactly the ways the parameters expose:

- **Wolf Point Tavern** — "partly log and partly frame" (chicagology/prefire273,
  describing Wentworth's house), so a log core with a frame extension. It was *low*;
  the retrospective images that show it tall are not evidence. Its one genuinely
  distinctive documented feature is the **painted sign of a wolf hung outside** by
  about 1833, which is what `sign` is for.
- **Samuel Miller's house** — "log cabin with a two-storey frame addition fronting the
  river" (DRLOIH), corroborated by the 1833 view showing "a two-story building and
  adjoining log cabin" on the north bank. So: `frame_addition` on the `front` side,
  two storeys, over a single-storey log core.
- **Rev. Jesse Walker's meeting house** — Wau-Bun: "a small square log building,
  originally designed for a school-house". No additions, no sign, square in plan. The
  plain case, and the one that proves the archetype degrades to nothing-but-a-cabin.

See docs/research/03-structures-north.md §2.1, §2.2 and §3.1 for the evidence and its
disagreements.

## What it deliberately does not cover

The `frame_addition` is a *massing* addition — a clapboarded block sharing the log
core's footprint bbox. It is not a general-purpose second archetype: a building that is
mostly frame with a log wing is a `frame_tavern` (the Sauganash), and one that is
mostly log with a frame piece is a `log_dwelling`. Which side of that line a record
falls on is a research judgement and belongs in the record's `archetype`, not in a
parameter.
"""

from __future__ import annotations

import math

from dataclasses import dataclass, field

# Confidence values as they are written into the _CONFIDENCE glTF attribute.
# See docs/GLB-CONTRACT.md. Duplicated from frame_tavern_params rather than imported
# so that neither params module can break the other's import in the commit gate.
CONFIDENCE_VALUE = {"attested": 0.0, "inferred": 0.5, "reconstructed": 1.0}

# Only the two roof forms this archetype actually builds. A log dwelling with a
# gambrel roof in 1835 Chicago would be a claim, not a default, so the archetype
# refuses it loudly rather than quietly substituting a gable.
LOG_ROOF_TYPES = ("gable", "shed")

# The eave band this archetype will actually BUILD at a storey count, in metres.
#
# NAMED HERE rather than left as bare numbers inside `validate()` (T-0274, following
# the shape T-0142 gave `frame_dwelling`) because a reconstruction sampler has to draw
# an eave this archetype can carry, and until now it could not ask: `family_bands`
# read the absence of this table as "no storey-dependent limit", which was true of
# `outbuilding` and false here. The cost was measurable — the inferred-household
# programme pairs H1 with this archetype, H1's authored eave band is 11-13 ft, and a
# uniform draw across it put 227 walls in four hundred above the one-storey limit and
# the build refused every one.
#
# The numbers are exactly the ones `validate()` enforces and are not re-argued here:
# 1.8-7 m overall, and a one-storey record capped at 3.6 m because more than that is
# two storeys' worth of wall. Asking the archetype is the rule; retyping its limit
# into tools/ is the fault `tools/family_bands.py` exists to end.
WALL_HEIGHT_M = {1.0: (1.8, 3.6), 2.0: (1.8, 7.0)}


def wall_height_band_m(stories: float) -> tuple[float, float]:
    """The eave band this archetype will build at a storey count.

    Read by `tools/family_bands.eave_limits`. A storey count this archetype refuses
    outright raises here rather than returning a band, so a caller cannot sample its
    way past `validate()`.
    """
    return WALL_HEIGHT_M[float(stories)]


#: THE FACADE'S OWN NUMBERS. They were the builder's module constants (T-0435) and
#: came here with T-0520, when the builder stopped setting out the facade itself and
#: started reading `core_front_rects`. Both modules read these: the builder still
#: needs `_WIN_AT` and `_DOOR_HALF` to keep a second chimney stack out of the band
#: the facade leaves clear, and two copies of those figures is exactly how the stack
#: and the door drift back into each other. Half-widths in metres; `WIN_AT_FRAC` is
#: the flanking windows' offset as a fraction of the wall's full span.
DOOR_HALF_M = 0.52
WIN_HALF_M = 0.31
WIN_AT_FRAC = 0.28
#: The frame addition's own half-width: a sawn-frame wall takes a larger light than a
#: log one, and the gable end the builder pierces takes the same window as the facade.
ADDITION_WIN_HALF_M = 0.36
#: T-3268: how far a corner's notched log ends reach along the wall from the corner
#: (`common/logwork.py` NOTCH_D) and how far they stand proud of it (NOTCH_OUT). Copied
#: rather than imported because logwork pulls in bpy through `common.mesh`, and this
#: module must not; `tools/test_log_notch_front.py` holds the two copies equal.
NOTCH_REACH_M = 0.20
NOTCH_OUT_M = 0.24

# How a signboard is displayed. `bracket` is an arm off the wall; `sapling_pole` is
# a slender trunk set in the ground with a cross-arm at its head, which is what the
# Wolf Point sources describe and what its engraving draws. See `sign_mount`.
SIGN_MOUNTS = ("bracket", "sapling_pole")

# What may be painted on a board. Deliberately an enumeration rather than free text:
# the value drives an outline this module owns, so a record naming a device the
# archetype cannot draw has to be refused rather than silently given a blank board.
SIGN_DEVICES = (None, "wolf")

ADDITION_SIDES = ("front", "end", "elbow")
PIAZZA_ROOFS = ("hung", "swept")
GABLE_ENDS = ("+x", "-x")
END_OPENING_KINDS = ("door", "window", "light", "hatch")
LIGHT_HALF_W_M = 0.35   # an end wall's or gable's small light (T-2516): 0.7 x 0.8 m
LIGHT_HALF_H_M = 0.40

# T-2374 — the explicit compound aperture set's bounds. The overhang mirrors
# `MeshBuilder.add_gable_roof`'s default, which `log_dwelling._compound` takes by
# not passing one: the gable a compound room closes stands that far outboard of its
# roof rectangle, and an aperture on it has to be measured against THAT triangle
# rather than the wall below. `tools/test_log_compound_apertures.py` holds the two
# in step, so the constant cannot drift away from the builder that draws it.
COMPOUND_ROOF_OVERHANG_M = 0.25
APERTURE_FACES = ("+y",)
APERTURE_ZONES = ("wall", "gable")
#: `aperture` claims only a hole: a dark exterior recess in a surround, with no
#: function, glazing or closure asserted. `door` additionally claims a reconstructed
#: way in, which is a design inference and never a reading of a picture.
APERTURE_KINDS = ("aperture", "door")
APERTURE_EDGE_M = 0.15      # least wall left at a corner, a head or a sill
APERTURE_GAP_M = 0.15       # least wall between two apertures on one face
APERTURE_RAKE_CLEAR_M = 0.12  # the casing's reach, held off the rake
APERTURE_GROUND_Z_M = 0.30  # a way in stands on the ground, not above it

# The form attributes whose VALUE this archetype reads. See the same set in
# frame_tavern_params for the argument; the short version is that an attribute
# outside it cannot move a vertex, so the record states something the mesh does
# not contain and `tools/validate.py` makes the record say which.
#
# Note the two spellings this set made visible rather than tolerant. The Wolf
# Point record wrote `frame_extension` and `signage`; the parameters are
# `frame_addition` and `sign`. Neither name is wrong on its own and neither
# resolver ever complained, which is exactly why a documented frame half and a
# documented painted sign went unbuilt without anything saying so. The record was
# renamed to this vocabulary on 2026-08-10 and re-baked in the same slice; the set
# is what found it, and it is what will find the next one.
#
# `chimney` was a third one of those, caught the same way and fixed on 2026-08-10.
# Every record in the dataset states `chimneys`, a COUNT; this module read a
# boolean called `chimney` that no record has ever contained, so `from_phase` took
# its default and every log building got exactly one stack whatever the record
# said. Samuel Miller's house says two. The parameter is now `chimneys` and it is
# the count.
# `finish_key` and `roof_condition` are NOT in this set and must not be, although the
# archetype now reads both (T-0007). This set names FORM attributes — what a phase
# states about the building — and those two live in the record's `reconstruction`
# block, the 665-roof programme's own ledger, one level above the phase. That is why
# no archetype could read them for as long as `from_phase` took only a phase, and it
# is what `docs/RESEARCH/materials.md` §4 finding 4 was pointing at.
CONSUMED = frozenset({
    "stories", "wall_height_m", "roof_type", "roof_pitch_deg", "construction", "roof_ridge_axis", "front_gable_cladding", "end_gable_courses",
    "loft", "chimneys", "sign", "sign_mount", "sign_device", "frame_paint",
    "frame_addition", "frame_addition_side", "frame_addition_width_m",
    "frame_addition_depth_m", "frame_addition_stories", "frame_addition_height_m",
    "frame_addition_cladding", "frame_addition_ridge_stack", "frame_addition_upper_windows", "frame_addition_front_set_out", "frame_addition_roof_pitch_deg",
    "piazza", "piazza_depth_m", "piazza_posts", "piazza_rail", "chimney_ridge_at",
    "front_windows_per_side", "window_w_m", "window_h_m", "front_shutters",
    "piazza_roof", "piazza_plate_m", "piazza_pitch_deg", "end_openings", "end_door_height_m",
    "front_set_out", "door_w_m", "door_h_m", "chimney_end", "chimney_cross_m", "chimney_head_m", "lean_to",
    "ridge_stack_w_m", "ridge_stack_head_m", "ridge_stack_cap_m", "hip_end", "hip_inset_m",
    "lean_to_length_m", "lean_to_width_m", "lean_to_wall_m", "lean_to_pitch_deg", "log_finish",
    "roof_condition", "roof_colour", "compound_parts", "front_door_state", "compound_joint", "roof_pipe", "compound_wall_cladding", "compound_roof_overhang_m", "sign_pole_set_out", "compound_door_state", "compound_log_profile",
    "compound_apertures", "compound_clapboard_height_m", "compound_ridge_stacks", "compound_eave_heights_m",
})

#: The coatings a log wall can be stated to wear (T-2511). Whitewash is the one a
#: picture here has asked for; a record that wants another argues it in here first.
LOG_FINISHES = (None, "whitewash")
CHIMNEY_ENDS = ("min", "max")
#: Half a gable stack's shaft across its gable — the builder's `_STACK_HALF` — so a
#: lean-to can be held clear of the stack it stands beside.
STACK_HALF_M = 0.48

# See frame_tavern_params for the argument. `perimeter`: the footprint outline
# meets the terrain at local z = 0, the base of the walls.
GROUND_CONTACT = "perimeter"


class ParamError(ValueError):
    """A structure record cannot be resolved into valid archetype parameters."""


@dataclass
class LogDwellingParams:
    """A hewn-log building, optionally with a frame addition, a loft and a sign.

    Dimensions are metres and describe the WHOLE building including any frame
    addition, because that is what a footprint polygon means. The addition is
    carved out of the footprint bbox, never bolted onto the outside of it — a
    building that overflows its own recorded footprint is a lie the renderer
    cannot detect.
    """

    # massing
    width_m: float
    depth_m: float
    stories: int = 1
    wall_height_m: float = 2.5
    roof_type: str = "gable"
    # 35, not the frame_tavern's 38 and emphatically not the 42 this started at: a
    # cabin is shallow in plan and low in the wall, so a steep pitch puts more roof
    # above the eave than there is wall below it and the building stops reading as
    # low. Wolf Point Tavern is described as low and that has to survive the roof.
    roof_pitch_deg: float = 35.0
    construction: str = "log"
    # Opt-in non-overlapping rectangular log rooms, in footprint-local metres.
    # Each tuple is (wall_rect, roof_rect, ridge_axis, front_opening).
    # Empty preserves the existing bbox cabin and all its optional features.
    compound_parts: tuple = field(default=(), kw_only=True)
    # None retains the first independent-room roof path. Elbow joins two equal
    # gable spans at an inside corner; its physical concave union is validated.
    compound_joint: str | None = field(default=None, kw_only=True)
    # Optional pictured envelope/edge controls, currently bounded to elbow plans.
    compound_wall_cladding: str | None = field(default=None, kw_only=True)
    # First exterior recess/profile proxies, bounded to this stated compound.
    compound_door_state: str | None = field(default=None, kw_only=True)
    compound_log_profile: str | None = field(default=None, kw_only=True)
    compound_roof_overhang_m: float = field(default=0.0, kw_only=True)
    # T-2374: an opt-in EXPLICIT aperture set on one stated compound room's own
    # outward face, for a building whose picture shows a front this archetype's
    # one-opening-per-room rule cannot express. Each entry is
    # (room index, face, zone, kind, u0, u1, z0, z1): `zone` is "wall" (in the log
    # wall, below the eave) or "gable" (on the closed gable this room's roof
    # carries above that wall). A room named here has its own singular
    # `front_opening` OVERRIDDEN, so the old centre opening cannot survive as a
    # phantom among the new ones. Empty — the default everywhere else — leaves
    # every existing compound and the bounded elbow resolving and building
    # identically.
    compound_apertures: tuple = field(default=(), kw_only=True)
    # Partial lower-wall boarding on a stated multi-room log compound. None
    # preserves every existing dwelling; the extent is an explicit choice.
    compound_clapboard_height_m: float | None = field(default=None, kw_only=True)
    # Optional (room index, fraction along its ridge, shaft width m) per stack.
    # None retains the compound's exterior wing-end stacks exactly.
    compound_ridge_stacks: tuple | None = field(default=None, kw_only=True)
    # None inherits the dwelling's wall height on every room, as before.
    compound_eave_heights_m: tuple | None = field(default=None, kw_only=True)
    # (baseXY,headXYZ,armXYZ,boardWH,hangerDrop), local reconstructed set-out.
    sign_pole_set_out: tuple | None = field(default=None, kw_only=True)
    # (fraction along elbow core ridge, diameter, head above ridge), reconstructed.
    roof_pipe: tuple | None = field(default=None, kw_only=True)
    # T-2372: an explicit core roof ridge, independent of footprint proportions.
    # None preserves the historical longest-plan-axis choice for every other house.
    # This changes roof/gable/chimney/loft disposition, never the footprint or placement.
    roof_ridge_axis: str | None = field(default=None, kw_only=True)
    # Optional school-reference horizontal courses on the +Y core gable only.
    # None preserves all existing legacy outputs; exact section is reconstructed.
    front_gable_cladding: str | None = field(default=None, kw_only=True)
    # Pictured horizontal courses on the +X gable only; None leaves legacy caps.
    end_gable_courses: str | None = field(default=None, kw_only=True)

    # a sleeping or storage loft under the roof. From outside this is a gable-end
    # opening and nothing else, which is honest: a loft leaves no other external
    # trace, and inventing a dormer would be adding evidence.
    loft: bool = False

    # How many stacks the building carries. Log dwellings here were heated, so the
    # default is one, and the record supplies the number. Where each one stands is
    # the archetype's: the first goes against the log core's gable end, and a second
    # goes on the frame addition if there is one — which is the reasoning Miller's
    # record gives for counting two, "a stack in each element" — or against the
    # opposite gable if there is not. Nothing about a stack's position, size or
    # material is attested for any of these buildings; docs/LIBERTIES.md owns that.
    chimneys: int = 1

    # the frame addition. `front` puts it against the facade (Miller's house, the
    # two-storey block "fronting the river"); `end` extends the building sideways
    # (Wolf Point Tavern, "partly log and partly frame").
    frame_addition: bool = False
    frame_addition_side: str = "front"
    frame_addition_width_m: float = 6.0
    frame_addition_depth_m: float = 4.0
    frame_addition_stories: int = 2
    frame_addition_height_m: float | None = None
    # Opt-in pictured finish; the default preserves every existing frame block.
    frame_addition_cladding: str = field(default="clapboard", kw_only=True)
    # Pictured short flue through the addition's own ridge: (fraction, width, head
    # above ridge). None keeps the existing exterior end stack. All metric choices
    # are reconstructed; this never relocates the log core's separate first stack.
    frame_addition_ridge_stack: tuple | None = field(default=None, kw_only=True)
    # A pictured upper front row on a two-storey front addition. None preserves
    # the existing pair; ground-floor windows/door and end additions never change.
    frame_addition_upper_windows: int | None = field(default=None, kw_only=True)
    # Opt-in front rectangles of the frame range, local to its own x origin.
    frame_addition_front_set_out: tuple | None = field(default=None, kw_only=True)
    frame_addition_roof_pitch_deg: float | None = field(default=None, kw_only=True)
    frame_paint: str = "unpainted"

    # THE PIAZZA (T-2497): a full-front porch on posts under its own shed roof, the
    # word the Kinzie house's one near-contemporary description uses ("a long, low
    # building, with a piazza extending along its front" — Wau-Bun ch. XVII). It
    # stands OUTSIDE the footprint, as frame_dwelling's stoop does, because a piazza
    # is not a room and the polygon is the walls. Off by default, so no other log
    # building gains one; a record that turns it on owes docs/LIBERTIES.md its depth,
    # its posts and its rail, which no source here measures.
    piazza: bool = False
    piazza_depth_m: float = 2.1
    piazza_posts: int = 6
    piazza_rail: bool = False
    # HOW THE PIAZZA IS ROOFED (T-2516). "hung" is T-2497's: its own flatter shed hung
    # 0.30 m under the main eave at 12 degrees, the plate wherever that leaves it.
    # "swept" carries the main roof down over the piazza at a break: a flatter plane
    # that rises from the plate, stated as `piazza_plate_m`, at `piazza_pitch_deg`
    # until it meets the main slope above the front wall, which is how the Kinzie
    # house's later pictures draw it (one plane from afar, a break close to). The
    # defaults build exactly what "hung" always built.
    piazza_roof: str = "hung"
    piazza_plate_m: float | None = None
    piazza_pitch_deg: float | None = None
    # DOORS, WINDOWS AND LIGHTS IN THE GABLE ENDS (T-2516), each (end, kind, at, z):
    # end "+x" or "-x"; kind "door", "window" or "light"; `at` the opening's centre as
    # a fraction of the end wall from its -y (back) corner. A door takes the front
    # door's size, with z None; a window the front windows' size, in their band unless
    # z states its centre's height; a light is a small sash about 0.7 x 0.8 m whose
    # centre stands `z` metres up, which is how a light high in a gable or under its
    # foot is stated. Empty, every other record,
    # keeps the archetype's rule that a log gable end is not pierced.
    end_openings: tuple = ()
    # T-2484: a pictured end door may be taller than the generic cabin door.
    # None retains the exact legacy1.93m opening; the selector changes only doors
    # in end_openings and never grows an opening on an unpierced end.
    end_door_height_m: float | None = field(default=None, kw_only=True)
    # INTERIOR STACKS ON THE RIDGE (T-2497), as fractions of the ridge from the core's
    # -x end, one per chimney. None keeps the archetype's gable-end placement (L26),
    # which is every other record; a record sets it only where a picture puts a stack
    # through the roof rather than against a gable.
    chimney_ridge_at: tuple | None = None
    # The ridge stack's shaft, square, in metres (T-2485). None keeps the builder's
    # 0.96 m, which every ridge stack has had; a record whose pictures draw a small
    # flue — a bake-house's — states it.
    ridge_stack_w_m: float | None = None
    # How far that stack's head stands over the ridge, in metres (T-2485). None keeps
    # the builder's 0.95 m.
    ridge_stack_head_m: float | None = None
    # (projection beyond each shaft face, thickness), reconstructed metres.
    ridge_stack_cap_m: tuple | None = field(default=None, kw_only=True)
    # ONE END HIPPED (T-2485): "min" or "max", the end of the ridge's axis whose roof
    # a picture draws as a hip plane falling from the ridge's end to the eave, rather
    # than a gable. None keeps the gable at both ends, which every other record has.
    # It is not a hip roof: `roof_type` still refuses one on a log building as an
    # invention, and this is set only where a picture draws the end.
    hip_end: str | None = None
    # How far in from that end's eave the ridge stops, in metres. None is half the
    # span, a hip at the slopes' own pitch; a record whose picture stops the ridge
    # nearer the end (a steeper hip) states it.
    hip_inset_m: float | None = None
    # THE FRONT'S WINDOWS (T-2497). One small light each side of the door is the log
    # type and stays the default; a long house a picture draws with more and larger
    # sash states how many stand each side of the door and their size.
    front_windows_per_side: int = 1
    window_w_m: float | None = None
    window_h_m: float | None = None
    # None keeps the archetype's rule (shutters on a front 5.2 m or wider); a record
    # whose picture draws the sash bare says False (T-2497).
    front_shutters: bool | None = None
    # THE FRONT'S SET-OUT, STATED (T-2511). None keeps the archetype's rule above —
    # one door at the middle, `front_windows_per_side` windows each side — which is
    # every record but the ones a picture draws otherwise. A record that states it
    # gives every opening on the front in order, each `[kind, at_m]`: "door" or
    # "window", centred `at_m` along the front from the core's -x corner. Doors take
    # `door_w_m` x `door_h_m` (None: the archetype's 1.04 x 1.93 m) and windows
    # `window_w_m` x `window_h_m`, their heads level with the doors' — the line a
    # long front with several doors is drawn on. One storey and no front addition
    # only: a set-out for an upper storey or an addition's facade is not stated here.
    front_set_out: tuple | None = None
    door_w_m: float | None = None
    door_h_m: float | None = None
    # Opt-in blind recess for a pictured dark, open doorway; no invented interior
    # or leaf position. Closed remains the default. Restricted to stated fronts.
    front_door_state: str = field(default="closed", kw_only=True)
    # WHICH GABLE THE STACK STANDS AGAINST (T-2511). "min" is the low end of the
    # ridge's axis, where `_chimneys` has always put the first stack (L26); "max" is
    # the other gable, for a record whose picture draws it there. The facade of a
    # gable-fronted cabin is the "max" end, and a stack is refused there.
    chimney_end: str = "min"
    # How far the gable stack slides along its gable from the centre, toward the
    # front (+) or the back (-), in metres (T-2511). 0 keeps it centred, as every
    # stack has stood; the builder never lets it past the wall's corner.
    chimney_cross_m: float = 0.0
    # The gable stack's head over grade, in metres (T-2511). None keeps the
    # archetype's 0.72 m over the ridge; a stack slid toward the eave clears the roof
    # beside it at much less, and a record whose picture draws it lower says so.
    chimney_head_m: float | None = None
    # A LEAN-TO AGAINST THE STACK'S GABLE (T-2511): a low plank shed built onto the
    # gable the stack stands on, tucked in behind the stack, under its own gable roof
    # whose ridge runs across the house's, so its gable faces the street as the
    # Currey plate draws Lee's Place's. `lean_to_length_m` runs out along the ridge's
    # axis and `lean_to_width_m` across it, back from the stack's back face (from the
    # back wall where there is no stack), and it may not pass the back wall;
    # `lean_to_wall_m` is its eave. It stands outside the
    # footprint, as the stack beside it does: the polygon is the log house's walls.
    # Its planks wear `frame_paint`. Off by default.
    lean_to: bool = False
    lean_to_length_m: float = 2.4
    lean_to_width_m: float = 3.0
    lean_to_wall_m: float = 2.0
    # None roofs it at the house's own pitch.
    lean_to_pitch_deg: float | None = None
    # WHAT THE LOGS WEAR (T-2511). None is the town's bare hewn log and chinking;
    # "whitewash" coats both, for a record whose picture draws the walls pale and
    # smooth. A coating is a claim about the building and owes its confidence.
    log_finish: str | None = None

    # A hanging signboard, as a string naming what was painted on it. The value
    # exists so the sidecar can say what the board carried; whether the mesh draws
    # the device is `sign_device`'s question and not this one's.
    sign: str | None = None

    # HOW THE BOARD WAS DISPLAYED, added 2026-08-21 for T-0072. `bracket` is what
    # this archetype built from the start — a board on an arm off the wall beside
    # the door, an arrangement nothing attests and which was chosen because it is
    # what a tavern sign usually is. `sapling_pole` is what the Wolf Point sources
    # actually describe: "the wolf sign was hung on a sapling" (chicagology's Wolf's
    # Point note, chicagology_prefire273), which is a slender trunk set in the ground
    # and not a wall bracket, and which the 2026-08-18 owner brief's engraving of the
    # tavern draws as a mast-tall pole with a cross-arm and the board flying from it.
    # A record has to choose; the default stays `bracket` so no other building moves.
    sign_mount: str = "bracket"

    # WHETHER THE DEVICE IS PAINTED ON THE BOARD, and it is a separate attribute
    # from `sign` for the reason gallows_braced is separate from gallows_frames: the
    # subject is one claim and the drawing is another, and they are evidenced
    # differently. `None` leaves the board blank, which is what every board in this
    # dataset was until T-0072 and what docs/LIBERTIES.md L25 argued for. `wolf`
    # paints a flat canine silhouette, and a record turning it on is claiming only
    # THAT a wolf was painted there — the outline is the archetype's own and owes
    # docs/LIBERTIES.md an entry.
    sign_device: str | None = None

    # The finish the 665-roof programme dealt this building, and how weathered its
    # roof is. NOT form attributes — they live in the record's `reconstruction`
    # block, which is why `from_phase` takes the record — and until T-0007 they were
    # read by `generators/inferred_placeholder.py` alone, so a weathered roof and a
    # fresh one were the same pixel on every archetype building in the town
    # (docs/RESEARCH/materials.md §4 finding 4). None on every named or documented
    # building, which carries no reconstruction block and therefore keeps exactly the
    # colours it had. `common/materials.py` is what turns either into a surface.
    finish_key: str | None = None
    roof_condition: str | None = None

    # per-attribute confidence, keyed by the attribute name in the record
    confidence: dict = field(default_factory=dict)

    # T-2386: optional reconstructed tone; keyword-only preserves the positional API.
    roof_colour: str | None = field(default=None, kw_only=True)

    def conf(self, attr: str, default: str = "reconstructed") -> float:
        """The _CONFIDENCE float for one attribute."""
        return CONFIDENCE_VALUE[self.confidence.get(attr, default)]

    def worst_conf(self, *attrs: str) -> float:
        """Least-confident wins — the contract's rule for geometry driven by
        several attributes."""
        return max((self.conf(a) for a in attrs), default=1.0)

    @property
    def resolved_addition_roof_pitch_deg(self) -> float:
        return self.roof_pitch_deg if self.frame_addition_roof_pitch_deg is None else self.frame_addition_roof_pitch_deg

    @property
    def addition_height_m(self) -> float:
        if self.frame_addition_height_m is not None:
            return self.frame_addition_height_m
        return 2.55 if self.frame_addition_stories == 1 else 4.7

    def validate(self) -> None:
        if self.end_gable_courses not in (None, "+x"):
            raise ParamError("end_gable_courses is None or +x")
        if self.end_gable_courses is not None:
            if (self.roof_type != "gable" or self.hip_end is not None or
                    self.compound_parts or self.frame_addition or self.loft or
                    self.front_gable_cladding is not None or
                    resolved_core_ridge_axis(self) != "x"):
                raise ParamError("end gable courses require a simple +X gable without hip, compound, frame addition or loft")
        if self.ridge_stack_cap_m is not None:
            cap = self.ridge_stack_cap_m
            if (self.chimney_ridge_at is None or self.compound_parts or
                    len(self.chimney_ridge_at) != 1 or not isinstance(cap, (tuple, list)) or
                    len(cap) != 2 or any(isinstance(v, bool) or not isinstance(v, (int, float)) or
                                         not math.isfinite(v) for v in cap)):
                raise ParamError("ridge_stack_cap_m needs one simple ridge stack and two finite dimensions")
            if not (0.02 <= cap[0] <= 0.20 and 0.04 <= cap[1] <= 0.25):
                raise ParamError("ridge_stack_cap_m needs 0.02..0.20m projection and 0.04..0.25m thickness")
        if self.front_gable_cladding not in (None, "log_courses"):
            raise ParamError("front_gable_cladding is None or log_courses")
        if self.front_gable_cladding is not None:
            if (self.roof_type != "gable" or self.hip_end is not None or
                    self.compound_parts or self.frame_addition or self.loft or
                    resolved_core_ridge_axis(self) != "y"):
                raise ParamError("front log-gable courses require a simple +Y gable without hip, compound, frame addition or loft")
        if self.front_door_state not in ("closed", "recess"):
            raise ParamError("front_door_state is closed or recess")
        if self.front_door_state == "recess" and (self.front_set_out is None or self.compound_parts or self.frame_addition or self.stories != 1):
            raise ParamError("a recessed front door needs a stated single-storey log front, without compound rooms or addition")
        if self.compound_door_state not in (None,"recess"):
            raise ParamError("compound_door_state is None or recess")
        if self.compound_log_profile not in (None,"rounded_relief"):
            raise ParamError("compound_log_profile is None or rounded_relief")
        if (self.compound_door_state is not None or self.compound_log_profile is not None) and self.compound_joint!="elbow":
            raise ParamError("compound opening/profile requires bounded elbow")
        if self.compound_log_profile is not None and self.compound_wall_cladding!="log_courses":
            raise ParamError("rounded compound relief requires explicit log-course envelope")
        if self.compound_wall_cladding not in (None, "log_courses"):
            raise ParamError("compound_wall_cladding is None or log_courses")
        if (isinstance(self.compound_roof_overhang_m, bool) or
                not isinstance(self.compound_roof_overhang_m, (int,float)) or
                not math.isfinite(self.compound_roof_overhang_m) or
                not 0 <= self.compound_roof_overhang_m <= .30):
            raise ParamError("compound_roof_overhang_m outside finite0..0.30m")
        if ((self.compound_wall_cladding is not None or self.compound_roof_overhang_m > 0)
                and self.compound_joint != "elbow"):
            raise ParamError("compound envelope controls require the bounded elbow")
        if self.sign_pole_set_out is not None:
            _validate_sign_pole_set_out(self)
        if self.compound_joint not in (None, "elbow"):
            raise ParamError("compound_joint is None or elbow")
        if self.compound_joint is not None and not self.compound_parts:
            raise ParamError("compound_joint needs compound_parts")
        if self.roof_pipe is not None:
            if self.compound_joint != "elbow":
                raise ParamError("roof_pipe requires the elbow joint")
            if (not isinstance(self.roof_pipe, tuple) or len(self.roof_pipe) != 3 or
                    any(isinstance(v,bool) or not isinstance(v,(int,float)) or not math.isfinite(v) for v in self.roof_pipe)):
                raise ParamError("roof_pipe needs three finite numbers")
            at,diameter,head=self.roof_pipe
            if not (0.15 <= at <= 0.85 and 0.08 <= diameter <= 0.25 and 0.3 <= head <= 1.5):
                raise ParamError("roof_pipe fraction/diameter/head outside bounds")
        if self.frame_addition_side == "elbow" and self.compound_joint != "elbow":
            raise ParamError("elbow addition needs the bounded joined compound")
        if self.compound_parts:
            _validate_compound(self)
        if self.compound_eave_heights_m is not None:
            heights = self.compound_eave_heights_m
            if (not self.compound_parts or self.compound_joint is not None or
                    not isinstance(heights, tuple) or len(heights) != len(self.compound_parts)):
                raise ParamError("compound eave heights must name each independent room")
            if any(not _finite(h) or not 1.8 <= h <= 3.6 for h in heights):
                raise ParamError("compound eave heights outside one-storey bounds")
            if (_finite(self.compound_clapboard_height_m) and
                    any(self.compound_clapboard_height_m > h - 0.14 for h in heights)):
                raise ParamError("compound boarding must leave upper logs on every room")
            for index, part in enumerate(self.compound_parts):
                if part[3] == "door" and heights[index] < 2.1:
                    raise ParamError("compound door needs wall above its head")
        if self.compound_apertures:
            _validate_compound_apertures(self)
        if self.compound_ridge_stacks is not None:
            if not self.compound_parts or self.compound_joint is not None:
                raise ParamError("compound ridge stacks need independent connected rooms")
            if (not isinstance(self.compound_ridge_stacks, tuple) or
                    len(self.compound_ridge_stacks) != self.chimneys or not self.chimneys):
                raise ParamError("compound ridge stacks must name each stated chimney")
            occupied = []
            for entry in self.compound_ridge_stacks:
                if not isinstance(entry, tuple) or len(entry) != 3:
                    raise ParamError("compound ridge stack needs room, ridge fraction, shaft width")
                room, at, width = entry
                if (isinstance(room, bool) or not isinstance(room, int) or
                        not 0 <= room < len(self.compound_parts)):
                    raise ParamError("compound ridge stack names an absent room")
                if any(isinstance(v, bool) or not isinstance(v, (int, float)) or
                       not math.isfinite(v) for v in (at, width)):
                    raise ParamError("compound ridge stack needs finite dimensions")
                if not 0.05 <= at <= 0.95 or not 0.4 <= width <= 1.2:
                    raise ParamError("compound ridge stack fraction or width outside bounds")
                _wall, roof, axis, _opening = self.compound_parts[room]
                cross_span = roof[3] - roof[1] if axis == "x" else roof[2] - roof[0]
                ridge = compound_wall_height(self, room) + (cross_span / 2 + COMPOUND_ROOF_OVERHANG_M) * math.tan(math.radians(self.roof_pitch_deg))
                if self.chimney_head_m is not None and self.chimney_head_m < ridge + 0.3:
                    raise ParamError("compound ridge stack head must clear its own roof")
                span = roof[2] - roof[0] if axis == "x" else roof[3] - roof[1]
                if width / 2 > min(at, 1 - at) * span:
                    raise ParamError("compound ridge stack crosses the roof end")
                for other_room, other_at, other_width in occupied:
                    if room == other_room and abs(at - other_at) * span <= (width + other_width) / 2:
                        raise ParamError("compound ridge stacks overlap")
                occupied.append(entry)
        if self.compound_clapboard_height_m is not None:
            h = self.compound_clapboard_height_m
            if (isinstance(h, bool) or not isinstance(h, (int, float))
                    or not math.isfinite(h) or not 0.14 <= h <= self.wall_height_m - 0.14):
                raise ParamError("compound_clapboard_height_m must leave at least one course of boards and exposed upper logs")
            if not self.compound_parts or self.compound_joint is not None:
                raise ParamError("partial compound boarding needs independent connected rooms, not a plain house or elbow")
        if not 2.0 <= self.width_m <= 40.0:
            raise ParamError(f"width_m {self.width_m} outside plausible range 2-40 m "
                             f"for a log building")
        if not 2.0 <= self.depth_m <= 40.0:
            raise ParamError(f"depth_m {self.depth_m} outside plausible range 2-40 m "
                             f"for a log building")
        if self.stories not in (1, 2):
            raise ParamError(f"stories {self.stories} not in 1..2 — a log core of "
                             f"three storeys is not a thing at the forks in 1835")
        if not 1.8 <= self.wall_height_m <= 7.0:
            raise ParamError(f"wall_height_m {self.wall_height_m} outside 1.8-7 m")
        if self.stories == 1 and self.wall_height_m > 3.6:
            raise ParamError(f"wall_height_m {self.wall_height_m} is two storeys' worth "
                             f"of wall on a one-storey record; set stories or the height")
        if self.roof_type not in LOG_ROOF_TYPES:
            raise ParamError(
                f"roof_type '{self.roof_type}' not in {LOG_ROOF_TYPES}. log_dwelling "
                f"builds gable and shed only; a hip or gambrel roof on a log building "
                f"here would be an invention, so it is refused rather than substituted")
        if self.roof_ridge_axis not in (None, "x", "y"):
            raise ParamError("roof_ridge_axis must be None, x or y")
        if self.roof_ridge_axis is not None:
            if self.roof_type != "gable":
                raise ParamError("roof_ridge_axis states a gable ridge, not a shed roof")
            if self.hip_end is not None:
                raise ParamError("roof_ridge_axis with hip_end is not supported; keep the existing hipped-roof axis")
            if getattr(self, "compound_parts", ()):
                raise ParamError("roof_ridge_axis with compound_parts: each part already states its axis")
        if not 15.0 <= self.roof_pitch_deg <= 55.0:
            raise ParamError(f"roof_pitch_deg {self.roof_pitch_deg} outside 15-55 deg")
        if self.construction != "log":
            raise ParamError(
                f"construction '{self.construction}' is not log — a mostly-frame "
                f"building belongs to the frame_tavern archetype, and which side of "
                f"that line a building falls on is a research judgement, not a default")
        for k, v in self.confidence.items():
            if v not in CONFIDENCE_VALUE:
                raise ParamError(f"confidence['{k}'] = '{v}' is not a confidence level")
        if self.roof_colour not in (None, "deep_brown"):
            raise ParamError(f"roof_colour {self.roof_colour!r} not in (None, 'deep_brown')")
        if self.roof_colour == "deep_brown" and self.conf("roof_colour") != 1.0:
            raise ParamError("deep_brown roof_colour is an explicitly reconstructed tonal proxy, "
                             "not an attested pigment or weathering history")
        if self.sign is not None and not str(self.sign).strip():
            raise ParamError("sign is present but empty — omit it or say what it showed")
        if self.sign_mount not in SIGN_MOUNTS:
            raise ParamError(
                f"sign_mount '{self.sign_mount}' not in {SIGN_MOUNTS} — how a board "
                f"was displayed is evidence, so an unknown mounting is refused "
                f"rather than defaulted to the commonest one")
        if self.sign_device not in SIGN_DEVICES:
            raise ParamError(
                f"sign_device '{self.sign_device}' not in {SIGN_DEVICES} — this "
                f"archetype draws only the devices whose outline it owns")
        if self.sign_device is not None and self.sign is None:
            raise ParamError(
                "sign_device is set with no sign — a device is painted ON a board, "
                "so the board has to be stated first")
        if not isinstance(self.chimneys, int) or isinstance(self.chimneys, bool):
            raise ParamError(f"chimneys {self.chimneys!r} is not a whole number — the "
                             f"record states a count, not whether there was one")
        # Two is the ceiling because two is the number this archetype can place with
        # an argument behind it: one on the log core, one on the frame addition. A
        # third stack would have to go somewhere invented for no stated reason, and
        # a log pen at the forks carrying three is a claim a record should make
        # explicitly rather than have an archetype guess at.
        if not 0 <= self.chimneys <= 2:
            raise ParamError(f"chimneys {self.chimneys} outside 0..2 for a log dwelling; "
                             f"this archetype places one at the core's gable and one on "
                             f"the frame addition, and has nowhere argued to put a third")
        if self.chimneys > 1 and not self.frame_addition and self.width_m < 4.0:
            raise ParamError(f"two stacks on a {self.width_m} m log pen with no frame "
                             f"addition would stand within a metre of each other")
        if self.frame_addition_cladding not in ("clapboard", "log_lower_vertical_upper"):
            raise ParamError(f"frame_addition_cladding {self.frame_addition_cladding!r} is unsupported")
        if self.frame_addition_cladding != "clapboard" and (not self.frame_addition or self.frame_addition_stories != 2):
            raise ParamError("mixed addition cladding needs a two-storey frame addition")
        if self.frame_addition:
            self._validate_addition()
        if self.chimney_end not in CHIMNEY_ENDS:
            raise ParamError(f"chimney_end {self.chimney_end!r} not in {CHIMNEY_ENDS}")
        if self.chimney_end == "max":
            cx0, cy0, cx1, cy1 = core_extent(self)
            if self.frame_addition:
                raise ParamError("chimney_end 'max' with a frame addition: the addition "
                                 "already owns the stack at that end")
            if self.roof_type != "shed" and resolved_core_ridge_axis(self) == "y":
                raise ParamError("chimney_end 'max' on a gable-fronted cabin is its "
                                 "facade, and a stack is not what that elevation carries")
        if self.chimney_head_m is not None:
            if self.chimney_ridge_at is not None or self.chimneys == 0:
                raise ParamError("chimney_head_m is a gable stack's head; this record has "
                                 "none, or its stacks are on the ridge")
            if not self.wall_height_m + 0.9 <= self.chimney_head_m <= 12.0:
                raise ParamError(f"chimney_head_m {self.chimney_head_m} must clear the "
                                 f"{self.wall_height_m} m eave by 0.9 m")
        if self.log_finish not in LOG_FINISHES:
            raise ParamError(f"log_finish {self.log_finish!r} not in {LOG_FINISHES}")
        if self.front_set_out is not None:
            self._validate_set_out()
        if self.lean_to:
            if self.roof_ridge_axis == "y":
                raise ParamError("lean_to stands against an x-axis core ridge gable")
            if self.chimney_ridge_at is not None or self.frame_addition:
                raise ParamError("lean_to stands beyond a gable stack, and this record's "
                                 "stack is on the ridge or its end is an addition")
            if self.roof_type != "gable":
                raise ParamError("lean_to needs a gable roof to stand against a gable")
            if not 0.8 <= self.lean_to_length_m <= 6.0:
                raise ParamError(f"lean_to_length_m {self.lean_to_length_m} outside 0.8..6.0")
            if not 1.0 <= self.lean_to_width_m <= self.depth_m:
                raise ParamError(f"lean_to_width_m {self.lean_to_width_m} outside "
                                 f"1.0..{self.depth_m} (the gable it stands against)")
            if self.lean_to_pitch_deg is not None and not 15 <= self.lean_to_pitch_deg <= 55:
                raise ParamError(f"lean_to_pitch_deg {self.lean_to_pitch_deg} outside 15..55")
            if self.chimneys > 0:
                room = max(self.depth_m / 2.0 - STACK_HALF_M, 0.0)
                cross = max(-room, min(room, self.chimney_cross_m))
                stack_back = self.depth_m / 2.0 + cross - STACK_HALF_M
                if self.lean_to_width_m > stack_back + 1e-6:
                    raise ParamError(f"lean_to_width_m {self.lean_to_width_m} runs past "
                                     f"the back wall from behind the stack, whose back "
                                     f"is {stack_back:.2f} m from it: slide the stack "
                                     f"(chimney_cross_m) or narrow the lean-to")
            if not 1.5 <= self.lean_to_wall_m <= self.wall_height_m:
                raise ParamError(f"lean_to_wall_m {self.lean_to_wall_m} outside "
                                 f"1.5..{self.wall_height_m}: a lean-to is lower than the house")
        if self.frame_addition_roof_pitch_deg is not None:
            v = self.frame_addition_roof_pitch_deg
            if not self.frame_addition or isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) or not 15 <= v <= 55:
                raise ParamError("frame_addition_roof_pitch_deg needs an addition and a finite15..55 degree pitch")
        if self.frame_addition_front_set_out is not None:
            if not self.frame_addition or self.frame_addition_side != "end" or self.frame_addition_stories != 2:
                raise ParamError("frame_addition_front_set_out needs a two-storey end addition")
            if self.frame_addition_upper_windows is not None:
                raise ParamError("use either explicit frame front set-out or upper count, never both")
            spec = self.frame_addition_front_set_out
            if not isinstance(spec, tuple) or not 1 <= len(spec) <= 12:
                raise ParamError("frame_addition_front_set_out needs 1..12 rectangles")
            for row in spec:
                if not isinstance(row, (tuple, list)) or len(row) != 5 or row[0] not in ("window", "door"):
                    raise ParamError("frame front rectangle is (kind,u0,u1,z0,z1)")
                kind, u0, u1, z0, z1 = row
                if any(isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) for v in row[1:]):
                    raise ParamError("frame front rectangle needs finite numeric coordinates")
                if not 0.15 <= u0 < u1 <= self.frame_addition_width_m-0.15 or not 0 <= z0 < z1 <= self.addition_height_m-0.15:
                    raise ParamError("frame front rectangle exceeds wall bounds")
                if kind == "door" and (z0 > 0.05 or z1 > self.addition_height_m/2-0.15):
                    raise ParamError("frame front door must stand on ground below upper floor")
            for story in range(2):
                lo, hi = story*self.addition_height_m/2, (story+1)*self.addition_height_m/2
                if not any(row[0] == "window" and lo <= row[3] < row[4] <= hi for row in spec):
                    raise ParamError("explicit frame front needs a window band in each storey")
            if sum(row[0] == "door" for row in spec) != 1:
                raise ParamError("explicit frame front needs one ground door")
            for i, a in enumerate(spec):
                for b in spec[i+1:]:
                    if max(a[3],b[3]) < min(a[4],b[4]) and max(a[1]-b[2],b[1]-a[2]) < 0.15:
                        raise ParamError("frame front rectangles overlap or lack pier clearance")
        if self.frame_addition_upper_windows is not None:
            n = self.frame_addition_upper_windows
            if isinstance(n, bool) or not isinstance(n, int) or not 1 <= n <= 3:
                raise ParamError("frame_addition_upper_windows is a whole count in 1..3")
            if not self.frame_addition or self.frame_addition_side != "front" or self.frame_addition_stories != 2:
                raise ParamError("frame_addition_upper_windows needs a two-storey front addition")
            span = self.frame_addition_width_m
            if span * 0.22 < ADDITION_WIN_HALF_M or (n > 1 and span * 0.56 / (n - 1) <= 2 * ADDITION_WIN_HALF_M):
                raise ParamError("frame_addition_upper_windows overlaps its neighbour or wall edge")
        if self.frame_addition_ridge_stack is not None:
            if not self.frame_addition or self.chimneys != 2 or self.chimney_ridge_at is not None:
                raise ParamError("frame_addition_ridge_stack needs one core stack and one "
                                 "addition stack, not a core-ridge list")
            spec = self.frame_addition_ridge_stack
            if len(spec) != 3 or any(isinstance(v, bool) or not isinstance(v, (int, float))
                                     or not math.isfinite(v) for v in spec):
                raise ParamError("frame_addition_ridge_stack is (ridge fraction, width m, head m)")
            f, width, head = spec
            if not 0.05 <= f <= 0.95 or not 0.4 <= width <= 1.2 or not 0.3 <= head <= 1.5:
                raise ParamError("frame_addition_ridge_stack needs fraction 0.05..0.95, "
                                 "width 0.4..1.2 m and head 0.3..1.5 m")
        if self.chimney_ridge_at is not None:
            if len(self.chimney_ridge_at) != self.chimneys:
                raise ParamError(f"chimney_ridge_at names {len(self.chimney_ridge_at)} stacks "
                                 f"for a record that counts {self.chimneys}")
            if any(not 0.05 <= f <= 0.95 for f in self.chimney_ridge_at):
                raise ParamError(f"chimney_ridge_at {self.chimney_ridge_at}: each stack "
                                 f"stands between 0.05 and 0.95 of the ridge")
            if self.roof_type != "gable":
                raise ParamError("chimney_ridge_at needs a gable roof to have a ridge")
        if self.ridge_stack_w_m is not None:
            if self.chimney_ridge_at is None:
                raise ParamError("ridge_stack_w_m sizes a ridge stack, and this record "
                                 "names none (chimney_ridge_at)")
            if not 0.4 <= self.ridge_stack_w_m <= 1.2:
                raise ParamError(f"ridge_stack_w_m {self.ridge_stack_w_m} outside 0.4-1.2 m")
        if self.ridge_stack_head_m is not None:
            if self.chimney_ridge_at is None:
                raise ParamError("ridge_stack_head_m sets a ridge stack's head, and this "
                                 "record names none (chimney_ridge_at)")
            if not 0.3 <= self.ridge_stack_head_m <= 1.5:
                raise ParamError(f"ridge_stack_head_m {self.ridge_stack_head_m} outside 0.3-1.5 m")
        if self.hip_inset_m is not None and self.hip_end is None:
            raise ParamError("hip_inset_m sets a hipped end, and this record names none (hip_end)")
        if self.hip_end is not None:
            if self.hip_end not in CHIMNEY_ENDS:
                raise ParamError(f"hip_end {self.hip_end!r} not in {CHIMNEY_ENDS}")
            cx0, cy0, cx1, cy1 = core_extent(self)
            if self.roof_type != "gable" or resolved_core_ridge_axis(self) != "x":
                raise ParamError("hip_end hips one end of a gable roof whose ridge runs "
                                 "along the front; this record has no such ridge")
            if self.frame_addition or self.lean_to or self.loft or self.end_openings:
                raise ParamError("hip_end with a frame addition, lean-to, loft hatch or "
                                 "end openings: each of those stands against a gable end")
            if self.hip_inset_m is not None and not 0.3 <= self.hip_inset_m <= (cy1 - cy0) / 2.0:
                raise ParamError(f"hip_inset_m {self.hip_inset_m} outside 0.3 m to half the "
                                 f"span ({(cy1 - cy0) / 2.0:.2f} m)")
            if self.chimneys > 0 and self.chimney_ridge_at is None:
                raise ParamError("hip_end with a gable-end stack: a hipped end has no "
                                 "gable to carry it, so the record puts its stacks on the "
                                 "ridge (chimney_ridge_at)")
        if not 1 <= self.front_windows_per_side <= 3:
            raise ParamError(f"front_windows_per_side {self.front_windows_per_side} outside 1..3")
        if self.window_w_m is not None and not 0.4 <= self.window_w_m <= 1.2:
            raise ParamError(f"window_w_m {self.window_w_m} outside 0.4-1.2 m")
        if self.window_h_m is not None and not 0.5 <= self.window_h_m <= 1.8:
            raise ParamError(f"window_h_m {self.window_h_m} outside 0.5-1.8 m")
        if self.piazza:
            if self.frame_addition and self.frame_addition_side == "front":
                raise ParamError("a piazza and a front addition both claim the facade")
            if not 1.2 <= self.piazza_depth_m <= 3.5:
                raise ParamError(f"piazza_depth_m {self.piazza_depth_m} outside 1.2-3.5 m: "
                                 f"shallower is a stoop, deeper a room")
            if not 2 <= self.piazza_posts <= 12:
                raise ParamError(f"piazza_posts {self.piazza_posts} outside 2..12")
            if self.wall_height_m < 2.6:
                raise ParamError(f"a piazza roof hung under a {self.wall_height_m} m eave "
                                 f"leaves no headroom at its posts; it needs 2.6 m of wall")
            if self.piazza_roof not in PIAZZA_ROOFS:
                raise ParamError(f"piazza_roof '{self.piazza_roof}' not in {PIAZZA_ROOFS}")
            if self.piazza_pitch_deg is not None and not (
                    5.0 <= self.piazza_pitch_deg < self.roof_pitch_deg):
                raise ParamError(f"piazza_pitch_deg {self.piazza_pitch_deg} outside 5 degrees "
                                 f"to the main roof's {self.roof_pitch_deg}: a piazza roof "
                                 f"is flatter than the house's own")
            if self.piazza_roof == "swept":
                if self.roof_type != "gable":
                    raise ParamError("a swept piazza roof breaks from a gable's front slope")
                if self.piazza_plate_m is None:
                    raise ParamError("a swept piazza roof states its plate, piazza_plate_m")
                if not 2.2 <= self.piazza_plate_m <= self.wall_height_m + 0.3:
                    raise ParamError(f"piazza_plate_m {self.piazza_plate_m} outside 2.2 m to "
                                     f"0.3 m over the {self.wall_height_m} m eave")
            elif self.piazza_plate_m is not None:
                raise ParamError("piazza_plate_m is a swept roof's; a hung roof's plate "
                                 "falls where its eave and pitch leave it")
        elif (self.piazza_roof != "hung" or self.piazza_plate_m is not None
              or self.piazza_pitch_deg is not None):
            raise ParamError("piazza_roof, piazza_plate_m and piazza_pitch_deg need a piazza")
        if self.end_openings:
            if self.roof_type != "gable" or resolved_core_ridge_axis(self) != "x":
                raise ParamError("end_openings stand in the +/-x gable ends, so they need "
                                 "a gable roof whose ridge runs along x")
            if self.frame_addition and self.frame_addition_side == "end":
                raise ParamError("an end addition covers a gable end")
        if self.end_door_height_m is not None:
            if (not _finite(self.end_door_height_m)
                    or not 1.6 <= self.end_door_height_m <= self.wall_height_m - 0.15):
                raise ParamError("end_door_height_m must be finite, at least1.6m and "
                                 "at least0.15m below the wall plate")
            if not any(kind == "door" for _end, kind, _at, _z in self.end_openings):
                raise ParamError("end_door_height_m needs an explicit end_openings door")
        apex = self.wall_height_m + self.depth_m / 2.0 * math.tan(
            math.radians(self.roof_pitch_deg))
        for end, kind, at, z in self.end_openings:
            if end not in GABLE_ENDS or kind not in END_OPENING_KINDS:
                raise ParamError(f"end_openings entry ({end}, {kind}, {at}): end is one of "
                                 f"{GABLE_ENDS} and kind one of {END_OPENING_KINDS}")
            if not 0.15 <= at <= 0.85:
                raise ParamError(f"end_openings at {at} outside 0.15-0.85 of the end wall")
            if kind in ("light", "hatch") and z is None or kind == "door" and z is not None:
                raise ParamError(f"end_openings {kind} at {at}: a light states its centre "
                                 f"height z, and a door does not")
            if kind == "window" and z is not None:
                half = (self.window_h_m or 0.72) / 2.0
                if not 0.5 <= z - half and z + half <= self.wall_height_m - 0.1:
                    raise ParamError(f"end_openings window at z {z} does not stand in the "
                                     f"log wall under the {self.wall_height_m} m eave")
            if z is not None and not 1.0 <= z <= apex - 0.6:
                raise ParamError(f"end_openings light at z {z} outside 1.0 m to 0.6 m "
                                 f"under the {apex:.2f} m apex")
            if z is not None and z - LIGHT_HALF_H_M < self.wall_height_m < z + LIGHT_HALF_H_M:
                raise ParamError(f"end_openings light at z {z} straddles the "
                                 f"{self.wall_height_m} m eave: it is in the log wall or "
                                 f"in the gable above it, not both")

    def _validate_set_out(self) -> None:
        if self.stories != 1 or (self.frame_addition and self.frame_addition_side != "end"):
            raise ParamError("front_set_out states a one-storey log front; this record "
                             "has an upper storey or a frame addition")
        x0, _y0, x1, _y1 = core_extent(self)
        rects = core_front_rects(self)
        if not any(k == "door" for k, *_ in rects):
            raise ParamError("front_set_out has no door, and a cabin has to have one")
        last = x0
        for kind, u0, u1, z0, z1 in rects:
            if kind not in ("door", "window"):
                raise ParamError(f"front_set_out kind {kind!r} is not door or window")
            if u0 < last + 0.15 or u1 > x1 - 0.15:
                raise ParamError(f"front_set_out {kind} at {u0:.2f}..{u1:.2f} m overlaps "
                                 f"its neighbour or the corner: give them in order, apart")
            if z0 < 0.0 or z1 > self.wall_height_m - 0.15:
                raise ParamError(f"front_set_out {kind} head {z1:.2f} m reaches the eave")
            last = u1

    def _validate_addition(self) -> None:
        if self.frame_addition_side not in ADDITION_SIDES:
            raise ParamError(f"frame_addition_side '{self.frame_addition_side}' "
                             f"not in {ADDITION_SIDES}")
        if self.frame_addition_stories not in (1, 2):
            raise ParamError(f"frame_addition_stories {self.frame_addition_stories} "
                             f"not in 1..2")
        if not 1.8 <= self.addition_height_m <= 7.0:
            raise ParamError(f"frame addition height {self.addition_height_m} "
                             f"outside 1.8-7 m")
        if self.frame_addition_width_m > self.width_m:
            raise ParamError("frame addition is wider than the footprint it sits in")
        if self.frame_addition_depth_m > self.depth_m:
            raise ParamError("frame addition is deeper than the footprint it sits in")
        # The addition is carved out of the footprint, so what is left has to still be
        # a building. 2 m is about the smallest single-pen log room anyone lived in.
        if self.frame_addition_side in ("end", "elbow"):
            if self.width_m - self.frame_addition_width_m < 2.0:
                raise ParamError(
                    f"an end addition {self.frame_addition_width_m} m wide leaves only "
                    f"{self.width_m - self.frame_addition_width_m:.2f} m of log core "
                    f"inside a {self.width_m} m footprint; widen the footprint or "
                    f"record the building as frame")
        elif self.depth_m - self.frame_addition_depth_m < 2.0:
            raise ParamError(
                f"a front addition {self.frame_addition_depth_m} m deep leaves only "
                f"{self.depth_m - self.frame_addition_depth_m:.2f} m of log core "
                f"inside a {self.depth_m} m footprint; deepen the footprint or "
                f"record the building as frame")


# T-4099. NOTHING TOO LOW TO STAND IN. The owner answered on 2026-12-08: "nothing too
# low to stand in should be possible all buildings should be able to be walked into".
# A storey a visitor walks is at least 2.5 m floor to floor (2.2 m clear under a 0.3 m
# floor, the interior contract's figure in docs/INTERIORS.md), and a door a visitor
# walks through at least 1.9 m to its head (1.88 m clear over the 0.02 m sill), so a
# record whose eave or door is lower is drawn with the one that can. Stated values stay
# in the record; this is the drawing's floor under them, applied before validation.
STANDING_STOREY_M = 2.5
WALKED_DOOR_CLEAR_M = 1.88


def _standing(p: "LogDwellingParams") -> None:
    """Two storeys of log at 2.5 m a storey, and a stated front door at 1.88 m clear."""
    if p.stories >= 2:
        p.wall_height_m = max(p.wall_height_m, STANDING_STOREY_M * int(p.stories))
    if p.door_h_m is not None and p.door_h_m < WALKED_DOOR_CLEAR_M:
        p.door_h_m = WALKED_DOOR_CLEAR_M
        # the set-out keeps 0.15 m of log over every head, and the windows share it
        p.wall_height_m = max(p.wall_height_m, round(0.02 + WALKED_DOOR_CLEAR_M + 0.15, 3))
    if p.compound_parts:
        # an elbow's stated doors (the Wolf Point's 1.8 and 1.7 m) to 1.9 m at the head
        head = round(0.02 + WALKED_DOOR_CLEAR_M, 3)
        parts = []
        for r, roof, axis, opening in p.compound_parts:
            if isinstance(opening, (tuple, list)):
                opening = type(opening)(
                    (f, k, u0, u1, z0, max(z1, z0 + WALKED_DOOR_CLEAR_M, head) if k == "door" else z1)
                    for f, k, u0, u1, z0, z1 in opening)
            parts.append((r, roof, axis, opening))
        p.compound_parts = type(p.compound_parts)(parts)
    if p.compound_eave_heights_m is not None and p.roof_type == "gable":
        # T-4108: each room of a compound open to its own gable at standing height inside
        # its wall line, as a one-storey house is below (the Cobweb Castle's 2.0 m wings)
        rise = 0.25 * math.tan(math.radians(p.roof_pitch_deg))
        p.compound_eave_heights_m = tuple(max(h, round(2.25 - rise, 3)) for h in p.compound_eave_heights_m)
    if p.stories == 1 and not p.loft and p.roof_type == "gable":
        # one storey open to its gable: 2.1 m clear inside the wall line, under 0.15 m
        # of rafter and board, where the roof stands 0.25 m of overhang over the wall head
        rise = 0.25 * math.tan(math.radians(p.roof_pitch_deg))
        p.wall_height_m = max(p.wall_height_m, round(2.25 - rise, 3))

def from_phase(phase: dict, record: dict | None = None) -> LogDwellingParams:
    """Resolve one structure phase into generator parameters.

    Reads only the attested `value` of each form attribute plus its confidence.
    Footprint dimensions come from the phase footprint polygon's bounding box — the
    polygon is authoritative, width and depth are derived.
    """
    form = phase.get("form", {})

    def val(attr, default=None):
        a = form.get(attr)
        return default if a is None else a.get("value", default)

    def conf(attr, default="reconstructed"):
        a = form.get(attr)
        return default if a is None else a.get("confidence", default)

    poly = phase.get("footprint", {}).get("polygon") or []
    if len(poly) < 3:
        raise ParamError("footprint polygon needs at least 3 points")
    xs = [p[0] for p in poly]
    ys = [p[1] for p in poly]
    width, depth = max(xs) - min(xs), max(ys) - min(ys)

    # `dock` is excluded from the sweep because this builder never reads it, the same
    # exclusion `frame_storefront_params` makes and for the same reason: a dock
    # statement selects a deck on the RENDERER's wharf layer
    # (tools/generate_river_wharves.py), not a metre of this mesh, and
    # generators/mesh_inputs.py hashes exactly what the builder can see — "only a
    # value the generator reads counts". Without it, stating the landing at Robert
    # Kinzie's store (T-0107) would have marked that GLB stale on the day the
    # statement was authored, on a runner with no Blender, when not one of its
    # vertices could move. The storefront archetype learned this on the five South
    # Water stores (T-0062); this is the log archetype carrying the same lesson.
    # `reconstruction` is the 665-roof programme's own block: it is present on every
    # anonymous or household roof it dealt and absent from every named building.
    recon = (record or {}).get("reconstruction") or {}
    confidences = {a: conf(a) for a in form if a != "dock"}
    confidences["footprint"] = phase.get("footprint", {}).get("confidence", "reconstructed")

    stories = int(val("stories", 1))
    sign = val("sign")

    p = LogDwellingParams(
        width_m=round(width, 3),
        depth_m=round(depth, 3),
        stories=stories,
        wall_height_m=float(val("wall_height_m", 2.5 if stories == 1 else 4.6)),
        roof_type=str(val("roof_type", "gable")),
        roof_pitch_deg=float(val("roof_pitch_deg", 35.0)),
        construction=str(val("construction", "log")),
        compound_parts=tuple((tuple(float(v) for v in item["wall_rect"]),
                              tuple(float(v) for v in item["roof_rect"]),
                              str(item["ridge_axis"]), item.get("front_opening"))
                             for item in (val("compound_parts") or ())),
        compound_joint=val("compound_joint"),
        compound_wall_cladding=val("compound_wall_cladding"),
        compound_door_state=val("compound_door_state"),
        compound_log_profile=val("compound_log_profile"),
        compound_roof_overhang_m=val("compound_roof_overhang_m",0.0),
        compound_apertures=_read_compound_apertures(val("compound_apertures")),
        compound_clapboard_height_m=val("compound_clapboard_height_m"),
        compound_ridge_stacks=(None if val("compound_ridge_stacks") is None else
                               tuple(tuple(entry) for entry in val("compound_ridge_stacks"))),
        compound_eave_heights_m=(None if val("compound_eave_heights_m") is None else
                                 tuple(val("compound_eave_heights_m"))),
        sign_pole_set_out=_read_sign_pole_set_out(val("sign_pole_set_out")),
        roof_pipe=(None if val("roof_pipe") is None else tuple(val("roof_pipe"))),
        roof_ridge_axis=(None if val("roof_ridge_axis") is None
                         else str(val("roof_ridge_axis"))),
        front_gable_cladding=val("front_gable_cladding"),
        end_gable_courses=val("end_gable_courses"),
        loft=bool(val("loft", False)),
        chimneys=int(val("chimneys", 1)),
        frame_addition=bool(val("frame_addition", False)),
        frame_addition_side=str(val("frame_addition_side", "front")),
        frame_addition_width_m=float(val("frame_addition_width_m",
                                         round(width * 0.5, 3))),
        frame_addition_depth_m=float(val("frame_addition_depth_m",
                                         round(depth * 0.5, 3))),
        frame_addition_stories=int(val("frame_addition_stories", 2)),
        frame_addition_cladding=str(val("frame_addition_cladding", "clapboard")),
        frame_addition_ridge_stack=(None if val("frame_addition_ridge_stack") is None
                                    else tuple(val("frame_addition_ridge_stack"))),
        frame_addition_upper_windows=val("frame_addition_upper_windows"),
        frame_addition_roof_pitch_deg=val("frame_addition_roof_pitch_deg"),
        frame_addition_front_set_out=(None if val("frame_addition_front_set_out") is None else
            tuple((o["kind"], o["u0"], o["u1"], o["z0"], o["z1"])
                  for o in val("frame_addition_front_set_out"))),
        frame_addition_height_m=(None if val("frame_addition_height_m") is None
                                 else float(val("frame_addition_height_m"))),
        frame_paint=str(val("frame_paint", "unpainted")),
        piazza=bool(val("piazza", False)),
        piazza_depth_m=float(val("piazza_depth_m", 2.1)),
        piazza_posts=int(val("piazza_posts", 6)),
        piazza_rail=bool(val("piazza_rail", False)),
        piazza_roof=str(val("piazza_roof", "hung")),
        piazza_plate_m=(None if val("piazza_plate_m") is None
                        else float(val("piazza_plate_m"))),
        piazza_pitch_deg=(None if val("piazza_pitch_deg") is None
                          else float(val("piazza_pitch_deg"))),
        end_openings=tuple((str(o["end"]), str(o["kind"]), float(o["at"]),
                            None if o.get("z") is None else float(o["z"]))
                           for o in (val("end_openings") or ())),
        end_door_height_m=(None if val("end_door_height_m") is None
                           else float(val("end_door_height_m"))),
        front_windows_per_side=int(val("front_windows_per_side", 1)),
        window_w_m=(None if val("window_w_m") is None else float(val("window_w_m"))),
        window_h_m=(None if val("window_h_m") is None else float(val("window_h_m"))),
        front_shutters=(None if val("front_shutters") is None else bool(val("front_shutters"))),
        front_set_out=(None if val("front_set_out") is None
                       else tuple((str(k), float(a)) for k, a in val("front_set_out"))),
        door_w_m=(None if val("door_w_m") is None else float(val("door_w_m"))),
        door_h_m=(None if val("door_h_m") is None else float(val("door_h_m"))),
        front_door_state=str(val("front_door_state", "closed")),
        chimney_end=str(val("chimney_end", "min")),
        chimney_cross_m=float(val("chimney_cross_m", 0.0)),
        chimney_head_m=(None if val("chimney_head_m") is None
                        else float(val("chimney_head_m"))),
        ridge_stack_w_m=(None if val("ridge_stack_w_m") is None
                         else float(val("ridge_stack_w_m"))),
        ridge_stack_head_m=(None if val("ridge_stack_head_m") is None
                            else float(val("ridge_stack_head_m"))),
        ridge_stack_cap_m=(None if val("ridge_stack_cap_m") is None
                           else tuple(val("ridge_stack_cap_m"))),
        hip_end=(None if val("hip_end") is None else str(val("hip_end"))),
        hip_inset_m=(None if val("hip_inset_m") is None else float(val("hip_inset_m"))),
        lean_to=bool(val("lean_to", False)),
        lean_to_length_m=float(val("lean_to_length_m", 2.4)),
        lean_to_width_m=float(val("lean_to_width_m", 3.0)),
        lean_to_wall_m=float(val("lean_to_wall_m", 2.0)),
        lean_to_pitch_deg=(None if val("lean_to_pitch_deg") is None
                           else float(val("lean_to_pitch_deg"))),
        log_finish=(None if val("log_finish") is None else str(val("log_finish"))),
        chimney_ridge_at=(None if val("chimney_ridge_at") is None
                          else tuple(float(f) for f in val("chimney_ridge_at"))),
        sign=(None if sign is None else str(sign)),
        sign_mount=str(val("sign_mount", "bracket")),
        sign_device=(None if val("sign_device") is None
                     else str(val("sign_device"))),
        # The programme's own finish deal, read off the record rather than the
        # phase. `wall_finish` in `common/materials.py` states the order these are
        # applied in and why a stated coating outranks them.
        finish_key=recon.get("finish_key"),
        # A record that states its roof's condition (T-2511: a picture draws it dark)
        # outranks the programme's deal, which no named building carries anyway.
        roof_condition=val("roof_condition", recon.get("roof_condition")),
        roof_colour=val("roof_colour"),
        confidence=confidences,
    )
    _standing(p)
    p.validate()
    if p.compound_parts:
        # Reject a compound whose occupied plan differs from the authoritative
        # polygon. Cell centres suffice for an orthogonal polygon and rectangles.
        if any(a[0] != b[0] and a[1] != b[1]
               for a, b in zip(poly, poly[1:] + poly[:1])):
            raise ParamError("compound_parts requires an orthogonal footprint")
        xs = sorted(set([v[0] for v in poly] + [v for r, *_ in p.compound_parts for v in (r[0], r[2])]))
        ys = sorted(set([v[1] for v in poly] + [v for r, *_ in p.compound_parts for v in (r[1], r[3])]))
        def inside(x, y):
            hits = 0
            for a, b in zip(poly, poly[1:] + poly[:1]):
                if (a[1] > y) != (b[1] > y):
                    at = a[0] + (y-a[1])*(b[0]-a[0])/(b[1]-a[1])
                    hits += at > x
            return bool(hits % 2)
        for xa, xb in zip(xs, xs[1:]):
            for ya, yb in zip(ys, ys[1:]):
                x, y = (xa+xb)/2, (ya+yb)/2
                occupied = any(r[0] < x < r[2] and r[1] < y < r[3]
                               for r, *_ in p.compound_parts)
                if occupied != inside(x, y):
                    raise ParamError("compound_parts union differs from footprint")
    return p


# ---------------------------------------------------------------------------
# THE ELEVATION'S SET-OUT, and the openings that fall out of it (T-0459).
#
# These live here so that something with no Blender can ask WHERE THE OPENINGS
# ARE. The signage layer is the caller that needed it: it hung painted names and
# wall boards at a height chosen for the trade, over whatever happened to be behind
# them.

# THE BUILDER READS THESE (T-0520). It used to compute the same rectangles beside
# them, which made two copies of one set-out and left a written rule — change one,
# change the other — as the only thing holding them together. It does not any more:
# the builder calls these functions, so an opening moved here moves on the mesh a
# visitor sees, and there is nowhere else to move it. What made that a ticket of its
# own is that the asset staleness hash covers each archetype's builder module BYTE
# FOR BYTE, so touching the three builders staled 212 assets and demanded the
# town-wide rebake that landed with the refactor.
# ---------------------------------------------------------------------------

def core_extent(p: "LogDwellingParams") -> tuple[float, float, float, float]:
    """The log core's rectangle inside the footprint bbox.

    The addition is carved OUT of the footprint rather than bolted onto it, so the
    whole building stays inside the polygon the record actually attests. See the
    dataclass docstring above.
    """
    w, d = p.width_m, p.depth_m
    if not p.frame_addition:
        return 0.0, 0.0, w, d
    if p.frame_addition_side in ("end", "elbow"):
        return 0.0, 0.0, w - p.frame_addition_width_m, d
    return 0.0, 0.0, w, d - p.frame_addition_depth_m


def resolved_core_ridge_axis(p: "LogDwellingParams") -> str:
    """The actual log-core ridge axis, shared by builder and validation (T-2372).

    A shed has no ridge to override and retains its x-axis high edge. None on a
    gable retains the old longer-plan-axis rule, including x on a square core.
    An explicit choice governs the roof, its gables, loft hatch and core stacks
    together; a footprint's longer dimension does not override a stated roof.
    """
    if p.roof_type == "shed":
        return "x"
    if p.roof_ridge_axis is not None:
        return p.roof_ridge_axis
    x0, y0, x1, y1 = core_extent(p)
    return "x" if (x1 - x0) >= (y1 - y0) else "y"


def addition_extent(p: "LogDwellingParams") -> tuple[float, float, float, float]:
    """The frame addition's rectangle. `front` is centred on the facade; `end` runs
    to the +x edge and aligns its front wall with the core's."""
    w, d = p.width_m, p.depth_m
    fw, fd = p.frame_addition_width_m, p.frame_addition_depth_m
    if p.frame_addition_side == "elbow":
        return w - fw, 0.0, w, fd
    if p.frame_addition_side == "end":
        return w - fw, max(d - fd, 0.0), w, d
    x0 = (w - fw) / 2.0
    return x0, d - fd, x0 + fw, d


def core_front_rects(p: "LogDwellingParams") -> list[tuple]:
    """The log core's front-wall openings as `(kind, u0, u1, z0, z1)`.

    Openings in a log wall were few and small because every one of them cuts the
    courses and has to be framed — one door and one or two small windows is the type.
    When a front addition exists it takes the front door, so the core gets a window
    where its door would have been.
    """
    if p.compound_parts:
        front = max(r[3] for r, *_ in p.compound_parts)
        return [entry[1:] for entry in compound_front_rects(p) if entry[0] == front]
    x0, _y0, x1, _y1 = core_extent(p)
    if p.front_set_out is not None:
        return _stated_front_rects(p, x0)
    front_taken = p.frame_addition and p.frame_addition_side == "front"
    story_h = p.wall_height_m / max(p.stories, 1)
    xm = (x0 + x1) / 2.0
    span = x1 - x0
    out: list[tuple] = []
    if not front_taken:
        out.append(("door", xm - DOOR_HALF_M, xm + DOOR_HALF_M, 0.02, 1.95))
    whalf = WIN_HALF_M if p.window_w_m is None else p.window_w_m / 2.0
    wh = 0.72 if p.window_h_m is None else p.window_h_m
    n = p.front_windows_per_side
    if n == 1:
        us = (xm - span * WIN_AT_FRAC, xm + span * WIN_AT_FRAC)
    else:
        # T-2497: n sash each side, evenly in the wall between the door and the corner
        step = (span / 2.0 - DOOR_HALF_M) / n
        offs = [DOOR_HALF_M + (k + 0.5) * step for k in range(n)]
        us = tuple(xm - o for o in reversed(offs)) + tuple(xm + o for o in offs)
    for story in range(p.stories):
        z0 = story * story_h + story_h * 0.34
        if p.window_h_m is not None:
            z0 = story * story_h + max(0.6, min(story_h * 0.34, story_h - wh - 0.45))
        for u in us:
            out.append(("window", u - whalf, u + whalf, z0, z0 + wh))
        if front_taken and story == 0:
            out.append(("window", xm - WIN_HALF_M, xm + WIN_HALF_M, z0, z0 + 0.72))
    return out


def _stated_front_rects(p: "LogDwellingParams", x0: float) -> list[tuple]:
    """A front a record sets out opening by opening (T-2511), in its own order.

    The doors stand on the sill the archetype's door does; every window hangs from
    the doors' head, so a long front reads on one line as the picture draws it.
    """
    dhalf = DOOR_HALF_M if p.door_w_m is None else p.door_w_m / 2.0
    head = 1.95 if p.door_h_m is None else 0.02 + p.door_h_m
    whalf = WIN_HALF_M if p.window_w_m is None else p.window_w_m / 2.0
    wh = 0.72 if p.window_h_m is None else p.window_h_m
    out: list[tuple] = []
    for kind, at in p.front_set_out:
        u = x0 + at
        if kind == "door":
            out.append(("door", u - dhalf, u + dhalf, 0.02, head))
        else:
            out.append((kind, u - whalf, u + whalf, head - wh, head))
    return out


def lean_to_extent(p: "LogDwellingParams") -> tuple[float, float, float, float] | None:
    """The lean-to's rectangle (T-2511), against the gable at `chimney_end`, from the
    back wall forward — or None where the record builds none."""
    if not p.lean_to:
        return None
    cx0, cy0, cx1, cy1 = core_extent(p)
    y0, y1 = cy0, cy0 + p.lean_to_width_m
    if p.chimneys > 0:
        room = max((cy1 - cy0) / 2.0 - STACK_HALF_M, 0.0)
        cross = max(-room, min(room, p.chimney_cross_m))
        y1 = (cy0 + cy1) / 2.0 + cross - STACK_HALF_M
        y0 = y1 - p.lean_to_width_m
    if p.chimney_end == "max":
        return cx1, y0, cx1 + p.lean_to_length_m, y1
    return cx0 - p.lean_to_length_m, y0, cx0, y1


def addition_front_rects(p: "LogDwellingParams") -> list[tuple]:
    """The frame addition's front-wall openings as `(kind, u0, u1, z0, z1)`.

    Only the elevation that faces the town: an END addition's front wall is in the
    same plane as the core's and carries this same range of windows.
    """
    if not p.frame_addition:
        return []
    ax0, _ay0, ax1, _ay1 = addition_extent(p)
    if p.frame_addition_front_set_out is not None:
        return [(kind, ax0+u0, ax0+u1, z0, z1)
                for kind,u0,u1,z0,z1 in p.frame_addition_front_set_out]
    az = p.addition_height_m
    xm = (ax0 + ax1) / 2.0
    story_h = az / max(p.frame_addition_stories, 1)
    front = p.frame_addition_side == "front"
    out: list[tuple] = []
    if front:
        out.append(("door", xm - 0.55, xm + 0.55, 0.02, 2.05))
    for story in range(p.frame_addition_stories):
        z0 = story * story_h + story_h * 0.32
        fractions = (0.22, 0.78)
        if story > 0 and p.frame_addition_upper_windows is not None:
            n = p.frame_addition_upper_windows
            fractions = ((0.5,) if n == 1 else
                         tuple(0.22 + (0.78 - 0.22) * k / (n - 1) for k in range(n)))
        for fx in fractions:
            u = ax0 + (ax1 - ax0) * fx
            if story == 0 and front and abs(u - xm) < 0.9:
                continue
            out.append(("window", u - ADDITION_WIN_HALF_M, u + ADDITION_WIN_HALF_M,
                        z0, z0 + 1.05))
    return out


def front_wall(p: "LogDwellingParams") -> dict:
    """The wall standing on the footprint's max-v edge, and what is on it.

    A FRONT addition is a block set into the middle of that edge, so the wall a
    visitor faces is only as wide as the addition and the log core stands a pace
    behind it. Anything mounted on the front has to know that: `u0`/`u1` are the
    extent of real wall on the plane, not the footprint's own width.
    """
    if p.compound_parts:
        front = max(r[3] for r, *_ in p.compound_parts)
        rooms = [r for r, *_ in p.compound_parts if r[3] == front]
        rects = core_front_rects(p)
        u0, u1, top = min(r[0] for r in rooms), max(r[2] for r in rooms), p.wall_height_m
    elif p.frame_addition and p.frame_addition_side == "front":
        ax0, _ay0, ax1, _ay1 = addition_extent(p)
        rects = addition_front_rects(p)
        u0, u1, top = ax0, ax1, p.addition_height_m
    else:
        cx0, _cy0, cx1, _cy1 = core_extent(p)
        rects = list(core_front_rects(p))
        u0, u1, top = cx0, cx1, p.wall_height_m
        if p.frame_addition and p.frame_addition_side == "end":
            rects += addition_front_rects(p)
            u1 = p.width_m
            # T-3268: where the end addition meets the core, mid-front, the core's
            # notched log ends stand NOTCH_OUT_M proud of the wall every other course
            # (and the addition's own beside them where its lower storey is log). A
            # corner at a wall's END is the end clearance's to keep a board off; this
            # one is in the middle of the front, so it is named like an opening — not
            # a hole (HOLE_KINDS), so no builder or entrance reader cuts it. A wall
            # board hung across it had its lettering behind the log heads (the T-2381
            # Miller House, 4 of 35 rays).
            log_lower = p.frame_addition_cladding == "log_lower_vertical_upper"
            notch_top = max(p.wall_height_m, p.addition_height_m / 2.0 if log_lower else 0.0)
            rects.append(("log_notch", cx1 - NOTCH_REACH_M,
                          cx1 + (NOTCH_REACH_M if log_lower else 0.04), 0.0, notch_top))
            if p.frame_addition_front_set_out is not None:
                # Bounding envelope of the explicitly mixed-height front.
                top = max(top, p.addition_height_m)
    openings = [{"kind": k, "u0": a, "u1": c, "z0": z0, "z1": z1}
                for k, a, c, z0, z1 in rects]
    if p.sign is not None and p.sign_mount == "bracket":
        # The archetype's own hanging board, on its bracket beside the front door.
        # Not an opening, but a name painted across it is as wrong as one painted
        # across the glass, and the caller is entitled to know it is there.
        bx0, bx1 = (u0, u1)
        x = min((bx0 + bx1) / 2.0 + 1.7, bx1 - 0.6)
        z = min(top - 0.30, 2.55)
        openings.append({"kind": "archetype_sign", "u0": x - 0.44, "u1": x + 0.44,
                         "z0": z - 0.70, "z1": z})
    return {"u0": u0, "u1": u1, "wall_height_m": top, "openings": openings}


def front_openings(p: "LogDwellingParams") -> list[dict]:
    """Everything on the front wall a signboard must not be hung over."""
    return front_wall(p)["openings"]


# ---------------------------------------------------------------------------
# THE EXPLICIT COMPOUND APERTURE SET (T-2374).
#
# The compound path states ONE opening per room — `front_opening`, a door or a
# window on the middle of that room's own front wall — and that is all the front
# of a five-room agency house could say. The Wau-Bun panorama of 1831 draws its
# Agency House with TWO dark upright marks low on the gable face and ONE small
# dark mark above them, which no arrangement of the singular rule can express:
# two openings on one room is not sayable, and splitting the room to get a second
# one would change the roof and the walls the rest of the record states.
#
# So a record may state the apertures of ONE of its rooms outright. What the
# picture establishes is the COUNT and the arrangement along the face; every
# coordinate here is reconstructed from this model's own wall and rake, bounded
# below, and recorded as a liberty. `kind` is deliberately thin: `aperture` says
# a hole and nothing else — no sash, no glass, no leaf, no closure — because the
# engraving shows dark marks and not joinery. One aperture in a set may be a
# `door`, which is a stated reconstruction of where a person goes in and is never
# read off the picture; the set replaces the room's `front_opening`, so the old
# centre door cannot survive among the new marks as a phantom.
# ---------------------------------------------------------------------------


def _read_compound_apertures(raw):
    """`compound_apertures` from a record, as ordered engine-neutral tuples."""
    if raw is None:
        return ()
    if not isinstance(raw, (list, tuple)):
        raise ParamError("compound_apertures is a list of stated apertures")
    if not raw:
        # Stating an empty set says nothing, and an attribute that says nothing
        # would resolve to the legacy centre opening while reading as an override.
        raise ParamError("compound_apertures states at least one aperture; "
                         "omit the attribute to state none")
    out = []
    for item in raw:
        if not isinstance(item, dict) or set(item) != {
                "room", "face", "zone", "kind", "u0", "u1", "z0", "z1"}:
            raise ParamError("a compound aperture needs exactly "
                             "room,face,zone,kind,u0,u1,z0,z1")
        out.append((item["room"], item["face"], item["zone"], item["kind"],
                    item["u0"], item["u1"], item["z0"], item["z1"]))
    return tuple(out)


def _finite(v) -> bool:
    return (not isinstance(v, bool) and isinstance(v, (int, float))
            and math.isfinite(v))


def compound_wall_height(p: "LogDwellingParams", index: int) -> float:
    return p.wall_height_m if p.compound_eave_heights_m is None else p.compound_eave_heights_m[index]


def compound_gable_face(p: "LogDwellingParams", index: int) -> tuple:
    """The +Y gable a compound room's own roof closes, as
    `(plane, u0, u1, apex_u, eave_z, ridge_z)`.

    `log_dwelling._compound` roofs each room with `add_gable_roof(*roof_rect, ...)`
    and passes no overhang, so the triangle stands `COMPOUND_ROOF_OVERHANG_M`
    outboard of the roof rectangle on every side and is that much wider than it.
    A room whose ridge runs along x closes its gables on the x ends and has no +Y
    gable at all, which is why this refuses rather than returning an empty one.
    """
    wall, roof, axis, _opening = p.compound_parts[index]
    if axis != "y":
        raise ParamError("a +y compound gable needs a room whose ridge runs along y")
    oh = COMPOUND_ROOF_OVERHANG_M
    u0, u1 = roof[0] - oh, roof[2] + oh
    rise = ((u1 - u0) / 2.0) * math.tan(math.radians(p.roof_pitch_deg))
    return (roof[3] + oh, u0, u1, (u0 + u1) / 2.0,
            compound_wall_height(p, index), compound_wall_height(p, index) + rise)


def _rake_z(u0: float, u1: float, apex_u: float, eave_z: float,
            ridge_z: float, u: float) -> float:
    """How high the gable's own rake stands over `u`. Outside the triangle this
    goes negative, which is what refuses an aperture hanging off the end of it."""
    half = apex_u - u0
    if half <= 0:
        return -1.0
    return eave_z + (min(u - u0, u1 - u) / half) * (ridge_z - eave_z)


def _validate_compound_apertures(p: "LogDwellingParams") -> None:
    """The explicit set: supported room, face and kind, finite bounded
    coordinates, inside the wall or under the rake, and clear of each other."""
    if not p.compound_parts:
        raise ParamError("compound_apertures needs compound_parts")
    if p.compound_joint is not None:
        raise ParamError("compound_apertures is not supported on the bounded elbow")
    if not 1 <= len(p.compound_apertures) <= 6:
        raise ParamError("compound_apertures states 1..6 apertures")
    front = max(r[3] for r, *_ in p.compound_parts)
    doors = 0
    for item in p.compound_apertures:
        if len(item) != 8:
            raise ParamError("a compound aperture needs room,face,zone,kind and four coordinates")
        room, face, zone, kind, u0, u1, z0, z1 = item
        if isinstance(room, bool) or not isinstance(room, int) \
                or not 0 <= room < len(p.compound_parts):
            raise ParamError("compound aperture names no stated room")
        if face not in APERTURE_FACES:
            raise ParamError("compound aperture face is one of " + ",".join(APERTURE_FACES))
        if zone not in APERTURE_ZONES:
            raise ParamError("compound aperture zone is wall or gable")
        if kind not in APERTURE_KINDS:
            raise ParamError("compound aperture kind is aperture or door")
        if not all(_finite(v) for v in (u0, u1, z0, z1)):
            raise ParamError("compound aperture needs four finite coordinates")
        if not (u0 < u1 and z0 < z1):
            raise ParamError("compound aperture needs positive width and height")
        wall = p.compound_parts[room][0]
        # The face has to be OUTWARD. +y is only outward on the front plane: a
        # room further back has another room's wall against it.
        if wall[3] != front:
            raise ParamError("compound aperture face is not an outward face of its room")
        if zone == "wall":
            if not (wall[0] + APERTURE_EDGE_M <= u0 and u1 <= wall[2] - APERTURE_EDGE_M):
                raise ParamError("compound wall aperture outside its own room's wall")
            if not (0 <= z0 and z1 <= compound_wall_height(p, room) - APERTURE_EDGE_M):
                raise ParamError("compound wall aperture outside the wall's height")
        else:
            _plane, g0, g1, apex, eave, ridge = compound_gable_face(p, room)
            if z0 < compound_wall_height(p, room):
                raise ParamError("compound gable aperture reaches below the eave")
            c = APERTURE_RAKE_CLEAR_M
            for u in (u0 - c, u1 + c):
                if z1 + c > _rake_z(g0, g1, apex, eave, ridge, u) + 1e-9:
                    raise ParamError("compound gable aperture stands through its own rake")
        if kind == "door":
            doors += 1
            if zone != "wall" or z0 >= APERTURE_GROUND_Z_M:
                raise ParamError("a compound aperture door stands on the ground, in the wall")
    if doors > 1:
        raise ParamError("a compound aperture set states at most one way in")
    for i, a in enumerate(p.compound_apertures):
        for b in p.compound_apertures[i + 1:]:
            if a[0] != b[0] or a[1] != b[1]:
                continue
            if a[7] <= b[6] or b[7] <= a[6]:
                continue
            if max(b[4] - a[5], a[4] - b[5]) < APERTURE_GAP_M - 1e-9:
                raise ParamError("compound apertures overlap or leave no wall between them")


def compound_aperture_rooms(p: "LogDwellingParams") -> frozenset:
    """The rooms whose own `front_opening` an explicit set overrides."""
    return frozenset(item[0] for item in p.compound_apertures if item[1] == "+y")


def compound_aperture_rects(p: "LogDwellingParams") -> list[tuple]:
    """Every stated aperture as `(plane, zone, kind, u0, u1, z0, z1)`, in the
    order the record writes them.

    A `wall` entry is exactly the rectangle `compound_front_rects` emits for its
    room, so the builder, the facade reader and the entrance reader share one
    set-out and no opening can be drawn in two places (T-0520). A `gable` entry
    stands on the closed gable ABOVE the wall head and outboard of it, which is
    not part of the front WALL a signboard or an entrance reads, so it is
    reported here and not there.
    """
    out = []
    for room, _face, zone, kind, u0, u1, z0, z1 in p.compound_apertures:
        plane = (compound_gable_face(p, room)[0] if zone == "gable"
                 else p.compound_parts[room][0][3])
        out.append((plane, zone, kind, u0, u1, z0, z1))
    return out


def compound_front_rects(p: LogDwellingParams) -> list[tuple]:
    """Each stepped front opening as (plane,kind,u0,u1,z0,z1).

    T-2374: a room named by `compound_apertures` on its +y face states its own
    openings instead, in the order the record writes them, and its singular
    `front_opening` is NOT also emitted — a stated set replaces the centre
    opening rather than standing beside it.
    """
    result=[]
    stated=compound_aperture_rooms(p)
    for index,((x0,y0,x1,y1),_roof,_axis,opening) in enumerate(p.compound_parts):
        if p.compound_joint == "elbow":
            # The front-wall API means +Y only: never flatten a +X side entry here.
            for item in opening or ():
                face,kind,u0,u1,z0,z1=item
                if face == "+y":result.append((y1,kind,u0,u1,z0,z1))
            continue
        if index in stated:
            for room,_face,zone,kind,u0,u1,z0,z1 in p.compound_apertures:
                if room == index and zone == "wall":
                    result.append((y1,kind,u0,u1,z0,z1))
            continue
        if opening:
            u=(x0+x1)/2
            half=DOOR_HALF_M if opening == "door" else WIN_HALF_M
            z0,z1=(0.02,1.95) if opening == "door" else (0.88,1.60)
            result.append((y1,opening,u-half,u+half,z0,z1))
    return result


def _validate_compound(p: LogDwellingParams) -> None:
    """Constrained first compound path; unsupported combinations fail loudly."""
    if p.compound_joint == "elbow":
        return _validate_elbow(p)
    if not 2 <= len(p.compound_parts) <= 8:
        raise ParamError("compound_parts needs 2..8 rectangular rooms")
    if (p.stories != 1 or p.roof_type != "gable" or p.frame_addition or
            p.lean_to or p.piazza or p.loft or p.sign or p.end_openings or
            p.front_set_out is not None or p.chimney_ridge_at is not None or
            p.hip_end is not None or p.door_w_m is not None or
            p.door_h_m is not None or p.window_w_m is not None or
            p.window_h_m is not None or p.front_shutters is not None or
            p.front_windows_per_side != 1 or p.chimney_end != "min" or
            p.chimney_cross_m != 0 or
            p.ridge_stack_w_m is not None or p.ridge_stack_head_m is not None):
        raise ParamError("compound_parts cannot combine with facade/addition/stack overrides")
    for r, roof, axis, opening in p.compound_parts:
        if len(r) != 4 or len(roof) != 4 or not all(math.isfinite(v) for v in (*r,*roof)):
            raise ParamError("compound room and roof need four finite coordinates")
        if not (0 <= r[0] < r[2] <= p.width_m and 0 <= r[1] < r[3] <= p.depth_m):
            raise ParamError("compound room must lie inside footprint envelope")
        if min(r[2]-r[0],r[3]-r[1]) < 1:
            raise ParamError("compound room must be at least one metre across")
        if not (roof[0] <= r[0] and roof[1] <= r[1] and roof[2] >= r[2] and roof[3] >= r[3]):
            raise ParamError("compound roof must cover its room")
        if min(roof) < -1 or roof[2] > p.width_m+1 or roof[3] > p.depth_m+1:
            raise ParamError("compound roof extends beyond supported envelope")
        if axis not in ("x", "y") or opening not in (None,"door","window"):
            raise ParamError("unknown compound ridge axis or opening")
        if opening and r[2]-r[0] < 2:
            raise ParamError("front opening needs a two-metre wall")
    reached={0}
    for i,(a,*_) in enumerate(p.compound_parts):
        for b,*_ in p.compound_parts[i+1:]:
            if min(a[2],b[2]) > max(a[0],b[0]) and min(a[3],b[3]) > max(a[1],b[1]):
                raise ParamError("compound rooms overlap")
    def touches(a,b):
        return ((a[2] == b[0] or b[2] == a[0]) and min(a[3],b[3]) > max(a[1],b[1]) or
                (a[3] == b[1] or b[3] == a[1]) and min(a[2],b[2]) > max(a[0],b[0]))
    for _ in p.compound_parts:
        reached |= {i for i,(a,*_) in enumerate(p.compound_parts)
                    if any(touches(a,p.compound_parts[j][0]) for j in reached)}
    if len(reached) != len(p.compound_parts):
        raise ParamError("compound rooms must connect across shared wall runs")


def _validate_elbow(p: LogDwellingParams) -> None:
    """Only the physically concave two-room, equal-span first elbow is supported."""
    if (len(p.compound_parts) != 2 or p.stories != 1 or p.roof_type != "gable" or
            not p.frame_addition or p.frame_addition_side != "elbow" or p.frame_addition_stories != 1 or
            p.frame_addition_cladding != "clapboard" or p.lean_to or p.piazza or p.loft or
            p.end_openings or p.front_set_out is not None or p.roof_ridge_axis is not None or
            p.hip_end is not None or p.front_door_state != "closed" or p.chimneys != 1 or
            p.chimney_ridge_at is None or p.chimney_end != "min" or p.chimney_head_m is not None or
            p.chimney_cross_m != 0 or p.door_w_m is not None or p.door_h_m is not None or
            p.window_w_m is not None or p.window_h_m is not None or p.front_shutters is not None or
            p.front_windows_per_side != 1):
        raise ParamError("elbow needs exactly two stated one-storey rooms, one ridge head and no unsupported facade/additions")
    if abs(p.addition_height_m-p.wall_height_m)>1e-9:
        raise ParamError("elbow eaves must agree")
    core=core_extent(p);add=addition_extent(p);cw=core[2]
    if (not 2 <= cw <= 8 or abs(add[3]-cw)>1e-9 or
            not 1 <= add[2]-add[0] <= 12 or p.depth_m <= add[3]+1):
        raise ParamError("elbow needs equal2..8m gable spans and two positive arms")
    expected=[(core,core,"y"),(add,(cw/2,0.,p.width_m,cw),"x")]
    for (wall,roof,axis,openings),(ew,er,ea) in zip(p.compound_parts,expected):
        if wall != ew or roof != er or axis != ea:
            raise ParamError("elbow room/roof extent differs from declared physical plan")
        if not isinstance(openings,(tuple,list)):
            raise ParamError("elbow openings must be explicit face/rectangle tuples")
        for item in openings:
            if len(item)!=6 or item[0] not in ("+x","+y") or item[1] not in ("door","window"):
                raise ParamError("elbow opening needs face,kind,u0,u1,z0,z1")
            face,kind,u0,u1,z0,z1=item
            if (face != ("+y" if axis == "y" else "+x") or
                    not all(isinstance(v,(int,float)) and not isinstance(v,bool) and math.isfinite(v) for v in (u0,u1,z0,z1))):
                raise ParamError("elbow opening lies on its own outward gable")
            lo,hi=(wall[0],wall[2]) if face=="+y" else (wall[1],wall[3])
            if not (lo+.15 <= u0 < u1 <= hi-.15 and 0 <= z0 < z1 <= p.wall_height_m-.15):
                raise ParamError("elbow opening outside its wall")
        ordered=sorted(openings,key=lambda a:a[2])
        if any(a[3]+.15>b[2] for a,b in zip(ordered,ordered[1:])):
            raise ParamError("elbow openings overlap")


def side_access_faces(p: LogDwellingParams) -> list[dict]:
    """Explicit additional ground-access faces, never projected onto +Y frontage.

    The bounded elbow is the first declared side entry. Empty says this model
    states no additional face; it does not infer a door from a roof or blank wall.
    Rectangles are the exact ones read by the builder. Plane/along coordinates
    remain in footprint-local metres; callers compose placement once.
    """
    if p.compound_joint != "elbow":
        return []
    out=[]
    for wall,_roof,_axis,rects in p.compound_parts:
        doors=[{"kind":kind,"u0":u0,"u1":u1,"z0":z0,"z1":z1}
               for face,kind,u0,u1,z0,z1 in rects
               if face=="+x" and kind=="door" and z0<.30]
        if doors:
            out.append({"face":"+x","plane_m":wall[2],"u0":wall[1],"u1":wall[3],"openings":doors})
    return out


def _read_sign_pole_set_out(raw):
    if raw is None:
        return None
    if not isinstance(raw,dict) or set(raw) != {"base_xy","head_xyz","arm_vector_xyz","board_wh","hanger_drop_m"}:
        raise ParamError("sign_pole_set_out needs exactly base_xy,head_xyz,arm_vector_xyz,board_wh,hanger_drop_m")
    try:
        return (tuple(raw["base_xy"]),tuple(raw["head_xyz"]),tuple(raw["arm_vector_xyz"]),tuple(raw["board_wh"]),raw["hanger_drop_m"])
    except TypeError as exc:
        raise ParamError("sign_pole_set_out coordinates must be sequences") from exc


def _validate_sign_pole_set_out(p):
    if p.compound_joint != "elbow" or not p.sign or p.sign_mount != "sapling_pole":
        raise ParamError("explicit pole set-out requires the bounded elbow's stated sapling sign")
    v=p.sign_pole_set_out
    if not isinstance(v,tuple) or len(v)!=5:
        raise ParamError("sign_pole_set_out needs five engine-neutral components")
    for part,n in zip(v[:4],(2,3,3,2)):
        if not isinstance(part,tuple) or len(part)!=n:
            raise ParamError("sign_pole_set_out coordinate/size component has wrong shape")
    values=tuple(x for part in v[:4] for x in part)+(v[4],)
    if any(isinstance(x,bool) or not isinstance(x,(int,float)) or not math.isfinite(x) for x in values):
        raise ParamError("sign_pole_set_out needs finite numbers")
    (bx,by),(tx,ty,tz),(ax,ay,az),(bw,bh),drop=v;cw=core_extent(p)[2]
    # First declared position stays in the physical empty courtyard, not a hidden
    # part of the old bounding box; a200mm margin exceeds the105mm pole radius.
    if not (cw+.2 <= bx <= p.width_m+2 and cw+.2 <= by <= p.depth_m+2):
        raise ParamError("explicit pole base must stand clear in the elbow courtyard")
    if (not cw+.2 <= tx <= p.width_m+3 or not cw+.2 <= ty <= p.depth_m+3 or
            not 7 <= tz <= 14 or math.hypot(tx-bx,ty-by)>tz*.25):
        raise ParamError("explicit pole head height/lean outside bounded sapling pose")
    if not (1 <= math.hypot(ax,ay) <= 3.5 and abs(az)<=1.5 and .8<=bw<=2.4 and .5<=bh<=1.5 and .1<=drop<=.6):
        raise ParamError("explicit sign arm/board/hanger outside bounded dimensions")
