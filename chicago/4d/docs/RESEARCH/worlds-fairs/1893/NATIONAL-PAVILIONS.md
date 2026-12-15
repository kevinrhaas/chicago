# The international pavilions in Jackson Park

Follow the walk between the lake and North Pond. A good place to start is [Spain and Germany in plate 72](https://www.gutenberg.org/files/22847/22847-h/images/072.jpg). The buildings show above and between the trees. Compare the low, battlemented roof on the left with the lantern and gables on the right. In the app, open **Go to → Photos → Germany Pavilion**. Swing left and walk toward the two entrances to Spain.

For the aerial comparison, fly 42 m above the ground, 130 m southwest of Germany along the 039° axis. Face 039° and look down 12°. Then descend and check each flight from the path. The short gable ends on simpler neighboring roofs are visible from both directions.

## Where to look

* [Germany](GERMANY.md) and [Spain](SPAIN.md) share the lakeside approach. The [Spain camera study](spain-camera.json) records the fitted landmarks for Buel’s separate view.
* [Haiti, India and Ceylon](HAITI-INDIA-CEYLON.md) show three different ways of sheltering an entrance. Plate 81 places the Indian pavilion’s name beneath a scalloped arch. The domed building on page 139 of Flinn is Guatemala.
* [Victoria House, Canada and New South Wales](VICTORIA-HOUSE.md) have very different porches. Look for the terrace wrapping around Canada.
* [Sweden, Norway, France and Turkey](EUROPE.md) include Sweden’s high steps and Norway’s timber roof.
* [The Americas](AMERICAS.md) covers Brazil, Guatemala, Costa Rica, Colombia and Venezuela. Four nearby marks by the Nicaragua label are treated as tentative structures. Their affiliation remains uncertain.
* [The promenade](PROMENADE.md) connects the approaches. The trees, lamps and benches express the spacing seen in photographs. Individual placements are reconstructed.

These are exterior studies. The Union News plan sets the ground outlines. Period photographs, drawings and guide descriptions support the distinguishing features of sixteen pavilions. Colors, partly hidden walls, fine ornament and many vertical dimensions remain estimates. The existing models of Japan and Germany are separate studies.

## Ten photographs in Inspect

C. D. Arnold and H. D. Higinbotham, *Official Views of the World’s Columbian Exposition* (1893), via Project Gutenberg. Each row links to a display copy and the original publication. The walking positions give east and north in scene meters, then bearing and upward pitch. They are estimates checked at eye level. Each shared view appears only once in **Go to → Photos**. The [source records](../../../../data/traces/fairgrounds/1893/photos.json) include checksums and rights.

| Plate | Walking position or reason for gallery display | Publication |
| --- | --- | --- |
| [71 · Victoria House](https://kevinrhaas.github.io/chicago-images/fair-1893/files/official-views-1893-71.jpg) | 4932.72, -10952.69 · 69.00° · +8° | [Source](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_71) |
| [72 · Spain and Germany](https://kevinrhaas.github.io/chicago-images/fair-1893/files/official-views-1893-72.jpg) | 4926.34, -10839.90 · 273.10° · +10.7° | [Source](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_72) |
| [73 · The French pavilion](https://kevinrhaas.github.io/chicago-images/fair-1893/files/official-views-1893-73.jpg) | The exact camera angle along this façade is uncertain. | [Source](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_73) |
| [74 · Brazil from the water](https://kevinrhaas.github.io/chicago-images/fair-1893/files/official-views-1893-74.jpg) | The photograph looks across the pond. | [Source](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_74) |
| [75 · Sweden, Haiti and New South Wales](https://kevinrhaas.github.io/chicago-images/fair-1893/files/official-views-1893-75.jpg) | The precise line of sight down the avenue is uncertain. | [Source](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_75) |
| [76 · Venezuela among the trees](https://kevinrhaas.github.io/chicago-images/fair-1893/files/official-views-1893-76.jpg) | 4642.16, -10968.72 · 8.00° · +8° | [Source](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_76) |
| [77 · The Turkish pavilion](https://kevinrhaas.github.io/chicago-images/fair-1893/files/official-views-1893-77.jpg) | 4604.01, -10960.84 · 15.00° · +8° | [Source](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_77) |
| [78 · Guatemala across North Pond](https://kevinrhaas.github.io/chicago-images/fair-1893/files/official-views-1893-78.jpg) | The photograph looks across the pond. | [Source](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_78) |
| [79 · The Ceylon building](https://kevinrhaas.github.io/chicago-images/fair-1893/files/official-views-1893-79.jpg) | 4717.43, -10711.31 · 71.00° · +8° | [Source](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_79) |
| [81 · The Indian pavilion](https://kevinrhaas.github.io/chicago-images/fair-1893/files/official-views-1893-81.jpg) | 4759.41, -10922.12 · 339.77° · +8° | [Source](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_81) |

## Verification and further research

Run `python3 tools/compile_pictures.py`, then `node tools/test_fair_districts.mjs` from `chicago/4d`. The district test checks the photographs, walking positions, roof selection, tread surfaces and ascent and descent in both detail levels. For the joins around Spain’s courtyard, run `node tools/test_spain_pavilion.mjs`. Keep the north walk and Court of Honor tests in the loop when adjusting the shore.

Next, compare the hidden sides against additional stereographs. Check the precise extent of the French colonnade and identify the four unlettered marks near Nicaragua before assigning named exhibits to them. Seek survey controls for the pond views before offering a walking position there.
