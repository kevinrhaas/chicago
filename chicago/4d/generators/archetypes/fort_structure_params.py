"""Parameters for the fort_structure archetype — pure Python, NO bpy import.

Same split, and for the same reason, as frame_tavern_params: tools/check.sh imports
this module on every commit to prove that every scene-included record still resolves
into buildable parameters, and it has to do that in a bare Python 3.11 with no
Blender in the sandbox.

## What this archetype has to cover

The buildings and the furniture INSIDE and BESIDE a garrison post — the things that
are not dwellings, not taverns and not boundaries. Fort Dearborn's own inventory is
the specification, and it is unusually well described for 1835 Chicago because two
witnesses walked round the inside of it and wrote down what stood where:

- Gurdon S. Hubbard, of the fort in 1827 (Andreas I, p. 264): "the brick building,
  just within the north stockade previously occupied by the commanding officers. The
  old officers' quarters built of logs on the west, and within the pickets ... a
  number of voyageurs with their families were living in the soldiers' quarters, on
  the east side of the inclosure. The store-house and guard-house were on either side
  of the southern gate; the sutler's store was east of the north gate, and north of
  the soldiers' barracks; the block-house was located at the southwest and the bastion
  at the northwest corners of the fort, and the magazine, of brick, was situated about
  half way between the west end of the guard and block-houses."
- The key to Alexander Hesler's 1855 photograph, in Wentworth's 1881 address: the
  commandant's quarters "brick, about 25x50 ft.", the officers' quarters "wood, about
  30x60 ft."

So the archetype's `kind` is not decoration: quarters, barracks, blockhouse, magazine,
store, guard, sutler and artillery house are the words the sources use, and each one
selects a different set of decisions the archetype is allowed to make on its own.
`parade`, `root_house`, `tower` and `flagstaff` extend the same machinery to the
fort's ground furniture, to the garrison staff, and to the 1832 lighthouse, which is
a government structure on the same reservation and has no other archetype it could
belong to.

## What it deliberately does not cover

The picket line, its gates and its bastions are the `palisade` archetype's, because
a boundary is a different kind of object from a building. A blockhouse is here and
not there: it has storeys, a roof and a floor.

Interiors are out of scope everywhere in this project, so an opening is a surface
and not a hole. A loophole is a slit in a wall, which at this level of detail is the
same thing.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field

# Confidence values as they are written into the _CONFIDENCE glTF attribute.
# See docs/GLB-CONTRACT.md. Duplicated from the other params modules rather than
# imported so that neither can break the other's import in the commit gate.
CONFIDENCE_VALUE = {"attested": 0.0, "inferred": 0.5, "reconstructed": 1.0}

KINDS = ("quarters", "barracks", "blockhouse", "magazine", "store", "guard",
         "sutler", "artillery", "parade", "root_house", "tower", "flagstaff")
ROOF_TYPES = ("gable", "hip", "pyramid", "shed", "flat", "none", "barrel_vault")
# Existing roof projection, reused only by the explicit magazine vault.
BARREL_EAVE_M = 0.30
CONSTRUCTIONS = ("log", "hewn_log", "braced_frame", "brick", "stone", "earth")
PAINTS = ("unpainted", "whitewash", "white", "brick", "earth", "stone")
LANTERN_PROFILES = ("legacy", "birdcage_dome")

# THE CUPOLA ON THE SECOND FORT'S BLOCKHOUSE (T-2388), every number RECONSTRUCTED.
# The pictures carry its OCCURRENCE and nothing else: panel 5 of the Kurz & Allison
# sheet draws a small square body under its own four-sided cap at the apex, and the
# two Wau-Bun reproductions of the 1831 view draw the same thing. A printed drawing
# at that scale measures nothing, so these are a defensible working size in the
# proportions the panel shows, and docs/LIBERTIES.md says so. They live here, beside
# the vocabularies, so `validate` can bound them without importing the builder.
#: The square body's side.
CUPOLA_SIDE_M = 1.8
#: Its height, from its seat inside the main roof to the cupola cap's eave. The body
#: is sunk into the pyramid (see CUPOLA_SEAT_M), so rather less than this stands clear.
CUPOLA_HEIGHT_M = 2.1
#: How far the cupola's own cap reaches past the body, which the panel draws plainly.
CUPOLA_EAVE_M = 0.22
#: The pitch of that cap. Steeper than the main pyramid's, as the panel draws it.
CUPOLA_CAP_PITCH_DEG = 36.0
#: How far the body's foot is sunk BELOW the main roof's surface under its own
#: corners, which is the lowest the roof gets under the body's footprint. The point
#: is that the body meets all four sloping planes instead of balancing on the apex:
#: a box started at the apex floats clear of the roof at its corners, which is a
#: strip of sky and a hidden stack, and neither is an acceptable thing to ship.
CUPOLA_SEAT_M = 0.12
#: How a cupola's sides are built (T-3041). "boarded" is the second fort's plain
#: boarded body and the default; "log" lays the body in the same coursed, notched log
#: as the blockhouse below it, which is how the owner reads the first fort's pictures
#: (2026-11-07). A record opts in with `cupola_construction`.
CUPOLA_CONSTRUCTIONS = ("boarded", "log")
#: The lookout ports in a cupola cap's four faces (T-3041, opt-in `cupola_ports`).
#: Currey's 1912 bird's-eye draws a small dark opening in each visible face of both
#: first-fort cupola caps; the drawing is too small to give their shape or size, so
#: each is a small framed opening under a shed hood, every number RECONSTRUCTED:
#: opening width, height, and how far up the face (horizontally, from the cap's eave).
CUPOLA_PORT_W_M = 0.32
CUPOLA_PORT_H_M = 0.22
CUPOLA_PORT_IN_M = 0.40

# The form attributes whose VALUE this archetype reads. See the same set in
# frame_tavern_params for the argument; the short version is that an attribute
# outside it cannot move a vertex, so the record states something the mesh does
# not contain and tools/validate.py makes the record say which.
CONSUMED = frozenset({
    "kind", "stories", "wall_height_m", "roof_type", "roof_pitch_deg", "barrel_rise_m",
    "construction", "paint", "chimneys", "gallery", "loopholes", "sun_dial",
    "upper_overhang_m", "lantern", "gallery_storeys", "gallery_stair_side", "face_openings",
    "construction_site",
    "lantern_profile", "tower_diameter_m", "tower_openings", "tower_profile",
    "tower_lantern_detail", "tower_masonry", "cupola",
    # T-3041: a cupola's own wall fabric and body height, opt-in per record
    "cupola_construction", "cupola_height_m", "cupola_ports",
    # T-3387: the hand-made period brick a brick wall and the stacks are laid in
    "period_brick",
})

# Where this archetype touches the ground: the whole footprint outline, at the
# base of the walls, which is what "y = 0 at the base of the walls" means in
# docs/GLB-CONTRACT.md.
GROUND_CONTACT = "perimeter"


class ParamError(ValueError):
    """A structure record cannot be resolved into valid archetype parameters."""


@dataclass
class FortStructureParams:
    """One building, or one piece of ground furniture, of a garrison post.

    Dimensions are metres. `width_m` runs along the facade and `depth_m` back from
    it, both derived from the footprint polygon's bounding box — the polygon is
    authoritative and these two numbers are read off it.
    """

    width_m: float
    depth_m: float
    kind: str = "quarters"

    stories: int = 1
    wall_height_m: float = 2.8
    roof_type: str = "gable"
    roof_pitch_deg: float = 34.0
    # T-3041: rise ABOVE the unchanged wall top, not a uniform curved-roof pitch.
    barrel_rise_m: float | None = field(default=None, kw_only=True)
    construction: str = "log"
    paint: str = "unpainted"

    # How many stacks stand on the building. The count comes from the record where
    # a record has one; where they stand is the archetype's, exactly as it is for
    # the dwellings — see docs/LIBERTIES.md.
    chimneys: int = 0

    # A covered gallery along the facade. Whistler's 1808 index says the first
    # fort's barracks had "Galliaries fronting the parade"; nothing says the 1816
    # fort's did, so this is off unless a record turns it on.
    gallery: bool = False

    # Slits for small arms. Only ever true on a blockhouse, and only when a record
    # says so: a loopholed barracks would be a claim about how the post was meant
    # to be fought, which no source here makes.
    loopholes: bool = False

    # The jetty of a blockhouse's upper storey over its lower. Nothing at Fort
    # Dearborn attests it; it is what a blockhouse of this period IS, and the
    # record carries the admission.
    upper_overhang_m: float = 0.45

    # parade furniture
    sun_dial: bool = False

    # a lighthouse lantern on a tower
    lantern: bool = False

    # per-attribute confidence, keyed by the attribute name in the record
    # Opt-in first-fort details; preserve every legacy positional argument.
    # A little square cupola at the apex of a blockhouse's pyramid cap, under its
    # own four-sided cap (T-2388). Keyword-only and OFF unless a record turns it on,
    # so every other record of this archetype keeps exactly the semantics it had.
    #
    # This is NOT `lantern`: that switch is the lighthouse's and only `_tower`
    # reads it, so setting it on a blockhouse adds nothing at all. Nor does it route
    # a blockhouse through the tower builder. The geometry is `fort_structure._cupola`
    # and its dimensions are the archetype's, RECONSTRUCTED — a record states that the
    # cupola was THERE, which is what its pictures can carry, and nothing about how
    # big it was. docs/LIBERTIES.md owns the size.
    cupola: bool = field(default=False, kw_only=True)
    # T-3041. Both default to the T-2388 cupola exactly, so a record that does not
    # name them builds the same bytes. `cupola_height_m` replaces CUPOLA_HEIGHT_M for
    # that record alone (seat to cap eave, RECONSTRUCTED); `cupola_construction` picks
    # the body's fabric from CUPOLA_CONSTRUCTIONS.
    cupola_construction: str = field(default="boarded", kw_only=True)
    cupola_height_m: float | None = field(default=None, kw_only=True)
    # T-3041: a small lookout port in each of the cap's four faces. Off by default.
    cupola_ports: bool = field(default=False, kw_only=True)
    gallery_storeys: int = field(default=1, kw_only=True)
    gallery_stair_side: str = field(default="none", kw_only=True)
    construction_site: bool = field(default=False, kw_only=True)
    face_openings: list | None = field(default=None, kw_only=True)

    # Lighthouse-only opt-ins. Keep all existing positional and gallery controls.
    lantern_profile: str = field(default="legacy", kw_only=True)
    tower_diameter_m: float | None = field(default=None, kw_only=True)
    footprint_min_u_m: float = field(default=0.0, kw_only=True)
    footprint_min_v_m: float = field(default=0.0, kw_only=True)
    tower_openings: list | None = field(default=None, kw_only=True)
    tower_profile: dict | None = field(default=None, kw_only=True)
    tower_lantern_detail: dict | None = field(default=None, kw_only=True)
    tower_masonry: dict | None = field(default=None, kw_only=True)
    # T-3387: {"walls"?, "stacks"?} -> a resolved K03 period recipe (period_brick_of), laid
    # by fort_structure._lay_period_brick on the brick walls and on the stacks. None (every
    # record that names none) leaves the flat sheet colours exactly as they were.
    period_brick: dict | None = field(default=None, kw_only=True)

    confidence: dict = field(default_factory=dict)

    def conf(self, attr: str, default: str = "reconstructed") -> float:
        """The _CONFIDENCE float for one attribute."""
        return CONFIDENCE_VALUE[self.confidence.get(attr, default)]

    def worst_conf(self, *attrs: str) -> float:
        """Least-confident wins — the contract's rule for geometry driven by
        several attributes. A wall whose height is a guess is a guessed wall,
        even if we know what it was made of."""
        return max((self.conf(a) for a in attrs), default=1.0)

    @property
    def is_ground(self) -> bool:
        """True for the kinds that are a surface rather than a building."""
        return self.kind in ("parade", "root_house")

    @property
    def storey_height_m(self) -> float:
        return self.wall_height_m / max(self.stories, 1)

    @property
    def overhang_m(self) -> float:
        """The jetty actually built. Only a two-storey blockhouse gets one."""
        if self.kind == "blockhouse" and self.stories >= 2:
            return self.upper_overhang_m
        return 0.0

    @property
    def taper(self) -> float:
        """A tower's top radius as a fraction of its base radius.

        Fixed here rather than recorded because no source states the 1832
        lighthouse's shape at all — see docs/RESEARCH/chicago_lighthouse_1832.md.
        0.62 is what a forty-foot rubble tower of the period looks like, and the
        record carries the admission that the whole profile is ours.
        """
        return 0.62

    @property
    def mast_butt_m(self) -> float:
        """A flagstaff's diameter at the butt, as a fraction of its footprint.

        Fixed here rather than recorded because NO SOURCE REACHED gives the
        second fort's staff a thickness — Andreas gives it a height and nothing
        else. 0.60 of a half-metre square of ground is a 0.30 m butt, which is
        what a fifty-foot spar has to be to stand; the record carries the
        admission and docs/LIBERTIES.md owns it.
        """
        return self.width_m * 0.60

    @property
    def mast_truck_m(self) -> float:
        """And its diameter at the truck: a spar tapers, and this one is ours."""
        return self.mast_butt_m * 0.45

    @property
    def tower_shaft_height_m(self) -> float:
        return (self.wall_height_m*.86 if self.tower_profile is None
                else self.tower_profile["gallery_underside_m"])

    def validate(self) -> None:
        if self.tower_profile is not None:
            if self.kind != "tower" or not self.lantern or self.lantern_profile != "birdcage_dome":
                raise ParamError("tower_profile requires a lit birdcage_dome tower")
            profile = self.tower_profile
            if not isinstance(profile, dict) or set(profile) != {
                    "gallery_underside_m", "cap_base_m", "gallery_rail_height_m"}:
                raise ParamError("tower_profile needs gallery_underside_m/cap_base_m/gallery_rail_height_m")
            if any(isinstance(v, bool) or not isinstance(v, (float, int))
                   or not math.isfinite(v) for v in profile.values()):
                raise ParamError("tower_profile dimensions must be finite numbers")
            radius = (self.tower_diameter_m if self.tower_diameter_m is not None else self.width_m)/2
            maximum = self.wall_height_m+radius*self.taper*.7
            floor, cap, rail = (profile["gallery_underside_m"],profile["cap_base_m"],
                                profile["gallery_rail_height_m"])
            if not (1 <= floor < cap-.6 and .3 <= rail <= 1.4
                    and floor+.09+rail < cap and cap < maximum-.1):
                raise ParamError("tower_profile gallery/rail/cap do not fit the unchanged overall max")
        if self.tower_masonry is not None:
            if self.kind != "tower" or self.construction != "stone":
                raise ParamError("tower_masonry requires a stone tower")
            d=self.tower_masonry
            keys={"course_m","bond_m","joint_m","relief_m","reveal_m","seed"}
            if not isinstance(d,dict) or set(d)-{'character'}!=keys or any(isinstance(v,bool) or not isinstance(v,(int,float)) or not math.isfinite(v) for k,v in d.items() if k!='character'):
                raise ParamError("tower_masonry needs six finite declared controls")
            if d.get('character','legacy_courses') not in {'legacy_courses','irregular_rubble'}:
                raise ParamError("tower_masonry needs six finite declared controls")
            if not (.2<=d['course_m']<=.6 and .3<=d['bond_m']<=1.2 and .01<=d['joint_m']<=.05
                    and .002<=d['relief_m']<=.025 and d['relief_m']<d['reveal_m']<=.12
                    and isinstance(d['seed'],int) and 0<=d['seed']<=100000):
                raise ParamError("tower_masonry controls out of reconstructed bounds")
        if self.tower_lantern_detail is not None:
            if (self.kind != "tower" or not self.lantern or
                    self.lantern_profile != "birdcage_dome" or self.tower_profile is None):
                raise ParamError("tower_lantern_detail requires a partitioned birdcage tower")
            d = self.tower_lantern_detail
            keys = {"pane_opacity", "sill_height_m", "dome_rise_m", "cage_uprights",
                    "cage_member_m", "gallery_posts", "gallery_member_m", "finial_radius_m"}
            if not isinstance(d, dict) or set(d) != keys:
                raise ParamError("tower_lantern_detail needs the eight declared detail controls")
            if any(isinstance(v, bool) or not isinstance(v, (float, int)) or not math.isfinite(v)
                   for v in d.values()):
                raise ParamError("tower_lantern_detail controls must be finite numbers")
            if any(not isinstance(d[k], int) or not 6 <= d[k] <= 32
                   for k in ("cage_uprights", "gallery_posts")):
                raise ParamError("lantern member counts must be integers in6..32")
            if not (.02 <= d["pane_opacity"] <= .65 and .04 <= d["sill_height_m"] <= .4
                    and .02 <= d["cage_member_m"] <= .1 and .02 <= d["gallery_member_m"] <= .1
                    and .01 <= d["finial_radius_m"] <= .04):
                raise ParamError("lantern detail controls out of reconstructed bounds")
            r1 = (self.tower_diameter_m if self.tower_diameter_m is not None else self.width_m)/2*self.taper
            cap_total = self.wall_height_m+r1*.7-self.tower_profile["cap_base_m"]
            if not (.3 <= d["dome_rise_m"] < cap_total-.2):
                raise ParamError("dome must leave at least0.2m finial within unchanged maximum")
        if self.tower_openings is not None:
            if self.kind != "tower":
                raise ParamError("tower_openings needs kind tower")
            if not isinstance(self.tower_openings, list) or len(self.tower_openings) > 24:
                raise ParamError("tower_openings must be a list of at most 24 windows")
            radius = (self.tower_diameter_m if self.tower_diameter_m is not None else self.width_m) / 2
            for o in self.tower_openings:
                if not isinstance(o, dict) or set(o)-{"offset_m"} != {"facet", "width_m", "z0_fraction", "z1_fraction"}:
                    raise ParamError("tower aperture needs facet/width_m/z0_fraction/z1_fraction")
                if isinstance(o["facet"], bool) or not isinstance(o["facet"], int) or not 0 <= o["facet"] < 12:
                    raise ParamError("tower aperture facet must be an integer 0..11")
                if any(isinstance(o[k], bool) or not isinstance(o[k], (int, float)) or not math.isfinite(o[k])
                       for k in ("width_m", "z0_fraction", "z1_fraction")) or ("offset_m" in o and (isinstance(o["offset_m"],bool) or not isinstance(o["offset_m"],(float,int)) or not math.isfinite(o["offset_m"]))):
                    raise ParamError("tower aperture dimensions must be finite numbers")
                if not .05 <= o["z0_fraction"] < o["z1_fraction"] <= .97 or o["width_m"] < .12:
                    raise ParamError("tower aperture fractions/width outside supported range")
                # Existing window sill horns/casings extend 0.12 m on each side.
                # Keep every emitted piece on its chosen tapered shaft facet.
                shaft = self.tower_shaft_height_m
                if ((o["z1_fraction"]-o["z0_fraction"])*shaft < .30
                        or o["z1_fraction"]*shaft+.15 >= shaft):
                    raise ParamError("tower aperture height/trim do not fit the shaft")
                top_radius = radius * (1-(1-self.taper)*(o["z1_fraction"]+.15/shaft))
                padding = .025 if self.tower_masonry is not None else .12
                if o["width_m"]+2*padding+2*abs(o.get("offset_m",0)) > 2*top_radius*math.sin(math.pi/12):
                    raise ParamError("tower aperture and trim exceed shaft facet")
            for i, a in enumerate(self.tower_openings):
                for b in self.tower_openings[i+1:]:
                    if a["facet"] == b["facet"] and not (
                            a["z1_fraction"]+.03 <= b["z0_fraction"] or
                            b["z1_fraction"]+.03 <= a["z0_fraction"]):
                        raise ParamError("tower apertures overlap on one facet")
        offsets = (self.footprint_min_u_m, self.footprint_min_v_m)
        if any(isinstance(v, bool) or not isinstance(v, (int, float)) or
               not math.isfinite(v) for v in offsets):
            raise ParamError("footprint offsets must be finite numbers")
        if self.tower_diameter_m is not None:
            diameter = self.tower_diameter_m
            if (isinstance(diameter, bool) or not isinstance(diameter, (int, float))
                    or not math.isfinite(diameter) or diameter <= 0):
                raise ParamError("tower_diameter_m must be a positive finite number")
            if self.kind != "tower":
                raise ParamError("tower_diameter_m is only valid on a tower")
            if (abs(diameter - self.width_m) > 1e-6 or
                    abs(diameter - self.depth_m) > 1e-6):
                raise ParamError("tower_diameter_m must match both physical footprint spans")
        elif any(abs(v) > 1e-6 for v in offsets):
            raise ParamError("offset polygon bounds require explicit tower_diameter_m")
        if self.lantern_profile not in LANTERN_PROFILES:
            raise ParamError(
                f"lantern_profile {self.lantern_profile!r} not in {LANTERN_PROFILES}")
        if self.lantern_profile != "legacy" and (
                self.kind != "tower" or not self.lantern):
            raise ParamError("lantern_profile needs kind tower and lantern true")
        if self.face_openings is not None:
            if self.kind not in ("quarters", "barracks") or self.overhang_m:
                raise ParamError("face_openings currently supports unjettied quarters/barracks")
            if not isinstance(self.face_openings, list) or len(self.face_openings) > 128:
                raise ParamError("face_openings must be a list of at most 128 rectangles")
            for o in self.face_openings:
                if not isinstance(o, dict) or set(o) != {"face", "kind", "u0", "u1", "z0", "z1"}:
                    raise ParamError("each face_openings rectangle needs face/kind/u0/u1/z0/z1")
                if o["face"] not in ("front", "back", "left", "right"):
                    raise ParamError("face_openings face must be front/back/left/right")
                if o["kind"] not in ("window", "door"):
                    raise ParamError("face_openings kind must be window/door")
                if any(isinstance(o[k], bool) or not isinstance(o[k], (int, float))
                       or not math.isfinite(o[k]) for k in ("u0", "u1", "z0", "z1")):
                    raise ParamError("face_openings dimensions must be finite numbers")
                span = self.width_m if o["face"] in ("front", "back") else self.depth_m
                if not (0 <= o["u0"] < o["u1"] <= span
                        and 0 <= o["z0"] < o["z1"] <= self.wall_height_m):
                    raise ParamError("face_openings rectangle must lie within its wall")
            for i, a in enumerate(self.face_openings):
                for b in self.face_openings[i+1:]:
                    if a["face"] != b["face"] or a["z0"] >= b["z1"] or b["z0"] >= a["z1"]:
                        continue
                    if max(b["u0"]-a["u1"], a["u0"]-b["u1"]) < 0.15-1e-9:
                        raise ParamError("face_openings must leave at least 0.15 m between openings")
        if (not isinstance(self.gallery_storeys, int) or isinstance(self.gallery_storeys, bool)
                or self.gallery_storeys not in (1, 2)):
            raise ParamError("gallery_storeys must be the whole number 1 or 2")
        if self.gallery_storeys == 2:
            if not self.gallery or self.kind not in ("quarters", "barracks"):
                raise ParamError("a double gallery requires gallery=true on quarters or barracks")
            if self.stories != 2:
                raise ParamError("a double gallery requires a two-storey range")
        if self.gallery_stair_side not in ("none", "left", "right"):
            raise ParamError("gallery_stair_side must be none, left or right")
        if self.gallery_stair_side != "none" and not (self.gallery and self.gallery_storeys == 2):
            raise ParamError("outside gallery stairs require a double gallery")
        if not isinstance(self.construction_site, bool):
            raise ParamError("construction_site must be a boolean")
        if self.construction_site and not (
                self.kind == "magazine" and self.construction == "brick"
                and self.roof_type == "none" and self.stories == 1
                and self.chimneys == 0 and not self.gallery and not self.cupola
                and min(self.width_m, self.depth_m) >= 6):
            raise ParamError("construction_site requires a roofless one-storey brick magazine "
                             "at least 6 m wide/deep, without stacks, gallery or cupola")
        if not isinstance(self.cupola, bool):
            raise ParamError("cupola is a yes or no, not a count or a size")
        if self.cupola_construction not in CUPOLA_CONSTRUCTIONS:
            raise ParamError(f"cupola_construction '{self.cupola_construction}' not in "
                             f"{CUPOLA_CONSTRUCTIONS}")
        if self.cupola_height_m is not None:
            h = self.cupola_height_m
            if isinstance(h, bool) or not isinstance(h, (int, float)) or not math.isfinite(h):
                raise ParamError("cupola_height_m must be a finite number of metres")
            if not 0.6 <= h <= 4.0:
                raise ParamError("cupola_height_m outside 0.6-4 m")
        if not isinstance(self.cupola_ports, bool):
            raise ParamError("cupola_ports is a yes or no")
        if not self.cupola and (self.cupola_construction != "boarded"
                                or self.cupola_height_m is not None
                                or self.cupola_ports):
            raise ParamError("cupola_construction / cupola_height_m describe a cupola; "
                             "this record builds none")
        if self.cupola:
            # Only the combination that is actually built. A cupola on anything but a
            # blockhouse's pyramid cap, or over a record that also counts a stack,
            # would be geometry this module does not draw — and the stack case is
            # worse than unsupported: `_chimneys` stands its single stack at exactly
            # the centre of the plan, which is where the cupola stands.
            if self.kind != "blockhouse":
                raise ParamError(f"a cupola is built on a blockhouse, not on a "
                                 f"'{self.kind}'")
            if self.roof_type != "pyramid":
                raise ParamError(f"the cupola is seated into a pyramid cap; this "
                                 f"record's roof is '{self.roof_type}'")
            if self.chimneys:
                raise ParamError(f"a cupola and this archetype's {self.chimneys} "
                                 f"stack(s) both stand on the centre of the plan; a "
                                 f"record cannot ask for both")
            sizes = {"CUPOLA_SIDE_M": CUPOLA_SIDE_M, "CUPOLA_HEIGHT_M": CUPOLA_HEIGHT_M,
                     "CUPOLA_EAVE_M": CUPOLA_EAVE_M, "CUPOLA_SEAT_M": CUPOLA_SEAT_M,
                     "CUPOLA_CAP_PITCH_DEG": CUPOLA_CAP_PITCH_DEG}
            for key, value in sizes.items():
                if (isinstance(value, bool) or not isinstance(value, (int, float))
                        or not math.isfinite(value)):
                    raise ParamError(f"{key} must be a finite number")
            if not 1.0 <= CUPOLA_SIDE_M <= 3.0:
                raise ParamError("CUPOLA_SIDE_M outside the 1-3 m a little square "
                                 "cupola can reconstructed-ly be")
            if not 0.6 <= CUPOLA_HEIGHT_M <= 4.0:
                raise ParamError("CUPOLA_HEIGHT_M outside 0.6-4 m")
            if not 0.0 <= CUPOLA_EAVE_M <= 0.6:
                raise ParamError("CUPOLA_EAVE_M outside 0-0.6 m")
            if not 8.0 <= CUPOLA_CAP_PITCH_DEG <= 60.0:
                raise ParamError("CUPOLA_CAP_PITCH_DEG outside 8-60 deg")
            if not 0.02 <= CUPOLA_SEAT_M <= 0.6:
                raise ParamError("CUPOLA_SEAT_M outside 0.02-0.6 m — the body has to "
                                 "be sunk into the roof, and not through it")
            if (CUPOLA_SIDE_M + 2 * CUPOLA_EAVE_M
                    >= min(self.width_m, self.depth_m) / 2.0):
                raise ParamError(f"a {CUPOLA_SIDE_M} m cupola and its eaves take more "
                                 f"than half the short span of a {self.width_m} x "
                                 f"{self.depth_m} m roof; that is not a cupola")
        if self.kind not in KINDS:
            raise ParamError(f"kind '{self.kind}' not in {KINDS}")
        if not 0.5 <= self.width_m <= 120.0:
            raise ParamError(f"width_m {self.width_m} outside 0.5-120 m")
        if not 0.5 <= self.depth_m <= 120.0:
            raise ParamError(f"depth_m {self.depth_m} outside 0.5-120 m")
        if self.construction not in CONSTRUCTIONS:
            raise ParamError(f"construction '{self.construction}' not in {CONSTRUCTIONS}")
        if self.paint not in PAINTS:
            raise ParamError(f"paint '{self.paint}' not in {PAINTS}")
        if self.roof_type not in ROOF_TYPES:
            raise ParamError(f"roof_type '{self.roof_type}' not in {ROOF_TYPES}")
        if self.roof_type == "barrel_vault":
            if (self.kind != "magazine" or self.stories != 1 or self.chimneys or
                    self.gallery or self.cupola or self.loopholes or self.lantern):
                raise ParamError("barrel_vault is a one-storey magazine without roof fittings")
            h = self.barrel_rise_m
            a = self.width_m / 2.0
            if (isinstance(h, bool) or not isinstance(h, (int, float)) or
                    not math.isfinite(h) or not 0.0 < h < a):
                raise ParamError("barrel_rise_m must be finite, positive and below half the width")
            radius = (a * a + h * h) / (2.0 * h)
            if not math.isfinite(radius) or radius <= a + BARREL_EAVE_M:
                raise ParamError("barrel rise leaves no real same-circle 0.30 m side eave")
        elif self.barrel_rise_m is not None:
            raise ParamError("barrel_rise_m requires roof_type barrel_vault")
        for k, v in self.confidence.items():
            if v not in CONFIDENCE_VALUE:
                raise ParamError(f"confidence['{k}'] = '{v}' is not a confidence level")
        if not isinstance(self.chimneys, int) or isinstance(self.chimneys, bool):
            raise ParamError(f"chimneys {self.chimneys!r} is not a whole number — a record "
                             f"states a count, not whether there was one")
        if not 0 <= self.chimneys <= 6:
            raise ParamError(f"chimneys {self.chimneys} outside 0..6")

        if self.kind == "parade":
            if self.roof_type != "none":
                raise ParamError("a parade ground has no roof; set roof_type to 'none'")
            if self.chimneys:
                raise ParamError("a parade ground has no chimney")
            return
        if self.kind == "root_house":
            if not 0.8 <= self.wall_height_m <= 3.0:
                raise ParamError(f"wall_height_m {self.wall_height_m} outside 0.8-3 m for a "
                                 f"root house — it is a banked cellar, not a shed")
            return
        if self.kind == "tower":
            if not 4.0 <= self.wall_height_m <= 40.0:
                raise ParamError(f"wall_height_m {self.wall_height_m} outside 4-40 m for a "
                                 f"tower")
            if abs(self.width_m - self.depth_m) > 0.51:
                raise ParamError(f"a round tower's footprint must be square in plan; "
                                 f"{self.width_m} x {self.depth_m} is not")
            return
        if self.kind == "flagstaff":
            # Andreas puts the staff at "some fifty feet high" — 15.24 m. The band is
            # wide enough to hold any garrison staff anyone might later attest and
            # narrow enough that a typo cannot stand a mast over the town.
            if not 6.0 <= self.wall_height_m <= 25.0:
                raise ParamError(f"wall_height_m {self.wall_height_m} outside 6-25 m for a "
                                 f"flagstaff")
            if abs(self.width_m - self.depth_m) > 0.26:
                raise ParamError(f"a flagstaff's footprint is the square of ground it "
                                 f"stands on and must be square in plan; "
                                 f"{self.width_m} x {self.depth_m} is not")
            if self.chimneys:
                raise ParamError("a flagstaff has no chimney")
            return

        if self.stories not in (1, 2, 3):
            raise ParamError(f"stories {self.stories} not in 1..3 — nothing at this post "
                             f"stood higher")
        if not 1.8 <= self.wall_height_m <= 12.0:
            raise ParamError(f"wall_height_m {self.wall_height_m} outside 1.8-12 m")
        if self.stories == 1 and self.wall_height_m > 4.2:
            raise ParamError(f"wall_height_m {self.wall_height_m} is two storeys' worth of "
                             f"wall on a one-storey record; set stories or the height")
        if self.roof_type not in ("flat", "none", "barrel_vault") and not 8.0 <= self.roof_pitch_deg <= 60.0:
            raise ParamError(f"roof_pitch_deg {self.roof_pitch_deg} outside 8-60 deg")
        if self.loopholes and self.kind != "blockhouse":
            raise ParamError(f"loopholes on a '{self.kind}' would be a claim about how this "
                             f"post was meant to be fought; no source here makes it")
        if self.kind == "blockhouse":
            if not 0.0 <= self.upper_overhang_m <= 1.2:
                raise ParamError(f"upper_overhang_m {self.upper_overhang_m} outside 0-1.2 m")
            if self.overhang_m > min(self.width_m, self.depth_m) / 4.0:
                raise ParamError(f"a {self.upper_overhang_m} m jetty on a {self.width_m} x "
                                 f"{self.depth_m} blockhouse overhangs a quarter of its plan")
        if self.gallery and self.depth_m < 3.0:
            raise ParamError(f"a gallery in front of a {self.depth_m} m deep building leaves "
                             f"no building behind it")


def period_brick_of(value, construction: str, chimneys: int) -> dict | None:
    """T-3387: a record's `period_brick` ({"walls"?, "stacks"?}: K03 period recipe ids,
    data/components/prairie_1904/k03_face_brick.json) resolved to what the builder lays: the
    panel, its colour factor and roughness shift, its tile and its two web maps (repo-relative)."""
    if value is None:
        return None
    if not isinstance(value, dict) or not value or set(value) - {"walls", "stacks"}:
        raise ParamError(f"period_brick {value!r}: a map of `walls` and/or `stacks` to a recipe id")
    if "walls" in value and construction != "brick":
        raise ParamError(f"period_brick.walls on a {construction} building, which lays no brick wall")
    if "stacks" in value and not chimneys:
        raise ParamError("period_brick.stacks on a building with no chimneys")
    from archetypes import k03_brick
    out = {}
    for part, rid in sorted(value.items()):
        try:
            r = k03_brick.recipe(rid, "period")
        except ValueError as e:
            raise ParamError(f"period_brick.{part}: {e}") from e
        fab = f"k03:{r['panel']}"
        rel = lambda q: q.relative_to(k03_brick.ROOT).as_posix()  # noqa: E731
        out[part] = {"recipe": rid, "panel": r["panel"], "tone": list(r["tone"]),
                     "roughness_delta": r["roughness_delta"],
                     "tile_m": list(k03_brick.TILES[fab]),
                     "basecolor": rel(k03_brick.IMAGES[fab]["basecolor"]),
                     "normal": rel(k03_brick.IMAGES[fab]["normal"])}
    return out


# T-4099. NOTHING TOO LOW TO STAND IN. The owner answered on 2026-12-08: "nothing too
# low to stand in should be possible all buildings should be able to be walked into".
# A storey a visitor walks is at least 2.5 m floor to floor (2.2 m clear under a 0.3 m
# floor, the interior contract's figure in docs/INTERIORS.md), so a record whose eave
# cannot carry its storeys at that is drawn with the eave that can. Stated values stay
# in the record; this is the drawing's floor under them, applied before validation.
STANDING_STOREY_M = 2.5


def _standing(p: "FortStructureParams") -> None:
    """A garrison building of more than one storey stands 2.5 m a storey. A blockhouse,
    a magazine and a one-storey range are left as drawn: the interior reads them."""
    if p.stories >= 2 and p.kind in ("quarters", "barracks", "store", "guard", "sutler"):
        p.wall_height_m = max(p.wall_height_m, STANDING_STOREY_M * int(p.stories))
    # T-4108: a root house's bank stands over a room a visitor stands in (2.2 m clear
    # under 0.3 m of plank and earth)
    if p.kind == "root_house":
        p.wall_height_m = max(p.wall_height_m, STANDING_STOREY_M)


# T-4108. THE LIGHTHOUSE AND THE ROOT HOUSES, WALKED INTO. Every building should be able
# to be walked into (owner, 2026-12-08). A root house is a cellar banked over with earth
# and entered by a plank door in its end: the end is drawn as a stood-up face of planks
# and earth holding the door, 1.90 m clear, and the bank over a room inside its slopes.
# The 1832 lighthouse is a stone tower a keeper climbed every night: it is drawn with a
# door at its foot, 0.62 m by 1.92 m clear, on the facet nearest the record's front, and
# its room is the square inside its wall. The wall's thickness and the door's facet and
# size are reconstructions; no source reached gives either building's door or inside.
WALKED_DOOR_HEAD_M = 2.0
TOWER_WALL_M = 0.45
TOWER_DOOR_FACET = 2
TOWER_DOOR_HALF_M = 0.31


def walked_entrance(p: "FortStructureParams"):
    """The room a visitor stands in and the door it is entered by, of a root house or the
    walked tower: ((x0, y0, x1, y1), (u0, u1, z0, z1)), the door on the room's front face
    y = y1, in the record's frame. None for any other building."""
    if p.kind == "root_house":
        inset = min(p.width_m, p.depth_m) * 0.22
        xm = p.width_m / 2.0
        return (inset, 0.0, p.width_m - inset, p.depth_m), (xm - 0.42, xm + 0.42, 0.02, 1.92)
    if p.kind == "tower" and p.tower_openings is not None and p.tower_masonry is not None:
        r0 = (p.tower_diameter_m if p.tower_diameter_m is not None else p.width_m) / 2.0
        cx, cy = p.footprint_min_u_m + p.width_m / 2.0, p.footprint_min_v_m + p.width_m / 2.0
        half = round((r0 * math.cos(math.pi / 12) - TOWER_WALL_M) / math.sqrt(2), 3)
        return ((cx - half, cy - half, cx + half, cy + half),
                (cx - TOWER_DOOR_HALF_M, cx + TOWER_DOOR_HALF_M, 0.08, WALKED_DOOR_HEAD_M))
    return None

