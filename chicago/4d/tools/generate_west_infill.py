#!/usr/bin/env python3
"""Generate the anonymous West Division parcel west of Wolf Point.

The authored recipe (`data/reconstruction/1835_phase2_west_wolf_point_approaches.json`)
fixes an aggregate mix and a review layout, not fifty-five recovered buildings. Every
generated instance therefore says, in machine-readable and visitor-facing fields, that
its presence, position and footprint are conjectural.

**THE WHOLE PARCEL IS EMITTED SINCE T-1444, AND THAT TOO IS THE RECIPE'S OWN
INSTRUCTION.** Its `terrain_and_hydrology_gate` used to block any placement whose
centre lay west of local E -300 m until the modelled surfaces reached the extended box,
because a roof west of the ground would stand on nothing and the ground-contact gate
would have no surface to check it against. T-1416 built that ground: the committed
heightfield now spans E -705..1700 m, and the collision surface, the water mask and the
vegetation sampler are all readings of that same field, so the condition the block was
written against is met and the block is retired rather than waived. The 35 held slots
instantiate on their recipe ids and their recipe families, exactly as the hold promised.

**NOTHING IS HELD HERE ANY MORE, AND THE MECHANISM IS STILL LIVE.** Two of those
thirty-five were held on a different question entirely: they stood inside the platted
corridor of Jefferson Street, and an invented placement has no business in the roadway.
Five were held on that question until T-1490, three of them only because the corporate
boundary's west leg was extrapolated 1,188.8 m across a West Division that already had a
drawn Jefferson in it. T-1545 then re-dealt the last two off the corridor on the frozen
`STREET_ADJUSTMENTS` setback that thirteen other slots of this parcel already stand on,
so both are BUILT and they keep their ids, their families and their dealt sequence
numbers, exactly as the terrain hold kept them. `CORRIDOR_HOLDS` still reads its slots
from the recipe rather than from a number typed here, so the withholding has one count
and re-arms the moment the recipe names a slot again.

The hold's one lasting mark is the dealing order. `seq` deals finish, roof condition,
age state and form, and the twenty roofs built under the hold were dealt 1..20 in
recipe order. Releasing the rest does not redeal them: `dealing_order()` keeps those
twenty first and appends the thirty-five behind them, so nothing already committed,
reviewed and baked moves because its neighbours arrived.

Like its two siblings (`generate_inferred_infill.py`, `generate_north_infill.py`) this
re-derives every record byte for byte under `--check`, which is what makes 20 generated
buildings auditable rather than 20 hand-placed ones.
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
RECIPE_PATH = DATA / "reconstruction" / "1835_phase2_west_wolf_point_approaches.json"
SOURCE_ID = "owner_chicago_1835_reconstruction_spec_2026"
PHASE_ID = "inferred_1835"
PROGRAMME_PHASE = "phase2_west_wolf_point_approaches"
PREFIX = "recon_1835_west_"

# The recipe's own instantiation block, retired by T-1444. It held every placement
# whose centre lay west of this line; `dealing_order()` still reads it, because the
# twenty roofs dealt east of it keep the sequence numbers they were built on. It is a
# record of what was held, not a gate — `validate()` asks the committed heightfield
# whether each footprint has ground under it, which is the question the block stood in
# for while no ground existed.
WEST_TERRAIN_LIMIT_E = -300.0

# The committed box the release stands on, from
# data/terrain/epochs/e1834_harbor_cut/heightfield.json. Stated here so a shrunk field
# fails loudly instead of silently un-grounding thirty-five roofs.
REQUIRED_WEST_BOX_E = -705.0

sys.path.insert(0, str(ROOT / "generators"))
sys.path.insert(0, str(ROOT / "tools"))

# Phase two of the inferred-residents programme may adopt an anonymous roof as the
# dwelling or workplace of an inferred household (ROADMAP K1). The link is data, not a
# hand edit, so this generator still re-derives every record byte for byte.
from band_notes import split_notes  # noqa: E402
# The one sampling rule, shared with the platted blocks and the North parcel. This
# generator used to retype one eave and one pitch per family into Python, and eleven of
# those constants sat outside the band the note under them cited (T-0172, T-0272). The
# band is now used as the range it was authored as.
from family_bands import admits_loft  # noqa: E402
from family_bands import (eave_floor, eave_for_ridge,  # noqa: E402
                          eave_limits, eaves_front_refusal_ratio,
                          eaves_front_width_m, families, pitch_deg,
                          wall_height_m)
from ridge_model import ridge_run_m  # noqa: E402
from roof_form import note_refusal, roof_kind  # noqa: E402
from house_front import bays_for, plan_for  # noqa: E402
from inferred_occupancy import (keeper_assignments, keeper_refusals,  # noqa: E402
                                occupancy)
# T-1806. The H2 house here is a boarding house in the lodging model, so its upper
# windows and stovepipes are sized from its beds by the H3's rule (L318, L324).
from boarding_house_beds import (  # noqa: E402
    CAPACITY_WHY, CAPACITY_WHY_H1, size_from_beds, stovepipes_from_beds)
# T-0112. The clapboard stock is dealt at the end of the parcel, because it is the one
# form value that depends on where a building's neighbours stand — and the recipe is
# the only thing that knows the parcel whole. See tools/siding_stock.py.
from siding_stock import deal_records as deal_siding  # noqa: E402
import fabric_rule_1835  # noqa: E402  (T-1816: the finish says whose house it is)

# WHICH LINE THIS READER'S ANSWER STANDS ON (T-0419, the owner's ruling of
# 2026-09-21). See `plat_corridors.LINES` for the three words and
# `tools/check_corridor_line.py` for the check that every reader declares.
CORRIDOR_LINE = "drawn"
CORRIDOR_LINE_WHY = (
    "a West Division roof is seated on its lot, so the corridor it is refused from is the drawn one "
    "its lot is measured off"
)

OCCUPANCY = occupancy()
# T-1691. The platted deal's keepers hand over a second block, `resident_assignment` —
# `assigned` with the household id where tools/name_the_keepers_1835.py wrote a keeper,
# `unassigned` with the reason where it refused one — exactly as generate_block_infill.py
# has spent it since T-1638 and T-1675. Without it a keeper's prose would reach this
# layer's roof and its id would not, and the deal's own adoptable() would read the roof as
# held by a rival claim and seat the household elsewhere on its next re-derivation.
ASSIGNMENTS = keeper_assignments()
REFUSALS = keeper_refusals()
if set(ASSIGNMENTS) & set(REFUSALS):
    raise SystemExit("data/reconstruction/1835_roof_keepers.json writes and refuses the "
                     "same roof(s): %s — re-run tools/name_the_keepers_1835.py --build"
                     % ", ".join(sorted(set(ASSIGNMENTS) & set(REFUSALS))))
ASSIGNMENTS = {**ASSIGNMENTS, **REFUSALS}
FAMILIES = families()

# T-1827. A WEST H2 IS A BOARDING HOUSE BY `FUNCTIONS` BELOW, EXCEPT WHERE THE PLATTED DEAL
# HAS ALREADY GIVEN IT A HOUSEHOLD. The crosswalk's H2 is `house_frame_large:merchant_two_
# story` and the South's H2 records carry `merchant_or_professional_house`; the lodging
# model classifies on `function` alone (tools/build_lodging_model_1835.py). So an H2 the
# deal seats under `merchant_and_professional_dwellings` keeps that function here, and
# stays out of the boarding-house class: left a `medium_boarding_house`, the lodger stage
# would mint an invented keeper and boarders into a house the deal had already given to
# somebody else, and re-cut the beds of every boarding house already standing. Keyed by
# slot, and refused (below) the moment the deal stops seating a merchant household there.
MERCHANT_H2 = {
    "west_rec_046": "T-1827",   # the F1 freight shed T-1445 re-dealt to H2
}
PLATTED_SEATS = ROOT / "data" / "reconstruction" / "1835_platted_seats.json"
MERCHANT_SIDS = {"recon_1835_west_" + slot.split("_")[-1] for slot in MERCHANT_H2}


def merchant_household_on(sid: str) -> str:
    """The household the platted deal adopts `sid` for under the merchant clause."""
    found: list[str] = []

    def walk(node) -> None:
        if isinstance(node, dict):
            if (node.get("kind") == "household" and node.get("how") == "adopted"
                    and node.get("structure_id") == sid
                    and node.get("clause") == "merchant_and_professional_dwellings"):
                found.append(node["id"])
            for value in node.values():
                walk(value)
        elif isinstance(node, list):
            for value in node:
                walk(value)

    walk(json.loads(PLATTED_SEATS.read_text(encoding="utf-8")))
    if len(set(found)) != 1:
        raise SystemExit(
            f"{sid} is listed in MERCHANT_H2 as a merchant's house, but the platted deal "
            f"adopts it for {len(set(found))} merchant_and_professional_dwellings "
            "household(s), not one. Take its slot out of MERCHANT_H2 (it is then a "
            "boarding house again, and the lodger stage seats it) or re-run "
            "tools/seat_platted_ground_1835.py --build.")
    return found[0]


def spec_for(family: str) -> dict:
    """The crosswalk's entry for a family, which is where its bands are authored."""
    spec = FAMILIES.get(family)
    if spec is None or not spec.get("eave_ft"):
        raise SystemExit(f"the crosswalk authors no eave band for family {family}; "
                         f"the West recipe cannot sample it")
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


