# The fair's west edge in 1933 (T-4399)

Between the Illinois Central and the exhibition buildings, from 16th to 31st Streets, the model showed open lawn. Three 1933 sources agree that this was the busiest ground outside the gates: parking, a service drive, the fence and the bridges over the railroad.

## Evidence

- **[Official Guide, printed pp. 142–143](https://archive.org/details/officialguideboo00centu/page/143/mode/1up)** (`century_of_progress_1933_official_guide`). "No vehicles except official ones are permitted in the Exposition enclosure. There is but one parking place immediately at the Fair grounds. This is an area lying from Sixteenth street to Eighteenth street, alongside and east of the Illinois Central tracks, with accommodations for approximately 7,000 cars." Commercial lots lay on the west side of the railroad. The Illinois Central suburban trains "disembark passengers conveniently near bridges thrown across its tracks for all entrances". Buses from the stations came to the Twelfth Street vehicular terminal and the 18th Street entrance. An advertisement on printed p. 180 offers all-day parking for 50 or 75 cents "within two blocks of an Entrance gate".
- **[April 1933 Sanborn plan](https://www.loc.gov/item/sanborn01790_190/)** (`sanborn_1933_century_progress`), images 2–4, along the lower (west) edge of each sheet. A line of fence marks labelled **STEEL FENCE** runs the whole west side from the Soldier Field corner to the 31st Street entrance. West of it an **INNER DRIVE** runs from Soldier Field to about 27th Street. Two openings in its west curb are labelled **ENTRANCE TO PARKING SPACE**, at image 2 pixel (2620, 7400) and image 3 pixel (3330, 7180). Along the sheet edge of image 2 the plan writes "[PARKING SPACE] BEYOND", so the lot itself is off the sheet. On image 4 the fence runs directly beside the **ILLINOIS CENTRAL R.R. TRACKS** and no drive is drawn. At 23rd and 31st Streets the plan marks a **STEEL WALK OVER DRIVE**.
- **[Koss panorama](https://www.loc.gov/pictures/item/2007663371/)** (`koss_century_progress_panorama_1933`), the left third. South of the labelled 18TH ST. BRIDGE, close rows of cars fill a lot between electrified tracks, with clear aisles, tall lamp poles and a tall pale pylon in the middle. More rows lie north of the bridge. The bridge is a thin lattice span on open cross-braced bents. Pale stairs descend from its east end toward low platform shelters. Along General Exhibits the fair's boundary is a long low wall of alternating light and dark panels.
- **[Kaufmann & Fabry panorama](https://www.loc.gov/pictures/item/2007663370/)** (`kaufmann_fabry_century_progress_panorama_1933`) shows the same two-tone boundary wall along Firestone and the 23rd Street approach.

## What the model builds and how

`tools/edges_1933.py` reads the pixel readings in `data/traces/century_progress_1933/edges_inputs.json`, turns them into local metres with the plan's registration (`registration.json`), and writes `renderers/web/js/edges-1933-data.js`. `renderers/web/js/edges-1933.js` builds from that file.

- **Fence.** The traced line, resampled every 3 m. Where the pen line falls on a walk the model already paves, the panel is set back toward the drive until it clears (at most 6 m). The fence is a walking barrier. T-4624 redraws the panels from the full Koss scan ([below](#the-fence-from-the-full-scan-t-4624)).
- **Inner Drive.** One 14 m carriageway set 3 m outside the fence. The April plan's name for it ends at 27th Street; since T-4610 the model carries it on, north to Grant Park and south to the South Entrance, on the July 1933 chart ([LAKE-SHORE-DRIVE.md](LAKE-SHORE-DRIVE.md)). The plan's two curbs and the tapering wedge between them are not traced.
- **Parking fields.** Two lots fill the ground between the railway ballast (plus 4 m) and the drive (less 3 m). The first runs from 16th to about 22nd Street, which takes in the guide's 16th–18th lot, the plan's 19th Street entrance and the Koss rows south of the bridge. The second, from 23rd to about 27th, is built on the plan's second entrance alone; the guide does not name it. Cars stand nose to nose in double ranks across the lot, 2.65 m apart, with 6.5 m aisles. About 5,200 cars are shown, at 82% and 60% occupancy. A pay booth stands either side of each entrance. The Koss pylon stands just inside the 19th Street entrance; its height (about 18 m) and form are read from the panorama, and its lettering is not legible. Lamp standards stand along every third aisle.
- **18th Street footbridge.** A lattice span 7.3 m above the highest ground under it, from 18th Street and Calumet to the lot beside the drive. It crosses the Illinois Central at chainage about 1267 m, in the gap the catenary already leaves for it. The bents stand where both legs clear every reconstructed track centre by 1.75 m. The tracks are dense west of the main line, so one span is 67 m and has a deeper girder there. Stairs go down at both ends and south to the 18th Street platform. Deck and treads are walkable.

## Limits and disagreements

- The guide gives one lot, 16th–18th. The Koss photograph and the plan's entrance at 19th put cars south of 18th Street as well. The model follows the pictures and the plan.
- The plan's sheet edge in image 2 lies at the model's Illinois Central centreline near 16th Street and about 60 m east of it at 23rd. The registration is anchored in the north, and the model's track layout is reconstructed, so the lot's west edge follows the model's ballast rather than the sheet edge.
- The layout of rows, the number of cars, their colours, the surface (shown as crushed stone), the booths and lamps are reconstructed.
- Not built here: the steel walks over the drive, attendants and drivers in the lot, and the commercial lots west of the railroad. Central Station and the 12th and 23rd Street bridges follow below (T-4418).

## The fence from the full scan (T-4624)

The owner saw "a run of alternating black and pale flat panels with no posts, rails or texture". The alternation is in both photographs; the black was not. Read on the Library of Congress master of the [Koss panorama](https://www.loc.gov/pictures/item/2007663371/) (19,820 px wide; the fence runs from about x 1,900 to 18,600):

| In the print | Where (px) | In the walk |
| --- | --- | --- |
| Panels about 2.8 times as long as high where the fence stands square to the camera (145 by 52) | x 9,350–11,300, y 2,740–2,800 | Two 3 m sheets to a panel, 2.25 m high (2.7 to 1). They were 3 m, half the length. |
| Two flat tones: near white, and a middle grey about as dark as the grass bank, nowhere black | the same | Cream and a grey-blue. |
| A thin pale capping along the top of every panel, on the darker ones too | x 11,190–11,810, y 2,480–2,680 | A pale turned-down capping. |
| Each panel keeps one slope and its top steps at the joint where the ground falls | x 10,300–12,000 | One slope to a panel, a step at the joint. |
| A faint upright seam near the middle of a panel; no post on the drive's side | x 11,470 | Sheets lap; posts and rails are on the fair's side only. |

The April plan's words STEEL FENCE give the material. No photograph shows the fair's side, or resolves the sheets close up. The posts, three rails (two on Light), raking stays, the 30-inch laps and rivets, the dust along the foot and the hue of the darker paint are reconstructed (L-1933-boundary-fence-4624). Along Firestone the print also shows a lower wire fence on pipe posts just inside the wall; it is not built.

## The fence between the two villages (T-4661)

Between N −4004 and N −4352 the fence and the drive no longer follow the April plan. The foot of every panel from x 16,150 to 17,820 of the Koss scan was put on the ground through the solved camera. The line lies 5 to 24 m nearer the lake than the plan's, and its panels come out 5.9 m long all the way along. The drive is about 8 m wider there. A second road with white guard posts runs to the west and joins it in a fork near 25th Street, and no cars are parked between the two. The working is in [SOUTH-MIDWAY.md](SOUTH-MIDWAY.md).

## Fair hardware (T-4436)

- **The 23rd Street opening.** The guide's 22nd Street car line "deposits passengers at the Twenty-third Street entrance" (p. 142), where the 23rd Street viaduct comes down. The plan draws no break in the fence here, so the opening is a reconstruction (`GATES` in `tools/edges_1933.py`, north −3827 to −3847). Two pylons stand at the jambs, with a bank of turnstiles in 1.2 m lanes between pipe rails and an exit gate at each end. Across the drive is a crushed-stone forecourt with two ticket booths and three lamps. `edges-1933-data.js` lists the fence panels removed for it under `fence_gaps` and the opening under `gates`. T-4442 adds the people who use it ([Visitors](VISITORS.md#the-23rd-street-entrance-in-use-t-4442)).
- **Parked cars.** Each car is an early-1930s closed sedan of the same size as before, with arched black fenders, round wheels, a nickel radiator and bumpers, and on Full lamps and a spare. The paint is chosen per car from 16 colours, about a third of them black. Far off, the car is a two-tone box. A cheap shader applies the instance colour only to the painted panels. T-4447 rounds it (the owner found it "still pretty blocky"): a body lofted through rounded sections with a rounded tail, a cabin leaning in to a crowned roof with rolled edges, a crowned hood running into a nickel radiator shell with a rounded top, crowned and skirted fenders swept to the running boards, wheels with hub caps, bullet lamps and bowed bumpers. It is about 2,600 triangles on Full and 720 on Light (was 790 and 360). The same car stands in the Prairie and Nash lots, the motor showrooms and, opened up, on the Chrysler test track (liberty L-1933-rounded-vehicles-4447). T-4572 goes round it again, because the owner still judged it blocky from 3 m and on a phone. The 10-sided Light wheel was under the count the shading can smooth, so it showed as a decagon; wheels are now turned in 14 sides on Light and 24 on Full, with a domed hub cap, a spoked centre, a rim and a tyre with a rounded wall and shoulder. The body is a two-door coach: its door and quarter windows are wound down, so the eye sees through the car to a front and rear bench in mohair, a dash and a steering wheel (the lots' mesh is opaque, so side glass could only be a dark panel). The windscreen and the oval back light stay glass, darker than the sky. Both tiers carry a rear spare with its tyre, round tail lamps on stalks, and a tail panel bowed in plan; Full adds window reveals, door cut lines and handles, hood louvres and a fabric roof insert. No trunk is drawn: a car that carries its spare on the tail has none. It is 4,192 triangles on Full and 1,142 on Light (was 2,574 and 722); the far box is unchanged at 28. The proportions describe the low two-door closed cars of 1932–33 in general (Ford, Chevrolet and Plymouth all built one); it is no particular make, and no photograph of a car in these lots was measured (liberty L-1933-car-fidelity-4572). One limit is not in the car: the lots choose each tile's level by the distance to the tile's centre, so a car at a tile's end can still be the far box at 3 m on a phone (asked of the lots' lane). T-4589 removes that limit. The owner, on a phone, still saw boxes, because a tile is 100 to 312 cars and its ends are 50 to 93 m from its middle. Every car now stands in its tile's far mesh, and the cars near the eye are taken out of it and drawn from a pool for each nearer level, nearest first, whatever tile they stand in: on Light the modelled car within 25 m and a plainer car to 70 m; on Full the best car within 20 m, the modelled car to 50 m and the plainer car to 120 m. The pools are refilled when the eye has moved 1.5 m. The plainer car is new, about 220 triangles: a hood narrower than the body, a cabin with a rounded roof and its black insert, four fenders over eight-sided wheels with pale hubs, running boards, a spare, lamps and bumpers, so a row at 30 to 100 m reads as cars. The far form gains a narrower hood (38 triangles, was 28). The modelled cars' windscreen, back light and side windows are glass in one transparent draw a level, tinted, with the cabin seen through it; the side windows are now drawn wound up. The Light car's fenders are turned in six chords where four left a facet at the crown (1,214 triangles, was 1,142). The cost fell: for a visitor in the middle of the biggest lot the cars were 804,000 triangles on Light and 3.9 million on Full, and are now at most 416,000 and 995,000 (tools/test_edges_1933.mjs holds them under 450,000 and 1.1 million); the draws are the 24 tiles as before, and two pools and a glass draw more on Light (three pools and two glass draws on Full) while a visitor is near the lots (liberty L-1933-lot-cars-near-4589).
- **18th Street footbridge.** The deck is a concrete slab between the girders, carrying the walks' cement texture. Two inner stringers and a floor beam every 3 m (6 m on Light) are visible from below.
- **Viaduct concrete.** The Roosevelt Road, 23rd Street and Seventh Street viaducts take the walks' cement texture at the same 10 ft board scale (`concreteUv` in `surroundings-1933.js`). The audit's "blue strip" at the foot of the Roosevelt ramp and of the show backs is not a material. Its pixels read (50, 78, 99) in shadow and (195, 189, 175) in sun on the same paving, while the shaded wall above stays neutral. It is the parapet's shadow on pale paving, lit only by the measured clear-sky fill (`SKY_FILL_UP` in `world.js`, blue to red about 4.2), and it is left as it is.
- **Water striping (not changed).** The horizontal streaks near the eye on the lagoon and the lake fall where the ripple map is magnified, about 2.7 cm a texel against a pixel footprint near 7 mm. That is not mip or anisotropy aliasing. A trial that flattened the ripple wherever one pixel spans a long or minified footprint left the SwiftShader frames unchanged. It is taken as SwiftShader-only until it is seen on a GPU.
- **Yards.** Sixteen more cuts of standing coaches stand on the yard tracks between 16th and 33rd Streets (approaches-1933.js). Each is at least 3.6 m from any other track centre and 15 m from the electric's run.

Run `python3 tools/edges_1933.py --check` from `chicago/4d` to confirm the module is current, the bridge's longest span and the row counts.

# Central Station, the viaducts and Grant Park (T-4418)

North of 16th Street the fair's visitors came through Central Station, the Illinois Central's terminal at Michigan Avenue and Roosevelt Road, and over the Roosevelt Road viaduct to the Field Museum and the north entrance. `renderers/web/js/surroundings-1933.js` builds the station, the viaducts at Roosevelt Road and 23rd Street, a stair to the 12th Street suburban platform, and Grant Park north of the terrain.

## Evidence

- **Rand McNally, 1893** (`rand_mcnally_1893_downtown_views`, read for `tools/south_station_1893.py`). Bradford Gilbert's station: 212 ft on the park front, 178 ft deep, the main roof 157 ft and the clock tower 225 ft high.
- **Detroit Publishing views, about 1900** (`detroit_publishing_illinois_central_depot`, Library of Congress LC-D4-13260, -34704, -34705, -70181, -12544). The north front, west to east: a nine-storey office block three bays wide under a hipped roof; the clock tower at its east end with corner turrets, dials and a steep pyramid roof; a long lower range with a large hipped roof. A big round carriage arch stands at the foot of the tower's west side. The park lies open to the north. Proportions were scaled from LC-D4-13260 against the 225 ft tower: the office cornice about 38.5 m, the tower's eaves about 54.5 m, the dials about 52 m.
- **Historic American Buildings Survey, IL-1106** (`habs_il_1106_illinois_central_station`), seven photographs by Jack Boucher, February 1971. They show the same order on the north front, the carriage arch with its canopy, and, at the south rear, umbrella platform canopies and no train shed.
- **Aerial photograph, 29 November 1938** (`ilhap_cook_1938_bwq_8_50`), about 0.7 m a pixel. The head house stands between Michigan Avenue (about 50 m west of it) and the tracks, its north face at about n −2103 (±7 m in the model's frame) and its south side on the road. Long narrow umbrella canopies run south of Roosevelt Road; there is no wide shed. The Roosevelt Road viaduct rises from Michigan Avenue along the station's south side, crosses the Illinois Central and comes down south-east toward the Field Museum. A second viaduct crosses the tracks at 23rd Street. Buckingham Fountain's pool is about 85 m across, with close groves either side of it.
- **Koss panorama, 1933** (`koss_century_progress_panorama_1933`). The span labelled "12TH ST. BRIDGE" is a long pale deck over the yards, ramping east toward the Field Museum. This is the evidence that the viaduct stood in the fair's summer.
- **Official Guide, 1933** (`century_of_progress_1933_official_guide`), p. 142: a "Twelfth Street Vehicular Terminal", a street car terminal at Twelfth Street, and the Twenty-second Street car line "which crosses the Twenty-third Street viaduct and deposits passengers at the Twenty-third Street entrance". P. 143: the suburban trains stop "near bridges thrown across its tracks for all entrances". (The guide's "Twelfth Street bridge" and its shop-lined "Twenty-third Street bridge" are the lagoon bridges inside the grounds, which the model already has.)
- **Chicago Public Library, "History of Grant Park, 1915–1930"** (`cpl_grant_park_history_1915_1930`). The South Park Commissioners "built a number of ornamental viaducts across the Illinois Central tracks"; Twelfth Street was renamed Roosevelt Road in 1919.
- **Chicago Park District** (`chicago_park_district_buckingham_fountain`): Buckingham Fountain, 1927, by Edward Bennett with Marcel Loyau and Jacques Lambert, twice the size of the Latona basin at Versailles.

## Where the head house stands: the disagreement and the ruling

Round 1 left two readings of the station's place. The 1893 model (`tools/south_station_1893.py`) puts the north face's middle at e 1248, n −2063, with its 660 ft shed running south from it. The 1926 USGS survey, which the 1933 background massing is cut from, draws five boxes about 55 m further west, between n −2076 and −2141.

The model follows the 1938 aerial and puts the head house at e 1189.5–1254.1, n −2147.75 to −2093.5 (the 1893 frontage and depth). The reasons:

1. The 1938 aerial is the only overhead picture of the building near 1933. It shows the head house with Michigan Avenue about 50 m to the west and the tracks to the east, and its south side on Roosevelt Road. The 1893 position puts the whole east half of the building on the 1933 model's ballast and its first two groups of tracks.
2. The 1893 shed would cross 1933 Roosevelt Road at grade. By 1933 Roosevelt Road was a viaduct over the tracks (Koss, 1938 aerial, CPL), and the 1938 aerial and the 1971 HABS photographs show umbrella canopies, not a shed. So no shed is built for 1933.
3. The USGS boxes sit in the right place west to east but their north edge is about 17 m too far north, and they are about 11 m too deep, against the aerial and the 1893 dimensions. They are removed by a reservation (`data/traces/century_progress_1933/surroundings_1933.json`, read by `tools/fair_mainland_1933.py`), which also keeps the survey's ink north of the station from being refitted into boxes, since the Detroit views show open park there.

The 1893 scene is left as it is; its position answers an 1893 question with an 1893 plan.

## What the model builds

- **Central Station.** The office block (e 1189.5–1207) to a cornice at 38.6 m and a hipped slate roof at 47.9 m, with a granite base, nine floors of paired windows on the park front and eleven bays down the west side. The tower (e 1207–1219), a metre proud of the front, with stone bands, turrets, three dials at 51.6 m and a pyramid to 68.6 m. The long range to the east (e 1219–1254) with walls of 16.5 m and a hipped roof to 26 m. The carriage arch beside the tower. Colours: dark red brick, terra cotta bands, grey granite and slate, from the photographs' tones; none is attested.
- **Roosevelt Road viaduct.** A 16 m deck (roadway and two walks) on the model's Roosevelt Road, 9.2 m over the rails, from Michigan Avenue to the Field Museum approach. The ramps climb at about 8.5% (west) and 6.4% (east); below 5 m they are filled between retaining walls, above it they stand open on concrete bents, kept off Indiana Avenue. Over the yards every column clears every track centre by 2.2 m. The tracks are dense where the viaduct crosses them, so the longest span is about 43 m. Concrete parapets and lamp standards every 24 m. The deck is walkable.
- **Foot of the Roosevelt ramp (T-4457).** The former museum walk began inside the raised earth and the stadium walk ran straight through it. In the [Burnham survey](../../../../data/traces/fairgrounds/1933/burnham-walks.json), follow the south walk of Columbus Drive to the bend at E 1458, N −2128. The 7.5 m stadium path passes beneath the last open span, between supports 294 and 307.5 m along the viaduct. On the south side, take the 6 m promenade east along the retaining wall. A short paved apron meets the south sidewalk where the ramp reaches grade. The crossing and apron are reconstructed around the model’s supports. The Koss panorama and the later aerial establish the viaduct and the museum approach but do not resolve these individual footways.
- **12th Street stair.** From the viaduct's south walk down to the north end of the 12th Street suburban platform, beside its own steps.
- **23rd Street viaduct.** A 14 m deck over the Illinois Central from a stair at the end of East 23rd Street, coming down by a ramp in the open ground between the two parking fields. Built on the same rules. The west end is a stair, not a ramp, because the street's end holds the Cermak transfer bus's turning loop (`cermak-transfer-1933.js`), and a ramp from there would have to run through it.
- **Grant Park.** Buckingham Fountain on the skirt north of the terrain, its pool, three tiers and four sea-horse groups; the groves either side of it, rows along Michigan Avenue and the park drives, and scattered trees on the lawns north of Roosevelt Road, all instanced.

### Central Station's walls (T-4574)

The round-7 audit found the head house "flat red boxes with slit windows". HABS IL-1106 photographs 1 to 3 (`habs_il_1106_illinois_central_station`) show brick in regular courses above a stone base, stone courses round the office block, a stone sill and head to each window, and round arches in stone rings over the tall windows of the upper floors and along the low range. The model now lays a running-bond brick tile (made in code, 8 by 2¼ inch bricks) on the brick faces, adds three stone courses to the office block, a sill and a head to its windows, and a half-round of glass in a stone ring over each tall window and over the low range's ground-floor windows. The count of arched bays, the floors they fall on and the brick's size and tone are not measured: the photographs show a taller arcade lower on the south rear than the model has on the park front. A camera solve on HABS photograph 1 would fix the floors and bays.

### The office block's arcade, the tower's shafts and the park trees (T-4590)

Round 8 read [HABS IL-1106 photograph 1](https://www.loc.gov/item/il0121/) (`habs_il_1106_illinois_central_station`, the north front and west side) itself, bay by bay, and rebuilt the office block to it.

- **The base** is two storeys of banded stone, not one: it carries the carriage arch to its crown and reaches about a quarter of the way to the cornice (9.4 m of 38.6 m).
- **The park front** is three tall arches side by side. Each is a recess holding five tiers of three windows, with a half-round light in a stone ring at its head (springing at 27.6 m). The carriage arch takes the base of the two arches nearest the tower.
- **The west side** has the same arch at its north corner and again further south, with plain windows between. The model puts an arch at each end and in the middle and three plain bays between each pair; the photograph shows the first arch, three plain bays and the second arch, and a later annex hides the rest.
- **Under the cornice** a row of small round-headed windows runs along both fronts, three over each arch.
- **The tower** has a round shaft on each corner from the base to a small cone above the clock, and three tall narrow lights to each face of the belfry below the dials.

The heights are fractions of the Rand McNally main roof read off the photograph along one vertical, not a camera solve; the bay widths, the count of bays on the west side south of the second arch, and the south and east sides are estimates (L-1933-central-station-arcade-4590).

**Grant Park's trees** were balls of twenty flat faces. Each crown is now rounded leaf masses, pushed in and out by a slow ripple, shaded smooth and paler above than beneath. The trees within 300 m of the station (232 m in the Light tier), which a visitor can walk under, take several masses each (six in Full, three in Light) and a loose outer layer of leaves round every mass; the far groves take one mass. Every crown carries a drawn sheet of small leaves, light over dark (made in code, no image file); on the near trees the gaps between the leaves are cut out, so the far side of the crown and the sky show through, and the outer layer keeps only the thickest clumps. The forms are reconstructed; no photograph of an individual park tree was read (L-1933-grant-park-crowns-4590).

The 23rd Street entrance's dressed booths are described in VISITORS.md (L-1933-fence-frames-4575). Its framed fence panels gave way to the fence of T-4624, whose frame is on the fair's side.

## Limits

- The terminal's own tracks, platforms and umbrella canopies were not built in this round; T-4424 builds them (below).
- The viaduct's width, height, ramps, bents, parapets and lamps, the 23rd Street viaduct's whole line, the stair, the station's colours, window count, roof pitches and the east range's details are reconstructed. No photograph of the viaducts' structure in 1933 was found.
- The 23rd Street viaduct ends in the open ground between the parking fields; T-4424 adds the plan's steel walk over the drive beside it (below). The guide's streetcars crossing it are not shown, and its line is straight along 23rd Street where the 1938 aerial bends it east-north-east.
- Grant Park north of the terrain is a far view on the flat skirt. Tree positions are read loosely from the 1938 aerial. T-4424 adds its drives, walks and lamps (below).
- A parked car more than 450 m off on Light (800 m on Full) is a plain ten-triangle block in its own paint, and the fence is drawn to 1,000 m (1,800 m) (T-4609).
- Images at images.chicagohistory.org were not used.

Run `node tools/test_surroundings_1933.mjs` from `chicago/4d` to check the station, the columns, the grades, the stair and the fountain.

# Central Station's platforms, Grant Park's drives and the 23rd Street steel walk (T-4424)

## Where the station's platforms were: the disagreement and the ruling

Round 2 left the station's head house without its tracks: the 1938 aerial (`ilhap_cook_1938_bwq_8_50`) shows the platforms directly south of the head house, and the model's reconstructed "Central Station west group" lay about 45 m further east, at a 4.3 m pitch with no room for a platform between its tracks.

Read again at full resolution (about 0.70 m a pixel, scaled between Michigan Avenue and the Field Museum's west wall), the aerial shows south of Roosevelt Road, between the buildings on Michigan Avenue's east side (to about e 1192) and the yard, a field of long narrow platforms with tracks and standing cars between them, about e 1192–1262, ending near 13th Street. Indiana Avenue does not run through it: its lane begins south of the station tracks, near 13th Street. The 1893 plan (`tools/south_station_1893.py`, Rand McNally) agrees on the relation: its 140 by 610 ft shed lies 26–74 m east of the head house's west wall, which in the 1933 frame is e 1215–1264. Both readings put the platforms where the model had Indiana Avenue's north end and a row of survey boxes, and neither puts them on the model's west group.

So the model keeps the surveyed west group as yard and coach tracks, and lays the station's own tracks beside it (`data/traces/century_progress_1933/surroundings_1933.json`, "station"; `tools/fair_mainland_1933.py` appends them after the surveyed groups so no other module's indices move):

- Six stub tracks at e 1221.8–1252.3, from buffer stops at the head house's south wall (n −2149.5) south under the Roosevelt Road viaduct to n −2290. A seventh, further west, is left out: the viaduct's west ramp, which climbs from Michigan Avenue, is too low over it.
- Four low concrete platforms between them, e 1214.65–1257.6, about 140 m long (the 1893 shed was 610 ft); the west one is a side platform under the ramp.
- Umbrella sheds over each platform from the viaduct's south side to n −2286: a row of posts down the middle, brackets and a butterfly roof draining to a centre gutter, 4.3 m to the gutter. The 1938 aerial and the 1971 HABS photographs show narrow sheds, not a wide shed. One reader's account (a comment on a railway blog, not cited) says the balloon shed was replaced about 1942; the aerial of 1938 is the nearer picture and is followed.
- A fan joining the stub tracks to a double-track lead that runs south-south-east between 13th and 14th Streets into the west group at about n −2560.
- Three trains stand at the platforms (`approaches-1933.js`).
- The street ends on the tracks are cut ("street_cut", applied in `tools/build_fair_context_1933.py`): Indiana Avenue now starts at 14th Street (the aerial starts it near 13th, but the model's lead runs on Indiana's old line between them), 13th Street stops 60 m short of the tracks, and Roosevelt Road at grade under its viaduct stops at the ramp's fill. The survey boxes are refitted around the new beds.

Limits: the number of tracks and platforms, their widths and lengths, the sheds' height, post spacing and lamps, and the whole throat are reconstructed. The model's yard as a whole lies 25–45 m west of the aerial at this latitude (Indiana's lane in the aerial is about e 1276, the model's 1255), so the throat crosses ground where the aerial shows a tall building south of 13th Street; the model's frame is kept.

## Grant Park's drives, walks and lamps

On the skirt north of the terrain, from the 1938 aerial read against Michigan Avenue and Roosevelt Road, and the CPL history of Grant Park (the South Park Commissioners' drives and ornamental viaducts of the 1910s and 1920s):

- The Illinois Central's tracks carry on north past the park beside Michigan Avenue, as fourteen tracks in two groups with room between them for bridge piers. The aerial shows a wide bundle here; the count and spacing are reconstructed.
- The Inner Drive at e 1440 (Columbus Drive from August 1933) (the aerial gives 1423 against Michigan Avenue and about 1458 against the fountain; the frame is not rectified), with walks and lamp posts, turning east at its south end along the Roosevelt Road viaduct's north side to the road past the Field Museum, as the aerial shows.
- Seventh Street (named Balbo Drive in 1934) carried from Michigan Avenue over the tracks on a viaduct, built by the same rules as the others, and on east through the park.
- Michigan Avenue continued along the park with its east walk; gravel cross walks meeting at Buckingham Fountain.
- Park lamp posts with a single globe about every 30 m. No photograph of the 1933 posts was used; their form is reconstructed.

- The Outer Drive by the lake and its half-moon before the Field Museum (T-4610, [LAKE-SHORE-DRIVE.md](LAKE-SHORE-DRIVE.md)).

Not built: the formal gardens' own paths and the rose gardens, the 1926 parking lot at Monroe Street.

## The steel walk over the Inner Drive at 23rd Street

The April 1933 plan writes STEEL WALK OVER DRIVE at 23rd Street. The model builds a footbridge at n −3880, in the open ground between the two parking fields where the 23rd Street viaduct comes down: a 29 m span over the 14 m Inner Drive and the fair's fence on two lattice trusses, 4.6 m over the roadway, with a straight stair at each end. Its place along the drive, its height, trusses, posts and stairs are reconstructed. The walk at 31st Street, which the plan also marks, is the east end of the 31st Street viaduct ([SOUTH-ACCESS.md](SOUTH-ACCESS.md)); the Inner Drive passes under it (T-4610).

The Western Midway boundary walk curves past the foot of the east stair. Its old line met the side of the flight at tread 19, too low to walk underneath. The revised 5 m path meets the bottom tread at E 2020.68 m across the full 2.6 m stair width. The forecourt lamps stand 27 m apart to clear the span. These dimensions describe the reconstruction. The April plan does not establish the exact paving or lamp positions.

Run `node tools/test_surroundings_1933.mjs` from `chicago/4d` to check the platforms, sheds, buffer stops and clearances, the drives, lamps and trees, the Seventh Street viaduct and the steel walk. `node tools/test_gallery_walks_1933.mjs` follows the boundary walk, climbs and descends both flights in each direction and checks that the fence still stops a visitor at ground level.


# The Oakwood Boulevard approach at 39th Street (T-4434)

The fair's south end was reached over Oakwood Boulevard (39th Street). `south-access-1933.js` already carried it over the Illinois Central on a viaduct to the lakeside turn, and from the turn north to the South Entrance, on the road axis of the registered July 1933 Lake Survey chart (`us_lake_survey_chicago_harbor_july_1933`, with the Rand McNally fair-season road map); see [SOUTH-ACCESS.md](SOUTH-ACCESS.md).

## Evidence looked at again

- **April 1933 Sanborn plan** (`sanborn_1933_century_progress`). Image 5 ends at the South Entrance; Oakwood Boulevard and its crossing lie beyond the sheet (the source record says it does not give the 39th Street crossing). It adds nothing to the approach.
- **Official Guide** (`century_of_progress_1933_official_guide`). Its concessionaire list puts the Ukrainian exhibit at the "Thirty-ninth Street entrance", the gate the model builds as the South Entrance; p. 143 says the Illinois Central's suburban trains stop "near bridges thrown across its tracks for all entrances".
- No photograph of the Oakwood viaduct in 1933 was found.

## What the model adds

- **Lamp standards** along the Oakwood viaduct and the approach to the South Entrance, staggered every 24 m: on the parapet where the deck is raised and at the walk's edge where it is not, by the same rule as the Roosevelt Road and 23rd Street viaducts (a concrete base, a steel post, a lantern at about 6 m). Their form and spacing are reconstructed. The deck keeps its two 1.1 m walks.

## Not built

- **An Illinois Central stop at 39th Street.** The guide implies a station near every entrance, but the model's suburban service stops only at 12th, 18th and 23rd Streets, and no plan or photograph of a 1933 platform or stair at Oakwood was found; adding one means a new stop in `rail-service-1933.js` and its timetable.
- **Anything more at the city end** (a plaza, booths or signs at the foot of the ramp): no source shows it.
