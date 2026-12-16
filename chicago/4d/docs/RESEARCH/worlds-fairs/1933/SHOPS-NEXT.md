# The upper shops on the way to Science Bridge

From the Hall of Science, walk east along the upper promenade. The two groups of signs face north over the parapet. Descend the stairs at the lagoon end and turn left to reach the west end of Science Bridge. In the other direction, the incline comes down beside the circular entrance.

## Which terrace?

The [1933 Official Guide, printed p. 123](https://archive.org/details/officialguideboo00centu/page/123/mode/1up), describes shops for drugs, jewelry, souvenirs and novelties, pipes and smokers' articles on a terrace approached from Leif Eriksen Drive. The following paragraph gives the 19-foot shopfronts at Twenty-third Street, on the separate [Venetian crossing](BRIDGE-DETAIL.md).

The decisive drawing is the [upper-floor plan on printed p. 198](https://archive.org/details/officialguideboo00centu/page/198/mode/1up). Turn the plan so the north arrow points up. Two lengths marked **BOOTHS** face **NORTH TERRACE** along the outside of the Hall's north wing. A stair symbol divides the two runs. At the west end the terrace joins the circular forecourt. At the east end the arrow reads **TO SCIENCE BRIDGE**. The rows are on the mainland. The [main-floor plan on p. 201](https://archive.org/details/officialguideboo00centu/page/201/mode/1up) places Walgreen Drug Store opposite Kodak and Daily News Info across a lower passage. These are separate spaces. Their names do not appear on the upper shops.

The [April Sanborn, image 2](https://www.loc.gov/resource/g4104cm.g017901933/?sp=2), marks a long, low strip alongside the north wing. The west and east ends of its north wall correspond to (530, 5094) and (642, 4587) on the 6,342 × 7,605 scan. They are vertices 7 and 1 of the existing [annex trace](../../../../data/traces/century_progress_1933/hall_of_science.json), numbered from one. The bridge itself is marked “WOODEN BRIDGE.” The map gives no measured retail divisions. This study uses the Hall's existing sources `century_of_progress_1933_official_guide` and `sanborn_1933_century_progress`.

## What the model assumes

The two runs and their relation to the wing follow the plan. Five bays illustrate the five retail headings. Their spacing, order, words, stock, lettering, color, glazing, lights and construction details are conjectural. The opening in the middle represents the head of an internal stair behind doors. Its interior remains closed. No located photograph fixes the fronts or establishes the occupants on July 1.

The previous model treated the annex as one solid block at an estimated 16 feet above the low bank corner. The public strip now follows the 14-foot circular terrace height measured above the inland approach grade. The shops sit on this level. The street side keeps three lower entrances. The model confines both transitions to the annex footprint, with a 22 m western incline and two flights of twelve steps at the bridge end. These are reconstructed connections. The printed plan suggests a longer elevated route from the circular terrace to the bridge. The exact grades of the original approaches and bridge remain unresolved. The existing bridge and the shore path keep their prior elevations.

## Checks

Run `node tools/test_hall_of_science_1933.mjs` from `chicago/4d`. In both detail settings the test checks all 27 new walking surfaces against the visible mesh and walks from end to end in both directions. The old circular stair tests and bridge crossings remain in place.
