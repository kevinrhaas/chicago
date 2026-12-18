# State houses and summer planting at the 1893 fair

These walking views check details visible on the approaches to the buildings. Bearings run clockwise from north. A positive pitch looks up. The photographs show the fair season and leave the exact state of the plantings on July 1 uncertain. The comparison positions below leave the historical photograph registrations unchanged.

| View | East (m) | North (m) | Bearing | Pitch |
| --- | ---: | ---: | ---: | ---: |
| New York loggia | 4530.68 | −10609 | 359.6° | 17° |
| New York west wing | 4514.6 | −10589 | 0° | 28° |
| Planting by New York | 4527.98 | −10592.2 | 0° | −12° |
| Washington arches | 4294 | −10680 | 264° | 15° |
| Washington lookout | 4298 | −10665 | 246° | 32° |
| Michigan from California walk | 4288.5 | −10769 | 35° | 22° |
| Michigan tower | 4290.6 | −10740.92 | 90° | 37° |
| Ohio veranda | 4374.8 | −10763.7 | 289.46° | 13° |
| Ohio monument | 4380.42 | −10755.53 | 259° | 12° |
| Iowa shelter | 4689 | −10507 | 325° | 20° |
| Iowa entrance | 4684 | −10512 | 350° | 16° |
| Shrubs south of Ohio | 4371.6 | −10804 | 333° | −9° |

## New York

[Arnold and Higinbotham, plate 64](https://www.gutenberg.org/files/22847/22847-h/images/064.jpg) shows two projecting balconies beneath each pair of outer pediments, brackets under the lower window hoods and round potted trees beside the lions. The standing figure in the left shell niche is visible above the rail. Only the upper part of the opposite niche can be read above a tree, so it remains empty in the model. The paired swags hang between the striped attic openings. The figure’s pose, balcony depth, plant species, colors and exact July 1 arrangement are estimates.

## Washington Building

[Shepp’s east view, page 437](https://archive.org/download/sheppsworldsfair00shep_0/page/437.jpg), also printed in [Werner, page 253](https://archive.org/details/aas8217.0001.001.umich.edu/page/253/mode/1up), shows striped arch stones, a low window among the logs, four narrow timber panels across the lookout and paired vents above the south balcony. The depth of the arch openings, hidden tower faces and colors are estimates. [Shepp, page 436](https://archive.org/download/sheppsworldsfair00shep_0/page/436.jpg) gives both 175 and 215 feet. The mast follows the 215-foot measurement in the passage that also specifies its diameter. The flag hangs 13 cm below the tip, with the brass finial above it in Full.

## Michigan Building

[Shepp, page 397](https://archive.org/download/sheppsworldsfair00shep_0/page/397.jpg) shows a pale Michigan inscription on a dark board, canted tower bays, garlands, curved supports and a square lattice around the lookout. Pairs and groups of four windows face the drive below steep dormers. The lower veranda opens between posts with clipped corners. [Cameron, page 509](https://archive.org/details/worldsfairbeingp00will/page/509/mode/1up) describes a twelve-foot veranda all around. The projection of the bays, garland curves, roof pitches, letterforms, colors and repetition of detail on unseen faces remain estimates.

## Ohio Building and Cornelia monument

[Shepp’s photograph, page 415](https://archive.org/download/sheppsworldsfair00shep_0/page/415.jpg) shows paired shafts on raised bases, urns along the curved roof rail, a fanlight below the Ohio pediment and a broad divided window beneath a row of shorter openings. The bronze men around the shaft wear long coats. Some have broad hat brims. Cornelia holds one arm higher than the other. The model repeats three poses on the far side. The exact poses, unseen windows, sash and door depths, finishes and exact date of this view remain uncertain.

## Iowa and the Jackson Park Shelter

[Shepp, page 383](https://archive.org/download/sheppsworldsfair00shep_0/page/383.jpg) shows a short pale railing inside each round-headed opening, blocky piers with broad feet, groups of three windows and small brackets beneath the eaves. [Cameron, page 505](https://archive.org/details/worldsfairbeingp00will/page/505/mode/1up) identifies the older granite shelter at the east end of the Iowa Building. Both views of the model keep the passage open below the glazed turrets. The depths, colors, bay spacing and repetition at the far corner are estimates. Light uses fewer piers and arches.

## State house urns and the north lagoon

[Official Views, plate 15](https://www.gutenberg.org/files/22847/22847-h/images/015.jpg) shows pointed fans rising above the dark pots along the basin. The modeled urns now have a taller center and broad folded blades that bow over their rims. [New York, plate 64](https://www.gutenberg.org/files/22847/22847-h/images/064.jpg) shows clipped plants by the stairs but leaves the contents of the foreground urn uncertain. [Mines, plate 34](https://www.gutenberg.org/files/22847/22847-h/images/034.jpg) and [Wooded Island, plate 57](https://www.gutenberg.org/files/22847/22847-h/images/057.jpg) show low dark banks with sprays projecting into the light. The shrubs and hedges carry leaves in alternating groups on bent shoots. Species, colors, placement and the use of the basin planting style at the state houses are estimates for July 1.

## Checking the approaches

Run these commands from `chicago/4d`. Both detail modes must keep the visitor on dry ground at the building viewpoints and allow the visitor to select the correct building.

```sh
python3 tools/compile_pictures.py
node tools/test_fair_approaches_1893.mjs
node tools/test_first_states_1893.mjs
node tools/test_state_pavilions_1893.mjs
node tools/test_state_houses_three_1893.mjs
node tools/test_state_houses_six_1893.mjs
```

The geometry tests look through the balustrades and into the niches in New York, compare the depth of the Michigan tower bay with its wall, and check the sash and door recesses behind the Ohio portico. Washington’s pole and the top edge of its flag are checked independently.
