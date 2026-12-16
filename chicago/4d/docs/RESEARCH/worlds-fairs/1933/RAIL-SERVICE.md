# Illinois Central electric local, July 1, 1933

Choose **18th Street** under the electric train stops. At the raised boarding section between the two low shelters, use **Interact** to board. The open door is on the lake side of the motor car. Look forward past the cab window, turn toward the aisle, or change views to watch the pantograph follow the contact wire. The return trip keeps the same vestibule. At a stop the car floor and platform meet at a common height.

## Car portraits and dimensions

The Illinois Railway Museum preserves a motor and trailer from the original 1926 electrification. The pair supplies a scale and a way to distinguish the powered end from the trailer. The model depicts this equipment class. The two actual car numbers are not assigned to a July train.

| Museum car | Reference photograph | Features carried into the model |
| --- | --- | --- |
| [1198, motor](https://www.irm.org/player/ic1198/) | [Front and pantograph](https://www.irm.org/wp-content/uploads/2021/05/IC1198.jpg) | Diamond collector, central headlight, pilot, folding gate, raised roof and a lower window band |
| [1380, trailer](https://www.irm.org/player/ic1380/) | [Cab and entrance](https://www.irm.org/wp-content/uploads/2021/05/IC1380.jpg) | Unpowered roof, front passage, offset destination register, handholds and vents |

Each register gives 72 ft 8 in length, 10 ft 6 in width and 13 ft height. The renderer uses 22.1488 m between car centres, a body width of 3.2004 m and a raised roof reaching 3.9624 m above the rails. The collector and lamp stand above the roof. The 84 places per car are arranged as 21 rows of paired seats on each side of an aisle. That layout, the interior finishes, paint, lettering, window spacing, end details and door motion are estimates. The museum photographs show the later preserved equipment. They cannot establish its exact 1933 appearance.

## Fair approaches

The [Official Guide, page 143](https://archive.org/details/officialguideboo00centu/page/n154/mode/1up) describes electric suburban trains discharging passengers by the entrance bridges. The next paragraph lists stations of Chicago's separate elevated rapid transit system. The model follows the Illinois Central beside the fair. The [Koss and Kaufmann & Fabry panoramas](RAIL-PHOTOS.md) guide the railway setting. The [June visitor guide](../../../../data/sources/century_progress_visitor_guide_june_1933.json) supplies street and entrance names.

The three boarding positions below are estimates near the fair crossings. No July 1 timetable has been established. Metres run south along the modelled line, to the centre of the motor car when stopped.

| Fair approach | Chainage | How the platform fits |
| --- | ---: | --- |
| 12th Street, Roosevelt Road | 256 | Sheltered face south of the north entrance approach |
| 18th Street | 1,354 | Short raised section in the opening between the existing roofs. Both stair flights descend to the lower platform. |
| 23rd Street | 2,085 | Sheltered face on the straight beyond the Cermak leads |

The [station history](https://www.chicagorailfan.com/msic.html) describes high platforms and the earlier 16th and 22nd Street stations. The 1.21 m threshold above rail, individual stairs, platform names, canopies, lateral placement and the outboard extension of the overhead wire are reconstructed. The eastern main track gives the train a continuous boarding side. The five groups of standing cars remain on their original sidings. The [exhibition trains](RAIL-DISPLAY.md) occupy a separate display area.

Reversing at the ends keeps both cars inside this modelled section. The 16-second dwell, speed up to 16.5 m/s and acceleration of 0.86 m/s² illustrate a trip. The single-door boarding arrangement serves the short platform at 18th. These choices do not establish a dedicated fair shuttle. A 27th Street stop needs dated evidence. The reconstructed east yard at 31st overlaps a candidate platform site. The 31st and Oakwood approaches need stronger evidence on track assignment and platform positions before extending service.

## Repeat the checks

From the 4D directory run `node tools/test_rail_service_1933.mjs` and `node tools/test_approaches_1933.mjs`. In Full and Light the first check carries the rider through a round trip, compares the moving view with the motor car, walks each stair both ways, checks platform heights against rendered triangles, measures the shoe against the contact wire and checks both moving bodies against the parked coach rows.

## South Side Elevated

At **Cermak Road · 22nd Street** the street passes beneath the three tracks. Walk up either staircase from the south sidewalk. The mezzanine connects the two stairways. For northbound trains take the upper flight on the lake side. The opposite platform serves southbound trains. The moving gate marks the boarding vestibule. Use **Interact** at the platform to board or wait for the next local. At your destination, exit when the gate opens and walk down to street level.

The [1933 Chicago Rapid Transit system map](https://www.chicago-l.org/maps/route/maps/1933map1_front.jpg) places the elevated line west of the fair. Its [original fair service panel](https://www.chicago-l.org/maps/route/maps/1933map1_detail.jpg) advertises a free motor coach connection from Cermak Road to the 23rd Street entrance. The [map catalogue](https://www.chicago-l.org/maps/route/index.html) explains that an update pasted over this panel added another bus service. The [Official Guide, page 143](https://archive.org/details/officialguideboo00centu/page/n154/mode/1up) gives approach distances of 2,000 feet from Roosevelt Road to the North entrance, 2,800 feet from 18th to the 18th Street entrance and 3,300 feet from 22nd to the 23rd Street entrance. It quotes a ten-cent fare with free transfers.

### Locating the tracks

The old western terrain boundary at E 1100 cut off all nine stations. The extended 1933 heightfield reaches E 800. The line follows the elevated railway symbol between State and Wabash on [July 1933 Lake Survey chart 752](https://www.historicalcharts.noaa.gov/image.php?filename=LC00752_07_1933_LS). The source tiles are [4_6](https://www.historicalcharts.noaa.gov/preview/LC00752_07_1933_LS_files/14/4_6.jpeg), [4_7](https://www.historicalcharts.noaa.gov/preview/LC00752_07_1933_LS_files/14/4_7.jpeg), [4_8](https://www.historicalcharts.noaa.gov/preview/LC00752_07_1933_LS_files/14/4_8.jpeg) and [4_9](https://www.historicalcharts.noaa.gov/preview/LC00752_07_1933_LS_files/14/4_9.jpeg). For tile 4_i add 5119 to the column and 1280 × i − 1 to the row. The [local conversion](SOUTH-ACCESS.md) gives these approximate crossing centers. The chart draws a single symbol across several tracks and draws streets tens of metres wide. Its inland survey predates the fair. The readings support the corridor and street order. Platform ends, track separation, pier locations and entrance footprints remain estimates.

| Station history | Full chart pixel | Model crossing E, N in metres |
| --- | --- | --- |
| [Roosevelt Road](https://www.chicago-l.org/stations/roosevelt-wabash.html) | 5866, 7767 | 923, −2137 |
| [18th Street](https://www.chicago-l.org/stations/18th-wabash.html) | 5880, 8603 | 932, −3199 |
| [Cermak Road](https://www.chicago-l.org/stations/cermak.html) | 5885, 9031 | 933, −3743 |
| [26th Street](https://www.chicago-l.org/stations/26th.html) | 5894, 9681 | 938, −4569 |
| [29th Street](https://www.chicago-l.org/stations/29th.html) | 5900, 10002 | 942, −4977 |
| [31st Street](https://www.chicago-l.org/stations/31st.html) | 5905, 10321 | 945, −5382 |
| [33rd Street](https://www.chicago-l.org/stations/33rd.html) | 5912, 10643 | 950, −5791 |
| [35th Street](https://www.chicago-l.org/stations/35-bronze-IIT.html) | 5917, 10951 | 954, −6183 |
| [Pershing Road](https://www.chicago-l.org/stations/39th.html) | 5930, 11592 | 963, −6997 |

For July 1 the station roster follows the CRT map published for the 1933 fair. Its nine dots between Roosevelt and Pershing include the separate stop at 33rd. The [33rd Street history](https://www.chicago-l.org/stations/33rd.html) places its replacement mezzanine on the south side with stairs on each side. The later arrangement as an auxiliary entrance to 35th belongs to the postwar period. The map establishes the stops available to fair visitors that season. No July 1 working timetable or train assignments have been found.

The station histories describe the original 1892 stations, the third track and the 1907 replacement of ground-level station houses with mezzanines. The photo of the brick entrance at 18th predates that work. The reconstruction uses through streets, steel bents, wood platforms, two flights of stairs, ticket windows, enamel boards and modest canopies. Their shared dimensions, wood finishes, paint and layout are illustrative. Roosevelt had a gently arched canopy by the late 1920s. Here the two south stairs stand in for its auxiliary exits and allow both directions of pedestrian travel. Its separate north entrance, the detailed station interiors, the grade changes along the right of way and the exact signs await closer reconstruction.

### Gate cars and operating limits

The Illinois Railway Museum records two Chicago Rapid Transit wood cars from the same American Car & Foundry order. The [motor 1808 register](https://www.irm.org/player/crt1808/) records conversion from a trailer in 1913. Its [front view](https://www.irm.org/wp-content/uploads/2021/05/CRT1808.jpg) shows an open passage, chains, an outboard grab iron and a raised center roof. The [trailer 1268 register](https://www.irm.org/player/crt1268/) and [photograph](https://www.irm.org/wp-content/uploads/2021/05/CRT1268.jpg) give a second view. Both were in Chicago Rapid Transit ownership in 1933. Each car is 47 ft 2 in long, 8 ft 8 in wide and 12 ft 8 in high with 48 seats. The colors take cues from preserved cars. Their individual assignments, original colors, window details, fittings, consist length and gate movement on July 1 remain unverified.

Two motor-and-trailer pairs use the outside tracks. The model leaves the center express road clear. It approximates local operation with a 15-second dwell, 14.2 m/s maximum speed and a six-second reversal beyond each end platform. These short turnbacks keep the cars within the walkable area. The real line continued north and turned east near 40th Street, beyond the southern terrain edge. The model omits that extension and the branches beyond.

Run `node tools/test_elevated_1933.mjs` from the 4D directory. The check crosses below the rails, climbs and descends all 18 approaches, tests both levels at a common position, holds trains for boarding and tracks a complete cycle of both consists in Full and Light.
