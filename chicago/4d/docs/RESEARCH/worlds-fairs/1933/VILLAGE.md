# Midway bazaar and gateway in 1933

The 1933 fair used the name “Oriental Village” for a group of commercial attractions along the Midway. The [Official Guide, p. 218](https://archive.org/details/officialguideboo00centu/page/n231/mode/1up) describes free admission, a bazaar, camel rides and performances in a large tent by the lake. The tent also housed The Oasis, listed on [p. 135](https://archive.org/details/officialguideboo00centu/page/n146/mode/1up).

## Evidence for the street view

[Sanborn, April 1933, image 3](https://www.loc.gov/resource/g4104cm.g017901933/?sp=3) places the village on both sides of the street. The label says “From Plans.” The drawing shows 35-foot marks at the northern entrance, theatres with 22-foot marks, a restaurant, narrow rows of structures, and bleachers flanking a lakeside arena. The building outlines in the model simplify the plan. In particular the traced eastern restaurant ends short of the mapped 35-foot pier.

The [Official View Book, PDF leaf 34](https://archive.org/details/officialviewbook00cent/page/n33/mode/1up) shows an arch between two golden domes, two slender spires at the far end, red roofs and arcades punctuated by tall entrance surrounds. The plate is an illustration. The [Kaufmann & Fabry photograph](https://www.loc.gov/resource/pan.6a27910/) provides a separate check on the paired domes near the village label. Inspect the area around x 3220–3498, y 324–439 in the 3988 × 705 panorama. Its scale leaves the arch profile, shop fronts and spires unresolved.

## What the model assumes

The renderer uses all 24 parts of `oriental_village_1933` in `data/traces/fairgrounds/1933/lagoon.json`. Part numbers below start at zero. The parts retain their walking boundaries and share one identification when selected.

- The western entrance pier uses part 16. To keep the street open within the existing trace, the eastern pier occupies the street corner of the restaurant in part 12. This shifts the dome away from the centre of its square on the April plan. Both 35-foot marks are interpreted as cornice heights. Each reconstructed dome is 7.34 m across with a finial approximately 19.55 m above grade. The connecting arch clears the street by at least 7.33 m.
- The far towers use parts 9 and 17. The tops of the estimated spires reach about 22.9 m. The parapet breaks, pitched roofs, muted blue walls and amber trim follow the illustration. Bay widths, door panels, textiles, colors and flags are estimates. The source views give no reliably legible wording for signs here.
- The galleries on parts 10, 11 and 15 have 23 open counters beneath pointed arches. The recesses are 0.92 m deep with sills 0.87 m above the common floor. Behind the south end of part 15 the tower on part 17 overlaps the gallery, so the end arch stays blind. The book shows the rhythm of the arcade. The number of counters, their construction and the hanging textiles are estimates. See the west row from E 2142.48, N −4289, facing 249° with 5° upward pitch. Run `node tools/test_village_arcade_1933.mjs` to check each opening and the tower end.

- Three small crossed rectangles behind the lakeside theatre receive striped tent roofs. The guide gives no dimensions for the much larger performance tent. The arena stays open pending better evidence for its roof, seating and the exact location of The Oasis. The model omits the illustration’s centre planting and possible water feature, since the plan leaves that route clear.

For visual review at a 1.6 aspect ratio, use the following local cameras. Heights are metres above the district datum. Angles are degrees with positive pitch upward.

| View | East | North | Yaw | Pitch | Height | Vertical field of view |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Walking south under the domes | 2114 | -4193 | 157 | 8 | 1.65 | 45 |
| Looking back along the bazaar | 2157 | -4278 | 310 | 3 | 1.65 | 58 |
| Elevated view from the lake side | 2206 | -4155 | 205 | -28 | 58 | 38 |

## The route to the rides

[Walk 242](ROUTE-AUDIT.md) follows the aisle between parts 7 and 8, rounds the southwest end of part 7 near Edwards’ Rancho and returns toward Flying Turns. The former shortcut squeezed a four-metre path through the 1.26 m gap between parts 6 and 7. Coming back from the rides, the visitor faced the corner of part 7 and stopped short of the bend. The wider aisle measures 3.87 m at its narrowest in the traced plan. Both ends of the walk, the building outlines and the 8 m target bend radius stay fixed.

The new alignment adds about 62 m to the survey line. It is a reconstruction from the space between the April outlines. A July photograph or visitor plan would help verify how the public reached the rides. Run `python3 tools/test_fair_bends_1933.py` to check wall clearance and `node tools/test_fair_routes_1933.mjs` to walk the survey line and rounded path in both directions.
