#!/usr/bin/env python3
"""Generate the bounded, anonymous 60-roof North Division parcel.

The authored recipe fixes an aggregate mix and review layout, not sixty recovered
buildings.  Consequently every generated instance says, in machine-readable and
visitor-facing fields, that its presence, position and footprint are conjectural.

This generator intentionally uses only archetypes already implemented in the
repository.  H1 temporarily resolves through ``frame_dwelling`` while the larger
H2-H3 and I2 forms use generic rectangular ``frame_tavern`` massing; none of those
mappings claims that a boarding house was a tavern or a hall was an inn.
"""

from __future__ import annotations

import argparse
import importlib
import json
import math
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
STRUCTURES = DATA / "structures"
INVENTORY_PATH = DATA / "reconstruction" / "1835_building_inventory.json"
RECIPE_PATH = DATA / "reconstruction" / "1835_north_division_initial_parcel.json"
SOURCE_ID = "owner_chicago_1835_reconstruction_spec_2026"
PHASE_ID = "inferred_1835"
PROGRAMME_PHASE = "phase2_north_division_initial"
PREFIX = "recon_1835_north_"

sys.path.insert(0, str(ROOT / "generators"))
sys.path.insert(0, str(ROOT / "tools"))

# Phase two of the inferred-residents programme adopts some of these anonymous roofs
# as the dwellings and shops of inferred households (docs/ROADMAP.md K1). The link is
# data, not a hand edit: this generator still re-derives every record byte for byte,
# and the occupancy block arrives from the household programme's ledger.
from band_notes import split_notes  # noqa: E402
# The one sampling rule, shared with the block parcel. This generator used to retype
# one width, one depth and one eave per family into Python, so its sixty roofs were
# twenty-four buildings stamped sixty times and seventeen of them stood outside the
# eave band their own note cited (ROADMAP T-V1). The band is now used as the range it
# was authored as.
from family_bands import (dimensions_m, eave_floor, eave_for_ridge,  # noqa: E402
                          eave_limits, families, pitch_deg, storeys, wall_height_m)
from ridge_model import ridge_run_m  # noqa: E402
from roof_form import fronts_gable, note_refusal, roof_kind  # noqa: E402
from house_front import bays_for, plan_for  # noqa: E402
from inferred_occupancy import occupancy  # noqa: E402
# T-1806. The H2 houses here are boarding houses in the lodging model, so their upper
# windows and stovepipes are sized from its beds by the H3's rule (L318, L324).
from boarding_house_beds import (  # noqa: E402
    CAPACITY_WHY, CAPACITY_WHY_H1, size_from_beds, stovepipes_from_beds)
# T-0112. The clapboard stock is dealt HERE, at the end of the parcel, because it is
# the one form value that depends on where a building's neighbours stand — and the
# recipe is the only thing that knows the parcel whole. See tools/siding_stock.py.
from siding_stock import deal_records as deal_siding  # noqa: E402
import fabric_rule_1835  # noqa: E402  (T-1816: the finish says whose house it is)

# WHICH LINE THIS READER'S ANSWER STANDS ON (T-0419, the owner's ruling of
# 2026-09-21). See `plat_corridors.LINES` for the three words and
# `tools/check_corridor_line.py` for the check that every reader declares.
CORRIDOR_LINE = "drawn"
CORRIDOR_LINE_WHY = (
    "the sixty North Division roofs are placed against the streets as drawn, the ones their block "
    "grid is offset from"
)

OCCUPANCY = occupancy()
FAMILIES = families()


def spec_for(family: str) -> dict:
    spec = FAMILIES.get(family)
    if spec is None or not spec.get("band_ft"):
        raise SystemExit(f"the crosswalk authors no footprint band for family {family}; "
                         f"the North recipe cannot sample it")
    return spec


def load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


INVENTED_NOTE = (
    "INVENTED, NOT DERIVED. This value comes from a typology in the reconstruction "
    "spec — what a building of this kind was ordinarily like — and NOT from evidence "
    "about this particular building, because there is no particular building: the "
    "structure itself is an invention filling a demonstrable need of the town. The "
    "spec is cited because the invention is bounded by it, which is what makes it "
    "defensible rather than arbitrary; the GRADE is the bottom tier because nothing "
    "here is a reading of a source about this thing. "
)


