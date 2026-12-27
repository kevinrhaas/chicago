# Turkish Village, Persian Palace and Bernese Alps panorama, 1893

The three exteriors use six existing polygons from the Union News plan reconstruction (`union_news_jackson_park_1893`). These locate the concessions. The photographs show fair-season appearances without fixing conditions on July 1. The building heights, hidden elevations, colors, lettering and flags are estimates. The models use geometry and the shared wind system with no imported image pixels.

## Turkish Village · midway_20

[Flinn’s Official Guide (1893), pp. 23–24](https://archive.org/details/officialguidetow00flin/page/23/mode/2up) distinguishes the free bazaar from the paid Persian tent within this village and the separate Persian Palace across the Midway. It excludes visitors from the mosque. The Ottoman pavilion in Jackson Park is a fourth, separate site. [Rand McNally’s Handy Guide (copyright 1892), pp. 197–199](https://archive.org/details/randmcnallycosha00chic/page/198/mode/2up) describes a street, a square and the minaret used for the daily call to prayer.

[Picturesque World’s Fair, plate 171](https://worldsfairchicago1893.com/2025/01/20/171-picturesque-worlds-fair-the-turkish-village/) guided the paired “Street of Constantinople” and “Turkish Village” boards, smaller “Entrance Free” notices, lamps, striped shades, projecting screened bay, parapet and banded arch to the east. [Official Views, plate 102](https://www.gutenberg.org/files/22847/22847-h/images/102.jpg) informed the textile counters and the “Constantinople” shop detail. The repeating shopfronts, tower position, domes, plain western passage and internal layout are inferred. The passages lead through the frontage to outdoor space.

Plate 102 shows an open counter with rugs hanging over its front, tied-back textiles at either side, a fringe below a row of round ornaments and narrow glazed lights below the shop board. One stall near the end of the main passage uses this arrangement. The [plate 102 comparison](TURKISH-COUNTER.md) records the visible parts of both sign lines, three low tables and the shelf behind the counter. The fabrics obscure parts of the display supports. The shop location, depth, stock and fabric patterns are conjectural. The two court rows repeat a simpler version of the display with hanging wares set back behind the counters. The light valances below the entrance boards in plate 171 project over four recessed windows. Their number, projection and pale alternating fabric are estimates. Visitors can see into the displays from the street and court. The counters and booth sills remain closed to walking.

## Persian Palace · midway_39

[Underwood & Underwood stereograph of the 1893 fair, Library of Congress, digitally edited reproduction](https://worldsfairchicago1893.com/2025/02/22/nothing-to-be-ashamed-of-on-the-midway-plaisance/) shows four window bays to the left and five to the right, circular lights beneath upper arches, a large spoke window, domed center, painted spiral shafts, galleries and onion caps. The model retains selected legible words from the palace and theatre boards with a simplified lion and sun. The small advertising copy and script are incomplete. The public recess ends at closed doors.

## Panorama of the Bernese Alps · midway_22

Flinn lists this panorama between the Turkish Village and the natatorium. Rand McNally places it immediately west of the natatorium. This supports identifying the distant cylinder in plate 171 with the nearby plan circle. The pilasters, upper band of windows, broad conical roof, lantern and mast follow its silhouette. The base is obscured and the double doors are conjectural.

## Checking the entrances

Run `node tools/test_turkish_midway_1893.mjs` from the 4D root. This isolated test uses the registered footprints, actual furnishings and walker on a flat 1.718 m datum. Both tiers check for degenerate triangles, vertices outside the registered site, invalid flag attachments, consistent collision walls and four unobstructed return walks. Horizontal picks check the counter and hanging wares in all 23 sales bays, four entrance windows and the plate 102 transom and ornaments. For the shop comparison, look south from east 3485.2, north −11151.65. Coordinates are local metres.

| Passage | East | Start north | Turn north |
| --- | ---: | ---: | ---: |
| Turkish east arch | 3498.72 | -11121.55 | -11154.72 |
| Main bazaar | 3484.72 | -11116.00 | -11151.42 |
| Beside mosque | 3453.75 | -11121.55 | -11144.47 |
| Persian recess | 3281.91 | -11103.00 | -11096.26 |
