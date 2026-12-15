# The lake avenue at Germany and Spain, July 1893

[Official Views, plate 72](https://www.gutenberg.org/files/22847/22847-h/images/072.jpg) shows Spain to the left of Germany. The clock tower rises above a band of mature crowns. Individual trunks stand in small groups around the entrances. At the foot of the trees, a pale curb runs behind slatted benches. In the foreground, a second bench turns towards those seats, beside a tall single lamp with a spread base and a broad cap.

[Union News, 1893](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) marks Germany as lot C and Spain as R. On the 5,949 × 4,338 scan, read the short link from the end of C at about (4156, 1045) towards (4167, 1035). The lot boundaries beside both buildings leave a wide strip between the buildings and the lake. The existing 11 m Lakeshore promenade remains open throughout. The new granular shoulder extends it towards the pavilions. Thin strips of paving support the lamp and bench rows on opposite sides.

## What changed

* The north planting register adds 23 deciduous trees, 29 benches and 10 tall lamps. Three previously estimated trees beside Spain were moved and resized. Six further moves clear steps or views, including a tree near Brazil, lamps by Haiti and Sweden, and two trees and a flag near Canada.
* The canopy leaves openings at the east end of Germany, the three German arches and both Spanish approaches. One tree at east 4,863.75 m, north −10,835.31 m was reduced to 12.1 m to preserve the central sightline over its crown. The adjacent taller crowns still frame the gables. The source does not identify species.
* The 26 new walk features include the avenue, seating strips, landings and links to existing walks in the other foreign courts. The French courtyard branches connect the two wings beside the curved gallery. The wider landings in front of Great Britain and Venezuela bring the full widths of their steps out to the paving.
* Costa Rica’s western approach turns south at the pond. From the first riser at east 4,677.314 m and north −10,802.704 m there is about 2.8 m to the wet mask. The path follows the slope with a 1.45 m bank margin. Do not extend a straight arrival route west into the pond. The Brazil walk also follows the existing bank, keeping a 5.6 m margin.

## Limits of the reconstruction

Plate 72 of *Official Views* supplies the layered tree crowns, opposing benches and capped lamps outside Germany and Spain. The Union News plan sets the pavilion lots. The July foliage, tree heights and spacing, bench groups, lamp heights and the extent of the avenue beyond the photograph are reconstructions. Stair approaches at the other foreign buildings join the registered walk network by estimated short routes. Their exact widths, surface materials and the turns beside the pond and French gallery are liberties.

## Integration and checks

From `chicago/4d`, rebuild the walk network and verify the six photo stations.

```sh
python3 tools/build_fair_context_1893.py
python3 tools/check_foreign_approaches_1893.py
```

The compiled scene check covers all 71 new or revised placements, the 24 principal approaches including Germany and the six new walking viewpoints. It checks the connection from the paved avenue to each threshold with 35 cm of clearance. The district test separately walks all stairways, including the three additional sides of Canada’s terrace.

At [plate 72](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_72), compare from east 4,926.34 m and north −10,839.90 m, bearing 273.1° and pitch 10.7°. Look for overlapping foliage across the lower facade, visible oriels, an unobstructed clock tower, and benches facing into the avenue. The other five viewpoints are plates 71, 76, 77, 79 and 81.
