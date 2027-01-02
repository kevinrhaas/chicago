# The east front of the Hō-ō-den on July 1, 1893

Approach from the east and look above the central stairs. The small gable and the two gables on the end pavilions face the visitor. From the west, the standing seams run uninterrupted down the middle of the tall roof. These are two different elevations of the same building.

| Stop | East (m) | North (m) | Heading | Pitch | Look for |
| --- | ---: | ---: | ---: | ---: | --- |
| East stair | 4496.70 | −11174.03 | 257° | 19° | Paired leaves, divided shutters and the projecting gable |
| South wing | 4500.20 | −11209.00 | 314° | 15° | Open gallery, smooth wing roof and pale gable pendant |

These are close views from the paths. The historical photographer stood farther away.

## Reading the photographs

C. D. Arnold’s [front view in Okakura’s 1893 illustrated description, PDF page 10](https://archive.org/download/hoodenphoenixhal00okak/hoodenphoenixhal00okak.pdf#page=10) and [Shepp’s east view, p. 243](https://archive.org/download/sheppsworldsfair00shep_0/page/243.jpg) appear to reproduce the same exposure. In the 3,532 × 2,750 Shepp scan, the eave over the steps runs roughly from x 1510 to 2275. The projecting gable spans about 320 pixels, or 42% of that width. Under the two sloping edges a pale pendant repeats the outline seen in both wing gables. The doubled verge casts a shadow above closely spaced upright boards.

[Official Views plate 54](https://www.gutenberg.org/files/22847/22847-h/images/054.jpg) shows the opposite slope against the Government Building. Two substantial raised ribs flank about 25 narrow seams. The covered passages carry similar seams. The transverse wing roofs have smoother faces. [Plate 55](https://www.gutenberg.org/files/22847/22847-h/images/055.jpg) shows the south wing’s closely divided east screens, timber joints, low railing and shaped end trim. Compare the [five bays on the south side](ISLAND-VIEWS.md#ho-o-den).

[Okakura, p. 40](https://archive.org/download/hoodenphoenixhal00okak/hoodenphoenixhal00okak.pdf#page=42) identifies the construction as unpainted wood with sheet copper roofs. The model uses the fair’s metal finish for the roof, folded edges and ribs. Brightness and exact hues remain estimates.

## Limits and verification

The six outlines were measured again from plates 54, 55 and 57 (below). The roof heights stay. Its depth, height, joint profiles, relief, screen divisions and the partly obscured doorway are reconstructed. The existing stair ends at the closed doors. The two low galleries remain open to view between supports. The striped hangings and crest cloths appear in the leafless front view. Their presence on July 1 is unverified, so the model omits them.

Run `node tools/test_japan_views_1893.mjs` for the three gables, roof folds, doors and galleries in both detail settings. `node tools/test_island_views_1893.mjs` checks the south elevation. `node tools/test_island_walk_1893.mjs` checks the island route and stair.

## Roofs and screens against plate 54

The camera for plate 54 is recorded in `data/traces/fairgrounds/1893/landmark-views/ho-o-den.json`. Seen from the roof of the Woman's Building, each end pavilion has a broad, low gable three quarters as wide as its eave. Dark courses fill the ridges between two pale lines. Ribs run down the hips of the two inner halls, and rolls cross their gable verges. The north pavilion has pale panels on its north side and dark screens to the west.

The building stands where the three plates put it. Plates 54, 55 and 57 were fitted together, with the Government and Horticultural buildings behind it as fixed marks. It turns 13 degrees counter-clockwise of the plot traced from the printed plan, and the hall and end pavilions are longer. The walks, lamps, seats and planting round it moved with it. The trees in the four sightlines are placed one by one from plates 54 to 57; `wooded-island.json` names the plate for each group. Plate 55 gives the three benches, the low chain, the bare poles and the strings of small cup lamps on the south side. The colours and number of the cups, the hidden halves of the roofs and the two kiosks that stand for tents are made up.

## The tea garden

The [Japanese tea garden](https://www.gutenberg.org/files/22847/22847-h/images/049.jpg) lay across the water. Plate 49 shows the two-storey house with its gable to the lagoon, so the open front in [plate 50](https://www.gutenberg.org/files/22847/22847-h/images/050.jpg) looked north over the garden. The camera is solved on the lanterns, house, pavilion and landing together with the two domes behind, and stood on the west bank. The model follows that arrangement with a shingled water pavilion, a hall roofed in split canes, a tiled house, a boarded lean-to, a striped canopy, stone lanterns and a fence of separate canes. The metal crane, and the hooped bed edging in the plates are not modelled. The water pavilion stands on posts in the lagoon, with the landing stage beside it, as plate 49 shows; the garden was moved to the bank for that. Dimensions are estimates scaled from the plate.

### The garden ground

Plate 49 also gives the ground between the buildings: pale winding paths, a planted mound with a stone lantern, clipped shrubs and a few slender trees before the awning. The model follows those lines from the solved camera. Where a path runs out of the picture, its course is an estimate. The kinds of shrub and the faded colours of the curtains are estimates too.
