# Repeated house fronts, 8 October 1871

T-4480 checks four 150 m neighbourhoods. To repeat the counts and mesh checks, run
`node tools/test_residential_runs_1871.mjs` from `chicago/4d`. Set `REVIEW_OUT` to a
JSON path for the selected buildings and lots. The inputs are the context rows,
kit variants, street walls, detail rings and lot data for 1871. These counts precede
the viewer's removal of context buildings overlapping placed landmarks.

| Area | Centre east, north (m) | Detached house rows | Yard records | Yards with an alley patch | Front fence kinds | Blind changes |
|---|---|---:|---:|---:|---:|---:|
| DeKoven | −300.6, −1965.2 | 63 | 56 | 29 | 6 | 4 |
| North | 716, 1090 | 147 | 132 | 22 | 6 | 8 |
| Chicago Theological Seminary | −2418.8, −411.2 | 61 | 57 | 46 | 5 | 1 |
| South | 961, −2517 | 107 | 98 | 44 | 6 | 1 |

The six front treatments are white picket, raw picket, post and rail, low board,
iron and hedge. The Seminary sample lacks iron. Several yards can share an alley.
The pairs below have the same house form and the same original choice of blinds.
Read measurements in slot order. Each ID starts with `context1871_core_`.
Distances are model metres.

| Area and slots | Roof and pitch | Bay spacing | Porch depth | Front yard | Front fence and opening | Stack offsets (x, z) | Change on second house |
|---|---|---|---|---|---|---|---|
| DeKoven 0177_019_n_04 / 05 | Half-storey gable 53.77° / 51.84° | 1.72 / 1.86 | 3.03 / 2.27 | 13.9 / 11.6 | Ring pickets 1.07 / 1.07 | (1.49, 3.63) / (1.62, 2.72) | One floor to plain |
| North 0051_010_n_10 / 11 | Gable 37.35° / 33.55° | 1.87 / 2.00 | 2.57 / 2.94 | 9.7 / 10.6 | Raw pickets 1.5 / 1.5 | (1.63, 3.09) / (1.74, 3.52) | One floor to plain |
| Seminary 0661_022_n_08 / 09 | Hip 38.41° / 35.17° | 1.82 / 2.09 | 2.21 / 2.22 | 11.4 / 13.3 | Raw / white pickets 1.5 / 1.5 | (1.58, 2.65) / (1.82, 2.66) | Plain to upper only |
| South 0076_017_n_05 / 06 | Hip 30.42° / 28.96° | 2.68 / 2.87 | 2.92 / 2.56 | 11.9 / 8.6 | White / raw pickets 1.5 / 1.5 | (2.33, 3.51) / (2.49, 3.07) | Both floors to upper only |

The pitch across the front uses the arctangent of scaled roof rise over scaled
half-width including 0.34 m of kit overhang. Bay spacing is width divided by three.
Porch depth uses the kit's 1.9 m projection scaled with house depth. The chimney
remains at 29% of width and 19% of depth from centre along the local axes.
Lot openings outside the fixed rings use decimetre records converted to metres.
The fixed ring supplies its own gates. The DeKoven pair consists of generic
neighbours east of the O'Leary property.

## Evidence and limits

[Newberry no. 95](../../../data/sources/newberry_first_presbyterian_prefire_photo.json)
shows paired open blinds at upper windows beside First Presbyterian before the fire.
[The previous front study](HOMES.md) explains their use on frame houses.
The distribution among these generic houses is reconstructed. No photograph
places a particular set of blinds on these lots.

The renderer now compares consecutive numbered slots along a block face before
splitting the rows into fixed and walking detail. It considers the same timber
kit variant and bearing, up to 3 m between side walls, widths within 0.90 m
and eaves within 0.45 m. These thresholds are visual judgements. When the
preceding house has the same arrangement, the next uses another existing
treatment if the leaves fit. A change can affect the next comparison. This
selects 1,809 changes across 40,318 input house rows, excluding attached rows
and street-wall overrides. The roofs, sashes, porches, stacks and setbacks stay
in their original positions. The photographs cannot resolve the repeated
chimney offsets or the near-identical porch projections at the Seminary.
The address and house evidence give no reliable planting plan for the
Seminary's edge. Since T-4533 the open ground about the Seminary (Andreas: Philo
Carpenter's gift on the north-west corner of Ashland and Warren) stays open, but
a strip of weeds and rank grass four to eight metres wide runs along the backs
of the Washington Street and Reuben Street walks and fades over 3.5 m into the
bare earth (`chicago_theological_seminary_verge_1871` in
`data/landmarks/research.json`, L-1871-seminary-verge-4533). The crowns no longer
repeat side by side: each street and yard tree is dealt one of the wood's three
drawn crowns so that no tree within 14 m of it shares it where another is free
(`spreadVariants` in `renderers/web/js/tree-instances.js`). Measured over the
88,360 outer trees, a tree's nearest neighbour drew the same crown about one time
in three; now it does in none of them (`tools/test_street_canopy_t3885.mjs`).
Their places, kinds, sizes and dated plantings are unchanged.

