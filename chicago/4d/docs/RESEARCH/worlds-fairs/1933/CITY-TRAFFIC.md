# 1933 city traffic and people — the South Side streets and Leif Eriksen Drive (T-4404)

What the July 1933 scene puts on the streets west of the Illinois Central, and on Leif
Eriksen Drive inside the grounds, and what each part stands on. The code is
`renderers/web/js/city-traffic-1933.js` (streetcars, cars, trucks, wires) and
`renderers/web/js/city-people-1933.js` (the neighbourhood's people). Both read the street
centrelines from `data/context/1933.json` at runtime.

## Evidence

**Streetcar lines** — `csl_routes_1933_chicagorailfan` (the 1933 Chicago Surface Lines map,
streetcars in red, Chicago Motor Coach routes in dark brown; and the route histories):

| Line in the scene | Streets | What the source says |
|---|---|---|
| State | State Street | Route 29/36 State, streetcar |
| Cottage Grove | State, Cermak Road east, Cottage Grove Avenue south | Route 4 Cottage Grove, streetcar to 1955; Cermak red State to Cottage Grove |
| Indiana | 18th Street east, Indiana Avenue south | Route 38 Indiana (streetcar to 1953); 18th red State to Indiana |
| Cermak | Cermak Road | Route 21 Cermak, streetcar to 1954 |
| 26th | 26th Street, to Cottage Grove | Route 26, "from Cottage Grove to Halsted", streetcar to 1948 |
| 31st | 31st Street | Route 31, Lake Park to Ashland, streetcar to 1948 |
| 35th | 35th Street, to Cottage Grove | Route 35, extended east to Cottage Grove in 1898, streetcar to 1951 |

Michigan Avenue and South Park Avenue are motor coach streets on the map and get no
streetcar. Wabash Avenue is not drawn on the map, so it gets no streetcar either.

**The cars' paint and type** — `trolley_dodger_csl_cars`: the Surface Lines adopted red and
cream in the early 1920s; Nearside, 1929 Sedan and Pullman families were in service. The
model is a generic double-truck, two-man car of that era. It has a monitor roof and a single
raised trolley pole. It is no particular class.

**The fair and the motorist** — `century_of_progress_1933_official_guide`, pp. 142–143:
"No vehicles except official ones are permitted in the Exposition enclosure". Parking was
16th–18th Streets east of the IC (about 7,000 cars), with commercial lots west of it.
Streetcar lines "feed into the Twenty-second Street car line", which crosses the 23rd
Street viaduct to the 23rd Street and 18th Street entrances. The fare was 7c. So Leif
Eriksen Drive carries only service trucks and cars, slowly.

**The people** — `encyclopedia_chicago_douglas_near_south_1930` (1930 census):

| Area | Total | White | Black | Other |
|---|---|---|---|---|
| Near South Side (33), north of 26th Street | 10,416 | 74.4% | 23.8% | 1.9% |
| Douglas (35), 26th Street to Pershing Road | 50,285 | 11.0% | 88.8% | 0.2% |

Each person's complexion is drawn from the shares of the area they stand in, split at 26th
Street (n = −4565). A 2,320-person test draw gave 0.307 Black in the Near South Side and
0.908 in Douglas. The small gap from the census shares comes from the small sample in the
northern area.

## What is reconstructed (liberty proposals L-1933-city-traffic, L-1933-city-people)

- **Vehicles.** The models are Model A–like sedans and coupes and a Model AA stake truck. T-4447 draws them rounder: crowned hoods and roofs, cabs rounded over at the back, crowned and skirted wings, wheels with hub caps and bullet lamps; the streetcar's roof is hooded over each vestibule and the double-deck coach's body and roof are rounded at the corners. T-4572 turns the wheels in 14 sides on Light and 24 on Full (10 and 16), each with a hub cap, a spoked centre and a tyre section; gives the sedan and coupe a bowed tail panel, a small back light, round tail lamps and a spare with its tyre; rounds the head of every radiator shell; puts standing kegs, a rear axle and a round tail lamp on the stake truck; and shades each pane from a dark sill to a paler head. The glass stays opaque, because the driver behind it is still a plain figure. A sedan is 3,571 triangles on Full and 1,535 on Light (was 2,066 and 1,014), a truck 4,219 and 1,645 (2,258 and 1,062), the double-deck coach 4,219 and 1,597 (2,850 and 1,054), the streetcar 1,872 and 1,400 (1,648 and 1,240); the far and distant forms are unchanged (liberty L-1933-car-fidelity-4572). It also mends the parked cars' level of detail: the kerbside cars had kept an older layout's slots on the GPU, so boxes stood beside the eye (the draw cleared its upload ranges before three had used them).
- **Drivers and glass (T-4589).** People are never boxes: the driver was four boxes behind opaque glass, and the streetcar and the motor coach carried box riders behind theirs. A near sedan, coupe or truck now has its windscreen, door, quarter and back lights cut out of the cab and glazed in a geometry of its own, tinted and seen through (one transparent draw a kind, on the body's own instances), with a cabin behind: a dark lining at the belt, the benches' backs and the upper rim of the steering wheel. The nearest moving ones carry a driver from the shared people layer: the 1904 suit body dealt a suit and hat of 1933 by the fair's own men's wardrobe (`human-wear.js` wornDress), seated with both hands closed on the wheel (the Chrysler test car's grip), posed once and drawn instanced (`fair-figures-1893.js` bakeFigure), from the chest up: what a door hides is not drawn. Three drivers are drawn, of different suits and complexions (two on Light), within 70 m and nine at once on Full, 40 m and four on Light. On Full and Balanced two cars and coupes in five also carry a passenger beside the driver (four at once): the 1904 lady's body in a dress and hat of 1933 (`human-wear-1933.js`), her hands in her lap. Further off, and until the people have loaded, the seats are empty behind the glass. The streetcar and the coach lose their box riders and keep their dark panes; nobody is drawn aboard them yet. On Light the bodies' corners are turned in three steps where two (45 degrees a step, past the 32 the smoothing joins) showed on a phone as flat chamfers along every roof edge and hood shoulder; a headlamp is turned in 12 sides, not 8; and a wing gets a point where its profile creased. A sedan is 3,631 triangles and 12 of glass on Full and 1,783 and 12 on Light (was 3,571 and 1,535), a truck 4,279 and 1,793, the coach 3,571 and 1,735; the streetcar falls to 1,548 and 1,100. The draws are one more for each of the sedan, the coupe and the truck (their glass), and about eight for each driver drawn (one a material of the figure) in place of the one for the box drivers. No source describes a driver or an interior on these streets (liberty L-1933-traffic-drivers-4589). `context.js` hands this module no people's store, so it asks the page for it; a three-line hand-over is asked of the coordinator.
  The colours, counts and spacing are chosen, not recorded: about one moving car every
  125 m of lane on through streets and every 250 m elsewhere (T-4437; was 190 and 380 m), with
  16% trucks. Parked cars stand at the kerb, more of them on the shopping streets (a chance of
  .38 a kerb space there, .24 on the other through streets and .15 elsewhere; was .26, .16, .10).
- **Streetcars.** There is about one car every 420 m of track each way. Each car stops at
  the near side of every crossing for 6–16 s. It turns back at the edge of the modelled city
  by a crossover, after a 12–24 s stand (T-4425; was 25–45 s), taken at the crossing's
  stop line, never inside the crossing. Overhead wire is at 5.6 m, with span wires and
  poles every 36 m.
- **Right of way.** Traffic keeps right. Cross streets give way to through streets and to
  streetcars. A vehicle turning a corner, or turning round at the end of a street, has the
  crossing to itself. Cars turn round 16 m or more short of a crossing where their street
  ends. Vehicles stop for people and for the visitor in their lane.
- **Motor coaches (T-4421).** Chicago Motor Coach double-deck buses run the length of
  Michigan Avenue and South Park Avenue on the modelled ground, the two streets the 1933
  Surface Lines map colours as motor coach streets (`csl_routes_1933_chicagorailfan`). The
  company ran Yellow Coach double-deckers (Z-A-199, Z-B-200 of 1922–26; model 706 from 1933),
  first open-topped and later closed in (`chicagorailfan_cmc_roster`); the dark green and gold
  follow a 1920s postcard (`carter_cmc_double_deck_postcard_1920s`). The model is a closed-top
  double-decker with a bonnet, an open rear platform and a stair: the closed top, the colours,
  the dimensions (8.8 m long, 4.1 m high), about one coach every 700 m each way and their
  stops at every crossing (4–14 s) are liberties. They turn back like the streetcars, in the
  traffic lane, and draw no wires. A coach standing at a corner is boarded at its rear
  platform and ridden; its driver keeps the wheel.
- **Turning cars (T-4421).** At about a third of the crossings of two public streets one car
  runs an L-shaped route: along the longer arm of one street, round the corner into the
  longer arm of the other, and round at each far end (a right turn one way, a left turn
  back). Its station at the corner is a turn, so it gives way to through traffic and holds
  the crossing alone while it turns; every street's stop line there stands 12 m back. 77
  such routes, 77 cars, on the 1 July 1933 network.
- **Kerb clear of bends (T-4421).** Parked cars are kept clear of the swing of a long body
  where a path bends (corners, turns round, crossovers), not only of the path's line.
- **Shallow crossings (T-4421).** Two streets that cross at under about 16° (Cottage Grove
  over Prairie, south of Cermak) now hold their whole long crossing (the stop line is set back by the
  angle), and two vehicles there no longer count as on the same road; this cleared two
  standing jams (Cottage Grove at Prairie, State at Cermak) in a twelve-minute run.
- **Streetcars clear of each other (T-4425).** Where two tracks come close enough for two
  cars to touch (a terminal's crossover, a corner where one line turns across another, a
  shallow crossing), the track is cut into signal blocks; each block knows which others it
  fouls. A car takes every block ahead of it before it moves into the first, together with
  the crossing it is about to cross, and holds it until its whole body is past. Two cars on
  the same track one behind the other never foul each other. A car waiting at a crossing
  for more than 8 s is let through before a newer arrival (first come, first served), and no
  car enters a crossing until there is room for it on the far side (do not block the box).
  Parked cars that touch any streetcar or motor coach path are taken away when the network
  is laid. In a five-minute run no streetcar overlaps another (14 before), and the longest
  hold fell from 121 s to 80 s. The block signals, their extent and the stand times are
  liberties; the 1933 Surface Lines' own rules at these places are not recorded here.
- **People.** Their places, numbers, hours out, pace and dress are chosen. They walk the
  blocks there and back, stand at shop doors and at streetcar corners, and stand in front of
  houses (in place of porches and stoops). T-4437 (the round-4 audit found 0–2 people a block
  near the fair): the walkers' total went from 900 to 2,400, weighted 2.6 on the shopping
  streets and 1.7 on the other through streets that lead to the fair (Michigan, South Park
  and the Oakwood approach), and the doorways, the waiting corners and the steps each take
  about twice as many; about 3,840 people in all (1,780 before), some 26 within 100 m of a
  street corner by the fair at 10:30 (about 12 before). They are the shared crowd's people and
  far cards, inside its fixed caps on every tier. Their dress comes from the fair's 1933 clothing
  (`fair-wardrobe-1933.js`).

## Not yet done

- The Cermak and Indiana cars over the 23rd Street viaduct to the fair entrances (the
  viaduct is not modelled). The extension of route 12 into Grant Park came on 1 August 1933,
  after the scene date.
- A twelve-minute run still builds a slow queue at State and Cermak in busy minutes (the
  longest hold about 150 s, every car moving in turn, none locked); the old figure was 122 s.
- Wheels that turn;
  headlamps after dark; riders boarding and alighting.

### The visitor's car never freezes a junction (T-4425, round 3)

A car the visitor drives, or leaves in the roadway, is a loose obstacle. Room ahead of a vehicle is measured to where its nose would first touch that car's outline along its own path, so a car alongside is not "in front". A vehicle held more than 5 s by a loose car gives back the crossings, turning places and streetcar blocks it has not yet reached, and takes them again under the ordinary rules. A vehicle queued on the visitor's car gets no first-come precedence at a crossing. `test_land_drive_1933` asserts that everything within 40 m of the visitor's car moves on within a minute, except what is queued on the car itself.

## Private cars on the lakefront drives (T-4610)

About 175 sedans and coupes run on the public drives, one to about 95 m of lane. One loop follows the Inner Drive from Grant Park round the west side of the fair to Leif Eriksen Drive south of Oakwood Boulevard and back. Two more go down the Outer Drive, round the half-moon before the Field Museum and back. None enters the fair, none parks and none is a truck. Their way comes from `lake-shore-drive-1933.js`, not from the street network, because it runs past the measured ground. The evidence is in [LAKE-SHORE-DRIVE.md](LAKE-SHORE-DRIVE.md); the numbers are liberties (L-1933-drive-traffic-4610).
