# Timber wharf fronts in 1871

T-4388 extends the reconstructed dock treatment of L-1871-river-front-3947.

## Photographs consulted

* [John Carbutt, no. 53, Clark Street Bridge](../../../data/sources/loc_stereo_1s47906_carbutt_clark_street_bridge.json),
  c. 1866–70. In the [Library of Congress reproduction](https://tile.loc.gov/storage-services/service/pnp/stereo/1s40000/1s47000/1s47900/1s47906v.jpg),
  follow the right end of either view to the horizontal lettered dock front.
  Piles stand in the water with daylight between them. The edge timber
  has a lighter face than the space below. The nearest uprights on the
  protection pier project unevenly above the top edge.
* [Copelin & Melander, no. 71, Chicago River, North from Randolph St.](../../../data/sources/loc_stereo_1s12616_copelin_melander_river_north_from_randolph.json).
  Compare the right bank of the [stereograph](https://tile.loc.gov/storage-services/service/pnp/stereo/1s10000/1s12000/1s12600/1s12616v.jpg)
  with the crib supporting the open swing span. The bank has close uprights
  and diagonal timbers beneath the deck. On the pier, horizontal courses
  close the end. The photographer's Lake Street address suggests a pre-fire
  card, though the date is uncertain.
* [Carbutt, no. 188, Chicago River from Rush Street Bridge](../../../data/sources/aic_198675_carbutt_river_from_rush_street_bridge.json).
  In the [Art Institute of Chicago view](https://www.artic.edu/iiif/2/4c295bb4-8800-e660-d93f-9bb932c78e09/full/1686,/0/default.jpg)
  most of the banks are obscured by vessels. The crib at lower right
  supplies a comparison for dark horizontal timbers at the waterline.

## Reconstruction

The published quay polygons reverse their winding between banks. The
declared land edge is the **last** pair of points on 306 of 574 decks,
including lumber slips. The renderer now places the framing, mooring posts
and fenders opposite that edge on both banks. It also caps the four pieces
under two meters without putting a post on them. Deck heights and access
paths stay as supplied.

The photographs inform two treatments. Open wharves show the existing inner
piles through outer braced bays. Closed cribs have alternating courses, with
darker timber at the waterline. Applying the crib appearance of a bridge
pier to wharves is an inference. A stable choice by position gives 280
open fronts on longer river quays. Short sections and lumber slips retain
solid faces. The assignments, timbers' sizes and spacing, cut heights,
colors and wear are conjectural. No individual dock, tenant or inscription
is identified.

## Check from the river

Look north from local east 403 m, north 77 m towards 394, 97 at water level
plus 3–5 m. The north bank now has exposed piles and braces under the
derrick. Turn south from 381, 42 towards 390, 25 for the change from open
to solid construction. From the walk at 423, 98.5 face west along the
capping timber. On Light the open docks keep the bridge asset's supporting
piles. Balanced and Full also show the outer fenders and braces.

`node --test tools/test_photo_quays_1871.mjs` checks both banks, the
fire ranges, tier continuity and geometry budgets. The current quays alone
use 61 cell meshes and 28,382 triangles on Light, 85,046 on Balanced and
Full. The previous counts were 65 meshes and 30,610 or 72,050 triangles.
