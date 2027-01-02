# 1893 Midway Plaisance and the south grounds

The district contains 73 records with 196 plan and overhead parts. The Ferris Wheel and 33 numbered Midway concessions occupy the strip west of Stony Island Avenue. The 39 records south of Machinery Hall and the Agricultural Annex cover the service yards, exhibition buildings, livestock grounds, railway works and buildings near 67th Street. A record can describe a group of structures. Eight groups of stock sheds retain the openings between wings and central sheds, and a single record contains six dairy barns.

See [Midway entrances](MIDWAY-ENTRANCES.md) for the elevation survey and comparison photographs.

See [South of Machinery Hall](SOUTH-ELEVATIONS.md) for the elevation survey and comparison photographs.

## Reading the plans

Pixel coordinates start at the upper left of the [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) at 5949 × 4338. The same affine transform used for the terrain in `field-notes.json` places each reading in local east and north metres. The fit to 11 control points has a 7.31 m root mean square error. Millimetre rounding keeps the calculations reproducible. Several metres of uncertainty remain.

Numbers in the Midway IDs follow the plan key. Many outlines are concession boundaries. The model estimates building frontages inside these plots, leaving access and courtyard space. Individual setback lines, shed subdivisions, heights, roof shapes and finishes are approximate. Period names identify staged exhibits at the fair. Their portrayals of people and places reflect the organizers’ choices.