# The West families, worded from the crosswalk's own labels so a visitor reading the
# card and a maintainer reading the ledger see the same trade.
FUNCTIONS = {
    "D1": "older_log_dwelling", "D2": "rough_plank_dwelling_or_shanty",
    "D3": "one_room_frame_cottage", "D4": "two_room_frame_cottage",
    "D5": "deep_plan_frame_cottage", "D6": "one_and_a_half_story_frame_cottage",
    "D7": "small_two_story_frame_house", "H1": "small_boarding_house",
    "H2": "medium_boarding_house", "C1": "small_shop_or_office",
    "C2": "store_residence", "W1": "blacksmith_shop",
    "W2": "carpenter_or_joiner_shop",
    "W3": "cooper_wagon_or_wheelwright_shop", "W4": "small_artisan_shop",
    "W5": "large_workshop", "F1": "freight_or_storage_shed",
    "A1": "stable", "A2": "barn_or_carriage_shed", "A3": "privy",
    "A4": "woodshed_or_storage_shed", "A5": "small_utility_building",
}

# The prose the record's human-facing `name` has always used. Split from FUNCTIONS
# by T-1311, which closed the `function` vocabulary: the value is now a term from
# `data/structures.schema.json`, and a term is not a phrase to put in front of a
# visitor. Both tables are keyed by the same band, and this one keeps the names
# these records already carry - migrating a vocabulary is not licence to rename
# 48 buildings.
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
    "C1": "small shop or office",
    "C2": "store-residence",
    "W1": "blacksmith shop",
    "W2": "carpenter or joiner shop",
    "W3": "cooper, wagon or wheelwright shop",
    "W4": "small artisan shop",
    "W5": "large workshop",
    "F1": "freight or storage shed",
    "A1": "stable",
    "A2": "barn or carriage shed",
    "A3": "privy",
    "A4": "woodshed or storage shed",
    "A5": "small utility building",
}


def finish_for(seq: int) -> tuple[str, str]:
    # Deterministic and weighted toward unpainted material, as in the two sibling
    # parcels. The west side is the poorer, newer half of the town and the recipe says
    # so, so the paint that does appear stays sparse.
    keys = ("weathered_timber", "fresh_timber", "weathered_timber", "mixed_patch",
            "fresh_timber", "whitewash", "weathered_timber", "ochre")
    key = keys[(seq * 3) % len(keys)]
    paint = {"whitewash": "whitewash", "red_oxide": "red"}.get(key, "unpainted")
    return key, paint


def band_note(family: str) -> str:
    """The sentence that defends every invented form value, and it is a source claim.

    Kept in one place because K33 restricts where it may be attached, and a claim that
    is authored in one file and audited in another drifts. See tools/band_notes.py.
    """
    return (f"Type-level choice within the {family} band in the supplied reconstruction "
            "specification; it is not evidence for this anonymous West Division instance.")


def form_for(family: str, seq: int, paint: str, width: float, depth: float,
             sid: str | None = None) -> dict:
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
        split_notes(_form_body(family, seq, paint, width, depth, sid), family,
                    band_note(family)),
        family, width, depth)


def door_kind(family: str) -> str:
    """WHICH DOOR a family carries. Asked for rather than read off the form dict,
    because the eave FLOOR depends on it — a wagon door needs a metre more wall than a
    man door — and the floor has to be known before the eave is drawn."""
    # F1 IS THE FREIGHT SHED AND ITS DOOR IS `cargo`, NOT `wagon` (T-1662). The
    # crosswalk's required variant for the family is `freight_shed_low` — "wide
    # doors; low openings" — and a wagon door is neither low nor plural. It also
    # put the family's eave FLOOR at 3.08 m, 32 mm above the bottom of the 10-13 ft
    # band the same crosswalk authors, so no F1 roof here could be dealt the low end
    # of its own band. `cargo` is 2.20 x 2.35 m and takes the floor to 2.43 m.
    if family == "F1":
        return "cargo"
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


def _storeys(family: str):
    """The storey count this parcel authors, which is what bounds the eave.

    `None` for the families that fall to the outbuilding tail, which author no storey
    count at all — and `eave_limits` reads that as "no storey-dependent limit", which is
    the truth for `outbuilding`. The values are the ones this file has always written;
    they are named here because `eave_limits` has to be asked the question before the
    branch that answers it is reached.
    """
    if family == "D1" or family.startswith("C"):
        return 1
    if family.startswith("D") and family != "D2" or family == "H1":
        return 1.5 if family in ("D6", "H1") else (2 if family in ("D7", "H2") else 1)
    if family == "H2":
        return 2
    return None


