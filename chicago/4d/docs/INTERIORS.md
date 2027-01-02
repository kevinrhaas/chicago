# Interiors — the plan contract

**Owner, 2026-12-07:** walkable, interactive, photographic interiors for every building,
1871 first and every scene year after it, kept fast in the browser. The programme is band
7D of the queue (T-4055 to T-4100). This page is the contract an interior is written to
(T-4055). Read it before writing a generator, a room recipe or a renderer that draws a room.

## Three tiers

| tier | what a visitor gets | grade |
|---|---|---|
| fake rooms | a lit room seen through every window of every building, drawn by a shader from a cubemap atlas of the room kinds (T-4076, T-4077) | `reconstructed` |
| generated interiors | every building can be entered and walked: its plan is generated from its kit, footprint and storeys by the room library and the generator, seeded by its id (T-4062 to T-4084) | `reconstructed`, or `inferred` where an 1868-9 Sanborn sheet gives use, storeys and construction (T-4085) |
| authored interiors | the landmarks' rooms built to their engravings and descriptions (T-4086 onward), under the image gate | `attested` where pictured |

A building is ONE walkable space. Rooms are cells for drawing and lighting: a visitor sees
from one room into the next through open portals, and the street only through windows and
open doors.

## The plan

One JSON document per building, `schema: "interior-plan/1"`, generated at publish (rule 4:
mesh from data by command) and shipped in the same 500 m tile packs as the town.
`interiors/lib/plan.mjs` is the check; `interiors/samples/commercial_3_attached.plan.json`
is a plan laid out by hand at the `commercial_3` template size that passes it.

**Frame.** The same as the context kit's (`data/context/1871/kit.json`, `coordinates`):
metres; `x` across the width, +X; `z` from the front wall at `-depth/2` to the back wall at
`+depth/2` (the front faces −Z); `y` up from the base of the walls. Points are `[x, z]`.
The renderer places the plan with the building's own sidecar transform, as it places the
building (GLB-CONTRACT.md: placement comes from the sidecar).

| field | meaning |
|---|---|
| `building`, `kit`, `year`, `library` | the building's id, its kit template, the scene year, and the room library the plan draws on (`rooms-1871`, `rooms-1835`, …) |
| `attached` | the building stands in an attached row: its flank bays are party wall |
| `footprint` | `width_m`, `depth_m`, `eave_m`, as the building record gives them |
| `levels[]` | ground first: `index`, `floor_m` (above the base), `height_m` (floor to floor). Storey heights follow the exterior's own `storey_bands` |
| `rooms[]` | `id`, `level`, `kind` (a room-library kind), `polygon` (simple, either winding, inside the footprint; L-shapes, bays and alcoves are polygons, not boxes), `ceiling` {`form`: flat, coved, sloped, mansard, vaulted, open_joists or void; `height_m`; on a storey `cove_m`, `cove_run_m`, `low_m`, `fall` (T-4080)}, `spans_levels` for a double-height room, `chimney` {`edge`}: a chimney breast's face |
| `portals[]` | `id`, `kind`, `rooms` (two ids, or one and `"outside"`), `edge` (two points along a wall of each room), `sill_m`, `head_m`, `state` (open, closed, ajar, fixed), and `exterior` {`side`, `floor`, `bay`} when it answers an opening drawn outside |
| `rooms[].sunk_m`, `rooms[].steps` | a room whose floor lies `sunk_m` (up to 2 m) under its level's, and the steps that climb out of it {`polygon`, `risers`, `tread_m`, `width_m`}, inside the room, along the edge of each walked portal to the higher floor (T-4100) |
| `stairs[]` | `id`, `from` and `to` {`level`, `room`}, `polygon` (the flight's outline, inside the room at its foot and the room at its head, where the well is cut), `width_m`, `risers`, `tread_m` |
| `slots[]`, `lamps[]`, `fittings[]` | what stands in a room: `id`, `room`, `at`, and `tags`, which the anachronism gate reads |
| `grade`, `sources` | on the plan and on every room, portal and stair: `attested`, `inferred` or `reconstructed`; anything above `reconstructed` names sources that resolve in `data/sources/` |
| `evidence` | on a plan a source lifts: the `source`, the `reading` and `sheet` it was read from, the date the source `describes` beside the `scene` year, and what it read (T-4085) |

**Portal kinds.** `doorway`, `archway`, `sliding_doors` and `open` join rooms on one level
and can be walked through; `street_door` is walked in from outside; `window` and
`hoist_door` are seen through; `stair_well` and `void` join levels by sight; `blind` is a
party-wall bay.

**What the check refuses** (each a sentence naming the element): rooms that overlap on a
level or leave the footprint; a room under 1.2 m²; a room that cannot be reached from a
street door; a portal that is not along a wall of each room it joins, or narrower than its
kind allows; a walked portal with a sill over 0.25 m or a head under 1.9 m; a stair that
does not climb exactly one level, whose risers fall outside 0.14-0.22 m or treads outside
0.22-0.34 m, whose run does not fit its outline, or whose foot or head is not inside its
rooms; a flight standing over the flight below (headroom); a room under a sunk floor, steps
that do not climb its drop or a walked portal between two floors that no steps meet (a
portal's sill and head are measured over the higher floor); a grade above `reconstructed`
with no source; and, given the building's exterior, an opening drawn outside with no
portal inside, or a portal that is not where the opening is drawn.

## The outside, answered

`interiors/lib/exterior.mjs` reads the same rules that draw the outside: `storeyBands` and
`bayKind` are ports of `storey_bands` and `bay_kind` in `generators/city_context_emit.py`,
and `tools/test_interiors_plan.mjs` holds them to the generator's answers for every kit
template. `exteriorOpenings(template, building)` lists every bay of every storey with its
kind and its edge, so every window seen from the street has its window inside, every shop
front its glass and every door its doorway. Since T-4071 a window's or a shop front's edge,
sill and head are the glass its atlas cell paints (`GLASS_PX`, below), not a nominal size.

## The anachronism gate (T-4057)

`interiors/anachronisms/<year>.json` lists what may not stand in a room on that scene
date, each entry with tags, the year it first existed, a grade, a reason and its sources.
`interiors/lib/anachronism.mjs` refuses any slot, lamp or fitting carrying a listed tag.
1871 starts with Eastlake furniture (1872), the telephone (1876) and the incandescent
lamp (1879); the list grows with the room library, and only with a source that dates the
thing. Lists for 1812, 1835 and 1904 come with their room sets (T-4099, T-4100).

## Liberty

Generated interiors are recorded as `L-interiors-generated-4055` in LIBERTIES.md: every
room of a generated interior is `reconstructed` unless a source lifts it.

## The generator (T-4062, T-4064, T-4065)

`interiors/lib/generate.mjs` plans a business block with a shop below (frame_shop and
commercial_2 to commercial_6: 9,526 buildings in 1871) from its kit template, footprint
and storeys, drawing its room kinds from `interiors/library/rooms-1871.json`.

- **Seeded by the building's id.** The same building always gets the same plan; a plan
  that cannot be laid out or fails the check is drawn again from `id:1`, `id:2`, ….
- **Walls on bay lines.** Partitions stand only on the lines between the bays the outside
  is drawn in, so no wall cuts a window.
- **The program.** Below: a sales room behind the shop front, a back store behind it with
  the loading doors, and (most often) a counting room partitioned off it, which makes the
  back store an L. Above: a front room, a stair hall along one flank, rooms beside the
  hall grouped from one to three bays (offices on the first floor, upper rooms above,
  joined by doors or sliding doors), and a loft at the back where the hoist door opens.
- **Stairs.** Each storey's flight stands at the other end of the hall from the flight
  below, so none stands over another; a hall too short for that takes a dog-leg. Risers
  are at most 0.2 m with 0.26 m treads, steepened toward 0.22 m only where the hall is
  short.
- **The outside answered.** Openings are read in the template's frame and scaled with the
  building, as the town draws it; the shop door and glass fill the bay between the
  pilasters, as `city_context_emit.py` draws the storefront.

`tools/test_interiors_generate.mjs` plans every 1871 shop block, checks each plan again
against its building's own openings, and prints the failure rate (none failed at
2026-12-07). Drawing a plan is T-4066, walking it T-4067 and furnishing it T-4073, below.

## The house generator (T-4081)

`interiors/lib/house.mjs` plans every house and cottage (timber_cottage, timber_house,
timber_hip, brick_cottage, brick_rowhouse, brick_mansard and villa_hip: 39,549 buildings
in 1871) with the hall, parlor, sitting room, dining room, kitchen and chamber kinds of
the same library. It is seeded and reseeded as the shop generator is.

The outside draws a house's front door in the middle front bay and its back door in the
middle back bay, so two plans fit:

- **Centre hall.** A hall the width of the middle bay runs from the front door to the
  kitchen, with the stair against one of its walls, a front and a back room on either
  side (double parlors open to each other through sliding doors), and the kitchen across
  the back. Upstairs, chambers on either side, one over the kitchen, and sometimes a small
  chamber over the front of the hall. It needs rooms of 2.4 m on both sides of the hall,
  so only the wider houses take it.
- **Front parlour.** The front door opens straight into a parlor the width of the house,
  as in the city's narrow cottages. Behind it a side hall along one flank holds the stair,
  with rooms beside it (a sitting room, then a dining room next the kitchen) and the
  kitchen across the back. A one-storey cottage either keeps a narrow side passage or has
  none, its rooms running one behind another with their doors off one flank.

A brick or stone house is lit by gas in its parlor, sitting room, dining room and hall; a
frame house, every kitchen and every chamber by an oil lamp.

A side hall entered from the street needs a front door in a flank bay, which the outside
does not draw; that plan waits for it. Rooms under the roof are below (T-4082).

A house whose storeys are drawn under 2.5 m floor to floor, or whose front door is drawn
under 0.58 m, cannot be planned, and `tools/test_interiors_house.mjs` would name it. Until
T-4102 the outside drew 566 brick_rowhouses and four narrow villa_hips so; it now draws
none, and every house plans (2026-12-08). A street door may be as narrow as a narrow house
front draws it (0.58 m; 0.59 m is the narrowest a timber_hip is drawn with).

A house's principal floor stands at its stoop's or porch's landing, 0.34 to 1.36 m up (T-4102,
below): the outside draws the front door from the landing and the walls over a stone
foundation, and steps up to the back door.

## The rooms of a house (T-4078)

The room library's v2 for a house: the entry and stair hall (`house_hall`), the front parlour
and the double parlour behind it (`parlor`, opened to the back room through `sliding_doors`
in the centre-hall plan), the dining room, the kitchen and its ell, the bedrooms (`chamber`),
the roof chambers (`garret`, `attic_chamber`), the servant's room, the water closet and the
privy. Each kind names in `basis` the records registered to cross-check it: the Clarke House
booklet's hall, staircase and double parlour (p. 6) and its bedrooms upstairs (p. 7), the
household guide of 1869 (Beecher and Stowe), Vaux (1857), Woodward (1869) and Bicknell (1872).
No page or plate of the four books has been read here, so every kind stays `reconstructed`
with `sources: []`, as the furniture kit's bases do; `basis` is its cross-check, not its proof.