[Flinn’s Official Guide](https://archive.org/details/officialguidetow00flin) identifies the Great White Horse Inn on printed page 20 and describes the Midway on pages 23–25. Pages 52–58 cover Anthropology and the Cliff Dwellers exhibit. Pages 65–66 describe the Dairy Building and its school. Compare the guide’s dimensions for Anthropology (415 by 255 feet), Dairy (100 by 200 feet) and the Intramural Railway power house (128 by 140 feet, page 171) with the map outlines. The sheds show the planned stock grounds. Page 49 places the first major livestock show on August 21, after the July scene date. The reconstruction makes no claim that every exhibit was open on July 1.

## The wheel and its two approaches

The [April Raymond and Whitcomb plan](https://www.lib.uchicago.edu/e/collections/maps/chi1890/G4104-C6-2W95-1893-R2.html) also marks the wheel here. The center of the Union News parcel at pixel (1394.5, 1500) sets the axle at (3202.360, −11110.866) metres. The three wheel parts repeat the parcel as pixel evidence. Their ground footprints describe the two tower bases and loading deck.

The [June 18 Chicago Tribune account and July 1 Scientific American illustration](https://chicagology.com/columbiaexpo/fair007/) inform the east–west wheel between north and south towers. The model uses a 250-foot diameter, 140-foot axle height, 30-foot rim separation, 40-foot radial spacing between crowns and 36 upright enclosed cars measuring 27 by 13 by 9 feet. The article’s circumference conflicts with the stated diameter. The diameter determines the geometry. The platform widths, railings, signs, colors and structural details are approximations.

The July 1 account records the June 21 inauguration. Six cars line up with six north boarding platforms and six south exit platforms at each loading stop. Flinn p. 23 gives fifty cents for two turns. The June description anticipated twenty minutes per revolution. [Higinbotham’s report, pp. 88–89](https://archive.org/details/reportofpresiden00worluoft/page/88/mode/1up) records about 25 minutes for the whole ride. The reconstruction uses that duration. The preface to the Chicagology transcription describes six loading stops on the first revolution followed by a continuous turn. The earlier operating proposal in the newspaper describes stops every revolution. The animation follows the preface, allowing 15 minutes for loading and 10 minutes for the through turn. The split, 20-second dwell, acceleration, initial position and daylight-only movement are estimates. No July 1 dispatch sheet has been found.

The steps and decks rise to the sill heights of the six lowest cars at rest, 5°, 15° and 25° either side of bottom dead center. The gates remain closed. Visitors can walk to the gates and back, with no transfer into moving cars. The underground machinery, belts, queues and lighting circuits still need evidence. The [aerial view](../../../../data/scenes/1893.json) named `ferris_wheel_from_above` looks north from E3198, N−11209. It is an inspection position above the grounds. The Jaunt retains its street-level stop.

The straight Midway path would pass through Vienna Café and the wheel. The two inferred branches in `fork.json` use the open space around them on the plan. The west junction is pixel (1249, 1495). The east junction is the existing Jaunt stop at (3230, −11104.39) metres. Both original outer endpoints are unchanged. Each 7 m path represents a walkable strip within one of the two 55-foot passages described by the Tribune. The stop faces the boarding area nearly end-on. The wheel’s full profile is visible from north or south. Apply this detail when compiling context, leaving the original `period_context.geojson` intact.

## Open questions and verification

The district lists nine areas for further work. They cover the French Bakery, internal Midway subdivisions, nursery and balloon grounds, the two linear rides, miniature Eiffel Tower, wheel machinery, Midway entrances, southern display auxiliaries and small southern boundary structures.

The generation check uses Shapely to verify dry footprints, scene bounds, distinct records, street clearance and every arrival and Jaunt anchor. The closest water edge is 4.01 m away and the closest anchor is 9.72 m away. A local walker test completed both approaches (148.40 and 166.73 m) on dry ground and stopped at the tower when walking straight west from the Jaunt. The fixed frame, revolving rim and 36 upright instanced cars use three draw calls. [Wheel tests](../../../../tools/check_ferris_wheel_1893.mjs) in both detail tiers cover all twelve stairs, the gates and landings, the aerial frame and center pick, a full two-turn cycle and suspension for reduced motion, pause, darkness and a hidden wheel.

## Pedestrian surfaces

The [walk survey](../../../../data/traces/fairgrounds/1893/midway-walks.json) records 157 lines and areas in local metres before clipping.

The 1893 Union News plan supplies the open bands between the Midway concessions, the Stock Pavilion oval, the southern exhibition lanes, shed ranges and service plots. Raymond and Whitcomb also show the Midway spine and the eastern crossing. Local positions use the terrain registration, with 7.31 m RMS error for Union News.

The June 18 Chicago Tribune reports a 55-foot passage on either side of the wheel. Both 16.764 m bands follow the existing fork around the wheel and Vienna Café and include the Jaunt position at the east junction.

The long Midway promenade follows the space between facing concession plots. Estimated thresholds and paved aprons link the visitor route with reconstructed building fronts. The 59th and 60th Street links represent viaduct and subway approaches in plan only. They do not establish crossing grades. At 60th Street the 4.4 m approach bends east of the four existing booths. The 4 m southern approach by Irish Industries bends west of the second row of four. The north passage and both ends of the promenade remain open. Two 2.65 m paths at Java Village meet the separate openings to either side of the center booth. The [walking checks](../../../../tools/test_fair_districts.mjs) follow each in both directions.

## Concession approaches

[Official Views](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_93) supplies the photographic controls below. Flinn pp. 23–25 locates the concessions in the guide, and Higinbotham pp. 89–91 distinguishes the two Irish exhibits in his final list. The plates establish fair-season appearances. Their exposure dates and exact July 1 operations remain uncertain. The reconstructions retain the registered plots. Ground-level walls and paving allow entry into the courts. The dimensions, unseen elevations, shop and hut layouts, flags without legible markings, materials and colors are estimates.

| Concession | Photographic control | Reconstruction |
| --- | --- | --- |
| International Dress and Costume Company, 30 | Plate 92 | Four round arches frame the entrance gallery. The striped awnings, signs and two projecting end bays follow the photographed frontage. The side windows repeat along the return. |
| Algeria and Tunis, 16 | [Flinn pp. 129–130](https://archive.org/details/officialguidetow00flin/page/130/mode/1up) | The guide describes a dome, towers, ornamental minarets, vendors and a café concert hall. Their arrangement around the court, arch profile and shop divisions are conjectural. |
| Lady Aberdeen’s Irish Village (Blarney Castle), 34 | Plate 93 | The Blarney Castle sign sits on a square keep with corbels and a side turret, west of a pointed gateway with a welcome board and two “Lady Aberdeen’s Irish Village” boards. Pinnacled cigar and cider stands project toward the avenue under striped canvas. See IRISH-MIDWAY.md. |
| Mrs. Hart’s Irish Village (Donegal Castle), 37 | Plate 95 | Mrs. Hart’s Donegal exhibit has round towers with stepped merlons, an upper recess and a long whitewashed range whose slate roof is painted DONEGAL CASTLE / IRISH VILLAGE. The lamp and awning stand east of the gate to leave a clear passage. |
| Hagenbeck’s Animal Show, 26 | Plate 94 | Paired windows, lettering, a triangular pediment, striped entrance awning and open domed corner pavilions front the circular arena roof. The interior is closed. |
| Turkish Village, 20 | Plates 98, 102 and 104 | The ribs and skylights draw on the eastward view from the wheel. Textiles, valances and counters take details from the bazaar interiors. Their placement along the open court is inferred. Flinn describes public access to the bazaar and excludes entry to the mosque. |
| Dahomey exhibit, 5 | Plate 110 | A tall reed screen, ticket windows and two cross-braced shelters flank the passage. The roofs behind the entrance suggest the enclosed yard. |
| Lapland exhibit, 11 | Plate 111 | Curved lettering, brackets, arched windows and painted panels line the gate. The deer motifs simplify the pictured enclosure. The rear roof has gabled louvers. |

At each of the eight sites, tests check the approach and return on foot, line of sight at eye level and ground contact at the destination. The [geometry test](../../../../tools/test_midway_fronts_1893.mjs) checks every fixed vertex against the mapped lot, each top against the corresponding estimated height and both gate types against their clearances. The heights include poles and finials. Decimal precision lets the model and map agree and does not imply a survey. These elevations have no measured camera fit. The existing comparison results in [Midway entrances](MIDWAY-ENTRANCES.md) apply only to the views listed there.

The southern promenade follows the Stock Pavilion through the outdoor exhibits to Anthropology. Narrower links follow stock aisles and work yards. The southwest service strip stays separate from the stock grounds across the railway fan. Access permissions and surfacing of service areas are uncertain.

Widths apart from the two wheel passages, individual entrance and courtyard shapes, and paving materials are visual estimates. The plans do not distinguish all planted, compacted or hard paved areas.

## Period views and planting

The [placement register](../../../../data/traces/fairgrounds/1893/midway-details.json) lists 561 items. Each entry points to its reference by index, starting at zero.

- [Midway Plaisance, Looking West, William Henry Jackson, 1893](https://commons.wikimedia.org/wiki/File:Midway_Plaisance,_Looking_West,_William_Henry_Jackson,_1893.jpg) — The Java Village entrance in the foreground has a small peaked booth, a bench and an ornate single lamp. Similar lamps and benches recede beside a low wire border with trees behind the fencing.

- [The Midway, Looking West, Official Views of the World’s Columbian Exposition, plate 97](https://commons.wikimedia.org/wiki/File:The_Midway,_Looking_West_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_97.jpg) — Facing the wheel with the Vienna Natatorium on the left. Closely spaced tall lamps and slatted benches alternate with flagpoles on the right. Low canopies project from the left frontage. The center of the avenue stays clear.

- [The Midway, From Ferris Wheel, Looking East, Official Views, plate 98](https://commons.wikimedia.org/wiki/File:The_Midway,_From_Ferris_Wheel,_Looking_East_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_98.jpg) — The near crossing has broad grass margins with paved breaks, one prominent rounded tree crown north of the avenue and a passage underneath the viaduct. A larger mass of trees lies beyond the crossing, behind the northern buildings.

- [Ferris wheel by Moorish Palace, cropped historical photograph](https://commons.wikimedia.org/wiki/File:Ferris_wheel_by_Moorish_Palace_(August_Fiedler_arch)_(cropped).jpg) — A close view west along the avenue shows low posts bordering dark turf, a tall single lamp, low awnings and a flag over a booth. The wheel stands edge-on above the approach.

- [Near View of the Ferris Wheel, B. W. Kilburn, 1893 stereograph](https://commons.wikimedia.org/wiki/File:Near_view_of_the_Ferris_Wheel,_Midway_Plaisance,_Columbian_Exposition,_by_Kilburn,_B._W._(Benjamin_West),_1827-1909.jpg) — A single-story gabled booth with a shallow projecting roof stands in front of the tower. Another small roof and awnings can be seen beyond it.

- [Ferris Wheel, Chicago, ground-level photograph reproduced by Chicagology](https://chicagology.com/wp-content/themes/revolution-20/columbian2/ferriswheelgroundview.jpg) — A segmented arch frames the entrance between the sloping legs. The view also shows a high single lamp on a decorative lyre support, a striped canopy and small flags. Painted signs run along the fence.

- [The Ferris Wheel, hand-colored photograph reproduced by Chicagology](https://chicagology.com/wp-content/themes/revolution-20/columbian/picturesquechicagoferriswheel.jpg) — Two striped flags fly at the axle bearings above a greenish arched shelter. A pale pointed tent, a striped canopy, flags and awnings surround the boarding area. Hand coloring is suggestive.

- [Street of Cairo, hand-colored view reproduced by Chicagology](https://chicagology.com/wp-content/themes/revolution-20/columbian2/picturesquechicagostreetofcairo.jpg) — Small displays hug the wall below projecting stories. Patterned textiles hang on the left. The central street is open to traffic.

- [The Midway, Looking East from Dahomey Village, Rijksmuseum RP-F-2001-7-897-107](https://commons.wikimedia.org/wiki/File:Gezicht_op_een_straat_met_landenpaviljoens_en_een_reuzenrad_op_de_World%27s_Columbian_Exposition_in_Chicago_in_1893_The_Midway,_looking_east_from_Dahomey_village_(titel_op_object),_RP-F-2001-7-897-107.jpg) — The approach to Vienna has tall single lamps along the south edge, flags, two low canopies and small forms at the street edge. The street center is visible all the way to the wheel.

- [Ferris Wheel from the West, Official Views, plate 105](https://commons.wikimedia.org/wiki/File:Ferris_Wheel--From_The_West_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_105.jpg) — Two broad trees appear beside the Kilauea exhibit. Flags stand above the roof lines. Projecting awnings, a low structure and the stairs of a two-story pavilion lead the eye toward the wheel.

- [Midway Plaisance and balloon, Library of Congress, LCCN 2006680017](https://commons.wikimedia.org/wiki/File:Midway_Plaisance_and_balloon,_World%27s_Columbian_Exposition,_Chicago,_Ill._LCCN2006680017.jpg) — View east from the western section with dark rectangular plots of grass, narrow posts, iron lamps, flags and a little stand. Trees rise behind the low buildings.

- [Far end of the Midway, historical photograph](https://commons.wikimedia.org/wiki/File:Far_end_of_the_midway.jpg) — Traffic enters between paired peaked tents. Large flags fly above them. The buildings and trees beyond frame the long approach.

- [Entrance at 60th Street, World’s Columbian Exposition lantern slide, Newberry Library 8739](https://commons.wikimedia.org/wiki/File:World%27s_Columbian_Exposition_lantern_slides,_Entrance_at_60th_Street_(NBY_8739).jpg) — Several small, light-colored ticket booths have dark window openings and low hipped roofs. Decorative lamp posts stand alongside much taller poles by the rail structure.

- [Stock Pavilion Building, historical architectural illustration](https://commons.wikimedia.org/wiki/File:Stock_Pavilion_Building_(3572762331).jpg) — A drawing shows regularly spaced young broadleaf trees and lanterns alongside low-bordered grass panels. Flags are on the roof. This illustration records design intent and does not confirm installation.

- [Anthropological Building, exterior photograph, S03 06 01 016 image 2160](https://commons.wikimedia.org/wiki/File:S03_06_01_016_image_2160.jpg) — A tall single lamp stands beside a low-edged grass panel across the walk. The facade and entrance steps face clear ground. Utility poles occupy the street edge.

- [Dairy Building, C. D. Arnold, World Columbian Exposition 1893 Views, plate 0058](https://commons.wikimedia.org/wiki/File:World_Columbian_Exposition_1893_Views_by_CD_Arnold_0058.jpg) — The camera faces a long open forecourt without planting or furniture on the dirt approach. The reconstruction keeps this frontage sparse.

- [Libbey Glass Company Factory, Toledo architectural illustration](https://chicagology.com/wp-content/themes/revolution-20/columbian/libbeyglassfactory.jpg) — The illustration places a sapling at the corner, low plantings along the edges of the path and tall flagpoles. It suggests landscaping, with no proof of species or installation.

Lamp and bench groups, flags and stalls follow the photographed sides of the Midway and the open space on the registered Union News plan. The centers, spacing, object counts and dimensions are estimates. The photographs span different dates, crowds and weather during the exposition.

The two flags and arched passage on the Ferris Wheel use the ground photograph, the colored photograph and Official Views plate 105. Color, proportions, stairs and the mirrored second canopy are reconstructed. The flag cantons are simplified.

The other canopy and booth types abstract several roof profiles. Ground flags suggest the vertical rhythm of flags seen overhead. Modern visitor routes and the original 1893 rail crossings share one scene grade.

Mature trees concentrate in the northern Midway plots, with smaller trees and a few nursery groups at the west entrance. Tree and shrub species, exact outlines and planting density are estimates. No plants obscure the open central axis.

The 60th Street booths inform both sides of the east railway approach. The Stock Pavilion and Libbey planting groups are lower-confidence readings of period drawings. South of the exhibition fronts the stock aisles, railway works and service yards remain largely open. The southern lamp spacing is extrapolated from the Anthropology photograph.

The low post and wire borders use short rope segments. The two tents near Cottage Grove reproduce the concave peaks, open sides and scalloped canvas hems of the western view. Twelve booths along the eastern approaches use the framed panels, ticket windows and low ventilated roofs in Newberry 8739. The photographs inform the building types. Their positions on the plan and the repetition of the 60th Street design across the railway approaches are estimates. The service booths near 67th Street retain the generic kiosk shape.

## Moorish Palace exterior

August Fiedler’s Moorish Palace faces the Midway just east of the Ferris Wheel. [Jewell Halligan’s photograph published in 1894](https://commons.wikimedia.org/wiki/File:Moorish_Palace_Facade.JPG) and the [view west toward the wheel](https://commons.wikimedia.org/wiki/File:Ferris_wheel_by_Moorish_Palace_(August_Fiedler_arch)_(cropped).jpg) show striped corner towers, arched upper galleries, canvas shades and a lettered entrance canopy. [Official Views, plate 98](https://commons.wikimedia.org/wiki/File:The_Midway,_From_Ferris_Wheel,_Looking_East_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_98.jpg) shows the octagonal drum and the dome’s rings, diamond lattice and ribs. The reconstruction fits these details to the existing three Union News plan footprints and their estimated height limits. The colors, bay spacing, lettering, side and rear elevations, and proportions of the towers and dome are estimates.

T-4953 rebuilt the palace from [plate 91](https://www.gutenberg.org/files/22847/22847-h/images/091.jpg), [plate 98](https://www.gutenberg.org/files/22847/22847-h/images/098.jpg) and the coloured ground plan. It fills the west part of the lot, 71 m by 32 m. Its walls are 15 m high, its two towers 29 m and its dome 39 m to the point, all measured with the solved cameras. The painted west wall reads GREATEST SHOW ON THE GROUNDS, CASTAN'S PANOPTICUM FROM BERLIN and MAZE. The same plan prints the Dutch Restaurant east of it, now a plain gabled building. The colours, the ground floor and the hidden sides are estimates, as are the height and doors of the restaurant.