def inferred(value, reason: str):
    # The grade is the BOTTOM tier, not the middle one. This helper is called
    # `inferred` and wrote "derived", which is the whole bug: every roof it raises
    # is an invention, and grading those as reasoned-from-evidence made buildings
    # that never existed render solid while the documented Exchange Coffee House
    # rendered as a dithered ghost beside them.
    return {"value": value, "confidence": "reconstructed", "sources": [SOURCE_ID],
            "note": INVENTED_NOTE + reason}


def archetype_for(family: str) -> str:
    if family == "D1":
        return "log_dwelling"
    if family.startswith("D") and family != "D2" or family == "H1":
        return "frame_dwelling"
    if family.startswith("C"):
        return "frame_storefront"
    if family.startswith("T") or family.startswith("I") or family in ("H2", "H3"):
        return "frame_tavern"
    return "outbuilding"


FUNCTIONS = {
    "D1": "older_log_dwelling", "D2": "rough_plank_dwelling_or_shanty",
    "D3": "one_room_frame_cottage", "D4": "two_room_frame_cottage",
    "D5": "deep_plan_frame_cottage", "D6": "one_and_a_half_story_frame_cottage",
    "D7": "small_two_story_frame_house", "H1": "small_boarding_house",
    "H2": "medium_boarding_house", "H3": "large_boarding_house",
    "C1": "small_shop_or_office", "C2": "store_residence",
    "C3": "narrow_two_story_store", "C4": "wide_two_story_store_or_mixed_block",
    "T1": "small_inn_or_tavern", "W1": "blacksmith_shop",
    "W2": "carpenter_or_joiner_shop", "W3": "cooper_wagon_or_wheelwright_shop",
    "W5": "large_workshop",
    "F1": "freight_or_storage_shed", "I2": "schoolhouse_or_meeting_hall",
    "A1": "stable", "A2": "barn_or_carriage_shed", "A3": "privy",
    "A4": "woodshed_or_storage_shed", "A5": "small_utility_building",
}

# The prose the record's human-facing `name` has always used. Split from FUNCTIONS
# by T-1311, which closed the `function` vocabulary: the value is now a term from
# `data/structures.schema.json`, and a term is not a phrase to put in front of a
# visitor. Both tables are keyed by the same band, and this one keeps the names
# these records already carry - migrating a vocabulary is not licence to rename
# 44 buildings.
LABELS = {
    "D1": "older log dwelling",
    "D2": "rough plank dwelling or shanty",
    "D3": "one-room frame cottage",
    "D4": "two-room frame cottage",
    "D5": "deep-plan frame cottage",
    "D6": "one-and-a-half-story frame cottage",
    "D7": "small two-story frame house",
    "H1": "small boarding house",
    "H2": "medium boarding house",
    "H3": "large boarding house",
    "C1": "small shop or office",
    "C2": "store-residence",
    "C3": "narrow two-story store",
    "C4": "wide two-story store or mixed block",
    "T1": "small inn or tavern",
    "W1": "blacksmith shop",
    "W2": "carpenter or joiner shop",
    "W3": "cooper, wagon, or wheelwright shop",
    "W5": "large workshop",
    "F1": "freight or storage shed",
    "I2": "schoolhouse or meeting hall",
    "A1": "stable",
    "A2": "barn or carriage shed",
    "A3": "privy",
    "A4": "woodshed or storage shed",
    "A5": "small utility building",
}


def finish_for(seq: int) -> tuple[str, str]:
    # A deterministic sequence weighted toward unpainted material.  ``finish_key``
    # is the inventory vocabulary; the second value is the current archetypes'.
    keys = ("fresh_timber", "weathered_timber", "fresh_timber", "whitewash",
            "weathered_timber", "red_oxide", "ochre", "mixed_patch")
    key = keys[(seq * 5) % len(keys)]
    paint = {"whitewash": "whitewash", "red_oxide": "red"}.get(key, "unpainted")
    return key, paint


def band_note(family: str) -> str:
    """The sentence that defends every invented form value, and it is a source claim.

    Kept in one place because K33 restricts where it may be attached, and a claim that
    is authored in one file and audited in another drifts. See tools/band_notes.py.
    """
    return (f"Type-level choice within the {family} band in the supplied reconstruction "
            "specification; it is not evidence for this anonymous North Division instance.")