def _pitch_default(family: str) -> float:
    """The generator's own type value, which is what a family authoring no band gets."""
    if family == "D1":
        return 35.0
    if family.startswith("D") and family != "D2" or family == "H1":
        return 42.0 if family in ("D6", "H1") else 38.0
    if family.startswith("C"):
        return 33.0
    if family == "H2":
        return 38.0
    return 18.0 if roof_kind(family)[0] == "shed" else 32.0


def _form_body(family: str, seq: int, paint: str, width: float, depth: float,
               sid: str | None = None) -> dict:
    why = band_note(family)
    frame = "balloon_frame" if seq % 2 else "braced_frame"
    spec = spec_for(family)
    # The stable key every sampled value in this parcel is drawn on. It is the SEQUENCE
    # number because that is what identifies a West slot: the recipe hands this file a
    # layout row and the structure id is derived from it further down, so the sequence
    # is the one identifier `tools/measure_family_deal.py` can also deal a synthetic
    # instance under.
    key = f"{PREFIX}form_{seq:04d}"

    # THE EAVE AND THE PITCH COME FROM THE FAMILY'S OWN BAND (T-0272). They were
    # per-family CONSTANTS, and the note printed under each one told a visitor it was a
    # type-level choice "within the {family} band" — which for eleven of them was not
    # true: A5 and W4 stood at a man door's 2.05 m under bands starting at 7 and 9 ft,
    # C2 at 3.25 m and 33.0 deg, D3 at 2.78, D7 at 5.05, H2 at 5.2 m and 38.0 deg, A2 at
    # 32.0 deg, and D2 fell past the D branch to the outbuilding tail and took the
    # tail's 2.05 m and 18.0 deg with it. A constant is also a claim of uniformity no
    # source makes: twenty roofs dealt from one figure per family are not twenty roofs.
    #
    # This is the repair T-0144 and T-0145 made on the platted blocks, which T-0172's
    # sweep then measured here. Two of the eleven — H2's pair — stood on a branch no
    # West slot has ever been dealt, so nothing in the repo said the card was bad until
    # a sweep dealt the family anyway.
    #
    # The archetype bounds the band at BOTH ends and the limits are ASKED of it, never
    # retyped; the ridge band the same crosswalk entry authors bounds it once more,
    # which needs the run the roof climbs, and that is the archetype's too.
    roof_type, gable_front = roof_kind(family)
    stories = _storeys(family)
    archetype = archetype_for(family)
    run = ridge_run_m(archetype, roof_type, width, depth, gable_front)
    arch_lo, arch_hi = eave_limits(archetype, stories)
    floor, ceiling = max(eave_floor(family, door_kind(family)), arch_lo), arch_hi
    wall = eave_for_ridge(wall_height_m(family, spec["eave_ft"], key, floor, ceiling),
                          family, spec["eave_ft"], spec.get("roof"),
                          spec.get("ridge_ft"), run, _pitch_default(family), key,
                          floor, ceiling)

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
        # WHICH HOUSES STAND BEHIND A CENTRE HALL is `tools/house_front.py`'s
        # answer and no longer this file's (T-1686) — additive, so this parcel's
        # own default stands for every family whose crosswalk entry says nothing.
        plan = plan_for(family, "centre_passage" if family in ("D7", "H2") else (
            "single_pen" if family == "D3" else "hall_parlour"))
        return {
            "stories": inferred(stories, why), "wall_height_m": inferred(wall, why),
            "roof_type": inferred("gable", why), "roof_pitch_deg": inferred(pitch(), why),
            "construction": inferred(frame, why), "plan": inferred(plan, why),
            "bays": inferred(bays_for(family, 5 if family in ("D7", "H2") else 3), why),
            "chimneys": inferred(2 if family.startswith("H") else 1, why),
            "paint": inferred(paint, why),
            # T-1807. The H1 houses are small boarding houses in the lodging model, so
            # their stovepipes are sized from its beds by the H3's ratio (L318, L325).
            **({"stovepipes": inferred(stovepipes_from_beds(sid)[1],
                                       CAPACITY_WHY_H1)}
               if family == "H1" and sid is not None else {}),
        }

    if family.startswith("C"):
        return {
            "stories": inferred(1, why), "wall_height_m": inferred(wall, why),
            "roof_type": inferred("gable", why), "roof_pitch_deg": inferred(pitch(), why),
            "gable_front": inferred(True, why), "construction": inferred(frame, why),
            "cladding": inferred("clapboard", why), "paint": inferred(paint, why),
            "loft": inferred(family == "C2", why), "chimneys": inferred(1, why),
            "shopfront": inferred(True, why), "goods_door": inferred(True, why),
            "goods_door_side": inferred("end", why),
        }

    if family in ("H2",):
        body = {
            "stories": inferred(2, why), "wall_height_m": inferred(wall, why),
            "roof_type": inferred("gable", why), "roof_pitch_deg": inferred(pitch(), why),
            "construction": inferred("braced_frame", why), "paint": inferred(paint, why),
            "gallery": inferred(False, why), "chimneys": inferred(2, why),
        }
        if sid is not None and sid not in MERCHANT_SIDS:
            _, windows, pipes = size_from_beds(sid, width)
            body["upper_windows"] = inferred(windows, CAPACITY_WHY)
            body["stovepipes"] = inferred(pipes, CAPACITY_WHY)
        return body

    door = door_kind(family)
    bays = door_bays_for(family)
    # WHICH ROOF A FAMILY GETS is `tools/roof_form.py`'s answer and no longer this
    # file's (T-0179): the same literal used to sit in five parcels and the five had
    # already drifted over A5.
    construction = "light_frame" if family in ("W2", "W4", "A1", "A2") else "plank"
    return {
        "wall_height_m": inferred(wall, why), "roof_type": inferred(roof_type, why),
        "roof_pitch_deg": inferred(pitch(), why),
        "construction": inferred(construction, why), "door": inferred(door, why),
        "door_side": inferred("front", why),
        **({"door_bays": inferred(bays, why)} if bays > 1 else {}),
        **({"chimneys": inferred(chimneys_for(family), why)}
           if chimneys_for(family) else {}),
        # ASKED OF THE CROSSWALK, not of a literal (T-0179's lesson, one line below the
        # comment that draws it): the hand-kept set gave a loft to W3 and W5, both
        # authored `levels '1'`, and west_rec_036 reached the band gate on it.
        "loft": inferred(admits_loft(family), why),
        "board_gap_m": inferred(.012, why), "paint": inferred(paint, why),
    }


def footprint_origin(center_e: float, center_n: float, width: float, depth: float,
                     bearing: float) -> tuple[float, float]:
    """Convert the recipe's centre anchor to the GLB contract's (0, 0) corner."""
    theta = math.radians(bearing)
    cos, sin = math.cos(theta), math.sin(theta)
    return (center_e - width * .5 * cos - depth * .5 * sin,
            center_n + width * .5 * sin - depth * .5 * cos)


