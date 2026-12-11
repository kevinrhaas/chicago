"""Parameters for the frame_dwelling archetype — pure Python, NO bpy import.

Same split, and for the same reason, as frame_tavern_params and log_dwelling_params:
tools/check.sh imports this module on every commit to prove that every scene-included
record still resolves into buildable parameters, and it has to do that in a bare
Python 3.11 with no Blender in the sandbox.

## What this archetype is for, and how it differs from frame_tavern

A HOUSE, not a public house. `frame_tavern` was written for the Sauganash and carries
its evidence: a two-storey block with a regular five-bay front, a gallery question, and
a bar-room's worth of frontage. Almost nothing a family lived in at Chicago in 1835
looked like that, and until this archetype existed every frame record had to be one of
those or a log cabin — which is why the dataset holds three taverns, three log
buildings, a store and a bridge, and no dwellings at all.

The distinguishing parameters, and where each comes from:

- **`stories` takes 1, 1.5 or 2, and defaults to 1.5.** The story-and-a-half — a full
  storey with chambers in the roof lit from the gable ends over a low knee wall — is
  the characteristic form of these years and the reason `knee_wall_m` exists. The
  dataset's own attestation for the half storey is the Green Tree, where John Gray
  remembered "a small attic window in the gable end, for we used the attic, too"
  (`chicagology_prefire127`), and P. F. W. Peck's store on South Water, whose
  "unfinished loft" Rev. Jeremiah Porter lodged in (`andreas_1884_v1`, scan p. 627).
  Both are the half storey in use; neither is a dormer, and this archetype does not
  build one — see the note on `stories` below.
- **`wall_height_m` is short.** Chicago's one attested ceiling height is the Green
  Tree's seven and a half feet, which the page's own editor calls "rather low for a
  hotel ceiling" (`chicagology_prefire127`). A house was not taller than a hotel, so
  the defaults here are built up from 2.29 m of ceiling plus floor structure rather
  than from a modern storey.
- **`ell` is a plan fact and comes out of the FOOTPRINT**, not out of an invented
  width and depth. `from_phase` reads the wing off an L-shaped footprint polygon and
  refuses a record whose `ell` and whose polygon disagree. The reasoning is the lesson
  docs/ROADMAP.md draws from the North Branch bridge: ask for the kind of number a
  source could contain. No source will ever state a rear wing's width in metres; what
  a source states is exactly what chicagology states about the Western Hotel — "The
  front was about forty feet and the wing sixty feet. It was in an L." That is a
  polygon, and this archetype takes it as one.
- **`porch` is a stoop or a small roofed porch over the door — never the tavern's
  full-front gallery.** A gallery is a public-house feature and `frame_tavern` owns
  it; a record needing one is a tavern record.
- **`plan` and `bays` decide the facade, and they are the point.** See below.

## Balloon framing is a parameter here, not a label

1833-35 Chicago is where balloon framing was invented (St Mary's church, Augustine D.
Taylor, 1833 — `andreas_1884_v1` scan pp. 281, 601), and docs/ROADMAP.md S4 names stud
spacing, sheathing and proportion as the first thing a knowledgeable viewer checks. In
`frame_tavern` and in every structure record so far, `construction` is a value nothing
reads: its own note says the distinction "changes stud rhythm behind the sheathing and
is not visible at this level of detail". Here it moves vertices, three ways:

1. **The module.** `stud_spacing_m` is 16 in for a balloon frame and 24 in for a
   braced one, and every opening's centre lands on a stud-bay centre so its jambs sit
   against studs. The rhythm of the wall is the rhythm of the frame even where the
   studs themselves are behind the sheathing.
2. **The girt.** A braced frame carries a girt at the upper floor and the siding
   shows it; a balloon frame's studs run in one piece from sill to plate and there is
   no line there at all. That is the single most legible exterior difference between
   the two systems, and the generator builds it or omits it accordingly.
3. **The corner.** A braced frame has a heavy corner post to box; a balloon frame has
   a light corner board. The trim width follows the construction.

What is NOT modelled is the studs themselves, because on a finished clapboarded house
they are behind the sheathing and a viewer cannot see them either. The generator does
model the one place the frame reaches the surface: clapboard butt joints fall on stud
lines, staggered course to course, which is what a knowledgeable eye actually reads off
a wall.

## The fenestration problem this archetype exists partly to fix

docs/LIBERTIES.md **L23** records that `fenestration` is stated on all three frame
taverns and read by none of them, so three buildings of different sizes wear one
five-bay front. Its stated resolution is "a bay-count parameter derived from frontage,
and records that state a rhythm rather than a glazing type". That is `bays` and `plan`:

- `bays` is the number of openings across the front, DERIVED from the frontage on a
  period bay module when a record does not state it, and read when it does.
- `plan` names the room arrangement behind the wall, which is what actually decides
  where the door goes. `hall_parlour` — the default, and the commonest vernacular plan
  — puts the door in the middle of the larger room, so the front is asymmetric and the
  openings are unevenly spaced with a wider gap at the partition. `centre_passage` is
  the symmetrical alternative and has to be asked for by name.
- `glazing` (T-1838) is the other half of L23's complaint: what is IN each opening.
  It names the sash count and the pane — `12_over_12_6x8` by default, the attested
  Green Tree light — and the window's size is built from it, lights, muntins and
  rails, so a house glazed with 8 x 10 in glass has bigger windows than a cottage
  glazed with 6 x 8, and every window shows its sash bars.
- `trim` and `chimney_head` (T-1839) are what the household class reads off the frame
  besides its glass: how wide the corner boards and how deep the frieze (`TRIMS`), and
  how many corbelled courses finish the brick stack (`CHIMNEY_HEADS`). The defaults are
  `plain` and `corbel`, which are exactly what this archetype built before either had a
  name, so a record that states neither does not move.

The default therefore produces a plainer and less regular front than the taverns', on
purpose. A whole-scene critic reading the existing frame buildings as 1850s Greek
Revival — two-storey clapboard, entablature, corner pilasters, twelve evenly spaced
6-over-6 windows — was reading a real problem: the earliest Greek Revival house in
Chicago is the Clarke House of **1836**, which `data/exclusions.json` already excludes
from this scene by date. A dwelling of 1835 is a year earlier and much plainer than
that, and nothing in this module builds an entablature, a pilaster or a regular front
unless a record asks for one.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field

# Confidence values as they are written into the _CONFIDENCE glTF attribute.
# See docs/GLB-CONTRACT.md. Duplicated from the sibling params modules rather than
# imported so that no params module can break another's import in the commit gate.
CONFIDENCE_VALUE = {"attested": 0.0, "inferred": 0.5, "reconstructed": 1.0}

# Gable and shed only. A hip, gambrel or mansard roof on a Chicago house in 1835 would
# be a claim rather than a default, so the archetype refuses it loudly instead of
# quietly substituting a gable — the same rule, for the same reason, as log_dwelling.
ROOF_TYPES = ("gable", "shed")

# Frame only. A log house is a `log_dwelling` and a brick one did not exist here yet:
# the first brick dwelling in Chicago is P. F. W. Peck's of 1837 (andreas_1884_v1;
# data/exclusions.json), two years after this scene.
CONSTRUCTIONS = ("balloon_frame", "braced_frame")

# Room arrangement, which is what decides where the front door is. Not a style.
# T-2384: chapel_side is a picture-bounded side entrance, not a house interior.
PLANS = ("single_pen", "hall_parlour", "centre_passage", "chapel_side")

# A stoop is a plank landing and two or three steps at the door. A roofed porch is the
# same thing with a small shed roof on two posts, over the door only. Neither is the
# full-width two-tier gallery `frame_tavern` builds, and that distinction is the point:
# the gallery is a public-house feature.
PORCHES = ("stoop", "roofed")

ELL_SIDES = ("west", "east")

# T-1838 — THE GLAZING: how many lights a sash carries and how big each one is. A key
# is "<upper>_over_<lower>_<w>x<h>", the sash count and the pane in inches, and the
# tuple is (lights across, rows in the upper sash, rows in the lower, pane width in,
# pane height in). The 6 x 8 in pane is this dataset's one attested Chicago pane, twice:
# the Green Tree's lights (`chicagology_prefire127`) and Gale's guest chamber "with two
# windows 6x8". The larger lights are the boxed window-glass sizes of the period and
# no source puts any of them in any particular house here — the fabric rule deals them
# by class (docs/LIBERTIES.md L343), which is why a record that states nothing gets the
# attested one.
GLAZINGS = {
    "12_over_12_6x8": (4, 3, 3, 6, 8),
    "9_over_6_6x8": (3, 3, 2, 6, 8),
    "6_over_6_6x8": (3, 2, 2, 6, 8),
    "12_over_12_7x9": (4, 3, 3, 7, 9),
    "12_over_12_8x10": (4, 3, 3, 8, 10),
}
DEFAULT_GLAZING = "12_over_12_6x8"
# T-1839 — the trim, as (extra corner-board width m, frieze depth m, crown projection m).
# `plain` is the trim this archetype has always built: a 0.13 m corner board on a
# balloon frame (0.19 m on a braced one), a 0.20 m frieze and no crown. `boxed` widens
# the board and runs a crown board under the eaves, standing proud of the frieze; the
# frieze itself cannot deepen, because the upper sash heads rise to 0.28 m under the
# plate. `scant` narrows the board and the frieze. Dealt by class (docs/LIBERTIES.md L352).
TRIMS = {"scant": (-0.03, 0.14, 0.0), "plain": (0.0, 0.20, 0.0),
         "boxed": (0.07, 0.20, 0.075)}
CROWN_M = 0.09
DEFAULT_TRIM = "plain"
# T-1839 — how many corbelled courses finish a stack's head. `corbel` is the one course
# every frame_dwelling stack has always carried; it is the head the 1835 by-law census
# measured (docs/RESEARCH/chimneys.md §7), and `double_corbel` adds a second course
# ABOVE it, so no stack is lowered. Dealt by class (L352). The brick is not dealt.
CHIMNEY_HEADS = {"plain": 0, "corbel": 1, "double_corbel": 2}
DEFAULT_CHIMNEY_HEAD = "corbel"
INCH_M = 0.0254
# The sash's own timber, seen from the street: a stile or a top or bottom rail, the
# two meeting rails together where the sashes pass, and a muntin (7/8 in).
SASH_STILE_M = 0.045
SASH_MEETING_M = 0.035
MUNTIN_M = 0.022


def glazing_lights(key: str) -> tuple:
    """(across, upper rows, lower rows, pane width m, pane height m) for a glazing."""
    across, up, lo, pw, ph = GLAZINGS[key]
    return across, up, lo, pw * INCH_M, ph * INCH_M


def sash_width_m(key: str) -> float:
    """The opening a double-hung sash of this glazing fills, across."""
    across, _up, _lo, pw, _ph = glazing_lights(key)
    return across * pw + (across - 1) * MUNTIN_M + 2 * SASH_STILE_M


def sash_height_m(upper: int, lower: int, pane_h_m: float) -> float:
    """The opening a double-hung sash of `upper` over `lower` rows fills, up."""
    return ((upper + lower) * pane_h_m + (upper + lower - 2) * MUNTIN_M
            + 2 * SASH_STILE_M + SASH_MEETING_M)


def sash_rows(key: str, room_m: float) -> tuple:
    """(upper rows, lower rows, opening height) for the sash that fits in `room_m`.

    A storey too low for the whole sash loses a row of lights, the upper sash first,
    rather than its panes being squashed: the glass came in boxed sizes and the joiner
    made the sash to the glass. Below one row each the opening simply shortens to the
    room there is, which is what `_sash` did before there were rows to drop.
    """
    _across, up, lo, _pw, ph = glazing_lights(key)
    while sash_height_m(up, lo, ph) > room_m and up + lo > 2:
        if up >= lo and up > 1:
            up -= 1
        else:
            lo -= 1
    return up, lo, min(sash_height_m(up, lo, ph), room_m)


# The deepest range this archetype will carry on a given front, as a multiple of that
# front. PUBLISHED, NOT CHANGED: this is the same 1.5 `_validate_massing` has always
# refused past (T-1497 only gave the literal a name so that `tools/family_bands.py` can
# ASK for it instead of retyping it, exactly as `eave_limits` asks for
# `wall_height_band_m`). A generator that holds a rectangle to a buildable proportion
# has to know where the refusal is; a generator that guesses it is how a quarter-circle
# turn came to stand in for the rule.
EAVES_FRONT_DEPTH_RATIO_MAX = 1.5

# 1, 1.5 or 2, and nothing else. Three storeys is not a dwelling question in 1835
# Chicago: the town's first three-storey building is the Saloon Building of 1836
# (data/exclusions.json), and the only earlier claim is the Tremont House, a hotel
# whose height the sources themselves dispute.
STORIES = (1.0, 1.5, 2.0)

# The eave band each storey count may stand in, in metres. Built up from the one
# attested ceiling in this dataset: the Green Tree's seven and a half feet, 2.29 m,
# which its own source calls low for a hotel. Floor structure and a plate add roughly a
# third of a metre per storey, so a storey is about 2.6 m and the one-storey floor of
# 2.35 m is already under the lowest room anybody in this town wrote down sleeping in —
# and is the shortest wall that can still take the door this archetype hangs in it.
#
# NAMED HERE rather than written inline in `validate()` (T-0142) because the
# reconstruction sampler has to draw an eave this archetype can actually carry, and it
# could not ask. `tools/family_bands.eave_ceiling` reads this table the same way
# `eave_floor` already reads `outbuilding_params.DOOR_SIZE_M` — asking the archetype is
# the rule; retyping its limit into tools/ is the fault `family_bands` exists to end.
WALL_HEIGHT_M = {1.0: (2.35, 3.4), 1.5: (2.9, 4.6), 2.0: (4.0, 6.2)}

# The standing height a half storey needs under its ridge and behind its knee wall, and
# the knee wall a record that says nothing about one gets. Both were written as bare
# numbers inside validate(); they are named because `wall_height_band_m` reads them.
HALF_STOREY_HEADROOM_M = 2.1
KNEE_WALL_DEFAULT_M = 0.95
KNEE_WALL_M = (0.3, 1.8)


def wall_height_band_m(stories: float,
                       knee_wall_m: float = KNEE_WALL_DEFAULT_M) -> tuple[float, float]:
    """The eave band this archetype will actually BUILD at a storey count (T-0142).

    `WALL_HEIGHT_M` is the coarse claim about storey heights; at 1.5 storeys it is not
    the binding one. A half storey is a knee wall on top of a full storey, and
    `validate()` refuses an eave that leaves under 2.1 m below the knee wall — so with
    the default knee wall the real floor is 3.05 m, not 2.9. The two rules live in the
    same validator and disagreed in silence: `tools/measure_family_deal.py` deals D6 at
    the very bottom of its authored 10-12 ft band and the archetype refused three
    houses in four hundred.

    A record that carries its own knee wall gets its own floor; nothing here changes
    what validate() accepts. This is the question a GENERATOR has to ask before it
    samples — which part of a family's authored band this archetype can carry — and it
    is answered here rather than retyped in tools/, for the same reason
    `outbuilding_params.DOOR_SIZE_M` is asked for and not copied.
    """
    lo, hi = WALL_HEIGHT_M[float(stories)]
    if float(stories) == 1.5:
        # Plus one millimetre, which is the resolution every dimension in data/ is
        # authored at. A floor sitting exactly ON the limit does not survive the
        # subtraction validate() makes of it: 3.05 - 0.95 is 2.0999999999999996 in
        # binary and the strict comparison refuses it.
        lo = max(lo, round(knee_wall_m + HALF_STOREY_HEADROOM_M, 3) + 0.001)
    return lo, hi

# The frame module, in metres, by construction. 16 in is balloon framing's spacing;
# 24 in is the wider spacing a braced frame uses between its heavy posts. These are the
# numbers that make `construction` move a vertex rather than sit in the sidecar as an
# unbuilt claim — see the module docstring.
STUD_SPACING_M = {"balloon_frame": 0.4064, "braced_frame": 0.6096}

# Nominal spacing between openings across a front, used only to DERIVE a bay count from
# a frontage when the record does not state one. About nine feet, which is what a
# room-and-a-window costs on a vernacular front of this period.
BAY_MODULE_M = 2.75

# Where the partition between the two rooms of a hall-and-parlour house falls, as a
# fraction of the frontage. The hall is the larger, heated, working room and the
# parlour the smaller; two thirds and one third is the type. This one number is what
# makes the default front asymmetric, so it is stated here rather than buried.
HALL_FRACTION = 0.62

# The form attributes whose VALUE this archetype reads. Membership is earned: an
# attribute is in this set only because `from_phase` below turns it into a parameter
# that the generator then builds something out of. Reading an attribute's CONFIDENCE is
# deliberately NOT membership — `fenestration` tints its geometry with the record's
# confidence while `plan` and `bays` decide the shape, and a tint is not a building.
#
# tools/validate.py holds every attribute outside this set to a `geometry:` declaration
# on the record, so adding a parameter here without adding its name is a gate failure
# rather than a silently unbuilt attribute.
# `finish_key` and `roof_condition` are NOT in this set and must not be, although the
# archetype now reads both (T-0007). This set names FORM attributes — what a phase
# states about the building — and those two live in the record's `reconstruction`
# block, the 665-roof programme's own ledger, one level above the phase. That is why
# no archetype could read them for as long as `from_phase` took only a phase, and it
# is what `docs/RESEARCH/materials.md` §4 finding 4 was pointing at.
CONSUMED = frozenset({
    "stories", "wall_height_m", "knee_wall_m", "roof_type", "roof_pitch_deg",
    "construction", "plan", "bays", "porch", "ell", "ell_wall_height_m",
    "chimneys", "paint", "shutters", "siding_exposure_m", "stovepipes", "glazing",
    "trim", "chimney_head", "tower", "chimney_placement", "front_window_sill_m",
    "picture_layout",
})
# NOT in the set, and each absence is a decision rather than an oversight:
#   `cladding`      — this archetype always builds clapboard over sheathing, so a
#                     record stating it declares `geometry: simplified`, exactly as
#                     the three frame taverns already do;
#   `fenestration`  — its CONFIDENCE tints the openings, but `plan` and `bays` are
#                     what decide where they go. A glazing type is not a rhythm, which
#                     is the finding docs/LIBERTIES.md L23 records;
#   the ell's arms  — `ell_width_m` and `ell_depth_m` are not form attributes at all
#                     here. They come from the footprint polygon, so there is nothing
#                     for a record to state and nothing to leave unbuilt.

# Where this archetype touches the ground, read by tools/validate.py's ground contact
# check. `perimeter`: the whole footprint outline meets the terrain at local z = 0,
# which is what "y = 0 at the base of the walls" means in docs/GLB-CONTRACT.md.
#
# This archetype can make that claim LITERALLY true of the mesh, which is why the ell
# comes out of the footprint polygon rather than out of two invented dimensions. The
# front range and the wing between them tile the L exactly, so every wall stands on the
# polygon the record attests and every edge of that polygon has a wall on it. The one
# thing that reaches past the polygon is the stoop or porch, which projects from the
# facade and rests on the ground outside it; see docs/LIBERTIES.md when the first
# record with a porch lands.
GROUND_CONTACT = "perimeter"


class ParamError(ValueError):
    """A structure record cannot be resolved into valid archetype parameters."""


@dataclass
class FrameDwellingParams:
    """A frame house: one to two storeys, optionally with a rear ell and a porch.

    Dimensions are metres and describe the WHOLE building including the ell, because
    that is what a footprint polygon means. Confidence keys mirror the record's
    attribute confidences and are what the generator paints into _CONFIDENCE.
    """

    # massing. width_m and depth_m are the footprint's bounding box; with an ell the
    # plan is an L inside that box and `main_depth_m` is the front range's own depth.
    width_m: float
    depth_m: float
    # 1.5 is the default because the story-and-a-half is the form of these years, and a
    # default is a claim about the commonest case. A record that knows better says so.
    stories: float = 1.5
    # Eave height: the top of the plate above the base of the walls. For 1.5 storeys
    # this is a full storey PLUS the knee wall, not a full storey plus a whole one.
    wall_height_m: float = 3.6
    # The wall standing above the upper floor before the roof takes over — about three
    # feet. It is what makes a half storey habitable and what a gable-end window sits
    # above; with `stories` 1 or 2 it is unused.
    knee_wall_m: float = KNEE_WALL_DEFAULT_M
    roof_type: str = "gable"
    # Steeper than frame_tavern's 38, because the chambers are in the roof and a
    # shallow pitch puts the ridge too low to stand under. validate() checks the
    # headroom that follows rather than trusting the number.
    roof_pitch_deg: float = 40.0
    construction: str = "balloon_frame"

    # the facade. See the module docstring on L23: `plan` decides where the door is and
    # `bays` how many openings there are; between them they are the archetype's answer
    # to one window arrangement on every frame building.
    plan: str = "hall_parlour"
    # 0 means "derive it from the frontage" — the state a record that says nothing
    # about the elevation leaves this in. from_phase resolves it before construction,
    # so a built parameter object always carries a real count.
    bays: int = 0

    # appearance
    paint: str = "unpainted"
    # The sash every window carries: its lights and their size (T-1838). The default is
    # the attested Chicago pane in a 12-over-12, which is the window this archetype has
    # always been sized from.
    glazing: str = DEFAULT_GLAZING
    # How heavily the trim boxes the frame, and how the stacks are finished (T-1839).
    trim: str = DEFAULT_TRIM
    chimney_head: str = DEFAULT_CHIMNEY_HEAD
    shutters: str | None = None
    porch: str | None = None

    # The clapboard's exposed face. 0.14 m (~5.5 in) is the archetype's own stock —
    # the one rhythm every frame building wore until T-0049 — and stays the default
    # for a record that carries no value. A record that does carry `siding_exposure_m`
    # is stating which mill stock its walls were hung with; the deal that wrote those
    # values is tools/deal_siding_stock.py and docs/LIBERTIES.md owns the invention.
    siding_exposure_m: float = 0.14

    # How many stacks the house carries. The COUNT is the record's; where they stand is
    # the archetype's — first at one gable, second at the other or on the ell — and
    # docs/LIBERTIES.md L26 owns that arrangement for every archetype here.
    chimneys: int = 1

    # Sheet-iron stovepipes through the main roof, beside the brick stacks (T-1807).
    # A boarding house heated its chambers with box stoves, and the count is the
    # record's, sized there from the house's beds; where each pipe stands is this
    # archetype's deal. 0 draws none and is every other committed house's value.
    stovepipes: int = 0

    # The rear wing. `ell` says whether one is built; its size and side come from the
    # footprint polygon and are filled in by from_phase, or stated directly by a golden
    # case. ell_depth_m is measured from the REAR edge of the footprint forward.
    ell: bool = False
    ell_width_m: float = 0.0
    ell_depth_m: float = 0.0
    ell_side: str = "west"
    # A kitchen wing is lower than the house it serves — that subordination is most of
    # what makes it read as an ell rather than as a second house. None means "derive".
    ell_wall_height_m: float | None = None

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
    # FIN-L (T-1962): how far one lap course may stand off the stock, and the seed its
    # lines are drawn from — `common/materials.py`'s `board_lay` and `course_lines`.
    # 0.0 on every record the fabric rule never reached, which keeps its even courses.
    siding_lay_m: float = 0.0
    siding_seed: str = ""

    # per-attribute confidence, keyed by the attribute name in the record
    confidence: dict = field(default_factory=dict)

    # T-2384. Opt-in chapel details; keyword-only so the house API is unchanged.
    tower: bool = field(default=False, kw_only=True)
    chimney_placement: str = field(default="house", kw_only=True)
    # T-2384: opt-in setout of only the pictured chapel-front sash.
    # None preserves the existing house, rear and gable opening arithmetic.
    front_window_sill_m: float | None = field(default=None, kw_only=True)

    # T-2380: one opt-in retrospective keeper-house layout. None retains all
    # existing house paths; adding a loft light does not assert a habitable half storey.
    picture_layout: str | None = field(default=None, kw_only=True)

    # ---------------------------------------------------------------- derived

    @property
    def keeper_front_stations(self) -> tuple:
        """North-facing set-out: local D/W/W reads W/W/D from outside; distances reconstructed."""
        if self.picture_layout != "keeper_gale_1902":
            return ()
        return tuple((self.width_m * u, kind) for u, kind in
                     ((0.95 / 6.4, "door"), (3.25 / 6.4, "window"),
                      (5.20 / 6.4, "window")))

    @property
    def keeper_gable_sash_centres(self) -> tuple:
        """Two pictured east-end ground sash, independent of stack suppression."""
        if self.picture_layout != "keeper_gale_1902":
            return ()
        return (self.depth_m * (1.25 / 4.6), self.depth_m * (3.35 / 4.6))

    @property
    def keeper_loft_opening(self) -> tuple:
        """(centre-v, bottom-z, width, height); small light, not a storey claim."""
        if self.picture_layout != "keeper_gale_1902":
            return ()
        return (self.depth_m / 2, self.wall_height_m + 0.17, 0.42, 0.45)

    @property
    def chapel_front_stations(self) -> tuple:
        """The pictured chapel's five sash followed by its end door.

        T-2384 transfers topology from an undated engraving to the original
        footprint as a declared reconstruction. Fractions are chosen set-out,
        not measurements of the engraving. Keep the actual arithmetic here:
        mesh_inputs hashes derived properties, and both the builder and the
        native entrance reader consume these same resolved centres.
        """
        if self.plan != "chapel_side":
            return ()
        raw = ((0.15, "window"), (0.29, "window"), (0.43, "window"),
               (0.57, "window"), (0.71, "window"), (0.90, "door"))
        return tuple((_snap_bay(self.width_m * u, self, self.width_m), kind)
                     for u, kind in raw)

    @property
    def chapel_blank_gables(self) -> bool:
        """The pictured chapel's blank end walls; the unseen end is reconstructed."""
        return self.plan == "chapel_side"

    @property
    def stack_x_positions(self) -> tuple:
        """The unchanged house layout, or the pictured chapel's existing far stack."""
        if self.chimneys <= 0:
            return ()
        if self.picture_layout == "keeper_gale_1902":
            return (self.width_m * (5.50 / 6.4),)
        if self.chimney_placement == "far_gable":
            return (self.width_m - 0.75,)
        out = [0.75]
        if self.chimneys >= 3 or (self.chimneys == 2 and not self.ell):
            out.append(self.width_m - 0.75)
        return tuple(out)

    @property
    def front_sill_m(self) -> float:
        """Front sash sill; the exact former arithmetic when no override is stated."""
        if self.front_window_sill_m is not None:
            return float(self.front_window_sill_m)
        story_h = self.wall_height_m / 2.0 if self.stories >= 2.0 else self.wall_height_m
        return min(0.95, story_h * 0.36)

    @property
    def window_w_m(self) -> float:
        """The width of every full window on this house, off its glazing (T-1838)."""
        return sash_width_m(self.glazing)

    @property
    def stud_spacing_m(self) -> float:
        """The frame module. See the module docstring — this is what makes
        `construction` a thing the generator builds rather than a thing the sidecar
        reports."""
        return STUD_SPACING_M.get(self.construction, STUD_SPACING_M["balloon_frame"])

    @property
    def half_story(self) -> bool:
        return abs(self.stories - 1.5) < 1e-9

    @property
    def main_depth_m(self) -> float:
        """Depth of the front range — the whole footprint unless an ell eats into it."""
        return self.depth_m - self.ell_depth_m if self.ell else self.depth_m

    @property
    def ell_height_m(self) -> float:
        """Eave height of the wing. One storey, and lower than the house."""
        if self.ell_wall_height_m is not None:
            return self.ell_wall_height_m
        return min(2.7, max(2.3, self.wall_height_m - 0.9))

    @property
    def ridge_height_m(self) -> float:
        """Top of the main roof above the base of the walls, AT THE WALL PLANE.

        The ridge runs PARALLEL TO THE FACADE — see the generator — so the span that
        sets the rise is the front range's depth, never its frontage. The eave
        overhang the generator adds raises the built ridge a little above this; the
        number here is the one the proportion checks below compare like with like.
        """
        if self.roof_type == "shed":
            return self.wall_height_m + self.main_depth_m * math.tan(
                math.radians(self.roof_pitch_deg))
        return self.wall_height_m + (self.main_depth_m / 2.0) * math.tan(
            math.radians(self.roof_pitch_deg))

    @property
    def ell_ridge_height_m(self) -> float:
        """Top of the wing's roof. 0 when there is no wing.

        The wing's ridge runs BACK from the house, at right angles to the main ridge,
        which is what a rear wing does — a wing whose ridge ran parallel would just be
        a deeper house. So its rise is set by the wing's width.
        """
        if not self.ell:
            return 0.0
        return self.ell_height_m + (self.ell_width_m / 2.0) * math.tan(
            math.radians(self.roof_pitch_deg))

    @property
    def head_room_m(self) -> float:
        """Standing height at the ridge in the half storey, measured from the upper
        floor. The number validate() refuses a building on."""
        if not self.half_story:
            return 0.0
        return self.knee_wall_m + (self.main_depth_m / 2.0) * math.tan(
            math.radians(self.roof_pitch_deg))

    # ---------------------------------------------------------------- confidence

    def conf(self, attr: str, default: str = "reconstructed") -> float:
        """The _CONFIDENCE float for one attribute."""
        return CONFIDENCE_VALUE[self.confidence.get(attr, default)]

    def worst_conf(self, *attrs: str) -> float:
        """Least-confident wins — the contract's rule for geometry driven by several
        attributes. A wall whose height is a guess is a guessed wall, even if we know
        what it was painted."""
        return max((self.conf(a) for a in attrs), default=1.0)

    # ---------------------------------------------------------------- validation

    def validate(self) -> None:
        self._validate_massing()
        self._validate_roof()
        self._validate_facade()
        if self.ell:
            self._validate_ell()
        for k, v in self.confidence.items():
            if v not in CONFIDENCE_VALUE:
                raise ParamError(f"confidence['{k}'] = '{v}' is not a confidence level")

    def _validate_massing(self) -> None:
        # The range is a dwelling's. The largest frame houses attested in this town are
        # about forty feet on the front (the First Presbyterian church is 40 x 25 ft and
        # the Western Hotel 40 ft, both bigger than any house named in the dossiers), and
        # the smallest single pen anyone wintered in is about twelve.
        if not 3.5 <= self.width_m <= 20.0:
            raise ParamError(f"width_m {self.width_m} outside 3.5-20 m for a dwelling; "
                             f"a wider frame building in 1835 Chicago is a hotel, a "
                             f"church or a warehouse, not a house")
        if not 3.0 <= self.depth_m <= 18.0:
            raise ParamError(f"depth_m {self.depth_m} outside 3-18 m for a dwelling")
        if self.stories not in STORIES:
            raise ParamError(
                f"stories {self.stories} not in {STORIES}. A half storey is written 1.5 "
                f"and is a real state, not a rounding; three storeys is not a dwelling "
                f"question in 1835, when the town's first three-storey building (the "
                f"Saloon Building, 1836) had not been begun")
        # The bound is the period stock set: a 4 in exposure is the narrowest siding
        # the deal's sources describe and 6 in the widest. Outside it the value is not
        # a clapboard course at all and the record is wrong, not unusual.
        if not 0.10 <= self.siding_exposure_m <= 0.16:
            raise ParamError(f"siding_exposure_m {self.siding_exposure_m} outside "
                             f"0.10-0.16 m (~4-6.3 in): not a period clapboard exposure")
        if not 0.0 <= self.siding_lay_m <= 0.010:
            raise ParamError(f"siding_lay_m {self.siding_lay_m} outside 0-0.010 m: a lay "
                             f"that wide would climb a course over its 0.018 m lip")
        if self.construction not in CONSTRUCTIONS:
            raise ParamError(
                f"construction '{self.construction}' not in {CONSTRUCTIONS}. A log house "
                f"is a log_dwelling and a brick one did not exist here yet — the first "
                f"brick dwelling in Chicago is 1837 — so this is refused rather than "
                f"quietly built as frame")
        lo, hi = WALL_HEIGHT_M[self.stories]
        if not lo <= self.wall_height_m <= hi:
            raise ParamError(
                f"wall_height_m {self.wall_height_m} outside {lo}-{hi} m for "
                f"{self.stories} storeys. The one attested ceiling height in this "
                f"dataset is the Green Tree's 7 1/2 ft; a house was not built taller "
                f"than the hotel. Set the storey count or the height, not neither")
        if self.half_story:
            if not KNEE_WALL_M[0] <= self.knee_wall_m <= KNEE_WALL_M[1]:
                raise ParamError(f"knee_wall_m {self.knee_wall_m} outside 0.3-1.8 m; "
                                 f"below a foot it is not a knee wall and above six feet "
                                 f"it is a second storey")
            if self.wall_height_m - self.knee_wall_m < HALF_STOREY_HEADROOM_M:
                raise ParamError(
                    f"a {self.knee_wall_m} m knee wall under a {self.wall_height_m} m "
                    f"eave leaves {self.wall_height_m - self.knee_wall_m:.2f} m for the "
                    f"storey below it, which nobody could stand up in")

    def _validate_roof(self) -> None:
        if self.roof_type not in ROOF_TYPES:
            raise ParamError(
                f"roof_type '{self.roof_type}' not in {ROOF_TYPES}. frame_dwelling "
                f"builds gable and shed only; a hip or gambrel roof on a Chicago house "
                f"of 1835 would be an invention, so it is refused rather than "
                f"substituted")
        if not 25.0 <= self.roof_pitch_deg <= 55.0:
            raise ParamError(f"roof_pitch_deg {self.roof_pitch_deg} outside 25-55 deg")
        if self.half_story:
            if self.roof_type != "gable":
                raise ParamError(
                    f"stories 1.5 with a '{self.roof_type}' roof describes nothing: the "
                    f"half storey IS the roof, and its chambers are lit from the gable "
                    f"ends. Either the roof is a gable or the storey count is 1")
            # A half storey nobody can stand up in is an attic, and an attic is not a
            # storey. This is the proportion check the pitch exists to pass, done on the
            # consequence rather than on the number.
            if self.head_room_m < HALF_STOREY_HEADROOM_M:
                raise ParamError(
                    f"a {self.knee_wall_m} m knee wall and a {self.roof_pitch_deg} deg "
                    f"pitch over a {self.main_depth_m:.2f} m range give "
                    f"{self.head_room_m:.2f} m at the ridge — that is a crawl loft, not "
                    f"a half storey. Raise the pitch, raise the knee wall, or record "
                    f"the building as one storey with a loft")
        if self.roof_type == "shed":
            # A shed roof over a deep range piles an implausible amount of roof over a
            # small house: at 40 degrees a 7 m range would carry a 5.9 m rise. Where a
            # shed roof is right at all it is on something small and shallow-pitched —
            # a shanty or a lean-to — so the archetype says so rather than building the
            # cliff a gable's numbers produce when they are handed to a single plane.
            if self.roof_pitch_deg > 30.0:
                raise ParamError(
                    f"a shed roof at {self.roof_pitch_deg} deg is a cliff, not a roof; "
                    f"shed pitches here run to about 30")
            if self.main_depth_m > 6.0:
                raise ParamError(
                    f"a shed roof over a {self.main_depth_m:.2f} m range rises "
                    f"{self.ridge_height_m - self.wall_height_m:.2f} m from eave to "
                    f"head. A building this deep was gabled; record it as one")
        # The eaves-front house is the 1835 form; the gable-front house, turned end-on to
        # the street, is the Greek Revival habit that arrives with the Clarke House in
        # 1836 and dominates the 1840s. The ridge here always runs parallel to the
        # facade, so a range deeper than it is wide would build an implausibly tall roof
        # on an implausibly narrow front rather than the gable-front house someone
        # probably meant.
        if self.main_depth_m > self.width_m * EAVES_FRONT_DEPTH_RATIO_MAX:
            raise ParamError(
                f"the front range is {self.main_depth_m:.2f} m deep on a "
                f"{self.width_m:.2f} m front. This archetype builds an EAVES-FRONT "
                f"house, ridge parallel to the facade, which is the 1835 form; the "
                f"gable-front house is a Greek Revival habit that arrives here in 1836. "
                f"Rotate the footprint or record the building as something else")

    def _validate_facade(self) -> None:
        if self.plan not in PLANS:
            raise ParamError(f"plan '{self.plan}' not in {PLANS}")
        if not isinstance(self.tower, bool):
            raise ParamError("tower must be true or false")
        if self.tower and self.plan != "chapel_side":
            raise ParamError("the open chapel tower requires chapel_side")
        if self.chimney_placement not in ("house", "far_gable"):
            raise ParamError("chimney_placement must be house or far_gable")
        if self.chimney_placement == "far_gable" and (
                self.plan != "chapel_side" or self.chimneys != 1):
            raise ParamError("far_gable places the chapel's single existing chimney")
        if self.porch is not None and self.porch not in PORCHES:
            raise ParamError(
                f"porch '{self.porch}' not in {PORCHES}. A full-width two-tier gallery "
                f"is a public-house feature and frame_tavern builds it; a record that "
                f"needs one is a tavern record")
        if self.paint not in ("unpainted", "white", "whitewash", "red", "yellow"):
            raise ParamError(f"paint '{self.paint}' is not a finish this archetype has "
                             f"a colour for")
        if self.glazing not in GLAZINGS:
            raise ParamError(f"glazing '{self.glazing}' not in {tuple(GLAZINGS)}")
        # T-2380. This opt-in's own checks measure openings, which reads `glazing`
        # through `window_w_m`, so it runs BELOW the glazing check and not above it:
        # a golden case that perturbs the glazing key must fail on the key, not on a
        # KeyError raised while this block was sizing a sash from it.
        if self.picture_layout is not None:
            if self.picture_layout != "keeper_gale_1902":
                raise ParamError("picture_layout must be None or keeper_gale_1902")
            if (self.stories != 1.0 or self.ell or self.roof_type != "gable"
                    or self.plan != "hall_parlour" or self.bays != 3
                    or self.chimneys != 1 or self.stovepipes or self.tower
                    or self.chimney_placement != "house"
                    or self.front_window_sill_m is not None):
                raise ParamError("keeper_gale_1902 needs one-storey rectangular gabled "
                                 "hall_parlour, three front bays and one existing stack")
            stations = self.keeper_front_stations
            for i, (cx, kind) in enumerate(stations):
                half = _opening_w(self, kind) / 2
                if cx - half < 0.35 or cx + half > self.width_m - 0.35:
                    raise ParamError("keeper_gale_1902 front opening crosses corner trim")
                if i and _clash(stations[i - 1], stations[i], self):
                    raise ParamError("keeper_gale_1902 front openings overlap")
            g = self.keeper_gable_sash_centres
            if (g[0] - self.window_w_m / 2 < 0.35
                    or g[1] + self.window_w_m / 2 > self.depth_m - 0.35
                    or g[1] - g[0] < self.window_w_m + OPENING_GAP_M):
                raise ParamError("keeper_gale_1902 gable sash do not fit")
            _v, bottom, width, height = self.keeper_loft_opening
            # The cap is a gable, so ensure both loft-light upper corners fit
            # inside its wall-plane triangle, rather than only below the ridge.
            available = self.wall_height_m + (self.depth_m / 2 - width / 2) * math.tan(
                math.radians(self.roof_pitch_deg))
            if bottom + height + 0.10 > available:
                raise ParamError("keeper_gale_1902 loft light crosses the roof slope")
        if self.front_window_sill_m is not None:
            sill = self.front_window_sill_m
            if (isinstance(sill, bool) or not isinstance(sill, (int, float))
                    or not math.isfinite(sill) or sill <= 0):
                raise ParamError("front_window_sill_m must be a finite positive number")
            if self.plan != "chapel_side":
                raise ParamError("front_window_sill_m is the pictured chapel-front opt-in")
            _across, up, lo, _pw, ph = glazing_lights(self.glazing)
            if sill + sash_height_m(up, lo, ph) > self.wall_height_m - 0.28 + 1e-9:
                raise ParamError("front_window_sill_m must fit the full sash below the frieze")
        if self.trim not in TRIMS:
            raise ParamError(f"trim '{self.trim}' not in {tuple(TRIMS)}")
        if self.chimney_head not in CHIMNEY_HEADS:
            raise ParamError(f"chimney_head '{self.chimney_head}' not in "
                             f"{tuple(CHIMNEY_HEADS)}")
        if not isinstance(self.bays, int) or isinstance(self.bays, bool):
            raise ParamError(f"bays {self.bays!r} is not a whole number of openings")
        # 0 is the unresolved state and from_phase never leaves it there; a golden case
        # constructing the dataclass directly may, and gets the same derivation.
        if self.bays and not 2 <= self.bays <= 7:
            raise ParamError(
                f"bays {self.bays} outside 2..7. Below two there is a door and no light; "
                f"above seven the frontage would have to exceed the 20 m this archetype "
                f"accepts at all")
        n = self.bays or self.derived_bays()
        if self.plan == "chapel_side":
            if self.stories != 1.0 or self.ell or self.roof_type != "gable":
                raise ParamError("chapel_side is a single-storey gabled range without an ell")
            if n != 6:
                raise ParamError("chapel_side has five sash and one door: bays must be 6")
            stations = self.chapel_front_stations
            if any(_clash(a, b, self) for a, b in zip(stations, stations[1:])):
                raise ParamError("chapel_side's six openings do not fit this frontage")
        if self.plan == "centre_passage" and n % 2 == 0:
            raise ParamError(
                f"a centre-passage front is an ODD number of bays — a centred door with "
                f"the same number of windows either side — and this record gives {n}. "
                f"Either the count is wrong or the plan is hall_parlour, which is what "
                f"an even front usually means")
        if self.plan == "single_pen":
            if self.width_m > 8.0:
                raise ParamError(
                    f"a single-pen house is ONE ROOM and {self.width_m} m of frontage is "
                    f"two. Record the plan as hall_parlour, or the footprint as smaller")
            if n > 3:
                raise ParamError(f"{n} bays across a single-pen front; one room did not "
                                 f"carry a door and three windows")
        if not isinstance(self.chimneys, int) or isinstance(self.chimneys, bool):
            raise ParamError(f"chimneys {self.chimneys!r} is not a whole number — the "
                             f"record states a count, not whether there was one")
        # The ceiling is the number this archetype can place with an argument behind it:
        # one stack at each gable of the front range, and one on the ell if there is an
        # ell. A fourth would have to stand somewhere invented for no stated reason.
        cap = 3 if self.ell else 2
        if not 0 <= self.chimneys <= cap:
            raise ParamError(
                f"chimneys {self.chimneys} outside 0..{cap} for this house; the "
                f"archetype places one at each gable"
                + (" and one on the ell" if self.ell else "")
                + ", and has nowhere argued to put another")

        # The same ceiling frame_tavern holds its pipes to: "multiple", and no more
        # than a front range's ridge carries between its two gable stacks.
        if (not isinstance(self.stovepipes, int) or isinstance(self.stovepipes, bool)
                or not 0 <= self.stovepipes <= 6):
            raise ParamError(f"stovepipes {self.stovepipes!r} not a count in 0..6")
        if self.stovepipes and self.roof_type != "gable":
            raise ParamError("stovepipes are set on the main gable's two slopes; this "
                             f"roof is {self.roof_type!r}")

    def _validate_ell(self) -> None:
        if self.ell_side not in ELL_SIDES:
            raise ParamError(f"ell_side '{self.ell_side}' not in {ELL_SIDES}")
        if self.ell_width_m <= 0 or self.ell_depth_m <= 0:
            raise ParamError("ell is true but the wing has no size — with a record, the "
                             "wing comes from an L-shaped footprint polygon; with a "
                             "golden case, state ell_width_m and ell_depth_m")
        # An ell as wide as the house is not an L, it is a deeper house, and it belongs
        # in the footprint as one. This is the check that keeps `ell` meaning something.
        if self.ell_width_m > self.width_m - 1.2:
            raise ParamError(
                f"an ell {self.ell_width_m} m wide on a {self.width_m} m front leaves "
                f"{self.width_m - self.ell_width_m:.2f} m of open ground beside it, "
                f"which is not an L. A wing the full width of the house is a deeper "
                f"house; record it as one")
        # Shallower than this is not a wing but a porch or a shed, and the archetype
        # has a parameter for the first and no business inventing the second.
        if self.ell_depth_m < 2.0:
            raise ParamError(
                f"an ell {self.ell_depth_m} m deep is a porch or a lean-to, not a "
                f"kitchen wing; record it as a porch or deepen the footprint")
        if self.main_depth_m < 3.5:
            raise ParamError(
                f"an ell {self.ell_depth_m} m deep leaves {self.main_depth_m:.2f} m of "
                f"front range inside a {self.depth_m} m footprint, which is not a room "
                f"deep. Deepen the footprint or shorten the wing")
        if not 2.1 <= self.ell_height_m <= 3.4:
            raise ParamError(f"ell wall height {self.ell_height_m:.2f} m outside "
                             f"2.1-3.4 m; a kitchen wing is a single low storey")
        # Subordination is most of what makes a wing read as a wing.
        if self.ell_ridge_height_m > self.ridge_height_m - 0.3:
            raise ParamError(
                f"the ell's ridge stands at {self.ell_ridge_height_m:.2f} m against the "
                f"house's {self.ridge_height_m:.2f} m — a wing that tall reads as a "
                f"second house, not as a kitchen behind one")

    # ---------------------------------------------------------------- derivation

    def derived_bays(self) -> int:
        """How many openings a front of this width carries when nobody said.

        Frontage over a period bay module, clamped. This is L23's "bay-count parameter
        derived from frontage": the Sauganash's five bays stop being every building's
        five bays, and a small house gets a small front.
        """
        return max(2, min(7, int(round(self.width_m / BAY_MODULE_M))))

    def resolve(self) -> None:
        """Fill in anything left at its derive-me sentinel, then validate."""
        if not self.bays:
            self.bays = self.derived_bays()
        self.validate()


