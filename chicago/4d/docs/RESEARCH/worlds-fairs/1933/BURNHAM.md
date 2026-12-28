# North Entrance and Northerly Island, 1933

## Evidence

The north district contains 19 structures or groups in 61 parts. The Field Museum, Shedd Aquarium and Adler Planetarium were already landmarks when the fair opened. New fair buildings line the Avenue of Flags and the island. Buildings can have overlapping components, such as an upper tower within a lower roof. The three booth and comfort-room groups have separate outlines so that visitors can walk through the gaps.

[Sanborn’s April 1933 plan, image 1](https://www.loc.gov/resource/g4104cm.g017901933/?sp=1) supplies the ground readings. Credit Library of Congress, Geography and Map Division, Sanborn Maps Collection. The JPEG 2000 scan is 6,342 by 7,605 pixels. Its SHA-256 digest matches the committed record in `data/traces/century_progress_1933/sanborn_inputs.json`. Pixel pairs start at the upper left and use the original full image. This first sheet has zero mosaic offset. The registration uses the four Field Museum corners and the center of Adler’s original shell. Its 1.49 m RMS describes those fit controls, not independent building accuracy. Corners and returns read from thick lines are approximate. Regular polygons, rounded ends and the stadium bend are interpolated between readings.

The [1933 Official Guide](https://archive.org/details/officialguideboo00centu) adds information about the season. Page numbers below are printed page numbers.

| Structure | Placement and exterior |
| --- | --- |
| Administration Building | Pages 23 and 25–26 describe the E-shaped blue and yellow headquarters with a silver entrance. The map sets the principal 26-, 35- and 45-foot levels. Lower projections and trim are interpreted. |
| Adler Planetarium | Pages 42–43 show the granite building with a stepped shell and dome. Sanborn marks 26 feet at the shell and 60 at the dome. The lower setback and roof color are approximate. |
| Field Museum and Shedd Aquarium | Pages 43–44 illustrate both facades. The museum corners reproduce the registration controls. The 57-foot reading and illustrated pediment inform its massing. The 74-foot upper cap is an estimate. Shedd’s projecting entrance and eight-sided crown use the [45- and 60-foot levels measured from the main floor](SHEDD.md). |
| Foods and Agricultural Building and Dairy Building | Pages 73 and 76 describe the food exhibits and color organ. The map supplies the long irregular footprint, terraces and central roof levels. Dairy uses the map’s 50-foot tower mark. |
| Illinois Host House, Italy, Czechoslovakia and Sweden | Pages 91–92 and 95 corroborate the pavilions. Sanborn worked from plans for several. The guide gives a 70-foot tower over Illinois, a yellow cube in Sweden, and an aviation theme in Italy. Roof profiles and other color choices are estimates. |
| Sears, Roebuck Building | The [guide, p. 101](https://archive.org/details/officialguideboo00centu/page/n110/mode/1up) describes a windowless hall and a 150-foot tower. Two [photographs of Sears](https://chicagology.com/centuryprogress/1933fair15/) show the square shaft continuing up to the name on two faces. The circle on the April plan informs the disk and dome above the letters. A wide ramp rises between low rails to three recessed entrance bays. The slope, lettering depth, color, lighting and planting positions are estimates. |
| Soldier Field | Page 116 describes a concrete horseshoe. The plan shows 4 feet at the field edge, 40-foot stands and 70-foot colonnades on opposite sides. The semicircle joins the two shoulders using a separate radius for each rim. Stone colors, seat bands, column spacing, shafts and rear openings are reconstructed. The rear openings, piers, plinth and string course continue under both colonnades and show on Light (T-4591); the base of each colonnade had been one blank face. The field opens north. [Stair aisles and galleries](SOLDIER-FIELD.md) are walkable. Back rooms remain closed. |

Sanborn also locates the north pumping station, comfort rooms, entrance booths and beach dressing rooms. Where a height is illegible or absent, a 10- to 12-foot single storey is assumed. Five projecting booth blocks stand in for the curved gate, with openings kept for the approach. A projected Polish pavilion near the esplanade, proposals along the beach, possible roofless transport stops and cable anchorages remain unresolved. U.S. Government and States buildings cross into image 2 and belong to the adjacent district.

## Roosevelt Road at the Field Museum

The earlier Roosevelt approach used the USGS sheet surveyed before the Shedd Aquarium opened. Its last 10.5 m wide band crosses the mapped 1933 aquarium. Image 1 instead shows Roosevelt Road coming from Inner Drive, following the central reservation and turning toward the North Entrance between the aquarium and the Field Museum. The replacement keeps seven readings and six segments. The first reading is the Inner Drive junction, the next three follow Roosevelt through the median, and the final three follow the turn to the entrance. The road is represented as a single band. Its width is approximate. No new connection across the railroad is assumed.

Applying the sheet 1 readings in `context_inputs.json` and running `python3 tools/build_fair_context_1933.py` retains 40 mapped routes and 235 dry segments. The replacement road band clears the museum by 49.61 m, the aquarium by 67.41 m and the entrance booths by 31.39 m.

## Checks

All 61 parts have positive, simple footprints outside water and the street bands. The nearest water clearance is 9.94 m at the pumping station. The closest standing anchor is 25.86 m from the headquarters. Building groups are disjoint from each other and the Hall of Science. A geometry probe of Soldier Field found one mesh in each detail tier, 9,222 triangles in Full and 6,314 in Light (T-4591; 6,968 and 3,476 when first probed). The outer front redrawn in T-4602 raises these to about 57,500 and 22,500, still one mesh; see [the museum campus](MUSEUM-CAMPUS.md). Downward rays hit the terraces at 26 stations and both colonnade tops. T-4707 adds the track and walkable stands. The new probe checks that the field stays clear above the running surface.

## Pedestrian surfaces

The [walk survey](../../../../data/traces/fairgrounds/1933/burnham-walks.json) records 84 lines and areas in local metres before clipping.

The April 1933 Sanborn plan, image 1, locates the North Entrance, Leif Eriksen Drive, rapid transit lane, Fourteenth Street, museum and planetarium circles, esplanade, two bridge landings, island lagoon walk and four paths through the lawns opposite Foods and Agriculture. The linework uses the existing local registration.

Estimated widths represent the open space for visitors. The museum and stadium terraces, secondary links, pavilion courts and shore walks are reconstructed from the mapped frontages and banks. Paving limits and finishes are interpretive. The circulation layer also covers vehicle routes shared with pedestrians.

The two North Bridge landings stop at their respective banks. A separate elevated deck connects the paved landings. The stadium pitch, the central lawns and most of the bathing beach stay unpaved.

## Period views and planting

The [placement register](../../../../data/traces/fairgrounds/1933/burnham-details.json) lists 599 items. Each entry points to its reference by index, starting at zero.

- [Official Guide, 1933 — Avenue of Flags](https://archive.org/details/officialguideboo00centu/page/n24/mode/1up) — Page 17 looks along an open avenue. Pairs of tall, inward-sloping staffs carry long, loose banners. Triangular braces rise on pale supports. Dark, vertically louvered fixtures repeat at pedestrian level. The color plate two leaves before page 195 shows the fabric blowing across the axis and slim green trees framing the end.

- [Official Guide, 1933 — First trip through the fair](https://archive.org/details/officialguideboo00centu/page/n208/mode/1up) — Page 195 describes the round plaza just inside the gate. American flags surrounded a loudspeaker, souvenir and refreshment stands formed a semicircle and brilliant red flags edged in yellow lined both sides of the avenue. This is a written description of the view.

- [Official Guide, 1933 — Field Museum and Adler Planetarium](https://archive.org/details/officialguideboo00centu/page/n50/mode/1up) — Page 43 shows a broad, open approach to the planetarium steps. Below, a photo looking along the museum facade shows slim lamp posts in front of open lawn, with low edges at the stairs and the columns in full view.

- [Official Guide, 1933 — Shedd Aquarium and the Terrazzo Esplanade](https://archive.org/details/officialguideboo00centu/page/n51/mode/1up) — Page 44 shows a low, open foreground and slim posts beside the aquarium. On the same page the guide describes twelve shallow pools with monthly mosaics on the rising walk from the bridge to Adler.

- [Official Guide, 1933 — Dairy Building](https://archive.org/details/officialguideboo00centu/page/n85/mode/1up) — Page 76 shows a tall young tree in front of the low wing, slender trees at the edges and low horizontal planted borders. The tower rises clear of the trees.

- [Official Guide, 1933 — Sears, Roebuck Building](https://archive.org/details/officialguideboo00centu/page/n110/mode/1up) — Page 101 shows the ramp and tower rising behind a young spreading tree, two upright trees and a bank of low shrubs. The guide describes the landscaped grounds and visitor services.

- [Official Guide, 1933 — A Fairyland of Flowers](https://archive.org/details/officialguideboo00centu/page/n87/mode/1up) — Page 78 describes transplanted maples, elms, lindens, horse chestnuts and Lombardy poplars in rows and clumps, with hedge-bordered lawns, flowering shrubs and beds of annuals. It identifies a planting palette for the grounds as a whole.

- [Official Guide, 1933 — Eating places on the grounds](https://archive.org/details/officialguideboo00centu/page/n144/mode/1up) — Page 133 locates an outdoor dining room at the west end of the North Bridge, overlooking the lake and lagoon. It also describes food service at Sears and at the Italian and Czechoslovakian pavilions.

- [Official Guide, 1933 — Second trip through the fair](https://archive.org/details/officialguideboo00centu/page/n221/mode/1up) — Page 208 takes visitors over the North Bridge, along the Terrazzo Promenade to Adler and then toward Jantzen Beach and the Dairy Building. The guide mentions novelty and souvenir stands in the German-American Building.

- [Kaufmann & Fabry, A Century of Progress Exposition, Chicago, 1933](https://www.loc.gov/resource/pan.6a27910/) — In the left part of the panorama, paired rows of slanting staffs stand out against the North Bridge. The line extends toward the Hall of Science. The north island skyline is low and the Adler dome is exposed. The view compresses depth.

The 1933 guide photographs and color plate establish the silhouettes of flags, plantings and lamps. Its text supplies the flag colors, stand arrangement, dining location and number of pools. Repeated objects follow the walks traced from Sanborn image 1. Positions, heights and spacings are estimates, including the numbers of poles, lamps and stalls.

The grass near Sears and Dairy follows the small groups and low borders in the photographs. Tree types represent the fair-wide palette. The exact species, summer foliage, individual flower colors and the use of similar plantings around the lawns and stadium are inferred. The open apron at Adler and the sightlines to the museums are intentional.

The monthly pools use a single file of simple basins. Their exact patterns and proportions are unknown. The speaker, kiosk roofs, parasols, benches, stadium lighting and small stands near the island walks are interpreted street furniture. The concession buildings need further study. The North Bridge has a separate trace.

## North Bridge

From the round plaza walk east toward the Terrazzo Promenade. The [1933 guide, printed page 208](https://archive.org/details/officialguideboo00centu/page/n221/mode/1up) describes the harbor on the left and the lagoon on the right. It calls this the second trip. The first trip also mentions the bridge at the fork with the Avenue of Flags.

[Sanborn sheet 1](https://www.loc.gov/resource/g4104cm.g017901933/?sp=1) labels **two** parallel wooden bridges. The northern one carries the line marked 8″ W.P. The southern one continues the plaza and the broad island walk. This alignment supports identifying the latter with the visitor crossing. Only that span is drawn here. The four scan readings in `data/traces/century_progress_1933/north_bridge.json` use the original 6,342 × 7,605 image. Projecting the two end pairs gives about 123 m between midpoints and widths of about 12 and 13 m. The renderer uses their mean. The site registration has a 1.49 m landmark RMS error.

In the [Kaufmann & Fabry panorama](https://www.loc.gov/resource/pan.6a27910/) look behind the Avenue of Flags at the left, near (300, 334) on the 3,988 × 705 image. A low horizontal crossing with repeated supports is visible. The image cannot separate the two profiles reliably or resolve the railing. The level boards, sixteen bays, bracing, 1.1 m rail height and colors are estimates. The 19 m mainland and 21 m island extensions carry the walk over the sloping terrain mesh to the paved courts. They are a modeling allowance, outside the measured span. No water cells change.

Run `python3 tools/build_fair_context_1933.py --check` and `node tools/test_hall_of_science_1933.mjs`. For a pedestrian view look east from E 2082, N −2285, yaw 89°, or west from E 2210, N −2283, yaw 269°. A dated close view of the rails and an elevation of both spans would resolve the largest uncertainties.

## Administration Building

The [day and night pair on printed p. 26](https://archive.org/details/officialguideboo00centu/page/26/mode/1up) shows eight narrow vertical openings under a projecting fascia above the three entrances. The side fixtures stand clear of the wall. The section of the fascia, heights of the lamps and spacing of the uprights are estimates. Compare from E 1963, N −2416, yaw 114°, pitch 9°.

T-4635. The Newberry's postcard [Entrance Administration Building](https://collections.newberry.org/archive/-2KXJ8ZSG0LM0L.html) (`newberry_administration_1933`) shows the same front in daylight. It corrects the count to seven openings, with the three doors in the middle ones. The windows are sunk between splayed pale fins under a stepped dark lip. Above the lip a pale strip stands over each window with dark panels between. A tall fluted light pylon with a stepped foot, a disc and two bent ribs stands on each plain side wall. Reading lengths along the wall from its changing height in the card gives each side panel about 16.5% of the front. On the mapped width of 36.5 m the bays are then 3.5 m, the lip stands at about 11.35 m and the pylons at about 10.4 m. The 1.25 m depth of the windows, the profile of the fins and the pylons' projection are estimates. The guide's words, blue and yellow with a silver entrance, set the colors. `renderers/web/js/administration-1933.js` draws it.

## Additional photograph comparisons

See the [museum campus](MUSEUM-CAMPUS.md), the [Foods, Dairy and Illinois exhibits](ISLAND-EXHIBITS.md), and the [international pavilions](INTERNATIONAL.md) for the individual camera positions, approaches, elevations and differences between the drawings and photographs.

## Sears, Roebuck and Company

The [Official Guide, printed p. 101](https://archive.org/details/officialguideboo00centu/page/n110/mode/1up) describes a 150-foot tower and a windowless, ventilated building. The photograph shows a raised approach at right, three tall entrance bays and horizontal bands where the low wing meets a rounded end. The [April Sanborn plan, sheet 1](https://www.loc.gov/resource/g4104cm.g017901933/?sp=1) shows circles on the ends, short rectangular extensions marked as basements, a square tower stage marked 96 feet and a circle identified as the upper part of the tower.

[Chicagology’s two exterior views](https://chicagology.com/centuryprogress/1933fair15/) clarify the partly washed-out top of the guide photograph. The apparent lattice is lettering. A view credited to Kaufmann & Fabry shows SEARS in tall, narrow capitals above three smaller lines reading ROEBUCK, AND and CO. Two dark panels extend almost to the foot of the shaft. Pale corner piers continue above the 96-foot level, with a disk and a small dome behind them. The model keeps the 150-foot limit and the mapped tower center. The reconstructed heights of the corner piers, disk, dome and end parapets are estimates. The lettering is an original geometric interpretation on the two visible faces. The exact colors and the treatment of the two unseen faces remain uncertain.

The model retains a single approach at the three recessed doors, with parapets, rails and a continuous slope that meets the center of each of the 21 walking surfaces. The guide and the avenue view show the approaches from different angles. The full extent of lateral ramps and the precise grade are unresolved. The foliage and visibility of the entrance differ from the photograph.

Compare from E 1957, N −2616 looking north-northwest at bearing 337.4°, pitch 11° and an eye height of 1.65 m. Use a vertical field of view of 31° in a 1.34:1 frame. A closer approach from E 1955, N −2546 at bearing 308°, pitch 21° and a vertical field of view of 64° better separates the entrance and sign faces.

The position of one estimated deciduous tree has moved southwest to align it with the low wing in the guide photograph.