CLUSTER_PLACE = {
    "w1_canal_lake_mixed": "west of Canal and Lake, behind the Wolf Point sequence",
    "w2_canal_randolph_teamster": "the Canal and Randolph teamster approach",
}

# Eight of the twenty buildable slots stand inside a platted street corridor, by
# 2.2 to 11.7 m. That is not a defect in the recipe so much as its date: it was
# authored before ROADMAP K7 generated the Thompson block and lot geometry, so
# nothing could check its layout against a street until now. A building in the
# middle of Clinton Street is the one thing everyone can see is wrong, and K7's own
# phase-two note already records seven EXISTING records standing in the road.
#
# Each slot is therefore set back to the nearest position that clears the corridor
# and still passes every other gate — collision with this parcel and with every
# committed record, terrain covered, dry, and inside the 0.35 m step contract. The
# largest move is 12.5 m, inside the ±20 m working uncertainty the recipe states for
# its own coordinates, so no slot leaves the block it was allocated to. Values are
# frozen constants rather than a search run at generation time: a placement that
# moves when an unrelated gate changes is not reproducible.
#
# T-1444 keyed this by PLACEMENT ID rather than by dealing sequence. The eight values
# below are unchanged and still land on the same eight roofs; the key changed because
# releasing the held slots moves nothing but adds thirty-five sequence numbers, and a
# setback that follows its building is worth more than one that follows its position in
# a list. Five more slots joined the table when the hold lifted: four of the five sit in
# corridors that only reached them once T-1443 carried Lake and Randolph west off their
# E -320 clip, which is the ordinary consequence of a street arriving after a layout.
STREET_ADJUSTMENTS = {
    "west_rec_003": (4.50, 0.00),    # Clinton Street, 4.3 m in
    "west_rec_007": (-1.25, -2.17),  # Lake Street, 2.2 m in
    "west_rec_009": (-6.40, 1.13),   # Clinton Street, 6.3 m in
    "west_rec_012": (10.00, 0.00),   # Clinton Street, 9.5 m in
    "west_rec_016": (12.00, 0.00),   # Clinton Street, 11.7 m in
    "west_rec_022": (-9.36, 1.65),   # Clinton Street, 9.1 m in
    "west_rec_023": (1.39, 7.88),    # Randolph Street, 7.8 m in
    "west_rec_024": (8.03, 9.58),    # Randolph Street, 9.5 m in
    # Released by T-1444, set back on the same rule and by the same search: the nearest
    # quarter-metre step that clears the corridor and still passes collision, terrain
    # cover, the dry-ground test and the 0.35 m step contract. Largest move 5.5 m.
    "west_rec_025": (0.96, 5.42),    # Randolph Street, 5.4 m in
    "west_rec_029": (-1.04, -3.86),  # Lake Street, 3.8 m in
    "west_rec_031": (-1.42, -5.31),  # Lake Street, 5.3 m in
    "west_rec_035": (-0.74, -1.59),  # Randolph Street, 1.5 m in
    "west_rec_036": (-0.48, -0.57),  # Randolph Street, 0.6 m in
    # T-1545 releases the last two, off the platted JEFFERSON corridor, on this same rule
    # and by the same search: the nearest quarter-metre step east that clears the corridor
    # and still passes collision with this parcel and with every committed record, terrain
    # cover, the dry-ground test and the 0.35 m step contract. West was tried first and
    # reaches no clearing step at all inside the +/-20 m working uncertainty the recipe
    # states for its own layout coordinates; east does, and neither slot leaves the cluster
    # it was dealt into.
    #
    # ONE QUARTER-METRE FURTHER THAN THE FIRST STEP THAT CLEARS, and the margin is the
    # reason. The first clearing steps are 12.00 m and 9.75 m and they leave the corridor
    # edge by 0.15 m and 0.05 m — at or under the 0.01 m `plat_corridors.QUOTED_M` says a
    # corridor depth may honestly be quoted to, once the ring, the footprint and the datum
    # have each been rounded. A clearance that thin is a building that re-derives back into
    # the roadway the next time any of the three moves, so the step after it is taken and
    # the figures are stated: 0.40 m and 0.30 m clear of the corridor edge, both well
    # inside the same +/-20 m.
    "west_rec_027": (12.25, 0.00),   # Jefferson Street, 11.9 m in; clears by 0.40 m
    "west_rec_037": (10.00, 0.00),   # Jefferson Street, 9.7 m in; clears by 0.30 m
    # T-1570 re-deals the SIX ROOFS THAT WERE ALREADY BUILT IN ONE. T-1545 froze them in
    # `WEST_DIVISION_CORRIDOR_OCCUPANTS` rather than moving them, on the ground that
    # "re-seating six committed roofs is a different act from releasing two that were never
    # built", and handed the act on. It is done here, and the reason it is done rather than
    # refused is the inconsistency the freeze itself recorded: west_046 stood 12.08 m into
    # Des Plaines, DEEPER than either of the two slots the Jefferson hold refused to build
    # at all, and west_030 and west_033 stood inside Jefferson itself while west_027 and
    # west_037 were refused for the same offence on the same street. A bar that refuses a
    # slot at 9.7 m and keeps a roof at 12.08 m is not a bar. Refusing the corridor in
    # writing for west_046 — the one acceptance said a refusal would have to argue hardest
    # for — would have to argue that a roof may stand where a slot may not, and nothing in
    # this parcel's record says that.
    #
    # THE RULE IS THE ONE ALREADY IN THIS TABLE, unchanged: the nearest quarter-metre step
    # perpendicular to the street that clears the corridor and still passes every other
    # gate — collision with this parcel and with every committed record, the platted
    # corridor layer, terrain cover, the dry-ground test and the 0.35 m step contract —
    # searched outward from the slot's present seat and taking the negative step first at
    # equal distance, as T-1545 did. And the MARGIN is T-1545's too: a step is only taken
    # as clearing if it leaves the corridor edge by at least a full quarter metre, because
    # `plat_corridors.QUOTED_M` says a depth may honestly be quoted to 0.01 m once ring,
    # footprint and datum have each been rounded, and a thinner clearance is a building
    # that re-derives back into the roadway the next time any of the three moves.
    #
    # Every move is inside the +/-20 m working uncertainty the recipe states for its own
    # layout coordinates, the largest is 13.25 m, and no roof leaves the cluster it was
    # dealt into. Nothing is re-dealt into a different family, rectangle, finish or age:
    # `seq` is untouched, so only the seat moves.
    # west_rec_005 was 4.00 here and cleared Fulton's DRAWN corridor by 0.28 m. T-1414
    # put Fulton into the platted corridor layer (street_control.json § west_bank), and
    # the layer's intrusion gate measures against the CONTROL line, which `fulton_canal`
    # sets 0.35 m north of the drawn one: the roof lapped it by 0.07 m. Half a metre
    # further, on the same perpendicular, clears the drawn corridor by 0.78 m and the
    # control corridor by 0.43 m, both past this table's quarter-metre margin.
    "west_rec_005": (0.00, 4.50),    # Fulton Street, 3.72 m in; clears by 0.43 m
    "west_rec_006": (0.00, 5.00),    # Fulton Street, 4.61 m in; clears by 0.39 m
    "west_rec_030": (-3.75, 0.00),   # Jefferson Street, 3.28 m in; clears by 0.47 m
    "west_rec_033": (-4.25, 0.00),   # Jefferson Street, 3.80 m in; clears by 0.45 m
    "west_rec_039": (-2.75, 0.00),   # Des Plaines Street, 2.37 m in; clears by 0.38 m
    "west_rec_046": (13.25, 0.00),   # Des Plaines Street, 12.08 m in; clears by 0.39 m
}


