# Grand Basin, July 1893

The Republic looks west toward Administration across the basin. The Columbian Fountain faces back toward the Republic. The lower electric fountains flank the west end, each with a broad stone apron meeting the shore.

## Reading the plans

Use full-image pixels measured right and down from the upper left. The [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) measures 5,949 × 4,338. The [Raymond & Whitcomb plan](https://www.lib.uchicago.edu/e/collections/maps/chi1890/G4104-C6-2W95-1893-R2.html), corrected April 1, measures 3,795 × 2,616 at Zoomify level 4. Each reading estimates a symbol center. Apply the respective affine transform in the Jackson Park field notes to the row vector [column, row, 1], then subtract the common projected origin. Residuals below measure the straight-line distance from that reading to the adopted point in meters.

| Object | Union News px | Raymond px | Along / right, m | Union / Raymond residual, m |
| --- | --- | --- | --- | --- |
| Republic | 4712, 2756 | 2850, 1626.5 | 509.7 / 0 | 9.42 / 2.53 |
| Columbian Fountain | 4122, 3013 | 2513.5, 1775 | 129.5 / 0 | 5.66 / 5.90 |
| North electric fountain | 4103, 2892 | 2504.5, 1707.5 | 147.5 / −68.5 | 7.56 / 4.68 |
| South electric fountain | 4194, 3105 | 2557.5, 1826.5 | 147.5 / 68.5 | 5.89 / 3.84 |

The origin is the area centroid of the Administration footprint, (4716.8213, −12043.2403) in local east and north meters. The axis runs to the mean of the four inner Peristyle corners at the Water Gate, (5267.9085, −11813.0723). Use vertices 1 and 2 of the northern wing and 0 and 3 of the southern wing, counting from zero. The resulting bearing is 67.33157° clockwise from north. Apply the along offset on that bearing and the right offset 90° clockwise from it. Reverse the bearing for the Republic.

The Republic sits at the mean along-axis reading rounded to 0.1 m. The Columbian Fountain moves about 5 m lakeward to fit its 150-foot basin and the existing promenade. The electric pair shares one station near the bank, 1–7 m lakeward of the plan readings. This restores symmetry across a shoreline that represents the bank as straight segments. The source fits have RMS errors of 7.31 m for 11 Union controls and 6.21 m for 24 Raymond controls. The decimals preserve the reconstruction for testing. Several meters of historical uncertainty remain.

## Shore and forecourt

[Department of Works Drawing 489](https://www.chipublib.org/blogs/post/happy-birthday-frederick-law-olmsted/) distinguishes the Republic, the central fountain and the two circular electric beds. The latter match the round marks by the water. [Barrett, pp. 68–73](https://archive.org/details/electricityatco00barrgoog/page/68/mode/2up) confirms the pair and gives a 60-foot diameter for each bed. [Kilburn’s 1893 view from Agriculture](https://commons.wikimedia.org/wiki/File:Administration_building_and_fountains_from_Agricultural_building,_Columbian_Exposition_%28NYPL_b11707463-G90F186_129F%29.tiff) shows how a lower terrace extends past the electric bed to the water. The model estimates that terrace at 31 m across.

Two separate symbols with short approaches inland on Drawing 489 suggest bandstand positions. Compare [plate 26](https://commons.wikimedia.org/wiki/File:Band_Stand_At_Administration_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_26.jpg) and [plate 28](https://commons.wikimedia.org/wiki/File:Electricity_Building_And_Columbian_Fountain_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_28.jpg) of *Official Views*. The forecourt bandstands now stand 71 m along the axis and 76 m to either side, with their stairs toward Administration. The exact offsets, stair bearings and seating rows are estimates. Fifteen old balustrade sections crossed the fountain envelopes. Fountain rims and terrace rails replace them. For the paired views down the court, compare [plate 115 from Administration](https://commons.wikimedia.org/wiki/File:Court_Of_Honor_From_Administration_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_115.jpg) and [plate 17 from the Peristyle](https://commons.wikimedia.org/wiki/File:Looking_West_From_Peristyle_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_17.jpg).

## Ground checks

The water plane is 0.193 m, with flat paving at 1.718 m. Positive bank distances below place the center inside the water mask. Ground heights use bilinear sampling. The radius reserves a conservative circle for each model, including the flanking 3 m square column bases at ±22.86 m on the Columbian Fountain. Clearances measure from this circle to the nearer of the Court and North walk test centerlines and to the nearest furnishing envelope.

| Object | Signed bank distance, m | Ground, m | Radius, m | Walk gap, m | Furnishing gap, m |
| --- | --- | --- | --- | --- | --- |
| Republic | 29.75 | −2.807 | 10 | 48.31 | 17.10 |
| Columbian Fountain | 12.32 | −2.154 | 24.6 | 1.21 | 1.20 |
| North electric fountain | −0.63 | 0.314 | 15.5 | 10.97 | 1.58 |
| South electric fountain | 1.54 | −0.099 | 15.5 | 1.84 | 3.06 |

The Republic stands wholly in open water. All three fountains straddle the shoreline. Using the actual Columbian basin circle and two column squares increases the nearest walk gap to 2.95 m. As a separate plan check, clip the paved forecourt to 52–165 m along and ±100 m across. Exclude water, walls, the reserved circles and furnishing envelopes, allowing 0.7 m extra clearance around each. The remaining paving forms a single connected area containing all three western viewing positions. This checks access on the plan only.

## Measured on five plates

Plates 15, 17, 23 and 115 of Official Views were fitted together with the quays, columns and fountain left free and the surveyed halls fixed; plate 24 was fitted to the fountain. Cameras, residuals and differences are in [the view record](../../../../data/traces/fairgrounds/1893/landmark-views/court-of-honor.json). In metres along the axis and to the side:

- The walls of the Basin stand 47.3 m either side of the axis from 205 to 492, step in to 43.8 and close in a half circle of that radius about 500.
- The Columbian Fountain's centre is at **112**, not 129.5 as read from the plans. The model follows the photographs. Its stepped fall faces the lake.
- Four columns with ships' prows stand at about (144, ±87), (205.6, −79) and (213.8, 89.6). The south-west column stands about 8 m from its place, where the surveyed bridge and electric fountain leave room. Two more stood at the lake end (plates 12, 16, 115 and Campbell's view); the northern one is sighted, the southern one mirrors it.
- Three great flagstaffs stand in a row at 60.5.

The embankment described below was first built from Jackson's views. It now has the plates' plain wall, posts and rails, lawns, flower beds, lamps, landings and the beasts with their keepers. The west bank follows plates 24 and 115 since January 2027: open water reaches the lower steps of the Columbian Fountain and the wall under the stags ([distances](terrain/README.md#banks-moved-to-the-photographs)). Manufactures and Agriculture appear 4 to 14 m from their surveyed fronts in these fits; neither was moved.

## The canals' banks and the walks beside them

`canal-banks-1893.js` holds what stands beside the two canals and along the lagoon before Manufactures. From Official Views:

- Plate 21: the South Canal's wall with posts and two pipe rails, steps before Machinery, draft-horse groups, a ticket booth, and a walled bed with a balustrade and palms. The Colonnade between Agriculture and Machinery is in plates 19, 20 and 24.
- Plates 3, 5, 25 and 27: the North Canal's walls, steps, booths and lamps, the lawns with low chains, the beds before the halls, and the seated cat and bears on the north bridge. The bridge has single tall lamps on its roadway. Its piers read 1492 and 1892.
- Plate 2: the terrace at Manufactures' north-west pavilion with polar bears beside a broad flight.
- Plate 1: the thickets and the posts with pipe rails on the lagoon's west walk.

The walls follow the surveyed water. Plates 5, 21 and 25 put the bridges up to 20 m nearer Manufactures than the survey does, so the beds and booths are placed relative to the halls and banks that stand in the model. The ground is level behind each wall; a real drop of about 3 m to the water is 1.5 m here. Depths, intervals, planting and the side of each bank no plate shows are reconstructed.

## The embankment

The terrain carries every bank from the open ground to the bed over 8 m (`terrain_spec.json`, `bank_transition_m`), and its 2.5 m grid cannot hold a vertical face. So the Basin's balustrades stood at the foot of a lawn slope, about 0.2 m over the water, and the walkthrough audit of 2026-12-24 reported "grass slopes where it had a masonry embankment with balustrades and landings" (T-4612).

Three of William Henry Jackson's 1893 photographs show the edge:

- [Manufactures Building, from Casino](https://commons.wikimedia.org/wiki/File:Manufacturers_Building_from_Casino,_William_Henry_Jackson,_1893.jpg). A white wall rises straight from the water along the whole north bank, and the promenade and a lawn panel lie at its top. A gondola waits at a landing in the wall. In the foreground a balustrade runs between solid pedestals that carry potted plants and lamps, and a flight of steps goes down to the water between two returns of it.
- [North Front of Agricultural Building](https://commons.wikimedia.org/wiki/File:Agricultural_Building,_North_Front,_William_Henry_Jackson,_1893.jpg). The same wall runs along the south bank, low and white, with squat posts at intervals. A launch lies at steps before the central entrance, between two sculpture groups. On the near bank the paving reaches the water's edge behind a light rail, benches and two kiosks.
- [Water Gate and Peristyle, from Grand Basin](https://commons.wikimedia.org/wiki/File:Water_Gate_and_Peristyle,_from_Grand_Basin,_William_Henry_Jackson,_1893.jpg). At the east end the wall is panelled masonry, taller, with a balustrade and urn pedestals on its coping.

`renderers/web/js/basin-quay-1893.js` builds this at load from the 86 balustrade sections the scene already records round the Basin (`honor-details.json`). Each section is carried about a metre down the bank to the waterline. Under them stands a wall from the bed to the court's paving level (1.718 m, 1.5 m over the water), with a coping. A paved terrace runs from the wall back to where the ground reaches that level, 7 to 9 m. A solid pedestal closes each joint between sections. The record leaves three openings in the balustrade: before Agriculture's entrance, before the Manufactures portal, and at the north-east corner. Each takes a flight of nine steps that stands out from the wall to a landing 0.22 m over the water. Lamps, benches and urns that stood on the slope are set on the terrace. A visitor walks the terrace and the steps.

Reconstructed, with no section or working drawing held (L-1893-basin-quay-4612): the wall's height over the water, its coping and plain face, the terrace's width, the pedestals, and every dimension of the steps and landings. The photographs also show things the model does not yet draw: the north bank's edge is a light rail and posts in the long stretches, not a stone balustrade; the south bank has low posts on the wall; sculpture groups flank the landings. The canals keep their sloped banks.

## Water

`renderers/web/js/fair-water-1893.js` (T-4612) draws three things on the terrain's water. The halls are mirrored: the reflected ray meets each nearby building as a box on its recorded footprint, at its recorded height and wall colour, lit by the frame's sun, with the arcade bays of the larger halls. Jackson's view from the Casino shows the wall and the Republic's pier mirrored in the Basin in this way. A hall behind Wooded Island is not mirrored in the Lagoon in front of the island. A craft under way throws a bow wave and leaves a pale trail. Along earth banks the bed shows through the first half metre of water; the Basin, being walled, has none. How strongly the water mirrors, the ruffle of the image, the wake's shape and the shallows' colour are reconstructed (L-1893-water-mirror-4612). After dark the mirrored halls are dark shapes: the lamps on their cornices are not mirrored.

## Statue of the Republic · eastern Grand Basin

[Flinn’s *Official Guide*, 1893, pp. 40–41](https://archive.org/details/officialguidetow00flin/page/40/mode/2up) describes Daniel Chester French’s 65-foot figure facing the Administration Building. The model follows its account of old ivory on the face, neck and arms, with bronze and gilt on the drapery. The eagle and globe rest on her right hand, and the liberty cap rises above her left. The laurel wreath, breast ornament and cap follow the original fair sculpture. The later Jackson Park replica was excluded.

[William Henry Jackson’s 1893 photograph](https://commons.wikimedia.org/wiki/File:Statue_of_the_Republic,_William_Henry_Jackson,_1893_%28cropped%29.jpg) supplied the frontal silhouette, wing angles, arm positions, cascading folds and stepped pier. The [Library of Congress oblique view](https://www.loc.gov/pictures/item/90716433/) informed the forward reach. [*Official Views*, plate 17, looking west from the Peristyle](https://commons.wikimedia.org/wiki/File:Looking_West_From_Peristyle_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_17.jpg) shows the gathered mantle from behind.

For the working elevation, crop Jackson’s 3302 × 4191 image to 950 × 3020 at (1250, 780), then scale to 1470 pixels high. Taking the guide’s 65 ft as the distance from wreath to hem (rows 282–1004) gives 0.02744 m per pixel. With the water at row 1414, the model places the hem about 11.25 m and the cap about 38.4 m above water on a roughly 11 m square footing. Perspective limits these estimates. The pier dimensions, depth, face, fold profiles and tints are interpretations. The diadem lights are static.

## MacMonnies’ Columbian Fountain, 1893

The [Official Guide, pp. 38–40](https://archive.org/details/officialguidetow00flin/page/39/mode/2up) describes a circular basin 150 feet across, with two 50-foot columns bearing eagles. It identifies Columbia, the winged figures of Time and Fame, eight standing rowers and eight outriders on sea horses. It mentions dolphins behind the barge and jets surrounding it. These are the sources for the main dimensions and figure counts.

* [Official Views, plate 24](https://commons.wikimedia.org/wiki/File:The_Columbian_Fountain_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_24.jpg) shows the contrasting edges of the basin. Water falls over concentric steps on the lagoon side. A low balustrade separates the rear pool from the spectators. The same view shows the profile of a column and its eagle.
* [William Henry Jackson, from the south](https://commons.wikimedia.org/wiki/File:MacMonnies%27_Fountain,_From_The_South,_William_Henry_Jackson,_1893.jpg) guided the rising prow, high stern, projecting rowers’ platforms, carved oars, tall pedestal, crescent throne and scarf. The seated Columbia faces along the barge. Fame sounds the trumpet at the prow and Time holds a steering oar at the stern.
* [Jackson’s rear view](https://commons.wikimedia.org/wiki/File:MacMonnies_Fountain,_Rear_View,_William_Henry_Jackson,_1893.jpg) provides the stern inscription, circular ornament, swags, putti and the triton lifting a child. [Jackson’s view from Grand Plaza](https://commons.wikimedia.org/wiki/File:MacMonnies%27_Fountain,_from_Grand_Plaza,_William_Henry_Jackson,_1893_%28cropped%29.jpg) shows nearby water figures, low arcs and taller plumes.
* [Newberry Library, lantern slide 8724](https://commons.wikimedia.org/wiki/File:World%27s_Columbian_Exposition_lantern_slides,_Columbian_Fountain,_Section_Fronting_on_Lagoon_%28NBY_8724%29.jpg) shows paired rearing horses with swept manes, fish tails, riders leaning back, and alternating narrow and wide treads beneath falling water.
* [Barrett, Electricity at the Columbian Exposition, p. 73](https://archive.org/details/electricityatco00barrgoog/page/73/mode/1up) records that the proposed underwater electric illumination was abandoned. The separate electric fountains were distinct installations.

The model treats 150 feet as the outside diameter of the masonry and 50 feet as the nominal height from the approach to the eagle’s perch. Column centres are 22.86 m either side of the centreline. The upper pool is 2.35 m above basin water, the rear lip 2.40 m and the eagles reach 18.55 m. The barge points toward the Republic. These elevations, the roughly 17 m hull length, ornamental carving, poses, colours, rear group spacing, six dolphins and individual jet paths are estimates. The monochrome photographs do not establish colours. The spillway uses alternating tinted faces and pale crests. The sprays use the shared jet emitter.

Before the additional rail and spray work below, the geometry check produced 34,236 triangles and 56 jets at Full detail, 12,724 triangles and 18 jets at Light detail, with identical bounds and no zero-area triangles. The original Light model omitted the inscription strokes, reins, some ornament and secondary sprays. Both levels now show the [raised lettering and revised sculpture](COURT-SECTIONS.md).

## Stieringer’s two electric fountains

The two circular beds flanking the MacMonnies fountain show their rockwork and jet mouths by day. The evening display groups the jets into a central geyser and curtain, six smaller geysers and twelve outer clusters. The red, blue and yellow arrangement is an example the period engineer described. The central MacMonnies group had a separate lighting history.

- John Patrick Barrett, [*Electricity at the Columbian Exposition*](https://archive.org/details/electricityatco00barrgoog) (Chicago, R. R. Donnelley & Sons, 1894), pp. 68–70, 72–73. Barrett identifies designer L. Stieringer and describes the west-end pair, the nineteen arc lamps under each deck, 28-inch reflectors and six screen colors. [Page 72](https://archive.org/details/electricityatco00barrgoog/page/72/mode/1up) describes the three color controls and valve cues. [Page 73](https://archive.org/details/electricityatco00barrgoog/page/73/mode/1up) gives each basin a 60-foot diameter (18.288 m), nineteen composite groups, 1,710 reported orifices, blast-furnace slag over the holders and a reduced nozzle specification after pump difficulties. It also records that the proposed internal lighting for MacMonnies was abandoned and searchlights illuminated the sculpture.
- John J. Flinn, comp., [*Official Guide to the World's Columbian Exposition*](https://archive.org/details/officialguidetow00flin/page/40/mode/1up), Hand Book Edition (Chicago, Columbian Guide Company, 1893), p. 40, describes the quiet daytime beds, two rings and a nominal 150-foot stream (45.72 m). [Page 172](https://archive.org/details/officialguidetow00flin/page/172/mode/1up) says night sessions varied by week.
- B. W. Kilburn, [*The Great Fountain from Machinery Hall*](https://commons.wikimedia.org/wiki/File:The_Great_Fountain_from_Machinery_Hall._Columbian_Exposition_%28NYPL_b11707463-G90F186_025F%29.tiff), 1893, no. 7965, NYPL Dennis collection, 025F. The foreground bed shows flared housings, exposed pipes, a low circular plinth and a projecting coping.
- B. W. Kilburn, [*Administration building and fountains from Agricultural building*](https://commons.wikimedia.org/wiki/File:Administration_building_and_fountains_from_Agricultural_building,_Columbian_Exposition_%28NYPL_b11707463-G90F186_129F%29.tiff), 1893, no. 8439, NYPL Dennis collection, 129F. The foreground bed has rockwork, a broad apron, low horizontal waterside rails and a higher balustrade behind. This view governs the covered appearance.

The model treats 60 feet as the outer bed diameter. The 31 m terrace diameter, jet openings, submerged skirt, railing bays, tones and secondary spray heights are estimates. The deck sits 1.645 m above the simulated water to clear the bank. The two gaps in the rear rail suggest the stair approaches visible in 129F. The model omits the stair flights and underground plant. Night jets represent one possible performance with grouped streams, estimated trajectories and timing. The guide gives a nominal maximum, and no particular evening or measured pump performance is implied.

## Lion Fountain and Obelisk · South Canal

From the Colonnade between Agriculture and Machinery Hall, look north along the canal. Four reclining lions extend their paws over the ends of stepped pedestals. An eagle perches above each one. The southern tablet copies the period inscription in [William Henry Jackson’s view from the Colonnade](https://commons.wikimedia.org/wiki/File:View_North_and_Colennade_Obelisk,_William_Henry_Jackson,_1893.jpg). On the 4,260 × 5,392 scan, look at the lettering near (3,090, 3,620), the bolsters beside it and the low trough below it. Compare [the view toward the Colonnade](https://commons.wikimedia.org/wiki/File:Lion_Fountain_and_Obelisk_-_Chicago_World%27s_Fair_1893.jpg) for the outward steps, animal positions and upper finial. [Werner, pp. 69 and 189](https://archive.org/details/aas8217.0001.001.umich.edu/page/69/mode/1up) identifies the lions and eagles.

[Flinn, p. 85](https://archive.org/details/officialguidetow00flin/page/85/mode/1up) describes a 60-foot obelisk in the lagoon between the two halls. The trefoil-like tip of the South Canal on the Union News plan has a small fountain symbol at (4,380, 3,359). The registered reading is (4,985.206, −12,196.927) m. Rounding the Court coordinates to 188.4 m along and 245.2 m right places the center 5 cm from that reading. The accuracy of the map fit is still several meters. The entire 7.3 m radius is inside the water mask. The pier faces up the canal at 337.33°.

**The height, corrected.** Plates 19, 20 and 24 show the shaft standing above the prow columns and at more than twice the height of the Colonnade behind it. Through the camera fitted to plate 24 its tip is about **50 m** over the water, and the model now follows that in place of the guide's 60 feet. The base is enlarged less than the plate suggests, to stay inside the surveyed head of the canal.

**Liberties.** Treating the 60 feet as height above water gives a scale of about 3 cm per pixel on Jackson’s view reduced to 850 pixels high. The water, cornice and tip are near rows 692, 520 and 96. The footprint, fourfold symmetry, details of the animal carving, stone and metal colors, lettering style and water levels in the troughs are estimates. Only the south inscription is reproduced. No date-specific observation establishes that the jets played on July 1, so this fountain is quiet.

## Further readings of the Court

In [plate 115](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_115), the fountain and statue align between the wings of the Peristyle, with a gap to each electric terrace. The oblique image leaves too much uncertainty to revise the plan-based positions. [Plate 24](https://www.gutenberg.org/files/22847/22847-h/22847-h.htm#PLATE_24) shows the projecting column ribs and light between the turned balusters. The stepped spillway faces the water, with a continuous raised promenade on its reverse. The jets now break the pool surface where they land. Their glints are illustrative. Jackson’s view of the Republic shows a plain square pier with a dark waterline and a narrow broken shadow under its cornice. The dentils, paired laurel leaves and raised sockets around the diadem interpret this photograph and Flinn’s text. The lamp count and moulding sections are estimated.

## Places corrected in January 2027

Plates 21, 24 and 25 agree within half a metre on the south-west rostral column, which moved about nine metres. Plates 17, 23, 24 and 25 place the two bandstands ten metres nearer the axis. Plate 21 places the two draught horses, the ticket booth, the lamps, the stepped balustrade and the tubs of palm on Machinery's bank. Plate 15 shows a second booth by the east balustrade. The old and new places are in `data/traces/fairgrounds/1893/landmark-views/court-of-honor.json`. Plate 24 shows open water against the lower steps of the Columbian Fountain. The surveyed shore lies farther out on both sides, and it now follows the plate.

## Checking the scene

From Administration, turn toward the gilded figure at the far end of the water. Look to either side of Columbia for the rock terraces. Choose Night for the illuminated fountains. They run after the sun drops three degrees below the horizon until 23:00, from 1 June, when the fair first kept open every evening (Report of the President, 1898, pp. 246-248; T-4416, see [NIGHT.md](NIGHT.md)). The display is illustrative. Its timing and jet animation do not reconstruct an individual performance.

From `chicago/4d` run `node tools/test_fair_districts.mjs` for the five pick targets, map footprints and daylight transitions in both detail levels. Run `node tools/test_court_walk_1893.mjs` and `node tools/test_north_walk_1893.mjs` for the two dry walks.