- **The kitchen ell.** An 1871 house is drawn as one block, so its kitchen range is the back
  range. In a house of three bays or more whose flank bay is at least 1.8 m wide, about half
  the time (`ELL_SHARE` 0.55) that bay is partitioned off the kitchen on its bay line as the
  back kitchen (`kitchen_ell`: sink bench, tubs, water pail, wood box), through a door from the
  kitchen; the back door stays the kitchen's. A door already in that stretch of the kitchen's
  front wall (a side hall's, along that flank) opens into the ell instead. 1,919 of the 4,942
  houses `tools/test_interiors_early.mjs` samples have one (2026-12-12).
- **Over the ell.** On the first floor, most often (`OVER_ELL_SHARE` 0.8), a brick or stone
  house has its bath room and water closet there (`water_closet`), where the range's boiler and
  the city's water reach, and a frame house its servant's room (`servants_room`), each through
  a door from the chamber over the kitchen, which keeps a door of its own from the chamber in
  front of it where the side hall's door now opens into the room over the ell. No flight to
  the roof stands in a water closet (`lib/roof.mjs`). Of the sample, 761 servant's rooms and
  75 water closets.
- **The privy.** A recipe only: the yard privy over its vault, with a peg shelf by its door.
  The 1871 town draws no yard outbuildings, so no plan holds one; it waits for the outside to
  draw one, as the side hall waits for its door. Its seat waits for a piece of its own (the
  kit's plank bench would stand in the 2.4 m kept clear inside an outside door).
- **Its own seed.** The ell is drawn from `<seed>:ell`, so a house without one is planned byte
  for byte as before; with one, its rooms under the roof may be laid out again round it.

`tools/test_interiors_house_rooms.mjs` renders each of the ticket's kinds standalone (a room
of that kind alone, entered from a hall 1.6 m deep or, the hall and the privy, from outside,
a window in its back): planned and checked, furnished with its first group in (the bed, the
stove, the water closet), dressed, modelled for 1871 and assembled into the meshes the page
draws, in node. It then holds the placer to the ell's place and doors in every eighth house,
and furnishes a sample of the houses with an ell: every room still walked from the street. A
frame drawn in a browser is not part of it: no headless browser is installed where it was
written.

## Stables, sheds, warehouses and works (T-4084)

`interiors/lib/works.mjs` plans every stable, industrial_shed, warehouse and factory
(9,970 buildings in 1871; frame_shop, a store with rooms above, is a shop block). These
are open floors: each storey one room the size of the building, its loading and hoist
doors where the outside draws them. On the ground a small room stands against one flank
between the end walls, so it takes no loading door: a harness room in a stable, a
counting room in a shed, warehouse or works. An open stair climbs against the other
flank, each flight at the other end from the one below. A frame stable is planned as a
stable or a workshop, as its kit's name ("Frame stable or workshop") has it.

Every kit is now planned by exactly one generator, and `tools/test_interiors_works.mjs`
holds that.

**The rooms of work (T-4079).** A frame stable is now drawn, the same one every time, as a
stable (45 %), a livery (15 %), a smithy (12 %) or a workshop (28 %). A livery's cross wall
stands on a side bay line with at least 4.0 m of carriage floor inside the street doors and
3.5 m of stalls behind, an archway through it; one too short for both is a stable. Where a
stable's roof stands high enough (roof.mjs `roofTooLow`), its roof is a hay loft: the floor
under 1.0 m of headroom and more, climbed by a flight along the ridge under 2.0 m of
clearance, kept off the street door and the harness room. The top storey of a warehouse is
its hoist floor, a geared crab by the hoist doors; a works' floors run their lathes
along the windows from line shafting under the joists, driven from a boiler room (two bays
wide where a bay is under 3.6 m) against the flank with a boiler and engine. The kinds are
`stable_floor`, `carriage_floor`, `tack_room`, `hay_loft`, `forge_floor`, `hoist_floor`,
`factory_floor` and `boiler_room` in `rooms-1871.json`, each reconstructed and citing what
the repo holds (the 1868-9 Sanborn key, Edwards' 1871 directory headings, Andreas' plate of
Wright's livery and his water works boiler rooms); none shows such a room's inside. New
pieces (anvil, boiler, steam engine, lathe, line shafting, hoist crab) are the `plant` family
in `models.mjs`. `tools/test_interiors_work_rooms.mjs` builds each kind standalone, as the
door does (`prepareEntry`, no page or browser), and holds it sourced, furnished with its own
pieces and walked through; every hay loft (1,556 in 1871) stands at least 2.1 m under its
ridge and has a flight up.

**What the contract asks of an opening.** A window or hoist door is only seen through, so
it answers whatever the outside draws, down to the 0.28 m glass of a small dormer (T-4071). A door
a visitor walks through must be at least 0.58 m wide with a head of at least 1.9 m.
Where the outside draws a building's doors smaller than that, the building cannot be
entered and is not planned. Until T-4102 that was 1,218 low stables (door heads drawn from
1.58 m), 812 narrow industrial_sheds (loading doors drawn from 0.49 m), one warehouse and
two factories; they are now drawn from size variants of their kits, and all 9,970 plan.
With the houses above, all 59,045 of the town's buildings plan (2026-12-08).

## The 1868-9 Sanborn sheets (T-4085)

`interiors/lib/sanborn.mjs` lifts a generated 1871 interior from `reconstructed` to
`inferred` where a registered sheet of D.A. Sanborn's 1868-9 insurance atlas
(`sanborn_1868_9_chicago_insurance_map`) draws its building. Sheets 9, 10 and 14 are
registered (T-4060); their footprints are read in `data/traces/sanborn_1868_9/inputs.json`
and projected by `tools/register_sanborn_1868_9.py` into `readings.json`: 396 footprints,
each with the storeys, construction (from the key's colours) and use the sheet prints. A
footprint's outline is the block the sheet's solid walls close around one 1871 building's
centre, read on the full-resolution scan; where the sheet leaves that point open (a street,
a yard, the Court House square) there is no reading.

A generated building whose centre falls inside a footprint is planned with the readings'
index (`sanborn` on `generatePlan`, `generateHousePlan` and `generateWorksPlan`). Its plan
is lifted only where the sheet agrees with the building the town draws: the same
construction (brick or stone against the sheet's brick, which includes its stone fronts;
timber against its frame), the same whole number of storeys, and a use the program draws (a
stable for the works generator; a bakery or billiard hall for a shop block; none lettered
for anything). The outside is not changed, so the interior must still fit it: a sheet that
disagrees lifts nothing and is counted instead. A lifted plan names the atlas and carries
`evidence` with the survey's date (1868-1869) beside the scene's (1871), so the reading is
never presented as certain for 1871 and never lifts anything to `attested`. Its rooms,
portals and stairs stay `reconstructed`, since an insurance map draws no partitions.

The census (`tools/test_interiors_sanborn_lift.mjs`), 2026-12-08: 430 generated buildings
stand inside a footprint, and 68 moved from reconstructed to inferred (commercial_3 15,
commercial_4 29, commercial_5 22, brick_mansard 1, villa_hip 1). The rest stay
reconstructed: 97 where the sheet shows more storeys than the town draws, 88 fewer, 79 frame
where the town draws masonry (44 of them on sheet 14, south of Monroe), 78 with no storey figure
legible, 12 with a half storey and 8 with a use the generators do not plan (two hotels,
a theatre, the Tribune, an engine house, marble works and the Custom House). Whether the 1871 town's downtown exteriors should
follow the sheets, so those interiors can follow them too, is the owner's to decide; this
ticket changes no kit, lot or exterior.

### Every building on the sheets, traced (T-4182)

T-4085's readings are the main block round each building the town already drew. T-4182 traces
every building a registered sheet draws: `data/traces/sanborn_1868_9/tracings/sheet_NN.json`
holds each outline the sheet's walls close, read on the full-resolution scan, with its
construction from the key's colours, its storeys (null with `figure` saying why: none found,
not legible, or two figures in one outline where the scan's party wall did not close) and any
printed name. `tools/register_sanborn_1868_9.py` projects them with their sheet's fit into
`tracings.json` and names the 1871 structures, town buildings and T-4085 readings each falls on;
`ledger.json` carries each sheet's counts. No generator reads `tracings.json` yet, so neither
the exteriors nor the interiors above change; T-4183 draws the town to it.

T-4182 also registers the sheets the town's named crossings could not hold (the owner asked,
2026-12-13). Two more kinds of control join T-4181's: a crossing of today's City centrelines
(`modern`, the lines the 1871 streets are drawn on) where the town draws the street unnamed or
the sheet letters an old name, and a pick on one street's centre line (`line`), which holds the
fit across that street only. A fit needs four controls and either two crossings, or one
crossing and three street lines; a sheet at the lumber districts' smaller scale carries its own
expected scale. This added the river-front depot grounds (sheet 12), Clark Street and Fourth
Avenue south of Twelfth (18), Clark from Sixteenth to Eighteenth (19), the South Branch lumber
district from Polk to Twelfth (21), the West Side slips by Twenty-second Street (24, 25), the
North Western car shops by Kinzie and Halsted (28) and the State and Clark Street strips on
15-17. Sheets 13, 22, 23 and 30 and the framed insets stay out, each with its reason in the
ledger; one is a disagreement for T-4183 (sheet 13 puts North Water Street east of St. Clair
some 50 m north of the town's).

### The exteriors follow the sheets (T-4113)

The owner chose on 2026-12-08 to match the sheets. `generators/city_1871_emit.py`
(`lay_sanborn`) now matches every generated 1871 building to the readings the same way
`sanbornIndex` does, and where a legible reading disagrees on storeys or construction it
redraws the building with a kit form of the same program (shop, works or house) that has the
sheet's storeys and its brick or frame, scaling the eave by the form's. Kit variants chosen
by `when: {"sheet_storeys": n}` (`data/context/1871/kit-recipe.json`) add the forms the kit
lacked: one-storey shops and stores, a three-storey frame shop, a four-storey town house, a
three-storey mansard, and a half storey drawn as a gable with a window in it
(`half_storey`, the cottage precedent) over one to four storeys. Every building that carries
a reading gets `sanborn` (the reading id) and `sheet_storeys`; `context/1871.json` records the
census under `sanborn_1868_9`, graded `inferred` and naming the atlas and the survey's date.
`tools/build_1871_street_walls.py` keeps those buildings' kit and eave when it restyles a row.
`sanbornAgreement` counts a half storey as drawn where the form has one.

The census, 2026-12-09: of the 362 buildings the sheets disagreed with, 276 are redrawn (274
for storeys, 2 for construction alone). 78 are left as drawn because no storey figure is
legible on the sheet, and 8 already had the sheet's storeys and construction and differ only
in use. 315 interiors are now `inferred`; the rest stay `reconstructed` with the 78
illegible readings and 37 whose lettered use the generators do not plan (hotels, engine
houses, the Custom House, a theatre, a hall, the Tribune, a school, and frame stables and
workshops on shop lots). The shop generator now plans a one-storey shop and a garret under a
pitched roof for these forms. The fronts `street_walls.json` adds to fill a row are not
generated buildings and are not checked against the sheets.

### The town drawn to the traced outlines (T-4183)

`generators/sanborn_draw_1871.py`, called from `lay_sanborn`, draws the 1871 town to T-4182's
traced outlines (`tracings.json`): each block's outlines are moved together onto the block the
drawn streets and walks leave (never a street moved; at most 25 m, a median of 2.2 m), a town
building an outline falls on takes the outline's rectangle where they differ by more than 2 m,
an outline the town lacked is added from the kit, and a lot the sheet draws empty or with
another building is cleared. Nothing is drawn onto a carriageway, walk, crossing, bridge deck,
quay or track (`tools/check_1871_buildings_off_ways.py`). Every building drawn to an outline
carries `sanborn` (the tracing id), and `sanbornIndex` now indexes by it, so each such interior
is planned with its own outline's reading. An outline smaller than the generated rooms plan
in (narrower than 4.8 m, shallower than 8.5 m; 12 m under a sheet's half storey over two, 17 m
for a works) is grown to that size back into its lot, its front line kept, and a redrawn
form's eave is kept at no less than 3 m a storey, so every one of them plans (10.5 m deep at
four storeys, so a dog-leg's flights land at both ends). A rectangle that laps a neighbour on the
town's lattice is cut back to the shared wall, by at most 1.5 m and never under those sizes
(`tools/check_city_1871.py`'s overlap rule), and one larger than 24 by 40 m is not drawn. A name the sheet
prints on a building (a firm, a hotel, a block) is kept as `sanborn_name`;
`tools/check_1871_sanborn_names.py` looks each up in Edwards 1871 (`names_1871.json`).
`data/traces/sanborn_1868_9/drawn_1871.json` lists every outline's outcome.

The census, 2026-12-18: 4,681 generated buildings are drawn to an outline, and 3,152 of their
interiors are `inferred` (315 before). The rest stay reconstructed: 1,288 with no storey figure
legible, 179 with a use the generators do not plan, 50 with a half storey no kit form draws
(built at the whole storeys below), 10 with no construction legible, one with more storeys
than any form draws and one frame building taller than any frame form.

## Rooms under the roof (T-4082)

`interiors/lib/roof.mjs` floors the roof of a house where the roof the outside draws can
hold a room: garrets under a gable or hip, attic chambers under a mansard. The roof is read
from the generator itself (`roofHeight()` and `dormers()` in `interiors/lib/exterior.mjs`
port `roof()` and the mansard dormers of `generators/city_context_emit.py`), and
`tools/test_interiors_plan.mjs` builds every kit template's mesh and checks the port to
1 cm, so a garret's slope is the slope seen from the street.

The level under the roof stands on the top storey's ceiling, at the eave, and its height
is the clear under the ridge (the ridge's outer height less 0.15 m of rafters and boards).
The contract marks it with `roof` (gable, hip or mansard): it must be the top level, at
least 2.25 m under the ridge, and a room's ceiling may rise to 0.15 m under the level's
height rather than the 0.3 m of a floor slab.

- **Rooms.** They fill the part of the floor with at least 1 m of headroom (the knee
  wall); a long roof is split on a side-bay line into two rooms, each at least 2.4 m long.
  A room's ceiling is its highest clear. A mansard's front attic chamber reaches out into
  its two dormers, whose windows the outside draws and the plan answers.
- **The flight up.** It stands where the roof gives 2 m of clear over the whole of it, 0.75
  or 0.8 m wide, along the ridge or across it, in any top-storey room but the parlor; in a
  hall it leaves a 0.9 m passage beside it. A door its foot would block slides along its
  wall, or is walled up where every room stays reachable without it.
- **No room.** A flat roof has none. Nor has a roof drawn too low to stand in (`roofTooLow()`):
  under 2.25 m at the ridge, without a floor 0.5 m wide and 1.2 m² in all under 2.1 m of
  clear (T-4102: the contract's least ceiling and least room, so a ridge just over 2.1 m
  does not make a room), or without a strip 0.75 m wide under 2 m of clear for the flight.
  The plan says why in `under_roof`, and it has no level under the roof and no flight up. A
  wall across the roof stands only where both rooms keep such a floor. Where no room below
  holds the flight on any draw, the last draw leaves the roof unfloored and says so;
  `tools/test_interiors_house.mjs` allows that for under 1 % of a kit's roofs.

Of the 39,549 houses (all of which plan, 2026-12-08), 25,979 have rooms under the roof:
every timber_house, brick_mansard and villa_hip but one timber_house, every frame cottage
drawn at one and a half storeys (below), and about a third of the other timber_cottages,
timber_hips and brick_cottages. Four keep their roof unfloored for want of a room below to
hold the flight (two timber_hips, one timber_cottage, one timber_house). The other 12,798
(5,339 one-storey timber_cottages, 7,072 timber_hips and 387 brick_cottages) are drawn with
roofs too low to stand in, and have no room or stair there. The flat-roofed brick_rowhouse
has none.

**Nothing too low to stand in (T-4102).** The owner, 2026-12-08: "nothing too low to stand in
should be possible all buildings should be able to be walked into". `tools/test_interiors_house.mjs`
(`tooLowToStand`) holds every planned house to the contract's least heights, read from the
roof as drawn where a room is under it: every storey 2.1 m clear, every room a 2.1 m ceiling
and, under the roof, a floor 0.5 m wide and 1.2 m² under 2.1 m of clear; every walked
doorway a 1.9 m head, with that much roof over both jambs; every flight 2.0 m of roof over
the whole of its outline, where it lands.

## Rooms that are not boxes (T-4080)

A room's outline was always any simple polygon, so an L-shaped room, a canted bay, an alcove,
a closet or a chimney breast is an outline, not a new kind of thing: the assembler triangulates
it, the walk bakes it cell by cell, and furnishing keeps every piece inside it. T-4080 adds what
an outline cannot say (`interiors/lib/shapes.mjs`, checked in `plan.mjs`):

- **Ceilings on a storey.** `ceiling.cove_m` on a `coved` or `mansard` ceiling is how far it
  comes down at the walls, `cove_run_m` how far in it reaches (the cove's own depth for
  `coved`, half of it for a mansard's canted sides); it follows only the walls the whole room
  stands inside of, so an L-shaped room's re-entrant walls keep the flat. A `sloped` ceiling
  falls `fall` (`+x`, `-x`, `+z` or `-z`) from `height_m` to `low_m`. They are the assembler's
  ceiling regions (`ceilingPlanes`), so walls, casings, windows and the walk's headroom read
  one ceiling. None may come under 2.1 m, and none is given under the roof, where the roof's
  own slopes are the ceiling (T-4082). A ceiling with no `cove_m` or `low_m` is flat, as before.
- **Double-height voids.** A room with `spans_levels: k` rises through the k storeys above
  its own (its `height_m` fits their sum less a slab); no room of those storeys may stand
  inside it, and it answers the outside's openings on any storey it rises through. A `void`
  portal from a room on one of those storeys (a gallery) lies along the wall the two share,
  its sill and head over the gallery's floor: the assembler cuts it through both rooms' walls
  over a parapet as high as its sill, and the walk keeps it a wall, so nobody steps off.
- **Archways and sliding doors** were portal kinds already; the house placer now uses them.

**In the houses.** `layShapes` (house.mjs, from the seed `<seed>:shapes`, so a house it leaves
alone plans byte for byte as before) gives a parlour and the room behind it an archway or
sliding doors where they share 2.6 m of wall (half of them); a cove round a brick or stone
house's parlour and dining room, clear of every opening's head (half of them); a clothes
closet (`clothes_closet`, 1.4-1.8 by 0.9-1.1 m, pegs and a shelf, unlit) in a corner of three
chambers in ten, the chamber L-shaped round it with a band 2.2 m deep left for the bed; and a
chimney breast (1.2-1.5 m wide, 0.30-0.42 m deep) on a flank wall of a heated room (three in
four in brick or stone, nearly half in frame), clear of doors and windows, with the room's
stove stood before it (`rooms[].chimney.edge`, which furnish.mjs prefers). Nothing is laid in
a room a flight stands in or under the roof, and every plan is checked as before.
`tools/test_interiors_shapes.mjs` walks and draws one plan of each shape through its portals.

## Drawn to be entered (T-4102)

The outside (`generators/city_context_emit.py`, `data/context/1871/kit-recipe.json`) now
draws every building so its plan can be walked:

- **Size variants.** A kit may carry `variants`: a full template used for the buildings
  under a bound (`eave_below_m` or `width_below_m`), or on a share of the kit's buildings
  chosen by id (`share_by_id`, the cottages of one and a half storeys below), the first that fits. The renderer,
  the street furniture laying and the planners pick it by the same rule (`formOf()` in
  `interiors/lib/exterior.mjs`). Low stables (eave under 3.6 m) are drawn from a 3.1 m
  stable; brick_rowhouses under 10 m from a two-storey house over a raised basement;
  narrow villa_hips (under 8 m) with three bays; narrow industrial_sheds (under 9 m) with
  two bays, and narrow warehouses and factories (under 12 m) with two and three. Each
  keeps its footprint, its height and its roof as drawn before.
- **The landing.** A house's storeys run from its stoop's or porch's landing to the eave,
  over a stone foundation band, so the front door opens off the landing and the principal
  floor follows it. A back landing with steps is drawn at the back door. The timber_hip's
  landing is now 0.34 m, as its stoop was drawn.
- **Door heads.** A ground-storey door or loading door in a short storey is shown from
  lower in its cell, so its leaf is never drawn under the head the plan answers (2.45 m
  for a door, 2.6 m for a loading door, or less where the storey is lower), and never
  under 1.9 m. The cell's fanlight is a little shorter for every door.

`tools/test_interiors_plan.mjs` builds each variant's mesh and checks the door heads, the
landing and the variant rule against the port.

**Cottages of one and a half storeys.** The Commission on Chicago Landmarks says the city's
worker's cottages "could be either one or one-and-a-half stories", the half-storey lit by a
window in the front gable (Claremont Cottage District report, pp. 17-18; Martin Schnitzius
Cottage report, p. 9). The owner, 2026-12-08: "Yes cottages at one and a half are ok". No
source in the repo gives the share, so the two are drawn equally often: the timber_cottage
kit's `half` variant (`data/context/1871/kit-recipe.json`, `when: {share_by_id: 0.5}`) takes
the cottages whose id falls in the lower half (`idShare()` in `interiors/lib/exterior.mjs`:
FNV-1a over `share:` and the id, over 2^32; city-context.js, the street furniture and
`tools/kit_street_view.py` compute the same). It keeps the walls and draws a 45-degree gable
(rise 3.9 m at the template's size, 2.6 m before) with a window in the front gable
(`gableWindows()`), which the garret answers. 7,776 of the 15,904 frame cottages are drawn
so, and every one has a garret; a cottage that must floor its half storey lays its middle
rooms two bays long after half its draws, so the flight up fits. The timber_hip is a
two-storey house whose Italianate roof is low-pitched, and the brick cottage is not a frame
cottage, so neither changed: where their roofs are too low, they have no room under them.

## The 1835 town and the 1812 fort and settlement (T-4099)

The earlier towns are not built from a kit. Six archetype generators (`frame_dwelling`,
`frame_storefront`, `frame_tavern`, `log_dwelling`, `outbuilding`, `fort_structure`) draw
each building from its own record, so the outside is read from them, not ported:
`tools/interiors_exteriors.py` runs each generator's build without Blender, records every
door, window, show window and hay door it lays through the openings kit, every gable it
lays, and the storeys its params state, and writes them in the plan frame to
`interiors/exteriors/<year>.json` (`--check` says whether the file is current;
`tools/test_interiors_early.mjs` runs it). A camp, palisade, bridge, pier or haystack is
named there as no building.

`interiors/lib/early.mjs` plans from that record with the year's room library
(`interiors/library/rooms-1835.json`, `rooms-1812.json`: candle, whale-oil lamp and
hearth in 1835; candle and firelight in 1812) and the year's anachronism list (gas, not
before 1850; kerosene, not before 1854; with 1871's later items). Which rooms a building
holds comes from its archetype and the record's `function`: a single-pen cabin's one room,
a hall and parlor, a deep house's front room and kitchen, a centre passage, a store with
its goods or work room behind and rooms or goods above, a tavern's bar room, dining room
and kitchen off a passage with chambers above, a fort's row of barrack rooms, officers'
quarters, guard room, store and blockhouse floors. A partition stands only where it meets
an outer wall clear of the openings drawn there; a layout that cannot is traded for the
next simpler one. Every plan is reconstructed, with no sources.

- **Nothing too low to stand in** (the owner, 2026-12-08: "nothing too low to stand in
  should be possible all buildings should be able to be walked into"). Every room and
  landing stands at 2.1 m clear or more, every storey is 2.5 m floor to floor, every walked
  door is 1.9 m to its head. The archetype generators draw the outside to that: the
  outbuilding man door is 1.90 m clear (was 1.88), the magazine door 1.90 m (was 1.83),
  a log door stated lower is drawn at 1.88 m clear over its sill with log above it, no
  outbuilding eave stands under 2.25 m, a half storey's floor stands 2.5 m up (its knee
  wall is what the eave leaves, so the outline does not move), and a building of two or
  three storeys whose eave cannot carry them at 2.5 m each has its eave raised to. These
  floors live in the `*_params.py` modules, under the record's stated values.
  `tools/test_interiors_early.mjs` fails if any planned room, landing or doorway of 1835 or
  1812 stands lower, or if any door of the two scenes is drawn under 1.9 m.
- **Under the roof.** A gable that clears 2.25 m over the top storey gets a garret, as in
  1871 (T-4082), when a flight fits under 2 m of it; its rooms stand only where the roof
  clears 2.1 m, at least 1.2 m across the ridge (not to a 1 m knee wall as in 1871);
  otherwise the roof stays unfloored.
- **Open to the roof.** A one-storey log house or outbuilding drawn too low to floor a loft
  over (walls under 2.5 m, or a light or hay door in a gable too low to floor), or whose
  loft holds no flight, is one level under its gable: its rooms ceiled by the rafters,
  its gable openings seen from the room below. A shed's single slope or a pyramid's cap
  is the same, its rooms ceiled at the eave's clear. A frame house with a half storey is
  not opened this way. A raised entrance (the Tremont's 0.6 m platforms) sets the ground
  floor at its threshold.
- **Named, not planned.** The flagstaffs, the parades and the Lake House frame (no walls
  yet). Every other building of the two scenes is planned (T-4108, below).

Of 750 buildings read in 1835 (2026-12-08), 747 plan: every outbuilding, storefront, frame
house, log house and tavern, and 12 of 15 fort structures; 307 have a garret, two a top
storey open to its gable, and 232 are open to the roof. Of 35 in 1812, 33 plan: every
outbuilding and log house and the fort's eight buildings, among them the barracks, the
officers' and commanding officer's quarters, both blockhouses and the magazine, and the
Kinzie house.

**Walked into (T-4579, 2026-12-24).** In 1835 the page enters every building whose record has
a street door on a floor, as 1871's and 1904's are entered: `main.js` reads
`interiors/exteriors/1835.json` (published since T-4579) and hands `interior-entry.js` one row
per building drawn in the town, `{ early: { ex } }`, with no context kit (`contextRows: false`).
The entry worker plans it there with `generateEarlyPlan` (`interiors/lib/early-entry.mjs`),
then walks, assembles and furnishes it as an authored plan, 40 m out as everywhere else.

- **The frame.** The exteriors' plan frame (x = u - cx, z = cy - v) is the GLB's translated
  only, never mirrored (unlike 1904's shells): the tool now writes each footprint's
  `centre_uv`, and `earlyRecord()` places the plan by the matrix buildings.js draws the model
  with, refusing one drawn mirrored or tipped. `tools/test_interiors_early_entry.mjs` checks
  every footprint corner of both scenes lands in its sidecar's box and every front door on its
  front, and plans a sample of 1835 with doors and parts.
- **Several parts.** A compound building (T-4108) is held by its parts' own outlines, and the
  model and ground are cut one box a part.
- **The door.** The entry hangs its own leaf (the house-doors layer does not draw 1835's
  doors as leaves) and names it Front door or Back door.
- **The pieces.** Eleven 1835 pieces draw a 3D model on computers (`models.json`, files
  `generated/1835/`, hosted with the collection): the Art Institute's Windsor side chair
  (1952.922), which replaces the drawn Windsor whose front supports stopped short of its arms,
  and ten drawn pieces, `<kind>_d1835` (barrel, desk, dresser, high stool, long table, settle,
  sideboard, plain table, water pail, wood box). The Met chest of drawers (34.100.10) ran out of
  memory on the L4 and stays procedural until it is made.
- **Not yet.** The Lake House frame (`hotel_under_construction`) stays shut; people are not
  drawn indoors; 1812 joins on its own (the same path, switched on by its year).

## Buildings of several parts (T-4108)

A building drawn as a main body with wings (a tavern's rear ell or cross wing, a log
house's frame addition or lean-to, the Green Tree's annex of shoulder, connector and turned
boarding range) or as an L of rooms (the Cobweb Castle's five log rooms, the Wolf Point's
elbow) is not one rectangle. `tools/interiors_exteriors.py` reads such a building part by
part into `parts`, from the same params the archetype draws it from: each part the
rectangle its own walls stand on (`polygon`, corners front-left, front-right, back-right,
back-left in the building's frame), with its own storeys and roof (in its own frame), and
every opening tagged with the part whose wall it is drawn on, numbered along that part's
sides. Only a building that cannot be read as one rectangle is read so (17 in 1835, Lee's
Place in 1812), so no building read as one rectangle moves. The Western Hotel, whose record
is an L but whose archetype draws the L's bounding box, is read as that box. The Green
Tree's connector stops where its turned boarding range begins.

The contract (`interiors/lib/parts.mjs`, which `validatePlan` hands any plan with `parts`):

- `plan.parts[i]` is `{ id, kind, polygon, levels, footprint, scheme, layouts,
  open_to_roof, seed }`; `parts[0]` is the main body and `plan.levels` are its levels.
- `room.part` names the part a room stands in, and `room.level` indexes that part's
  levels; a flight carries its part; `portal.exterior` is `{ part, side, floor, bay }`.
- A **join** is a doorway between rooms of two parts, in the wall they share, their floors
  level within 0.02 m. A window drawn in a shared wall joins the rooms either side of it
  where both stand at one floor.
- Each part is checked as a plan of one rectangle in its own frame (where a join is its
  door to the rest of the building), and the whole across its parts: no two parts overlap,
  every join stands in both rooms' walls, and every room is reached from the street.

`interiors/lib/compound.mjs` plans each part with the planner above, in its own frame, as a
building of one rectangle whose joins are doors at its ground: a door in each wall two parts
share, nearest the wall's middle and clear of the openings drawn in it, under a head the
roofs either side clear. A part is entered by its own door, or by the first join where it
has none, so its rooms make one tree reached from the street. A wing keeps its own use:
a rear ell's or an ell's kitchen, a carriage ell's or a lean-to's shed, a cross wing's
dining room with a chamber over it, the Green Tree's kitchen, entry and boarding chamber,
the Cobweb Castle's side chambers and two store closets (1.5 by 1.0 m, the library's
`store_closet`); a frame addition is a hall, or a tavern's dining room.

Three more answers close the two scenes:

- **The top storey open to its gable.** Where no plan above answers a building of two
  storeys or more (the Sauganash's gable light over its upper storey; Peck's store, whose
  gable strip clears 2.1 m only 1.19 m across), its top storey is open to the gable over
  it, ceiled by the rafters, and the gable's light opens from it (`top_open_to_roof`). It is
  tried only after every other plan fails, so no building planned before moves.
- **The root houses.** A cellar banked over with earth, entered by a plank door in its end:
  the end is drawn as a stood-up face holding a door 1.90 m clear, the bank 2.5 m over a
  room inside its slopes (`fort_structure_params.walked_entrance`; the 1.9 m bank and the
  door's height are reconstructions; Kinzie names the root houses and no more). The room
  is a root cellar.
- **The 1832 lighthouse.** Drawn with a keeper's door at its foot, 0.62 m by 1.92 m clear,
  in the facet nearest the record's front, and planned as the room inside its stone wall
  (0.45 m thick, reconstructed), open to the stair that climbs to the lantern.

The generators draw the parts to the same rule: the Cobweb Castle's 2.0 m wing walls are
drawn at 2.075 m, standing height inside their wall line under their own gables, and
Lee's lean-to door is 1.90 m to its head (was 1.80). A building of one rectangle is
planned byte for byte as before: `tools/test_interiors_early.mjs` holds the digests of the
725 plans of 1835 and the 32 of 1812 from before T-4108, and of the 1871 shops, works and
every eighth house.
## Drawing a plan (T-4066)

`interiors/lib/assemble.mjs` builds a plan into the arrays of **one BatchedMesh per material
class**, and `interiors/lib/batched.mjs` turns them into three.js objects (three is handed in,
so neither module needs the import map). It is a job kernel in the street renderer's sense
(`renderers/web/js/jobs/`): plain data in, typed arrays out, no bare imports. It runs on a
module worker (`assemble-worker.mjs`, the job pool's `{ id, kind, payload }` protocol, its
arrays sent home by transfer), and `assemble-job.mjs` falls back to the main thread with no
Worker, with `?jobs=0`, or when the worker fails, re-running a dropped job there from its own
copy of the plan. The same plan gives the same bytes on either path.

- **What is drawn.** Each room's floor, with the well of a flight arriving in it cut out; its
  ceiling, open over a flight leaving it; and a wall face along every edge of its outline,
  looking into the room, with every door, window, archway and open bay cut through from sill
  to head. A partition is two faces back to back, one per room; an outer wall is its inside
  face only. A window is glazed; each flight has risers, treads, strings and a soffit; the
  slab's edge lines each well from the ceiling below to the floor above.
- **Rooms under the roof.** A garret's ceiling is the roof the outside draws less its 0.15 m
  of rafters (`roofHeight`), capped at the room's ceiling height, cut exactly into its planes;
  a mansard's dormers have their own flat ceilings, with the step where they meet the roof.
- **Materials.** A room's finishes in the room library pick the class: `pine_boards`,
  `lime_plaster`, `wallpaper_ground`, `grained_wood` (stairs, and a counting room's wainscot to
  0.9 m), `brick`, `glass` (`cast_iron` waits for shop-front columns). These are T-4063's
  library ids; the colours and textures are T-4063's. `textile` (a window's blind and
  curtains, T-4071) is drawn as the library's linen (T-4115, below).
- **Draw calls.** One per class present, so four to six a building. Each class's geometry
  is one part per level, an entry of its multi-draw, which `showLevels` hides whole; a GL
  without multi-draw issues one draw per entry, so entries are held to the budget too.
- **A flight's direction.** The contract does not say which end of a flight is its foot, so
  the assembler climbs toward the end with more floor beyond it in the room above. Since
  T-4067, where only one way up can be walked (free floor, clear of every other flight,
  0.3 m beyond or beside both its foot and its head), that way is drawn; the contract still
  names no foot (see "Walking a plan").

**The budget.** T-4056 priced it (see "The ceilings" below; `tools/memory_ceilings.json`
`interiors`): at most 60 draw calls inside and 25 MiB for one building, the phone's tier.
`tools/test_interiors_assemble.mjs` assembles the slice building (T-4075 names no building;
`context1871_core_0108_006_n_r03`, a three-storey attached commercial_3 on the north side of
Lake Street between State and Dearborn, stands for it), every other shop block fronting Lake
Street, and 24 buildings of every 1871 kit, and holds each to that budget, to its openings
cut, its wells open and its floors' area, and the worker to the main thread's bytes.
At 2026-12-08 the slice building is 6 draw calls (15 entries), 764 triangles and 59 KiB,
about 10 ms to assemble (with its windows drawn from inside, T-4071: 7 draw calls, 18
entries, 2,123 triangles and 152 KiB); the largest of any kit, a six-storey commercial_6, is 6 draw calls
(30 entries) and 206 KiB. Geometry is a small part of a building's 25 MiB: textures (T-4063)
and furniture (T-4073) will spend the rest. A tall building's entries grow with its levels, so
a hotel's floors (T-4089) will want portal culling (T-4069) to draw only the levels in view.
## Walking a plan (T-4067)

`interiors/lib/walk.mjs` bakes a plan into the walk grid the Places bake writes for a scanned
interior (`placesRecord` gives a layer in places.js `walkGrid`'s own record), one grid a
level (and a part), all in one frame, at 0.05 m cells. A cell is walkable where a visitor's
centre stands 0.2 m clear of every wall, the near plane's reach at 390 x 780 and 1280 x 800
being 0.16 m, and at least 1.82 m under the ceiling or the roof (the owner, 2026-12-08:
"nothing too low to stand in should be possible all buildings should be able to be walked
into"). Walls are every room edge but a walked portal; a drop of more than 0.45 m between
two cells is a balustrade, held off the same way. Each flight is laid tread by tread as
`assemble.mjs` draws it, in the room at its foot and in the room its well is cut in, and every
street door gets a 0.6 m landing outside at its room's floor.

`interiorWalk(bake, frame)` is the walker's provider (`walker.js setSubsurface`, the tunnels'
pattern): `floorAt` answers the floor of the level the visitor is on, so a floor overhead is
never stepped onto, and `clamp` keeps every move, however long the frame, on walkable cells and
across no wall. `contextFrame` places a plan as `city-context.js` places its building. Wiring it
into the page at the door is T-4068's (below).

The slice building's grid is 172 x 632 cells over three levels, about 90 ms to bake and 50 ms
to walk through from its doors. `tools/test_interiors_walk.mjs` walks the real walker in from
the street through all 12 rooms, up and down both flights and out of both doors at 390 x 780
and 1280 x 800, failing if the eye's path or the near plane passes through any wall, glass,
well, flight, floor or ceiling of the assembled interior; batters it at random sprints in
frames up to 0.1 s; and reads every layer back through `walkGrid`.

**Walking the generated plans (T-4950).** The first survey found rooms or flights cut off
in three of 102 plans and 28 of 408. Dog-leg halls, doors over wells and garrets with no
standing room beside a flight all contributed. The walk test now requires every room and
every flight in the six-per-kit sample and every form chosen from a Sanborn sheet. The
sample follows the hash of the building ID. It does not cover every generated plan.

**A hung piece stops short of a door's casing (T-4183).** `furnish.mjs` `wallRuns` keeps a hung
piece (a stair rail, a lamp) off the casing of a door on the neighbouring wall, which stands
`CASING.w_m` past the opening and `CASING.proud_m` into the room: in a hall barely wider than
its door (a 4.8 m cottage's) the casing reaches the corner the rail ran into.

**A garret flight keeps the passage past the stair below (T-4183).** `roof.mjs` places the flight
up to the roof where a visitor at its foot still reaches every door of its room; it now also counts
the stair well of the flight arriving from the storey below as no floor, keeping 0.6 m past it. A
7.9 m house had laid its garret flight 0.4 m beside the main flight and cut its back chambers and
ell off the hall. A roof with no such place takes the first that clears its own flight, as before.

**Dog-legs mended (T-4183).** A flight may now say which way it climbs: `climbs`, a direction
in the plan (`[0, 1]` climbs toward +z), which `flightDirection` takes over any landing. The
shop and house planners give it to every dog-leg flight: the first climbs away from the end the
flights stand level at, the next back to it, and so on, so each floor's arrival and departure
are at one end (the larger landings had sent both flights the same way), and three flights or
more keep what they can of a landing at both ends, where they turn. Since a dog-leg's two
flights fill its hall between the landings, every room on its floors also opens through to the
next (the shop's front room to the first side room; a house's rooms one to the next, the last
to the back room and the first to the front), so the floor is a loop from either end. Plans
with no dog-leg are unchanged. The sheet forms' stranded plans fell from 69 to 2 (two frame
stores whose half storey's room lies beyond its flight), and dev's one stranded rowhouse walks.

**Reaching the second garret room (T-4950).** In a half-storey shop with a flight
across the ridge, a door centred on the ridge can face a well just 0.35 m away.
Where the passage is narrower than 0.6 m, the planner slides the opening along that
same partition to the nearest clear end of the flight if the whole door fits under
the roof. In a narrow gable or hip roof the well can run along the only strip with
standing height. The stair then climbs towards the partition if there is landing
space upstairs and the foot still has a passage downstairs. Changing the foot
requires a full landing clear of any lower well. The flight and both rooms stay
in place. The test walks one shop and six houses with no furniture and with each
furniture layout, including the return journey.

**Turning at both ends (T-4950).** In a tall shop the first flight can fill so much
of the hall that the return flights leave no landing to cross. For four storeys or more
the planner first tries the existing legal tread and rise choices with 0.25 m at each
end, one 5 cm walk cell beyond the 20 cm wall clearance. If no legal flight fits this way,
it still tries the original space. The five- and six-storey regression plans now keep
a step clear at both ends of the first stair. An internal doorway beside a stair can
move or disappear when the stair moves. The rooms still open into one another.

**Keeping the street and yard connected (T-4950).** In a generated 1871 building with
multiple entrances, furniture and dressing checks start from a single entrance when it
reaches every other entrance before placement. Starting from both sides let a hall chair
divide a house in two. The existing checks now catch the break and remove the blocking
piece. Where entrances serve separate parts of a building, the checks start from all of them.

## Furnishing a plan (T-4073)

`interiors/lib/furnish.mjs` fills a generated plan's `slots[]` from the room library's
`furnishing` groups and the period kit, `interiors/furniture/period-kit.json`. The kit extends
the Places catalog (`places/furniture/catalog.json`): each of its 147 pieces carries the
catalog's fields (`id`, `name`, `category`, `footprint`, `height`, `model` and so on) and an
anchor (against a wall, in a corner, in the middle, around a table, hung, at the door). Every
library group, 155 of them across 1812 to 1904, names its pieces in the kit, with overrides by
room kind (an office's two office chairs, a school room's benches) and by year (an 1835 stove).

`furnishPlan(plan, { library, kit, template })` answers the furnished plan, its bake and a
report. Each slot adds to the plan's `id`, `room`, `at`, `tags`: `group`, `piece`, `anchor`,
`floor_m`, `facing_deg` (degrees counterclockwise from +X in the x-z plane, the way the
piece's front faces), `footprint` [width, depth], `height_m`, `mount_m` for a hung piece,
`blocks`, `grade`, `basis` and `sources`.

**Graded and sourced.** Every piece is graded `reconstructed`: the kit's rules are read from
period guides, not from an inventory of the room. Its `basis` names the guides it follows,
and the slot cites them only inside the years they speak for; outside them the basis is
`reconstructed` with no source. The bases are the household guides (Beecher and Stowe 1869,
Vaux 1857), the pattern books (Woodward 1869, Cummings and Miller 1865, Bicknell 1872), the
Clarke House booklet's hall, staircase and double parlour, the 1833 ordinance on wooden
buildings' stoves, and Chappell's school, whose pupils brought their own chairs. The guides
are cited as records: no page of them could be read here, so a piece they cover is still
`reconstructed`, and reading their plates is the way to raise it.

**Clear routes.** No piece stands in a doorway's 1.0 m, a hoist's 1.5 m, a flight's foot or
head (1.0 m) or beside it (0.3 m), or a sunk step's 0.6 m; nothing stands in front of a
window it would blind but a low piece (a stall, a manger). A wall piece runs only along wall,
never across an opening. A blocking piece is held off 0.2 m as a wall is, and the plan is
walked again: every room and flight reached before furnishing must still be reached, and no
cell walked before may be cut off. Where one is, the room's pieces come out last first until
it walks. `holdFurniture(bake, plan)` gives the walker a bake with the furniture held off.

**Lamps.** The generators give a room's lamps one point; furnishing spreads them. Hung lamps
go on a grid over the room (one over a middle table), brackets and lanterns along the walls,
a hearth fire to its hearth, stove or forge, and standing lamps along a table or counter.
Each lamp keeps its id, kind and tags. The slice's sales room's six gas pendants, once at one
point, hang 4.1 m apart.

**Every room furnished.** A room whose groups find no place gets the kit's fallback, a peg
rail. Of the 1904 sample (115 plans, 2,180 rooms) 256 rooms take it: back stairs, cellar
passages and attic halls, which the library gives no furniture, and one stair hall.

The slice building furnishes in about 0.3 s: 12 rooms, 48 pieces and 22 lamps.
`tools/test_interiors_furnish.mjs` holds the kit to the Places catalog, the library and the
anachronism lists, and furnishes the slice, 3 plans of every 1871 kit, every 12th 1835
building, every 1812 building and every 13th 1904 house and outbuilding: no room unfurnished,
every piece graded with its sources resolving inside their years, nothing outside its room,
on a flight, in a door or on another piece, no two lamps at one point, and every route walked
as before, checked with a bake of its own.

**Open.** The 1833 ordinance has wooden buildings heated by stoves, while the 1835 library
names fireplaces for some rooms; the kit keeps the library's rooms and gives 1835 stove groups
the ordinance as their basis.

## Dressing a room (T-4074)

The ticket: "Full dressing, not a few pieces against the walls: textiles, things on the walls,
lamps, small objects, wear and decals, by room kind." Its acceptance: no bare room in the slice
at the critic anchors; every object carries a grade and passes the anachronism gate.

`interiors/lib/dress.mjs` lays a furnished plan's dressing into its `fittings[]`, the
contract's place for what a room holds beyond its furniture: the anachronism gate reads their
tags, and the portal culling (`heldIn`, T-4069) keeps them with their room. They come from the
dressing kit, `interiors/furniture/dressing-kit.json`: 65 pieces in four layers.

- **Textiles**: a carpet square or rag rug under the room's table, a rug before the hearth or
  the bed, a mat inside the street door, a runner or painted floorcloth down a hall, a cover on
  the table, a coverlet or blanket on the bed, curtains or a shade at each window, a towel on
  the washstand, sacking over the goods, bolts of cloth on a shop's shelves, a coat on a peg.
- **On the walls**: prints, a looking glass over the washstand, bureau or sideboard, a sampler,
  an almanac, printed notices, a map, a clock, a school's maps and scripture texts.
  The notices, almanacs and texts carry real words: `interiors/lib/prints.mjs` holds each year's
  rules, verses and calendar, and `renderers/web/js/interior-prints.js` sets them in the shop
  signs' typefaces into one 8-bit picture a year (1.2 MiB with its mips; 0.6 on a phone), painted when a
  building that hangs one is first entered (L-readable-prints-4581).
- **Small objects**: books, crockery, a pitcher and basin, a ledger, goods on the shelves, scale
  weights, tools on the bench, a kettle on the stove, a globe and hymn books, a potted plant;
  and on the floor beside a piece a spittoon, a coal scuttle or a firewood basket, a broom.
- **Wear and decals**: boards worn from the door, a scuffed threshold at each door, soot on the
  wall over a stove or fireplace, water before the washstand or sink, grease before the range,
  the floor worn where a clerk stands at a desk or counter, straw litter in a stable.

Lamps are the generators', spread by furnishing (T-4073); dressing adds no light, only an unlit
candlestick on a table where the year allows one.

`dressPlan(plan, { kit, library, bake })` answers the plan with its fittings and a report. A
room's kind names one of 23 families (`kinds`, read through `by_year`: an 1871 business block's
stair hall and upper rooms are an office hall and a workroom, not a house's). An entry applies
inside its own years and its piece's (a coal scuttle from 1840, a firewood basket to 1870, a
potted plant in 1904), and on the floors it allows: no rug on earth, brick or tile, no carpet
square where the library already lays carpet or rugs. A room left without a layer takes that
layer's fallback (a coat on a peg, an almanac, a broom, a worn patch), so no room is bare.

Each fitting: `id`, `room`, `layer`, `piece`, `place`, `at` [x, z], `floor_m`, `base_m` (above
the room's floor: 0 on it, a table's top, a shelf's height, a wall piece's foot), `facing_deg`
(as a slot's), `footprint`, `height_m`, `on` (the slot or window it goes with), `blocks`,
`tags`, `grade`, `basis`, `sources`, and `material` or `wants`.

A shop's goods on shelving are stocked across its rows (`SHELF_ROWS_M`: eye height, waist, the
top board and near the floor, each only where the piece fits under the top), each piece to the
emptiest, so a counter wall reads full rather than one strip of goods. A sales room's counters and
shelving scale with its floor (`counter_run` and `wall_shelving`, one to four at 0.012 a square
metre: the 1871 slice's 136 m² room has a counter and a shelving run down each side), with a
clerk's high stool and the stock's crates and barrels (`stool`, `crates_and_barrels`). `instancesOf` then stands each such
piece on the host's own board, the highest that `base_m` reaches and the piece fits under the
next, so nothing floats between shelves or sinks through one.

**Graded and sourced.** Every piece is graded `reconstructed` and cites its basis only inside
the years it speaks for, as the furniture does. The bases, each a record in `data/sources/`:
the Tremont House letter (`chicagology_prefire021`, the Tribune of 2 February 1874 as
transcribed) for the 1830s chamber's rug before the bed and no whole carpet ("none of the rooms
were entirely carpeted, little pieces in front of the bed being considered sufficient");
Eliza Chappell's school (`drloih_chappell`) for the 1830s school room's maps, scripture texts,
globe and hymn books; the Chicago Democrat of 26 November 1833 for a store's dry goods,
crockery and hardware; Artistic Houses (1884) on Marshall Field's conservatory for the 1904
houses' plants; and the household guides (Beecher and Stowe 1869, Vaux 1857) for an 1857-1872
dwelling room's carpet, covers, curtains and pictures. The guides are cited as their catalogue
records only: no page of either could be read here (their scans did not come through the
proxy), so what they cover is still `reconstructed`, and reading their pages is the way to
raise it. Everything else cites nothing. The Relief and Aid Society's report is not used: it
describes what was given after the fire, not rooms before it.

**Materials.** Every piece names a live material of the library (`material`), and the further
ones it is made of (`also`): `grained_wood` frames, `cast_iron` scuttles and kettles,
`pine_boards` wear, `lime_plaster` soot. Until T-4115 the library held no textile, and the rest
named what they wanted (`wants`, listed in `materials_wanted`). T-4115 added each of them, textiles
first: wool, cotton rag and muslin, linen, coir and rush, painted canvas, sacking, printed paper,
brass, earthenware, porcelain, leather, tinplate, willow, straw, slate, foliage, a mirror's glass
and bottle glass. A mirror's silvered plate is its own material, not the window glass.

**Clear routes.** A flat piece lies on its own room's floor, off every flight and on no other
flat piece; wear lies under no standing furniture. A wall piece hangs clear of every window and
door and of the furniture against that wall, with its own room's floor before it. A small thing
standing on the floor keeps the furniture's clear (1.0 m inside a door, a flight's foot, head
and sides, a sunk room's steps), and the plan is walked again with the furniture and it held
off as walls are: every room and flight the furnished plan reached is reached still and no
floor it walked is cut off, or it is taken out again, the last first. `holdDressing(bake, plan)`
gives the walker that bake.

The slice building dresses in about 0.2 s: 12 rooms, 157 fittings (38 textiles, 35 on the
walls, 44 small objects, 40 wear), every room in all four layers, the rooms the six critic
anchors see among them. `tools/test_interiors_dress.mjs` holds the kit to the room libraries,
the materials library, the furniture kit and the anachronism lists, and dresses the slice, 2
plans of every 1871 kit, every 12th 1835 building, every 1812 building and every 13th 1904
house and outbuilding (143 plans, 838 rooms, about 10,000 fittings): no bare room, every fitting
graded and past the gate with its sources inside their years, nothing outside its room or across
an opening, nothing standing in a door, on a flight or on another piece, every route walked as
before; 830 rooms carry all four layers and all of them three or more.

**Open.** Nothing is drawn yet: the fittings are data for the assembler, as the furniture's
slots are, until models and the wanted materials come.

## Models for the furniture and dressing (T-4116)

Every piece kind the period kit (T-4073) and the dressing kit (T-4074) place is drawn from the
model kit, `interiors/furniture/models.json`: 197 models for 212 kinds, made in the repo by
`interiors/lib/models.mjs`, a job kernel of 31 parameterised low-poly families (a carcase, a
table, a chair of ten styles, a stove of seven, a turned vessel, a flat cloth, a framed sheet,
a stack...), in the street dress's manner (geometry in code to the kits' measures, no binary
asset). 19,335 triangles in all, none over 1,000; 1.77 MiB a copy.

- **Dated.** A kind names a model for each span of years (`kinds`), and every year the room
  libraries place it in is taken: a chair is slat-backed with a rush seat to 1825, a painted
  Windsor to 1858, a Thonet No. 14 bentwood from 1859, pressed-back oak from 1891; a bedstead is
  high-posted, then a walnut headboard bed, then oak panel; stoves by kind (box, parlour, cook,
  range, laundry, furnace).
- **Materials by name.** Each part names a class of `interiors/materials/library.json`, tinted;
  what the library lacks (cloth, paper, brass, earthenware, leather...) is `wants`, drawn in the
  stand-in class (`textile`, a flat colour) tinted to `materials_wanted`'s colour until it does.
  A dressing piece's model is of the material the dressing kit names. A kind may re-tint a part,
  never move it to another class.
- **Checked against a reference.** Every model names one of `references`: the repo's own source
  records where they serve (Woodward 1869 for the store fittings, Beecher and Stowe 1869 for the
  stoves, Carbutt's Lake Street stereograph for barrels and cases, the Clarke House, Wau-Bun,
  Artistic Houses...) and public-domain works cited by title and date (Sheraton's Drawing-Book,
  Hall 1840, Downing 1850, Thonet's chair No. 14, Sears No. 112 of 1902, Tousard 1809...). None was
  opened here (`opened: false`): the models take the type's form and the kits' sizes, graded
  reconstructed.

**Drawn instanced.** `door.mjs prepareEntry` takes the kits (`kits`, optional): the rooms are
furnished and dressed in the job, `furniture` is what they draw (`instancesOf`: a matrix, room
and tint a piece; a draw a model and class) and the walk holds the visitor off what stands on
the floor (`holdDressing`). The page (`interiors/lib/furniture-draw.mjs`) builds each model once
into shared geometry (every role's colour in its vertex colours; a building's release leaves it)
and draws each (model, class) a building holds as one `THREE.InstancedMesh`, a draw on any GL.
Each view packs the instances of the rooms in view to the front; past the draws the rooms leave
under T-4056's phone ceiling (`DRAWS_INSIDE`, 60), `drawsInView` leaves out the draws that look
smallest from the eye. On the slice every critic anchor keeps every draw (at most 59 with the
rooms); from 954 of 24,903 stands on its walk, mostly the stair hall seeing eleven rooms, up to
17 far draws of small goods go; the triangles stay under 8,600. The kit with the materials'
textures at their RGBA8 worst is 17.5 of the phone's 40 MiB. `tools/test_interiors_models.mjs`
holds all of it.

T-4126 moved two critic anchors off the work tables T-4073 sets, to the nearest clear floor of
the walk in the same room with the same view: `upper_through_sliding_doors` from [0.93, 3.0] to
[1.63, 3.0] (still through the sliding doors into f2_room1) and `upper_front` from [0, -12.3] to
[0.06, -11.7] (still the three front windows). Left for later: the models are not yet compared
with an opened plate, photograph or museum piece.

The phone's second count, shown less hidden, moved with the town: three frames with the rooms
shown and then three with them hidden, the town streaming between the two runs, read 69 at a
stand whose own draws were 39, and the stand that spiked changed from run to run. With the
owner's yes (2026-12-10) `measure_interior_memory.mjs` now reads them in pairs side by side,
five pairs, the order swapped each pair, and keeps the median pair's difference; the log prints
every pair. The ceiling (60) and what the gate holds (the larger of the two counts) are
unchanged.

## The door transition (T-4068)

The ticket: "Prefetch at about 40 m; Interact swings the door on its hinges (house-doors.js
pattern); the visitor walks through while exposure and grade ease from street to room over
about a second. No fade, no loading screen." On the 1871 town by default since Kevin's "Yes turn
interiors on by default" (2026-12-11; behind `?interiors=1` until then). `?interiors=0` turns them
off, and then nothing loads and the page is what it was.

- **Prefetch.** `renderers/web/js/interior-entry.js` reads the context town round the visitor
  four times a second; the nearest building with a planner whose front door is within 40 m is
  prepared on a worker (`interiors/lib/entry-job.mjs`, `entry-worker.mjs`, falling back to the
  main thread as `assemble-job.mjs` does): its plan, walk, mesh and stoop in one job
  (`door.mjs prepareEntry`). At most two are held; one the visitor is not in is let go past 60 m.
  A third is prepared only to take the place of a held one at least `SWAP_M` (2 m) farther off:
  before, a new nearest let go the held one it had just replaced, and from a car on N. Clark St
  three shop fronts traded places every frame or two (T-4156).
  No job starts and nothing is built while the visitor is at a prepared door, on its stoop or
  inside, so the crossing's frames carry only the walk.
- **The stoop.** `door.mjs stoopOf` ports `entrance()` in `generators/city_context_emit.py`,
  front and back, scaled as the town scales the building, so the walker climbs the treads it
  sees to a raised floor (a mansard's at 1.2-1.3 m).
- **The door.** A leaf hangs on one jamb of each street door (ours: nothing records which) and
  Interact swings it inward through 90 degrees in 1.6 s; it will not close on a visitor in its
  sweep, and shut it is a wall held 0.2 m off from either side. The town paints its doors on the
  front, so a mask the door's size, 10 cm proud of the wall, is drawn into the depth buffer only,
  after the rooms and the leaf and before the town: the open leaf gives way to the room. From
  inside it faces away and is not drawn. 10 cm clears the detailed shopfront's door, drawn 6 cm
  out (`city-fronts.js`), and stays behind its piers, cornice and boards. Shut, neither mask nor
  leaf is drawn from the street, so the painted door stands and preparing a building, or letting
  it go, never changes how its front looks (Kevin, 2026-12-11, T-4156: the leaf stood flat across
  a shop's recessed doorway and blinked as buildings were prepared); the leaf shows once it
  moves, or from inside. That shopfront keeps its stand-in's bays, so its door is drawn in the bay
  the building's own door is hung in, as wide as it (T-4075: Kevin found an open door drawn shut,
  and Open door at a front whose drawn door was a bay away from the real one). The
  building's own footprint leaves the walker's push-out while it is prepared; its walls hold.
- **The doors that open glow.** Kevin, 2026-12-11: "something discrete marking the doors you can
  open so we don't just try random doors, like a gentle glow outline understated". The shut doors
  and gates within 24 m that Interact can open, the nearest six, carry the use-outline's line at
  0.4 of its strength (`use-outline.js` `createDoorGlow`); the one the key names keeps the full
  line. An interior's door is ready once its building is prepared, 40 m out, so it glows exactly
  when Open door will work. The mask hides the leaf from the street, and a line drawn on the leaf
  with it, so an interior door's line is drawn on a hidden box the opening's size 1 cm in front of
  the mask. Settings › Display › Nearby people, Glow on doors you can open, on by default.
  The line is depth-tested, so a mark behind a wall shows nothing and is still a draw. A door
  names its mark only where the eye could see it (`interior-entry.js markSeen`): from the street
  always; from within its own building never (the mark stands outside the wall, and from the rooms
  the leaf and the wall cover it); from another building's rooms where their openings look out on
  it (the outlook). From the slice's first-floor stair hall the nearest doors' lines had been
  five of a phone's 60 draws inside, none of them seen (the interior-memory gate, 2026-12-25).
- **The ease.** Stepping off the threshold into a room, `world.js setIndoor` runs from 0 to 1 over
  a second (and back on the way out): the exposure rises 0.75 stops and the sky's fill falls to
  0.6, so a room keeps about its light while the street seen back through the door reads
  brighter. Ours, not a record; 0 is the calibrated frame exactly.

`tools/test_interiors_door.mjs` holds the stoop to the generator's boxes, walks the real walker
from the street to every street door of two buildings of every 1871 kit, held at the shut leaf,
in through the open one and back down, and drives the crossing through the page's own module at
a walking pace: prepared 40 m out, nothing prepared or built near the door, the leaf open in
1.6 s, the ease a second long. At 2026-12-08 the crossing's own work in a frame (the walker's
step, the module and Interact) is under 0.2 ms at the phone stand-in's 4x CPU throttle against
the frame governor's 18.3 ms budget; the build 40 m out is about 4 ms at 4x warm and up to about 20 ms the
first time (three's first BatchedMesh), outside the crossing, and the job, 25-90 ms
here, is the worker's. The GPU's share of those frames is not measured here (no browser).

**A door off its stoop.** A four-bay villa (`villa_hip` at 8 m wide and over, 223 of the town's
257) has its front door drawn in its third bay and its stoop under the middle of the front, so
the door stands over no landing and cannot be climbed to; its back door takes the visitor in.
The test names it and lets no other kind through; centring the stoop under the door is the
generator's to do.

## People indoors, and the door answered (T-4094, T-4095)

A building the visitor is in or at has its people. `interiors/lib/occupants.mjs` is pure and runs
on the entry job (`door.mjs` `prepareEntry` returns `people` beside the furniture):

- **Who.** `castOf(plan)` reads the rooms: a household where there is a kitchen, chambers or a
  parlour (a man, a woman, children by the chambers, a servant in a genteel house), and a business
  by its rooms of work (a shopkeeper and clerks by the sales room's floor, a bookkeeper, office
  clerks, hands at the benches, a porter for the stores). Each takes one of the 1871 town's own
  routines (`data/humans/inside_1871.json`), so they keep the hours the people outside keep: the
  store is staffed from eight on a working day and shut on the Sunday, 8 October 1871.
- **Where.** `placesOf(plan, bake)` gives each a stand in every room their day can put them in, on
  free floor of the dressed plan's held walk: behind the counter, before the desk or the bench, at
  the stove, round the table where that is free, else away from the room's doors. A body (0.3 m)
  is held off every wall, standing piece and flight by 0.15 m more than the walk's own 0.2 m, out of
  every doorway and street-door aisle, and 0.8 m from anyone else. Each street door has a stand
  0.9 m inside it, clear of the leaf's swing, for whoever answers it.
- **When.** `occupantsAt(people, routines, date, hour)` reads each one's routine at the hour: in a
  room, abed, or out. `answerAt` picks who comes to a knock (a servant first, then the woman of
  the house, the shop's people, the man; a child only alone) and how long the walk to the door
  takes (3 to 30 s, longer from bed or upstairs).

The page draws them with `renderers/web/js/interior-people.js`, through `interior-entry.js`
`usePeople` (main.js hands it the people layer and the town's routines). Only one building's
people at a time: the one the visitor stands in, or whose street door is within 24 m; let go past
34 m. Of those in at the hour, the nearest 6, 4 or 3 (full, balanced, light) are whole figures of
the town's own bodies and dress. They are drawn only in the rooms in view, before the furniture
and inside what the rooms, lamps, sun and doors leave of `DRAWS_INSIDE` (24 draws at most), so no
ceiling moves; the furniture gets what is left. A shut street door of a building with people
offers **Knock** beside Open door: whoever answers is put at the door's stand after their walk,
turned to the street, and the door swings open; nobody in, and it stays shut. They go back to
their work once the visitor is in past them or has walked off.

`tools/census_interior_people.mjs` is the census (people, stands, placement failures and anyone
nearer a wall, piece, flight or person than a body, per kit, and who is in at five hours);
`tools/test_interiors_people.mjs` holds it at zero problems over a building of every kit and runs
the knock on the slice building, on a Tuesday morning and on the Sunday. Reconstructed: which
people a room holds, how many and where they stand are ours, bounded by the room library and the
routines' liberty (L-town-people-1871). The figures are not yet lit by the rooms' probe light.

### The visitor's own figure, and the Camera views (2026-12-25)

The Camera views (`docs/1835-camera.md`) draw the visitor's own body and stand the lens behind it. Two
things from the street followed them indoors: the body kept the sun's and the sky's light, which at a
room's opened exposure is near white, and the arm knew only the town's outlines, so it swung out through
a prepared building's walls.

- **Light.** `room-figures.js` gives a figure that stands in a prepared room copies of its materials in
  that room's light (`lit.mjs` `lightFigure`, what the people indoors are built in), and its own back on
  the street. It serves the visitor's body (`camera1835-avatar.js`) and any of the town's people who
  come in (`humans.js` `actors`); `roomLight` stays for the people a building was given.
- **The arm.** `camera1835-rooms.js` holds the arm to the rooms, read from the cells, the walk's floors
  and the inspectable pieces the page already has: off the walls, floors, treads, ceilings, furniture and
  people, and through open doorways, archways and bays. Windows, hoist doors and street doors hold it,
  open or shut. Under a sloped or vaulted ceiling it keeps below 2 m where a person can stand. From the
  street it is held by the 1871 town's own buildings too.
- **What is drawn.** The rooms in view, the leaves and the street through the openings are read from
  where the view stands (`interior-entry.js` `seenFrom`), not from the visitor's eye. The room the
  visitor is in still names the lamps, the sound and the exposure.

`tools/test_camera1835_rooms.mjs` turns every view right round on every floor of two shops, a house and
an 1835 house of several parts and holds the line from the eye to the lens clear of the drawn rooms. In
the authored landmarks a column, an arch or a machine can still stand between the two.

## Windows from inside (T-4071)

The ticket: "Sashes, muntins and period glass seen from inside; blinds, shutters and curtains
by room kind; daylight falling through them at the scene's hour; the real street beyond."
Acceptance: "Every window of the slice reads correctly from both sides in the critic anchors."

- **The street's window.** The town paints each window in its bay's atlas cell
  (`italianate_window`, `italianate_shop`, `front_cell` and `make_atlas` in
  `generators/city_context_emit.py`), and the bay's face shows the whole cell less its gutter.
  `GLASS_PX` in `interiors/lib/exterior.mjs` records each painted glass of the window, second
  window and shop cells of the four families in the cell's pixels: its jambs, its crown, where
  an arched head springs, its sill, its head (flat, segmental or round), its lights and whether
  the bar across the middle is a double-hung sash's meeting rail. `exteriorOpenings` (and the
  dormers and gable windows of `roofOpenings`) give each window that edge, sill and head, scaled
  with its bay and storey, and its `glazing`. So the plan's window is where the street sees the
  glass, to the centimetre.
- **The room's window** (`interiors/lib/window.mjs`, drawn by `assemble.mjs` in every outer
  wall's window): the opening cut to the painted outline, square or arched; a reveal lining its
  edge; the sash (stiles, rails, glazing bars, a thicker meeting rail) to the painted lights,
  two-over-two, six-over-six, a four-light sash, or a shop's two plates on an iron mullion; the
  glass behind it; and in a plastered or papered room a grained casing, a stool and an apron.
  The plan's walls have no thickness and the town's face stands at the wall, so everything
  stands in the room, within 6 cm of the face. A window between two rooms, or one whose outside
  is not a kit's (1812, 1835, 1904), keeps a plain sash of one light: those outsides are not
  read yet. The sizes of the sash's members are ours, at a period sash's proportions; no record
  gives them.
- **Dressing by room kind.** A kind's `windows` in `interiors/library/rooms-1871.json` names its
  dressing: a holland blind on a roller, let down a seeded share of the way within the kind's
  range (sales and counting rooms, offices, upper rooms, stair halls, kitchens, attic chambers),
  with curtains drawn back to either side from a pole as well in a house's hall, parlor,
  sitting and dining rooms and chambers; or inside board
  shutters folded back in leaves no wider than 0.24 m (back stores, lofts, stable and warehouse
  floors). A garret, a work floor, a tack room or a basement store has none, and a shop front is
  never dressed. The choices are reconstructed, as the rooms are (L-interiors-generated-4055).
- **Clear of the furniture.** T-4073 keeps a piece taller than a window's sill 0.3 m off it,
  and the dressing stands no more than 0.28 m beside it. Where a piece does stand there (a low
  chest under a sill, a manger or stall that may stand before a window, a hoist tackle hung
  beside one), the dressing and trim yield: the stool and apron are left off, curtains stop at
  the sill or are not hung, a blind or shutters are not drawn. Only the window itself stands
  where a stall or manger does.
- **Glass.** No CC0 scan of window glass was found (T-4063), so T-4115 paints one
  (`tools/interior_procedural.py`, recorded as original procedural output): a period sheet,
  drawn from inside with a slight green tint in what it lets through, a waviness that moves the
  room's reflection in it, and the room's box-projected reflection probe (T-4072) seen in it
  (The rooms' surfaces, below). The street beyond is the town itself, seen through it, not
  refracted.
- **Daylight.** `assemble.mjs` answers `daylight`: the glass between the bars and under the
  blind of every outside window, and the floors and walls of the rooms they light.
  `interiors/lib/daylight.mjs sunPatches` carries each pane along the sun's direction onto those
  surfaces and clips it to them, so a room's sunlight comes in by its windows. It draws no
  shadow of the furniture, a partition of an L-shaped room or the buildings across the street.
  The page draws the patches with the rooms' own light (T-4072, `interiors/lib/lit.mjs`), and
  the probe grid takes their flux into its rooms' bounce: one daylight path, not two.
- **Sun shafts** (Kevin 2026-12-24, "keep at it with the interiors"; every critic since T-4075
  called the rooms' daylight flat). `daylight.mjs sunShafts` sweeps each sunlit window's glass
  (the rectangle its panes span) along the sun until each corner reaches its room's floor or
  leaves by a wall, capped at `SHAFT.max_m` (24 m). Where the sun leaves the room by a wide
  opening (a plan portal `open`, or a gallery's `void` over its `SHAFT.rail_m` front), the band
  of the glass that clears it carries on to the next room's floor or outline, so a gallery
  window's light crosses the church. It answers one buffer a level: each prism's four sides,
  with `along` (0 at the glass, 1 where the light lands), `across` (0 and 1 on a side's long
  edges) and `gain` (the upright sides of a row of windows are dimmed by the root of the row's
  count, so a row seen along its length does not stack to white). `lit.mjs stageShaft` draws
  them as faint air in the key light's hue, laid on as a screen (each side adds its light times
  what the picture behind still lacks of white: summed, a row of windows whitened a pale wall and
  hid the windows themselves, as in the Chamber's stair hall), not tone mapped (`SHAFT_OUT`: the eye's
  exposure opens by stops in a dim room, and air scaled by it burned out), less the glass's and
  a hotel's blinds' share and scaled by the hour's `sunK`. A side fades in from the glass, out
  where the light lands, to nothing at its long edges and edge on, and thins at the eye and far
  off, so a beam reads soft and never as a box. The shafts are built with the hour's patches a
  window a slice (`projectingShafts`) and committed with them as ONE mesh, both sides drawn in one
  pass (`forceSinglePass`), its index running level by level: `showSun` draws the run from the
  lowest level in view to the highest and counts it as the one draw it is. (A mesh a level,
  left to three's two passes for a see-through two-sided material, was two draws a level where
  the page counted one: the slice's stair hall, which sees three floors, drew 63 of a phone's 60
  draws inside, and the interior-memory gate went red on 2026-12-25.) They add no light to the
  rooms: the patches and the grid already carry all the sun that comes in. They take no shadow of furniture, of a
  column or of an L-shaped room's partition, and they hop one opening only.
- **Both sides.** `windowViews` in `interiors/lib/critic.mjs` reads each window from the street
  (the painted opening) and from the room (the window `assemble.mjs` drew), and `checkAnchors`
  lists at each anchor the windows of the rooms it stands in and looks into, and refuses a
  window no anchor sees or one whose two sides differ. `node tools/critic_interiors.mjs` prints
  them and the blank score sheet carries them, so the critic judges each window against the
  window the town paints.

`tools/test_interiors_windows.mjs` runs the generator's own atlas code and reads every painted
glass back (its jambs, sill and crown within the 2 px a sash member is painted over the glass,
its head's curve within 1.5 px, its lights and meeting rail); casts rays across every window of
the slice (open inside its outline, wall just outside it); holds the dressing and trim of 34
furnished plans (the slice and two buildings of every 1871 kit) clear of every piece; checks
the sun's patches; and prices it. At 2026-12-08 the slice's 14 windows (two shop fronts, three
two-over-two flat-headed second windows on the first floor, nine segmental two-over-two windows
above and at the back) all read alike from both sides, each seen from an anchor. The slice is 7
draw calls and 2,123 triangles (glass 73, textile 84), 152 KiB, assembled in about 4 ms on the
worker (about 14 ms at the phone stand-in's 4x CPU throttle); its sun patches, recomputed only
when the hour moves the sun, take about 2 ms at 4x against the frame governor's 18.3 ms. The
GPU's share is not measured here (no browser), and no frame has been scored: the scored pass
is T-4075's.

## The 1904 Prairie Avenue houses (T-4100)

The houses the 1904 doors lead into are not kit templates: each K01 frontage house is drawn
by its own record. `tools/interiors_shells_1904.py` reads every one through the generator
(`generators/archetypes/k01_frontage_params.py`, the phase standing on 1 July 1904) and
writes `interiors/shells/1904.json`: the main body's outline and floors, each wing's
outline, floors and joint, every window and door with its sill and head, the back door
from `data/back_yards/1904.json`, and the roof. `--check` holds the file to the generator;
`tools/test_interiors_1904.mjs` runs it. A building of several parts gives the contract
`footprint.parts` (`{ id, polygon, levels }`): a room stands inside a part on its level, and
an outside opening on a part's wall that no other part on that level stands against.

`interiors/lib/mansion.mjs` plans each shell with `interiors/library/rooms-1904.json`:

- **Levels.** A basement under a principal floor raised 1 m or more (at least 2.5 m, its
  floor at grade or below): furnace room, laundry, cellars. Then the main body's storeys,
  and rooms under a mansard where its lower face (`mansardFaceHeight()`, the generator's
  `mansard_face_height` ported and held to it) clears a 1 m knee wall. A top storey drawn
  under 2.5 m is left unfloored and its windows counted.
- **Hall and stairs.** A hall strip from the front door to the back: at the side when the
  door stands within 3.2 m of a flank, otherwise round the door, its walls between the
  windows. The main stair climbs in it from the principal floor to the top storey; over
  the vestibule upstairs is a bathroom. Where the house is deep enough the strip's rear is
  a back stair, two flights a storey, from the basement to the roof; otherwise the hall's
  flights run the whole height.
- **Rooms.** Beside the hall the main body is cut between its windows into rooms: parlor,
  library, sitting rooms and dining room on the principal floor, bedrooms and a nursery
  above, servants' rooms on the top storey or attic rooms under the mansard. A wing is
  entered through its joint where its floor lies within 6 cm of a storey of the main body;
  its principal storey is the kitchen, with a butler's pantry by the joint where it is
  long enough. Light is gas and electric, both of 1904.
- **The census.** Every person `data/humans/inside_1904.json` places in the house (care
  infants included) is given a room to sleep in (`household`): servants in servants' and
  attic rooms first, infants in the nursery, the family in bedrooms. A plan in which
  anyone has no bed fails and is drawn again.
- **Counted, not hidden.** `unanswered` lists the openings no room answers and why: a wing
  storey not level with the main body, a door no floor inside walks out of, a window off
  its wall or facing another part, a bay against a solid wall, a dormer.

- **A front door below the floor.** Where a front door's sill stands more than a step under
  the principal floor (Goodman, 1612, 1.15 m under it; Sears/Meeker, 1815, through the 1902
  entrance block at grade, 1.65 m under it), it opens on a vestibule sunk to the door's own
  floor, whose inner flight climbs the rest across the hall, as both records describe; the
  floor is moved to meet the door, not the door to meet the floor. The shell tool exports
  1815's entrance block as a part of its own (`entrance`), with a lobby on its floor.

**K16 frame houses.** A `k16_timber` house whose record lays a `frame_house` is read from its
blocks: the block its street door stands in is the main body, the floors over the door's
are read from the window sills, and the blocks it shares a wall with are wings joined to it.
The plans need one rectangular main body, so a house whose street door stands in a smaller
front block before a larger body (2000 and 2010) is named and left; Walker (1720) plans.

**Walked into (T-4440, Kevin 2026-12-19).** In 1904 the page enters the Prairie Avenue houses
and nothing of the faded context town: `main.js` reads `interiors/shells/1904.json` (published
since T-4440) and the census, and hands `interior-entry.js` one row per house drawn in the town
(`contextRows: false`). A house is prepared on the entry worker as an 1871 building is, 40 m out:
`door.mjs prepareEntry` takes `{ mansion: { shell, people } }` and plans it there, then walks,
assembles and furnishes it as an authored plan (`interiors/lib/prairie-1904.mjs`).

- **The frame.** The shells' (x = v - W/2, z = D/2 - u) is the kit's frame turned AND mirrored,
  where the page's plan frame is the GLB's turned only. `planShell()` mirrors x (and walks each
  ring the other way to keep its winding) before planning; `houseRecord()` places the plan by the
  matrix buildings.js draws the GLB with (the plan's centre at the kit's (D/2, W/2), or a K16
  house's `centre_uv`), and refuses a house drawn mirrored or tipped. Placed unmirrored, 56 of the
  66 front doors would have stood over a metre from their own (`tools/test_interiors_1904_entry.mjs`).
- **The doors are the houses' own.** A street door within `PASSAGE_M` (3.5 m) of a door the
  house-doors layer hangs (the photo-matched front leaf, the back yards' back door) is that door:
  its Interact, its swing and the people who come and go by it are the house-doors layer's, and the
  rooms' portal opens when it does. No leaf is hung here. A front door's dark vestibule is hidden
  while the house is held, so the hall stands behind it; a back door drawn on an uncut wall takes
  the doorway's depth mask, as a hung door does.
- **The walls from inside.** The rooms fill the house's walls to their outer face, so the house's
  own model is cut round an eye inside (buildings.js shell cut, up to eight boxes: the main body
  and each wing standing out of it), and the rooms' own windows look on the street. The walker
  holds a visitor by the rooms' walls anywhere inside the main body or a wing (`withinShell`).
- **Not yet.** The carriage houses are planned (`coach.mjs`) but not entered; the household is
  not drawn indoors (in 1904 the town's days walk them in and out of their own doors, and inside
  the door they are not drawn).

**The Glessner House** (T-4583, `interiors/lib/glessner-1904.mjs`, written to
`interiors/landmarks/glessner_house.plan.json` and registered in `interiors/landmarks/1904.json`
by `tools/build_landmark_interiors_1904.mjs`). Richardson's house is authored, as the 1871
landmarks are, and placed the same way (landmark.mjs `landmarkRecord`, front `E`, the register's
`box` the rectangle of the north range the rooms fill). Its principal floor is drawn from the
HABS first-floor plan (IL-1015 sheet 2) in the survey's own feet (W west of the Prairie face, S
south of the 18th Street face): the library with its alcove under the main stair, the entrance
down at the Prairie Avenue door's sill with its steps up to the hall floor, the stair hall, the
hall and its bow, the parlour, the dining room and its bay, the corridor along 18th Street, and
the upper hall the main stair climbs to. The bow and bay follow the sidecar footprint's measured
outline. The rooms stand 1.25 ft inside the outer faces (the true walls are about 2.9 ft), and the
exterior's own sashes and panes stand in that depth, so the register's `cut_m` carries the shell cut
that far past the rooms, to the outer face, and a window looks out on the street or the court,
not on the back of a pane; the house's four boxes (the
range, the east wing, the bow and the bay) share a cut group, so from inside any of them all four
give way (buildings.js shell cut, T-4583). Furniture is authored: what Glessner's The Story of a
House (1923) puts in each room, including the library's partners' desk and a wing chair (drawn
after descriptions, models.json authored kinds `partners_desk` and `wing_chair`); positions are
reconstructed (L-1904-glessner-rooms-4583). The kitchen wing, the south wing's rooms, the
courtyard and the bedrooms stay shut. `tools/test_interiors_glessner.mjs` walks in from Prairie
Avenue to the library.

**The 1904 rooms' finishes** (T-4583, `interiors/lib/cloth-patterns.mjs` `dwellingFinish`). The 1904
room library names an oak parquet, papered and silk-papered plaster, a panelled dado under paper
and oak panelling, and until this they were not drawn: every 1904 room stood in bare boards and
white plaster. A dwelling's pattern array (T-4581) carries two more layers, each a multiplier
dyeing a lighter scan to oak: `parquet`, a basket weave of foot squares over the board scan, and
`oak_panel`, a framed panel two to the four-foot repeat over the plaster scan (the board scan's
knots would show through it). `oak_panelling` stacks the panel to the ceiling (a reception hall),
`panelled_dado_paper` and `oak_bookcases` stand it as a four-foot dado under the room's paper (a
dining room, a library), and `papered_plaster` and `silk_paper_plaster` take the dwelling's papers
by the room's use. `dwellingFinish` names the scan each lies over (`wallClass`, `panelClass`,
`floorClass`); the room library's finish names stay out of `FINISH_CLASS`, so the lighting's bounce
and the rooms seen through windows from the street (fake-rooms.mjs) still read these rooms as
plaster and boards. Every figure is reconstructed (L-1904-room-finishes-4583). It serves the
Glessner House and every Prairie Avenue house alike.

**Carriage houses** (`interiors/lib/coach.mjs`). The shell tool also writes every coach house
and stable standing on 1 July 1904 (`outbuildings`): from the K12 kit (its walls, the range
and lean-to, the stable basement), the district draft (its boxes and the glass and doors
painted on them, read through the draft's own mesh calls) or the K16 frame kit. Each is
planned with:

- **The ground.** The carriage room behind the widest carriage door; where the building is
  long enough, a stable beside it cut off between openings, a gangway before a row of
  stalls 2.4-3.6 m deep against the back wall, the stall nearest the carriage room a harness
  room and the next a feed room. With no stable beside, the stalls stand across the back of
  the carriage room (or one half of it, to leave a wall for the stair). A stall whose wall
  holds a door is left open as a bay of the stable.
- **The stair.** One straight flight a storey against a wall of the carriage room or stable,
  clear of the space inside every door (3 m inside a carriage door) and, under a roof, with
  2 m clear over its walking line.
- **Above.** A coachman's room at an end clear of the stair and the hatch, cut off between
  windows, and the hay loft; a storey whose walls stand under 2.5 m is floored as the room
  under its roof where the roof gives 2.25 m and a 1 m knee wall, and is otherwise left
  unfloored with its openings counted. Other parts (a range, lean-to or wing) are a room on
  each storey level with the main body's and high enough to stand in.

**Standing height** (the owner, 2026-12-08: "nothing too low to stand in should be possible
all buildings should be able to be walked into"). `tools/test_interiors_1904.mjs` fails if a
planned 1904 house or carriage house has a storey under 2.5 m (2.25 m under a roof), a room
under 2.1 m, a walked door under 1.9 m clear or with a sill over 0.25 m, steps that do not
climb their sunk floor, or a flight off the contract's rise and going; and if a building the
1904 scene sends people into (`data/humans/doors_1904.json`) has no plan and is not named
with why.

On 2026-12-08, all 65 K01 houses and one of the four K16 houses plan, with 378 of the
census's 402 people in them; 96 of the 98 carriage houses plan (the draft draws no door on
two Indiana Avenue coach houses, 2011 and 2017). Left, each named in the test: Glessner House
(authored, entered since T-4583 from its own plan), the K16 houses 2000 and 2010 (their street doors in a front block), the K16
cottage at 1638 (a form whose openings are not read yet) and the Robbins house, 2126, whose
district draft draws no door on its walls. The 1904 anachronism list
(`interiors/anachronisms/1904.json`) keeps out fluorescent tubes, television, radio sets,
electric vacuum cleaners and Bakelite, each dated by a patent read on Google Patents; no
style after 1904 is listed yet, for want of a source read that dates one.

## Judging a room (T-4061)

Interiors are judged as the street is (RENDERING.md § 0 and G0): an independent critic scores
fixed camera anchors 1-10 on the same eight axes against a reference set, with a written
justification for every score and a specific fix for every axis under 8; a pass is a mean of
at least 8.0 with no axis under 7, in at most four iterations. `interiors/lib/critic.mjs` holds
the axes, each with what it asks of a room (atmosphere indoors is the depth of a deep shop and
the street bright through its glass, not fog).

- **Anchors.** `interiors/critic/anchors-1871.json` stands thirteen cameras in the slice building
  (`context1871_core_0108_006_n_r03`, planned as the town places it: see "Signing off the slice")
  in its plan's frame (`at` = [x, z]; `yaw_deg` 0 looks at
  the front wall, 90 toward +X; eye 1.6 m): the sales room from the street door and toward its
  glass, the back store, the first-floor stair hall and front office, the top-floor rooms
  through their sliding doors, (T-4071) the second-floor front room and the two lofts at the
  back, and (T-4075) the third and fourth floors front and back, so that every window of the
  slice is seen from inside. Each is checked against the generated plan: inside its room,
  0.4 m clear of every wall, off every flight and well, 0.2 m of headroom over the eye, and a
  view at least 2 m deep, followed through open portals until a wall, a closed door or glass
  stops it. Together they stand on every storey and in daylight. `anchorPose` carries an anchor
  into the town's frame by the building's placement, as `city-context.js` places the building.
- **References.** `interiors/critic/references-1871.json` names each picture by its source
  record (T-4058), which carries its rights status: Leslie's 1866 engraving of Crosby's Opera
  House under gas, and the interior plates of Cummings and Miller (1865), Woodward (1869),
  Bicknell (1872), Vaux (1857) and Beecher and Stowe (1869). A picture is looked at, never
  sampled, and none is committed: each is viewed where its record says. Only a picture whose
  rights allow it is put before the critic; the Clarke House booklet's photographs of restored
  rooms (rights unread) are kept out with their question for the owner. No present-day
  photograph of a surviving room is in the set yet.
- **The sheet.** `node tools/critic_interiors.mjs --out DIR` prints each anchor's pose and what
  the plan says it sees, and writes a blank sheet: every anchor, all eight axes, its readings
  and its references. `--score FILE` refuses a sheet that misses an axis, a justification, a
  fix under 8 or the frame scored, whose critic wrote code under review, or that judged another
  plan, and prints the verdict. `tools/test_interiors_critic.mjs` holds all of it, on the slice
  as it stands: empty, no furnishing yet (T-4073).

No frame has been captured or scored yet: the interiors are not drawn in the town until they
can be walked (T-4067), and the scored pass is T-4075's. A pose gives `local_e`, `local_n` and a
compass yaw as `tools/critic_shots.mjs` stands its sweep stations, and the eye's height above the
building's base, for a walker that stands on interior floors.

## Portal culling (T-4069)

The ticket: "Draw the current room and rooms seen through open portals; a building is one
walkable space and rooms are cells for drawing and lighting." `interiors/lib/cells.mjs` turns a
plan into cells, one a room, joined by every portal that can be seen through (doorways,
archways, sliding doors, open bays and windows between two rooms) and by each flight's well;
`visibleRooms` answers the rooms seen from the eye.

- **The test.** From the eye's point, each portal is the arc of plan directions through it, the
  plan distances at which they pass it and the slopes that meet it between its sill and head (a
  well: between the ceiling below and the floor above, the slab taken as 0.4 m). A room is seen
  along the directions and slopes that pass every portal on the way, each portal no nearer than
  the one before. A straight sightline meets each opening in that order at a height inside it,
  so no room in view is culled; the ranges are taken whole across each portal, so a few rooms
  out of view may be drawn. A portal within 0.35 m of the eye (in plan and height: a visitor in
  a doorway, on a flight) opens every way, and both its rooms are the eye's. An eye in the
  building but in no room is drawn every room; a plan of several parts (T-4108) is drawn whole
  until its parts share one frame here.
- **From the street.** Only an open street door shows a room (the town paints its windows); a
  door whose leaf is shut is a wall, so from the street a building whose doors are shut draws no
  room at all. Every other portal is drawn as an opening (no leaf hangs in it), so it is open.
- **What is drawn.** `assembleInterior(..., cells: true)` makes each class's parts a level's rooms
  rather than its levels (a flight and its well's slab are its foot room's), with `cells` naming
  each part's room; `door.mjs prepareEntry` asks for it. `batched.mjs showRooms` hides the rooms
  out of view, and `drawRuns` draws the rooms in view that lie next to each other in the buffer
  as one range, so a GL without multi-draw issues one draw a run, not one a room; three's
  per-part frustum test, which would break the runs, is off. `heldIn` keeps the slots, lamps and
  fittings (T-4073) of the rooms in view, so whatever a room holds is drawn and lit with it.
- **The page.** `interior-entry.js` culls every prepared building each frame from where
  `walker.js apply()` puts the eye.

`tools/test_interiors_cells.mjs`, 2026-12-08: from 490 eyes on the floors of 35 buildings (two of
every 1871 kit and the slice), 181,608 rays through every portal and well and all round meet,
first, a room drawn; from the street, rays through each of 104 open street doors do too; 1,008
doorways, 10 archways and 74 sliding doors are each seen through both ways. From every 0.4 m of
floor of six buildings of every kit and all 59 commercial_6 blocks, the vendored three issues at
most 35 draws for the rooms in view (a commercial_6 standing in its dog-leg stair hall, seeing up
and down all six storeys; a mean of 2 to 9 a kit), against the I02 ceiling of 60, and at most one
a class, seven, with multi-draw. The cull and its draw lists take about 15 µs a building at the
median and 60 µs at the 99th percentile, about 0.24 ms at the phone stand-in's 4x throttle against
the frame governor's 18.3 ms. Drawn whole, a building is one range a class (six draws); culled, it
draws more ranges but on average 18 % of a commercial_6's triangles (23 to 78 % in the other kits
of more than one room), and those are what furniture, textures and lamps will multiply. The GPU's
share is not measured here (no browser).

## The rooms' surfaces (T-4115)

Every material class the page draws (`assemble.mjs MATERIAL_CLASSES`) takes its base colour,
normal and roughness from the materials library (`interiors/materials/library.json`, written by
`tools/interior_materials.py` to `assets/textures/interiors_cc0/`), by `interiors/lib/surfaces.mjs`:

- **The arrays.** The library's room materials are one layer each of three array textures
  (`interiors_{basecolor,normal,roughness}_array.ktx2`, 1024, 512 and 512 px, eight layers:
  pine boards, lime plaster, wallpaper ground, grained wood, brick, cast iron, glass and linen).
  A class reads its layer by its own UVs, which are metres, repeating every `tile_m`; `textile`
  is linen (the manifest's `classes`). One program serves every class; the layer is a uniform.
- **The tiers.** The KTX2 arrays come through the exterior's one KTX2 loader (`ktx2.js
  loadCompressed`), which drops the top mip on the light texture tier (a phone). Where that path
  cannot serve, the image fallback packs the masters (JPEG) into RGBA8 arrays at half the
  arrays' size, a quarter on the light tier; where neither arrives, the flat finishes, which are
  the layers' measured means and what `light.mjs` bakes the bounce with.
- **The shader.** A patched `MeshStandardMaterial`: the base colour multiplies a white diffuse,
  the roughness map a roughness of 1, and the normal perturbs the normal in a tangent frame from
  the screen derivatives (the batches carry no tangents). `lit.mjs` chains the patch before its
  own, so the rooms' light is read with the relief's normal.
- **The glass.** Near-polished (roughness 0.05), with the glass layer's normal map as its
  waviness, so the reflection probe's ray, and the room seen in the pane, waver. The street
  through it keeps `light.mjs`'s share (`1 - GLASS_OPACITY`), tinted by the glass layer's mean
  colour (its brightest channel 1: it takes light out, never adds it); the film over it is the
  old 0xcfe2dc on average; the reflection is not dimmed by the film's coverage.
- **What it costs.** The page-bound arrays are 16.8 M texels: at most 16.0 MiB at Full and 4.0
  MiB at Light compressed (a byte a texel), and 16.0 and 4.0 MiB as the image fallback, against
  T-4056's kit allowance of 40 MiB (phone, Chromebook, shared) and 80 (desktop), which nothing
  here raises (`tools/test_interiors_surfaces.mjs`). The trim sheet and the dressing arrays are
  not loaded by the page.
- **The boards, dealt (T-4529).** The pine scan is thirteen boards across its two metres
  (`surfaces.mjs BOARDS`: joints every 78.8 of 1,024 rows, measured on its relief), each running
  the whole tile, so a floor repeated the same boards knot for knot every two metres each way.
  The shader counts the boards across the grain and gives each one of the scan's thirteen at its
  own start along the grain; colour, relief and roughness move together and are read with the
  unshuffled UVs' gradients (`textureGrad`), so no coarse seam runs along a joint. The hotels'
  parquet (`batched.mjs`) swaps the first `vIMUv / uIMTile` for its own strip, as before.
- **The boards' lengths (T-4529).** A dealt board still ran the whole floor and the scan came
  round on it every two metres. A plain floor's boards (a room's face that looks up; never a
  wall's, a ceiling's, a placed piece's or a printed floor's) are cut to lengths
  (`surfaces.mjs LENGTHS`): a butt joint about every 0.8 of the tile, moved up to a tenth either
  way, so a length is 1.2 to 2 m and never longer than the scan; each length takes its own board
  of the scan and its own start, and the joint is a dark line 3 mm wide, thinned by the pixel's
  size so it does not crawl far off. `lengthAt` is the same rule for the tests.
- **A placed piece (T-4529).** An instanced draw starts each instance at its own place in the
  scan (from where it stands; a whole number of boards across the grain), so the chairs round a
  table are not copies of one piece of wood; a `textile` piece scales its UVs with its instance,
  so a rug's weave keeps its size on a rug of any size.
- **Grain along the member (T-4529).** `models.mjs` knows which roles are wood (`GRAIN_CLASSES`)
  and lays the scans' grain (u) along every member: a box along its longest side (`board`), a
  turning up its axis, a hoop or a round top's edge round it, the show-wood rim of a padded back
  round the rim. A narrow member is centred on one board of the pine scan, so no joint line runs
  down a leg; a wide top is glued up of boards. Flat lathe bands (round tops, seats, lids) lie
  in their own plane, a cushion's boxing and a soft cloth's skirt are laid by their own length:
  no triangle of the kit is left without area in its texture (3,847 were; `test_interiors_surfaces`).
- **The dressing's materials.** Every material the dressing kit names is in the library: the
  21 it wanted, textiles first, are painted (`tools/interior_procedural.py`, deterministic,
  seeded, graded reconstructed, under `textures/camp_1812_pbr/`'s project terms) and held to
  their albedo bands by the gate, in their own arrays (`interiors_dressing_*_array.ktx2`, 512,
  256 and 256 px), which no page loads until the dressing is drawn. No recorded CC0 source fits
  them: the camp's cattail mat and hay and photo_1871's slate roofing are named in the library
  with why not.

## Interior light (T-4072)

The ticket: "A LightProbeGrid baked over a few frames at load; gas jets or oil lamps by room
kind; one box-projected reflection probe per room; one tone mapper and LUT shared with the
street." `interiors/lib/light.mjs` bakes and composes a building's light (pure, no three);
`interiors/lib/lit.mjs` draws it; `interior-entry.js` runs it a slice a frame for each prepared
building; `interiors/light/lamps.json` is the lamp kit.

- **The lamps.** The plan's lamps (T-4073 `spreadLamps`; spread here too when a plan is not
  furnished) burn by their kind in `lamps.json`: a gas pendant or bracket, an oil lamp, desk lamp
  or bracket, a lantern, a candlestick, a hearth. Each kind's fuel is graded and cited as the
  furnishing kit's are: gas from Chicago's gaslight of 1850 (an open flame before 1890, a mantle
  from 1890, both from the Chicago Public Library's account), kerosene from Gesner's patent of
  1854, electric from Edison's of 1880; candles, whale oil and firelight cite nothing and are
  `reconstructed`. A lamp whose fuel is outside its years falls to `reconstructed`; in 1871 every
  lamp is gas or kerosene, and the anachronism gate keeps the incandescent lamp out. Each kind's
  candela and colour temperature are ours (a fishtail jet about 24 cd at 2000 K, an oil lamp
  about 8 cd), no record read here giving them.
- **The grid.** Probes stand a metre apart across and 1.2 m up inside the rooms (the spacing
  grows in a large building, at most 2,048 probes), each holding nine spherical-harmonic
  coefficients. The bake, once a building, projects each lamp onto its probes and each window,
  by its lites and their sub-panes near and whole from afar, as the sky above the probe and the
  street below it, seen through glass of 0.85 transmittance; a room's outline that is not
  convex hides what is round its corner. Each hour then composes the coefficients from the
  street's own light (`world.js interiorDaylight`: the key, the sky fill, the ground), adds the
  sun's patches (T-4071 `daylight.mjs sunPatches`, drawn: below), and adds each room's bounce,
  an integrating sphere of its finishes with the light borrowed through its doorways and stair
  wells. Point sources are de-rung (Lanczos' sigma factors) so a lamp casts no black lobe.
- **The lamplighter (ours).** A room's lamps burn when the daylight it has, its own and its
  neighbours', is less than they would give; lamps and sky are in lux scaled between the
  street's day and night keys, so a lit room at dusk reads against the street as it should.
- **The lamps seen (T-4075).** Every lamp but a hearth's fire is drawn where it burns
  (`interiors/lib/lamp-draw.mjs`): a globe or chimney about the flame (`GLOBE_M`, 6 to 8.5 cm)
  on its fitting of cast-iron rods (`fittingOf`: a stand lamp's column and foot, a bracket's
  drop and its arm to the nearest wall, a pendant's rod to the ceiling). The fittings are lit
  by the rooms as the furniture is; the globes are drawn unlit, at the lamp's candela over the
  globe's projected area in the scene's units when it burns (hundreds of times the room's own
  light, so it blows out as a flame does in a photograph) and as frosted glass in the room's
  key (`GLASS_OUT`) when it is out. Two instanced draws a building, packed by the rooms in view,
  taken from the furniture's allowance under `DRAWS_INSIDE`.
  2026-12-19 (Kevin "Keep going"; the critics on PRs 3044, 3047 and 3049 found the pendants read
  as grey balls): the glass is a turned frosted tulip (`SHADE_PROFILE`: a neck seated in its
  gallery, a belly about the flame one radius across, a waist and an open flared lip, drawn both
  sides), a pendant carries its gallery, burner body and key and a drop finial under the shade,
  a bracket its gallery, and glass that is out shows at 1.5 times the room's key (`GLASS_OUT`),
  milk-white beside the ceiling rather than grey. The churches' chandeliers carry twelve frosted
  shades on their rings, a boss and a drop finial (`church-decor.mjs` `chandeliers`).
- **The page.** The patched materials (one copy of each class's material a building, under one
  program a class) read their diffuse light from the grid by three's own LightProbeGrid maths
  and their specular light from the room's box-projected reflection probe, blended to the
  diffuse light as the finish roughens; the street's direct lights and sky fill are taken off
  them. No LightProbeGrid is put in the scene, which would light the whole town. The sun's
  patches are their surface's material lit by the key too, drawn over it, so the patch is the
  surface lit and tone-mapped once. Tone mapper, exposure and grade are the street's (ACES
  Filmic); there is no LUT here or in the street, so there is none of the interior's own.
- **The eye's white balance (T-4529, ours).** A room lit by the sky alone has blue light, and
  its white plaster read lavender; a gas-lit one read orange throughout. The meter keeps each
  room's colour of light (`light.mjs` `meterAll` `hue`: its probes' even light, brightness taken
  out) and the eye answers `BALANCE.share` (0.2) of it in each channel, held between
  `BALANCE.min` and `BALANCE.max` and put back to the same brightness (`balanceOf`). The page eases
  it with the stops (`interior-entry.js` `meter`) and `lit.mjs` multiplies the light every room
  face sends out by it (`uIPBalance`). Most of the cast stays: sky light is still cool and
  gaslight warm. A fuller share turned the bank's plaster pink, because the light's colour is
  bluer than a cream wall under it looks. The street through the glass is not balanced.
- **Dinner by gaslight (T-4866).** In the 1871 hotel dining rooms with
  all-gas fixtures, the blue component of the 2000 K light was so low that
  the shaded parquet at Palmer lost it entirely at dusk. For the light
  on surfaces, `diningGaslight` moves each channel 48% toward the light's
  own luminance. This estimate keeps the warmth of the light while making
  the printed china easier to distinguish from linen. It applies to the
  direct lamp contribution as the probes are baked, and to indirect lamp
  light after the rooms exchange flux. The globes and daylight retain
  their original colours. The lamplighter follows the same rule.
  See `L-1871-hotel-gaslight-4866`. For comparison, stand in Palmer's
  dining room at (8.08, 8.50), look toward (11.70, 8.50) with a pitch
  of −22° and switch the lamps off and on at 17:30.
- **A sun patch keeps its boards (T-4632, ours).** The sun on a floor is some two hundred times
  the room's own light and the eye inside is open for the room, so a patch of sun drew pure white,
  no boards and no carpet in it (the walkthrough audit of 2026-12-24). `lit.mjs` holds a patch to
  `SUN_PATCH.over` (3) times the light its face has from the room, in the sun's own colour: it
  reads four times its surroundings, bright and with its grain, in a dim hall and by a parlour's
  bay alike. The room's bounce from the sun is unchanged (the grid's own).
- **The eye's adaptation (a liberty, ours).** `world.js setIndoorStops` eases the street's
  exposure by the stops `meterStops` reads from the eye's room and the rooms it sees: its key to
  mid-grey, no window seen more than `WINDOW_OVER_STOPS` (2) past sRGB 252 and no surface under
  sRGB 2. The street may glow white through the glass so the room reads (Kevin, Dec 11 2026). A daylit back room holds
  12 to 13 stops between its window and its darkest wainscot, more than the tone mapper's 11, and
  a lamplit room at night more than that between flame and corner. Where a room's range is more
  than the tone mapper holds, its shadows are lifted, light from every way at once, just enough to
  read at the stops of the brightest room it is seen from. This is a presentation choice, not
  evidence: the eye's local adaptation, which one exposure cannot do. Since T-4075 the lift and
  the daylight's share of a room's bounce are not even through the room: each probe takes them by
  its view of the room's windows and openings (`BOUNCE_FALLOFF`: 1 - 0.7 + 0.7 (view / mean)^0.6,
  the bounce's weights averaging 1 over the room so its flux is the sphere's, the lift's never
  under the room's lift), so a side-lit room is brightest by its windows and doors and dimmest in
  its far corners, as the critic asked ("evenly lit", Dec 11 2026). The weights are ours.
  T-4191 (the critic's lighting still about 3 of 10, Dec 13 2026: a deep shop's pale walls as
  bright at its back as by its glass) goes further. The bounce's weights are all fall-off
  (`BOUNCE_FALLOFF` share 1, power 0.6), and an opening counts toward them by how bright the room
  beyond it is beside a window (`glow`: what a window lets in, spread over that room by the
  sphere), so a doorway into a dim back store no longer lights up the back of the shop. The lift
  of a room with windows of its own is now a toe, not a fill: each probe's dimmest way, m, is
  raised to m + T exp(-m / T), T the irradiance the room's darkest finish needs to show at sRGB 1
  (`DARK_OUT`, no margin), so its deepest shade is held off black and the lit part keeps its
  fall-off; a room with no window keeps T-4075's lift (sRGB 2, a quarter stop over). On the
  slice at the scene's hour the sales room's floor in its back third takes 2.9 stops less light
  than its floor within 2 m of the front glass (1.4 under T-4075), the back store's 1.1 (it was
  -0.2: brighter at the back); `tools/test_interiors_light.mjs` holds both to a stop.
- **Spread over frames.** The renderer shares a 1 ms slice across nearby interiors, nearest
  first. It prepares materials in small groups and swaps them together. Each new set of sun
  patches stays hidden until all its levels are ready.

**T-4490 (December 2026).** As the visitor approaches, the entry worker computes the initial
lighting alongside the walk and mesh. It sends the packed textures, sun patches and four
buffers of probe data to the page. If the light has changed by the time they arrive, the page
uses the probe data and recomputes the hour. Later changes of lamp or hour also run in
slices. Without a worker the page does the initial calculation in slices too. The lighting
test runs the actual worker, compares the result to the fallback and switches from afternoon
to night while an entry is pending.

The page groups receivers facing the sun once per relight and
can pause after eight receivers of a single pane. Rooms without openings need a single bounce
calculation because their incoming light never changes. Empty probes take light from the
previous ring only. The packed texture copies the two outside planes into its padding. The
six reflection faces read only the coefficients that contribute along their axis, interpolated
in the same order as the general shader lookup. The grid, probe count and phone limits remain
the same.

At the doorway, each material class reuses one temporary geometry while Three.js copies
its parts into the batch. Door leaves move to the hinge during the same pass that maps their
textures. Against the earlier renderer, the 35 buildings produced identical attributes,
indices and draw ranges for 1,686 parts across 196 batches. The hinge and texture coordinates
also matched for 24 combinations of door width and height.

`tools/test_interiors_light.mjs`, 2026-12-08, on 35 buildings (two of every enterable 1871 kit and
the slice): the bake and relight take a median of 27 to 33 ms and at most 74 ms at the phone
stand-in's 4x throttle (three runs), over at most 75 frames; a frame's light work is 1.2 ms at 4x (`SLICE_MS` and a unit
at the 95th percentile) against the frame governor's 18.3 ms. The largest building holds 146 KiB
on the GPU (the grid, RGBA half floats, and the reflection probes, 4x4 texels a face) and 538 KiB
on the CPU (the bake's transfer, and the textures' sources three keeps); the two buildings held at
once, 1.34 MiB of the 6.3 MiB the 1871 phone profile has under its ceiling. At the nine critic
anchors at 10:00, 13:00, the scene's 16:00, 17:20 and 21:00, a frame shaded as the page shades and
tone-mapped as the street does has no pixel at sRGB 0 and no window pixel above 252. Not measured
here: the GPU's share of the frame and a real phone's (no browser); the textures' look in a
browser; the bake on a worker (it runs on the main thread, a slice a frame).

**One daylight path (with T-4071).** The grid's window light is baked from the same panes
`assemble.mjs daylight` gives `daylight.mjs`, and its sun is the flux of `sunPatches` over them
(the key, times each patch's area and cosine, through the glass): the test holds the sun each room
takes into its bounce to its patches' own, and the patches the page draws (`patchBuffers`) to the
same sunlit area. Over 140 sunlit building-hours the patches carry a median 0.99 of what the
panes pass (the rest leaves by inner doors or falls past the floors and walls); in 7 of 625
room-hours a notched room's patches carry up to 1.10 of it, daylight.mjs's stated simplification
(no shadow of a room's own inner corner), held under 1.15.

**Memory against T-4070.** The light is held from install (40 m out), so it counts outside as
well as in: with two buildings held, 1.34 MiB on top of the 1871 phone profile's 918.7 MiB is
920.0 MiB of its 925 MiB ceiling. Inside, T-4070 lets go 0 to 12.9 MiB of the street's pictures
by stand; at the stands where it lets go nothing (the front rooms) the light's 1.34 MiB still fits.
### Glass, mirrors and metal that answer a moving eye (handover A4, 2026-12-24)

Until now every furnished thing that is not wood, plaster, brick, iron or cloth was drawn as tinted
linen (the model kit's stand-in), and a decor painter's brass as tinted plaster: a brass
candlestick, a looking glass and a goblet all had the weave and the matt response of cloth. In
1871 a face may now carry a **finish**, a byte a vertex (`ipFinish`, `interiors/lib/finish.mjs`):

| finish | carried by | what `lit.mjs` does with it |
|---|---|---|
| glass | a role that wants `bottle_glass` (bottles, a hotel table's goblets) | near-polished, the room behind it read off the room's reflection probe along the line of sight bent a little into the glass (no refraction pass), darker by the glass's colour and toward its edges, a highlight |
| polished metal | `brass`, `copper`, `tinplate`; a painter's brass on the plaster class; the hotels' brass gas fittings (the material's `userData.ipFinish`) | metal: no diffuse light, the probe reflected in the metal's own colour, a highlight |
| painted iron | a role or a painter's face in the `cast_iron` class; the bank counter's bronzed and black iron | smooth paint in its own tint (the casting's texture is taken off) at roughness 0.42: a broad soft sheen |
| silvered plate | `mirror_glass` (1871's looking glass) | a metal of a plate's reflectance at roughness 0.03 showing the room's probe, held near the room's own light, no highlight of its own |
| glaze | `porcelain`, `earthenware`, `marble` | a smooth dielectric: its own colour and a soft reflection of the window |
| pane | a furniture role in the `glass` class (a show case's plates) | the windows' film as before, but the room's windows may show in it, and a highlight |

- **Nothing is added to a frame.** No draw, pass, texture or uniform: the byte rides the geometry
  that has a finish (the model kit's shared geometry, the building's own batches) and a geometry
  without it reads 0 and is shaded exactly as before, which is how the other years are left alone
  (`createModelKit(..., { finishes })` is asked only where the room library's year is 1871; the
  painters that set it are 1871's). The stand-in's weave (colour and relief) is taken off a finished
  face: its colour is its tint over the layer's mean, read from the layer's smallest mip.
- **The highlight** comes from the probe grid's first-order terms, which the irradiance lookup
  already holds: the way most of a point's light comes and how directed it is (a directional light
  of irradiance E has first-order terms 0.4886 E), seen in the finish's lobe about the reflected
  ray, never tighter than `GLINT.source_n` (4, about 33 degrees to half: a window or a row of shaded
  flames is not a point, and the kit's turned pieces have six or eight sides, on which a tight spark
  showed from almost nowhere). It is a soft sheen on the side of a piece that faces the light,
  which moves over it as the eye moves and dies where the light is even. Each finish has a gain
  (`RESPONSE[finish].glint`: a dielectric reflects a twenty-fifth of what a metal does). It is an estimate of where
  the light is, not a lamp's image: where two lamps balance it stands between them.
- **The reflection** is the room's box-projected probe (four texels a face): a soft picture of the
  room's walls and windows that moves coherently as the eye steps sideways. T-4075's cap (1.5 times
  the room's mean light, which stopped a milky sheen on matt boards) stays for plain faces; a
  finish may show the window up to `RESPONSE[finish].reflects` times the mean.
- **A looking glass is not an opening.** The probe holds a window as a patch of sky, and a clean
  plate facing one showed a rectangle of sky on the wall (the first pictures: it read as a small
  window). The plate is held to 2.5 times the room's mean light and 30% of what it shows is the
  room's own even light at half (`MIRROR_HAZE`, an old plate's bloom): a pale glass that brightens
  and cools toward the windows as the eye moves, with no detail that could be read as a second room.
- **Turned pieces are rounded** where they have a finish (`models.mjs` `rounded`): facets that meet
  within fifty degrees share a normal, so a highlight slides instead of jumping facet to facet.
- **The hotel table's goblets** are two pressed-glass goblets in the `hotel_dishes` model (role
  `glass`, the same draw as the dishes).
- **What a glass stands on (T-4529, T-4877).** The reflection probe contains the floor but
  omits the table. When the viewer looks down, the glass shows a pale support with an estimated
  albedo of 0.7 (`GLINT.stand`). Dark bottles use the light on their own surface. Clear hotel
  goblets use the light on a horizontal tabletop. This applies to the serving set and the
  individual glasses drawn by `hotel-public-decor.mjs`.

All of it is `reconstructed` (L-1871-glass-interiors): the numbers are ordinary ones for the
materials, and no record read here measures a finish in 1871. Not done: the lamp shades
(`lamp-draw.mjs` draws them unlit; a frosted shade that takes the room's light when out, and a
chimney that shows the flame through clear glass, would need the same byte on its two draws); the
downloaded furniture's own materials (a GLB keeps its photograph's baked look); gilt frames, the
works' polished steel and the cast-iron lamp rods outside the hotels; refraction of the street
through window glass.

## The street through openings (T-4070)

The ticket: "Draw the street only through windows and open doors; release distant exterior
textures while inside." Acceptance: "Memory inside at or under the street's at the same stand."
`interiors/lib/outlook.mjs` answers what of the street the eye can see; `renderers/web/js/street-
through.js` hides the rest for the frame and lets go of the town's pictures nothing seen draws.

- **The outlook.** `cells.mjs cellGraph` now also lists each room's openings to the street
  (windows, hoist doors, street doors). `outlook(graph, eye)` takes the sightline bundles that
  `visibleRooms` carried into each room in view and passes them through that room's openings (a
  shut street door is a wall): the street is seen along those plan directions, slopes and
  distances, and nowhere else. `street` is `some`, `none` (a room with no opening in view: no
  street at all) or `all` (the eye in no room). `seesSphere` tests a sphere against it, keeping
  anything within 1 m of the eye. `nearOutlook` is the union of the outlook from the eye and from
  eight points 1.5 m round it that fall in a room: what a step or two would show.
- **The draw.** `interior-entry.js beforeRender()`, just before `confidence.render`, hides every
  leaf mesh of the scene whose bounding sphere the outlook does not see, and `afterRender()` shows
  it again, so nothing else in the page sees a mesh hidden. Kept whole: the interiors
  (`userData.streetKeep`), anything three does not frustum-cull (the sky), a mesh with children,
  and while shadows are drawn, every shadow caster. Each mesh's answer is remembered while the eye
  stands still. The test is per mesh, so a 75 m cell of the town is drawn whole if any of it is
  seen; inside an instanced mesh, three's own frustum test still decides.
- **The pictures.** Inside, a picture of the context kit (`city-context.js` marks each with the
  kit.glb image it came from) that nothing seen from the near outlook draws, for a second, goes
  to a one-texel stand-in and its GPU copy is given back. On a phone the page holds no copy
  (upload-release.js), so the kit.glb is read once from the browser's cache and only that
  picture's encoded bytes are kept until it comes back. A picture wanted again is decoded
  (capped as at boot), uploaded at most 4 MiB a frame on a phone (16 MiB elsewhere), nearest
  first, and its mesh is hidden until then; on the street everything comes back the same way.
  The landmarks' pictures (texture residency) go distant inside where no opening shows them
  (`setOutlook`), and return within the street's reach once the visitor is out.

`tools/test_interiors_outlook.mjs`, 2026-12-08: from 350 eyes in 35 buildings (two of every 1871
kit and the slice), 26,300 sightlines that reach a window or open street door without meeting a
wall are drawn at every point out to 300 m. With the street doors shut, a mean 76 % of the
street round the eye to 300 m is culled (47 % in a factory to 92 % in a commercial_3); 35 of 420
eyes see no street at all. On the 1871 town round the slice building, modelled from kit.glb at a
phone's sizes (29.3 MiB of the kit's pictures on the GPU), between 0 (the front rooms) and
12.9 MiB is let go inside (the shop-front sheets and parts; the facade atlas is always seen
through the windows), while 432 KiB of encoded pictures are kept; at every critic anchor and
room centre the textures on the GPU and the kept bytes, inside, are at or under the street's.
Coming back out costs one read of the 2.5 MiB kit.glb from the cache, decoding the pictures and
13.3 MiB of uploads over 5 frames at 4 MiB a frame. On a desktop nothing of the kit is let go
here (every sheet is seen through some window; the desktop's reach is wider), and up to 6 of the
7 landmarks within its 160 m reach go distant. Through `interior-entry.js`, in from the street and
out again, up to 330 of the model town's 349 meshes are hidden a frame inside, all are shown on
the street, and the work is about 0.3 ms a frame standing and 0.7 ms a step on at the phone
stand-in's 4x throttle, against the frame governor's 18.3 ms. The test has no browser or GPU: the
bytes are counted as resident-estimate.js counts them, the decode is the JPEG's own size, and the
phone's real heap and the GPU's own saving are not measured here. A painted sign page (a canvas)
is not let go: there is nothing to make it again from.

## The ceilings (T-4056)

What one walkable interior may cost, per 1871 device tier, before any interior ships. The
numbers and their argument are `tools/memory_ceilings.json` `interiors`; the rendering side is
RENDERING.md "Interior ceilings (T-4056)". The device's 1871 total stays the memory gate's:
these ceilings fit under it or they say by how much they do not.

| tier | one building | shared kit | draws inside | triangles inside |
|---|---|---|---|---|
| phone (light) | 25 MiB | 40 MiB | 60 | 150,000 |
| Chromebook, shared | 25 MiB | 40 MiB | 100 | 300,000 |
| desktop | 25 MiB | 80 MiB | 160 | 500,000 |

Two buildings are held at once (interior-entry.js `HELD`: the one walked and the next), and the
kit is resident before a door opens, so outside = street + 2 x building + kit.

**Detailed 1871 landmark furniture (T-4912).** A room can include hundreds of chairs.
A turn at the dress circle changes the rows in sight even when the visitor stays put.
After the portal walk, `furniture-view.mjs` tests the bounds of each fitted piece
against the camera. Both held buildings share the allowance. People share the draw allowance.
The shell, lamps, contact patches and other visible meshes in the room group take their
share of the triangle budget first. Each in-frame
piece gets at least its coarsest mesh. Apparent size and the cost of each finer mesh
then decide which pieces get more detail. A small preference for the previous level
keeps similar pieces steady during slow turns. A split between levels needs a spare draw.
If the coarsest meshes alone cost too much,
the room keeps all visible pieces.

The original room matrices and colours still determine placement, seating and inspection.
Each level uses the same textured material, including its lighting and tint mask.
Light keeps its procedural models. XR and other views without a single perspective
camera use the original room packs. If the optional detail file is missing or a model
has changed, that model keeps its original geometry.

Rebuild `interiors/furniture/landmark-detail.bin` after changing a generated model.
The builder reads the original GLBs and checks their recorded media hashes. It stores
indices into those models, with UV references for triangles crossing a texture seam.
The browser expands only levels it draws. The builder uses the offline copy of
meshoptimizer 1.2.0 in `tools/vendor`. From `chicago/4d`, run

```sh
node tools/build_landmark_detail.mjs
node tools/build_landmark_detail.mjs --check
node --test --test-name-pattern=T-4912 tools/test_interiors_models.mjs tools/test_interiors_landmark.mjs
```

**Modelled** (Node, `tools/test_interiors_ceilings.mjs`, every kit's largest building installed
and lit by the page's own module): the slice building holds 5.2 MiB empty, 3.4 of it the walk
grid; the largest, a commercial_6, 23.0 MiB, 17.7 of it the walk grid (0.05 m cells, about 11
bytes a cell a level), and 24,576 triangles. The kit's textures (T-4063) are 14.0 M texels: 14.0
MiB block-compressed, 3.5 at Light; the image fallback (RGBA8, no block format or `?ktx2=0`) is
56.0 MiB at Full, over the Chromebook's and shared's 40.

**Measured** (a browser, `tools/measure_interior_memory.mjs --gate`, the same GL meter as
`measure_memory.mjs`): the slice at 390 x 780 and 1280 x 800, with and without `?interiors=1`,
at the street stand, the open door, each critic anchor and out again. CI's frame-time workflow
runs it (job `interior-memory`) and its readings go to `docs/measurements/T-4056-interior-*.json`.
On the phone (2026-12-09): the slice 7.4 MiB as the page plans it (commercial_5, 24 rooms), two
held 18.3; at most 37 draws and 29,324 triangles of its own inside; every anchor stood in its
room. The switch costs 59.0 MiB at the street stand after GC (1,011.2 against the control's
952.2), and inside reads at most 1,052.4 after GC, 1,075.5 as it stands, against the phone's 925.
On the desktop the reading is partial: the job's limit cancelled it after five of nine anchors
(now 150 minutes). The same slice and pair (no LOD); at most 33 draws and 11,952 triangles of its
own; 2,223.6 MiB inside after GC, against 1,675 the street alone already overruns (1,862.2).

**They do not fit.** On the PR 2779 readings no 1871 tier holds two buildings and the kit under
its own ceiling: short by 84 MiB on the phone, 76 on the Chromebook, 88 shared and 317 on the
desktop (which already reads 187 over). Even empty, the phone cannot: its headroom is 2.3 to 6.3
MiB and the slice alone is 5.2. Raising a device ceiling is the owner's call, and the question is
recorded in `memory_ceilings.json` `interiors.question`. The first saving either way is a compact
walk grid.

### Fitting the phone (T-4114)

**What one interior adds, at the same stand.** T-4056's control stood at the street three seconds;
the visit stood there as long as the building took to prepare (87 to 202 s on CI), and the town
goes on streaming round a stand, so the control read low. The phone's control now stands where the
visit stood: the street as long, each critic anchor's eye (flown to: the town's push-out keeps a
walker out of a footprint), out again. At the last stand the interiors are let go on the page and
read again. The phone's gate holds the most added to held x building + kit (90 MiB).

**The cuts.** The page holds the walk packed (walk.mjs `packWalk`, from door.mjs `prepareEntry`):
the bake's ceiling heights, read once by the headroom rule, are dropped and the room index is a
byte: 6 bytes a cell a layer, not 11, with the same floors, walkable cells, rooms and flights
(tools/test_interiors_walk.mjs compares them for every kit). The page lets a building's prepared
vertex arrays go once its batches hold their own. Modelled: the slice 5.2 to 3.2 MiB, the largest
23.0 to 13.3. Measured: the slice 7.4 to 4.4 MiB, the two held 18.3 to 10.2.

**Measured on the phone** (`docs/measurements/T-4114-interior-mobile.json`, after GC):

| | before | after |
|---|---|---|
| added at the street stand | 43.7 MiB | 30.2 |
| added inside, at most | 42.4 | 25.6 |
| added out again | 34.1 | 9.0 |
| held at out-again, let go on the page | 21.3 | 9.0 |

What one interior adds is under one building + kit (65 MiB), let alone two and the kit. **The
phone's total does not fit, and it is the street's.** Without any interior the downtown street
reads 954.3 MiB at the stand and 1,031.0 at most over the same visit, 106.0 over 925; with the
interior, inside reads at most 1,031.7. The downtown phone walk is T-4009's. No ceiling is raised.
## Signing off the slice (T-4075)

The ticket: "One sign-off run on the slice building." Its acceptance, stated before the work and
never weakened to pass: critic mean at least 8.0 with no axis under 7; phone and desktop memory
and frame gates green; new smoke assertions at both viewports. The slice is
`context1871_core_0108_006_n_r03` (above, "Drawing a plan").

The town does not draw the slice as the context sheet lists it. Lake Street's wall
(`data/context/1871/street_walls.json` `rows`, T-3804) restyles it to a five-storey
`commercial_5`, attached, and the page plans its rooms from that. The first sign-off run
(2026-12-11) caught the critic planning the sheet's three-storey `commercial_3` instead, so the
page's plan and the sheet's differed and one stand fell in the wrong room. `critic.mjs asPlaced`
now applies a street's restyle before any plan, in the critic, its tests and the run, and the
anchors were set again for five storeys (two moved, the sliding-door view taken to the top floor,
whose doors stand open, and four added on the third and fourth floors).

The critic's first scores on those frames (mean 3.9 of 10, phone) put darkness first, then the
neighbour's arched brick showing on the side walls and the HUD over the frames. The second pass:
the town overlaps attached neighbours by up to 2 cm, so `assemble.mjs` draws a blank side wall
`PARTY_INSET_M` (3 cm) in, where the room's own face is nearest; the run hides every element
but the canvas while the stands are shot; the meter may open `WINDOW_OVER_STOPS` past the
windows' line (above, "The eye's adaptation"); and every wall carries a pine skirting board
(`SKIRTING`, 18 cm high and 2 cm proud, tagged `skirting`) along its foot, cut where its openings
are, drawn in the floors' class so it costs no draw of its own. The town's field lay level with the
ground floor (laid at the base) and drew over its boards, so the sales floor read as paving:
`interior-entry.js` now hands main.js the held buildings' footprints (`GROUND_CUT_INSET_M`, then 5 cm
inside the walls, 2 mm since the fix round below) and the field is cut out under them with `terrain.setPassageGround`, after the
town's own pieces. In 1871 the tunnels' own pieces (four approaches, two shafts, two stair wells)
filled the field's eight quads, so the buildings' were dropped and the field still drew, lit by the
street, white once the eye adapted to the room: `terrain.js` `PASS_CUT_MAX` is 16, warns past it,
and `test_interiors_door.mjs` holds the tunnels' count plus `HELD` under it. That was not all of
it: the next run's ground floor was still white. The kit's business blocks stand on a stone base
whose top covers the whole footprint 0.3 m up (`commercial_3__near`), so the town's own building
drew a sunlit slab over the shop's boards, under the visitor's feet. The same cuts now go to
`city-weather-1871.js` `setHoldCut` (through the context city's `holdCut`), and the town's
buildings drop every level face 5 to 50 cm over a held ground floor inside its walls
(`HOLD_CUT_BAND_M`); the walls, the door's step and the sills above stay. The sign-off run's
`under_eye` reading, which names what lies under the eye, now reads each mesh on its own, since
one unreadable mesh had left it empty. The furniture had a
like fault: `furniture-draw.mjs` copied each class's material with `clone()`, which drops the
materials library's patch (`interiorSurface`), and a surfaced class's colour is white, so every
piece drew white; the copy now keeps the patch. The run also gives the interiors their own clock at each stand (the held
animation hands them a dt of 0, so the eye never adapted past the room it came in by). A room's
fill light now falls off from its windows and doors (above, "The eye's adaptation"): the sales
floor goes from sRGB 99 by the windows to 42 two thirds of the way back, and a windowless upper
room from about 110 by its door to 45 in its far corner, where both read flat before.

Kevin's walk on dev (2026-12-11) found four more. The shop floor at 24 W Lake still read pale
sand: the mobile run's `floor_by` probe showed hiding the `1871_yard` material turned that pixel
from the sand to the boards. `street-surfaces-1871.js` draws the back lots' yard ground at order
0.1 with no depth write, over the interiors' floors (order -20), so it now takes the same hold
quads (`holdCutState`) and discards inside a held footprint within 1 m of its floor. The flicker
on a shop's side walls was its maps, notices and almanacs: `dress.mjs` hung them from the
outline, inside the party wall that `assemble.mjs` draws `PARTY_INSET_M` in, or in its very
plane. `assemble.mjs wallFaceInset` names each wall's drawn face and every wall-hung piece is
hung from it; `test_interiors_dress.mjs` fails any fitting that sits within 2 mm of, or behind, its
wall's face (1136 did before). Flat floor pieces that overlap (a rug, a worn patch) are lifted
1.3 mm apart in turn (`models.mjs LIFT.step`) so they no longer fight. A bench stood across a
street door: `furnish.mjs doorKeep` keeps an aisle `street_door_clear_m` (2.4 m) deep and the
door's width plus `street_door_extra_m` (0.8 m) wide clear inside every street door, as the
period kit's rules say. And a stair's foot stood 0.15 m from the hall's end wall, beside its
end door, so the visitor had to edge on from the side: the generators now stand a flight
`house.mjs flightGap` off its end walls, a `LANDING_M` (0.9 m) landing where the hall is long
enough and half of what is left where it is not, a shorter flight taking what it leaves at its
own end; and `roof.mjs` first tries garret flights with 0.75 m of floor straight on at both ends.
A dog-leg keeps its flights close to the wall at the end they turn at unless full landings fit
(`doglegGap`): a part landing there left which way each flight climbs to chance and stranded two
upper floors in the walk test. Over 118 sampled flights the feet boxed in by a wall or a door
fell from 64 to 6, the rest in halls and garrets too short for more.

A second critic on that run's phone frames (mean 4.4) found a torn, milky band across the
floors and ceilings of the back lofts. Two faults: `lit.mjs` found a surface's probe (and so its
room's reflection) from three's `geometryNormal`, which is the relief's normal, so the lookup
crossed a probe's edge grain by grain; it now uses `nonPerturbedNormal`. And the room's
reflection probe holds the street through the glass, stops over the room, so matt boards seen
at a glance wore it as a sheen where a probe stood in the room and none where the probe fell in
the wall; the reflection is held to `IP_REFL_MAX` (1.5) times the room's mean light.
The plan gives back stores and lofts an `open_joists` ceiling, but it was drawn as flat boards;
`assemble.mjs joists` now hangs `JOIST` (2 x 10s, 5 x 24 cm, at 16 in. centres) across the
building under a flat ceiling, cut round every flight's well and left out where they would
leave under 2.1 m: 216 triangles on the slice, in the ceiling's own class, so no draw of its own.
Each tread has a 25 mm nosing over its riser, and each side of a flight not run along a wall
gets a balustrade (`assemble.mjs balustrade`, sizes in `RAIL`): a newel on the first tread, a rail
0.86 m above the line of the nosings to the head, and two square balusters a tread, all in the
stair's class.
Every doorway, archway, sliding-door opening and street or hoist door has a casing on each
room's side (`assemble.mjs casing`, sizes in `CASING`): legs and a head 10 cm wide standing
28 mm out, prouder than the skirting so the two never share a face, cut where the wall ends or
the ceiling comes down; grained wood where the walls are finished, plain boards otherwise.
The probe grid (a probe a metre) cannot hold the dark in a room's corners, so `lit.mjs ipCorner`
takes it from the room's box, the reflection probe's: within `IP_CORNER_M` (0.55 m) of two of
its faces the probes' light falls by up to `IP_CORNER_K` (38%), a little more in a three-face
corner. The sun's patches are added after it, undimmed. T-4191 deepens it (`lit.mjs CORNER`: 55%
within 0.75 m) and stops it at the room's toe, which the reflection probe's box carries: a join
is cut to max(E k, min(E, toe)), so a floor-wall join reads half to three quarters of the open
floor beside it and no corner is cut to black. The floor under what stands on it is the
furniture's own contact patches' (T-4075, models.mjs `CONTACT`).

### The fix round and the verdict (2026-12-14)

An independent critic scored the run's phone frames at a mean of 4.3 of 10 (every axis 4 to 4.6).
Kevin chose one fix round on its top five and then the landmark interiors ("One fix round, then
landmarks"). The round: a plaster cove cornice (`assemble.mjs CORNICE`) in every finished room
under a flat plastered ceiling, made shallower over a wall whose casings rise near the ceiling and
left off a wall that something hangs high against; the white line along a shop's skirting, which
was the street's field and the town's stone base showing in the 5 cm band the ground cut left
inside the walls (`GROUND_CUT_INSET_M` 0.05 -> 0.002 m, flat faces dropped out to the outline,
`HOLD_FLAT_GROW_M`); a cased window's reveal lined in the casing's wood, so no plaster seam shows
under a wooden arch; a flight's soffit and head plastered, so it reads as a stair's underside;
bench tools drawn as handles with iron heads (`models.json tool_row`); the daylight bounce's
fall-off steepened (`BOUNCE_FALLOFF` 0.7/0.6 -> 0.85/0.9) and the corners darkened more
(`IP_CORNER_K` 0.38 -> 0.5 over 0.7 m; T-4191 then took both further, above); every anchor tipped 6 degrees down.

A second independent critic on the new phone frames scored a mean of 4.33 (lighting 4.0, material
4.5, texture 4.7, geometry 3.9, atmosphere 4.1, post 4.5, composition 4.6, history 4.4). The fixes
show in the frames, but they are small against what the critic weighs, so the slice is NOT signed
off, and per Kevin's choice no further round is run now. What the critic still names, for whoever
takes the slice up again: the light reads flat and bright (walls and ceilings near white, lamps
unlit, sun patches clipped); window casings read as flat boards with no reveal; several anchors
miss what their labels promise (the stair from `stair_hall_first`, the hoist door, the sliding
doors), and two pairs of anchors share poses; props read poorly at a glance (bench tools, a coat on
its peg, the stove's mottled iron); bare white walls and empty shop shelves. A thin white line
still shows along the back store's rear skirting. Scores: `/mnt/project-files/interiors-1871-T-4075/`
(`critic1-scores-phone.json`, `critic2-scores-phone.json`).
The phone's ceiling of 60 draws inside counts every draw the interiors make, so `interior-entry.js
cull()` takes the sun's patches (now shown only on the levels in view, `lit.mjs showSun(visible,
levels)`) and each street door's leaf and mask (while its building's rooms are in view) out of
the furniture's allowance as well as the rooms and lamps; the still-frame job read 63 at the
first-floor office before. The allowance is the frame's, not each building's: every building's
rooms, lamps, sun and doors are counted first and the furniture gets what is left, so a neighbour
held beside the slice no longer takes the count past 60 (the sign-off read 64 to 66 on the ground
floor when each building had 60 of its own).

- **The run.** `tools/smoke_interiors_1871.mjs` boots the published `/1871/?interiors=1` at
  390 x 780 and 1280 x 800, stands 8 m in front of the slice, waits for `interior-entry.js` to
  prepare it, opens its front door with Interact, walks the real walker in, and stands at each of
  the thirteen critic anchors in the frame the page placed the building with. It asserts
  (`interiors/lib/signoff.mjs judgeRun`): no interiors problem on the page; the page plans the
  slice as the critic sheet does; at each anchor the visitor on that room's floor, inside, the
  room drawn, at most 60 room entries drawn and a lit frame. It saves each anchor's frame with its
  sha256 and writes a score sheet per viewport with them, for an independent critic
  (`critic_interiors.mjs --score`), and reads Chromium's JS heap and array buffers at the street
  stand and each anchor beside the 1871 ceiling (the GPU not counted: the memory gate is
  `measure_memory.mjs`). The interiors are not in the published mirror (`publish.sh` does not copy
  `interiors/`), so the run serves them from the checkout and says so.
- **The verdict** (`signoff.mjs acceptance`): each line is `met`, `short` or `unmeasured`, and
  the ticket is met only when every line is met. `tools/test_interiors_critic.mjs` holds it.

**Where it stands, 2026-12-08: not met.** Measured here without a browser:

| line | status | reading |
|---|---|---|
| critic | unmeasured | no frame has been captured (no browser here) and no independent critic has scored one |
| memory, phone | unmeasured | modelled, not read: two buildings' light puts the 1871 phone profile at 920.0 of its 925 MiB (T-4072) |
| memory, desktop | short | the town alone reads about 1862 MiB against the 1675 MiB ceiling, about 190 MiB over before any interior (reported to this ticket, not re-read here); no interior can make it green |
| frames, phone and desktop | unmeasured in a browser | the interiors' CPU work a frame at the phone stand-in's 4x throttle: the crossing 0.11 ms, the light 1.18 ms at the 95th percentile (one unit 28.3 ms with a collector's pause), against the governor's 18.3 ms; the GPU's share is not measured |
| smoke, phone and desktop | unmeasured | the assertions are written; they have not run (no browser here) |

What a critic would see at the anchors today, which no fix within this ticket changes: none of
the period kit's 147 pieces has a model, so the furniture (T-4073) and the dressing (T-4074) are
data and are not drawn. (When this was written the rooms' finishes were flat colours, the glass a
placeholder and the dressing wanted 22 materials the library lacked; T-4115 binds the library's
textures, paints the glass and adds the 22: The rooms' surfaces, below.) T-4056 is pricing the interior memory,
draw-call and triangle ceilings; where its ceilings differ from I02's 60 draws and the 1871
ceilings above, the run's draw check and these lines are read again against them.

### The walkthrough audit's two rooms (T-4632, 2026-12-25)

The audit of 2026-12-24 stood in a hall near Twelfth Street (`context1871_core_0074_020_s_05`) and
a Michigan Avenue house (`context1871_sanborn_s10_t0006`) and found white floors, a white table
top, a tilted door leaf and a cloak, cups and a blind that floated. Each was traced on the town
itself, by a ray through the picture's pixel and by leaving pieces out of the frame:

- **The hall's white floor** was a works' yard ground (`landmarks.js` `context-grounds`) lying
  1.5 cm over the boards, lit by the street. The grounds and the ways now take the held
  buildings' quads (`holdCutState`) as the yards do, and are dropped inside a held footprint
  within a metre of its floor.
- **The house's white table top** was the next-door rowhouse's stone steps, 0.4 m through the
  wall and 0.8 to 0.97 m over the floor, above the half metre the cut reached. **The sky in the
  kitchen's corner** was the stable behind, a centimetre inside the back wall, its painted window
  drawn over the plaster. No band or facing tells such a piece from the held building's own (a
  shop kit's recessed front stands half a metre inside its outline), but where it is anchored
  does: every kit building is an instance set down at its plan's middle, which is the cut's. The
  town's shader now carries each face's anchor (`vCwO`), each cut carries its building's eave
  (`top_y`), and a face anchored more than `HOLD_OTHER.own_m` (0.5 m) from a cut's middle is
  dropped wherever it stands inside the held outline, whichever way it faces, from the floor to
  the eave. A neighbour's wall outside the line stays: it is what a window there looks at.
  `test_interiors_door.mjs` reads the kit and holds every building centred on its origin.
- **A white patch on the sitting room's boards, and the white kitchen floor seen through a
  doorway**, were the house's own shell: a raised house stands on a slab whose top is its ground
  floor's own height, level with the boards, and it won the depth test in steps a few metres from
  the eye. The flat faces' band (`HOLD_CUT_BAND_M`) now starts 2 cm under a held floor.
- **The sunlit floor** itself: see "A sun patch keeps its boards", above.
- **The blind** hung in front of a closed muslin sheet: the kit's curtain was laid across the
  whole window, the sash's bars standing through it. `dress.mjs` now hangs it drawn back, a
  panel each side of the opening (`CURTAIN`), from over the stool to over the head.
- **The door leaf** is square: only street doors have leaves, each a box turned about a vertical
  pin. The audit's camera stood in a doorway between two rooms, and the casings beside it lean in
  its wide lens with the camera pitched up. Nothing changed.
- Left as they are (the furniture's own, T-4529 and the furniture tickets): the crockery is four
  20 cm jars in a row, which read as tall white cups; the coat hangs a centimetre off its wall but
  shows no peg; the plate rack is an empty frame.

## The muffled street and the fire arriving indoors (T-4097)

The ticket: room tone by kind; the street muffled through walls and closed doors (T-4037); when
the fire clock reaches a block, a visitor inside is not locked out or moved (owner, 2026-12-07).
Acceptance: smoke assertions for the muffled street and for fire reaching an occupied interior.

- **The street through the walls.** Each street door `interior-entry.js` hangs is an Interact
  thing with `structureId` set to its building, so `sound-walls.js` (main.js `openings(id)`)
  counts it as that building's opening: inside with the door shut the street's bed is the walls'
  muffle; as the leaf swings it comes through the doorway (`openness`, the door's own `swing`).
- **The fire.** `createInteriorEntry({ fire })` takes main.js `api.fire` (a getter: it is set
  later in boot). Four times a second each prepared building reads `stateAt(e, n)` at itself
  (city-fire, which burns every building as frame); while it burns or glows, `lit.mjs setFire`
  adds an orange, flickering irradiance (`uIPFire`, the probes' units) to every room surface and
  darkens their albedo by its char (`uIPChar`, up to 88 per cent). Nothing moves the visitor,
  closes a door or lets the building go; the roar is heard as any source in the listener's own
  building is. `fireOf(id)` and `census.fire` report it.
- **The checks.** `test_interiors_door.mjs`: inside the slice, the walls hear the building with
  its front door as an opening, and the street falls quieter and duller once it is shut.
  `test_interiors_light.mjs`: the fire's light and char reach a lit building's patched material,
  flicker, are read at the building four times a second, and leave the visitor where they stood.
  `smoke_interiors_1871.mjs` (`judgeIndoors`), after the anchor frames, at both viewports: the
  same walls check in the page, and the fire brought to the slice twelve minutes after it catches
  (`api.fire.catchAt`, `api.fire.set`), burning and lighting the room with the visitor unmoved.
- **Room tone is not yet drawn.** `docs/AUDIO.md` allows recorded sources only, and the catalogue
  has no recorded quiet-room tone; a room's own tone waits on one.

## Inspecting a room, and its lamps (T-4096)

Every piece of furniture (`furnish.mjs` slots) and every fitting (`dress.mjs`) is inspectable.
`interiors/lib/inspect.mjs` `packInspect` packs each one's box (the box `models.mjs` draws it in)
with its piece, basis, grade and material when the building is prepared (`door.mjs` hands it over
as `res.inspect`, a few kilobytes a building). On the page, `interior-entry.js` `pickAt` meets the
camera's ray with the boxes of the rooms in view (12 m at most), and main.js's pick and look take
the nearest of it and the town's own layers. The card says what the piece is, the room it stands
in, its grade, the basis its place rests on and that basis's records; the records are copied from
`data/sources` into `interiors/furniture/sources.json` (`node tools/interior_card_sources.mjs`),
so the card cites them by name without the whole source index.

**Picking through openings (T-4895).** Seeing part of the bedroom through a
doorway puts all its furniture in the list of candidates. Before showing a
card, `blocksInspection` checks the line to the nearest box against room edges
at the actual height of the ray. A window passes the ray between sill
and head. A shut street door blocks it. When the door swings, `pickAt`
checks the moving leaves. Try the plaster beside the O’Leary bedroom
door, then look through the opening. The inspection test repeats this
with the cottage’s own fittings. In 1871 landmarks it also checks
upper floors, leaving the incoming stair wells open. Look up and down
through a well at Palmer House and try just beside it. A piece is still
picked by its box, so a carved outline is approximate. Compound
buildings whose room polygons use different local frames still use the
original box test.

The lamps of the room the visitor stands in are an Interact thing: "Light the lamps" or "Put out
the lamps" sets the room in `light.mjs`'s `lampsSet`, which the relight obeys over the
lamplighter's rule, and the room is relit. Not done here: drawers that open, and leaves on the
inner doorways (no model has a drawer and only street doors are hung).

`tools/test_interiors_inspect.mjs` holds the copy to `data/sources`, every inspectable thing of a
building of each kit to its sources (a grade other than reconstructed names one; the card cites
each by name), the pick's box geometry, and the page's pick and lamps.

## Fake rooms behind the town's windows (T-4076, T-4077)

The tickets: "Render each room kind once, lit by day and by lamp, into a compressed cubemap
atlas" (acceptance: "built by command at publish and fits the I02 budget") and "A fake-room
shader on every window of every context and named building samples the room kind its plan puts
there; lamps at night" (acceptance: "No draw-call increase. The same room kind is seen outside and
inside the slice").

- **The atlas.** `interiors/lib/fake-rooms.mjs paintAtlas` draws every kind of the year's library
  once, as a box 4.2 by 3.6 m and 4.8 m deep seen square through its window in a one-point view
  (back wall the middle half of the cell), so a single tap answers any face a ray meets: the
  kind's floor, walls and ceiling finishes (ALBEDO, FINISH_CLASS), its furnishings as blocks, a
  door, the light falling in through the window by day in RGB, and its lamp's light over that in A
  (lamps.json, by mount). Not a cubemap: six faces of 20 kinds would cost six times the cells for
  the same picture through a window. 20 kinds, 64 px cells, 320 by 256 px: about 100 KB of PNG,
  0.42 MB on the GPU with mips, under 1 % of the phone's 40 MB interiors kit.
- **Which room.** `roomTable` plans up to 16 of the town's buildings of each kit form, as the town
  places them (`townBuildings`: the street walls' restyles and fill), with `door.mjs planFor`, the
  planner the page walks, and keeps for each side, storey and bay the kind most of those plans put
  behind that window. Planning every building at load would cost seconds; the table is about
  12 KB. 92 % of the town's planned windows show the kind their own plan has (the stables, whose
  plans vary most, 62 to 69 %); the slice's every window does
  (`tools/test_interiors_fake_rooms.mjs`).
- **Built at publish.** `tools/bake_fake_rooms.mjs` writes `interiors/fake-rooms/1871.png` and
  `.json` into the site (`tools/publish.sh`); `tools/check_published.mjs` bakes again and compares.
  Nothing is kept in the repository, so the table is always the planners' of the day. Without the
  files the page keeps its dark panes.
- **The shader, no new draw.** `renderers/web/js/fake-rooms-1871.js` adds to the glass the town
  already shades (`city-weather-1871.js weatherCity`): the near forms' windows and shop fronts read
  their form from a one-byte instance attribute on their own meshes and the kind from the table at
  the face's side, storey and bay; a detail front's pane carries its kind in its colour's blue
  (`city-fronts.js`); the eye's ray is carried into the box behind the glass and the atlas read
  where it meets a face. The T-4144 blinds, lace and shop shows hang in front of it. At night a
  share of the rooms (`LIT_BY_HOUR`, ours) glows with its lamp, window by window; the far forms'
  panes only glow.
- **What is ours** (L-interiors-generated-4055): the rooms are the library's generated kinds, and
  the share lit at each hour is ours, not a record. The street walls' named buildings stand on kit
  forms and are covered; the tall landmarks `landmarks.js` draws from primitives (churches, towers)
  keep their dark glass.

## Finishes across the fourteen landmarks (T-4895)

A board keeps its grain along its length. The door trim in `assemble.mjs`
uses the identity of the opening and the side of the frame to choose a
strip of the wood scan. A cut for a window preserves the run of skirting
along the wall. At the barn, elevator and pumping station, follow one
long timber and then a turned piece. On the latter the scan wraps round
the circumference. The guest rooms also vary which strip is used.

At First National Bank, follow one vein over the edge of the counter.
The marble reuses a layer of the existing pattern atlas. Each upright
over a wicket rests on the head rail, leaving the opening clear. At Field,
Leiter & Co., look at a roll of muslin from the side. Over at Crosby’s,
look across the curtain folds, then up into the dome. In the gallery, the kit hangs extra pictures
only between the windows, clear of the two tiers on the other walls.
Compare the
light across the Court House skylight with the individual panes in
the churches. The Chamber of Commerce uses separate finishes for
writing surfaces and their frames. The cuts, colours and patterns are
reconstructions recorded in `L-1871-landmark-finishes-4895`.

In the hotel dining rooms, take a step beside a place setting and watch
the far rim of the glass. The inner wall meets the outer wall all the way
round. Both faces share the previous triangle allowance. The shader
estimates the shade under the lip and the narrow highlight on it. It
still approximates transmission through the bowl.

Run `node tools/build_landmark_interiors_1871.mjs --check` to verify
the plans. Run `node --test tools/test_interiors_{surfaces,landmark,inspect}.mjs`
in Bash to exercise the finishes, geometry and inspection.

## The public rooms of three hotels in 1871 (T-4088)

Each hotel has two walkable floors. Start at the entrance listed below.
The room counts include connecting halls and the shops or offices that
share the entrance floor. Guest rooms belong to T-4089.

| Hotel | Entrance | Rooms | Flights | Route |
| --- | --- | ---: | ---: | --- |
| Palmer | State at Quincy | 14 | 1 | The ground-floor exchange serves the news stand and telegraph office. Go upstairs to the two parlors and the dining and tea rooms. |
| Sherman | Clark or Randolph | 19 | 3 | The flights meet the upper reception floor. Follow the long hall to the dining room or turn back toward Clark for the parlors. |
| Tremont | Dearborn | 22 | 1 | The rotunda leads up to the exchange. The large dining hall on Lake connects to a smaller dining room called the ordinary and a private dining room. |

The first Palmer opened September 26, 1870. See
[the opening reports](RESEARCH/palmer_house_1871.md) for why the State
and Monroe project is a different building. The New Orleans Republican
locates the rooms by floor. The September 27 Chicago Tribune reported a
grand and a square piano. Both use the kit's upright model here. The
elevator and basement are outside this plan.

The July 8, 1861 Chicago Tribune gives Sherman's dining room as 40 by
108 feet. Sheahan described the view across the hall from the office in
1866. The positions of partitions between windows are estimates. The
plan omits the street shops and service wing.

The January 22, 1861 Tribune gives proposed dimensions for the Tremont
improvements. The fitted dining hall is 11.515 by 33.528 metres. Its
width falls short of the proposed 40 feet to keep the partitions between
Lake Street windows. The ordinary has 19 metres of frontage instead of
60 feet. The model allows 3.4 metres of clear height in the hall against
the proposed 16 feet. Sliding doors stand in for folding doors. The
stained glass and most service rooms remain unmodeled.

The plan files grade every room. The Palmer room uses and floors are
inferred from the opening account. The Sherman and Tremont rooms are
graded reconstructed. All three plans reconstruct the partitions,
entrance openings, lighting and furniture layouts. The April 30, 1860
Tribune described proposed marble tiling at Sherman. The October 12,
1870 Steuben Republican reported fitted carpets at the Palmer. Neither
fixes a pattern or color here. See L-1871-hotel-public-rooms-4088.

Each house dyes the material scans with its own six-layer array. Marble
checks, dado panels, wallpaper, carpet and parquet share the same draws
as the surfaces that carry them. The plain layer keeps unpatterned areas
in the same batch. The array uses 524,280 bytes including mipmaps. Sunlit
patches keep the receiving surface's pattern and coordinates. The
entrance stairs use a pale mineral finish at Sherman and wood at Palmer
and Tremont. The joints follow individual marble tiles. The parquet grain
turns with each board and carpet borders follow the parlor walls.

In the larger public rooms, a pair of branched brass gasoliers hangs
near the center. Smaller rooms have one. Each cluster divides the light
of one pendant among three frosted globes. The fluting, etched bands,
stepped plaster ceiling roses and colors are estimates. Each globe takes
a soft highlight from the nearest exterior window in its room. This uses
the direction to the middle of the pane and ignores obstructions such as
blinds. The lighting model treats 15 percent of the daylight transmitted
by the hotel windows as diffuse. This fraction is an estimate.

The reading rooms have open bookcases, library tables and upholstered
seats. Each dining table has serving dishes. The letter press and
ledgers in the telegraph office suggest clerical work. The telegraph
key is missing. At Tremont, Beers displays clothing and Emerson hats
and caps: a hatter's sales room of counter, show cases and hat stands
(T-4529; it was a milliner's workroom, whose cloth and sewing baskets a
room laid out by hand now leaves out with `use.without`). The other four shops show examples of stock. Their tenants
and trades remain unknown.

Eight rooms are laid out by hand so that each shows its use without a
label (the T-4088 follow-up of 2026-12-24). At Palmer: the office
(marble-topped counter, register, bell, key rack, safe, trunks), the
news stand (papers in piles and over sticks, weeklies, books), the
ticket office (a barred screen with two openings, ticket case,
time-tables) and the barber (four chairs before tall glasses, shelves
of bottles and mugs, a mug rack, a striped pole at the door). The
barber's glasses are painted plates, not mirrors. At
Tremont: the oyster saloon (marble counter, oysters on ice, laid
tables), Emerson's hat shelves and a fuller Dearborn Street office. At
Sherman: the dining room laid for dinner with five sideboards. All of
it is reconstructed. See L-1871-hotel-public-rooms-fittings.

**Hotel dining tables (T-4837).** In all three hotels a cloth falls in
folds from a level top. Its woven diamonds and the blue border on the
china are reconstructions. One repeat spans a pair of diners. It includes
the soft shadow beneath each plate, so keep the spacing in
`hotel-patterns.mjs` and `tableSetting` together. The glaze discards
the plaster grain but keeps the transfer print sampled in `batched.mjs`.
Each guest has the knife and glass on the right. The Tremont’s oyster
plates need extra clearance on both sides. The linen and tableware share
the room’s existing draws. The bank skips these two pattern layers.

**Serving dishes and light (T-4844).** The foot of each bowl and glass
rests on the cloth at `LINEN_HEIGHT_M` above the tabletop. Its shadow
follows the same transform and disappears with the serving set. A bowl
uses twelve sides at the glazed lip and four on the stem. At the Tremont,
`tremont-service.mjs` shares a single print layer between the outside of a
closed shell, the open shell and the cut lemon. A second layer carries
the marble veining without the floor's joints. The 60 mm slab covers the
tallest generated bay and the wider procedural top. The silverware,
serving pieces, stone and food are reconstructions.

The dining room’s exposure meter counts the direct sunlight that the
renderer draws separately on floors and walls. It subtracts the share
already scattered into the room. This changes exposure only in dining
rooms with a sun patch. To check the effect, compare the Palmer’s
window-side tables at noon with the Sherman’s shaded tables.

**Clear table glass (T-4877).** A diner looking down into a goblet sees
mostly the cloth. In `lit.mjs` the light on this horizontal surface comes
from the same seven grid samples as the light on the sloping glass. The
view angle controls how much the cloth contributes. The stem and lip
pick up a reflection from the room. The shader estimates the colour of
the cloth without tracing its pattern. See `L-1871-hotel-crystal-4877`.
Both the place settings and the central serving set use the glass finish.
Their vertex tints distinguish them from green bottles before the texture
is applied. Check that distinction when introducing another glass tint.

**Light below a dining room (T-4877).** At Palmer House the room starts
at 5.2 m. The nearest rows of light probes are at 5.1 and 6.3 m. Even the
usual half-cell offset above the floor leaves part of the sample in the
barber shop. `diningProbeRow` sets the first usable row for a rectangular
1871 dining room where that offset falls short. The reflection atlas uses
the same bound. Room batches use the room index. Furniture instances use
the room’s plan bounds and floor height. Light passing through actual
openings, the lamp controls and the exposure meter are unchanged. Check
the chair legs, skirting and parquet together with the dining lamps out
and the shop below lit.

A plan module authors such a room with `authoring(levels)` from
`interiors/lib/hotel-public-decor.mjs`. `seat` stands a kit piece on
the floor, `raised` sets one on a counter, shelf or wall, and `fix`
names a fixture in `plan.fixtures`. `drawHotelPublicDecor` draws the
fixtures into the room's own batches on the `lime_plaster` and
`grained_wood` classes, so they add no draws. Three limits apply. A
room with any seat takes no library furniture, so the whole room must
be authored, tables and chairs included. Dressing does not see seats or
fixtures, so each fixture was placed clear of the wall fittings that
dressing hangs; a change to the dressing kit can move one behind a
fixture. Fixtures do not hold the walker off, so they sit on a seat or
against a wall, no more than 0.3 m deep. A `counter_front` fixture
dresses a kit `shop_counter` in walnut and leaves it inside to hold
the walker and to keep the kind the tests look for. Paint tints are
written as the colour wanted and carried to linear light in the module.

Two phone reviews covered one view per room with eight scores per view.
The reviewers used the same camera rule on different builds. Changes to
furnishings can shift the nearest walkable camera position.

| Hotel | First review | Second review |
| --- | ---: | ---: |
| Palmer | 4.72 | 5.54 |
| Sherman | 5.25 | 5.74 |
| Tremont | 5.30 | 5.40 |
| All 55 rooms | 5.14 | 5.55 |

T-4088 remains open. Each hotel needs a mean of 8 out of 10 and at
least 7 on every axis. The second review rated materials lowest at
4.60. Check the missing shadow under Palmer’s stairs, grain on the
Sherman chairs and the shape of the Tremont millinery stock. The
offices also need views that show the working surfaces.

Run `node tools/build_landmark_interiors_1871.mjs --check` to compare
the registered plans to the builders. The landmark tests enter the hotels
through the street doors and sample a reachable position in every room.
After publishing, `node tools/shoot_landmark_interior_1871.mjs /tmp/palmer
mobile all palmer` walks in and records those rooms for visual review.
Use `sherman` or `tremont` for the others. Replace `all` with room ids
separated by commas for another look at the same camera positions.

## The First National Bank and Field, Leiter & Co. in 1871 (T-4091)

| Place | Entrance | Rooms | Flights | Route |
| --- | --- | ---: | ---: | --- |
| First National Bank | the cut-off corner of State and Washington, up thirteen steps | 4 | 0 | Into the banking room on its marble floor, the public's side before the iron and marble counter, the tellers' and bookkeepers' desks behind; the president's room, the vault with its great safe and the cashier's room across the back. |
| Field, Leiter & Co. | State Street (the middle bay) or Washington Street | 9 | 1 | Down the aisles between the walnut counters and their shelving, through the railing's gate into the carpeted cloak room, the elevator engines and the stairway at the back; up to the second floor's goods tables and the wholesale, heads' and private offices. |

The plans are written by `interiors/lib/commerce-1871.mjs`; `interiors/lib/commerce-decor.mjs`
draws the bank's counter (iron front in panels, marble top, screen with a brass-framed wicket to
each teller), the store's iron columns, the cloak room's walnut railing and the goods
elevator's cage. The bank's floor is a marble pattern (`hotel-patterns.mjs` scheme
`first_national_bank_1871`, room kind `banking_room`).

A door off the plan's front (the bank's door is on the diagonal corner face) is found by the
walk test and the shot tool as the plan's only street door, and walked to along its own normal.
The exterior's steps can now stand on a tower's face (`steps` with `tower` and `face`,
`landmark_1871.py tower_face_frame`).

The Water Works' brass bands and the elevator's brass fittings were drawn in a material the
batches do not carry, and were dropped; they are now the pale plaster tinted brass.

See L-1871-bank-field-leiter-interiors-4091.

**The review of 22 December 2026 (2026-12-24).** The vault and the two offices scored lowest
(3.5): a small safe with no door on the desktop, a pale block on the phone (the stand-in safe
stretched to its seat), and bare desks. `commerce-decor.mjs` now draws the great safe itself, in
the vault's plaster batch: a japanned body on a plinth, two doors each on two great hinges, a gilt
panel line, steel handles, the brass combination dial and the keyhole's escutcheon, sized for its
twelve tons; its seat only keeps the walker off it. The vault is lined in iron plates, and its own
door stands open square to the banking room's wall beside the doorway. Account books lie open on
the president's, the cashier's and the bookkeepers' desks, ruled in red and blue with entries in
ink, a closed ledger and an inkstand beside them; the cashier's room has a clerk's standing desk.
In the store the bolt pieces (hollow six-sided tubes that read as chevrons, and on the second
floor laid off the tables' ends) are replaced by cloth drawn into each floor's textile batch
(plan `goods[]`): flat bolts stacked with their folded edges to the aisle, folded piles, muslins
on rolls, and a length unrolled over a counter or table's edge. The counters, shelving and the
second floor's tables (kind `walnut_table`) take a darker walnut tint, and the columns a
dark bronze green with gilt bands. The vault, the officers' rooms and the store floors take their
own dressing families (`vault`, `bank_office`, `drygoods_store`) without the coat, broom and bolt
pieces. The banking room's plaster carries the marble floor's pattern, under which a tint reads
pale and blue-grey: the counter's iron front and screen are now drawn on the fine wood (a dark
bronze), and the vault's open door in the vault's own batch. See
L-1871-bank-vault-store-goods-4091.

## Hotel guest floors in 1871 (T-4089)

| Hotel | Guest floor | Reached by | Chambers |
| --- | --- | --- | ---: |
| Palmer House | over the State Street parlors (2026-12-17) | a flight from the reception room | 8 |
| Sherman House | over the reception floor, along Clark and Randolph Streets | a flight from the grand hall's west end | 24 |
| Tremont House | over the parlors, along Dearborn and Lake Streets | a flight from the exchange's west side | 17 |

`interiors/lib/hotel-guest-floor.mjs` (`guestFloor`) lays a floor from a hotel's own windows: a range
of chambers along the front and one along the side street, partitioned midway between windows (one
or two to a chamber), a corridor behind each range, and the corner chamber entered through its
neighbour as a suite. The corner falls between windows at the depth nearest the one asked for.
The Sherman and Tremont builders call it and add the stair hall and the flight. Chambers are
furnished as a first-class house's (bedstead, bureau, washstand, wardrobe, rocker and chair) and
dressed as chambers; corridors carry a settle and a hall table and are dressed as a house's hall.
`hotelFinish` gives every `guest_` room in the three hotels the house's paper over its dado;
chambers are carpeted wall to wall, corridors and stair halls stay boarded under a runner (the
marble stays on the public floors). The landmark walk test reaches every room in all three hotels
within the 60-draw ceiling.

Review round (one fix round, no re-grade): an independent critic gave the first pictures 4.1
(Sherman 3.9, Tremont 4.3), for bare chambers, unpapered walls and marble corridors. The fix round
above answers those.

Kevin's leftovers round (2026-12-19: "room numbers on the doors, curtains, chamber lamps that look
unlit, and a taller bed headboard"):
- **Headboard.** Guest chambers take the kind's `hotel` model (`models.mjs` reads a `guest_`
  chamber as `hotel_chamber`): `bed_hotel_carved`, a walnut bedstead whose panelled headboard
  rises 2.3 m to a carved crest, drawn at its own height (`scale: xz`). Before, the 1.9 m
  headboard was squashed to the bedstead piece's 1.2 m.
- **Lamps.** Guest-floor gas carries `house_lights` (`guestLampTags`), so it burns for a visit by
  day as the auditorium's does; the visitor can still put it out.
- **Curtains.** A guest chamber's window (`hotelFinish` → `windows`) hangs crimson drapes 20 % in
  over the glass under a valance, over a blind half down; the daylight is cut where they hang.
- **Numbers.** `hotel-guest-decor.mjs` folds each chamber's panelled leaf back against the
  chamber wall and paints the number in gilt on a black plate over the door on the corridor side,
  or beside it at eye level where the corridor is too low (the Tremont).
- **Runner** (Kevin 2026-12-19 "Keep going": the last leftover). `hotel-guest-decor.mjs` lays a
  0.9 m runner of the chambers' carpet down the middle of every guest corridor, 0.3 m short of
  the far walls and 1 cm proud of the boards, with cut edges. Where one corridor opens off the
  side of another (the corner), a tongue of carpet runs across to the shared line and the other
  corridor's runner starts there, so the two read as one turned length.

See L-1871-hotel-guest-floors-4089.

Chambers that differ (Kevin, 2026-12-24: "keep at it"; stream `hotelguest`). Until now every chamber
took the same six pieces wherever the furnisher's longest wall put them. `setOutGuestChambers(plan)`
(`hotel-guest-floor.mjs`, called by the three hotel builders) now sets each chamber out by rule from
its room number and writes the furniture into the plan's `seats` and what lies and stands on it
(coverlet, bedside rug, pitcher and basin, towel, looking glass, candlestick, prints) into its
`fittings`; the chamber's `use` names the `audience` dressing family, whose rooms bring their own
dressing, so `dress.mjs` lays nothing over it.
- **The bedstead** stands one of five ways, in corridor order, so neighbours never match: head to a
  side wall by the window, head to a side wall mid-room, head to the far wall (between two windows
  where the pier takes it, else a single bedstead in the corner), head to the corridor wall beside
  the door, or two single bedsteads with a table between. A way that does not fit falls back to the
  next. A chamber under 3.2 m wide takes its bed along a side wall.
- **The rest** is drawn from a hash of the building and room id: where the washstand stands, a
  wardrobe or a bureau (both in a chamber over 34 m²), a trunk at the bed's foot or by a wall, a small
  table in a window's light or against a wall with its chair drawn up, a rocker turned to the window.
- **Kept clear:** 1.15 m inside every door and the door's own width for 2.3 m into the room, the
  folded leaf's span (`leafSpan`, one rule with `hotel-guest-decor.mjs`), the drapes' fall, and the
  glass from anything taller than its sill. A piece is placed only if a 0.66 m way still leads from
  the door to the front of every piece. A wardrobe stands at least two fifths of the way down its wall.
- **Drapes and paper** go by the number too (`guestScheme`): six drape colours and four paper
  grounds (`HOTEL_PATTERN.paper`, `paper_sage`, `paper_rose`, `paper_grey`, the house's print
  multiplied onto another ground, three more 128 px layers a hotel).
A single bedstead is the kit's bedstead drawn 1.0 m wide. See L-1871-hotelguest-interiors.

## Crosby's art gallery, studios and offices in 1871 (T-4087)

| Floor | Rooms | What stands in them |
| --- | --- | --- |
| Second (over the shops) | the offices at either end | desks and chairs, a standing desk, a safe, a letter press, a bookcase, a settee, a hat stand |
| Third | the office hall, three front offices (the middle one the Opera House's own), the offices at either end | desks and chairs, a centre table, a safe, a letter press and a bookcase in each |
| Top | the gallery hall, Atkins's art gallery (Sheahan's 30 by 60 feet, on the front), Gookins's studio (west), Highwood's studio (east) | walls hung close, settees, the dealer's desk; settees and two easels under a laylight; easels, a model stand, stacked canvases, a screen, a paint table and a couch |

The plan is in `crosbys()` (`tools/build_landmark_interiors_1871.mjs`); offices are the
landmark-only kind `let_office`, which places only its stove and leaves the rest to the plan.
`interiors/lib/crosby-rooms-decor.mjs` draws the gallery's wall cloth, dado, picture rail,
laylight and pictures, and the studios' easels, model stand, canvases, palette and screen.

The critic's round 1 on the phone views gave 4.54 (gallery 4.69, studios 4.63, front offices
4.13, end offices 4.50); one fix round followed (the wall cloth and dado, larger pictures with a
mass of trees in each landscape, the two studios laid out differently, and the gallery cut to
Sheahan's 30 by 60 feet behind a hall), with no second grade.

See L-1871-crosbys-upper-rooms-4087.

## The Second Presbyterian Church and St. Michael's in 1871 (T-4092)

| Place | Entrance | Rooms | Flights | Route |
| --- | --- | ---: | ---: | --- |
| Second Presbyterian | any of the three Wabash Avenue doors | 13 | 2 | Through the vestibule under the organ gallery into the body of the church, its pews under the galleries' iron columns, to the pulpit's platform and the session room behind; up a stair under either side gallery to the galleries, the organ and choir gallery and, through a lobby off each side gallery, the half-round lecture room. |
| St. Michael's | up five steps to the middle door | 8 | 0 | Through the vestibule under the loft into the nave between its columns, down the aisles to the side altars, through the altar rail's gate to the high altar and the sacristies either side. |

The plans are written by `interiors/lib/church-1871.mjs`; `interiors/lib/church-decor.mjs`
draws the galleries' panelled fronts and columns, the organ cases, the pulpit's platform and
screen, the windows' coloured glass (drawn in the reveal behind each window's own glass),
St. Michael's clustered columns, its vault (a pointed barrel over the nave with its ribs), the
loft's front and organ, the altars and retables, the rail, pulpit, font and bell ropes, and the
chandeliers' frames over their gas pendants. The pews are `walnut_pew` and `oak_pew`, kinds
only these plans place (`models.json` `authored_kinds`).

Seen from inside a landmark, a street tree's outer sprays stood in its galleries: the walk
trees' crown fit (`lay_1871_street_furniture.py`) now gives a walkable landmark's walls the
crown's full reach, which set four trees smaller and left one out.

The pews' ends are shaped (`models.json` `pew_scroll` and `pew_shoulder`, the seat builder's `ends`
and `panel` in `models.mjs`): a scrolled arm with a pointed raised panel in the Second
Presbyterian, a shouldered arm, a round-headed panel and a kneeling board in St. Michael's. The
plain `pew` other years place is unchanged. The Second Presbyterian's communion table is drawn by
`church-decor.mjs` (`plan.church.table`), like the altars; its organ gallery's front stands in
five bays (`galleries.bay_m`), so the middle aisle is clear of columns; its lecture room is a
half-round of twelve sides (Andreas: "semicircular") with a lobby in each corner it leaves.
St. Michael's pulpit stands at the nave's head, on the west side of the sanctuary arch, its stair
coming up from the west aisle, and the sacristies' doors stand at the ends of the wall aisles,
clear of the side altars.

See L-1871-church-naves-interiors-4092 and L-1871-churches-interiors.

## The Water Works, the Galena elevator and the O'Leary cottage and barn in 1871 (T-4093)

| Place | Entrance | Rooms | Flights | Route |
| --- | --- | ---: | ---: | --- |
| Water Works engine house | Pine Street, the pavilion's centre door | 17 | 2 | Through the entrance to the aisle under the gallery's arcade, among the four beam engines; either front-corner stair climbs to the gallery that runs round the whole engine room. Boiler rooms behind, offices and drafting room in the front's two storeys. |
| Galena elevator | the car doors on the track side | 7 | 4 | Onto the working floor among the legs' boots and the bin hoppers, up the stair between the bins (three flights with landings) to the scale floor in the cupola, one more flight to the garner floor. The engine house opens off the working floor. |
| O'Leary cottages | DeKoven Street, up the stoop | 4 | 0 | The McLaughlins' front room and bedroom; the O'Learys' kitchen and bedroom behind, up their own stoop. |
| O'Leary barn | the south door | 1 | 0 | Four cow stalls along one wall, the horse's stall, the feed bin, hay, and the ladder to the loft. |

The plans are written by `interiors/lib/works-1871.mjs`; `interiors/lib/works-decor.mjs`
draws the beam engines (bed, cylinder, columns, beam, flywheel, pump rods), the gallery's
rail over each void, the elevator's posts, hoppers, leg boots and trunks, the scale floor's
measure, scale beam and figure board, the garner floor's leg heads and belts, and the barn's
loft ladder and hay. The engine room is one room two levels high; the galleries look into it
through void openings.

A narrow room in a large or tall building can fall between the light probes' grid; such a
room now takes the nearest probe that stands in a wall or in a well-covered room, moved to
the room's inside (`light.mjs probeLayout`).

See L-1871-fire-places-interiors-4093.

The follow-up of 2026-12-24 (L-1871-works-equipment-4093b): each engine, each leg's boot, each post
under the bins, each measure and each garner stands on a worn or oiled patch of floor seated in the
plan (`grease_stain`, `floor_wear`, `stand_wear`), which holds it off the walk, so a visitor goes round
the machinery; the flywheels and beams are sized to stay inside the engine room
(`works-decor.mjs engineMeasures`); the measures hold forty bushels; the barn's stalls face its aisle.

## The Court House and the Chamber of Commerce in 1871 (T-4090)

| Building | Entrance | Rooms | Flights | Route |
| --- | --- | ---: | ---: | --- |
| Court House | Washington Street (south portico) or Randolph (north) | 30 | 2 | Up the portico's flight to the principal hall, up the broad stair to the second story, east to the Circuit Court under its dome. The north stair climbs to the third story's halls. |
| Chamber of Commerce | Washington Street at LaSalle | 21 | 4 | Through the street doors onto the sunk vestibule, up its steps to the entrance hall, up either north stairway to the Board of Trade's hall. The south stair climbs to the gallery. |

The plans are written by `interiors/lib/civic-1871.mjs` and registered with a
plan `box` (`landmark.mjs planBox`): the Court House plan covers only the 1853
house and its porticos, not the 1870 wings round it. `interiors/lib/civic-decor.mjs`
draws the court room's flat ceiling, its dome of 78 panels in six rings of
thirteen, the 10-foot light and the eight iron columns, and the exchange hall's
frieze, dado, coffered ceiling and gallery front.

A room may now stand sunk below its level (`sunk_m`, T-4100) and assemble.mjs
draws its floor and its steps; the Chamber's vestibule uses this, sunk to the head
of the exterior flight so the street doors open onto it level.

The Court House's court room has no outside window: the wings cover the old
house's east and west faces. Its daylight comes only from the dome's light.
See L-1871-court-chamber-interiors-4090.

The court is fitted as the Tribune (1870) gives the Recorder's Court in the
same building: `civic-decor.mjs courtFittings` places the judge's bench on its
dais at the north end, the clerk's enclosure, the witness stand, the jury box
on the east wall and the bar with its gate, and draws them in walnut into the
room's own batches. The plan holds each footprint with a low `stair_rail`
blocker (as St. Michael's pulpit) and raises the chairs that stand on them.
The exchange hall takes the president's dais (`exchangeDais`) and two chalked
quotation boards under the gallery. A plan's flight may carry its own `finish`,
and the Chamber's four stairways use one for iron. See
L-1871-civic-fittings-4090b.

## Crosby’s Opera House on October 8, 1871 (T-4086)

Enter through the central Washington Street door. The hall leads to a foyer and the
central aisle. Both stairs lead to the balcony and family circles. The lowest boxes
open onto the same level as the parquet. Backstage, the steps up to the boards are
walkable from either side.

**Dating the refit.** The [Tribune’s September 29 report](https://chicagology.com/prefire/prefire083/)
describes the previous afternoon’s press visit. Work began in July. The paper
describes the old architectural lines and stage dimensions surviving new finishes.
Its account gives 350 crimson chairs in the parquet, a scarlet curtain, white and
gold boxes and a gas-lit dome. Upton’s later account places the first evening
lighting on October 8. We show the refit complete and make the house lights
available to daytime visitors. No concert is in progress.

The Tribune also gives the parquet's maple stripes twice the width of the walnut,
and describes walnut panels framed in maple to a height of four feet. The dress
circle has black Brussels carpet with gold medallions. The balcony repeats the
figure on crimson. The exact repeats, carving, shades, wall stencil and painted
dome pattern are reconstructions. The entry worker makes these patterns once per
visit, over the room kit's wood grain, cloth and plaster. One shared texture array
uses 961,180 bytes including mipmaps and adds no draw calls.

The [1866 engraving](https://hd.housedivided.dickinson.edu/node/45796) shows the
stacked boxes flanking the proscenium, gallery fronts, tall columns and swagged
curtain. Sheahan’s March 1866 account places the dress circle on the main floor,
the balcony above it and the family circle above that. The plan keeps the draft’s
internal IDs `parquet_circle` and `dress_circle` for the first two respectively.
The separate concert wing faced State Street. It falls outside this model.
The level rows, simplified box fronts, painted stage scenery, six chandelier
locations, floor heights and partition lines are reconstructions. The interior
remains open for visual comparison with the engraving. The exterior’s reference
views judge only the street front.

**Matched to the engraving (2026-12-24).** The refit changed the finishes, not the
architecture, so the 1866 cut still sets the shapes. The balcony circle now ends 7 m from
the middle of the house and the family circle 5 m; the parquet circle still runs to the
boxes. The three circles' fronts sweep round the back of the house as a horseshoe (half an
ellipse in eight straight runs, set by eye against the cut) where they stood as three straight
sides, and the parquet's 350 chairs stand in twelve rows inside it. The bare wall between carries tall round-headed panels with cartouches, as in the
cut, and every box has a pair of curtains looped back under a valance. The circle fronts
are Sheahan’s white and gold wire-work over the dim circle behind, with a crimson cushion.
From the 1871 report: the parquet chairs are dyed crimson and the circles’ sofas scarlet
by the kit’s `theatre` entries (`models.json` kinds, read by `modelFor` for the
`auditorium` and `theatre_tier` rooms), and a low walnut balustrade with white posts
fences the orchestra. The engraving's own camera stands in the parquet's east side looking
across at the west boxes, stage to the right: `EXTRA_SHOTS='{"leslie":[-4,-4,9,11,0,12]}'`.
The named `engraving` view looks the other way, a mirror image of the cut. See
L-1871-crosbys-auditorium-match-4086.

**Rebuilding and checking.** Run `node tools/build_landmark_interiors_1871.mjs`
to write the plans and register under `interiors/landmarks/`. With `--check` it
validates the geometry and compares the committed output. Each entry places a
plan relative to its exterior sidecar, inset behind the reveals. A held plan
supplies collision walls in place of the footprint. The exterior still draws on
the street. The room batches include the decorative surfaces, and the walk and
mesh use the same platform dimensions. The theatre-only rooms stay out of the
street window atlas.

A seat's `facing_deg` turns from +x toward +z and its `footprint` is [across its front, front to
back]. So a piece against a room's low-z wall faces 90, against the high-z wall 270, against the
low-x wall 0 and the high-x wall 180. The Water Works' boilers were written with 0 for +z: each stood
sideways, through the next one and the walls, and their brick backs shared one plane and flickered
(T-4529). `node --test tools/test_interiors_overlaps.mjs` holds every seat clear of the walls and of
the others, and every surface of the rooms clear of sharing a plane with another. The code keeps
them apart in three places: `models.mjs` sets a piece's own coplanar faces a fraction of a millimetre
apart (`FACE_STEP_M`) and moves a piece whose side reaches its room's outline 4 mm in (`WALL_CLEAR`:
a partition has no thickness, so its back showed through the next room's wallpaper), and
`assemble.mjs` does the same for trim (`TRIM_STEP_M`, `BACK_SET_M`).

**Round four (T-4529, 2026-12-26).** What a sweep of every room of the 14 landmarks showed, and what draws it now:

- *Pieces through the wall.* A generated piece is drawn at its own size about its slot's middle, up to
  half as deep again as the slot (`FIT_OUT`), so a bookcase's back and cornice stood in the next room.
  `instancesOf` now measures the piece as drawn (`drawnBoundsOf`) and gives each instance `drawn`, the
  x and z that set it clear; `furniture-draw.mjs` adds it only where the GLB is drawn. The overlaps test holds it.
- *Worn floors and soot.* The dressing's `wear` pieces were flat boxes of pine and plaster: mats of new
  boards with ruled edges, on carpets too, and a grey board behind each stove. They are now soft dark
  patches in the same one draw as the pieces' floor shadows (`PATCH_OF`, `CONTACT_MASK`, `maskAlpha`), so a room
  has one or two draws fewer.
- *Stovepipes.* A pipe turns back into the wall at its top with a collar (`elbow` in `models.json`: half
  the stove's depth plus the period kit's `offset_m`), and a stove never stands with a window behind its pipe.
- *Hotel dining rooms.* A room `diningSets` lays out in rows is laid for a meal: cloths, covers and the
  castor on every table, the service on the sideboards (`laidTables`), three chairs to a side.
- *Doors.* A street door's leaf is stiles, rails and panels (`leafMesh`), and a guest chamber's likewise. The
  leaf carries white tints: it shares its material with the woodwork, and where a building tints that
  (St. Michael's) a leaf without any drew solid black.
- *Grain.* Casings, sashes, jambs and the decor painter's narrow uprights run their grain up the member.
- *Boarded buildings.* Under a flight and round its well a boarded building is boarded, not plastered.
- *Lamps.* The landmarks' plans spread bracket lamps over the floor as they do pendants: 44 of them, in the
  O'Leary cottage, the Water Works, the Second Presbyterian, the bank and Field & Leiter's, had no wall in reach
  and drew as a globe on a stub. `lampsToWalls` (`lamp-draw.mjs`) takes each to the nearest free stretch of
  wall, and a lantern out in a room hangs from the joists.
- *Tall shafts.* A room over 4.5 m that falls between the light's probes takes one in every layer of the grid
  (`probeLayout`): the elevator's stairs had one at the foot, and their upper walls and ceiling drew black.
- *Window shades.* The dressing's shade hangs across its window; it went up as a pair of curtains, beside it.
- *The yard at the wall's foot.* The town's yard sheets are pulled to the eye, so the strip outside a held
  wall drew a bright line over its skirting. They are cut 0.2 m beyond the walls (`HOLD_GROUND_GROW_M`).
- *Churches.* No coat, towel or blanket hangs in a church's body, and the yard tree that stood in
  St. Michael's nave is gone (`lay_1871_street_furniture.py` keeps yard trees off the named structures).

  The review (one independent critic, 26 December, from the published frames, before the last five fixes above).
  Nothing passes the bar of 8 with no axis under 7:

  | | light | material | texture | geometry | atmosphere | post | composition | history | mean |
  |---|---|---|---|---|---|---|---|---|---|
  | Chamber of Commerce | 7 | 6 | 6 | 6 | 7 | 6 | 6 | 6 | 6.3 |
  | Water Works | 6 | 5 | 5 | 6 | 6 | 6 | 4 | 6 | 5.5 |
  | Court House | 5 | 6 | 6 | 5 | 4 | 6 | 5 | 5 | 5.3 |
  | Crosby's | 6 | 5 | 6 | 6 | 6 | 6 | 7 | 6 | 6.0 |
  | Field & Leiter | 7 | 6 | 6 | 6 | 7 | 6 | 7 | 6 | 6.4 |
  | First National Bank | 6 | 6 | 6 | 6 | 5 | 6 | 6 | 7 | 6.0 |
  | Galena elevator | 3 | 5 | 4 | 5 | 4 | 2 | 5 | 5 | 4.1 |
  | O'Leary barn | 4 | 5 | 4 | 4 | 5 | 5 | 4 | 5 | 4.5 |
  | O'Leary cottage | 4 | 5 | 6 | 4 | 5 | 5 | 3 | 4 | 4.5 |
  | Palmer House | 6 | 6 | 6 | 6 | 6 | 7 | 7 | 6 | 6.3 |
  | Second Presbyterian | 5 | 5 | 5 | 5 | 5 | 4 | 5 | 5 | 4.9 |
  | Sherman House | 6 | 6 | 6 | 5 | 6 | 6 | 5 | 7 | 5.9 |
  | St. Michael's | 6 | 5 | 5 | 6 | 6 | 6 | 6 | 5 | 5.6 |
  | Tremont House | 7 | 6 | 5 | 6 | 6 | 7 | 7 | 7 | 6.4 |
  | Generated shop, workshop, factory, home | 6 | 5 | 5 | 5 | 5 | 4 | 5 | 5 | 5.0 |
  | Phone frames (six rooms and the generated) | 6 | 5 | 5 | 4 | 5 | 4 | 5 | 5 | 4.9 |

  Left as they are after the fourth round:
  - Rooms too bare for their size: the workshop and factory floors, the Second Presbyterian's session room, the
    Chamber's offices, Crosby's hall, Field & Leiter's counters, the barn.
  - Blank walls: both churches, St. Michael's aisles. No interior view of either is known.
  - A sunlit floor clips to white beside a dark one (the elevator's working floor).
  - Hotel cloths fall square, tableware is faceted and its glasses read grey; plates barely part from the cloth.
  - A low sun's patch has a ragged edge on parquet (the Tremont's ladies' ordinary).
  - Crosby's box columns stand single where Leslie's shows pairs, and its parquet is level.
  - Coats hang with no peg drawn. The elevator's engine house has a cartoonish rubble footing.
  - A phone draws the kit's plain furniture, not the collection's.

Run `node --test tools/test_interiors_landmark.mjs` for placement, openings,
travel, light and draw counts. After publishing, run
`node tools/shoot_landmark_interior_1871.mjs /tmp/crosby mobile` or replace
`mobile` with `desktop`. An optional last argument such as `engraving,stage`
selects views. The script opens the door and walks in before taking pictures.