# THE ALLEY HOLD — T-3360. The owner, 2026-11-03: buildings "placed in the middle of the
# walkways or alleys". Three slots of this parcel stood inside a platted 18 ft mid-block
# alley (thompson_lots.json `alley_local_enu_m`), and tools/check_structure_clearance.py
# now refuses that in every 1835 block. Each is moved square to its alley, away from the
# alley's centreline, by the least distance that leaves its alley wall 0.30 m clear of
# the alley line — the same quarter-metre-and-a-bit margin the corridor hold above keeps,
# for the same reason. The largest move is 4.94 m, inside the +/-20 m the recipe states
# for its own layout controls, and no slot leaves its cluster. Added to any street
# setback the same slot already carries.
ALLEY_ADJUSTMENTS = {
    "west_rec_018": (4.94, 0.18),   # blk_randolph_clinton's alley, 4.64 m in; clears by 0.30 m
    "west_rec_023": (-1.00, 0.30),    # blk_lake_clinton's alley, 0.70 m in; clears by 0.30 m, and 0.30 m north so it keeps clear of Randolph
    "west_rec_034": (4.36, 0.10),   # blk_west_lake_des_plaines's alley, 4.06 m in; clears by 0.30 m
}

# THE EAVES-FRONT HOLD — T-1497, and it replaces a quarter-circle turn.
#
# This parcel is the one that takes its rectangle STRAIGHT FROM THE RECIPE instead of
# sampling it through `tools/family_bands.py`, so the rule the platted blocks and the
# North parcel already carry — hold a D- or H-family rectangle to a proportion the
# eaves-front frame dwelling can actually build — never reached it. What stood in its
# place was `FACING_CORRECTIONS`, a frozen set of one: west_rec_033, whose recipe slot
# is 20 x 32 ft, a ratio of 1.6 past the 1.5 `frame_dwelling_params` refuses. The
# generator swapped width for depth and turned the bearing a quarter circle to get an
# eaves-front house through at all, and the result stood as 32.00 x 20.00 ft — OUT of
# the 18x28-24x34 ft band its own note cites, which is the row
# `tools/band_claims_baseline.json` has been carrying with `waiting_on: T-1497`.
#
# The swap existed because the crosswalk asked D5 for a FRONT GABLE the archetype would
# not build. `docs/RESEARCH/d5_gable_front_cottage_1835.md` withdrew that: no source in
# this corpus records a gable-front dwelling at Chicago before 1836, and the narrow lot
# that produces the form on a cottage was not a condition of a town whose committed lots
# read a median 80.9 ft of frontage. With the front gable gone the swap has nothing to be
# a workaround for.
#
# So the rectangle is held rather than turned: the recipe's DEPTH is kept exactly, and
# the FRONT is widened inside the family's own band until the range is one the archetype
# builds. west_rec_033 re-derives at 21.92 x 32.00 ft — both figures inside D5's band,
# no swap, no rotation. Nothing is recorded standing a different way round from the way
# the recipe laid it out.
#
# IT FIRES ONLY WHERE THE ARCHETYPE REFUSES. Nineteen other west slots sit between
# family_bands' 1.46 proportion and the archetype's 1.5 refusal; their archetype builds
# them, so they keep the recipe's rectangle and are not re-derived for a proportion
# nothing is complaining about. Re-sampling the whole parcel through `dimensions_m` is a
# different and larger change; T-1497 records it as a finding rather than doing it here.
def eaves_front_hold(family: str, width_ft: float, depth_ft: float) -> float:
    """The front this recipe rectangle must carry, in feet. Unchanged where it fits."""
    spec = families().get(family) or {}
    refusal = eaves_front_refusal_ratio(spec.get("archetype"))
    if refusal is None or depth_ft <= width_ft * refusal:
        return width_ft
    band = spec.get("band_ft")
    if not band:
        return width_ft
    hi_w_ft = float(band[2])
    held_m = eaves_front_width_m(family, width_ft * .3048, depth_ft * .3048,
                                 hi_w_ft * .3048)
    return held_m / .3048

# NOTHING IS HELD NOW, AND THE LAST TWO WERE RE-DEALT RATHER THAN REFUSED. T-1490 held
# west_rec_027 and west_rec_037 because they stood INSIDE THE PLATTED JEFFERSON CORRIDOR
# that `data/streets/1835.json#jefferson` draws — 24.384 m wide, so 12.192 m either side
# of the centreline — 11.9 m and 9.7 m in, on `tools/plat_corridors.py`'s bar that "an
# invented placement has no business in the roadway at all". It added that the
# reconstruction "does not slide a conjectural building sideways to make room for itself
# either", and THAT half does not survive contact with this file: `STREET_ADJUSTMENTS`
# above is thirteen slots slid sideways off exactly such a corridor, each by the nearest
# quarter-metre step that clears it, each recorded on its own record in its own words. A
# rule the same generator breaks thirteen times in one table is not a rule, and the hold's
# own `lifted_when` names re-dealing as the first of its two exits. So the two are re-dealt
# and BUILT (T-1545, 2026-09-25), and the recipe's `corridor_hold` now carries the lift
# with both readings rather than the hold. The mechanism stays wired to the recipe so a
# future hold works the day one is imposed: fill `slots` and the parcel withholds again.
CORRIDOR_HOLDS = frozenset(
    load(RECIPE_PATH)["terrain_and_hydrology_gate"]["corridor_hold"]["slots"])
HELD_IDS = {f"{PREFIX}{rid.split('_')[-1]}" for rid in CORRIDOR_HOLDS}

