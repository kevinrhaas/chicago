# Streets of Paris, 1933

The most distinctive part of the concession faced Leif Eriksen Drive. A visitor approached a pair of striped funnels, crossed a gangway and entered a reception room. The liner gave way to Parisian streets and two dance floors. The reconstruction follows that change of scenery in the twelve mapped parts of `streets_paris`.

## Evidence and placement

- [April Sanborn, scan 3](https://www.loc.gov/resource/g4104cm.g017901933/?sp=3) labels this group **from plans**. The two dance floors, narrow central block, round structure and taller building along the northern boundary anchor the layout. The plan predates opening day. The existing trace groups several contiguous shops.
- [Official Guide, p. 217](https://archive.org/details/officialguideboo00centu/page/n230/mode/1up) describes the funnels, bridge and reception room on the route from the Venetian Bridge. See also [p. 125](https://archive.org/details/officialguideboo00centu/page/n136/mode/1up) for the streets and entertainments and [p. 133](https://archive.org/details/officialguideboo00centu/page/n144/mode/1up) for the restaurants. These are PDF pages 231, 137 and 145 respectively.
- The [entrance photograph by Kaufmann & Fabry](https://chicagology.com/wp-content/themes/revolution-20/century/streetsparis.jpg) shows PARIS between the funnels, MEET ME IN PARIS on both wings, rows of dark windows, round portholes, railings, flags, posters and pale boat shapes above the deck. The [interior street](https://chicagology.com/wp-content/themes/revolution-20/century/streetsofparis2.jpg) and [night café](https://chicagology.com/wp-content/themes/revolution-20/century/streetsparisnight.jpg) show gables, shuttered windows, divided panes, striped canopies and small tables with parasols. [Chicagology](https://chicagology.com/centuryprogress/1933fair09/) reproduces these images. The final photograph there depicts the aftermath of closing day in 1934 and was excluded.
- [Official View Book, PDF p. 35](https://archive.org/details/officialviewbook00cent/page/n34/mode/1up) depicts the projecting funnels, colored canvas, small shop fronts, circular canopy and broad dance areas. This illustration suggests a palette and general relationships. It cannot locate individual café doors.

## Interpretation

The model places the liner on the 26 m street frontage of the fourth traced part. Its building roof stays at 4.267 m. The upper deck front is scenery rising to 6.59 m and the estimated funnel rims reach 9.5 m. Their dimensions, stripes, flag colors, typography and poster graphics are approximations. The doorway remains closed. Visitors can explore the courts through the spaces between the buildings.

The central row carries signs for La Rotonde and Le Select. Du Dôme appears on the south row and Café de la Paix on the north. The guide names the cafés on p. 133 without identifying their respective sites. The grouping of window bays, shallow scenic gables above some parapets, roof pitches, tent treatment and placement of furniture are inferred. The two open dance areas remain clear. The pictured pool, individual theatre entrances and complete lighting arrangements are unresolved.

### At street level on July 1

The entrance photograph shows a second row of portholes near the railing. The canopy shades the approach, hiding much of the reception room mentioned on p. 217. The model uses a low gangway between the existing rails and a pair of closed glazed doors with side windows 0.86 m behind the hull. The opening fits between the dark panels in the photograph. Its depth, joinery and metal pulls are reconstructions.

At the right of the night café photograph, bottles stand in a row behind the counter. Farther left, the striped canvas wraps the ends of the awnings. The same photograph shows a wall lamp, a paneled barrier and glasses and bottles on small round tables. The interior street view supplies the divided upper windows and dark shop interiors. The four court frontages use 15 bays within the traced lengths. The model makes the space behind each counter 0.64 m deep to hold a shelf and display. Each door sits 0.285 m back to fit its threshold and handle. These depths, colors, fixture designs and individual settings are reconstructed. The photographs establish the types of furnishings, with their precise distribution on July 1 unknown. The model leaves the courts open where the barrier's course cannot be established.

![Two folding chairs and a table laid with bottles and glasses in the Streets of Paris](visitor-views/paris-cafe.jpg)

In the app, looking into the court at 4:30 p.m. Camera E 2174.97, N −3852.62, height 1.69 m, aimed at E 2173.42, N −3855.57, height 1.25 m, with a 52° vertical field of view.

### The outer walls (T-4624)

The three long outer walls (46 m on the north walk, 25 m at the north-west, 56 m toward the lagoon) were single brown planes. No picture shows them. In the [Koss panorama](https://www.loc.gov/pictures/item/2007663371/) the concession appears from the west at x 12,980–13,350, and the 23rd Street buildings hide its walls. The View Book plate (PDF p. 35) shows the houses with steep blue-grey roofs, gables, tall stacks and shutters, and calls the place "Medieval Paris". The model turns the same scenic houses outward: twenty house fronts, every third one timber-framed, with shut windows, service doors, slate slopes or gables and brick stacks. They carry no canopies, signs, shop windows or tables, because nothing records any on this side. All of it is reconstructed (L-1933-paris-outer-walls-4624). The traced walls and walking limits are unchanged.

## Comparing views

Local positions are in metres and angles in degrees, with eye height 1.65 m. Both detail settings share the original building footprints and selection. Both show 11 round tables, 22 folding chairs, 22 glasses and 17 bottles. Full adds finer lettering, upper deck rails, shutters, lamps, counter bottles, metal trim and glass rims.

The [night café photograph](https://chicagology.com/wp-content/themes/revolution-20/century/streetsparisnight.jpg) shows bands running around the parasols, a scalloped edge, folding chair frames and clusters of bottles on the tables. The model uses eight panels per canopy. Three tables carry groups of three bottles and the others carry one each. The counts, colors, labels and exact arrangement are estimates. No brand or drink is assigned to the bottles.

| View | East | North | Yaw | Pitch | Vertical field of view |
| --- | ---: | ---: | ---: | ---: | ---: |
| Liner entrance, from the south | 2128 | −3876 | 48 | 7.4 | 38 |
| Gangway and reception doors | 2137 | −3857.92 | 96.85 | 3 | 50 |
| Central café row and kiosk | 2174 | −3844 | 152 | 2.4 | 39 |
| La Rotonde counter and doorway | 2187.55 | −3855.72 | 202 | 1 | 45 |

`node tools/test_paris_detail_1933.mjs` checks the generated fronts against the 1933 terrain in both detail settings. It probes each doorway and display, the gangway, reception windows and portholes, and compares the collision outlines with all twelve source polygons.
