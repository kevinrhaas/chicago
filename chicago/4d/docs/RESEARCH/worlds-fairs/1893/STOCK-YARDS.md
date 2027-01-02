# South service yards and the Cold Storage House on July 1

South of the Stock Pavilion, take the westernmost opening between the sheds. Look along the side wall at the rail courses, the recessed stall behind them and the empty feed box. At the gable, paired braced gates close the shed. The lane between sheds stays open. Continue east through the long courts to the six dairy barns. Across the road north of the first two yards are the coal bins and the loading doors of Warehouses C and B.

## Livestock dates and construction

The [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) (`union_news_jackson_park_1893`) sets the ranges and passages in [the southern trace](../../../../data/traces/fairgrounds/1893/midway.json). The eight stock groups have 78 separate roof sections. The six dairy barns form a separate group. The [Official Directory, p. 194](https://archive.org/details/officialdirector00worl/page/194/mode/1up) (`official_directory_columbian_1893`) describes economical construction. [Page 199](https://archive.org/details/officialdirector00worl/page/199/mode/1up) locates the railway car house and generating plant east of the dairy barns.

[Flinn, p. 49](https://archive.org/details/officialguidetow00flin/page/49/mode/1up) (`flinn_1893_official_guide`) puts the main livestock exhibition on August 21. The [Directory schedule, p. 1117](https://archive.org/details/officialdirector00worl/page/1117/mode/1up) distinguishes the six-day kennel show beginning June 12, horses and cattle from August 21, sheep and swine from September 25, and poultry and fat stock from October 16. July 1 falls between the first two scheduled events. The empty ranges leave the July occupancy question open. The dairy school had its own program.

The slatted openings, raised ridge vents, gate designs, troughs, service chimney profiles, loading platforms, freight boxes, bin contents, paired wheel marks and timber colors are **reconstructed**. They show a possible use of the mapped structures. No identified photograph establishes the fittings or exact contents on July 1. Wheel marks stay in the recessed entries. No gateway projects into an aisle. Light retains the roof profiles, gates and ventilated walls. Full adds the troughs, recessed freight and finer joinery.

## Cold Storage House

The [Directory, p. 197](https://archive.org/details/officialdirector00worl/page/197/mode/1up) describes five storeys, four corner towers, a decorated central stack and Romanesque architecture. [Flinn, p. 164](https://archive.org/details/officialguidetow00flin/page/164/mode/1up) describes the ice plant and roof promenade. The [east elevation drawing and account from Bancroft](https://chicagology.com/columbiaexpo/fair058/) support the upper arcade, round-headed entrance and cupolas. The drawing records design intent. The July 10 fire came nine days after this scene.

Flinn gives 130 by 255 feet, the Directory 150 by 255 feet. Both are smaller in length than the registered Union News outline of about 42 by 89 metres. The Directory reports a 191-foot stack and Bancroft a 220-foot tower. The reconstruction keeps the registered plan. Its central tower is 69 m (226 ft) high, measured in [a photograph taken before the fire](COLD-STORAGE-VIEWS.md#what-the-photographs-measure) and close to Bancroft's figure. The proportions of the four corner towers, galleries, glazing, portal courses, doors and rear elevation are estimates. No fire damage appears.

## Checks

Run `node tools/test_stock_yards_1893.mjs` from the project root. In both Full and Light it builds the district tiles for 21 records, checks picking and face normals, and walks 49 mapped lines against those footprints and the terrain. Eye-level rays check the same lines against the drawn surfaces. The workshop approach ends 14 cm from the wall, so the 34 cm collision radius keeps the visitor about 20 cm short of that endpoint. The test also checks the slat setback, underside of the shed eave and five Cold Storage towers.