# AND THE CORRIDOR THE HOLD WAS ABOUT IS NOW GATED, WHICH IT NEVER WAS. The generator's
# own corridor check reads `plat_corridors.corridors()`, whose layer is
# `generate_plat_lots.CORRIDOR_EW`/`CORRIDOR_NS` — the Original Town block grid plus the
# north bank. Forty-six of the seventy-nine streets this project draws are outside it, and
# jefferson is one, which is why a slot 11.9 m into a drawn street passed that check for as
# long as it stood. T-1490 said so in the recipe and measured the two by hand; a reading
# taken by hand is taken once, and this parcel then had no way to notice the next one.
#
# So the parcel is measured against the corridors of the streets the corridor layer omits,
# built from each street record's OWN declared `corridor_width_m`, and the occupancy is
# FROZEN — a frozen set says both what stands there and that nothing new may join it. It
# used to have a sibling, `SWALE_CORRIDOR_OCCUPANTS`, freezing the eight roofs inside a
# conjectural swale corridor; T-1460 retired the swales instead, so that set is gone and
# this one is the only occupancy freeze the parcel keeps.
#
# SIX OF THIS PARCEL'S ROOFS STOOD IN ONE, AND THE SET IS NOW EMPTY (T-1570, 2026-09-28).
# T-1545 named them here rather than hiding them behind its own re-deal, and handed the
# act of moving them on; the six offsets are in `STREET_ADJUSTMENTS` above, each with the
# street it was in, the depth it stood at and the margin it now clears by. All six are
# this parcel's own — the filing note's guess that west_039 and west_046 belonged to some
# other generator does not survive the dealing order, which deals every one of the six.
#
# THE SET STAYS, EMPTY, AND THE GATE BELOW STILL FIRES. An empty frozen set is the
# strongest form of this assertion, not the absence of one: any roof of this parcel that
# re-derives into a drawn roadway is now an ARRIVAL and stops the generator, and the six
# leaving is itself recorded here as the release T-1545 asked the set to record.
#
# WHAT THIS DID NOT DO was answered by T-1726 (2026-10-05): the platted layer still omits
# 36 of the 80 streets this project draws, and it should — each is out for a stated reason
# (street_control.json § north_bank and § west_bank) and a module-width rectangle on any
# of them would assert a plat nobody drew. But every generator now asks the omitted ones
# too, through `plat_corridors.every_corridor()`, so this parcel is no longer the only one
# measured against them.
WEST_DIVISION_CORRIDOR_OCCUPANTS: set[tuple[str, str]] = set()


def omitted_street_corridors() -> dict:
    """The corridor of every street the platted layer leaves out, by street id.

    Since T-1726 this is `plat_corridors.omitted_corridors()`, which every generator now
    reads; the name stays because two sibling parcels import it from here.
    """
    from plat_corridors import omitted_corridors  # noqa: PLC0415
    return omitted_corridors()


# THE RECIPE'S FOURTH TERRAIN RULE IS SETTLED, AND WHAT IS FROZEN HERE IS THE SETTLEMENT.
# T-1444 took the reading the rule deferred and found both conjectural west-prairie swales
# beginning 385 m inside the extended ground, with `west_prairie_swale_a`'s 30 m corridor
# standing over eight reviewed, baked roofs of this parcel. T-1460 put the choice to the
# owner — move the roofs, re-draw the lines, or retire them — and he retired them
# (2026-09-29, option a): the swale is the conjectural half of that pair, not the roofs,
# and zone 18's swales are now recorded in `not_modelled_in_this_box` rather than graded
# into the field. So the set of roofs in a swale corridor is not frozen at eight; there
# is no corridor, and `validate()` below holds the ground to that instead. The eight
# distances the reading took are in the ticket and in docs/LIBERTIES.md L31f's strike,
# which is where a reading whose subject no longer exists belongs.


def make_record(row: dict, seq: int, datum: dict) -> dict:
    sid = f"{PREFIX}{row['id'].split('_')[-1]}"
    de, dn = STREET_ADJUSTMENTS.get(row["id"], (0.0, 0.0))
    ae, an = ALLEY_ADJUSTMENTS.get(row["id"], (0.0, 0.0))
    center_e = float(row["center_local_enu_m"][0]) + de + ae
    center_n = float(row["center_local_enu_m"][1]) + dn + an
    width_ft, depth_ft = (float(v) for v in row["footprint_ft"])
    bearing = float(row["rotation_deg"])
    family = row["family"]
    recipe_width_ft = width_ft
    width_ft = eaves_front_hold(family, width_ft, depth_ft)
    held = width_ft != recipe_width_ft
    width, depth = round(width_ft * .3048, 3), round(depth_ft * .3048, 3)
    local_e, local_n = footprint_origin(center_e, center_n, width, depth, bearing)
    fabric = fabric_rule_1835.deal(sid, family, archetype_for(family))
    finish_key, paint = fabric["finish_key"], fabric["paint"]
    function = FUNCTIONS[family]
    label = LABELS[family]
    function_why = (f"Assigned from the {family} family to satisfy the aggregate West "
                    "Division mix; no occupant or individual use is known.")
    if row["id"] in MERCHANT_H2:
        merchant_household_on(sid)   # refuses the reading once the deal stops holding it
        function, label = "merchant_or_professional_house", "merchant or professional house"
        # The household is NOT named, here or on the card: the deal's household is a
        # letter-list name, which the owner's ruling of 2026-08-30 (T-0379) refuses a roof,
        # and tools/name_the_keepers_1835.py refuses it accordingly. What the deal decides
        # is the CLAUSE that holds the roof, and that is all this reads.
        function_why = (
            f"The {family} family read as the crosswalk's merchant two-storey house "
            "(`house_frame_large:merchant_two_story`), the function the South's H2 records "
            "carry: the platted deal holds this roof under its "
            f"merchant_and_professional_dwellings clause ({MERCHANT_H2[row['id']]}), so it "
            "stands as a merchant's house and not a boarding house, and the lodging model "
            "counts no beds in it. No occupant is named; the clause, not a source, sets the use.")
    where = CLUSTER_PLACE.get(row["cluster"], "the West Division approaches")
    setback = (f" Set back {math.hypot(de, dn):.1f} m from the recipe coordinate, which "
               "placed it inside a platted street corridor; the move is well inside the "
               "±20 m uncertainty the recipe states for its own layout controls."
               if de or dn else "")
    if ae or an:
        setback += (f" Moved {math.hypot(ae, an):.1f} m square to its block's platted alley, "
                    "which the recipe coordinate stood inside, so the alley runs clear (T-3360); "
                    "also well inside the recipe's ±20 m.")
    if held:
        setback += (f" The recipe's {recipe_width_ft:.0f} ft front is widened to "
                    f"{width_ft:.2f} ft here, its {depth_ft:.0f} ft depth kept exactly. "
                    "An 1835 dwelling is eaves-front — ridge parallel to the facade — and "
                    "the recipe's rectangle is deeper than that roof will carry on that "
                    "front, so the front is held to the proportion the archetype builds. "
                    "Both figures stay inside the family's authored band; the building is "
                    "not turned, and nothing is recorded standing a different way round "
                    "from the way the recipe laid it out. See "
                    "docs/RESEARCH/d5_gable_front_cottage_1835.md.")
    reconstruction = {
        "status": "inferred_anonymous", "family": family, "district": "west",
        "inventory_class": row["inventory_class"], "programme_phase": PROGRAMME_PHASE,
        "source_id": SOURCE_ID, "sequence": seq, "finish_key": finish_key,
        "roof_condition": fabric["roof_condition"], "age_state": fabric["age_state"],
        "fabric_basis": fabric["fabric_basis"],
    }
    if family == "H2" and row["id"] not in MERCHANT_H2:
        reconstruction["capacity"] = size_from_beds(sid, width)[0]
    elif family == "H1":
        reconstruction["capacity"] = stovepipes_from_beds(sid)[0]
    mapping_note = (" H2 boarding-house massing currently uses a generic rectangular "
                    "frame block because no boarding-house generator is implemented."
                    if family == "H2" and row["id"] not in MERCHANT_H2 else
                    " H2 merchant-house massing uses the same generic rectangular frame block "
                    "as the West's boarding houses, without the beds' windows and stovepipes."
                    if family == "H2" else "")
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
                "rotation_deg": bearing,
                "symbolic_location": f"Anonymous reconstructed roof on {where}",
                "confidence": "reconstructed",
                "note": ("Interpretive placement within the reviewed West Division cluster "
                         f"{row['cluster']}. The recipe coordinate is a production-layout "
                         "control, not a recovered lot." + setback),
                "derivation": {"method": "not_derivable", "reason": "No parcel-by-parcel July 1835 West Division roof register survives in the supplied evidence."}
            },
            "footprint": {
                "polygon": [[0, 0], [width, 0], [width, depth], [0, depth]],
                "confidence": "reconstructed",
                "note": (f"A {width_ft:.2f} × {depth_ft:g} ft rectangle assigned by the reconstruction recipe within the {family} family band; no individual dimensions are documented."
                         if held else
                         f"A {width_ft:g} × {depth_ft:g} ft rectangle assigned by the reconstruction recipe within the {family} family band; no individual dimensions are documented.")
            },
            "form": fabric_rule_1835.apply_form(
                form_for(family, seq, paint, width, depth, sid), fabric),
            "change_note": "One of the town's many buildings of July 1835 that no record names. Its kind, size and place are reconstructed; no source tells who built it or used it.",
            "build_note": "Reconstructed anonymous July 1835 West Division infill; a better-evidenced named roof substitutes for a compatible count-unit rather than increasing the 665-roof total."
        }],
        "function": inferred(function, function_why),
        **({"occupants": OCCUPANCY[sid]} if sid in OCCUPANCY else {}),
        "reconstruction": reconstruction,
        **({"resident_assignment": ASSIGNMENTS[sid]} if sid in ASSIGNMENTS else {}),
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