def door_kind(family: str) -> str:
    """Which door the family's building carries — asked before the eave is sampled.

    The eave floor depends on it: a wagon door needs a metre more wall than a man
    door, and asking for the floor without naming the door is how a band gets sampled
    below what the archetype can build.
    """
    # F1 IS THE FREIGHT SHED AND ITS DOOR IS `cargo`, NOT `wagon` (T-1662). The
    # crosswalk's required variant for the family is `freight_shed_low` — "wide
    # doors; low openings" — and a wagon door is neither low nor plural. It also
    # put the family's eave FLOOR at 3.08 m, 32 mm above the bottom of the 10-13 ft
    # band the same crosswalk authors, so no F1 roof here could be dealt the low end
    # of its own band. `cargo` is 2.20 x 2.35 m and takes the floor to 2.43 m.
    if family == "F1":
        return "cargo"
    # W3 (T-1205) is the cooper's, wagon-maker's or wheelwright's shop, and a wagon
    # goes in and out of it whole: the block parcel has always given it this door.
    if family in ("W1", "W2", "W3", "W5", "A2"):
        return "wagon"
    return "stable" if family == "A1" else "man"


def chimneys_for(family: str) -> int:
    """WHETHER THE FAMILY HAS A FIRE IN IT, and only W1 does (T-1680).

    W1's required variant in the crosswalk is `blacksmith_forge` — *"wide work door;
    forge chimney; soot; detached"* — and `outbuilding` could not draw the second of
    those until T-1680 gave it the town's own `chimneys` count. The rest of the
    outbuilding tail is stables, sheds, cribs and cottages with no fire in them.

    W2 and W3 are deliberately absent: their variants ask for daylight and double
    doors, and a joiner's shop with a flue would be claiming a forge nobody put in it.

    Authored only where it is more than zero, so no shed is rewritten to say it has
    no chimney.
    """
    return 1 if family == "W1" else 0


def door_bays_for(family: str) -> int:
    """HOW MANY of that doorway the family's loading side carries (T-1662).

    One everywhere but F1. The freight shed's crosswalk variant is
    `freight_shed_low` — "wide doors; low openings" — and the plural is the point:
    goods came off a wagon bed or a boat at more than one place along a shed eleven
    metres long, which is what the family's own evidence note means by "cargo
    openings". Two is what F1's footprint band carries with a real pier between them
    and at each corner; the archetype refuses a third rather than thin the wall, and
    refuses two on a front too short for them.

    Authored only when it is more than one, so that the 130-odd outbuildings that
    have always had a single door are not rewritten to say so.
    """
    return 2 if family == "F1" else 1


def form_for(family: str, spec: dict, key: str, seq: int, paint: str,
             archetype: str, width: float, depth: float) -> dict:
    """The family's form values, with the band citation restricted to what it can cite.

    `_form_body` authors every value exactly as it always has, with the citation
    attached to all of them; `split_notes` (ROADMAP K33) then strips that citation from
    the values whose family authors nothing for it to point at, and says instead what
    the value actually is — the reconstruction generator's type default. `note_refusal`
    (T-0179) then adds, on the families whose roof line offers a SHED this town does not
    build, the measured reason it does not — because a refusal that lives only in a
    Python tuple is a refusal no visitor can read.
    """
    return note_refusal(
        split_notes(_form_body(family, spec, key, seq, paint, archetype, width, depth),
                    family, band_note(family)),
        family, width, depth)


# WHICH ROOF A FAMILY GETS is `tools/roof_form.py`'s answer and no longer this file's
# (T-0179). It was decided here and in four other parcels, as the same literal written
# five times, and the five had already drifted: three named A5 among the shed families
# and two did not, which is why one A5 stands on a gable beside three A5 sheds. The rule
# now has one home, and `tools/measure_ridge_reach.py` tests it against the ridge band
# every family authors, so a family cannot be dealt a form its own bands cannot carry.