def from_phase(phase: dict, record: dict | None = None) -> FortStructureParams:
    """Resolve one structure phase into generator parameters.

    Reads only the attested `value` of each form attribute plus its confidence.
    Footprint dimensions come from the phase footprint polygon's bounding box —
    the polygon is authoritative, width and depth are derived.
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

    # GLB-CONTRACT pins the coordinate origin, not necessarily the bbox corner.
    # Existing builders assume min=0; only an explicitly dimensioned tower
    # resolves polygon offsets and actually uses them to preserve its centre.
    min_u, min_v = min(xs), min(ys)
    diameter = val("tower_diameter_m", None)
    if (abs(min_u) > 1e-6 or abs(min_v) > 1e-6) and not (
            str(val("kind", "quarters")) == "tower" and diameter is not None):
        raise ParamError(
            f"footprint polygon starts at ({min_u}, {min_v}), not the origin. "
            f"Only an explicit tower_diameter_m resolves this offset; other "
            f"builders require a zero-min polygon.")

    confidences = {a: conf(a) for a in form}
    confidences["footprint"] = phase.get("footprint", {}).get("confidence", "reconstructed")

    kind = str(val("kind", "quarters"))
    stories = int(val("stories", 2 if kind == "blockhouse" else 1))

    p = FortStructureParams(
        width_m=round(width, 3),
        depth_m=round(depth, 3),
        kind=kind,
        stories=stories,
        wall_height_m=float(val("wall_height_m", 5.0 if stories == 2 else 2.8)),
        roof_type=str(val("roof_type", "gable")),
        roof_pitch_deg=float(val("roof_pitch_deg", 34.0)),
        barrel_rise_m=val("barrel_rise_m", None),
        construction=str(val("construction", "log")),
        paint=str(val("paint", "unpainted")),
        chimneys=int(val("chimneys", 0)),
        gallery=bool(val("gallery", False)),
        gallery_storeys=val("gallery_storeys", 1),
        gallery_stair_side=val("gallery_stair_side", "none"),
        construction_site=val("construction_site", False),
        face_openings=val("face_openings", None),
        loopholes=bool(val("loopholes", False)),
        cupola=bool(val("cupola", False)),
        cupola_construction=str(val("cupola_construction", "boarded")),
        cupola_height_m=val("cupola_height_m", None),
        cupola_ports=bool(val("cupola_ports", False)),
        upper_overhang_m=float(val("upper_overhang_m", 0.45)),
        sun_dial=bool(val("sun_dial", False)),
        lantern=bool(val("lantern", False)),
        lantern_profile=str(val("lantern_profile", "legacy")),
        tower_diameter_m=diameter,
        footprint_min_u_m=min_u,
        footprint_min_v_m=min_v,
        tower_openings=val("tower_openings", None),
        tower_profile=val("tower_profile", None),
        tower_lantern_detail=val("tower_lantern_detail", None),
        tower_masonry=val("tower_masonry", None),
        period_brick=period_brick_of(val("period_brick", None), str(val("construction", "log")),
                                     int(val("chimneys", 0))),
        confidence=confidences,
    )
    _standing(p)
    p.validate()
    return p


def wall_openings(p: FortStructureParams, face: str) -> list[dict] | None:
    """The explicit rectangles on one wall; None means this wall is unread.

    Both mesh and front-wall reader consume this exact layout. Legacy procedural
    layouts remain unread here rather than being falsely declared empty.
    """
    if p.face_openings is None:
        return None
    return [{k: o[k] for k in ("kind", "u0", "u1", "z0", "z1")}
            for o in p.face_openings if o["face"] == face]


def front_wall(p: FortStructureParams) -> dict | None:
    openings = wall_openings(p, "front")
    if openings is None:
        return None
    return {"u0": 0.0, "u1": p.width_m, "wall_height_m": p.wall_height_m,
            "openings": openings}


def tower_opening_layout(p: FortStructureParams) -> list[dict] | None:
    """The actual tower aperture rectangles, distinct from a flat front wall.

    Existing shaft height is0.86*wall_height_m. Fractions preserve source order
    and move with a future explicitly reconstructed shaft/lantern division.
    """
    if p.tower_openings is None:
        return None
    shaft = p.tower_shaft_height_m
    out = [{"facet": o["facet"], "azimuth_deg": 15+30*o["facet"],
             "u0": o.get("offset_m",0)-o["width_m"]/2, "u1": o.get("offset_m",0)+o["width_m"]/2,
             "z0": shaft*o["z0_fraction"], "z1": shaft*o["z1_fraction"],
             "kind": "window"} for o in p.tower_openings]
    if walked_entrance(p) is not None:
        # T-4108: the keeper's door at the tower's foot
        out.append({"facet": TOWER_DOOR_FACET, "azimuth_deg": 15+30*TOWER_DOOR_FACET,
                    "u0": -TOWER_DOOR_HALF_M, "u1": TOWER_DOOR_HALF_M, "z0": 0.08,
                    "z1": WALKED_DOOR_HEAD_M, "kind": "door"})
    return out
