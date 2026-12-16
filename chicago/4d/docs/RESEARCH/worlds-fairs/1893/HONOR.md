# 1893 Court of Honor, railroad terminal and lakefront

See the [photographic comparisons](ELEVATIONS.md) for the rebuilt elevations. The dimensions below describe the initial map records. See [Terminal Railway Station and outdoor exhibits](TERMINAL.md) for the platform sheds and [Intramural Railroad](INTRAMURAL.md) for the elevated connection.

The 40 exterior records here surround the separately modeled Administration Building. The district includes the two sides of the Grand Basin, the halls west of the North Canal, the terminal tracks’ head houses and service strip, and the lakefront as far south as Forestry. The north and Midway districts continue from there.

## Plan

Readings use the 5,949 × 4,338 [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg), starting at the upper left. The affine transform in the existing Jackson Park field notes places the map in local metres. Registration error is 7.31 m RMS. The outer corners and labels come from the plan. Straightened walls, roof setbacks and individual bays within an envelope are interpretations. The pixel lists include those derived corners to make the silhouettes reproducible.

The plan’s index identifies the Pennsylvania Railroad exhibit (x), wind engine exhibit (z), cooling plant (y), scales office (nn), barn (pp), paint shop (1b), oil house (qq), Jackson’s House (rr), Hayward Restaurant (ii), guard station (a), pump house (1d), colonnade (1e), Indian School (1g), Lowney pavilion (kk), Menier pavilion (ll), Van Houten pavilion (p), music stand (r) and Peristyle (t). Two outlying round marks and a small square on the Manufactures promenade remain unnamed. The date is July 1, which is why the Cold Storage House appears.

## Heights and profiles