def _pitch_default(family: str) -> float:
    """The generator's own type value, which is what a family authoring no band gets."""
    if family == "D1":
        return 35.0
    if family.startswith("D") and family != "D2" or family == "H1":
        return 42.0 if family in ("D6", "H1") else 38.0
    if family.startswith("C"):
        return 33.0
    if family.startswith("T") or family.startswith("I") or family in ("H2", "H3"):
        return 38.0
    return 18.0 if roof_kind(family)[0] == "shed" else 32.0


def _form_body(family: str, spec: dict, key: str, seq: int, paint: str,
               archetype: str, width: float, depth: float) -> dict:
    why = band_note(family)
    frame = "balloon_frame" if seq % 2 else "braced_frame"
    # The eave is drawn from the family's authored band, on the same stable key as the
    # footprint, instead of the single retyped figure that used to stand for the whole
    # family — which is what put seventeen of these sixty roofs outside the band their
    # own note cites. Sampling adds variety, not knowledge: every value still grades at
    # the bottom tier, and the note still says the band is a typology and not evidence
    # about this building.
    #
    # ...and it is then HELD inside the part of that band the family's ridge band can
    # actually be reached from (T-0148). Drawing the eave free and asking the pitch
    # alone to land the ridge is what left three A1 stables and an A4 shed here outside
    # a ridge band that is reachable at an eave their own family also authors — the
    # sampler was constraining one of its two free claims and making the other carry
    # the choice.
    roof_type, gable_front = roof_kind(family)
    run = ridge_run_m(archetype, roof_type, width, depth, gable_front)
    floor = eave_floor(family, door_kind(family))
    # THE STORES AND THE TAVERN ARE BOUNDED BY THEIR ARCHETYPE AT THEIR STOREY COUNT
    # (T-1205), as the block parcel's are (T-0142). This parcel had no C or T roof until
    # the Kinzie Street trade deal, so the dwelling-era rule here never had to ask: C3
    # and C4 author two storeys and `frame_storefront` will not carry a two-storey eave
    # under its floor or over its ceiling. Asked of C and T only, so no roof this recipe
    # already builds is redrawn.
    levels, loft = storeys(spec["levels"], key)
    if family.startswith("T"):
        levels = 2
    ceiling = None
    if family[0] in "CT":
        arch_lo, ceiling = eave_limits(archetype, levels)
        floor = max(floor, arch_lo)
    wall = eave_for_ridge(wall_height_m(family, spec["eave_ft"], key, floor, ceiling),
                          family, spec["eave_ft"], spec.get("roof"),
                          spec.get("ridge_ft"), run, _pitch_default(family), key, floor,
                          ceiling)

    # THE PITCH, T-0145. The eave moved onto its band in the pass before this one and
    # the pitch was deliberately left behind, because a pitch is not a dimension that
    # stands on its own: it and the footprint together make the RIDGE, and the crosswalk
    # authors a band for that too. So the sampler is asked for a pitch inside the
    # family's `N:12-M:12` band that also lands the ridge inside the family's `ridge_ft`
    # — which needs the run the roof climbs, and that is the archetype's, not the
    # family's, so `ridge_model` is asked for it. A family whose roof line names no
    # pitch keeps the type default it always had, and `band_notes` already makes its
    # note say that is what it is.
    def pitch() -> float:
        return pitch_deg(family, spec.get("roof"), key, _pitch_default(family),
                         eave_m=wall, run_m=run, ridge_ft=spec.get("ridge_ft"))

    if family == "D1":
        return {
            "stories": inferred(1, why), "wall_height_m": inferred(wall, why),
            "roof_type": inferred("gable", why), "roof_pitch_deg": inferred(pitch(), why),
            "construction": inferred("log", why), "loft": inferred(True, why),
            "chimneys": inferred(1, why),
        }

    if family.startswith("D") and family != "D2" or family == "H1":
        stories = 1.5 if family in ("D6", "H1") else (
            2 if family in ("D7", "H2", "H3") else 1)
        # WHICH HOUSES STAND BEHIND A CENTRE HALL is `tools/house_front.py`'s
        # answer and no longer this file's (T-1686) — additive, so this parcel's
        # own default stands for every family whose crosswalk entry says nothing.
        plan = plan_for(family, "centre_passage" if family in ("D7", "H2", "H3") else (
            "single_pen" if family == "D3" else "hall_parlour"))
        return {
            "stories": inferred(stories, why), "wall_height_m": inferred(wall, why),
            "roof_type": inferred("gable", why), "roof_pitch_deg": inferred(pitch(), why),
            "construction": inferred(frame, why), "plan": inferred(plan, why),
            "bays": inferred(bays_for(family, 5 if family in ("D7", "H2", "H3")
                                      else 3), why),
            "chimneys": inferred(2 if family.startswith("H") else 1, why),
            "paint": inferred(paint, why),
            # T-1807. The H1 houses are small boarding houses in the lodging model, so
            # their stovepipes are sized from its beds by the H3's ratio (L318, L325).
            **({"stovepipes": inferred(stovepipes_from_beds(key)[1],
                                       CAPACITY_WHY_H1)}
               if family == "H1" else {}),
        }

    if family.startswith("C"):
        # THE STOREY, THE GABLE AND THE LOFT ARE THE FAMILY'S, as the block parcel has
        # asked them since T-0430 and T-1659; the show windows likewise (T-1667). The
        # retyped `1` storey and front gable stood for every store this parcel ever
        # built, and none stands now — T-1480 refamilied them — so the first stores
        # here since (T-1205) are built on the family's own answers.
        from generate_block_infill import shop_bays, shop_bays_note  # noqa: PLC0415
        body = {
            "stories": inferred(levels, why), "wall_height_m": inferred(wall, why),
            "roof_type": inferred("gable", why),
            "roof_pitch_deg": inferred(pitch(), why),
            "gable_front": inferred(bool(fronts_gable(family)), why),
            "construction": inferred(frame, why),
            "cladding": inferred("clapboard", why), "paint": inferred(paint, why),
            "loft": inferred(loft, why), "chimneys": inferred(1, why),
            "shopfront": inferred(True, why), "goods_door": inferred(True, why),
            "goods_door_side": inferred("end", why),
        }
        bays = shop_bays(family, spec, width)
        if bays is not None:
            body["shopfront_bays"] = inferred(bays, shop_bays_note(family, spec, width, bays))
        return body

    if family.startswith("T") or family.startswith("I") or family in ("H2", "H3"):
        # The I2 school/meeting-hall is a flagged generic block until a dedicated
        # institutional archetype exists; the function and research note stay I2.
        body = {
            "stories": inferred(1 if family == "I2" else 2, why),
            "wall_height_m": inferred(wall, why),
            "roof_type": inferred("gable", why), "roof_pitch_deg": inferred(pitch(), why),
            "construction": inferred("braced_frame", why), "paint": inferred(paint, why),
            "gallery": inferred(False, why), "chimneys": inferred(1 if family == "I2" else 2, why),
        }
        if family == "H2":
            _, windows, pipes = size_from_beds(key, width)
            body["upper_windows"] = inferred(windows, CAPACITY_WHY)
            body["stovepipes"] = inferred(pipes, CAPACITY_WHY)
        return body

    door = door_kind(family)
    bays = door_bays_for(family)
    construction = "light_frame" if family in ("W2", "A1", "A2") else "plank"
    return {
        "wall_height_m": inferred(wall, why), "roof_type": inferred(roof_type, why),
        "roof_pitch_deg": inferred(pitch(), why),
        "construction": inferred(construction, why), "door": inferred(door, why),
        "door_side": inferred("front", why),
        **({"door_bays": inferred(bays, why)} if bays > 1 else {}),
        **({"chimneys": inferred(chimneys_for(family), why)}
           if chimneys_for(family) else {}),
        # THE LOFT IS THE FAMILY'S TO AUTHOR, not this file's (T-0145). A retyped
        # tuple gave W5 a loft its `levels` never mentions — "1", flat — which is the
        # same retyping fault as the eave, one field over, and the band-claims gate
        # named it on `recon_1835_north_w5_040`. `family_bands.storeys` already reads
        # a loft out of the levels string for every other parcel; it reads it here now.
        "loft": inferred(storeys(spec["levels"], key)[1], why),
        "board_gap_m": inferred(.012, why), "paint": inferred(paint, why),
    }


