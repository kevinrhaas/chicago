# Jackson Park quay and pond review

The north edge of Music Hall is on made ground. Follow the actual line of water hatching around the quay on the [Union News sheet](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg). The old approximate line passed through the auditorium lettering. South of the Casino, the inlet runs just below a small headland marked *a* on the same sheet. The [April 1 Raymond & Whitcomb plan](https://www.lib.uchicago.edu/e/collections/maps/chi1890/G4104-C6-2W95-1893-R2.html) independently shows this projection with number 1. Its key reads “Fire and Guard Stations.” These are fair-season map readings. Neither establishes a daily staffing record, an opening date or a measured station façade. The gable and 7 m height are estimates based on the other fair stations.

## Comparing the plans

Use the full 5949 × 4338 Union News image and the UChicago Zoomify level 4 frame (3795 × 2616), measuring right and down from the upper left. The table compares representative points, projected by the two separate affine transformations in [the field notes](terrain/field-notes.json). The offsets describe local differences between the plans. They do not justify translating the entire fair.

| Feature | Union pixels | Raymond pixels | Difference |
| --- | --- | --- | --- |
| Music Hall | 4740, 2551 | 2868, 1508 | 12.4 m |
| Casino | 4885, 2878 | 2948, 1687 | 8.2 m |
| Agriculture fire and guard station | 4797, 2994 | 2901, 1752 | 10.3 m |
| La Rábida | 4951, 3033 | 2987, 1766 | 11.3 m |
| Illinois | 3386, 1181 | 2085, 753 | 2.8 m |

See the [bank survey](terrain/README.md#harbor-inlet-and-island-banks) for the measured change at each site. Restoring the full Music Hall outline recovers 784.5 m². Of that area, 638.6 m² lay over the previous water mask. The new quay leaves 17.1 m between the wall and water. This is a measurement of the model. The two registrations differ by 12.4 m at the control above.

## Banks moved to the photographs

Five lengths of bank follow the fitted plates instead of the plans since January 2027: both sides of the North Canal, the lagoon's south-west corner and the west end of the Basin on both sides of the Columbian Fountain. [The bank survey](terrain/README.md#banks-moved-to-the-photographs) gives the lines and distances. The plan's own outline is kept in `terrain/survey-water.geojson`.

## Wooded Island

The Union shoreline includes a stepped, unlettered building on the north bridge approach. The plan gives no certain function. Two [southern crossings](island-crossings.md) land on the smaller island marked Hunters’ Camp. Union News places the Australian Squatters’ Hut east of the path. The April plan shows a small rectangle west of the path whose identity remains unknown.

## Checks

Run the [terrain rebuild](terrain/README.md), then `python3 generators/fair_terrain_emit.py --epoch e1893_jackson_park`, `python3 tools/build_fair_context_1893.py` and `python3 tools/compile_pictures.py`. Run `node tools/test_shoreline_1893.mjs` to sample every half metre or less along the ground outlines, check the recovered corners and test dry and wet positions on each bank. The Court, North and landing pier walks check the connections with the rest of the scene.