def other_world_polygons(datum: dict, mine: set[str]) -> list[tuple[str, list]]:
    """Every OTHER committed structure's footprint, so this parcel cannot be placed
    into a building that already exists. The two sibling generators only check within
    their own parcel; the West approaches run past Wolf Point, where the oldest and
    best-attested records in the project stand."""
    out = []
    for path in sorted(STRUCTURES.glob("*.json")):
        record = load(path)
        if record["id"] in mine:
            continue
        for phase in record.get("phases", []):
            pos = phase.get("position") or {}
            poly = (phase.get("footprint") or {}).get("polygon") or []
            if pos.get("utm_e") is None or len(poly) < 3:
                continue
            out.append((record["id"], world_polygon({"phases": [phase]}, datum)))
            break
    return out


def validate(records: list[dict], rows: list[dict],
             inventory: dict, recipe: dict, datum: dict) -> None:
    totals = recipe["roof_totals"]
    if len(records) != totals["all"]:
        raise SystemExit(f"West recipe accounts for {len(records)} roofs, "
                         f"expected {totals['all']}")

    # Releasing the held half is not licence to quietly change what the parcel is: the
    # whole parcel must still be the recipe's mix, as both halves together had to be.
    all_families = Counter(r["reconstruction"]["family"] for r in records)
    if all_families != Counter(recipe["family_totals"]):
        raise SystemExit(f"West family mix drifted: {dict(all_families)}")
    for family, count in all_families.items():
        if count > inventory["family_targets"][family]:
            raise SystemExit(f"West {family} count {count} exceeds programme target")

    # Every placement instantiates, on its own recipe id. The hold promised the 35 held
    # slots would arrive unchanged in id and family, and this is where that is kept.
    placement_ids = {row["id"] for row in recipe["placements"]}
    if not CORRIDOR_HOLDS <= placement_ids:
        raise SystemExit("CORRIDOR_HOLDS names a slot this recipe does not place: "
                         + ", ".join(sorted(CORRIDOR_HOLDS - placement_ids)))
    expected_ids = {f"{PREFIX}{row['id'].split('_')[-1]}" for row in recipe["placements"]}
    if {r["id"] for r in records} != expected_ids:
        raise SystemExit("the West parcel no longer instantiates one record per "
                         "recipe placement, on the placement's own id")

    # The twenty roofs dealt under the hold keep their sequence numbers. A released slot
    # that took one would redeal a committed roof's finish, roof condition and age state.
    first, _ = split_placements(recipe)
    for seq, row in enumerate(first, start=1):
        sid = f"{PREFIX}{row['id'].split('_')[-1]}"
        record = next(r for r in records if r["id"] == sid)
        if record["reconstruction"]["sequence"] != seq:
            raise SystemExit(f"{sid} was dealt {seq} under the hold and is now "
                             f"{record['reconstruction']['sequence']}; the release "
                             "may not redeal the roofs already built")

    for record in records:
        module = importlib.import_module(f"archetypes.{record['archetype']}_params")
        module.from_phase(record["phases"][0])

    mine = {r["id"] for r in records}
    polygons = [(r["id"], world_polygon(r, datum)) for r in records]
    for i, (sid, poly) in enumerate(polygons):
        for other_sid, other in polygons[:i]:
            if polygons_overlap(poly, other):
                raise SystemExit(f"West recipe collision: {sid} overlaps {other_sid}")
    for sid, poly in polygons:
        for other_sid, other in other_world_polygons(datum, mine):
            if polygons_overlap(poly, other):
                raise SystemExit(f"West recipe collision: {sid} overlaps existing {other_sid}")

    from plat_corridors import corridors, intrusion  # noqa: PLC0415
    lanes = corridors()
    for sid, poly in polygons:
        street, depth = intrusion(poly, lanes)
        if street:
            raise SystemExit(f"{sid} reaches {depth:.1f} m inside the platted "
                             f"{lanes[street]['name']} corridor")

    # The streets that check cannot see — jefferson among them, which is how the two slots
    # T-1490 held got 11.9 m and 9.7 m into a drawn street without this gate saying a word.
    # Frozen occupancy, not a refusal: the six roofs already standing in one are named in
    # WEST_DIVISION_CORRIDOR_OCCUPANTS and owned by T-1570, and the fifth cannot arrive
    # quietly. A slot re-dealt off a corridor leaves this set, which is the assertion that
    # T-1545's release actually cleared what it claimed to.
    omitted = omitted_street_corridors()
    in_omitted = set()
    for sid, poly in polygons:
        street, depth = intrusion(poly, omitted)
        if street:
            in_omitted.add((sid, street))
    if in_omitted != WEST_DIVISION_CORRIDOR_OCCUPANTS:
        arrived = sorted(f"{sid} in {omitted[street]['name']}"
                         for sid, street in in_omitted - WEST_DIVISION_CORRIDOR_OCCUPANTS)
        left = sorted(f"{sid} in {omitted[street]['name']}"
                      for sid, street in WEST_DIVISION_CORRIDOR_OCCUPANTS - in_omitted)
        raise SystemExit(
            "the West parcel no longer stands in the street corridors the platted "
            "corridor layer omits as T-1545 measured it"
            + (f"; arrived: {', '.join(arrived)}" if arrived else "")
            + (f"; left: {', '.join(left)}" if left else "")
            + ". A roof that ARRIVED is a placement in a drawn roadway and must be "
              "re-dealt off it; one that LEFT is a release, and this set records it.")

    from heightfield import Heightfield  # noqa: PLC0415
    field = Heightfield.load(DATA / "terrain" / "epochs" / "e1834_harbor_cut")
    if field is None:
        raise SystemExit("West recipe cannot validate: committed heightfield is missing")

    # The released half stands on the ground T-1416 built, so the release reads the box
    # rather than trusting the note that says it arrived. This is the retired
    # instantiation block's condition, asked of the committed field every run.
    spec = load(DATA / "terrain" / "epochs" / "e1834_harbor_cut" / "terrain_spec.json")
    if float(spec["grid"]["e_min_m"]) > REQUIRED_WEST_BOX_E:
        raise SystemExit(
            f"the committed terrain box starts at E {spec['grid']['e_min_m']:g} m and "
            f"the West parcel was released onto ground reaching E {REQUIRED_WEST_BOX_E:g} m. "
            "Re-extend the field or re-impose the recipe's instantiation block; do not "
            "leave thirty-five roofs standing off the edge of it.")

    # The recipe's fourth terrain rule — "do not place a roof in the two conjectural
    # west-prairie swales until their alignments are reviewed after the west terrain
    # extension; move the roof rather than flattening the swale" — was reviewed and
    # ANSWERED by retiring the alignments (T-1460, owner, 2026-09-29). Neither swale
    # grades the ground any more, so there is no corridor for a roof to stand in and
    # nothing here to measure. What is gated instead is the retirement: if a
    # west-prairie swale is ever graded back into the field, eight of this parcel's
    # roofs are inside one again on ground nobody re-read, and the rule the owner
    # answered is being asked a second time without him.
    returned = sorted(sw["id"] for sw in spec.get("swales", [])
                      if sw["id"].startswith("west_prairie_"))
    if returned:
        raise SystemExit(
            f"the terrain spec grades {', '.join(returned)} again — T-1460 retired both "
            "conjectural west-prairie swales to the record (they are in "
            "not_modelled_in_this_box, dossier zone 18), and eight of this parcel's "
            "roofs were seated on the ground that ruling left flat. Re-read the "
            "occupancy and take the owner's ruling back to him before re-grading it.")

    for sid, poly in polygons:
        heights = [field.height(e, n) for e, n in poly]
        if not all(field.covers(e, n) for e, n in poly):
            raise SystemExit(f"{sid} falls outside modelled terrain")
        if min(heights) < -.10:
            raise SystemExit(f"{sid} intersects the authoritative water side of the terrain")
        if max(heights) - min(heights) > .35:
            raise SystemExit(f"{sid} spans {max(heights) - min(heights):.2f} m of relief; "
                             "its walls would not share the walker surface")