| View | Desktop before | Desktop after | Phone before | Phone after |
|---|---|---|---|---|
| Approach along Washington Street | ![approach full before](residential-runs/t4533/approach-full-before.jpg) | ![approach full after](residential-runs/t4533/approach-full-after.jpg) | ![approach light before](residential-runs/t4533/approach-light-before.jpg) | ![approach light after](residential-runs/t4533/approach-light-after.jpg) |
| Reverse, across Washington Street | ![reverse full before](residential-runs/t4533/reverse-full-before.jpg) | ![reverse full after](residential-runs/t4533/reverse-full-after.jpg) | ![reverse light before](residential-runs/t4533/reverse-light-before.jpg) | ![reverse light after](residential-runs/t4533/reverse-light-after.jpg) |
| From above | ![top full before](residential-runs/t4533/top-full-before.jpg) | ![top full after](residential-runs/t4533/top-full-after.jpg) | | |

[Greene's 1871 Rumsey residence](../../../data/sources/greene_1871_george_f_rumsey_house_stereo.json)
informs the close picket runs. [Mountford's post-fire photograph](../../../data/sources/loc_cph_3b04891_oleary_cottage.json)
shows a surviving boarded boundary and walk. See [the fence study](FENCES.md).
The exact gate sizes and post spacing are reconstruction choices. At
`context1871_michigan_0125_006`, a regular post at 7.20 m fell 6 cm from
the gate centre at 7.14 m. The two jambs now replace any regular post
overlapping the gate or jambs. The Full ring input has 27 such conflicts.

## Same-camera comparisons

These are focused software renders of the actual kit, front and lot meshes.
They isolate the row on a level ground plane without street trees, passing
traffic, weather or the full viewer's lighting. The desktop and phone columns
use Full at 1080 × 610 and Light at 390 × 780, with vertical fields of view
of 43° and 56°. Both use an eye height of 1.76 m. Aim 72% of the way from
the first house centre to the second at 3.2 m above grade. The gate camera
aims down towards the house centre at scene height 1 m. Include houses facing
the same direction within 31 m of the target.

| Area and eye east, north (m) | Desktop before | Desktop after | Phone before | Phone after |
|---|---|---|---|---|
| DeKoven −245.15, −1921.62 | ![DeKoven full before](residential-runs/DeKoven-full-before.jpg) | ![DeKoven full after](residential-runs/DeKoven-full-after.jpg) | ![DeKoven light before](residential-runs/DeKoven-light-before.jpg) | ![DeKoven light after](residential-runs/DeKoven-light-after.jpg) |
| North 740.29, 1103.62 | ![North full before](residential-runs/North-full-before.jpg) | ![North full after](residential-runs/North-full-after.jpg) | ![North light before](residential-runs/North-light-before.jpg) | ![North light after](residential-runs/North-light-after.jpg) |
| Seminary −2465.51, −562.08 | ![Seminary full before](residential-runs/Seminary-full-before.jpg) | ![Seminary full after](residential-runs/Seminary-full-after.jpg) | ![Seminary light before](residential-runs/Seminary-light-before.jpg) | ![Seminary light after](residential-runs/Seminary-light-after.jpg) |
| South 1047.62, −2517.21 | ![South full before](residential-runs/South-full-before.jpg) | ![South full after](residential-runs/South-full-after.jpg) | ![South light before](residential-runs/South-light-before.jpg) | ![South light after](residential-runs/South-light-after.jpg) |
| Gate 1125.43, −2064.28 | ![Gate full before](residential-runs/Gate-full-before.jpg) | ![Gate full after](residential-runs/Gate-full-after.jpg) | ![Gate light before](residential-runs/Gate-light-before.jpg) | ![Gate light after](residential-runs/Gate-light-after.jpg) |
