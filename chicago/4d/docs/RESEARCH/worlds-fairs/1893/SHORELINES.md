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

The preliminary survey remains in `source-pixels.json`. The terrain builder splices the later readings from [terrain-pixels.json](terrain/terrain-pixels.json) into that survey. It retains the original Water Gate fit and checks. The 2.5 m grid and 8 m bank transition smooth small changes in the channel edges.

| Restored site | Area of restored outline in previous water | Shortest new horizontal distance to water |
| --- | --- | --- |
| Music Hall | 20.80% | 14.72 m |
| Casino | 0.08% | 16.94 m |
| Agriculture | 0.32% | 12.12 m |
| Fire and Guard Station | 100% | 4.75 m |
| La Rábida | 4.58% | 7.00 m |
| Illinois | 0.24% | 6.56 m |
| Peristyle | 0% | 2.50 m |

The area comparison intersects each restored ground polygon with the pre-review mask. Clearance uses the new vector bank before terrain sampling. Agriculture and Illinois also recover their missing wall and roof sections. Two shrubs move inland on the convent bank. The existing Peristyle piers already clear the narrow passage, so the two bridges and landing heights stay in place.

## Wooded Island

The point supporting the north bridge approach now follows the Union shoreline around (3546, 1540). The unlettered mark there is too close to the bridge and too poorly identified to assign a building. At the opposite end of the island a separate patch marked Hunters’ Camp lies roughly between (3544, 2527) and (3742, 2466), about 3,400 m² by a coarse fourteen-point reading. Its apparent extent includes the current south bridge midpoint (3666, 2493.5). The two short channel cuts, date of occupation and exact hut position still need independent evidence. This change leaves the existing southern crossing and water there intact.

## Checks

Run the [terrain rebuild](terrain/README.md), then `python3 generators/fair_terrain_emit.py --epoch e1893_jackson_park`, `python3 tools/build_fair_context_1893.py` and `python3 tools/compile_pictures.py`. Run `node tools/test_shoreline_1893.mjs` to sample every half metre or less along the ground outlines, check the recovered corners and test dry and wet positions on each bank. The Court, North and landing pier walks check the connections with the rest of the scene.
