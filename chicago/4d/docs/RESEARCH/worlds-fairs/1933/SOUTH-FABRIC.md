# The South Side as a built city, July 1933 (T-4400)

The first South Side model split the dark ink of the [1926 USGS survey](../../../../data/sources/usgs_jackson_park_quadrangle_1929.json) into rectangles. That survey records built ground at a 1:24,000 scale, so the blocks came out half grass, with flat boxes set back from the street on lawns. This pass lays the Chicago block back over the survey: lots, alleys and the period house, flat and shop types.

## What the evidence says

* **The [1938 aerial photograph](../../../../data/sources/ilhap_cook_1938_bwq_8_55.json)** (Illinois Historical Aerial Photography, Cook County frame BWQ-8-55, 29 November 1938) covers 18th to 47th Streets. East of State Street nearly every lot holds a narrow two- or three-storey building close to the walk. An alley runs down the middle of each long north–south block, lined with small yard buildings. Vacant lots are scattered, about one in seven, with a few cleared blocks. The frame is five years after the fair and is not registered to the model. It sets the pattern, not any building.
* **Surviving buildings** in the [City of Chicago footprint data](../../../../data/sources/city_chicago_building_footprints_south_side_sample.json), built 1886–1903 on Prairie, Giles and Calumet between 33rd and 35th, are 5 to 8 m wide, 14 to 26 m deep and two or three storeys.
* **The [Black Metropolis nomination](../../../../data/sources/nrhp_black_metropolis_thematic_1986.json)** describes State Street from 35th to 39th as combination store-and-apartment buildings of 1908–1931, and the blocks around them as two- and three-storey masonry row houses and large brick houses of 1885–1900.
* **The [Motor Row designation report](../../../../data/sources/chicago_landmarks_motor_row_district.json)** puts automobile showrooms on Michigan Avenue from 14th to 24th Street, built to the property line with no setback, one to three storeys with large display windows.

## What the generator builds

[`tools/south_fabric_1933.py`](../../../../tools/south_fabric_1933.py) runs inside the mainland compiler. It closes the street centrelines into blocks and measures the lot zone behind the 1.9 m walk. It lays 25-foot lots along the long sides and a 16-foot alley down the middle.

* **Shops** stand at the lot line on State, Cottage Grove, 31st, 35th and Cermak (22nd), on Michigan north of about 25th Street, and at Indiana's corners. A paved strip joins each front to the walk. About three in ten residential block corners also take a corner store.
* **Houses** use three kits from the 1904 context rules ([L-context-city-2477](../../../LIBERTIES.md)) at the survivors' sizes: brick or greystone two- and three-flats, row houses of three to six fronts, and frame cottages (one in seven). Gabled roofs go on every frame house, about a third of brick flats and a few row houses.
* **Yards**: a front porch or stoop on each lot, two- and three-level timber porches at the back of the flats, board fences down the lot lines and along the alley, and a garage or shed on more than half the alleys.
* **Parkway elms** stand on the residential frontages south of 23rd Street, about every second lot. The Prairie Avenue district north of Cermak keeps its sparse study ([PARKWAYS.md](PARKWAYS.md)).
* **Occupancy**: a lot is built when the 1926 survey inks its front, at 95 percent, and otherwise at 72 percent, which approximates the photograph's vacancy.
* **Lined frontages (T-4437)**: where a cited Sanborn sheet shows a frontage built up lot by lot, no lot on it is left vacant by that draw, and none is a frame house. So far one: Giles (Forest) Avenue from about 3550 South to 37th Street, which the 1912 vol. 4 sheet 118 ([`sanborn_1912_chicago_v4_sheet_118`](../../../../data/sources/sanborn_1912_chicago_v4_sheet_118.json)) shows "lined with two- and three-storey brick flats and row houses". Its other block, 35th to 3549 (sheet 79), is open on its Forest Avenue side and stays so. Elsewhere in Bronzeville no cited sheet covers the lots, so the other vacant lots are still the 72 percent draw (liberty proposal in T-4437).
* **Porches (T-4437)**: every floor of a timber porch stands on four corner posts from the deck to its roof (Full and Balanced), with a rail along the front and both open sides on Full. Before, two front posts per floor on Full only left the stacked floors floating.
* **Surfaces (T-4437)**: the paved strips before the shops are wound face-up (half of them faced down and drew dark brown, like bare earth) and take the 1904 Portland cement walk sheet; the alleys take the 1904 earth-and-cinders sheet. Light keeps the plain colours.

* **Paved fronts (T-4421)**: where a kept loft, store or works stands back from the walk on a shopping street (State, Wabash, Michigan, Cermak, 22nd, 31st, 35th, Cottage Grove, Roosevelt), or any loft on any street, the strip between the walk and its front is paved to the building line, so no lawn is left before a business front (689 fronts). Houses keep their yards; the Prairie Avenue district keeps its lawns except on Michigan, Cermak and Roosevelt. A landmark site marked `forecourt` (the Coliseum) is paved the same way.

The 1911 Sanborn outlines, the State Street survey strip, the larger loft and works volumes, the reused 1904 houses, the fair and the landmark sites in [`south_landmark_sites.json`](../../../../data/traces/century_progress_1933/south_landmark_sites.json) stay as they were. Smaller generic rectangles on the rebuilt blocks are replaced. Roosevelt, Cermak, 23rd, 30th to 32nd, Cottage Grove and the Oakwood approach now have the same two walks as the rest of the grid, west of the railway.

## East 35th Street

East 35th Street was never missing from the street layer. West of Michigan it follows the July 1933 harbor chart at N −6183. East of Michigan it follows the USGS reading, which sits 12–15 m farther south, so a view along the chart's line at Indiana looked over grass. Both readings are retained. The new houses and shops face the drawn street, and the lot model closes the open strip on its north side.

## Limits

No building here is a property record. Lot positions follow the model's survey registration, which differs from the modern frame by up to tens of metres. Heights, roofs, colours, porches, fences, sheds, vacancies and trees are reconstructed. Replace a block's kit with a 1920s–1930s Sanborn sheet when one is registered.