Flinn’s [1893 Official Guide](https://archive.org/details/officialguidetow00flin) supplies these readings. Page numbers are printed numbers.

| Structure | Pages | What was used |
| --- | --- | --- |
| Peristyle, Music Hall and Casino | 41–42, 166 | The pair of matched buildings and 96 columns. The central arch rises 20 feet above the promenade. The guide quotes both 39 and 40 feet for the pedestal. This model uses 39. Page 166 places the 150-foot height at the top of the sculpture above lake level. The sculptural group includes the quadriga above the arch. |
| Agriculture and the colonnade | 47–49 | The 130-foot central dome, four 96-foot domes and assembly hall between the two exhibition halls. The map and guide disagree on annex dimensions. |
| Electricity | 66, 68 | 68½-foot walls, 114-foot nave and transept, four 169-foot towers and subordinate lanterns. |
| Forestry | 76–77 | Low veranda, bark-clad columns and tanbark roof. The [veranda walk](FORESTRY-VIEWS.md) follows the clustered trunks beneath the screened gables. |
| Machinery and its plant | 84–86 | Three arched spans, ivory plaster and towers along the Court. Heights are estimated from the view on page 86. |
| Manufactures and Liberal Arts | 91–93 | 66-foot walls, 97-foot corner pavilions, 132-foot central pavilions and a 245.6-foot roof. The [1892 engineering section](COURT-SECTIONS.md) supersedes the guide’s roof figures in the model. |
| Mines and Mining | 103–104 | Raised clerestory and corner pavilions, with heights estimated from the illustration. |
| Transportation | 109 | 165-foot cupola and a gold accent at the east entrance. The elevation now includes the concentric gilded arches. |
| Storage, concessions, terminal and lakeside exhibits | 164–167 | Storage-house observatory, convent location, Leather Building galleries, Krupp Pavilion turrets and terminal layout. Heights, colors and roof pitches are reconstructed. |

Selected elevations include flagpoles and simplified sculpture. Open doorways reveal [interior exhibits in five halls](HALL-INTERIORS.md). Exact carved ornament and working machinery remain unresolved. Apparent windows and arcade rhythms do not give measured opening locations. The Peristyle uses two ranks of columns, divided between the two banks according to their modeled lengths. Its central arch crosses the channel above eye level. The two landings alone occupy ground.

## Where the terrain limits the plan

The [harbor and inlet survey](terrain/README.md#harbor-inlet-and-island-banks) and [quay and pond review](SHORELINES.md) restore the full Music Hall, Casino and Agriculture rectangles, the stepped convent outline and the fire and guard station immediately east of Agriculture. The inlet remains open beside the station. The Water Gate channel retains its registered opening. At the Transportation Annex the elevated line acts as a surface route in the scene. The model separates two shed outlines along that approach to keep it passable. The bulk of the annex and the primary exhibition hall remain in place.

The terminal approach reaches the west bank north of the terminal and Administration Building. The original dry route follows the end of the canal toward the Water Gate. The [canal bridges](CANAL-CROSSINGS.md) now offer shorter routes. Follow the [corrected shore](SHORELINES.md) past Music Hall and the Casino to the [Great Landing Pier](LANDING-PIER.md). See the [Grand Basin](GRAND-BASIN.md) for the Republic and fountains.

## Walk check and next survey

From the 4D directory run `node tools/test_court_walk_1893.mjs`. Both detail settings covered 1,469.9 m on the compiled terrain, using the actual nearby building boundaries. The test turns at each bend and checks the ground on every step.

The separately registered Raymond & Whitcomb sheet confirms a paved landing at Music Hall and a projection into the inlet by the fire station. The two registered plans disagree locally. The 42.59 m discrepancy at one point on the made shore opposite Manufactures is specific to that location. The revised quay readings preserve the overall street registration.

## Pedestrian surfaces

The [walk survey](../../../../data/traces/fairgrounds/1893/honor-walks.json) records 90 lines and areas in local metres before clipping.

The 1893 Union News plan (5949 × 4338, Jackson Park registration) guides the promenade axes, paired walks on each bank of the Grand Basin, the lakeside lawns and the open space between the Terminal, Administration, Electricity and Machinery buildings.

Flinn’s Official Guide describes the Court arcades and colonnade (pp. 84–86), the Manufactures lawns and promenades (pp. 91–93) and the meeting of two promenades at Choral Hall (pp. 164–165). Arcade approaches end at the modeled walls. The Peristyle’s outer span carries a walk across the Water Gate.

Widths, paving extents, individual courts and service paths are inferred. Several bends accommodate shoreline displacement and the existing Elevated and Water Gate stops. The colonnade detour follows dry land between the Machinery and Agriculture halls. The [crossing study](CANAL-CROSSINGS.md) adds the three canal bridges as separate routes. Their decks are modeled separately from the bank paving.

The two approaches around the head of the South Canal follow the sloping bank up to a reconstructed four-metre clearance. This preserves the bend beside the Colonnade.

## Period views and planting

The [placement register](../../../../data/traces/fairgrounds/1893/honor-details.json) lists 582 items. Each entry points to its reference by index, starting at zero.

- [Official Views of the World’s Columbian Exposition, plate 23. Administration Building](https://commons.wikimedia.org/wiki/File:Administration_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_23.jpg) — Looking over the lawn toward the Administration dome. A palm in a square tub, dark lamp standards with enclosed hanging globes, back-to-back ranks of slatted benches and plants on the low rail frame the view.

- [Official Views of the World’s Columbian Exposition, plate 115. Court Of Honor From Administration Building](https://commons.wikimedia.org/wiki/File:Court_Of_Honor_From_Administration_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_115.jpg) — East from Administration. The lamps and seating wrap around the fountain near the flagstaffs. Paired panels of open lawn border each side of the basin.

- [Official Views of the World’s Columbian Exposition, plate 15. The Court Of Honor](https://commons.wikimedia.org/wiki/File:The_Court_Of_Honor_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_15.jpg) — West from near the Water Gate. An arc of light stone railing follows the water. Dark tubs with upright foliage top the posts. Benches, tall lamps and a small pitched-roof booth stand on the paved apron.

- [Official Views of the World’s Columbian Exposition, plate 13. Peristyle And Quadriga](https://commons.wikimedia.org/wiki/File:Peristyle_And_Quadriga_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_13.jpg) — At the central arch of the Peristyle, benches face in two directions. Dark lamp standards and tubs of pointed leaves line the walk. A small roofed structure is visible to the left.

- [Official Views of the World’s Columbian Exposition, plate 12. The Peristyle](https://commons.wikimedia.org/wiki/File:The_Peristyle_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_12.jpg) — Looking east along the Agriculture side. The long rectangular turf is edged in chains. Benches and tall lamps line the basin. A tub palm stands near the end of the grass panel beneath the tall flags.

- [Official Views of the World’s Columbian Exposition, plate 22. Palace Of Mechanic Arts](https://commons.wikimedia.org/wiki/File:Palace_Of_Mechanic_Arts_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_22_(cropped).jpg) — Facing the machinery exhibition. A square wooden tub with a palm occupies the foreground grass. A double row of dark benches alternates with tall lamps on the walk beyond.

- [Official Views of the World’s Columbian Exposition, plate 38. Looking North From Terminal Station](https://commons.wikimedia.org/wiki/File:Looking_North_From_Terminal_Station_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_38.jpg) — North from the Terminal Station. A hip-roof booth signed POP CORN and LEMONADE, striped café awnings, grass plots and tall dark lamps occupy the near edge of a wide, open square. Other booths line the avenue beyond.

- [Official Views of the World’s Columbian Exposition, plate 36. The Terminal Station](https://commons.wikimedia.org/wiki/File:The_Terminal_Station_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_36.jpg) — Facing the Terminal Station. Globe lantern on a dark upright, flagstaffs and an expanse of paving edged by short posts and chains around grass.

- [Official Views of the World’s Columbian Exposition, plate 26. Band Stand At Administration Building](https://commons.wikimedia.org/wiki/File:Band_Stand_At_Administration_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_26.jpg) — Beside Administration, the raised bandstand has a broad stair, columns, pierced railings and a low faceted roof with a central lantern. Lamps and benches flank it.

- [Official Views of the World’s Columbian Exposition, plate 28. Electricity Building And Columbian Fountain](https://commons.wikimedia.org/wiki/File:Electricity_Building_And_Columbian_Fountain_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_28.jpg) — Looking toward Electricity. A bandstand, lamp standards and loose ranks of benches face an open plaza between the building and the water.

- [Official Views of the World’s Columbian Exposition, plate 1. Manufactures And Liberal Arts Building](https://commons.wikimedia.org/wiki/File:Manufactures_And_Liberal_Arts_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_1_(cropped).jpg) — Looking across the lagoon to Manufactures. Thick trees obscure parts of the low walls, with shrubs low against the water and a tall lamp in front.

- [Official Views of the World’s Columbian Exposition, plate 34. Mines Building--From The North](https://commons.wikimedia.org/wiki/File:Mines_Building--From_The_North_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_34_(cropped).jpg) — Across the lagoon toward Mines. Dense, low leafy masses on the islands and shore contrast with the bare entrance walk.

- [Official Views of the World’s Columbian Exposition, plate 29. Electricity Building](https://commons.wikimedia.org/wiki/File:Electricity_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_29.jpg) — The north end of Electricity faces a bank lined with low, leafy vegetation and a break in front of the portal.

- [Official Views of the World’s Columbian Exposition, plate 18. Agricultural Building](https://commons.wikimedia.org/wiki/File:Agricultural_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_18.jpg) — Looking along Agriculture and the bridge. Ranks of tall lamps mark the paved frontage. The canal edge in front has short stone piers and two dark rails.

- [Official Views of the World’s Columbian Exposition, plate 84. Convent Of La Rabida](https://commons.wikimedia.org/wiki/File:Convent_Of_La_Rabida_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_84.jpg) — The convent stands behind a low planted bank with small clumps in front, a slim flagged pole and tent-like forms at the right.

- [Official Views of the World’s Columbian Exposition, plate 35. Venetian Boat On The Lagoon At North Entrance Of Mines Building](https://commons.wikimedia.org/wiki/File:Venetian_Boat_On_The_Lagoon_At_North_Entrance_Of_Mines_Building_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_35_(cropped).jpg) — The Mines gate faces a small stone landing. Planters, lamps, benches, low rails and leafy margins interrupt the open stone frontage.

Locations use the Union News plan in the registered Jackson Park frame. The photographs guide shapes, groupings, sight lines and relative abundance. Object counts, spacing, dimensions, species, cloth colors and exact sides of individual walks are estimates. The views do not all record the same day.

The open basin lawns and arrival square are deliberate. Tall leafy planting belongs along the lagoon, away from the formal courts. Tub palms and upright urn plants stand in for the photographed foliage. Most lanterns and benches follow the basin. The food booth and café awnings are inferred along the terminal approach from plate 38.

Balustrades trace the reconstructed banks except at landings, possible bridge approaches and the water monuments. Around the fountains, fifteen straight rail sections would have crossed the pools or aprons. The new rims take their place. Paired seating, flags, urns and lamps follow the open forecourt arrangement in plate 115. The seating rows leave a broad aisle down the middle.

Plates 26 and 28 show a raised bandstand on the Administration forecourt and its relation to the Electricity Building. Compare the two round symbols with short approaches inland on Drawing 489. The round marks nearest the water on Union News correspond to electric fountains on the Raymond plan. The two octagonal bandstands now face Administration, 71 m along the court from its center and 76 m to either side. These offsets and the 10.5 m height are estimates.

## Terminal Railway Station exterior

[Official Views, plate 36](https://commons.wikimedia.org/wiki/File:The_Terminal_Station_%E2%80%94_Official_Views_Of_The_World%27s_Columbian_Exposition_%E2%80%94_36.jpg) shows three coffered arches above screened entrances, glazed gables, parapets and flags. A [corner photograph](https://commons.wikimedia.org/wiki/File:World%27s_Columbian_Exposition_Terminal_Station.jpg) shows the five bays of each wing and tall corner finials. The model retains the registered ground plan and 32 m maximum height. Arcade depth, roof heights within that envelope, trackside glazing, carved silhouettes and colors are estimates. The foreground chocolate pavilion in plate 36 is a separate structure.
