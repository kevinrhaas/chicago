# Wooded Island from the paths, July 1, 1893

T-4496. Stand on the west garden walk and look across the lagoon. Ten metres farther north the overlap of the two galleries and the dome changes. In the previous planting, a trunk crossed each view. The earlier [clearance estimate](WOODED-ISLAND-PLANTING.md#wooded-island) tested only central rays and preceded the denser groves.

| Visitor position | East (m) | North (m) | Bearing | Pitch | Inspect |
| --- | ---: | ---: | ---: | ---: | --- |
| West walk | 4482 | −11407 | 279.5° | 6.9° | South gallery, entry, lantern |
| West walk, farther north | 4480 | −11397 | 275.5° | 7° | Dome shoulders, arcades |
| Hō-ō-den, east | 4499.04 | −11178.49 | 270° | 19° | Door and gable, turn to either side for the covered galleries |
| South wing, east path | 4501.98 | −11208.35 | 286° | 15° | Corner, end gable, southern gallery |
| South wing, lawn | 4485.09 | −11216.42 | 0° | 8° | Veranda between two low banks |
| Southeast lawn | 4507.6 | −11213 | 316° | 3° | Wing, open foreground, seats and hanging barrier |

## What the photographs establish

Arnold and Higinbotham, *Official Views of the World's Columbian Exposition* (1893), [source record](../../../../data/sources/official_views_columbian_1893.json).

- [Plate 43](https://www.gutenberg.org/files/22847/22847-h/images/043.jpg) shows a gap across open water between low banks. Even the nearer cupola and the base of the arcades show through. Keep the central hall clear of trunks across its full projected width from both path positions. The [registered view](HORTICULTURE-VIEWS.md) is more oblique and elevated.
- [Plate 54](https://www.gutenberg.org/files/22847/22847-h/images/054.jpg) shows the western thicket against the walls with the main ridge visible above it. [Plate 57](https://www.gutenberg.org/files/22847/22847-h/images/057.jpg) shows short reeds emerging from the waterline, taller sprays and a break between groups. The model varies the height of those layers independently. See [Olmsted's account of the lagoon plantings](WOODED-ISLAND.md#what-the-sources-establish).
- [Plate 55](https://www.gutenberg.org/files/22847/22847-h/images/055.jpg) shows a large forked tree framing the left of the roof, a younger crown by the wing and a low planted border. The foreground lawn opens onto three benches. In the lower part of the scan there is daylight between the broad back boards and through the shaped metal legs. A single dark line dips between posts. The two barrier runs and the seats retain the positions recorded in [north-details, reference 19](../../../../data/traces/fairgrounds/1893/north-details.json). Full adds curves to suggest the cast scrollwork. Light keeps the flared legs and open frame.

## Estimates and checks

The [planting sketches](../../../../data/traces/fairgrounds/1893/wooded-island.json) replace six tree positions near the garden walk and three near the south wing. A tree 0.92 m from the south lawn stop now stands to the side. Six shrubs extend the south border in two groups. The west thicket steps down to roughly 5–7 m opposite the main roof. The individual heights, root positions, age, species, July color, iron profiles and form of the hanging line are estimates. These are visitor views. The photographs do not fix the exact camera positions or foliage on July 1. No path, building or bridge moves.

Rebuild with `python tools/build_fair_context_1893.py`. Run `node tools/test_wooded_island_1893.mjs` for the 34 planting setbacks (25 mapped walks, five landing reservations and four bridge spans), dry roots and return after a distant jump. The test casts 26 rays per detail setting from the first five stops through the summer plant and tree meshes. Five rays met vegetation in each original setting. The revised layout clears all 26. Leaf cards count as solid in the test. It checks geometric obstruction without wind, passing visitors or boats. Run `node tools/test_island_walk_1893.mjs` for travel through the crossings and stair approaches.
