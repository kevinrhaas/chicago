# Walk edges at the 1933 fair · T-4720

The walking camera starts 1.6 metres above the ground at 10:30 on July 1. The comparisons use the Light renderer on dev at `2695ad810f` and the revised paving.

## What changed

The brick edge and paving are built after the mapped routes are clipped to the banks, drives and buildings. Rounding a turn on the map still left points on the finished surface. The 1933 compiler now checks the combined boundary, including holes. At angles below 30° it rolls a 70 cm radius over exposed tips and fills small grass needles under 8 m². It protects building thresholds and drive crossings. It limits new paving to the available dry ground.

The Dairy, Aquarium and Administration lagoon edges had long tapered ends. Two sections of the Lakeside route were severed by the default 17 m shore allowance. The gaps between strips measured about 10.5 and 75.8 m. Local allowances of 11 and 5 m keep the route on dry ground. The [earlier review](RANKED-COMPARISONS.md) leaves part of the picnic circuit on grass.

At Burlington a triangle of apron extended past the brick edging. The corrected corner leaves the route to the locomotive steps intact. The Transport hall path ends at the shoulder of the display track. The Wings of a Century paving uses the [same alignment as the modelled railway](PAGEANT.md), with a centimetre of overlap under the ballast to prevent a crack.

At the three lagoon bridges, beds and South Side walks, the old depth offsets could let a lower surface cover a higher one as the camera moved. Matching the offsets lets the height of the two surfaces decide which is visible.

## Matched walking views

These are captures from Chromium with a 59° vertical field of view. The camera looks 9 metres ahead. Crowds are hidden for inspection. Coordinates are local metres east and north, with a bearing clockwise from north.

| Location | Camera | Earlier dev | Revised |
| --- | --- | --- | --- |
| Lakeside village | 2280, -4324 · 295° | [Before](walk-edges/lakeside-pre.jpg) | [After](walk-edges/lakeside-post.jpg) |
| Shedd outer edge | 2009, -2074 · 80° | [Before](walk-edges/aquarium-pre.jpg) | [After](walk-edges/aquarium-post.jpg) |
| Burlington | 2523.5, -5818.1 · 207° | [Before](walk-edges/burlington-pre.jpg) | [After](walk-edges/burlington-post.jpg) |
| Display track | 2569, -6002 · 45° | [Before](walk-edges/rail-pre.jpg) | [After](walk-edges/rail-post.jpg) |
| Pageant aisle | 2603, -5683 · 90° | [Before](walk-edges/stage-pre.jpg) | [After](walk-edges/stage-post.jpg) |
| North Bridge | 2081, -2290 · 90° | [Before](walk-edges/north-pre.jpg) | [After](walk-edges/north-post.jpg) |
| Science Bridge | 2268, -2933 · 270° | [Before](walk-edges/science-pre.jpg) | [After](walk-edges/science-post.jpg) |
| Venetian Bridge | 2184, -3807 · 49° | [Before](walk-edges/venetian-pre.jpg) | [After](walk-edges/venetian-post.jpg) |
| Flowerbed | 2297, -4815 · 94° | [Before](walk-edges/bed-pre.jpg) | [After](walk-edges/bed-post.jpg) |
| South Side | 1810, -7113.5 · 90° | [Before](walk-edges/yard-pre.jpg) | [After](walk-edges/yard-post.jpg) |

## A second pass at the Electrical Building

At 2423, −3147 looking 150°, the [first pass](walk-edges/electrical-interim.jpg) still showed a grey stripe and grass through the paving. The heightfield turns down at a 5 m grid line. The old 2 m mesh could join a level point to one down the slope, cutting through the crest. Steep bank walks now use a 1 m grid. Keeping the small corners of clipped cells also closes triangular holes in the brick. [Same camera after the second pass](walk-edges/electrical-post.jpg).

## Repeat the checks

From `chicago/4d`, run the following commands.

- `node tools/test_paving_data_1933.mjs` checks the decoded triangles, including former points, grass slivers, small bank cells and the two gaps.
- `node tools/test_rail_display_1933.mjs` checks both sides of the Burlington join.
- `node tools/test_fair_routes_1933.mjs` walks 304 routes and 134 curved centerlines, including the 59 flagged walks in both directions.
- `node tools/test_fair_walk_showthrough_t4719.mjs` compares the heights and depth offsets of nearby surfaces in a metre grid. It measures possible swaps in draw order. A cell can be under a threshold or behind a wall.

The Light measurement at fair walks fell from 679 to 51 m². Full fell from 672 to 52 m². The remaining cells are at Sears, Florida, Streets of Paris, the pageant railway edge, Italy, Cyclone, General Exhibits, the Venetian landing and, in Full, the Lincoln cabins. No other pair is allowed. This check cannot establish visibility at every angle or on every device.

The fence crossing the sidewalk near 1424, −4100 was generated from the inferred lot. [T-4750](SIDEWALK-CLEARANCE.md) ends the fence inside the yard.

## Water on the wrong side of the wall at Science Bridge

The camera looks east-northeast (63°) from 2243.5, −2904.24 at 10:30. Compare [the original gap](walk-edges/shore-before.jpg) with [Light](walk-edges/shore-light.jpg) and [Full](walk-edges/shore-full.jpg).

The existing grass shelf behind the [lagoon coping](LAGOON.md) faced down for 3,684 of 3,824 triangles in Light and 5,886 of 6,136 in Full. From above, the renderer discarded those faces. Each triangle now faces up even where adjacent shore normals converge. The bank uses the short July lawn grain at the terrain’s scale. The water level, shoreline, wall and triangle counts are unchanged.

Run `node tools/test_shore_1933.mjs` for the face orientation check over all the island wall runs and the existing water, coping and lighting checks.