def footprint_origin(center_e: float, center_n: float, width: float, depth: float,
                     bearing: float) -> tuple[float, float]:
    """Convert the recipe's centre anchor to the GLB contract's (0, 0) corner."""
    theta = math.radians(bearing)
    cos, sin = math.cos(theta), math.sin(theta)
    return (center_e - width * .5 * cos - depth * .5 * sin,
            center_n + width * .5 * sin - depth * .5 * cos)


# Slot 41's authored centre crosses the steep east-fringe ridge: its perimeter
# spans 1.43 m of relief, four times the walker's step tolerance.  The anonymous
# placement has a 25 m review radius, so move its centre 7.1 m to nearby dry,
# coherent ground rather than emit another visible ground layer or bury the walls.
TERRAIN_ADJUSTMENTS = {41: (-5.0, 5.0)}


def make_record(row: list, datum: dict) -> dict:
    seq, suffix, center_e, center_n, family, inventory_class, width_ft, depth_ft, bearing, cluster, yard_group = row
    sid = f"{PREFIX}{suffix}"
    spec = spec_for(family)
    de, dn = TERRAIN_ADJUSTMENTS.get(seq, (0.0, 0.0))
    center_e, center_n = float(center_e) + de, float(center_n) + dn
    # The recipe's `width_ft`/`depth_ft` columns hold ONE rectangle per family — a
    # production-layout figure, not a per-building one — so the parcel stood as
    # twenty-four massings dealt sixty times. The rectangle is now drawn inside the
    # family's authored footprint band on a stable per-record key, by the same rule the
    # block parcel uses. The recipe columns stay as the layout control they always
    # were: `placement_constraints` measures its spacing against them.
    width, depth = dimensions_m(family, spec["band_ft"], sid)
    local_e, local_n = footprint_origin(center_e, center_n, width, depth, float(bearing))
    fabric = fabric_rule_1835.deal(sid, family, archetype_for(family))
    finish_key, paint = fabric["finish_key"], fabric["paint"]
    function = FUNCTIONS[family]
    label = LABELS[family]
    adjusted = (f" Slot {seq} is shifted {math.hypot(de, dn):.1f} m within the recipe's "
                "25 m control radius so its entire perimeter meets one terrain surface."
                if de or dn else "")
    position_note = ("Interpretive placement within the reviewed North Division cluster. "
                     "The recipe coordinate is a production-layout control, not a recovered lot."
                     + adjusted)
    symbolic = (f"Anonymous reconstructed roof in North Division cluster {cluster}; "
                "between the north bank and Michigan Street")
    reconstruction = {
        "status": "inferred_anonymous", "family": family, "district": "north",
        "inventory_class": inventory_class, "programme_phase": PROGRAMME_PHASE,
        "source_id": SOURCE_ID, "sequence": int(seq), "finish_key": finish_key,
        "roof_condition": fabric["roof_condition"], "age_state": fabric["age_state"],
        "fabric_basis": fabric["fabric_basis"],
    }
    if yard_group:
        reconstruction["yard_group"] = yard_group
    if family == "H2":
        reconstruction["capacity"] = size_from_beds(sid, width)[0]
    elif family == "H1":
        reconstruction["capacity"] = stovepipes_from_beds(sid)[0]
    mapping_note = (" H-family boarding-house massing currently uses a generic frame "
                    "dwelling/block archetype." if family.startswith("H") else
                    " I2 currently uses a generic rectangular frame block because no "
                    "institutional generator is implemented." if family == "I2" else "")
    return {
        "id": sid, "name": f"Reconstructed {family} {label} #{seq:03d}",
        "archetype": archetype_for(family),
        "phases": [{
            "id": PHASE_ID,
            "documented_range": {
                "from": "1835-01-01", "to": "1835-12-31", "confidence": "reconstructed",
                "note": "Anonymous count-unit toward the July 1835 programme. No evidence establishes that this particular building existed."
            },
            "position": {
                "utm_e": round(float(datum["origin_utm_e"]) + local_e, 3),
                "utm_n": round(float(datum["origin_utm_n"]) + local_n, 3),
                "rotation_deg": float(bearing), "symbolic_location": symbolic,
                "confidence": "reconstructed", "note": position_note,
                "derivation": {"method": "not_derivable", "reason": "No parcel-by-parcel July 1835 North Division roof register survives in the supplied evidence."}
            },
            "footprint": {
                "polygon": [[0, 0], [width, 0], [width, depth], [0, depth]],
                "confidence": "reconstructed",
                "note": f"A {width:.2f} × {depth:.2f} m rectangle sampled deterministically inside the {family} family's authored footprint band in the reconstruction specification; no individual dimensions are documented."
            },
            "form": fabric_rule_1835.apply_form(
                form_for(family, spec, sid, int(seq), paint, archetype_for(family),
                         width, depth), fabric),
            "change_note": "One of the town's many buildings of July 1835 that no record names. Its kind, size and place are reconstructed; no source tells who built it or used it.",
            "build_note": "Reconstructed anonymous July 1835 North Division infill; a better-evidenced named roof substitutes for a compatible count-unit rather than increasing the 665-roof total."
        }],
        "function": inferred(function, f"Assigned from the {family} family to satisfy the aggregate North Division mix; no occupant or individual use is known."),
        **({"occupants": OCCUPANCY[sid]} if sid in OCCUPANCY else {}),
        "reconstruction": reconstruction,
        "research_note": ("RECONSTRUCTED / GENERATED, NOT AN ATTESTED NAMED BUILDING. "
                          "Aggregate mix follows the supplied specification; exact presence, "
                          "position, footprint, finish and instance-level form are interpretive."
                          + mapping_note),
        "review_required": False,
    }


