# The lakefront drive in July 1933 (T-4610)

**Did Lake Shore Drive exist in 1933?** The road did, under other names. South of the river there was one lakefront boulevard from Randolph Street to Jackson Park. People called it the Outer Drive. The fair was laid across a stretch of it, and motorists were sent round the west side of the grounds. Nothing joined it to the Lake Shore Drive north of the river until 1937, and the south side's drives took that name in 1946.

## Section by section, north to south

| Stretch | On 1 July 1933 | Rests on |
|---|---|---|
| Across the river | No link. The extension from Randolph Street to the river is drawn dashed, "To be co[nstructed]". | 1933 road map; Plan Commission 1929 ("still remains incomplete"); CPL (bridge opened 1937) |
| Grant Park, by the lake | A boulevard from Randolph Street south, about e 1721 in the model. A 100-foot roadway between two 20-foot walks. The road map names it **East Drive**; Chicagoans said **Outer Drive**. | July 1933 chart (line); Plan Commission 1929 (widths); road map (name) |
| Before the Field Museum | The drive parts round a half-moon that the museum's front road closes. This was the Grant Park vehicular terminal, where cars set fair visitors down. No parking. | July 1933 chart (form); *Tribune*, 19 April 1933 (use) |
| Grant Park, inland | A second boulevard beside the Illinois Central, the **Inner Drive**. It was to be dedicated as **Columbus Drive** on Italian Day, 3 August 1933, so on 1 July it was still the Inner Drive. | *Chicago: A Century of Progress* (1933); road map ("… DRIVE") |
| 12th to 39th Street, inside the fair | **Leif Eriksen Drive**, closed to the public. The guide calls its north end "Leif Eriksen drive which is now known as the Avenue of Flags". | Official Guide; road map; Sanborn plan |
| 12th to 39th Street, outside the fair | The **Inner Drive** went on past Soldier Field, between the fence and the railway. The 16th–26th Street parking opened off it. It rejoined Leif Eriksen Drive just south of the South Entrance. | July 1933 chart; road map; Sanborn plan (named as far as about 27th Street) |
| South of the South Entrance | Public again: **Leif Eriksen Drive** past the Oakwood Boulevard turn toward Jackson Park. | July 1933 chart; road map; *Tribune*, 2 February 1927 (name) |

## The name

The South Park board named "the outer drive from twenty-third street to Jackson park" for Leif Ericson early in 1927. Its superintendent expected people to go on saying Outer Drive (*Tribune*, 2 February 1927, transcribed). The official 1927 name therefore began at 23rd Street. By 1933 the fair's guide and the road map used it from the North Entrance at 12th Street. Neither puts it on the Grant Park stretch.

"Field Boulevard" is given for the drive in later accounts (Wikipedia, for one). No 1933 source read here uses it, and the model does not.

## How motorists passed the fair

- The fair's own avenue was shut to them: "No vehicles except official ones are permitted in the Exposition enclosure" (Official Guide, p. 143).
- The road map colours a continuous boulevard outside the west side of the red fairground, from the Field Museum to Leif Eriksen Drive below the South Entrance. The harbor chart draws the same road.
- So the way from the Loop to Hyde Park was the Inner Drive (or the East Drive as far as the museum), then along the railway past the parking fields, then Leif Eriksen Drive from about 38th Street.

This is **read from two maps and one rule**. No text was found that says through traffic was sent this way. The April 1933 plan names the Inner Drive only to about 27th Street. On its next sheet the fence runs beside the tracks with no drive drawn, yet the same plan marks a "walk over drive" at 31st Street. The two later maps settle it for July.

## What the model builds

| Piece | Where |
|---|---|
| East (Outer) Drive in Grant Park, its walks and lamps, the half-moon | `surroundings-1933.js` |
| Inner Drive from Grant Park under the Roosevelt Road viaduct to 18th Street, and from 27th Street to the South Entrance; its kerbs, west walk and lamps; Leif Eriksen Drive south of Oakwood | `edges-1933.js` |
| Private cars on both, none in the fair, no trucks | `city-traffic-1933.js` |
| Names underfoot and on the map (`park_drives`) | `tools/build_fair_context_1933.py` |
| The lines, read off the registered chart | `data/traces/century_progress_1933/drives_1933.json` through `tools/edges_1933.py` |

The chart was registered to the model by its own street, shore and building points. Laid over the model, its Field Museum, Shedd Aquarium and shoreline fall within about 2 to 5 m, and Buckingham Fountain within about 12 m. The lines are set 5 to 20 m aside where the chart's would run on a walk, the fence, the ballast or the 31st Street walk's posts. The liberties are L-1933-outer-drive-4610, L-1933-inner-drive-through-4610 and L-1933-drive-traffic-4610.

## Still uncertain, or not built

- When each stretch south of 23rd Street opened to traffic. Later accounts give 1926 for the first part, by Soldier Field, and say the drive reached Jackson Park in time for the fair. No primary source was read.
- **Where the Inner Drive met the city at 12th Street.** Both 1933 maps cross the tracks north of Central Station, near 11th Place. The model's Roosevelt Road viaduct crosses south of it, after the 1938 aerial and the Koss panorama. This is left as it stands.
- A second road the chart draws along the tracks, west of the parking, from about 18th to 27th Street.
- The fair's fence south of 31st Street, which no source read here draws.
- Buses on the drives, and any police or signs that turned traffic at the fair's ends.

## Sources

`us_lake_survey_chicago_harbor_july_1933`, `rand_mcnally_century_progress_road_map_1933`, `century_of_progress_1933_official_guide`, `sanborn_1933_century_progress`, `chicago_plan_commission_outer_drive_1929`, `chicago_century_of_progress_events_1933`, `chicagology_getting_to_the_fair_1933`, `leif_ericson_drive_tribune_1927`, `cpl_lake_shore_drive_streets`.
