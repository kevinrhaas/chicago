# Walking the 1933 fair

The audit numbers belong to the [survey at 9cf15bd080](https://github.com/kevinrhaas/chicago/tree/9cf15bd0805299f398f3f5a03e719b6c85452869/chicago/4d/data/traces/fairgrounds/1933). Count from 1 across Burnham, Lagoon and South in that order, including polygon features. That gives 370 features and 292 lines. The current survey includes two additional lines. Loading aprons are areas. The tests identify previously flagged routes by name so that a new court cannot silently change the route under test.

For all 294 lines, including the 59 below, the check starts the walker at one endpoint and turns it toward successive bends, keeping the visitor on foot. It repeats from the other end with the same walls, decks, booths and terrain. The checks cover both detail settings. See [the regression test](../../../../tools/test_fair_routes_1933.mjs). The alignment is a reconstruction. A successful traversal establishes continuity in the model. It cannot establish that a lane was open to ticket holders on July 1.

![Previous and revised alignments of the General Exhibits walk](western-walk.png)

The western walk measured 393.15 m. The old line passed through 258.22 m of the long west building and 275.92 m of the whole group. The 392.83 m replacement intersects **zero metres** of those walls. The drawing shows the new building outlines and compares both lines at the same scale.

## Approaches revisited after the photographic audit

The [December review](https://github.com/kevinrhaas/chicago-tickets/blob/7ddff1cdffcf01d9554c5b90fdfe20e05750429e/T-4250-4499/T-4454-audit-the-1933-fairgrounds-and-surrounding-chica.md) found 26 stops on 16 routes per detail setting. Four of those routes were on the original list of 59. Test all 294 survey lines and 129 rounded variants in both directions, or 846 traversals per setting.

* [Roosevelt Road and 23rd Street](EDGES.md) have three revised walks. Check the embankment, the crossing under the bridge, the stair landing and the steel deck above the fence.
* The [washrooms path](MIDWAY.md) takes two rounded corners. Check both directions and both nearby destinations. Walk 242 takes the wider aisle at [Oriental Village](VILLAGE.md) to avoid a gap measuring only 1.26 m.
* Eleven viewing positions sit 2.75 m back from their walls. This leaves room for the walker’s 2.5 m facing clearance and still joins the surrounding pavement. The Press Club routes share their meeting point. The ground-level wall outlines and the viewing clearance remain in force.

## Round 9: the walk in, and the coaches (T-4606)

`tools/test_fair_routes_1933.mjs` had gone red. It named three walks and a crossing, and it is green again on both detail settings: 298 lines and 130 rounded variants, each walked both ways.

* **North Entrance to the bridge.** The line ran through the centre of the plaza, where the guide (p. 195) and the View Book (PDF p. 10) put the round loudspeaker stand that [T-4590](ENTRANCES.md) built. The stand's place is supported and the straight line was a reconstruction, so the line moved: it leaves the west side of the plaza, rounds the stand on the north between its steps and the flag poles, passes between two poles on the east and goes on to the bridge as before.
* **The stand itself.** It stopped a visitor dead: walking straight ahead from the start, the eye met its edge head on and stayed there, because the stand was solid only as a floor too high to step onto. Its hedge ring is now a round part of the North Entrance record, so a visitor is turned aside and slides past, as at any round wall. The test walks it: from the start, straight ahead, to the far side of the flag circle.
* **Lakefront walk behind Enchanted Island, 31st Street arrival walk, Viaduct crossing to General Motors.** Nothing is built across them. Each was blocked by a Greyhound coach at its stop. The coaches move: one stands about fourteen seconds and drives on. The test's clock stands still, so it now walks without the vehicles that move, and only those.
* **Agriculture hall terrace.** Round 9 drew the hall's two outside stairs from the guide (p. 75). The foot of the southern one came down on this walk's estimated line, so the line steps 3 m toward the lagoon round it.

The test takes about two minutes a setting (`--light` or `--full` runs one alone).

## Curbs and corners

At Shedd and Adler the paired circuits follow the bends continuously, including where the survey closes each ring. In the gardens and on the shore walks, arcs meet the straight sections tangentially. Of the 294 lines, 129 use these rounded joins. That group and the 59 routes flagged in the audit are different selections. Front steps, rectilinear courts and bridge abutments keep their own corners. Inferred maximum radii are recorded on each affected walk. Adjacent turns share the available length, and the original survey points must remain within the paved width. The resulting surface is still clipped to level land, banks, walls and street edges.

The second pass added tangent arcs to 69 walks. The surveyed lines total 10,004 m before rounding and 9,968 m with the bends. Every original point lies within a third of the nominal width of the new centerline. The radii are inferred from the width and available space. The maps establish the alignments and neighboring structures but do not measure the individual curb radii.

| Survey | Walks added | Bends to compare at walking height | Corners left square |
| --- | ---: | --- | --- |
| [Burnham, Sanborn 1](https://www.loc.gov/resource/g4104cm.g017901933/?sp=1) | 13 | South of Shedd, the Avenue of Flags and the beach approaches | Field Museum perimeter terrace |
| [Lagoon, Sanborn 2](https://www.loc.gov/resource/g4104cm.g017901933/?sp=2) and [3](https://www.loc.gov/resource/g4104cm.g017901933/?sp=3) | 44 | Sixteenth Street entrance, General Exhibits west walk, Electrical promenade, Enchanted Island entrance and Flying Turns bypass | Hall of Science stair walk and the Court of States perimeter |
| [South, Sanborn 4](https://www.loc.gov/resource/g4104cm.g017901933/?sp=4) and [5](https://www.loc.gov/resource/g4104cm.g017901933/?sp=5) | 12 | Maya Temple circuit, General Motors kiosk approach and garden near Travel and Transport | Chrysler viewing steps and the Pageant aisles |

Run `python3 tools/test_fair_bends_1933.py` for the tangent and clearance checks, `node tools/test_paving_data_1933.mjs` to compare the encoded vertices and faces with the uncompressed compiler output, and `node tools/test_fair_routes_1933.mjs` for the pedestrian test. The last test walks both the original tangents and the new curved centerlines. Fitting the surveyed circle at Shedd keeps the south stair wall clear of the walker. At forks, the inside curb rounds into the adjoining path. Separate walks retain the strip of ground between them.

## The museums and Court of States

At the Field Museum the outer terrace passes beyond both projecting stairs. The north entrance loop skirts the [stationary auto-liners](GREYHOUND.md). At Shedd and Adler the lower paths pass the foot of the stairs. The esplanade walk follows the north side of the twelve pools. Both paths remain open.

[Sanborn 1](https://www.loc.gov/resource/g4104cm.g017901933/?sp=1) shows a continuous north range around the Court of States. The facing arch on the [court elevation](FEDERAL.md) is insufficient evidence for a passage through the range. The reconstructed northern route uses the lake walk and enters at the east opening. From the south, follow the outer perimeter to the gap in the southern range. The western walk ends at the rotunda facade. These longer routes use visible gaps and avoid making the halls permeable.

## General Exhibits and the lagoon walks

In the [April 1933 Sanborn survey, image 2](https://www.loc.gov/resource/g4104cm.g017901933/?sp=2), follow the yellow band linking General Exhibits wings 1–4. The long west section carries a second-story mark and a 28-foot annotation. The short transverse bays are marked 32 feet. The note below the fence describes the second floors. The 16-foot band on the court side shares the building envelope. The survey gives no evidence of a public outdoor passage down the middle of the two-story section. The back lane occupies the white space between the exterior wall and the fire department, store, carpenter and electrical shop and fence. The map supports the lane’s location. Its paving, unrestricted visitor access and width are estimates.

The original reconstructed 393 m western walk ran 258.22 m inside the long western section alone. The corrected line passes the backs of the halls, rounds the oval and reaches the Garden of Comfort. Two points at (2079.2, 6270.96) and (2140, 6256) in the 6342 × 7605 image join the 28-foot roof to its shorter neighbor beneath the transverse hall. These are construction points, the first interpolated on the existing segment. They close three spurious openings totaling 167.5 m² while changing the outside envelope by under 0.01 m².

Two distinct routes lead south from the Hall of Science. The drive-side route skirts the Time–Fortune pool, beds, concession and Blue Ribbon frontage. The waterside walk passes the Lido dining area, the restaurant garden and the Hall of Religion tower. Sanborn labels the strip beside the long wing “Terrace” and marks the assembly hall plan as provisional. The model estimates the dry alignment, including the narrowest passages along the sloping bank. It also keeps the southern walk outside the chapel. The 23rd Street paths pass between the ticket counters through the roofed gaps on the same sheet. The [1933 Official Guide, pp. 78–82](https://archive.org/details/officialguideboo00centu) describes the planting and the Hall of Religion.

Run `node tools/test_gallery_walks_1933.mjs` after regenerating the context. The test follows each corrected line without repositioning the walker at bends, in both directions on both detail settings.

## Electrical Group, Water Gate and Enchanted Island

[Sanborn, April 1933, sheet 2](https://www.loc.gov/resource/g4104cm.g017901933/?sp=2) distinguishes the landing between two west pylons, the open side of the semicircular court, the northern cluster of four towers, the two long oblique children's galleries, the theater and the circular Mountain. The [Official Guide, printed pp. 53–54, 57 and 122](https://archive.org/details/officialguideboo00centu/page/n60/mode/1up) describes a wide stair at the Water Gate leading to an enclosed hall. A separate fountain surrounded the shaft of the 70-foot canopy. The Communications Garden had a shallow reflecting pool. [Hildreth Meière's commission archive](https://www.hildrethmeiere.org/commissions/century-of-progress-communications-court-pool) shows a circular basin with a low rim and a painted design. The artwork remains to be reconstructed. The model shows static jets in the canopy basin only.

The visible rims and the visitor obstacles use the same polygons. The two diameters (17 m and 11.6 m), finishes, number of jets and height of the coping are estimates. The water entrance has a low landing and 15 treads dimensioned for the local bank and the mapped gap. The flight reaches the threshold of the closed hall. Access to the fountain follows the west promenade. The landing spans the low bank where the paving compiler omits sloping ground. Short sections of the approach still cross grass. The estimated stair treads and threshold have no measured historical dimensions.

The revised centerlines pass the Edison Memorial on its south edge and follow the outside of Radio and the tower group. The children's entrance passes between the west gallery and the circular stand, then meets Magic Mountain. The theater approach follows the passage between the two long galleries and connects to the western route and the lakeside. The Venetian mainland walk ends at the start of the bridge deck, with a small terrace reaching the launch gangway on the lagoon side.

Checks in both detail modes used the terrain sampler, district meshes, footprints and walker. All 16 Water Gate deck surfaces agreed with the mesh. The tests walked 18 centerlines, the stair and the landing-to-launch connection in both directions at walk and sprint speed. Both basin rims stopped approach from the west. The approach test at the Venetian landing covers land only. The boat and bridge assemblies have separate checks.

## Midway and southern walk corrections

The [April 1933 Sanborn atlas](https://www.loc.gov/resource/g4104cm.g017901933/?sp=3) shows the building lines and gaps. The lines on the ground are reconstructed routes through that space. They are estimates where the map omits paving, and some passages near the lagoon remain grass where the pavement builder clips the bank.

- [Sheet 3](https://www.loc.gov/resource/g4104cm.g017901933/?sp=3) places the western village court inside two rows of buildings, with the central passage between concession ranges. The lakeside route skirts the restaurant range and Dance Ship. The walk at the Miniature Village uses the lane beside the shooting gallery, and the Paris approach follows the outside of the gateway. Both gateways are solid in this model. See the [1933 guide, pp. 217–218](https://archive.org/details/officialguideboo00centu/page/n230/mode/1up) and [Newberry 415868](https://collections.carli.illinois.edu/digital/collection/nby_teich/id/415868) for the attractions. South of the Fort, the route separates the sample house front walks from the path on the lagoon side.
- [Sheet 4](https://www.loc.gov/resource/g4104cm.g017901933/?sp=4) guides the Home Planning and General Motors terrace endpoints and the arc around the projecting Chrysler rotunda bays. [Sheet 5](https://www.loc.gov/resource/g4104cm.g017901933/?sp=5) guides the Pageant entrances and the landward walk beside the coaches in the rail display. The approaches end outside solid walls.

Thirty lagoon routes and twenty-seven southern routes were checked along every centreline against ground-level solid polygons and the water mask. Before subsequent site additions, the smallest gaps to these polygons and the mask were 0.54 m and 7.16 m respectively. The walker covered 9,325 m per tier on the 1933 heightfield, walking forward then sprinting in reverse with Full and Light collision geometry. This checks each line, not the full nominal paving width or the historical accuracy of its surface.

## Crosswalk to the 59 reported lines

The lengths follow the surveyed lines before rounding the bends, rounded to the nearest metre. A loop counts once. Several lines share parts of the same promenade.

| Audit ID | Survey | Route | Metres |
| --- | --- | --- | ---: |
| 005 | Burnham | Field Museum perimeter terrace | 778 |
| 101 | Lagoon | West pavilion promenade | 39 |
| 108 | Lagoon | South wing to General Exhibits | 106 |
| 111 | Lagoon | Court of Honor north portico walk | 46 |
| 118 | Lagoon | Walk from the Hall of Science to Religion | 449 |
| 129 | Lagoon | Hall of Religion tower path | 14 |
| 135 | Lagoon | General Exhibits gallery walk 5 | 54 |
| 140 | Lagoon | General Exhibits western gallery | 393 |
| 141 | Lagoon | Garden of Comfort link | 104 |
| 144 | Lagoon | Garden of Comfort rear path | 89 |
| 145 | Lagoon | Sinclair and Firestone promenade | 125 |
| 150 | Lagoon | Diorama and restaurant walk | 216 |
| 159 | Lagoon | Twenty-third Street main gate | 150 |
| 162 | Lagoon | Federal entrance terrace walk | 27 |
| 164 | Lagoon | North approach to Court of States | 104 |
| 167 | Lagoon | Northern court passage | 318 |
| 170 | Lagoon | Court of States perimeter | 462 |
| 174 | Lagoon | South walk to the Government Building | 280 |
| 182 | Lagoon | Picnic grounds west approach | 132 |
| 188 | Lagoon | Electrical Group lagoon promenade | 665 |
| 190 | Lagoon | Edison Memorial south walk | 37 |
| 194 | Lagoon | Electricity north entrance axis | 80 |
| 201 | Lagoon | Enchanted Island entrance | 100 |
| 202 | Lagoon | Children’s theater approach | 109 |
| 204 | Lagoon | Children’s ride promenade | 84 |
| 214 | Lagoon | Venetian Bridge mainland landing walk | 72 |
| 218 | Lagoon | Midway gate northern link | 82 |
| 224 | Lagoon | Streets of Paris entrance | 84 |
| 225 | Lagoon | Streets of Paris south passage | 67 |
| 237 | Lagoon | Village central passage | 74 |
| 238 | Lagoon | Village restaurant walk | 101 |
| 239 | Lagoon | Village court on the west side | 138 |
| 242 | Lagoon | Lakeside village and rides route | 259 |
| 243 | Lagoon | Flying Turns approach | 87 |
| 244 | Lagoon | Fisher’s restaurant approach | 76 |
| 246 | Lagoon | Miniature village passage | 102 |
| 250 | Lagoon | Fort Dearborn approach | 121 |
| 254 | Lagoon | Wigwam and Lincoln Group approach | 113 |
| 256 | Lagoon | Fort pageant and show walk | 112 |
| 259 | Lagoon | Sample houses lagoon row | 151 |
| 260 | Lagoon | Sample residence lane | 118 |
| 267 | Lagoon | Storehouse passage | 18 |
| 268 | Lagoon | Carpenter shop passage | 6 |
| 271 | Lagoon | Games and amusement stands | 71 |
| 273 | Lagoon | Western sample house approach | 8 |
| 291 | South | Home Planning Hall terrace spur | 14 |
| 294 | South | Comfort station approach from the drive | 63 |
| 314 | South | General Motors north gallery | 67 |
| 319 | South | Chrysler exhibition terrace | 134 |
| 321 | South | Chrysler rotunda circuit | 169 |
| 322 | South | Chrysler entrance axis | 43 |
| 339 | South | Transport hall link to machinery field | 79 |
| 340 | South | Transport hall to track displays | 229 |
| 351 | South | Pageant north comfort station | 7 |
| 353 | South | Dome to pageant crossing | 25 |
| 357 | South | Comfort station and rail display approach | 32 |
| 360 | South | Transformer service path | 23 |
| 361 | South | Rail display end passage | 38 |
| 369 | South | South Entrance service walk | 64 |
