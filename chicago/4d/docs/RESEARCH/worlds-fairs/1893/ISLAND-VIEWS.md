# Wooded Island and its northern approaches

These three comparisons use the July 1, 1893 model. The original photographs establish features visible during the fair. Their captions do not give a day for the individual exposures. Coordinates below are metres east and north in the local Chicago grid. Headings run clockwise from north and pitch is positive upward.

| Stop | East | North | Heading | Pitch | What to look for |
| --- | ---: | ---: | ---: | ---: | --- |
| Fisheries | 4640.88 | −10978.39 | 157.75° | 13° | The glazed doors under the three arches of the north entrance |
| Ho-o-den | 4484.20 | −11224.60 | 9° | 8° | The five bays, low shrubs and planked veranda of the south pavilion |
| Café de la Marine | 4538.73 | −11040.39 | 337.8° | 10° | The stair on the lagoon side, gallery rail and suspended fittings |

The stops are close approaches for inspection. Each original has its own angle and crop.

## Fisheries

In the Library of Congress [north entrance photograph](https://www.loc.gov/pictures/item/2016650685/), examine the [1,536 × 1,234 scan](https://cdn.loc.gov/master/pnp/cph/3a30000/3a37000/3a37800/3a37849u.tif) around y 640. The three openings are approximately 44, 80 and 44 pixels wide, with centres near x 532, 627 and 720. The ratio of the centre span to a side span is about 1.82. On the model's 3.16 m spacing the earlier 2.86 m and 1.82 m openings gave a ratio of 1.57. The revised 2.68 m and 1.50 m spans give 1.79. The camera is slightly oblique and the edge of each shadow is indistinct.

Each entrance has a circular light above two smaller arches. Four upright glazed lights appear below the central transom. Six projecting brackets run up either rake below the gable trim. [Official Views, plate 53](https://www.gutenberg.org/files/22847/22847-h/images/053.jpg) shows repeated dark rectangles high on the aisle roof below the clerestory. These are interpreted as framed roof lights. The precise number, glazing divisions, depth, colors, hinges and door fittings are uncertain. The south entrance repeats the north treatment. Both remain closed.

## Ho-o-den

In [plate 55](https://www.gutenberg.org/files/22847/22847-h/images/055.jpg) the dark lattice in the left pair of bays is visible around x 1190–1430 and y 1860–2100 on the 4,596 × 3,618 scan. The contrast reverses the earlier pale lines over a dark screen. The new lattice stands proud of a light backing. Two central bays stay plain. Compare the low rail, shadow of the carrying beam and planting below the raised floor. The model places low foliage just inside the south eave to avoid changing the path. The species, stem locations, lattice counts and board spacing are estimates. Light detail reduces the number of openings and leaf shapes.

[Plate 54](https://www.gutenberg.org/files/22847/22847-h/images/054.jpg) gives a wider check on the surrounding tree cover and pavilion roofs. The existing [roof measurements](ELEVATIONS.md#japans-ho-o-den-on-wooded-island) still apply. The strings of small fittings across the garden in plate 55 could be temporary. Their presence on July 1 remains unverified, so the model leaves them out.

## Café de la Marine

[Plate 52](https://www.gutenberg.org/files/22847/22847-h/images/052.jpg) shows a short striped valance with folds at the sides beside the lowered shade on the near turret. Inspect x 2450–2620 and y 2030–2160 on the 4,627 × 3,591 scan. Farther along the return, small pendant fittings hang between the braces. The upper rail alternates crosses and diamond shapes. The rail below the parasol has thin spindles with broader shoulders. The parasol has narrow stripes over broad scallops.

[Plate 46](https://www.gutenberg.org/files/22847/22847-h/images/046.jpg) places the other entrance by the bridge. The [terrace walk](MARINE-CAFE.md) is unchanged. The precise bay assignments, shade positions, stripe color and width, light fittings and furniture are conjectural. The fittings do not assume that the lamps were on.

## Repeat the checks

Run `node tools/test_island_views_1893.mjs` for both levels of detail. The rays compare arch spans with the scan, verify glass behind the frames and check the projecting brackets, veranda screens, planted edge, gallery rail and pendant depth. They also verify picking and the original walking footprints.

Run `node tools/test_island_walk_1893.mjs` for the nine crossings and `node tools/test_marine_cafe_1893.mjs` for both café stairs and the dining terrace. Use `node tools/test_wooded_island_1893.mjs` for the surrounding planted banks.
