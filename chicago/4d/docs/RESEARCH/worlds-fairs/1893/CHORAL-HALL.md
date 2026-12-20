# Choral Hall at the lagoon · T-4466

From the promenade at E 4369.7, N −11596.5, look west at the fluted order. The wide steps lead to five recessed pairs of doors. At the north end of the building, turn back to see the short windows under the three tall lights.

## Which front

The [Union News trace](../../../../data/traces/fairgrounds/1893/north.json) gives `choral_hall` a round body and four projections. [Flinn, pp. 164–165](https://archive.org/details/officialguidetow00flin/page/164/mode/2up) calls this Choral or Festival Hall and identifies the lagoon portico as the principal entrance. The lagoon is east of the hall. The 47.85 m outer edge of part five faces it, with the north and south walks approaching two of the smaller porches.

[Official Views, plate 42](https://www.gutenberg.org/files/22847/22847-h/images/042.jpg) shows four free fluted shafts between two projecting end piers. Together they frame five openings. The straight cornice carries alternating circular reliefs and triglyphs. The roof slopes up behind a level parapet. The principal shaft diameter uses Flinn’s 6 ft 6 in (1.9812 m). The 20 flutes, taper, profile, paint, 3.72 m spacing and eight 16 cm rises are estimates. The entrance lettering uses the legible portions of the two composer panels. Some names are indistinct in the scan. The letters and their depth are approximate.

[Shepp, p. 327](https://archive.org/download/sheppsworldsfair00shep_0/page/327.jpg) shows the splayed wall beyond the right pier. Six square star grilles stand above three tall windows and three pairs of basement lights. The corner turns through a wall with one small square light. Four vertical strips continue on the return. The reconstructed angle, depth and hidden wall are estimates. The opposite corner repeats that treatment. The three secondary porches use the east front as a guide within their separate traced outlines.

Flinn describes figures at the stair and portraits above the doors. Neither image clearly locates two freestanding figures at the foot of the steps. The model leaves those figures unresolved and represents the round reliefs without identifying individual composers. These photographs do not establish which doors stood open on either July 1 or July 8.

## Comparison and access

In the [1,095 × 774 plate](https://www.gutenberg.org/files/22847/22847-h/images/042_25.jpg) the main parapet extends from about x 222 to 845 at y 202. The flight starts near y 495. An isolated Full render puts the parapet around x 222–842 at y 201 and the foot of the steps near y 497. The modeled cap is slightly lower in the frame and the corner setbacks remain uncertain. This fit uses the visible building alone. The foreground water, planting, lamp spacing and camera height need separate controls.

For this comparison use an eye at E 4425, N −11596.26, 4.2 m above hall grade. Aim level at E 4355, N −11596.56 with a vertical field of 31.34° and Three.js `setViewOffset(1095,774,15,-24,1095,774)`. For a check of the return, look southwest from E 4387, N −11553, 1.7 m above grade. This second view is an oblique inspection and has no fitted historical lens.

Run `node tools/test_choral_hall_1893.mjs` from the 4D directory. It tests the drawn steps against the walker decks, the five recesses against the shafts and the low roof against the drum. The walker climbs and returns through all 16 bays of the four porticos in Full and Light. The landing is continuous behind the columns. The closed doors stop the visitor.
