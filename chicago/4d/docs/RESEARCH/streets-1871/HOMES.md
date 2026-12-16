# Residential fronts in 1871

T-4380 applies details seen in Chicago street views to the generic houses in
`renderers/web/js/city-fronts.js`. The separate landmark models keep their own
evidence and geometry. These context fronts remain **reconstructed**.

## Reading the views

* [Newberry, no. 95, First Presbyterian on Wabash, 1860s](../../../data/sources/newberry_first_presbyterian_prefire_photo.json).
  The neighbouring house in [the photograph at left](../photo-match/house_beside_first_presbyterian_1871/newberry_95-side-by-side.jpg)
  has dark, paired blinds outside the upper sashes. The leaves occupy wall
  space on either side of the glass. The model uses half-sash leaves with
  a central rail. Applying the arrangement to frame fronts follows the
  shuttered frame window in the city's existing kit.
* [Carbutt, no. 133, Park Rowe, Michigan Avenue](../../../data/sources/loc_stereo_1s47903_carbutt_park_row.json).
  In [the pre-fire view](../../../data/sources/assets/landmarks_1871_t3955/carbutt_133_park_row.jpg)
  the near house on the right has a projecting shelf and open dark railing
  at a tall upper opening. A single shallow gallery with a pair of supports
  carries that silhouette onto selected avenue houses. The aligned openings
  across the street and [Whitefield's 1863 lithograph of Michigan Terrace](../../../data/sources/loc_whitefield_1863_michigan_terrace.json)
  inform the repeated high tier over the raised base.
* [Melander & Henderson, no. 51, Ogden house](../../../data/sources/loc_cph_3b04902_ogden_house.json).
  In [the left view](../../../data/sources/assets/landmarks_1871_t3689/loc_3b04902_ogden_house_left.jpg)
  light posts meet the porch head with shaped corners. The kit porches
  receive a fascia, capitals and, where there is room, a simplified cut
  bracket at each side of the opening.
* [Mountford, O'Leary residence](../../../data/sources/loc_cph_3b04891_oleary_cottage.json).
  [The right view](../../../data/sources/assets/landmarks_1871_t3689/loc_3b04891_oleary_cottage_right.jpg)
  shows a plain boarded end under the edge of the gable roof. A simple
  verge board follows the overhang. The boarding fills the slope right up
  to its underside, retaining the kit's attic light where present.
  Both survivor photographs postdate the fire. Only the surviving buildings
  inform these details.

The pictures establish examples. Placement on individual lots, colours,
frequency, dimensions and simplified profiles are design choices. The dark
green, brown and nearly black blinds follow the existing frame paint range
in `city-weather-1871.js`. The same approximate share of houses keeps plain
sashes. Individual detail choices use a stable hash of the building ID.

## Checks from the pavement

* At `context1871_wabash_0209_089` the four-bay villa's door is one bay off
  its former location. Kit bays count from local negative X and the detail
  counts from positive X. The detail now agrees with the door in
  `interiors/lib/exterior.mjs`. The central stair gains a landing extension
  beneath that door. The front walk meets the bottom tread on its own axis.
* At `context1871_core_0051_004_n_15` the paired leaves fit the narrow front.
  At `context1871_core_0058_000_n_07` check the low hipped porch. Its landing
  is two risers above the base before scaling.
* `node --test tools/test_photo_homes_1871.mjs` compares door jambs and
  landings at the extremes of each kit form, counts openings, checks the
  gallery and walk, and checks the fire ownership ranges and geometry
  budgets on both full and light detail. All trim uses the existing parts
  sheet and the house's batched buffers.
