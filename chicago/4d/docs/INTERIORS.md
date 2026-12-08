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
| `rooms[]` | `id`, `level`, `kind` (a room-library kind), `polygon` (simple, either winding, inside the footprint; L-shapes, bays and alcoves are polygons, not boxes), `ceiling` {`form`: flat, coved, sloped, mansard, vaulted, open_joists or void; `height_m`}, `spans_levels` for a double-height room |
| `portals[]` | `id`, `kind`, `rooms` (two ids, or one and `"outside"`), `edge` (two points along a wall of each room), `sill_m`, `head_m`, `state` (open, closed, ajar, fixed), and `exterior` {`side`, `floor`, `bay`} when it answers an opening drawn outside |
| `stairs[]` | `id`, `from` and `to` {`level`, `room`}, `polygon` (the flight's outline, inside the room at its foot and the room at its head, where the well is cut), `width_m`, `risers`, `tread_m` |
| `slots[]`, `lamps[]`, `fittings[]` | what stands in a room: `id`, `room`, `at`, and `tags`, which the anachronism gate reads |
| `grade`, `sources` | on the plan and on every room, portal and stair: `attested`, `inferred` or `reconstructed`; anything above `reconstructed` names sources that resolve in `data/sources/` |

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
rooms; a flight standing over the flight below (headroom); a grade above `reconstructed`
with no source; and, given the building's exterior, an opening drawn outside with no
portal inside, or a portal that is not where the opening is drawn.

## The outside, answered

`interiors/lib/exterior.mjs` reads the same rules that draw the outside: `storeyBands` and
`bayKind` are ports of `storey_bands` and `bay_kind` in `generators/city_context_emit.py`,
and `tools/test_interiors_plan.mjs` holds them to the generator's answers for every kit
template. `exteriorOpenings(template, building)` lists every bay of every storey with its
kind and its edge, so every window seen from the street has its window inside, every shop
front its glass and every door its doorway.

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
2026-12-07). Furnishing (T-4073), drawing a plan (T-4066) and walking it (T-4067) come next.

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

**What the contract asks of an opening.** A window or hoist door is only seen through, so
it answers whatever the outside draws, down to the 0.27 m windows of a narrow shed. A door
a visitor walks through must be at least 0.58 m wide with a head of at least 1.9 m.
Where the outside draws a building's doors smaller than that, the building cannot be
entered and is not planned. Until T-4102 that was 1,218 low stables (door heads drawn from
1.58 m), 812 narrow industrial_sheds (loading doors drawn from 0.49 m), one warehouse and
two factories; they are now drawn from size variants of their kits, and all 9,970 plan.
With the houses above, all 59,045 of the town's buildings plan (2026-12-08).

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
