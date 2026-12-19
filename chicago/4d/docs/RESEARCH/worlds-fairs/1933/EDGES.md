# The fair's west edge in 1933 (T-4399)

Between the Illinois Central and the exhibition buildings, from 16th to 31st Streets, the model showed open lawn. Three 1933 sources agree that this was the busiest ground outside the gates: parking, a service drive, the fence and the bridges over the railroad.

## Evidence

- **[Official Guide, printed pp. 142–143](https://archive.org/details/officialguideboo00centu/page/143/mode/1up)** (`century_of_progress_1933_official_guide`). "No vehicles except official ones are permitted in the Exposition enclosure. There is but one parking place immediately at the Fair grounds. This is an area lying from Sixteenth street to Eighteenth street, alongside and east of the Illinois Central tracks, with accommodations for approximately 7,000 cars." Commercial lots lay on the west side of the railroad. The Illinois Central suburban trains "disembark passengers conveniently near bridges thrown across its tracks for all entrances". Buses from the stations came to the Twelfth Street vehicular terminal and the 18th Street entrance. An advertisement on printed p. 180 offers all-day parking for 50 or 75 cents "within two blocks of an Entrance gate".
- **[April 1933 Sanborn plan](https://www.loc.gov/item/sanborn01790_190/)** (`sanborn_1933_century_progress`), images 2–4, along the lower (west) edge of each sheet. A line of fence marks labelled **STEEL FENCE** runs the whole west side from the Soldier Field corner to the 31st Street entrance. West of it an **INNER DRIVE** runs from Soldier Field to about 27th Street. Two openings in its west curb are labelled **ENTRANCE TO PARKING SPACE**, at image 2 pixel (2620, 7400) and image 3 pixel (3330, 7180). Along the sheet edge of image 2 the plan writes "[PARKING SPACE] BEYOND", so the lot itself is off the sheet. On image 4 the fence runs directly beside the **ILLINOIS CENTRAL R.R. TRACKS** and no drive is drawn. At 23rd and 31st Streets the plan marks a **STEEL WALK OVER DRIVE**.
- **[Koss panorama](https://www.loc.gov/pictures/item/2007663371/)** (`koss_century_progress_panorama_1933`), the left third. South of the labelled 18TH ST. BRIDGE, close rows of cars fill a lot between electrified tracks, with clear aisles, tall lamp poles and a tall pale pylon in the middle. More rows lie north of the bridge. The bridge is a thin lattice span on open cross-braced bents. Pale stairs descend from its east end toward low platform shelters. Along General Exhibits the fair's boundary is a long low wall of alternating light and dark panels.
- **[Kaufmann & Fabry panorama](https://www.loc.gov/pictures/item/2007663370/)** (`kaufmann_fabry_century_progress_panorama_1933`) shows the same two-tone boundary wall along Firestone and the 23rd Street approach.

## What the model builds and how

`tools/edges_1933.py` reads the pixel readings in `data/traces/century_progress_1933/edges_inputs.json`, turns them into local metres with the plan's registration (`registration.json`), and writes `renderers/web/js/edges-1933-data.js`. `renderers/web/js/edges-1933.js` builds from that file.

- **Fence.** The traced line, resampled every 3 m. Where the pen line falls on a walk the model already paves, the panel is set back toward the drive until it clears (at most 6 m). The panels are 2.25 m high and alternate light and dark. Height, panel width and colours are estimates. The fence is a walking barrier.
- **Inner Drive.** One 14 m carriageway set 3 m outside the fence, ending at 27th Street. The plan's two curbs and the tapering wedge between them are not traced.
- **Parking fields.** Two lots fill the ground between the railway ballast (plus 4 m) and the drive (less 3 m). The first runs from 16th to about 22nd Street, which takes in the guide's 16th–18th lot, the plan's 19th Street entrance and the Koss rows south of the bridge. The second, from 23rd to about 27th, is built on the plan's second entrance alone; the guide does not name it. Cars stand nose to nose in double ranks across the lot, 2.65 m apart, with 6.5 m aisles. About 5,200 cars are shown, at 82% and 60% occupancy. A pay booth stands either side of each entrance. The Koss pylon stands just inside the 19th Street entrance; its height (about 18 m) and form are read from the panorama, and its lettering is not legible. Lamp standards stand along every third aisle.
- **18th Street footbridge.** A lattice span 7.3 m above the highest ground under it, from 18th Street and Calumet to the lot beside the drive. It crosses the Illinois Central at chainage about 1267 m, in the gap the catenary already leaves for it. The bents stand where both legs clear every reconstructed track centre by 1.75 m. The tracks are dense west of the main line, so one span is 67 m and has a deeper girder there. Stairs go down at both ends and south to the 18th Street platform. Deck and treads are walkable.

## Limits and disagreements

- The guide gives one lot, 16th–18th. The Koss photograph and the plan's entrance at 19th put cars south of 18th Street as well. The model follows the pictures and the plan.
- The plan's sheet edge in image 2 lies at the model's Illinois Central centreline near 16th Street and about 60 m east of it at 23rd. The registration is anchored in the north, and the model's track layout is reconstructed, so the lot's west edge follows the model's ballast rather than the sheet edge.
- The layout of rows, the number of cars, their colours, the surface (shown as crushed stone), the booths and lamps are reconstructed.
- Not built here: the steel walks over the drive, attendants and drivers in the lot, and the commercial lots west of the railroad. Central Station and the 12th and 23rd Street bridges follow below (T-4418).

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
- **12th Street stair.** From the viaduct's south walk down to the north end of the 12th Street suburban platform, beside its own steps.
- **23rd Street viaduct.** A 14 m deck over the Illinois Central from a stair at the end of East 23rd Street, coming down by a ramp in the open ground between the two parking fields. Built on the same rules. The west end is a stair, not a ramp, because the street's end holds the Cermak transfer bus's turning loop (`cermak-transfer-1933.js`), and a ramp from there would have to run through it.
- **Grant Park.** Buckingham Fountain on the skirt north of the terrain, its pool, three tiers and four sea-horse groups; the groves either side of it, rows along Michigan Avenue and the park drives, and scattered trees on the lawns north of Roosevelt Road, all instanced.

## Limits

- The terminal's own tracks, platforms and umbrella canopies are not built. The 1938 aerial puts the terminal platforms directly south of the head house (about e 1185–1270); the model's reconstructed station tracks lie about 45 m further east and at a 4.3 m pitch that leaves no room for platforms between them. Moving the yard is outside this ticket.
- The viaduct's width, height, ramps, bents, parapets and lamps, the 23rd Street viaduct's whole line, the stair, the station's colours, window count, roof pitches and the east range's details are reconstructed. No photograph of the viaducts' structure in 1933 was found.
- The 23rd Street viaduct ends in the open ground between the parking fields; the plan's steel walk over the drive to the gate is not built. The guide's streetcars crossing it are not shown, and its line is straight along 23rd Street where the 1938 aerial bends it east-north-east.
- Grant Park north of the terrain is a far view on the flat skirt: no paths, drives, the 1926 parking lot (at Monroe Street, far to the north) or lamp posts. Tree positions are read loosely from the 1938 aerial.
- Images at images.chicagohistory.org were not used.

Run `node tools/test_surroundings_1933.mjs` from `chicago/4d` to check the station, the columns, the grades, the stair and the fountain.
