# Wooded Island and the 1893 grounds

T-4362. These plantings follow L-1893-exhibition-districts. The routes and references below give comparison points for the July 1 scene.

## Wooded Island and the grounds, deciduous canopy

[Official Views, plate 43](https://www.gutenberg.org/files/22847/22847-h/images/043.jpg) and [plate 57](https://www.gutenberg.org/files/22847/22847-h/images/057.jpg) show overlapping, irregular crowns and lower planting along the Wooded Island sightline. A specific tree's species, age, spread, bark and July color remain estimates. The young rounded elm, open vase and upright cottonwood habits borrow from the 1904 and 1871 models. The 1871 renderer also supplies elongated bark grain and mottling within the leaf masses. All 679 stem heights are retained. New crowns stay within the original nominal width, with a deterministic mix of forms and widths independent of detail and Season.

## Wooded Island waterline

[Official Views, plate 57](https://www.gutenberg.org/files/22847/22847-h/images/057.jpg) shows a low, irregular fringe meeting the water, projecting sprays, patches of exposed channel and taller crowns behind. [Plate 43](https://www.gutenberg.org/files/22847/22847-h/images/043.jpg) shows the layered foreground looking back toward Horticulture. The existing shoreline planting study uses Olmsted’s account, pp. 678–679. Keep its positions and species interpretation. The photos alone cannot establish the exact species, July 1 colors or the number of individual stems.

Willow stems share a root and lean outward, with a shaded core and arching sprays of narrow leaves. Rush blades rise in uneven fans around the existing cattail spikes. The garden shader supplies the leaf outlines, veins, dew, wind and droop. Distant willows and shrubs are soft mounds of many short leaves. Dense foliage should frame views across the water while leaving the footpaths and landings open.

### A closed shore

Plates 54 and 57 show a continuous thicket two to five metres high along the island, with rushes at its foot and only short breaks of lawn. `island_thickets` in `tools/fair_island_1893.py` closes the gaps. Willows now cover about 86% of the shore instead of 33%. The walks, landings and recorded view lines stay open. Trees in front of the Ho-o-den stop near its eaves (plate 54). Those between the north-east shore and the Horticultural dome stay below the dome (plate 57). The place of each plant is a reconstruction.

## Shrub and hedge layers

[Official Views 34, Mines Building from the North](https://www.gutenberg.org/files/22847/22847-h/images/034.jpg) and [57, Wooded Island near Horticultural Building](https://www.gutenberg.org/files/22847/22847-h/images/057.jpg) show dense dark banks of low planting with uneven outlines and much finer, lighter outer leaves. The broad blades, branch angles, summer greens and pattern of clipped growth are interpretations. The plates cannot identify individual cultivars, hedge dimensions or precise July 1 condition.

The nearest view gives each shoot folded blades with serrated margins and veins. The rooted clump shades low branches. Upper growth has more yellow-green tips. Fourteen leading stems stay in place at the detail transition and in Light. Wind, rain, heat and season controls continue to use the existing garden material.

## Planting and camera clearances, July 1, 1893

Checked against dev #2981 context, the Jackson Park 2.5 m heightfield and the 23 public walkable plate registrations. Decoded the actual fair_walks triangulation via paving-data.js conventions and compared against the 3,604 furnishing origins. The following are estimated placements for the five vegetation centres inside path and promenade triangles. Each result is on the 1.718 m dry plateau, at least 0.85 m from any paved triangle including edging, over 4.7 m from district building plans and 6 m from other furnishing origins. Heights, plant types and ordering remain unchanged. An intersecting trunk is a visual conflict and does not necessarily block pathfinding.

| Place | Kind | Original E, N | Updated E, N | Inside walk before | Clearance after |
|---|---|---|---|---:|---:|
| Massachusetts | tree | 4589.39, −10541.62 | 4587.30, −10544.11 | 0.72 m | 1.34 m |
| Ohio | tree | 4373.23, −10763.03 | 4372.63, −10764.67 | 0.15 m | 0.89 m |
| Japanese Tea House | tree | 4536.19, −10972.94 | 4540.62, −10972.16 | 0.96 m | 0.89 m |
| Government | shrub | 4632.52, −11182.04 | 4634.24, −11180.59 | 0.09 m | 1.57 m |
| Midway 24 | tree | 3707.58, −11077.27 | 3706.97, −11073.82 | 0.06 m | 2.96 m |

Leave the other five tree centres on courts, terraces and edging pending verification of intended tree pits. Do not move the potted palms.

### Wooded Island

The [Horticultural Building plate 43](https://www.gutenberg.org/files/22847/22847-h/images/043.jpg) shows a broad view with low foliage in the foreground. The photograph is elevated in the catalog, without a walkable registration. A trial camera 5 m up at E 4470 N −11436 sits 1.50 m from an 11.2 m tree with a nominal 3.92 m crown radius. Keep that tree. A second position on the garden path at E 4482 N −11407, looking 279.5° with pitch +6.9°, has a clear central view under the modeled canopy envelope. E 4480 N −11397, heading 275.5°, pitch +7°, offers a wider option. Both are on the level dry path, at least 0.77 m from the edging. They approximate visitor views only. Preserve the alternating low and tall banks framing the roofs in [plate 57](https://www.gutenberg.org/files/22847/22847-h/images/057.jpg). See also the landscape source notes in wooded-island.json, Flinn pp. 81–82 and Olmsted pp. 678–679. Species at individual locations and exact July 1 distribution remain uncertain.

Using the first survey vertex or landmark origin plus each image’s u and v in the published photos, the nearest tree centre to a visitor photo origin is 6.2 m away at Illinois. No direct central-ray vegetation hits were detected before or after the proposed moves with a nominal 1.64 m eye height, equal grade and conservative 0.35 × height crown radius above 0.2 × height. This is a screening estimate. It leaves off-axis obstruction, terrain differences and actual leaf silhouettes to the browser pass.

### Rendering checks

The three tree forms share the existing instanced renderer. In an isolated comparison with the original planting positions, 11 of 12 views used fewer triangles. Looking through the crown at E 4470 N −11436 in Full increased the tree count from 76,327 to 86,647 triangles. This comparison excludes the ground pass. It does not measure frame time. Close willows drop from 4,540 to 3,940 triangles in Full and from 1,778 to 1,624 in Light.

### Scrub, tents and the covered boat

[Plates 54](https://www.gutenberg.org/files/22847/22847-h/images/054.jpg), [55](https://www.gutenberg.org/files/22847/22847-h/images/055.jpg), [56](https://www.gutenberg.org/files/22847/22847-h/images/056.jpg) and [57](https://www.gutenberg.org/files/22847/22847-h/images/057.jpg) show dark, tangled scrub along the banks, a stout forked tree at the left of plate 55 and pale peaked tents by the Ho-o-den. Plate 57 shows a boat under a striped awning and a landing with white rails at its right edge. Both stand on the plate's lines of sight at the plan's bank, about 15 m farther from the camera than the plate suggests. The boat's owner, its colours and the cloth-covered shape at its stern are not identified.