# --------------------------------------------------------------------------
# footprint reading
# --------------------------------------------------------------------------

def _rectilinear(poly: list) -> None:
    """Every edge runs along an axis, or this is not a plan this archetype can read."""
    n = len(poly)
    for i in range(n):
        (ax, ay), (bx, by) = poly[i], poly[(i + 1) % n]
        if abs(ax - bx) > 1e-6 and abs(ay - by) > 1e-6:
            raise ParamError(
                f"footprint edge ({ax}, {ay})-({bx}, {by}) is not axis-aligned. "
                f"frame_dwelling builds a rectangle or a rectilinear L, because those "
                f"are the plans the sources describe; a canted or curved wall is a claim "
                f"this archetype cannot honour and will not approximate")


def read_plan(poly: list) -> dict:
    """Turn a footprint polygon into a plan: bbox, and the wing if there is one.

    Returns `{width_m, depth_m, ell, ell_width_m, ell_depth_m, ell_side}`.

    Two shapes are accepted, and they are the two the evidence produces:

    - **four points, a rectangle** — a single-range house, no wing;
    - **six points, a rectilinear L** — a front range across the whole frontage with a
      wing running back from one end. The notch is at a REAR corner; the wing is what
      is left beside it.

    The wing's arms are therefore read off the record's own footprint rather than
    invented as parameters. It is also what lets GROUND_CONTACT say `perimeter` and
    mean it: the front range and the wing tile the L exactly, so every edge of the
    polygon carries a wall standing on the ground at z = 0.
    """
    if len(poly) not in (4, 6):
        raise ParamError(
            f"footprint has {len(poly)} vertices; frame_dwelling reads a rectangle (4) "
            f"or a rectilinear L (6). A more complicated plan is a real finding and "
            f"deserves its own archetype rather than a bounding box that discards it")
    pts = [(float(p[0]), float(p[1])) for p in poly]
    _rectilinear(pts)
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    w, d = max(xs) - min(xs), max(ys) - min(ys)

    # The contract pins the mesh origin to polygon coordinate (0, 0). Building from a
    # bounding box SIZE alone silently translates any polygon not anchored there, so the
    # house would stand somewhere its own footprint does not describe. Refuse instead —
    # the same refusal, for the same reason, as frame_tavern_params.from_phase.
    if abs(min(xs)) > 1e-6 or abs(min(ys)) > 1e-6:
        raise ParamError(
            f"footprint polygon starts at ({min(xs)}, {min(ys)}), not the origin. "
            f"docs/GLB-CONTRACT.md pins the mesh origin to polygon coordinate (0, 0); "
            f"building from a bounding box would silently move the structure "
            f"{max(abs(min(xs)), abs(min(ys))):.2f} m from where its footprint puts it. "
            f"Re-anchor the polygon at the origin and put the offset in position.")

    if len(pts) == 4:
        return {"width_m": w, "depth_m": d, "ell": False,
                "ell_width_m": 0.0, "ell_depth_m": 0.0, "ell_side": "west"}

    def near(a: float, b: float) -> bool:
        return abs(a - b) < 1e-6

    # The reflex corner is the only vertex strictly inside both bbox spans; the missing
    # bbox corner is the one no vertex sits on. Between them they are the notch.
    reflex = [p for p in pts if 1e-6 < p[0] < w - 1e-6 and 1e-6 < p[1] < d - 1e-6]
    corners = [(0.0, 0.0), (w, 0.0), (w, d), (0.0, d)]
    missing = [c for c in corners
               if not any(near(c[0], p[0]) and near(c[1], p[1]) for p in pts)]
    if len(reflex) != 1 or len(missing) != 1:
        raise ParamError(
            f"a six-point footprint has to be an L — one reflex corner and one corner "
            f"of the bounding box missing — and this one has {len(reflex)} and "
            f"{len(missing)}. A T, a Z or a U is a different building")
    (rx, ry), (mx, my) = reflex[0], missing[0]

    if not near(my, 0.0):
        raise ParamError(
            "the notch in this footprint is at the FACADE end, so the wing would run "
            "forward from the front wall. frame_dwelling builds a rear ell — a kitchen "
            "behind the house — because that is the wing the sources describe. Rotate "
            "the footprint and the position's rotation_deg together, or use another "
            "archetype")

    ell_depth = ry
    if near(mx, w):
        ell_width, side = rx, "west"
    elif near(mx, 0.0):
        ell_width, side = w - rx, "east"
    else:
        raise ParamError(f"the missing bbox corner ({mx}, {my}) is not a corner")
    return {"width_m": w, "depth_m": d, "ell": True,
            "ell_width_m": ell_width, "ell_depth_m": ell_depth, "ell_side": side}



