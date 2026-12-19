# Columbian Intramural Railway stations

## Where passengers stopped

The [Columbian Intramural Railway circular](https://chicagology.com/wp-content/themes/revolution-20/columbian/expositionelmap.jpg) groups exhibits by the station where visitors should leave the train. It gives the fare as ten cents. [Flinn’s Official Guide, p. 21](https://archive.org/details/officialguidetow00flin/page/21/mode/1up) gives the same fare. In the circular, ten headings appear in black and **French Bakery** appears in red. [H. N. Higinbotham’s final report, p. 311](https://archive.org/details/reportofpresiden00worluoft/page/311/mode/1up) records eleven stations and twenty-two stops per round trip. This supports including an eleventh pair of platforms, but it leaves the opening date of French Bakery uncertain. Its boards read **INTRAMURAL** in the July scene.

The metres below locate each modeled platform center along the double track, starting at the north loop junction. They are reconstruction coordinates. The [Union News plan](https://commons.wikimedia.org/wiki/File:1893_Worlds_Columbian_Exposition_map_by_Union_News.jpg) has [7.31 m RMS error at the registration controls](terrain/field-notes.json). Fitting long, level platforms and keeping the stair feet dry and clear of neighboring routes can introduce larger local shifts.

| Station | Metres | Placement and interpretation |
| --- | ---: | --- |
| North Loop | 73 | The covered platforms stand on the mainland approach beside the international exhibits. The historic photograph shows the station extending over water on the loop itself. |
| Mount Vernon | 586 | On the north boundary near Virginia and the state buildings. The colored view from the Spectatorium gives the best view along the canopies. |
| 57th Street | 1146 | Inside the Stony Island frontage. The flights descend to dry land north of the channel. |
| Midway | 1661 | North of the Plaisance entrance. A slight skew in one flight keeps the gate walk open. |
| 62nd Street | 2132 | South of the greenhouses. The east landing angles away from the Greenhouse walk. |
| Chicago Junction | 2668 | On the high approach southeast of the South Side Elevated interchange. The two stairs descend sideways to avoid the neighboring rail structures. |
| Administration | 2784 | Beside the Terminal Station. Visitors reach both platforms from one covered passage over the Perron, clear of the surface tracks. |
| Colonnade | 3624 | Near the Stock Pavilion and Agricultural Building. The approaches avoid the oval. The historic second-floor connection to Assembly Hall remains unmodeled. |
| French Bakery | 3840 | Candidate location beside the outdoor machinery and windmills. The flights descend toward Forestry. |
| Forestry | 4390 | Beside Forestry on the southern turn, near the Intramural plant. |
| South Loop | 4643 | On the approach to the loop south of La Rabida. The landing leaves the Leather and Krupp frontage open. |

## What the views establish

The [view from the Spectatorium, published in *Picturesque World’s Fair* in 1894](https://chicagology.com/wp-content/themes/revolution-20/columbian/viewfromspectatorium.jpg) shows long, narrow pitched roofs flanking the double track, open sides, posts and diagonal braces. The [photograph of the loop over water](https://chicagology.com/wp-content/themes/revolution-20/columbian/intramuralelectricloop.jpg) shows covered stairs, a round Fisheries wing and the neighboring foreign buildings. Its [host page](https://chicagology.com/columbiaexpo/fair006/) captions it South Loop. The buildings and water agree with the **north** loop on Union News and with [Flinn, p. 171](https://archive.org/details/officialguidetow00flin/page/171/mode/1up), which places that loop over the lagoon north of Fisheries and the other south of La Rabida. The model uses the double-track approach at each end to keep the full-length stair landings on dry ground.

The [Official Directory, p. 204](https://archive.org/details/officialdirector00worl/page/204/mode/1up) describes wide covered passages from the second story of the Terminal Station over the roof of its 80 × 672 ft Perron. The model uses a single 45 m passage and an inferred upper footbridge between the platforms. The [description of Assembly Hall, p. 495](https://archive.org/details/officialdirector00worl/page/495/mode/1up) puts the Colonnade stop at second-floor level.

The [September 9, 1893 *Electrical Review*, pp. 35–36](https://archive.org/details/sim_factory_1893-09-09_23_3/page/35/mode/1up) describes 12-inch-square pine supports and incandescent lighting. The model's 58 m platforms accommodate the president’s four 47 ft cars. The 3.05 m widths, 1.055 m floor above the railheads, bay spacing, stair geometry, light fixtures, timber tones, trimmings, colors and station-board lettering are estimates. Since T-4414 the trains run and stop here; the platform edge is left open, the cars' platform-side gates slide back while a train stands, and riders step off and on (liberty L-1893-intramural-riders-4414). The visitor walks the stairs and platforms and boards from the station's stop.

## Walk check

Run `node tools/test_intramural_stations_1893.mjs` from the 4D directory. It tests both detail levels with the actual heightfield, context and walker. The route covers 21 ground entrances, the terminal passage and its two upper flights, the trackside guard at Midway and a ground crossing beneath both Midway platforms. Only the station decks marked for passage underneath and their paired guards ignore a pedestrian with sufficient headroom below. The closed Perron roof retains its own passage rule.
