# Café de la Marine and the Fisheries landing

From the Fifty-ninth Street entrance boulevard, cross the bridge toward Fisheries. Stay on the West Fisheries approach for the café stairs or turn toward the low green canopy and follow the planked slope to the float. The two public routes meet on the bank. The float stops short of the boat and the café stair ends at the doors.

## Photograph comparison

[Union News, mark c](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) and [Flinn, p. 20](https://archive.org/details/officialguidetow00flin/page/20/mode/2up) place the restaurant northwest of Fisheries. [Flinn, p. 76](https://archive.org/details/officialguidetow00flin/page/76/mode/2up) describes the fish dinners. [Official Views, plate 46](https://www.gutenberg.org/files/22847/22847-h/images/046.jpg) looks east from the Woman's Building. [Plate 48](https://www.gutenberg.org/files/22847/22847-h/images/048.jpg) looks back west from the café. They locate the bridge and the planted margin relative to the restaurant.

[Plate 52](https://www.gutenberg.org/files/22847/22847-h/images/052.jpg) supplies the main elevation. At a display width of 760 pixels, the largest finial stands about 345 pixels above the terrace. The visible building spans roughly 450 pixels, including the receding side. Perspective and partial screening make this a silhouette check only.

| Feature in plate 52 | Interpretation in the scene |
| --- | --- |
| Tall steep roofs, small high windows and dark brackets | The existing 38.1 × 21.87 m outline supports a 25.5 m height estimate. Four pyramids rise above corbelled square stages, with a lower peak and flag between them. Three of the large pyramids read clearly in the photograph. The hidden arrangement follows the visible pair. |
| Lower conical roofs above alternating pale and dark panels | Six round bays with roughly 19.6 m finials. Rear placements are estimates. |
| Two open gallery levels, diagonal bracing, extended shades and a small pointed tent | Dining tables sit behind the posts. A central two-step entrance leads to recessed doors. The furniture, striped canvas pattern, door widths and colors are interpretations. |
| Open foreground framed by trees, small rounded shrubs and reeds at the water | Four broadleaf trees, six shrubs and a broken strip of reeds follow the present bank and leave the bridge and promenade clear. The photograph supplies neither species nor individual planting coordinates. |

## Water transport on July 1, 1893

[Flinn, pp. 20–21](https://archive.org/details/officialguidetow00flin/page/20/mode/2up) gives a fare from Fisheries to Agriculture and describes the internal boat circuit. [Page 169](https://archive.org/details/officialguidetow00flin/page/169/mode/2up) lists 40 local and 20 express electric boats and describes ornamental landings near major buildings. [Higinbotham, p. 313](https://archive.org/details/reportofpresiden00worluoft/page/313/mode/1up) confirms separate landing arrangements for gondolas and battery launches and limits the latter to inland water.

The gondola follows the high ends and short covered compartment in plate 52. [Plate 67](https://www.gutenberg.org/files/22847/22847-h/images/067.jpg) provides a visual comparison for long, low passenger boats with continuous awnings. The model uses a 10.8 m gondola and a 14.8 m launch. Their sizes, exact positions, the landing site, text on the canopy, mooring lines and float dimensions are estimates. The documents establish fair-season service. They give no boat positions or departures at this particular spot on July 1.

The launch lies alongside a 3 × 14 m float. Its 14 m approach descends 0.935 m. The gondola sits farther offshore. Local glints and broken dark bands move on the surface around the stationary hulls. The existing water renderer handles reflections. There is no underway wake, boarding service or timetable simulation.

## Verification

Run `node tools/test_marine_cafe_1893.mjs` for both detail levels. It checks the roof heights and pitch, clear view of the doors, walking routes across the approach and landing, visible planks against the walking surface, dry planting sites, boat shelters and movement of the ripples over water. After `python3 tools/compile_pictures.py`, run `node tools/test_fair_districts.mjs` for the shared exterior stair and photograph checks.