def _board_lay(recon: dict) -> float:
    """The fabric rule's lay for this roof (FIN-L), from the material sheet."""
    from common.materials import board_lay  # noqa: E402 — generators/ is on the path
    return board_lay(recon)

# T-4099. NOTHING TOO LOW TO STAND IN. The owner answered on 2026-12-08: "nothing too
# low to stand in should be possible all buildings should be able to be walked into".
# A storey a visitor walks is at least 2.5 m floor to floor (2.2 m clear under a 0.3 m
# floor, the interior contract's figure in docs/INTERIORS.md), so a record whose eave
# cannot carry its storeys at that is drawn with the eave that can. Stated values stay
# in the record; this is the drawing's floor under them, applied before validation.
STANDING_STOREY_M = 2.5


def _standing(p: "FrameDwellingParams") -> None:
    """A half storey's floor stands 2.5 m over the ground floor: the knee wall is what the
    eave leaves above it (down to the 0.3 m least knee wall), so the outline of the house
    does not move. A full storey's eave is raised to 2.5 m a storey."""
    if p.stories == 1.5:
        floor = round(p.wall_height_m - p.knee_wall_m, 3)
        if floor < STANDING_STOREY_M:
            p.knee_wall_m = max(KNEE_WALL_M[0], round(p.wall_height_m - STANDING_STOREY_M, 3))
    elif p.stories >= 2.0:
        p.wall_height_m = max(p.wall_height_m, STANDING_STOREY_M * int(p.stories))

