# Three court crossings at Jackson Park, 1893

## Where the bridges meet the paths

The 5,949 × 4,338 [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) shows three transverse paths across these canals. The [terrain survey](terrain/README.md) records the registration and uncertainty. The paired approach points below are the previous traced walk ends projected back into the sheet with the inverse transform from [field-notes.json](terrain/field-notes.json). Pixel coordinates are rounded from the upper left.

The table gives the lines of the plan. Three of them were moved in 2027; see below.

| Crossing, west to east | Approach points in plan pixels | Original gap across water | Water under adjusted axis | Full walk, including ramps | Width | Rise |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| North of Electricity to Manufactures | (3934,2471) → (4002,2436) | 41.5 m | 42.05 m | 77.81 m | 12.2 m | 2.50 m |
| Electricity to the southwest pavilion of Manufactures | (4088,2849) → (4156,2820) | 38.7 m | 38.69 m | 68.81 m | 12.0 m | 2.45 m |
| Machinery to Agriculture | (4235,3128) → (4317,3094) | 48.2 m | 48.19 m | 77.50 m | 13.5 m | 2.75 m |

The water distances come from intersecting each line with the registered water polygon. The entire rising approach begins and ends on the level 1.718 m park grade. The western threshold at the north canal shifts about 9 m south of the prior axis to include a dry approach across its width. A short new apron connects to the existing Electricity walk. The two southern spans retain the alignment of the opposing promenades to within about 1.3 m transversely. The high precision of the local coordinates in the renderer keeps the joints aligned with the sampled terrain. The plan fit has 7.31 m RMS error.

The landing by Agriculture leaves the crosswalk beside the Colonnade open. The nearby tub palm and one bench beside Manufactures move to level paving clear of the new flights. The water remains in the terrain mask beneath every arch. The upper promenade over the Water Gate has its own model.

## What the photographs show

Consult Arnold and Higinbotham, [Official Views of the World's Columbian Exposition](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm).

* [Plate 5](https://www.gutenberg.org/files/22847/22847-h/images/005.jpg) looks towards the southwest pavilion of Manufactures. The shaded soffit, radial jointing, horizontal pier courses, 1892 date, balusters, three lights on a central standard, bear and short flight down towards the quay are particularly legible.
* [Plate 27](https://www.gutenberg.org/files/22847/22847-h/images/027.jpg) looks southeast from Electricity. The opposite flank shows the second approach to the lower walk, stone cheeks, animal plinth, square posts and two-tier pipe rail. The stairs open to the side of a shallow central promenade.
* [Plate 18](https://www.gutenberg.org/files/22847/22847-h/images/018.jpg) shows the Agricultural Building across the water. [Plate 21](https://www.gutenberg.org/files/22847/22847-h/images/021.jpg) looks north from the Colonnade. [Plate 25](https://www.gutenberg.org/files/22847/22847-h/images/025.jpg) includes Machinery Hall. Read together they show the low broad centre opening with smaller arches on either side, livestock sculpture and stair landings at the South Canal.

The model interprets these details in relief, including rounded balusters and lanterns, incised paving, a darker underside, bears at the basin and oxen by Agriculture. Surface treatment represents the light facing visible in the photographs. Structural materials, exact lamp layout, animal poses, the repetition of the dated panel, colours, dimensions and grades are inferences. [Plate 3](https://www.gutenberg.org/files/22847/22847-h/images/003.jpg) shows the north canal bridge itself: a seated cat on the near pier, a pair of bears by Manufactures, single tall lamps, the date 1492 on the left pier and 1892 on the right, and steps down to the quays. Flight counts, stair widths, quay returns and open crosswalks are adapted to the available terrain. The four transverse flights at the two southern crossings are walkable. The separate longitudinal ramps stay open between banks.

## Moved to the photographs (January 2027)

Cameras fitted to *Official Views* plates 3, 5, 17, 21, 24 and 25 put the Manufactures ends of two canal bridges, and both ends of the Machinery bridge, up to 20 m from the traced plan. Two or more plates agree within a few metres on each, so the three bridges, their beasts, steps, walks and lamps now follow the plates. The old and new ends are in `data/traces/fairgrounds/1893/landmark-views/manufactures.json`. The banks of the North Canal moved with them: see [the banks moved to the photographs](terrain/README.md#banks-moved-to-the-photographs). The three arches of each northern bridge now stand in water from pier to pier, as in plates 3 and 5.

The bridge in the foreground of the Campbell view is the outer bridge of the Water Gate, standing where the plan puts it. An earlier fit of that camera leaned on distant halls and placed the bridge about 14 m north. Fitted again to Manufactures and to the bridge together, the camera meets both, with a median error under one pixel on the hall. That earlier reading is withdrawn. The same photograph and plate 13 show white posts and two pipe rails on the bridge's approaches, a turned balustrade on the quay, a carved block at each end of the crown and a winged keystone.

## Reading the bridge at eye level

Stand on the lower walk beside Manufactures. [Plate 5](https://www.gutenberg.org/files/22847/22847-h/images/005.jpg) gives the clearest view of the lamp base. Two small lanterns branch from the lower part of the shaft. Above them a separate globe sits in an open cage below a dark metal crown. A long rectangular field on the pedestal lies between two shorter panels. Immediately below the balusters a row of projecting teeth casts a broken shadow. In Full detail, look under the lip for those teeth and the framed date. The pier on a viewer's left reads **1492** and the one on the right **1892** (plates 3, 5 and 27). The date belongs to the pier. The visit remains July 1, 1893.

Look back up the quay steps. [Plate 27](https://www.gutenberg.org/files/22847/22847-h/images/027.jpg) shows a sloping edge beside the flight and two dark rails passing through pale capped posts. Horizontal courses project below the posts at the water. The model carries the coping continuously down to the lower walk. The slope follows the existing treads. The dimensions of the lamps, castings and stonework are visual estimates. Neither photograph establishes the lettering on every pier or the exact appearance of the other two spans.

## Verification

From the 4D directory run these checks on the regenerated context and the matching heightfield.

```sh
node tools/test_fair_crossings_1893.mjs
node tools/test_court_walk_1893.mjs
```

The first check exercises both detail levels with the real walker, deck profiles and nearby collision boundaries. It traverses every span in both directions, tests the two rails, compares drawn surfaces with walking heights at the slopes and crest, and follows the side stairs down to the quay and back. The first also checks the lamp silhouettes and reads the orientation of the two date faces at the western lamp pier. The second covers the prior dry detour along the south canal and the Water Gate route.

## The South Inlet bridge (T-4406)

The Union News plan draws a short bridge over the neck where the South Pond meets the South Inlet, read at about (4845, 3141) → (4879, 3133) on the 5,949-pixel sheet. It joined the walk along the Agricultural Building's east side to the strip with the convent of La Rábida and the Krupp pavilion. Without it a visitor walked about 690 m round the pond for a 140 m crossing. The span (`south_inlet_bridge` in `fair-crossings-1893.js`) runs from the Agriculture walk across about 11.5 m of water to the La Rábida inlet bank path, with both ends on the same ground height. Its timber form, 7 m width and 1.6 m rise follow the island's timber crossings. The plan gives only its place and rough width. See L-1893-walk-joins.
