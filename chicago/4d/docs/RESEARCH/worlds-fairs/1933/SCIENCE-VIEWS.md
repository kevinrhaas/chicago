# Hall of Science from the north landing and the court

The [Hall study](HALL-OF-SCIENCE.md) describes the mapped wings, the twelve entrance fins and the approach steps. These views examine what a visitor can see between the fins and under the court canopies on July 1, 1933.

## Red balconies above the north doors

In [UIC 1131, March 14, 1932](https://collections.carli.illinois.edu/digital/collection/uic_cop/id/1131), look between the fins at the foot of the dark recesses. In the 714 × 557 study image a solid band above the glazing begins near y 362 and ends near y 374. A narrow row of uprights runs along its upper edge. The doors below it extend to about y 393. This early photograph supports the position and relative height of the band. It predates the finished paint.

The [Official View Book, scan 19](https://archive.org/details/officialviewbook00cent/page/n19/mode/1up) shows red balcony fronts over the doors. In the 860 × 642 color illustration, six pale slots can be distinguished near x 665–696, y 389–395. The model repeats that arrangement through all eleven bays. Their exact spacing, the return depth, the hidden ends and the paint shades are estimates. The balcony face begins 2.84 m above the deck and projects 0.92 m. The rail rises to 4.57 m. Gaps between the uprights show the dark blue wall. The balconies stay closed.

The [Official Guide, p. 22](https://archive.org/details/officialguideboo00centu/page/n29/mode/1up) and [Kaufmann & Fabry, UIC 50](https://collections.carli.illinois.edu/digital/collection/uic_cop/id/50) show the horizontal bars beside the fin shoulders and stepped joints turning at the towers. UIC dates the latter print to 1933–1934. It shows the same approach as the guide. The lateral projections and the continuation of the joint pattern around the concealed sides are inferred. The blue and white color scheme follows the [guide, p. 197](https://archive.org/details/officialguideboo00centu/page/n210/mode/1up). The red accents follow the illustration. Their exact appearance on July 1 remains uncertain.

## Five tiers behind the rostrum

The [guide photograph on p. 21](https://archive.org/details/officialguideboo00centu/page/n28/mode/1up) shows the ornament next to the carillon. In the 1444 × 2200 scan, compare the panel around x 870–912 and y 897–1126. Each of the five stacked forks has two long uprights joined at the foot. A short inner branch ends below the branch on the right. Full gives the uprights projecting sides and darker returns. Light carries the outline of both branches. The relief depth of 0.155 m is an estimate. The reconstruction keeps the mapped roof setback between the third and fourth tiers.

The photograph also shows groups of glass doors under long, pale hoods. Both settings give the four door banks deep jambs. Full adds a low sill, raised framing between pairs and a projecting transom. The exact subdivision of the dark glass, hardware and depth behind the hoods are inferred. The closed doors and the passage through the hall remain as described in the Hall study.

## Walking checks

| Stand | East (m) | North (m) | Bearing | Pitch up |
| --- | ---: | ---: | ---: | ---: |
| Upper landing, looking across the open well | 1974.6 | −2918 | 216° | 9° |
| Court lawn facing the carillon and door banks | 2003 | −3060 | 255° | 12° |

Run `node tools/test_science_court_views_1933.mjs` for both detail settings. Rays check all 66 balcony slots, the recessed doors, the underside of each balcony, the five tiers and the four door banks. The test also samples the coping at both ends and the middle of every segment of the well. Adjacent segments now share mitered edges, eliminating the overlapping end caps. The approach, steps, walking barriers and terrain heights remain unchanged.
