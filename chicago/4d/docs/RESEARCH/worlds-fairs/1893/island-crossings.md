# Wooded Island and the north lagoon, July 1893

The nine crossings follow breaks between opposing walks on the [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg). The plan locates a chain of islands. At Hunters’ Camp two shorter spans meet a path on dry land. Visitors can branch off to the Australian Squatters’ Hut. At the northern end the landing beside the booth feeds paths on both sides of the Ho-o-den. The Japanese Tea Garden near North Pond is a separate exhibit.

| Connection | Evidence and reconstruction |
| --- | --- |
| Illinois crescent to North Pond | The map supplies the crossing. The lattice follows nearby photographs. Placement of lamps here is an estimate. |
| Woman’s Building to Café de la Marine | Official Views [46](https://www.gutenberg.org/files/22847/22847-h/images/046.jpg) and [48](https://www.gutenberg.org/files/22847/22847-h/images/048.jpg) show both sides of the approach, including the arch, crossed braces, rusticated masonry, slender posts and horizontal rails. |
| Northern island landing to Fisheries | The path crosses toward the west round pavilion. The type of span is inferred. |
| Sixtieth Street to Wooded Island | Plate [44](https://www.gutenberg.org/files/22847/22847-h/images/044.jpg), looking south, shows a flight between two pale antlered statues. The nearer head turns toward the camera. The ribs, tread count, plinths and animals are modelled from this view. |
| Sixty-second Street to the Rose Garden | The map shows the link. The timber treatment is conjectural. |
| Wooded Island to Hunters’ Camp and onward to Mines and Electricity | Both spans use inferred timber forms. The mapped hut and the landing positions constrain the bend on the smaller island. |
| Fisheries to the Government Building, two crossings | Plate [53](https://www.gutenberg.org/files/22847/22847-h/images/053.jpg) shows the low open lattice arch in front of Fisheries. The west approach shifts around the pavilion to a dry landing at the promenade. |

Official Views [54](https://www.gutenberg.org/files/22847/22847-h/images/054.jpg), [55](https://www.gutenberg.org/files/22847/22847-h/images/055.jpg) and [57](https://www.gutenberg.org/files/22847/22847-h/images/057.jpg) show the roofs among trees, the benches and lights near the entrance, and lower vegetation along the shore. The three benches face the east walk. Low posts and planting frame that path. [Flinn’s Official Guide, pp. 81–82](https://archive.org/details/officialguidetow00flin/page/81/mode/1up) describes the island as a horticultural exhibit. Its schedule includes tea roses in July. Page 38 describes animal sculpture throughout the grounds, including pieces on bridges. Identification of the particular castings and individual sculptors remains uncertain.

## Comparing the iron bridges

Look along the handrail from the café end in [plate 48](https://www.gutenberg.org/files/22847/22847-h/images/048.jpg). Two dark pipes pass through pale uprights that widen at their feet. At the end of the arch, the blocks on the corner project beyond the bank wall and the long coping follows the incline. The reconstruction keeps those shapes in both detail settings. Full adds the narrow zigzag above the main diagonals and the horizontal joints on the bank. The deck reads as a relatively even tone in the photograph. Its individual boards and colours are estimates.

Compare the skyline across the span with [plates 44](https://www.gutenberg.org/files/22847/22847-h/images/044.jpg) and [53](https://www.gutenberg.org/files/22847/22847-h/images/053.jpg). The model leaves the tops of the rails clear of tall lamp standards at the café, the stag stair and the Fisheries entrance. Standards on the shore in these views do not establish fixtures on the bridge itself. The Illinois, Wooded Island to Fisheries and west Fisheries crossings retain conjectural lamps.

Viewed from low on the bank, the braces remain visible at the crown of the arch. The bottom rib now falls about 1.2 m below the deck there. That depth keeps a band of daylight between the two main girders, as in the photographs. It is an estimate, as are the number and spacing of the braces. The crossing check casts upward from the lagoon at both ribs to test the visible depth and the opening above water. It makes no claim about which boats passed under a particular span.

## Accuracy and testing

The [registration](terrain/field-notes.json) has 7.31 m RMS error at the Union News controls. Thresholds, widths and elevations fit the reconstructed walks, buildings and terrain. The two numbers in each span’s `banks` array measure metres from the first threshold to the water mask intersections along its centre line. They control the model’s abutments. Deck colours, materials, lamp spacing and structural details are estimates.

Run `node tools/test_island_walk_1893.mjs` with the compiled 1893 context. One continuous route connects the Illinois east walk, Marine Café terrace, Fisheries, federal shore, Japanese stair, both western crossings, Rose Garden and Hunters’ Camp. It traverses all nine spans in Full and Light, visits both entrance landings and checks wet positions against actual deck heights. The companion `node tools/test_fair_crossings_1893.mjs` checks individual bridges in both directions and samples the visible surfaces and side rails.