def from_phase(phase: dict, record: dict | None = None) -> FrameDwellingParams:
    """Resolve one structure phase into generator parameters.

    Reads only the attested `value` of each form attribute plus its confidence. The
    footprint polygon is authoritative for the whole plan — the bounding box AND the
    wing — rather than for a width and a depth alone.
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
    plan_from_footprint = read_plan(poly)

    # The record and its own footprint have to agree about the wing. Defaulting `ell`
    # to what the polygon shows means a record that simply draws an L gets one; stating
    # the opposite of the drawing is a contradiction and is raised rather than resolved,
    # because either the polygon or the attribute is wrong and an archetype cannot know
    # which.
    ell = bool(val("ell", plan_from_footprint["ell"]))
    if ell and not plan_from_footprint["ell"]:
        raise ParamError(
            "the record says this house had an ell and its footprint is a plain "
            "rectangle. The wing is a plan fact: draw it in the footprint polygon as an "
            "L and the archetype will read its arms off the drawing, which is the only "
            "place a source's 'a forty foot front and a sixty foot wing, in an L' can "
            "honestly land")
    if plan_from_footprint["ell"] and not ell:
        raise ParamError(
            "the footprint is an L and the record says there was no ell. One of the two "
            "is wrong — an archetype cannot decide which, and building the rectangle "
            "would silently overwrite an attested plan")

    # `reconstruction` is the 665-roof programme's own block: it is present on every
    # anonymous or household roof it dealt and absent from every named building.
    recon = (record or {}).get("reconstruction") or {}
    confidences = {a: conf(a) for a in form}
    confidences["footprint"] = phase.get("footprint", {}).get("confidence", "reconstructed")

    stories = float(val("stories", 1.5))
    # Storey heights built up from the Green Tree's attested 7 1/2 ft ceiling plus floor
    # structure, with the knee wall added for a story-and-a-half.
    default_wall = {1.0: 2.75, 1.5: 3.6, 2.0: 4.9}.get(stories, 3.6)
    shutters = val("shutters")
    porch = val("porch")

    p = FrameDwellingParams(
        width_m=round(plan_from_footprint["width_m"], 3),
        depth_m=round(plan_from_footprint["depth_m"], 3),
        stories=stories,
        wall_height_m=float(val("wall_height_m", default_wall)),
        knee_wall_m=float(val("knee_wall_m", 0.95)),
        roof_type=str(val("roof_type", "gable")),
        roof_pitch_deg=float(val("roof_pitch_deg", 40.0)),
        construction=str(val("construction", "balloon_frame")),
        plan=str(val("plan", "hall_parlour")),
        bays=int(val("bays", 0)),
        paint=str(val("paint", "unpainted")),
        glazing=str(val("glazing", DEFAULT_GLAZING)),
        trim=str(val("trim", DEFAULT_TRIM)),
        chimney_head=str(val("chimney_head", DEFAULT_CHIMNEY_HEAD)),
        siding_exposure_m=float(val("siding_exposure_m", 0.14)),
        shutters=(None if shutters in (None, False, "") else str(shutters)),
        porch=(None if porch in (None, False, "") else str(porch)),
        chimneys=int(val("chimneys", 1)),
        stovepipes=int(val("stovepipes", 0)),
        ell=ell,
        ell_width_m=round(plan_from_footprint["ell_width_m"], 3),
        ell_depth_m=round(plan_from_footprint["ell_depth_m"], 3),
        ell_side=plan_from_footprint["ell_side"],
        ell_wall_height_m=(None if val("ell_wall_height_m") is None
                           else float(val("ell_wall_height_m"))),
        # The programme's own finish deal, read off the record rather than the
        # phase. `wall_finish` in `common/materials.py` states the order these are
        # applied in and why a stated coating outranks them.
        finish_key=recon.get("finish_key"),
        roof_condition=recon.get("roof_condition"),
        siding_lay_m=_board_lay(recon),
        siding_seed=f"{(record or {}).get('id', '')}|{phase.get('id', '')}",
        confidence=confidences,
        tower=val("tower", False),
        chimney_placement=str(val("chimney_placement", "house")),
        front_window_sill_m=val("front_window_sill_m"),
        picture_layout=val("picture_layout"),
    )
    _standing(p)
    p.resolve()
    return p


# ---------------------------------------------------------------------------
# THE FRONT'S SET-OUT (T-1984) — moved here out of the builder so the signage
# layer and the entrance reader read the same door and windows the builder draws,
# without Blender (the T-0520 pattern `frame_storefront_params` already follows).
# ---------------------------------------------------------------------------

DOOR_W_M, DOOR_H_M = 0.92, 2.02
# The threshold stands on the sill rather than on the ground. Small, and load-bearing
# for the GROUND_CONTACT claim: the boarded surround around an opening reaches 75 mm
# past it on every side, so a door drawn from z = 0.02 puts trim below the base of the
# walls and the archetype stops being flat on its own footprint.
DOOR_SILL_M = 0.10
# The least blank wall between two holes on one front: a cased opening's trim is
# ~75 mm a side, so two holes closer than this read as one hole. Before T-1984 four
# one-room houses had two windows 3 cm apart, clamped onto each other by the snap.
OPENING_GAP_M = 0.15
CORNER_CLEAR_M = 0.72


def _snap_bay(x: float, p: "FrameDwellingParams", w: float) -> float:
    """Nearest stud-bay centre, kept clear of the corner boards."""
    stud = p.stud_spacing_m
    k = math.floor(x / stud)
    u = (k + 0.5) * stud
    return min(max(u, CORNER_CLEAR_M), w - CORNER_CLEAR_M)


def _opening_w(p: "FrameDwellingParams", kind: str) -> float:
    return DOOR_W_M if kind == "door" else p.window_w_m


def _clash(a: tuple, b: tuple, p: "FrameDwellingParams") -> bool:
    """Do two `(centre, kind)` openings stand closer than OPENING_GAP_M?"""
    return abs(b[0] - a[0]) < (_opening_w(p, a[1]) + _opening_w(p, b[1])) / 2.0 \
        + OPENING_GAP_M - 1e-9


def _part(p: "FrameDwellingParams", raw: list, w: float) -> list:
    """Snap every centre to a stud bay, then part any two the snap has pushed onto
    each other (T-1984). A window that clashes is moved one stud bay away from its
    neighbour where the wall has room for it; where it has none, it is not cut — a
    house with one window fewer reads as a house, two holes run together do not.
    The door never moves: the plan decides where it is."""
    stud = p.stud_spacing_m
    lo, hi = CORNER_CLEAR_M, w - CORNER_CLEAR_M
    out = sorted(((_snap_bay(x, p, w), k) for x, k in raw), key=lambda o: o[0])
    i = 0
    while i < len(out) - 1:
        a, b = out[i], out[i + 1]
        if not _clash(a, b, p):
            i += 1
            continue
        moved = False
        for j, step in ((i + 1, stud), (i, -stud)):
            o = out[j]
            if o[1] == "door":
                continue
            for n in (1, 2):
                x = o[0] + step * n
                if not (lo - 1e-9 <= x <= hi + 1e-9):
                    break
                trial = out[:j] + [(x, o[1])] + out[j + 1:]
                if all(not _clash(trial[k], trial[k + 1], p)
                       for k in range(max(0, j - 1), min(len(trial) - 1, j + 1))):
                    out = trial
                    moved = True
                    break
            if moved:
                break
        if not moved:
            drop = i + 1 if b[1] != "door" else i
            out = out[:drop] + out[drop + 1:]
        i = max(0, i - 1)
    return out


def facade_bays(p: "FrameDwellingParams") -> list:
    """Where the openings go across the front, as `(centre_x, kind)`.

    **This is the archetype's answer to docs/LIBERTIES.md L23** — one window
    arrangement on every frame building. The front is not a fixed five bays: the count
    comes from the frontage (or from the record) and the ARRANGEMENT comes from the
    plan behind the wall, which is what actually decides where a door is.

    - `hall_parlour`, the default and the commonest vernacular plan, divides the front
      at the partition between the larger heated hall and the smaller parlour. The door
      opens into the hall, near the middle of it, so it is well off the centre of the
      building and the two rooms' windows are spaced differently from one another —
      with a wider gap over the partition. That gap is the plan showing through the
      wall, and it is what makes the front read as a house rather than as a facade.
    - `centre_passage` is the symmetrical alternative, and it has to be asked for.
    - `single_pen` is one room: a door and a window or two beside it.

    Every centre is then snapped to a stud-bay centre, so an opening's jambs land
    against studs. That is a real constraint on where a window can go in a framed wall,
    and it is what makes the stud module something the facade obeys rather than
    something the sidecar mentions. Openings the snap runs together are parted
    (`_part`, T-1984).
    """
    if p.picture_layout == "keeper_gale_1902":
        return list(p.keeper_front_stations)
    if p.plan == "chapel_side":
        return list(p.chapel_front_stations)
    w, n = p.width_m, p.bays
    if p.plan == "centre_passage":
        centres = [w * (i + 0.5) / n for i in range(n)]
        door = n // 2
        return _part(p, [(x, "door" if i == door else "window")
                         for i, x in enumerate(centres)], w)

    hf = 0.5 if p.plan == "single_pen" else HALL_FRACTION
    xp = w * hf
    if p.plan == "single_pen":
        n_hall = 1
    else:
        n_hall = 1 + min(max(int(round((n - 1) * hf)), 1), n - 2)
    n_parlour = n - n_hall

    out = []
    door_i = n_hall // 2
    for i in range(n_hall):
        out.append((xp * (i + 0.5) / n_hall, "door" if i == door_i else "window"))
    for j in range(n_parlour):
        out.append((xp + (w - xp) * (j + 0.5) / n_parlour, "window"))
    return _part(p, out, w)


def front_wall(p: "FrameDwellingParams") -> dict:
    """`{u0, u1, wall_height_m, openings}` of the front elevation, for
    `facade_openings` — the rectangles `frame_dwelling._facade` cuts, from the same
    numbers. `u` runs along the front from the footprint's origin; the builder draws
    the house over `0..width_m` with the front on +y, the footprint's max-v edge."""
    w = float(p.width_m)
    wall_z = float(p.wall_height_m)
    story_h = wall_z / 2.0 if p.stories >= 2.0 else wall_z
    sill = p.front_sill_m
    top_head = wall_z - 0.28
    h = sash_rows(p.glazing, (story_h - 0.14 if p.stories >= 2.0 else top_head) - sill)[2]
    door_h = min(DOOR_H_M, top_head - DOOR_SILL_M)
    hw = p.window_w_m / 2.0
    out = []
    for cx, kind in facade_bays(p):
        if kind == "door":
            if door_h > 1.6:
                out.append({"kind": "door", "u0": cx - DOOR_W_M / 2, "u1": cx + DOOR_W_M / 2,
                            "z0": DOOR_SILL_M, "z1": DOOR_SILL_M + door_h})
            continue
        if h >= 0.5:
            out.append({"kind": "window", "u0": cx - hw, "u1": cx + hw,
                        "z0": sill, "z1": sill + h})
    if p.stories >= 2.0:
        z = story_h + sill
        hu = sash_rows(p.glazing, top_head - z)[2]
        if hu >= 0.5:
            for cx, _kind in facade_bays(p):
                out.append({"kind": "window", "u0": cx - hw, "u1": cx + hw,
                            "z0": z, "z1": z + hu})
    # T-3359: what stands ON the front as well as what is cut into it, so a board
    # fixed flat beside or over the door stays off it — the shutter leaves
    # (`frame_dwelling._shutters`: from the casing's outer edge, half a sash wide)
    # and a roofed porch's shed roof over the door (`_porch`: 2.30 m wide, its head
    # at `min(wall_z - 0.32, 2.62)`). Copies of the builder's literals, which
    # tools/check_tavern_front_reader.py holds against frame_dwelling.py.
    if p.shutters:
        for o in [o for o in out if o["kind"] == "window"]:
            cx = (o["u0"] + o["u1"]) / 2.0
            for side in (-1, 1):
                a = cx + side * (hw + DWELLING_CASING_W_M + 0.012)
                b = a + side * (p.window_w_m * 0.5)
                out.append({"kind": "shutter", "u0": min(a, b), "u1": max(a, b),
                            "z0": o["z0"], "z1": o["z1"]})
    if p.porch == "roofed":
        door = next((cx for cx, k in facade_bays(p) if k == "door"), w / 2.0)
        out.append({"kind": "porch", "u0": door - 1.15, "u1": door + 1.15,
                    "z0": 0.0, "z1": min(wall_z - 0.32, 2.62)})
    return {"u0": 0.0, "u1": w, "wall_height_m": wall_z, "openings": out}


DWELLING_CASING_W_M = 0.090      # common/openings.CASING_W_M