def world_polygon(record: dict, datum: dict) -> list[tuple[float, float]]:
    phase = record["phases"][0]
    pos, poly = phase["position"], phase["footprint"]["polygon"]
    theta = math.radians(float(pos.get("rotation_deg", 0)))
    cos, sin = math.cos(theta), math.sin(theta)
    e0 = float(pos["utm_e"]) - float(datum["origin_utm_e"])
    n0 = float(pos["utm_n"]) - float(datum["origin_utm_n"])
    return [(e0 + u * cos + v * sin, n0 - u * sin + v * cos) for u, v in poly]


def polygons_overlap(a: list[tuple[float, float]], b: list[tuple[float, float]]) -> bool:
    """Strict convex-polygon SAT; touching edges are permitted."""
    for poly in (a, b):
        for i, p in enumerate(poly):
            q = poly[(i + 1) % len(poly)]
            axis = (-(q[1] - p[1]), q[0] - p[0])
            pa = [x * axis[0] + y * axis[1] for x, y in a]
            pb = [x * axis[0] + y * axis[1] for x, y in b]
            if max(pa) <= min(pb) + .05 or max(pb) <= min(pa) + .05:
                return False
    return True


def validate(records: list[dict], inventory: dict, recipe: dict, datum: dict) -> None:
    expected = recipe["inventory"]
    classes = Counter(r["reconstruction"]["inventory_class"] for r in records)
    families = Counter(r["reconstruction"]["family"] for r in records)
    if len(records) != expected["roof_total"]:
        raise SystemExit(f"North recipe generated {len(records)} roofs, expected {expected['roof_total']}")
    if classes != Counter({"principal_functional": expected["principal_functional"],
                           "ancillary": expected["ancillary"]}):
        raise SystemExit(f"North inventory-class mix drifted: {dict(classes)}")
    if families != Counter(expected["family_totals"]):
        raise SystemExit(f"North family mix drifted: {dict(families)}")
    for family, count in families.items():
        if count > inventory["family_targets"][family]:
            raise SystemExit(f"North {family} count {count} exceeds programme target")

    # Every form must resolve through a currently implemented archetype.
    for record in records:
        module = importlib.import_module(f"archetypes.{record['archetype']}_params")
        module.from_phase(record["phases"][0])

    polygons = [(r["id"], world_polygon(r, datum)) for r in records]
    for i, (sid, poly) in enumerate(polygons):
        for other_sid, other in polygons[:i]:
            if polygons_overlap(poly, other):
                raise SystemExit(f"North recipe collision: {sid} overlaps {other_sid}")

    # No anonymous roof may stand in a platted street (ROADMAP K7 phase two), asked
    # through the module the grid report and the other two generators read, on the
    # FOOTPRINT rather than the centre. It binds nothing today and is wired anyway: the
    # K7 grid covers 19 South and West Division blocks and no North Division block,
    # because the North's street control is what ROADMAP S9 still records as owed. The
    # day that control arrives, this parcel is already inside the rule rather than
    # waiting to be found in the road by a report.
    # T-1726: every drawn street, North Water and the Michigan Street tract included —
    # both are north of the river and neither is in the platted layer.
    from plat_corridors import every_corridor, intrusion  # noqa: PLC0415
    lanes = every_corridor()
    for sid, poly in polygons:
        street, depth = intrusion(poly, lanes)
        if street:
            raise SystemExit(f"{sid} reaches {depth:.1f} m inside the "
                             f"{lanes[street]['name']} corridor")

    # Use the same committed surface the walker uses: every perimeter must be on
    # covered, dry ground and stay within its 0.35 m step-height contract.
    from heightfield import Heightfield  # noqa: PLC0415
    field = Heightfield.load(DATA / "terrain" / "epochs" / "e1834_harbor_cut")
    if field is None:
        raise SystemExit("North recipe cannot validate: committed heightfield is missing")
    for sid, poly in polygons:
        heights = [field.height(e, n) for e, n in poly]
        if not all(field.covers(e, n) for e, n in poly):
            raise SystemExit(f"{sid} falls outside modelled terrain")
        if min(heights) < -.10:
            raise SystemExit(f"{sid} intersects the authoritative water side of the terrain")
        if max(heights) - min(heights) > .35:
            raise SystemExit(f"{sid} spans {max(heights) - min(heights):.2f} m of relief; its walls would not share the walker surface")