def split_placements(recipe: dict) -> tuple[list[dict], list[dict]]:
    """The two halves the retired instantiation block cut the parcel into.

    Both halves build now. The split survives because it is what `dealing_order()`
    keeps: the first half carries the sequence numbers its roofs were dealt, baked and
    reviewed on, and a released slot may not take one of them.
    """
    first, released = [], []
    for row in recipe["placements"]:
        (first if float(row["center_local_enu_m"][0]) >= WEST_TERRAIN_LIMIT_E
         else released).append(row)
    return first, released


def dealing_order(recipe: dict) -> list[dict]:
    """Every placement, in the order `seq` is dealt over.

    Recipe order within each half, the half built under the hold first. Sorting the
    parcel by easting or by id instead would renumber the twenty committed roofs and
    redeal their finish, roof condition and age state for no reason but the arrival of
    their neighbours.
    """
    first, released = split_placements(recipe)
    return first + released


def records_from_inputs() -> list[dict]:
    inventory, recipe, datum = load(INVENTORY_PATH), load(RECIPE_PATH), load(DATA / "datum.json")
    rows = dealing_order(recipe)
    records = [make_record(row, i + 1, datum) for i, row in enumerate(rows)]
    deal_siding(records)
    validate(records, rows, inventory, recipe, datum)
    return records


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true",
                        help="report missing, changed, or extra West outputs")
    args = parser.parse_args()
    recipe = load(RECIPE_PATH)
    first, released = split_placements(recipe)
    records = records_from_inputs()
    # Every slot is derived, dealt and validated; the five the corporate boundary cannot
    # decide are then withheld from the tree. Deriving them and dropping them — rather
    # than never dealing them — is what keeps the other fifty byte-identical: `seq`, and
    # with it every roof's finish, condition and age state, is dealt over the whole
    # parcel exactly as the terrain hold dealt it.
    records = [r for r in records if r["id"] not in HELD_IDS]
    expected = {f"{r['id']}.json" for r in records}
    drift = []
    for record in records:
        path = STRUCTURES / f"{record['id']}.json"
        text = json.dumps(record, indent=2, ensure_ascii=False) + "\n"
        if args.check:
            if not path.exists():
                drift.append(f"{path.relative_to(ROOT)} is missing")
            elif path.read_text(encoding="utf-8") != text:
                drift.append(f"{path.relative_to(ROOT)} has drifted from the West recipe")
        else:
            path.write_text(text, encoding="utf-8")
    extras = sorted(p.name for p in STRUCTURES.glob(f"{PREFIX}*.json") if p.name not in expected)
    drift.extend(f"data/structures/{name} is outside the West parcel" for name in extras)
    if drift:
        print("WEST INFILL DRIFT")
        for item in drift:
            print(f"  - {item}")
        return 1
    principal = sum(1 for r in records
                    if r["reconstruction"]["inventory_class"] == "principal_functional")
    mode = "verified" if args.check else "generated"
    print(f"{mode} {len(records)} inferred anonymous West Division records "
          f"({principal} principal, {len(records) - principal} ancillary); "
          f"{len(first)} dealt under the retired terrain hold and "
          f"{len(released) - len(CORRIDOR_HOLDS)} released onto the ground west of "
          f"E {WEST_TERRAIN_LIMIT_E:g} m; {len(CORRIDOR_HOLDS)} held by the recipe's "
          f"corridor hold ({len(STREET_ADJUSTMENTS)} slots set back off a platted "
          f"corridor, {len(WEST_DIVISION_CORRIDOR_OCCUPANTS)} still standing in one)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
