#!/usr/bin/env python3
"""The ten grain elevators of the 1871 scene, as structure records (T-3946).

    python3 tools/elevators_1871.py           # writes data/structures/<id>.json for each
    python3 tools/elevators_1871.py --check   # rebuilds in memory; fails if a record drifted

The owner, 2026-12-01: "there have to be a lot more buildings and other structures and
components and assets of the city that are missing and or need a facelift like the grain
silos ... make 1871 perfect". Until this ticket the elevators were primitive boxes in
data/landmarks/research.json (T-3859). Each is now a structure on the landmark_1871
archetype, composed here from one table so the ten share one reading of the type and each
keeps its own numbers, and the research entries are withdrawn (years []).

THE TYPE, as the pictures show it.
- The 1859 Harper's Weekly engraving of the Illinois Central's depot (Central A and B,
  harpers_weekly_1859_illinois_central_depot) draws the river-mouth elevators as a tall
  central bin house rising out of two lean-to "shoulders" (the working floors along the
  track and the dock), the bin house under its own steep gable, the gable ends clad in
  horizontal boards with a column of small windows, the boiler house's tall stack beside
  A, a small lantern on B's ridge. That is the `shouldered` form, and the reconstructed
  form of the elevators no picture shows.
- John Carbutt's stereograph No. 195 (loc_stereo_1s47911_carbutt_cnw_elevator) shows the
  North-Western's elevator beside its passenger depot: a long windowless body in fine-coursed
  brick, its timber cribbing's tie-rod plates in columns through the wall, a moulded eave, and
  the cupola (the scale and garner floors) set on it along part of its length with small
  shuttered windows in staggered pairs. That is the `brick` form, used for the Galena
  elevator only.

WHAT EACH STANDS ON. Andreas, vol. 2, p. 373 (the tables "Elevators destroyed by fire" and
"Elevators remaining, October 9, 1871") gives each one's proprietors, the road it received
from and its nominal capacity; pp. 373-376 the dates and the Central elevators' sizes (B,
"100 by 300 feet on the ground"). A footprint no source gives is sized from the capacity at
the Central elevators' own ratio (about 50 bushels to the square foot of ground, the bins
some 60 feet deep), and its heights from the engraving's proportions: reconstructed, and
said so in each record and in L-1871-grain-elevators-3946.

WHERE. Each stands on the 1871 plan's river (data/context/1871/plan.json `rivers`), its
river face on the dock line (`DOCK_M` off the channel's centre, inside the plan's generic
quays) and its siding on the land side, centred on a station along the river that the
record's note argues. A position no source states is reconstructed and bounded by the fire:
an elevator Andreas lists as standing after the fire stands outside the burnt district
(data/fire/1871.json zones), one he lists as burned inside it.

The records are written whole by this tool (it owns them); edit the table, not the files.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLAN = ROOT / "data/context/1871/plan.json"
DATUM = ROOT / "data/datum.json"
OUT = ROOT / "data/structures"
TICKET = "T-3946"
LIBERTY = "L-1871-grain-elevators-3946"

#: the river face's distance from the channel's centreline (m): the plan's channel is 60-65 m
#: wide and its generic quays reach about 50 m out; the elevators stood at the dock's edge
DOCK_M = 38.0
FT = 0.3048

A = "andreas_1885_v2"
HARPER = "harpers_weekly_1859_illinois_central_depot"
CARBUTT = "loc_stereo_1s47911_carbutt_cnw_elevator"
MITCHELL = "mitchell_1870_chicago_map"
COLBERT = "colbert_chamberlin_1871_great_conflagration"
CHART = "usace_chicago_harbor_august_1869"

TABLE_DESTROYED = "p. 373, the table 'Elevators destroyed by fire, October 9, 1871'"
TABLE_REMAINING = "p. 373, the table 'Elevators remaining, October 9, 1871'"

# Each elevator. at: river id, a point near which it stands (plan local metres), the bank
# side ("left"/"right" of the river's point order: main stem west to east, South Branch
# north to south), and `shift` metres along the river. W across, L along (m). eave: the
# shoulders' outer wall; sh: where the shoulders meet the bin house; tw: the bin house's
# width; te: its eave; tr: its gable's rise. Every number not marked from a picture or
# Andreas is reconstructed (the record says which).
ELEVATORS = [
    {
        "id": "central_elevator_a_1871", "name": "Illinois Central Elevator A",
        "form": "shouldered", "at": ["frame", [1524.04, 65.5], 3.69],
        "W": 100 * FT, "L": 200 * FT, "eave": 9.5, "sh": 16.5, "tw": 17.0, "te": 23.5, "tr": 3.6,
        "engine": {"end": "S", "w": 24.0, "d": 12.0, "eave": 6.0, "stack": 26.0},
        "legs": 3, "doors": 6, "cars": 2, "lantern": False,
        "capacity": 700000, "proprietors": "J. & E. Buckingham", "received": "Illinois Central R. R. and Canal",
        "built": [1856, "attested", "'The first year [1855-56] they put up an elevator with a capacity of 700,000 bushels, designating it by the letter \"A\"' (Andreas vol. 2, p. 374)."],
        "fate": "burned", "table": TABLE_DESTROYED,
        "picture": HARPER,
        "size_note": "Andreas gives the elevator rebuilt on the same ground in 1873 as '100 by 200 feet on the ground' (vol. 2, p. 374); the 1871 house is taken at that size (inferred). Its heights are the engraving's proportions to that width: the shoulders' wall 9.5 m, the bin house 17 m wide to its eave at 23.5 m, its ridge 27 m.",
        "where": "On the Illinois Central's ground at the mouth of the river, its south bank, west of B.",
        "pos_grade": "inferred",
        "pos_note": "Andreas: Sturges and the Buckinghams 'leased from the Illinois Central Railroad the ground where the Central elevators now stand' (vol. 2, p. 374), at the mouth; the engraving draws A to the west of B behind the railway's depot. T-4005 set it where the Corps of Engineers' chart of August 1869 draws a house of its size (35 by 65 m on the chart, 1 inch to 300 feet): on the pier between the railway's two slips, its long side north and south along them, a little west of B. The chart is set on the 1871 plan by one shift (L-1871-river-mouth-slips-4005), so its spot is good to some tens of metres.",
    },
    {
        "id": "central_elevator_b_1871", "name": "Illinois Central Elevator B",
        "form": "shouldered", "at": ["frame", [1599.48, 3.72], 5.18],
        "W": 100 * FT, "L": 300 * FT, "eave": 16.0, "sh": 21.5, "tw": 15.2, "te": 34.0, "tr": 3.0,
        "engine": {"end": "S", "w": 9.0, "d": 12.0, "eave": 6.0, "stack": 30.0},
        "legs": 4, "doors": 9, "cars": 3, "lantern": True,
        "capacity": 1600000, "proprietors": "J. & E. Buckingham", "received": "Illinois Central R. R. and Canal",
        "built": [1858, "attested", "'Two years later they built another, of equal size, which they called elevator \"B\"'; enlarged in 1869 'to a capacity of one million five hundred thousand bushels' (Andreas vol. 2, pp. 374-375)."],
        "fate": "survived", "table": TABLE_REMAINING,
        "picture": HARPER,
        "size_note": "'Elevator \"B\" is 100 by 300 feet on the ground' (Andreas vol. 2, p. 375). Its heights are the 1859 engraving's proportions to its 100-foot width (the shoulders' wall 16 m, the bin house 15 m wide to its eave at 34 m, its ridge 37 m, the small lantern on the ridge); the engraving was made ten years before the 1869 enlargement, so its length is Andreas's and its height the picture's.",
        "where": "On the Illinois Central's ground at the mouth of the river, its south bank, east of A.",
        "pos_grade": "inferred",
        "pos_note": "Beside A at the mouth on the railway's ground (Andreas vol. 2, p. 374), east of it as the engraving draws them; 'the Illinois Central elevator, just north of the once magnificent depot of the company', the one building left standing there (p. 739). T-4005 set it where the Corps of Engineers' chart of August 1869 draws a house beside the railway's east slip, at that slip's head, its long side north and south along the slip's east wall; the chart draws it about 200 feet long, before the 1869 enlargement Andreas gives, so its south end is the chart's and it runs on north along the slip to its 300 feet. Davis's 1871 view draws the Central elevator (his key 1) so, its long side to the lake front and its end at the water. The chart is set on the 1871 plan by one shift (L-1871-river-mouth-slips-4005), so its spot is good to some tens of metres.",
    },
    {
        "id": "galena_elevator_1871", "name": "Galena Elevator",
        "form": "brick", "at": ["main_stem", [392, 132], "left", 0.0],
        "W": 80 * FT, "L": 150 * FT, "eave": 21.0, "cw": 17.0, "ce": 28.5, "cl": 0.72, "tr": 1.6,
        "engine": {"end": "E", "w": 8.0, "d": 10.0, "eave": 5.5, "stack": 26.0},
        "legs": 2, "doors": 4, "cars": 2, "lantern": False,
        "capacity": 450000, "proprietors": "Munger, Wheeler & Co.", "received": "C. & N. W. R. W., Galena Div., and Canal",
        "built": [1854, "attested", "'That year [1854], the Galena elevator was built as well as the Munger & Armour warehouse, on North Water Street, on the Galena & Chicago Union Railroad track' (Andreas vol. 2, p. 374)."],
        "fate": "burned", "table": TABLE_DESTROYED,
        "picture": CARBUTT,
        "size_note": "Its long side and cupola are Carbutt's photograph's (the brick body to its moulded eave, the cupola set on it along most of its length, small shuttered windows in staggered pairs); its 80 by 150 feet are reconstructed from its 450,000 bushels.",
        "where": "On the river lots between North Water Street and the river, between Wells and LaSalle streets, on the North-Western's (the old Galena road's) track east of its Wells Street depot.",
        # T-4093: the bank falls 1.47 m from the track to the river face under its walls; bedded at
        # its lowest corner the car doors stood half in the ground and could not be walked into.
        "underpinning": {"kind": "fieldstone", "sill_clear_m": 0.05, "confidence": "reconstructed",
                         "note": "T-4093. The committed 1871 ground stands at 3.20 m along the track and falls to 1.73 m at the river face under the elevator's walls, so bedded at its lowest corner, as every building is, its car doors stood 1.47 m in the ground on the track side. An elevator's working floor was level with the car floors' siding and its river face stood on the dock wall; the sill is carried 0.05 m over the highest ground on stone down to the river side's foot. The stone is reconstructed: no picture shows the elevator's foot."},
        "pos_grade": "reconstructed",
        "pos_note": "Andreas puts it on North Water Street on the Galena road's track (vol. 2, p. 374). Carbutt photographed the North-Western's elevator from that track looking west to the railway's passenger depot, with no other elevator between them; it is set as the westernmost of the North Water Street pair, on the river lots between Wells and LaSalle streets, with Munger & Armour's next east between LaSalle and Clark (their order is otherwise unrecorded). Mitchell's 1870 map letters 'Elevator' on the river lots from Wells Street east toward Clark (data/traces/mitchell_1870_reprojection.json); nothing places an elevator at the foot of Dearborn Street, where Andreas has the Adams Mills (vol. 2, p. 333). Moved by T-3946 from east of LaSalle Street, where its first draft stood on LaSalle's line to the river.",
        "identify": "The photograph's caption calls it the C. & N. W. R. R.'s elevator, beside the railway's passenger depot; of the two elevators Andreas puts on that track, the Galena elevator is the one that bore the road's name. That it is this one and not Munger & Armour's is inferred.",
    },
    {
        "id": "munger_armour_elevator_1871", "name": "Munger & Armour's Elevator",
        "form": "shouldered", "at": ["main_stem", [513, 132], "left", 0.0],
        "W": 90 * FT, "L": 150 * FT, "eave": 13.0, "sh": 18.0, "tw": 13.0, "te": 27.0, "tr": 3.0,
        "engine": {"end": "W", "w": 8.0, "d": 10.0, "eave": 5.5, "stack": 26.0},
        "legs": 2, "doors": 5, "cars": 2, "lantern": False,
        "capacity": 600000, "proprietors": "Munger, Wheeler & Co.", "received": "C. & N. W. R. W., Galena Div., and Canal",
        "built": [1856, "attested", "'In the winter of 1855-56 Munger & Armour built an improved steam elevator' (Andreas vol. 2, p. 374)."],
        "fate": "burned", "table": TABLE_DESTROYED,
        "picture": None,
        "size_note": "No picture of it is known. Its 90 by 150 feet are reconstructed from its 600,000 bushels, its form and heights the Central elevators' as the 1859 engraving draws them.",
        "where": "On the river lots between North Water Street and the river, between LaSalle and Clark streets, on the North-Western's track.",
        "pos_grade": "reconstructed",
        "pos_note": "Andreas puts it on North Water Street on the Galena road's track (vol. 2, p. 374); Mitchell's 1870 map letters 'Elevator' on the river lots from Wells Street east toward Clark. The spot, between LaSalle and Clark with the Galena elevator to its west, is the project's. Moved by T-3946 (owner's report, 2026-12-01) from the foot of Dearborn Street, where T-3859's massing and this record's first draft stood across North Dearborn's line: no source puts an elevator there, and Andreas has the Adams Mills, a brick flour mill, on the river lot just west of Dearborn (vol. 2, p. 333).",
    },
    {
        "id": "wheeler_elevator_franklin_1871", "name": "Hiram Wheeler's Elevator",
        "form": "shouldered", "at": ["main_stem", [160, 30], "right", 0.0], "dock": 34.0,
        "W": 80 * FT, "L": 120 * FT, "eave": 12.0, "sh": 16.5, "tw": 12.0, "te": 25.0, "tr": 2.8,
        "engine": {"end": "E", "w": 7.0, "d": 9.0, "eave": 5.0, "stack": 24.0},
        "legs": 2, "doors": 4, "cars": 1, "lantern": False,
        "capacity": 400000, "proprietors": "Munger, Wheeler & Co.", "received": "C. & N. W. R. W., Galena Div., and Canal",
        "built": [1859, "attested", "'Hiram Wheeler built a new elevator and established himself in the business in 1859' (Andreas vol. 2, p. 374)."],
        "fate": "burned", "table": TABLE_DESTROYED,
        "picture": None,
        "size_note": "No picture of it is known. Its 80 by 120 feet are reconstructed from its 400,000 bushels, its form and heights the Central elevators' as the 1859 engraving draws them.",
        "where": "At the foot of Franklin Street on the main river, on the river lot just west of the street's end.",
        "pos_grade": "inferred",
        "pos_note": "Hiram Wheeler 'moved thence to the foot of Franklin Street, where he rented the Gibbs & Griffin elevator' (Andreas vol. 2, p. 374), on the south bank, where T-3859 set it; T-3946 moved it a few metres west, off Franklin Street's line, onto the river lot beside the street's end, and set its river face 34 m off the channel's centre so it clears the street. Andreas's table has it receiving from the North-Western's Galena division, whose track ran on the north bank, so the north bank at the foot of North Franklin Street is the other reading, but the North-Western's depot and freight house fill that bank (northwestern_wells_depot_1871, northwestern_freight_1871). South Water Street's platted corridor laps it by about 12 m, and that lap is refused rather than repaired: the 1871 plan (Mitchell's 1870 map) does not carry South Water Street west of Franklin Street, Mitchell draws the river lots there down to the water, and Andreas puts the elevator at the foot of Franklin Street (vol. 2, p. 374). Its river face already stands on the dock line, so the only way out of the corridor, about 12 m north, is into the river.",
    },
    {
        "id": "national_elevator_1871", "name": "National Elevator",
        "form": "shouldered", "at": ["south_branch", [12, -880], "right", 0.0],
        "W": 60 * FT, "L": 100 * FT, "eave": 10.0, "sh": 14.0, "tw": 9.5, "te": 21.0, "tr": 2.6,
        "engine": {"end": "S", "w": 7.0, "d": 8.0, "eave": 5.0, "stack": 22.0},
        "legs": 2, "doors": 3, "cars": 1, "lantern": False,
        "capacity": 250000, "proprietors": "Vincent, Nelson & Co.", "received": "Chicago & Alton R. R. and Canal",
        "built": [1867, "attested", "'They built the National Elevator in 1867 ... Their first elevator, built in 1867, had a storage capacity for 250,000 bushels' (Andreas vol. 2, p. 375)."],
        "fate": "burned", "table": TABLE_DESTROYED,
        "picture": None,
        "size_note": "No picture of it is known (the fire-proof brick and iron National of 1872 was its successor, not it). Its 60 by 100 feet are reconstructed from its 250,000 bushels, its form and heights the Central elevators' as the 1859 engraving draws them.",
        "where": "The West Side, south of Adams Street bridge by the river, north of the Fort Wayne depot.",
        "pos_grade": "inferred",
        "pos_note": "Moved by T-3946 from between Washington and Madison streets, where T-3859 first set it: 'The National Elevator ... stood on the site of their present elevator, south of Adams-street bridge' (Andreas vol. 2, p. 705), 'on Block 70, south of the bridge, near the river', where the Saturday fire set it alight several times and it did not burn (p. 706); the Journal had it 'just north of the Fort Wayne depot' (p. 737). Set on the west bank just south of the bridge.",
    },
    {
        "id": "illinois_river_elevator_1871", "name": "Illinois River Elevator",
        "form": "shouldered", "at": ["south_branch", [-110, -327], "right", 0.0],
        "W": 60 * FT, "L": 80 * FT, "eave": 9.5, "sh": 13.5, "tw": 9.0, "te": 20.0, "tr": 2.6,
        "engine": {"end": "N", "w": 7.0, "d": 8.0, "eave": 5.0, "stack": 22.0},
        "legs": 1, "doors": 3, "cars": 1, "lantern": False,
        "capacity": 200000, "proprietors": "Edward Hempstead", "received": "Canal",
        "built": [1865, "attested", "'Finley & Ballard ... built the Illinois River Elevator, and commenced business in 1865' (Andreas vol. 2, p. 374)."],
        "fate": "survived", "table": TABLE_REMAINING,
        "picture": None,
        "size_note": "No picture of it is known. Its 60 by 80 feet are reconstructed from its 200,000 bushels, its form and heights the Central elevators' as the 1859 engraving draws them. It took its grain from the canal boats only, so its siding is the dock's tramway rather than a railway's.",
        "where": "The West Side, on the South Branch near the west end of Madison Street bridge.",
        "pos_grade": "reconstructed",
        "pos_note": "The Journal: across the river from the distilleries at the east end of Madison Street bridge stood the Oriental Mills, and 'if the fire crossed the river it would sweep the Illinois River elevator, the Eagle Iron Works, and perhaps the whole West Side' (Andreas vol. 2, p. 737); set north of the mills on the west bank, where T-3859 first set it.",
    },
    {
        "id": "rock_island_elevator_a_1871", "name": "Rock Island Elevator A",
        "form": "shouldered", "at": ["south_branch", [313, -1994], "left", 12.0],
        "W": 100 * FT, "L": 170 * FT, "eave": 13.0, "sh": 18.5, "tw": 14.0, "te": 28.0, "tr": 3.0,
        "engine": {"end": "N", "w": 8.0, "d": 10.0, "eave": 5.5, "stack": 26.0},
        "legs": 3, "doors": 5, "cars": 2, "lantern": False,
        "capacity": 750000, "proprietors": "Flint, Thompson & Co.", "received": "C., R. I. & P. R. R. and Canal",
        "built": [1856, "attested", "'Rock Island Elevator \"A\", with a capacity for 750,000 bushels, was completed in 1856' (Andreas vol. 2, p. 375)."],
        "fate": "survived", "table": TABLE_REMAINING,
        "picture": None,
        "size_note": "No picture of it is known. Its 100 by 170 feet are reconstructed from its 750,000 bushels, its form and heights the Central elevators' as the 1859 engraving draws them.",
        "where": "On the South Branch's east bank, south of Taylor Street, on the Rock Island's track.",
        "pos_grade": "reconstructed",
        "pos_note": "Moved by T-3946 from between Van Buren and Harrison streets, where T-3859 first set it: Andreas lists both Rock Island elevators standing after the fire (vol. 2, p. 373), and the burnt district ran along the east bank of the South Branch down to Taylor Street (p. 740), so they stood south of it. Set on the east bank between Taylor and Twelfth streets, where the Rock Island's line ran south along the river; the spot is the project's.",
    },
    {
        "id": "rock_island_elevator_b_1871", "name": "Rock Island Elevator B",
        "form": "shouldered", "at": ["south_branch", [400, -2262], "left", 0.0],
        "W": 100 * FT, "L": 280 * FT, "eave": 15.0, "sh": 20.5, "tw": 15.0, "te": 32.0, "tr": 3.0,
        "engine": {"end": "N", "w": 8.0, "d": 10.0, "eave": 5.5, "stack": 28.0},
        "legs": 4, "doors": 8, "cars": 3, "lantern": True,
        "capacity": 1250000, "proprietors": "Flint, Thompson & Co.", "received": "C., R. I. & P. R. R. and Canal",
        "built": [1863, "attested", "'In 1863, Rock Island Elevator \"B\" was built, with storage capacity for 1,250,000' (Andreas vol. 2, p. 375)."],
        "fate": "survived", "table": TABLE_REMAINING,
        "picture": None,
        "size_note": "No picture of it is known. Its 100 by 280 feet are reconstructed from its 1,250,000 bushels, its form and heights the Central elevators' as the 1859 engraving draws them.",
        "where": "On the South Branch's east bank, south of Twelfth Street, on the Rock Island's track.",
        "pos_grade": "reconstructed",
        "pos_note": "Moved by T-3946 from between Harrison and Polk streets, where T-3859 first set it: standing after the fire (Andreas vol. 2, p. 373), so south of the burnt district's line at Taylor Street (p. 740). Set south of A on the east bank; the spot is the project's.",
    },
    {
        "id": "armour_dole_elevator_1871", "name": "Armour, Dole & Co.'s Elevator (C., B. & Q. Elevator A)",
        "form": "shouldered", "at": ["south_branch", [337, -2091], "right", -14.0],
        "W": 100 * FT, "L": 270 * FT, "eave": 15.0, "sh": 20.5, "tw": 15.0, "te": 32.0, "tr": 3.0,
        "engine": {"end": "S", "w": 8.0, "d": 10.0, "eave": 5.5, "stack": 28.0},
        "legs": 4, "doors": 8, "cars": 3, "lantern": True,
        "capacity": 1250000, "proprietors": "Armour, Dole & Co.", "received": "C., B. & Q. R. R.",
        "built": [1860, "attested", "The Burlington's 'first elevator (\"A\"), capacity 850,000 bushels, in 1860 ... Elevator \"A\" was enlarged to 1,250,000 bushels in 1867' (Andreas vol. 2, p. 375)."],
        "fate": "survived", "table": TABLE_REMAINING,
        "picture": None,
        "size_note": "No picture of it is known. Its 100 by 270 feet are reconstructed from its 1,250,000 bushels, its form and heights the Central elevators' as the 1859 engraving draws them.",
        "where": "On the South Branch's west bank, south of the burnt West Division, on the Burlington's track.",
        "pos_grade": "reconstructed",
        "pos_note": "Moved by T-3946 from the west bank at Taylor Street, where T-3859 first set it, inside the ground the fire burned: Andreas lists both of the firm's Burlington elevators standing after the fire (vol. 2, p. 373), so it is set on the west bank south of the burnt West Division, north of West Twelfth Street and clear of it; the spot is the project's.",
    },
]


# ------------------------------------------------------------------------------------------
# where
# ------------------------------------------------------------------------------------------

def _nearest(pts, q):
    best = None
    acc = 0.0
    for a, b in zip(pts, pts[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy)
        t = max(0.0, min(1.0, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (L * L)))
        x, y = a[0] + t * dx, a[1] + t * dy
        d = math.hypot(q[0] - x, q[1] - y)
        if best is None or d < best[0]:
            best = (d, acc + t * L)
        acc += L
    return best[1]


def _at(pts, s):
    acc = 0.0
    for a, b in zip(pts, pts[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        if acc + L >= s or b is pts[-1]:
            t = max(0.0, min(1.0, (s - acc) / L))
            return (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])), ((b[0] - a[0]) / L, (b[1] - a[1]) / L)
        acc += L


def place(e, rivers, datum):
    """The footprint's origin (its river face's upstream corner in the frame) and bearing."""
    if e["at"][0] == "frame":
        # T-4005: set by its centre and the bearing of its long side (the v-axis); its water
        # face (u = 0) is the west side, on the slip, its siding (u = W) the east.
        (ce, cn), bearing = e["at"][1], e["at"][2]
        t = math.radians(bearing)
        nl = (math.cos(t), -math.sin(t))
        v = (math.sin(t), math.cos(t))
        W, L = e["W"], e["L"]
        o = (ce - nl[0] * W / 2 - v[0] * L / 2, cn - nl[1] * W / 2 - v[1] * L / 2)
        return {"local": (round(o[0], 2), round(o[1], 2)), "rotation": round(bearing % 360.0, 2),
                "utm": (round(o[0] + datum["origin_utm_e"], 3), round(o[1] + datum["origin_utm_n"], 3)),
                "v": v, "nl": nl}
    rid, near, side, shift = e["at"]
    pts = rivers[rid]
    s = _nearest(pts, near) + shift
    c, t = _at(pts, s)
    left = (-t[1], t[0])
    nl = left if side == "left" else (-left[0], -left[1])      # toward the land
    theta = math.degrees(math.atan2(-nl[1], nl[0])) % 360.0     # u-axis = nl (buildings.js)
    v = (-nl[1], nl[0])                                         # the frame's v-axis
    W, L = e["W"], e["L"]
    dock = e.get("dock", DOCK_M)
    o = (c[0] + nl[0] * dock - v[0] * L / 2, c[1] + nl[1] * dock - v[1] * L / 2)
    return {"local": (round(o[0], 2), round(o[1], 2)), "rotation": round(theta, 2),
            "utm": (round(o[0] + datum["origin_utm_e"], 3), round(o[1] + datum["origin_utm_n"], 3)),
            "v": v, "nl": nl}


def compass_end(e, pl):
    """Which end of the frame (S: v = 0, N: v = L) lies toward a compass word."""
    want = {"N": (0, 1), "S": (0, -1), "E": (1, 0), "W": (-1, 0)}[e["engine"]["end"]]
    v = pl["v"]
    return "N" if v[0] * want[0] + v[1] * want[1] > 0 else "S"


# ------------------------------------------------------------------------------------------
# the composition
# ------------------------------------------------------------------------------------------

def _split(total, first, step=12.0):
    """A wall's height cut into storeys: a first storey, then equal floors no taller than `step`."""
    rest = total - first
    n = max(1, math.ceil(rest / step - 1e-9))
    out = [round(first, 3)] + [round(rest / n, 3)] * n
    out[-1] = round(total - math.fsum(out[:-1]), 3)
    return out


