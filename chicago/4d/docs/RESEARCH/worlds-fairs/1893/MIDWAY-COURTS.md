# The 1893 Midway from Old Vienna to Libbey Glass Works

These views follow the public walks on July 1, 1893. The photographs show the fair during its season. The color of the flowers, painted finishes and other details may have differed on that day. Bearings run clockwise from north. Positive pitch looks up. The historical photograph positions remain unchanged.

| View | East (m) | North (m) | Bearing | Pitch |
| --- | ---: | ---: | ---: | ---: |
| Old Vienna east court | 3021.89 | −11148.79 | 89.61° | 16° |
| Furniture shop | 3026.39 | −11148.76 | 89.61° | 15° |
| Street in Cairo screens | 3296.1 | −11042.5 | 180° | 24° |
| Turkish Village entrance | 3484.72 | −11115.8 | 180° | 13° |
| Java gate | 3700.27 | −11090.51 | 329.41° | 14.46° |
| Java gate from the south | 3693.2 | −11096 | 0° | 26° |
| Irish Village gateway | 3825.85 | −11096 | 0° | 10° |
| Irish garden | 3826 | −11067 | 58° | −7° |
| Libbey Glass Works | 3881.5 | −11098 | 0° | 16° |
| East tower | 3896.75 | −11088 | 319° | 42° |

## Old Vienna, East Court

The shop immediately right of the onion turret in [Official Views, plate 109](https://www.gutenberg.org/files/22847/22847-h/images/109.jpg) has a curved gable, a hood over a high opening, an open casement and an oval sign above the arched display window. The model follows the photograph's three lines of lettering, “THONETS / BENT-WOOD / FURNITURE”, with curved text, a bevelled rim and simplified painted foliage. The paired stacks rise behind the gable. The shop's 3.3 m width, exact position within the [Austrian Village](https://commons.wikimedia.org/wiki/File:Midway_Plaisance_Map_%28detailed%29_%28Austrian_Village%29.jpg), unseen roof depths, colours and lettering style are estimates. The photograph does not establish the precise appearance on July 1.

## Street in Cairo

Look above the striped Raphael & Benyakar shades. The [parade slide attributed to C. D. Arnold](https://commons.wikimedia.org/wiki/File:Parade_down_Cairo_street_%28lantern_slide_scan%29.jpg) shows a broad projecting bay above No. 51 with divided shutters, paired square lights and pierced trim under the eaves. The [procession photograph](https://chicagology.com/wp-content/themes/revolution-20/columbian2/picturesquechicagostreetofcairo.jpg) shows the broad curved support and the separate curved brackets under a narrower bay in profile. Both tiers retain these profiles. Full adds shutter slats, square panes and hanging trim. Dimensions, colors, placement along the south row, repetition elsewhere and the precise July 1 arrangement are estimates.

## Turkish Village entrance

[Picturesque World’s Fair, plate 171](https://worldsfairchicago1893.com/2025/01/20/171-picturesque-worlds-fair-the-turkish-village/) shows the crescent and smaller “OF” on the Street of Constantinople board, a low railing and diagonal braces against the striped blind, shallow arches over the upper windows and globes beneath broad lamp caps. The model estimates the colors, sash depth and lamp positions, keeping the lamps clear of the lettering. The treatment inside the passage is inferred. The photograph documents the fair season without establishing the exact appearance on July 1.

## Java Village gate

The [1893 Java Village entrance photograph](https://commons.wikimedia.org/wiki/File:Entrance_to_the_Java_Village,_looking_southeast_on_the_Midway_Plaisance.jpg) shows paired inward-pointing arrow ornaments framed by scrolls, lobed panels running around the tapered posts, rings below the finials and an uneven wreath above the central rosette. The tall lamp on the right has a pear-shaped globe between bowed supports. Full and Light carry this ornament and the triangular net above both entrances. Only Full repeats the panels around the sides of the towers. The scroll profiles, number of knots, wreath foliage, finishes and colors are estimates. The [entrance study](MIDWAY-ENTRANCES.md#java-village-and-south-sea-exhibits) explains why the gate follows the map despite the photograph’s conflicting compass caption.

## Donegal garden, Irish Village

[Cameron, page 652](https://archive.org/details/worldsfairbeingp00will/page/652/mode/1up) describes Mrs. Hart’s garden between the cottages. [Shepp’s photograph, page 489](https://archive.org/details/sheppsworldsfair00shep_0/page/489/mode/1up) shows a low edge against the pale walk, with an open view of the thatched cottage and its welcome sign. [Laird and Lee, leaf 188](https://archive.org/details/glimpsesofworldsf00lair/page/n188/mode/1up) shows taller growth at the gateway. Neither photograph resolves the garden plan. The low lawn, sloping curb, two borders of folded leaves and grouped summer flowers are interpretations. Species, flower colors, exact layout and the stage of flowering on July 1 remain uncertain.

## Libbey Glass Works

[The Field Museum front view](https://www.flickr.com/photos/field_museum_library/3572762887/) shows three dark arches above each projecting balcony, with two rows of small square openings across its face. [Conkey’s southeast view](https://commons.wikimedia.org/wiki/File:Libbey_Glass_Factory_Exhibit_mv2.webp) shows the arcade returning around the corner, four brackets beneath the balcony and carved bands beside the arches. Both detail levels recess the openings and give the arches depth on the four outward faces. The eleven openings per row, depth of the vaults, leaf pattern, colors and treatment of the unseen west return are estimates.

## Checking the walk

From `chicago/4d`, run `python3 tools/compile_pictures.py` and then `node tools/test_fair_approaches_1893.mjs`. Each viewpoint must be on dry ground, remain accessible after collision resolution and select the intended exhibit in Full and Light.

Run `node tools/test_irish_midway_1893.mjs` to check both planting borders and the open lawn. Run `node tools/test_turkish_midway_1893.mjs` and `node tools/test_cairo_detail_1893.mjs` to check the projection of the shop details and upper windows.
