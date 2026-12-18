# Five exhibition buildings and the Wooded Island banks

These are comparison views for the July 1, 1893 reconstruction. Bearings run clockwise from north. Heights in the last column are the flight settings in the app. The first five views start on foot and also serve as sightline tests. The registered historical cameras keep their original positions.

| View | East (m) | North (m) | Bearing | Pitch | Camera |
| --- | ---: | ---: | ---: | ---: | --- |
| Cold Storage north wall | 4246 | −12036 | 180° | 30° | Walk |
| Forestry veranda | 5529.15 | −12282.95 | 142° | 14° | Walk |
| Dairy long arcade | 5447.4 | −12334.4 | 48.6° | 14° | Walk |
| Anthropology upper windows | 5468 | −12352 | 140° | 22° | Walk |
| Government west portal | 4665 | −11234.5 | 67.8° | 19° | Walk |
| Willow bank toward the Hō-ō-den | 4443 | −11155 | 117° | −20° | Fly 1.2 m |
| Forestry gable | 5530.39 | −12284.52 | 142° | 11° | Fly 7.25 m |
| Dairy café corner | 5430.8 | −12305 | 93° | 11° | Walk |
| Government short elevation | 4695.64 | −11122.6 | 148° | 19° | Fly 1 m |
| Anthropology corner | 5441 | −12377 | 120° | 18° | Walk |

## Cold Storage House

The [short wall](https://chicagology.com/wp-content/themes/revolution-20/columbian/coldstoragefire4.jpg) shows horizontal joints beside the doors and dark grilles in the ovals. The [near corner](https://chicagology.com/wp-content/themes/revolution-20/columbian/coldstoragefire2.jpg) shows a projecting hood over three recessed lights between two pale blind arches. Both photographs date from July 10. Only standing masonry and openings inform the intact July 1 building. The diagonal grille pattern, three joint heights, pier and hood profiles, recess depths, finishes and repetition around the unseen faces are estimates.

## Forestry Building

The [end photograph reproduced by Chicagology](https://chicagology.com/wp-content/themes/revolution-20/columbian/forestrybldg.jpg) shows pale spokes over the veranda, three framed screens and a timber truss under the crest. The [colored plate from Picturesque World’s Fair](https://chicagology.com/wp-content/themes/revolution-20/columbian/forestrybuildingcolor.jpg) resolves two lights per screen, vertical strips in the gable and a double diamond beneath the mast. The plate was published in 1894. Neither image fixes the exact July 1 appearance. The strip count, framing depths, diamond pattern, colors and repetition on the opposite end are estimates.

## Dairy Building

[Charles Dudley Arnold’s 1893 photograph, view 58](https://commons.wikimedia.org/wiki/File:World_Columbian_Exposition_1893_Views_by_CD_Arnold_0058.jpg) shows pale, closely spaced café rails, angled shoulders at the gallery openings, dark reveals beside the upper sashes and a short angled branch on each of four drainpipes at the short end. The model sets the glazing back about 15 cm and estimates 30 uprights per opening in Full, simplified to 16 in Light. The depth, profiles, spacing, finishes and continuation of the sash recesses around the unseen side are inferred.

## Anthropological Building

[Exterior photograph 2160](https://commons.wikimedia.org/wiki/File:S03_06_01_016_image_2160.jpg) shows a dark band behind the tilted upper sashes, paired lights above the doors, projecting pale sills and daylight between the iron arms supporting the bare staffs. Both detail levels show the glazed vents hinged at the top, with the dark opening behind each one. Full also shows the underside of each sill and the bars beneath the tilted glass. The two opening angles, frame dimensions, finishes and repetitions around the unseen walls are estimates. The photo cannot tell us which vents were open on July 1.

## United States Government Building

The [Brooklyn Museum oblique photograph](https://commons.wikimedia.org/wiki/File:ColumbianExpositionGovernmentBuilding~3.jpg) shows a recessed arch over the central door, a projecting horizontal ledge, two curved scrolls below the eagle and four small cupolas on square bases above round windows. The [Werner lagoon view](https://commons.wikimedia.org/wiki/File:The_United_States_Government_Building_%283573566878%29.jpg) distinguishes this shorter elevation from the taller west portal. The model repeats the north composition at the south end. The return depth, hidden side, rib count, relief profiles, eagle shape and colors remain estimates.

## Wooded Island lagoon edge

In [Official Views, plate 57](https://www.gutenberg.org/files/22847/22847-h/images/057.jpg), immediately left of the launch, pale tips rise from darker clumps that lean out over the lagoon. Uneven groups of narrow blades break the waterline. The model keeps the mapped willow and rush positions, mixing upright shoots with low, arching ones. Narrow leaves alternate along each twig. Some outer rush blades bend over near their tips. The photograph does not resolve individual species. The choice of willows and rushes follows the [shoreline study](WOODED-ISLAND-PLANTING.md). Leaf shape, green and straw tones, density and the precise July 1 growth are estimates.

## Checks from the public walks

From `chicago/4d`, run `node tools/test_fair_approaches_1893.mjs` after compiling the photograph index. Each position must be dry, the walker must stay in place after collision resolution, and the center of the view must select the expected exhibit. The tests run in Full and Light.

Run `node tools/test_cold_views_1893.mjs` for the relative depth of hoods, window openings and piers on eight corner faces. Run `node tools/test_forestry_views_1893.mjs` for the framing on both ends and the return walk around the veranda. Run `node tools/test_wooded_island_1893.mjs` for path clearance, rooted plantings and the return to the same shoreline after moving out of range.