def _win(w=0.8, h=1.0, sill=None, st=None):
    o = {"kind": "flat", "w": w, "h": h, "hood": "none"}
    o["sill"] = sill if sill is not None else max(0.6, (st or 3.0) * 0.45)
    return o


def composition(e, pl):
    W, L = round(e["W"], 2), round(e["L"], 2)
    conf_form = "attested" if e["picture"] else "reconstructed"
    blocks, timbers, slabs, chimneys = [], [], [], []
    wall = "brick_cream" if e["form"] == "brick" else "clapboard_bare"
    door = {"kind": "door_flat", "w": 2.6, "h": 3.2, "sill": 0.0, "hood": "none"}
    dock_door = {"kind": "door_flat", "w": 2.2, "h": 2.8, "sill": 0.6, "hood": "none"}

    if e["form"] == "shouldered":
        eave, sh, tw, te, tr = e["eave"], e["sh"], e["tw"], e["te"], e["tr"]
        rise_full = (sh - eave) * (W / 2) / ((W - tw) / 2)
        body_st = _split(eave, 4.2)
        blocks.append({
            "name": "the working floors and the shoulders' lean-to roofs over the bins' foot",
            "box": [0, 0, W, L], "storeys": body_st, "wall": wall, "trim": "wood_trim",
            "confidence": conf_form,
            "cornice": {"kind": "light", "proj": 0.25, "material": "wood_trim"},
            "roof": {"kind": "gable", "h": round(rise_full, 3), "eave": 0.45, "covering": "shingle", "ridge": "y"},
            "faces": {
                "E": {"bays": {"n": e["doors"], "margin": 6.0},
                      "storeys": [door] + [None] * (len(body_st) - 1)},
                "W": {"bays": {"n": e["legs"] * 2 + 1, "margin": 5.0},
                      "storeys": [dock_door] + [None] * (len(body_st) - 1)},
                "S": {"bays": {"n": 3, "margin": W / 4},
                      "storeys": [None] + [_win(st=h) for h in body_st[1:]]},
                "N": {"bays": {"n": 3, "margin": W / 4},
                      "storeys": [None] + [_win(st=h) for h in body_st[1:]]},
            },
        })
        # the bin house rising through the shoulders, proud of the ends by a hand's breadth
        x0, x1 = round((W - tw) / 2, 3), round((W + tw) / 2, 3)
        hidden = round(sh - eave + 0.4, 3)
        upper = _split(te - eave - hidden, 0.0, step=4.2)[1:]
        tst = [hidden] + upper
        win_t = [None] + [_win(0.75, 1.0, st=h) for h in upper]
        blocks.append({
            "name": "the bin house and its cupola floors (garners, scales, the distributing floor)",
            "box": [x0, -0.25, x1, round(L + 0.25, 3)], "z0": eave, "storeys": tst, "wall": wall, "trim": "wood_trim",
            "confidence": conf_form,
            "cornice": {"kind": "light", "proj": 0.3, "material": "wood_trim"},
            "roof": {"kind": "gable", "h": tr, "eave": 0.4, "covering": "shingle", "ridge": "y"},
            "faces": {
                "S": {"bays": {"n": 1}, "storeys": win_t},
                "N": {"bays": {"n": 1}, "storeys": win_t},
                "E": {"bays": {"n": max(3, round(L / 9)), "margin": 4.0}, "storeys": [None] + [None] * (len(upper) - 1) + [_win(0.8, 1.0, st=upper[-1])]},
                "W": {"bays": {"n": max(3, round(L / 9)), "margin": 4.0}, "storeys": [None] + [None] * (len(upper) - 1) + [_win(0.8, 1.0, st=upper[-1])]},
            },
        })
        top = te + tr
        if e.get("lantern"):
            cx, cy = W / 2, L / 2
            blocks.append({
                "name": "the lantern on the ridge", "box": [round(cx - 1.6, 3), round(cy - 2.2, 3), round(cx + 1.6, 3), round(cy + 2.2, 3)],
                "z0": round(te + tr - 0.6, 3), "storeys": [2.6], "wall": wall, "trim": "wood_trim", "confidence": conf_form,
                "roof": {"kind": "hip", "h": 1.2, "eave": 0.25, "covering": "shingle"},
                "faces": {k: {"bays": {"n": 1}, "storeys": [_win(0.7, 1.1, sill=0.9)]} for k in ("S", "N", "E", "W")},
            })
            top += 2.6
        leg_top = eave + 1.0
    else:   # the brick North-Western elevator of Carbutt's photograph
        eave, cw, ce, tr = e["eave"], e["cw"], e["ce"], e["tr"]
        body_st = _split(eave, 4.2)
        blocks.append({
            "name": "the bin house, brick-walled round its timber cribbing",
            "box": [0, 0, W, L], "storeys": body_st, "wall": wall, "trim": "wood_trim", "confidence": "attested",
            "cornice": {"kind": "bracketed", "proj": 0.55, "material": "wood_trim"},
            "roof": {"kind": "gable", "h": 1.6, "eave": 0.2, "covering": "tin_dark", "ridge": "y"},
            "faces": {
                "E": {"bays": {"n": e["doors"], "margin": 6.0}, "storeys": [door] + [None] * (len(body_st) - 1)},
                "W": {"bays": {"n": e["legs"] * 2 + 1, "margin": 5.0}, "storeys": [dock_door] + [None] * (len(body_st) - 1)},
                "S": "blank", "N": "blank",
            },
        })
        # the cupola: set back from the track side, along the east part of the length
        cl = round(L * e["cl"], 3)
        x0, x1 = round(W - 1.2 - cw, 3), round(W - 1.2, 3)
        far = compass_end({"engine": {"end": "E"}}, pl)
        y0, y1 = (round(L - cl, 3), L) if far == "N" else (0.0, cl)
        cst = [0.9] + _split(ce - eave - 0.9, 0.0, step=4.3)[1:]
        stag = [None] + [{"kind": "flat", "w": 0.75, "h": 1.05, "sill": 1.1 if k % 2 else 1.9, "hood": "none"} for k in range(len(cst) - 1)]
        blocks.append({
            "name": "the cupola: the scale and garner floors over the bins", "box": [x0, y0, x1, y1], "z0": eave,
            "storeys": cst, "wall": wall, "trim": "wood_trim", "confidence": "attested",
            "cornice": {"kind": "light", "proj": 0.35, "material": "wood_trim"},
            "roof": {"kind": "gable", "h": tr, "eave": 0.3, "covering": "tin_dark", "ridge": "y"},
            "faces": {
                "E": {"bays": {"n": max(4, round(cl / 6.5)), "margin": 3.0}, "storeys": stag},
                "W": {"bays": {"n": max(4, round(cl / 6.5)), "margin": 3.0}, "storeys": stag},
                "S": {"bays": {"n": 2, "margin": cw / 3}, "storeys": stag},
                "N": {"bays": {"n": 2, "margin": cw / 3}, "storeys": stag},
            },
        })
        if e["id"] == "galena_elevator_1871":
            # T-4473. The track face alone is seen in Carbutt No. 195. Along it the
            # visible sashes centre near x 128, 257, 374 and 471 on the 1400 px crop.
            # Continue their pitch by one bay off the near edge, without a shutter.
            centres = [1.0, 7.7, 14.25, 21.1, 27.55]
            east = blocks[-1]["faces"]["E"]
            east["bays"] = {"at": centres}
            east["storeys"] = [None] + [{"kind": "flat", "w": 1.0, "h": 1.45, "sill": sill, "hood": "none"}
                                    for sill in (0.57, 0.05)]
            blocks[-1]["note"] = ("Carbutt No. 195 shows pale panels over dark gaps on the track face and two closed lower shutters "
                                  "at the far end. The near bay beyond the crop, the pale paint and the shutter positions on 8 October are reconstructed.")
            for i, v in enumerate(centres[1:], 1):
                for row, head in enumerate((23.92, 26.7)):
                    # Horizontal meeting rail between the two leaves of each closed pair.
                    shut = row == 0 and i >= 3
                    bottom = head - (1.45 if shut else 0.76)
                    for lo, hi, out, mat in ((bottom, head + 0.05, 0.07, "wood_white"),
                                             (head - 0.78, head - 0.72, 0.11, "wood_trim")):
                        timbers.append({"box": [x1, round(v - 0.56, 3), round(x1 + out, 3), round(v + 0.56, 3)],
                                        "z": [round(lo, 3), round(hi, 3)], "material": mat, "confidence": "inferred",
                                        "sources": [CARBUTT], "note": "Shutter and cross rail scaled from No. 195 on the track face."})
        # the cribbing's tie-rod plates, small dark squares in columns up the wall (the
        # photograph's enlargement: dots, not stripes; T-3946 photo-match first drew each
        # column as one full-height line), and a pale downpipe one bay in from the end
        for fx, out in ((W, 0.05), (0.0, -0.05)):
            for k in range(1, int(L // 4.6)):
                v = round(k * 4.6, 3)
                z = 5.0
                while z < eave - 1.0:
                    timbers.append({"box": [round(fx + min(0, out), 3), round(v - 0.11, 3), round(fx + max(0, out), 3), round(v + 0.11, 3)],
                                    "z": [round(z, 2), round(z + 0.22, 2)], "material": "iron", "confidence": "attested"})
                    z += 2.4
            timbers.append({"box": [round(fx + min(0, 2 * out), 3), 2.2, round(fx + max(0, 2 * out), 3), 2.4],
                            "z": [0.3, round(eave - 0.4, 3)], "material": "wood_trim", "confidence": "attested"})
        top = ce + tr
        leg_top = eave - 1.0

    # the engine house and its stack, at the end the record names
    en = e["engine"]
    end = compass_end(e, pl)
    ex0, ex1 = round(W - en["w"], 3), W
    ey0, ey1 = (round(-en["d"], 3), 0.0) if end == "S" else (L, round(L + en["d"], 3))
    pict_engine = e["id"] == "central_elevator_a_1871"
    blocks.append({
        "name": "the engine house", "box": [ex0, ey0, ex1, ey1], "storeys": [en["eave"]], "wall": "brick_red",
        "trim": "wood_trim", "confidence": "attested" if pict_engine else "reconstructed",
        "roof": {"kind": "gable", "h": 2.0, "eave": 0.3, "covering": "tin_dark", "ridge": "x"},
        "faces": {"S" if end == "S" else "N": {"bays": {"n": 2, "margin": 2.0}, "storeys": [{"kind": "segment", "w": 1.1, "h": 2.2, "sill": 1.2, "hood": "none"}]},
                  "W": {"bays": {"n": 1}, "storeys": [{"kind": "door_flat", "w": 1.4, "h": 2.6, "sill": 0.0, "hood": "none"}]}},
    })
    sx, sy = round(ex0 + en["w"] / 2, 3), round(ey0 + 1.6 if end == "S" else ey1 - 1.6, 3)
    if pict_engine:
        # T-4473. After the harbour chart put A's engine at the opposite local
        # end, retain the original lateral distance from the seen gable's left edge.
        sx = round(W - sx, 3)
        blocks[-1]["note"] = ("The south engine house stays on the chart-aligned ground. Its stack is inferred 12 m from "
                              "the west eave, scaling the plume over the near gable in Harper’s Weekly, 1859.")
    chimneys.append({"at": [sx, sy], "w": 1.8, "d": 1.8, "z0": 0.0, "h": en["stack"], "material": "brick_wall",
                     "confidence": "attested" if pict_engine else "reconstructed"})
    chimneys.append({"at": [sx, sy], "w": 2.1, "d": 2.1, "z0": round(en["stack"] - 0.9, 3), "h": 0.5, "material": "brick_wall",
                     "confidence": "attested" if pict_engine else "reconstructed"})

    # the marine legs on the river face: a leg's trunk hung from the house, its boot lowered
    # toward a vessel's hatch, and the spout that loads her
    for k in range(e["legs"]):
        v = round(L * (k + 1) / (e["legs"] + 1), 3)
        timbers.append({"box": [-1.5, round(v - 0.55, 3), -0.1, round(v + 0.55, 3)], "z": [2.2, round(leg_top, 3)],
                        "material": "wood_trim", "confidence": "reconstructed"})
        timbers.append({"box": [-1.7, round(v - 0.75, 3), 0.0, round(v + 0.75, 3)], "z": [round(leg_top, 3), round(leg_top + 1.4, 3)],
                        "material": "boards" if wall != "brick_cream" else "wood_trim", "confidence": "reconstructed"})
        zt = round(leg_top - 3.5, 3)
        slabs.append({"pts": [[-0.2, round(v + 1.0, 3), zt], [-0.2, round(v + 1.5, 3), zt], [-7.5, round(v + 1.5, 3), 4.2], [-7.5, round(v + 1.0, 3), 4.2]],
                      "t": 0.35, "material": "wood_trim", "confidence": "reconstructed"})

    # the siding along the land side: its ties and rails, the length of the house and beyond
    tu = round(W + 3.2, 3)
    a, b = [tu, round(-18.0, 3)], [tu, round(L + 18.0, 3)]
    timbers.append({"line": [a, b], "every": 0.9, "w": 0.22, "depth": 2.5, "z": [0.0, 0.14], "material": "wood_trim", "confidence": "reconstructed"})
    for d in (-0.72, 0.72):
        timbers.append({"line": [a, b], "d": d, "w": 0.07, "depth": 0.07, "z": [0.14, 0.26], "material": "iron", "confidence": "reconstructed"})
    # freight cars standing at the doors, their roofs and running gear
    for k in range(e["cars"]):
        v0 = round(L * (k + 0.5) / max(1, e["cars"]) - 4.3, 3)
        blocks.append({"name": "a box car at the doors", "box": [round(tu - 1.4, 3), v0, round(tu + 1.4, 3), round(v0 + 8.6, 3)], "z0": 1.05,
                       "storeys": [2.55], "wall": "clapboard", "trim": "wood_trim", "confidence": "reconstructed",
                       "roof": {"kind": "gable", "h": 0.3, "eave": 0.12, "covering": "tin_dark", "ridge": "y"},
                       "faces": {"E": {"bays": {"n": 1}, "storeys": [{"kind": "door_flat", "w": 1.6, "h": 1.95, "sill": 0.2, "hood": "none"}]},
                                 "W": {"bays": {"n": 1}, "storeys": [{"kind": "door_flat", "w": 1.6, "h": 1.95, "sill": 0.2, "hood": "none"}]}}})
        timbers.append({"box": [round(tu - 1.1, 3), round(v0 + 0.4, 3), round(tu + 1.1, 3), round(v0 + 8.2, 3)], "z": [0.32, 1.05],
                        "material": "iron", "confidence": "reconstructed"})

    comp = {
        "confidence": conf_form,
        "tint": {"clapboard": [0.42, 0.2, 0.14]},
        "fire": fire_block(e),
        "blocks": blocks, "chimneys": chimneys, "timbers": timbers, "slabs": slabs,
    }
    return comp, top


def fire_block(e):
    if e["fate"] == "survived":
        return {"fate": "survived", "left": "whole", "sources": [A],
                "note": f"Listed among the elevators remaining on 9 October 1871 (Andreas vol. 2, {e['table']})."}
    out = {"fate": "burned", "left": "walls" if e["form"] == "brick" else "nothing", "sources": [A],
           "note": f"Listed among the elevators destroyed by the fire (Andreas vol. 2, {e['table']})."}
    if e["id"] == "national_elevator_1871":
        out["time"] = "1871-10-09T02:30"
        out["note"] += " 'At half-past two o'clock, the National elevator, just north of the Fort Wayne depot ... [was] one sheet of flame' (the Journal, Andreas p. 737)."
    return out


# ------------------------------------------------------------------------------------------
# the record
# ------------------------------------------------------------------------------------------

def _graded(node, picture):
    """Attested means a source states it (audit_confidence): every attested part of the
    composition names the picture it is drawn from; with no picture it is reconstructed."""
    if isinstance(node, dict):
        if node.get("confidence") == "attested" and not node.get("sources"):
            if picture:
                node["sources"] = [picture]
            else:
                node["confidence"] = "reconstructed"
        for v in node.values():
            _graded(v, picture)
    elif isinstance(node, list):
        for v in node:
            _graded(v, picture)
    return node


def record(e, rivers, datum):
    pl = place(e, rivers, datum)
    comp, top = composition(e, pl)
    _graded(comp, e["picture"])
    W, L = round(e["W"], 2), round(e["L"], 2)
    en = e["engine"]
    end = compass_end(e, pl)
    poly = [[0, 0], [W, 0], [W, L], [0, L]]
    if end == "S":
        poly = [[0, 0], [round(W - en["w"], 3), 0], [round(W - en["w"], 3), -en["d"]], [W, -en["d"]], [W, L], [0, L]]
    else:
        poly = [[0, 0], [W, 0], [W, round(L + en["d"], 3)], [round(W - en["w"], 3), round(L + en["d"], 3)], [round(W - en["w"], 3), L], [0, L]]
    srcs = [A] + ([e["picture"]] if e["picture"] else [])
    tbl = f"Andreas vol. 2, {e['table']}: {e['name'].split(' (')[0]}, {e['proprietors']}, receiving from the {e['received']}, nominal capacity {e['capacity']:,} bushels."
    pict = {HARPER: "the 1859 Harper's Weekly engraving of the Illinois Central's depot (Library of Congress LC-USZ62-65013)",
            CARBUTT: "John Carbutt's stereograph No. 195, 'Directors Car, Elevator and Depot, C. & N. W. R. R.' (Library of Congress LC-DIG-stereo-1s47911)"}.get(e["picture"])
    research = (f"{e['name'].upper()}, built by {TICKET} for the 1871 scene. {tbl} {e['built'][2]} "
                + (f"It is built to {pict}. " if pict else "No picture of it is known; it is built in the form the pictures of the Central and North-Western elevators show. ")
                + (e.get("identify", "") + " " if e.get("identify") else "")
                + "Every elevator in Chicago had 'one side fronting navigable water, the other adjoining their tracks' (Andreas vol. 2, p. 373): the marine legs and spouts on its river face, the siding and car doors on its land side, the engine house and stack at one end.")
    rec = {
        "id": e["id"], "name": e["name"], "archetype": "landmark_1871",
        "function": {"value": "grain_elevator", "confidence": "attested", "sources": [A],
                     "note": tbl},
        "built": {"value": e["built"][0], "confidence": e["built"][1], "sources": [A], "note": e["built"][2]},
        "research_note": research,
        "phases": [{
            "id": "elevator_1871",
            "documented_range": {
                "from": f"{max(e['built'][0], 1866)}-01-01", "to": "1871-10-09" if e["fate"] == "burned" else "1871-12-31",
                "confidence": "inferred", "sources": [A],
                "note": f"Built {e['built'][0]} (Andreas vol. 2, pp. 374-375); "
                        + ("destroyed by the fire of 8-9 October 1871 (p. 373)." if e["fate"] == "burned" else "standing after the fire (p. 373).")
                        + " The phase opens no earlier than 1866, the form the 1871 scene shows."},
            "position": {
                "utm_e": pl["utm"][0], "utm_n": pl["utm"][1], "rotation_deg": pl["rotation"],
                "symbolic_location": e["where"], "confidence": e["pos_grade"],
                "sources": ([A, CHART, MITCHELL] if e["at"][0] == "frame" else [A, MITCHELL]) + ([e["picture"]] if e["picture"] == CARBUTT else []),
                "note": e["pos_note"] + (f" Its water face is on the slip's wall, its siding on the side away from it. The footprint's origin is local E {pl['local'][0]} N {pl['local'][1]}."
                                         if e["at"][0] == "frame" else
                                         f" Its river face is on the dock line {e.get('dock', DOCK_M):g} m off the channel's centre on the 1871 plan's river (traced from Mitchell's 1870 map), its long side along the bank. The footprint's origin is local E {pl['local'][0]} N {pl['local'][1]}."),
                "derivation": {"method": "not_derivable",
                               "reason": ("Set by tools/elevators_1871.py where the Corps of Engineers' 1869 chart draws it (data/traces/harbor_1869/), the chart set on the 1871 plan by the shift L-1871-river-mouth-slips-4005 states; the chart has no absolute registration to recompute it from."
                                          if e["at"][0] == "frame" else
                                          f"Set on the 1871 plan's river line by tools/elevators_1871.py from the station its note argues; no traced frontage for the 1871 city is in data/traces/street_control.json to recompute it from.")},
            },
            "footprint": {
                "polygon": poly, "confidence": "attested" if e["id"] == "central_elevator_b_1871" else ("inferred" if e["id"] == "central_elevator_a_1871" else "reconstructed"),
                "sources": srcs, "note": e["size_note"] + f" The engine house adjoins at its {'south' if en['end'] == 'S' else {'N': 'north', 'E': 'east', 'W': 'west'}[en['end']]} end, on the land side."},
            "form": {
                "composition": {
                    "value": comp, "confidence": "attested" if e["picture"] else "reconstructed", "sources": srcs,
                    "note": (f"{e['name']}, built by {TICKET} ({tbl}). "
                             + ("Its form is the picture's; " if e["picture"] else "Its form is the type the 1859 engraving of the Central elevators shows; ")
                             + "the marine legs, the siding with its cars, and the engine house where no picture shows them are reconstructed, as the period's elevators had them. "
                             + f"Its top stands {round(top, 1)} m. Liberty {LIBERTY}.")},
                "wall_material": {
                    "value": "Brick round the timber cribbing, a tin roof" if e["form"] == "brick" else "Weathered horizontal boarding on the timber cribbing, a shingle roof",
                    "confidence": "inferred" if e["picture"] else "reconstructed", "sources": srcs,
                    "note": ("Fine horizontal coursing with the tie-rod plates of the cribbing in columns of small dark squares through it, and a pale downpipe near the corner (Carbutt's photograph, monochrome); a buff brick, its tone reconstructed."
                             if e["form"] == "brick" else
                             "The engraving draws the gable ends in horizontal boards; the boarding's grey and the shingles are reconstructed. No iron cladding is attested for any elevator before the fire."),
                    "geometry": "simplified"},
            },
            **({"underpinning": e["underpinning"]} if e.get("underpinning") else {}),
            "build_note": f"Built {TICKET} (2026-12-01): the elevator stands in the 1871 scene on the landmark_1871 archetype, replacing T-3859's primitive massing (data/landmarks/research.json, withdrawn).",
        }],
    }
    return rec


def build_all():
    plan = json.loads(PLAN.read_text())
    rivers = {r["id"]: r["points"] for r in plan["rivers"]}
    datum = json.loads(DATUM.read_text())
    out = {}
    for e in ELEVATORS:
        rec = record(e, rivers, datum)
        sys.path.insert(0, str(ROOT / "generators"))
        from archetypes import landmark_1871_params as lp   # refuse what the generator would
        lp.from_phase(rec["phases"][0], rec)
        out[e["id"]] = json.dumps(rec, indent=1, ensure_ascii=False) + "\n"
    return out


def off_the_streets(out):
    """Each footprint against the 1871 context's carriageways (build_landmarks.Plan, the test the
    landmarks pass): an elevator may front the river, never stand across a street's line to it
    (owner's report 2026-12-01: T-3859's Galena massing stood across North Dearborn)."""
    sys.path.insert(0, str(ROOT / "tools"))
    import build_landmarks as bl
    plan = bl.Plan(bl.load(ROOT / "data/context/1871.json"))
    datum = json.loads(DATUM.read_text())
    bad = []
    for sid, text in out.items():
        ph = json.loads(text)["phases"][0]
        th = math.radians(ph["position"]["rotation_deg"])
        oe, on = ph["position"]["utm_e"] - datum["origin_utm_e"], ph["position"]["utm_n"] - datum["origin_utm_n"]
        pts = [[oe + u * math.cos(th) + v * math.sin(th), on - u * math.sin(th) + v * math.cos(th)]
               for u, v in ph["footprint"]["polygon"]]
        hit = plan.on_carriageway(pts)
        if hit:
            bad.append(f"elevators_1871: {sid} stands on a carriageway ({hit[0]} to {hit[1]})")
    return bad


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--where", action="store_true", help="print each one's local placement")
    a = ap.parse_args(argv)
    out = build_all()
    if a.where:
        plan = json.loads(PLAN.read_text())
        rivers = {r["id"]: r["points"] for r in plan["rivers"]}
        datum = json.loads(DATUM.read_text())
        for e in ELEVATORS:
            print(e["id"], place(e, rivers, datum)["local"], place(e, rivers, datum)["rotation"])
    streets = off_the_streets(out)
    for line in streets:
        print(line)
    bad = len(streets)
    for sid, text in out.items():
        p = OUT / f"{sid}.json"
        if a.check:
            if not p.exists() or p.read_text() != text:
                print(f"elevators_1871 --check: {p.relative_to(ROOT)} is not what the table builds — run python3 tools/elevators_1871.py")
                bad += 1
        else:
            p.write_text(text)
    if a.check:
        print("elevators_1871 --check: ok" if not bad else f"elevators_1871 --check: {bad} problem(s)")
        return 1 if bad else 0
    print(f"elevators_1871: wrote {len(out)} records")
    return 1 if streets else 0


if __name__ == "__main__":
    sys.exit(main())