def records_from_inputs() -> list[dict]:
    inventory, recipe, datum = load(INVENTORY_PATH), load(RECIPE_PATH), load(DATA / "datum.json")
    records = [make_record(row, datum) for row in recipe["placements"]]
    deal_siding(records)
    validate(records, inventory, recipe, datum)
    return records


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="report missing, changed, or extra North outputs")
    args = parser.parse_args()
    records = records_from_inputs()
    expected = {f"{r['id']}.json" for r in records}
    drift = []
    for record in records:
        path = STRUCTURES / f"{record['id']}.json"
        # T-0609. `land_owner` is the ONE block on these records this recipe does not
        # own: it says which federal or canal tract the roof's position falls in, it is
        # derived from the land-sale register by tools/resolve_land_tracts.py, and that
        # tool's own --check re-derives every one of them on the same gate. So it is
        # carried through a regeneration rather than wiped by it — the same arrangement
        # the block recipe has with `lot_address`, and for the same reason: a generated
        # file may hold a claim a second derivation owns, as long as exactly one gate
        # owns it and nothing hand-edits it.
        if path.exists():
            committed = json.loads(path.read_text(encoding="utf-8"))
            if "land_owner" in committed:
                rebuilt = {}
                for key, value in record.items():
                    rebuilt[key] = value
                    if key == "occupants":
                        rebuilt["land_owner"] = committed["land_owner"]
                if "land_owner" not in rebuilt:
                    rebuilt["land_owner"] = committed["land_owner"]
                record = rebuilt
        text = json.dumps(record, indent=2, ensure_ascii=False) + "\n"
        if args.check:
            if not path.exists():
                drift.append(f"{path.relative_to(ROOT)} is missing")
            elif path.read_text(encoding="utf-8") != text:
                drift.append(f"{path.relative_to(ROOT)} has drifted from the North recipe")
        else:
            path.write_text(text, encoding="utf-8")
    classes = Counter(r["reconstruction"]["inventory_class"] for r in records)
    extras = sorted(p.name for p in STRUCTURES.glob(f"{PREFIX}*.json") if p.name not in expected)
    drift.extend(f"data/structures/{name} is outside the bounded 60-roof parcel" for name in extras)
    if drift:
        print("NORTH INFILL DRIFT")
        for item in drift:
            print(f"  - {item}")
        return 1
    mode = "verified" if args.check else "generated"
    # The mix is READ, not retyped. It was `(45 principal, 15 ancillary)` in the
    # format string, and T-1480 moved a store to a stable — an ancillary roof —
    # so the line would have gone on reporting a split the recipe no longer
    # claims while `validate` gated the real one two functions up.
    print(f"{mode} {len(records)} inferred anonymous North Division records "
          f"({classes['principal_functional']} principal, "
          f"{classes['ancillary']} ancillary)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
